import cron from "node-cron";
import { storage } from "../storage";
import { generateBlogPost, suggestTopic, GenerateParams, getSourceIdeasForTag, deriveExcerptFromHtml, estimateReadingTimeFromHtml } from "./generator";
import { validateSeo } from "./seoGate";
import { BLOG_CATEGORIES, AUTOMATION_DEFAULTS, DEFAULT_TIMEZONE, DEFAULT_COVER_IMAGE, CRON_INTERVAL_MINUTES, AUTHORS, AI_AUTHOR_NAME } from "@shared/constants";
import { checkDuplication } from "./dedup";
import { getDiagnosticFrequencyWeights, selectWeightedCategory, selectWeightedTag, getDynamicTags } from "./analyzer";

// Types for our Automation Settings & State
interface AutomationSettings {
  enabled: boolean;
  postsPerDay: number;
  categoriesMode: "ALL" | "SELECTED";
  selectedCategories: string[]; // IDs or Labels
  tagsMode: "ALL" | "SELECTED";
  selectedTags: Record<string, string[]>; // categoryId -> tags[]
  sources: string[];
  activeWindowStart: number; // Hour (0-23)
  activeWindowEnd: number; // Hour (0-23)
  minGapMinutes?: number;
  postingMode?: "SLOTS" | "INTERVAL";
  intervalMinSeconds?: number;
  intervalMaxSeconds?: number;
}

interface AutomationState {
  categoryIndex: number;
  tagIndexes: Record<string, number>; // categoryId -> current tag index
  lastRunAt: string | null;
  lastScheduledAt: string | null;
}

export const SCHEDULER_DEFAULTS: AutomationSettings = {
  enabled: AUTOMATION_DEFAULTS.enabled,
  postsPerDay: AUTOMATION_DEFAULTS.postsPerDay,
  categoriesMode: AUTOMATION_DEFAULTS.categoriesMode as "ALL" | "SELECTED",
  selectedCategories: [...AUTOMATION_DEFAULTS.selectedCategories],
  tagsMode: AUTOMATION_DEFAULTS.tagsMode as "ALL" | "SELECTED",
  selectedTags: {...AUTOMATION_DEFAULTS.selectedTags},
  sources: [...AUTOMATION_DEFAULTS.sources],
  activeWindowStart: AUTOMATION_DEFAULTS.activeWindowStart,
  activeWindowEnd: AUTOMATION_DEFAULTS.activeWindowEnd,
  minGapMinutes: (AUTOMATION_DEFAULTS as any).minGapMinutes || 60,
  postingMode: "INTERVAL",
  intervalMinSeconds: 60,
  intervalMaxSeconds: 24 * 60 * 60
};

const DEFAULT_SETTINGS = SCHEDULER_DEFAULTS;

const DEFAULT_STATE: AutomationState = {
  categoryIndex: 0,
  tagIndexes: {},
  lastRunAt: null,
  lastScheduledAt: null
};

let runtimeState: AutomationState = { ...DEFAULT_STATE };
let nextTimer: NodeJS.Timeout | null = null;
let intervalSafetyTimer: NodeJS.Timeout | null = null;
let isRunning = false;

export function rescheduleSchedulerTimer() {
  try {
    if (nextTimer) {
      clearTimeout(nextTimer);
      nextTimer = null;
    }
    const nextStr = runtimeState.lastScheduledAt;
    if (!nextStr) return;
    const target = new Date(nextStr).getTime();
    const delay = Math.max(0, target - Date.now());
    nextTimer = setTimeout(() => {
      runAutomationLogic(false, false);
    }, delay);
    if (!intervalSafetyTimer) {
      intervalSafetyTimer = setInterval(() => {
        void safetyCheckInterval();
      }, 30000);
    }
  } catch (e) {
    console.warn("Failed to reschedule scheduler timer:", e);
  }
}

async function safetyCheckInterval() {
  try {
    const settingsRaw = await storage.getSystemSetting("blog_automation");
    const settings: AutomationSettings = settingsRaw ? { ...DEFAULT_SETTINGS, ...settingsRaw } : DEFAULT_SETTINGS;
    if (!settings.enabled || settings.postingMode !== "INTERVAL") return;
    const nextStr = runtimeState.lastScheduledAt;
    if (!nextStr) return;
    const target = new Date(nextStr).getTime();
    if (Date.now() >= target) {
      runAutomationLogic(false, false);
    }
  } catch (e) {
    console.warn("Interval safety check failed:", e);
  }
}

export async function resetSchedulerState() {
  runtimeState = { ...DEFAULT_STATE };
  try {
    await storage.setSystemSetting("blog_automation_state", runtimeState);
  } catch (e) {
    console.warn("Failed to reset scheduler state:", e);
  }
}

export async function initScheduler() {
  console.log("Initializing Smart Blog Scheduler...");

  // Restore state from DB
  try {
    const saved = await storage.getSystemSetting("blog_automation_state");
    if (saved) {
      runtimeState = { ...DEFAULT_STATE, ...saved };
      console.log("Restored scheduler state:", runtimeState);
      rescheduleSchedulerTimer();
    }
  } catch (e) {
    console.warn("Failed to restore scheduler state:", e);
  }

  // Run every 20 minutes to check windows
  cron.schedule(`*/${CRON_INTERVAL_MINUTES} * * * *`, async () => {
    await runAutomationLogic();
  });

  // Startup check (delayed)
  setTimeout(() => {
    runAutomationLogic(true);
  }, 10000);
}

export async function recalculateNextScheduled() {
  try {
    const settingsRaw = await storage.getSystemSetting("blog_automation");
    const settings: AutomationSettings = settingsRaw ? { ...DEFAULT_SETTINGS, ...settingsRaw } : DEFAULT_SETTINGS;
    const minSec = Math.max(60, settings.intervalMinSeconds || 60);
    const maxSec = Math.max(minSec, settings.intervalMaxSeconds || 24 * 60 * 60);
    const recentPosts = await storage.getRecentBlogPosts(50);
    const lastAuto = recentPosts.find(p => p.author === AI_AUTHOR_NAME && p.publishedAt);
    const now = Date.now();
    const baseDate = lastAuto?.publishedAt ? new Date(lastAuto.publishedAt) : new Date(now);
    const baseTime = Math.max(baseDate.getTime(), now);
    const delaySec = Math.floor(Math.random() * (maxSec - minSec + 1)) + minSec;
    const next = new Date(baseTime + delaySec * 1000);
    runtimeState.lastScheduledAt = next.toISOString();
    await storage.setSystemSetting("blog_automation_state", runtimeState);
    rescheduleSchedulerTimer();
    return next.toISOString();
  } catch (e) {
    console.warn("Failed to recalculate next schedule:", e);
    return null;
  }
}
interface RunResult {
  status: "SUCCESS" | "SKIP" | "FAIL";
  reason: string;
  analysisSnapshot: any;
  decisionSnapshot: any;
  generationSnapshot: any;
  postId?: number;
}

export function getSchedulerState() {
  return { ...runtimeState };
}

export async function runAutomationLogic(isStartup = false, manualOverride = false) {
  const startedAt = new Date();
  if (isRunning) {
    return {
      status: "SKIP",
      reason: "Run already in progress",
      analysisSnapshot: {},
      decisionSnapshot: { trigger: manualOverride ? "manual" : "scheduled" },
      generationSnapshot: {}
    };
  }
  isRunning = true;
  let settings: AutomationSettings = DEFAULT_SETTINGS;
  let intervalDue = false;
  
  // Create initial "RUNNING" log entry
  let runId: number | undefined;
  try {
    const initialRun = await storage.createAutomationRun({
      finishedAt: null, // Still running
      status: "RUNNING",
      reason: manualOverride ? "Gatilho manual iniciado..." : "Agendamento iniciado...",
      analysisSnapshot: {},
      decisionSnapshot: { trigger: manualOverride ? "manual" : "scheduled" },
      generationSnapshot: {},
    });
    runId = initialRun.id;
  } catch (err) {
    console.error("[Scheduler] Failed to create initial run log:", err);
  }

  const result: RunResult = {
    status: "SUCCESS",
    reason: "",
    analysisSnapshot: {},
    decisionSnapshot: { trigger: manualOverride ? "manual" : "scheduled" },
    generationSnapshot: {}
  };

  try {
    // 1. Load Settings & State
    const settingsRaw = await storage.getSystemSetting("blog_automation");
    settings = settingsRaw ? { ...DEFAULT_SETTINGS, ...settingsRaw } : DEFAULT_SETTINGS;

    if (!manualOverride && !settings.enabled) {
      if (isStartup) console.log("Blog automation is disabled.");
      result.status = "SKIP";
      result.reason = "Automation disabled";
      return result; // Return result for manual trigger feedback
    }

    // 2. Active Window Logic (Business Hours)
    // Fix timezone to America/Sao_Paulo
    const spFormatter = new Intl.DateTimeFormat('pt-BR', {
      timeZone: DEFAULT_TIMEZONE,
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit'
    });
    
    // Startup Check Prevention (Avoid double posting on restart)
    if (isStartup) {
      console.log("[Scheduler] Startup check initiated.");
      const lastRun = runtimeState.lastRunAt ? new Date(runtimeState.lastRunAt) : null;
      // If last run was less than 5 minutes ago, skip
      if (lastRun && (startedAt.getTime() - lastRun.getTime() < 5 * 60 * 1000)) {
         console.log("[Scheduler] Startup check skipped: Last run was less than 5 minutes ago.");
         result.status = "SKIP";
         result.reason = "Startup skipped (recent run)";
         return result;
      }
    }
    
    const parts = spFormatter.formatToParts(new Date());
    const spHour = parseInt(parts.find(p => p.type === 'hour')?.value || '0');
    const spMinute = parseInt(parts.find(p => p.type === 'minute')?.value || '0');
    const spDay = parts.find(p => p.type === 'day')?.value;
    const spMonth = parts.find(p => p.type === 'month')?.value;
    const spYear = parts.find(p => p.type === 'year')?.value;
    
    const { activeWindowStart = 8, activeWindowEnd = 20 } = settings;

    // 3. Posting Mode
    let postsPerDay = Math.max(1, Math.min(settings.postsPerDay, 12));
    let slotDuration = 0;
    let currentSlotIndex = 0;
    if (settings.postingMode === "SLOTS") {
      // Calculate Slots within Active Window
      const activeDurationMinutes = (activeWindowEnd - activeWindowStart) * 60;
      postsPerDay = Math.max(1, Math.min(settings.postsPerDay, 12));
      slotDuration = Math.floor(activeDurationMinutes / postsPerDay);
      const currentMinutesInWindow = (spHour - activeWindowStart) * 60 + spMinute;
      currentSlotIndex = Math.floor(currentMinutesInWindow / slotDuration);

      result.decisionSnapshot.slotInfo = {
        spHour,
        spMinute,
        activeWindowStart,
        activeWindowEnd,
        postsPerDay,
        slotDuration,
        currentSlotIndex
      };
    } else {
      // INTERVAL mode: compute next scheduled time based on last automation post and random interval [min,max]
      const minSec = Math.max(60, settings.intervalMinSeconds || 60);
      const maxSec = Math.max(minSec, settings.intervalMaxSeconds || 24 * 60 * 60);
      const recentPosts = await storage.getRecentBlogPosts(50);
      const lastAuto = recentPosts.find(p => p.author === AI_AUTHOR_NAME && p.publishedAt);
      let nextScheduled = runtimeState.lastScheduledAt ? new Date(runtimeState.lastScheduledAt) : null;

      if (!nextScheduled) {
        const base = lastAuto?.publishedAt ? new Date(lastAuto.publishedAt) : startedAt;
        const delaySec = Math.floor(Math.random() * (maxSec - minSec + 1)) + minSec;
        nextScheduled = new Date(base.getTime() + delaySec * 1000);
        runtimeState.lastScheduledAt = nextScheduled.toISOString();
        try { await storage.setSystemSetting("blog_automation_state", runtimeState); } catch {}
      }

      result.decisionSnapshot.nextScheduledAt = nextScheduled?.toISOString();

      if (!manualOverride) {
        const now = startedAt;
        if (nextScheduled && now < nextScheduled) {
          if (!runtimeState.lastScheduledAt || runtimeState.lastScheduledAt !== nextScheduled.toISOString()) {
            runtimeState.lastScheduledAt = nextScheduled.toISOString();
            try { await storage.setSystemSetting("blog_automation_state", runtimeState); } catch {}
          }
          rescheduleSchedulerTimer();
          result.status = "SKIP";
          result.reason = `Interval mode: Next scheduled at ${nextScheduled.toISOString()}`;
          return result;
        }
      }
      intervalDue = true;
    }

    // 4. Guards (applies only in SLOTS mode)
    {
      const recentPosts = await storage.getRecentBlogPosts(50);

      if (settings.postingMode === "SLOTS") {
        // Daily guard: count all automation posts for today
        const todaysAutomationPosts = recentPosts.filter(p => {
          const pDate = p.publishedAt ? new Date(p.publishedAt) : (p.updatedAt ? new Date(p.updatedAt) : null);
          if (!pDate) return false;
          const role = (p as any).authorRole;
          const isAutomation = (role && String(role).toLowerCase() === 'automation') || p.author === AI_AUTHOR_NAME;
          if (!isAutomation) return false;

          const pParts = spFormatter.formatToParts(pDate);
          const pDay = pParts.find(pt => pt.type === 'day')?.value;
          const pMonth = pParts.find(pt => pt.type === 'month')?.value;
          const pYear = pParts.find(pt => pt.type === 'year')?.value;

          return pDay === spDay && pMonth === spMonth && pYear === spYear;
        });

        if (todaysAutomationPosts.length >= postsPerDay) {
          console.log(`[Scheduler] Daily automation limit reached (${todaysAutomationPosts.length}/${postsPerDay}). Skipping run.`);
          result.status = "SKIP";
          result.reason = `Daily automation limit reached (${todaysAutomationPosts.length}/${postsPerDay})`;
          return result;
        }
      }

      if (settings.postingMode === "SLOTS") {
      }

      if (settings.postingMode === "SLOTS") {
        // Slot-level guard: ensure we do not post more than once in the same slot
        const postInSlot = recentPosts.find(p => {
          const pDate = p.publishedAt ? new Date(p.publishedAt) : (p.updatedAt ? new Date(p.updatedAt) : null);
          if (!pDate) return false;
          const role = (p as any).authorRole;
          const isAutomation = (role && String(role).toLowerCase() === 'automation') || p.author === AI_AUTHOR_NAME;
          if (!isAutomation) return false;

          const pParts = spFormatter.formatToParts(pDate);
          const pHour = parseInt(pParts.find(pt => pt.type === 'hour')?.value || '0');
          const pMinute = parseInt(pParts.find(pt => pt.type === 'minute')?.value || '0');
          
          // Check if same day (using Sao Paulo time)
          const pDay = pParts.find(pt => pt.type === 'day')?.value;
          const pMonth = pParts.find(pt => pt.type === 'month')?.value;
          const pYear = pParts.find(pt => pt.type === 'year')?.value;

          if (pDay !== spDay || pMonth !== spMonth || pYear !== spYear) return false; 
          
          // Check if inside active window
          if (pHour < activeWindowStart || pHour >= activeWindowEnd) return false;

          const pMinutesInWindow = (pHour - activeWindowStart) * 60 + pMinute;
          const pSlotIndex = Math.floor(pMinutesInWindow / slotDuration);
          
          return pSlotIndex === currentSlotIndex;
        });

        if (postInSlot) {
          console.log(`[Scheduler] Slot ${currentSlotIndex} already filled by post: ${postInSlot.title}`);
          result.status = "SKIP";
          result.reason = `Slot ${currentSlotIndex} already filled by post ${postInSlot.slug}`;
          return result;
        }
      }
    }

    console.log(`[Scheduler] ${manualOverride ? 'Manual Override' : (settings.postingMode === "SLOTS" ? `Slot ${currentSlotIndex} is open` : 'Interval reached')}. Starting execution...`);
    const executionResult = await executeSchedule(settings, runId);
    
    // Merge results
    result.status = executionResult.status;
    result.reason = executionResult.reason;
    result.analysisSnapshot = executionResult.analysisSnapshot;
    result.decisionSnapshot = { ...result.decisionSnapshot, ...executionResult.decisionSnapshot };
    result.generationSnapshot = executionResult.generationSnapshot;
    result.postId = executionResult.postId;

  } catch (error) {
    console.error("[Scheduler] Error:", error);
    result.status = "FAIL";
    result.reason = error instanceof Error ? error.message : String(error);
  } finally {
    // Persist Log
    // We log everything for auditability, as requested
    try {
      if (runId) {
        await storage.updateAutomationRun(runId, {
          finishedAt: new Date(),
          status: result.status,
          reason: result.reason,
          analysisSnapshot: result.analysisSnapshot,
          decisionSnapshot: result.decisionSnapshot,
          generationSnapshot: result.generationSnapshot,
          postId: result.postId
        });
      } else {
        // Fallback: If initial create failed, try to create full record now
        await storage.createAutomationRun({
          finishedAt: new Date(),
          status: result.status,
          reason: result.reason,
          analysisSnapshot: result.analysisSnapshot,
          decisionSnapshot: result.decisionSnapshot,
          generationSnapshot: result.generationSnapshot,
          postId: result.postId
        });
      }
    } catch (logErr) {
      console.error("[Scheduler] Failed to save/update automation log:", logErr);
    }
    if (settings.enabled && settings.postingMode === "INTERVAL" && intervalDue) {
      try {
        await recalculateNextScheduled();
      } catch (rescheduleErr) {
        console.warn("[Scheduler] Failed to recalculate next interval:", rescheduleErr);
      }
    }
    isRunning = false;
  }
  
  return result;
}

// Helper to ensure run status is updated before early return
async function finalizeRun(runId: number | undefined, result: RunResult) {
  if (!runId) return;
  try {
    await storage.updateAutomationRun(runId, {
      finishedAt: new Date(),
      status: result.status,
      reason: result.reason,
      analysisSnapshot: result.analysisSnapshot,
      decisionSnapshot: result.decisionSnapshot,
      generationSnapshot: result.generationSnapshot,
      postId: result.postId
    });
  } catch (e) {
    console.warn("[Scheduler] finalizeRun failed:", e);
  }
}

async function executeSchedule(settings: AutomationSettings, runId?: number): Promise<RunResult> {
  const result: RunResult = {
    status: "SUCCESS",
    reason: "Post generated successfully",
    analysisSnapshot: {},
    decisionSnapshot: {},
    generationSnapshot: {}
  };

  // Load State (Use runtimeState directly, or refresh if needed, but for now we trust runtimeState as SOT)
  // We can also re-fetch to be safe if multiple instances (unlikely here)
  const stateRaw = await storage.getSystemSetting("blog_automation_state");
  if (stateRaw) {
    runtimeState = { ...DEFAULT_STATE, ...stateRaw };
  }
  // Use runtimeState reference for updates
  const currentState = runtimeState;

  let categoryId: string;
  let categoryDef: (typeof BLOG_CATEGORIES)[number];
  let targetTag: string;

  // 1. Determine Target Category & Tag
  // Mode A: Frequency-Driven (Market Intelligence) - Default for "ALL"
  if (settings.categoriesMode === "ALL") {
    console.log("[Scheduler] Mode: Frequency-Driven (Market Intelligence)");
    result.decisionSnapshot.mode = "Frequency-Driven";
    
    // Calculate weights based on diagnostic history
    const { categoryWeights, tagWeights, topErrors } = await getDiagnosticFrequencyWeights();
    
    result.analysisSnapshot = {
      categoryWeights,
      tagWeights: Object.keys(tagWeights).length, // Simplify for log
      topErrors: topErrors.slice(0, 5)
    };
    
    // Select Category
    categoryId = selectWeightedCategory(categoryWeights);
    categoryDef = BLOG_CATEGORIES.find(c => c.id === categoryId)!;
    
    // Select Tag (Weighted) or Fallback to Round-Robin
    const weightedTag = selectWeightedTag(categoryId, tagWeights);
    
    if (weightedTag) {
      targetTag = weightedTag;
      console.log(`[Scheduler] Selected '${targetTag}' based on high diagnostic frequency.`);
      result.decisionSnapshot.selectionMethod = "Weighted Tag";
    } else {
      // Fallback: Round Robin for tags if no specific error pressure
      let availableTags: string[] = [...(categoryDef.defaultTags || [])];
      
      // Merge Dynamic Tags
      try {
        const dynamicTagsMap = await getDynamicTags();
        const dynamicForCategory = dynamicTagsMap[categoryId] || [];
        for (const tag of dynamicForCategory) {
          if (!tag) continue;
          if (!availableTags.some(t => t && t.toLowerCase() === tag.toLowerCase())) {
            availableTags.push(tag);
          }
        }
        result.analysisSnapshot.dynamicTagsFound = dynamicForCategory;
      } catch (err) {
        console.warn("[Scheduler] Failed to fetch dynamic tags:", err);
      }

      let tagIndex = currentState.tagIndexes[categoryId] || 0;
      if (tagIndex >= availableTags.length) tagIndex = 0;
      targetTag = availableTags[tagIndex];
      
      // Update index for next time
      currentState.tagIndexes[categoryId] = tagIndex + 1;
      result.decisionSnapshot.selectionMethod = "Round-Robin Fallback";
    }

  } else {
    // Mode B: Manual Selection (Round Robin)
    console.log("[Scheduler] Mode: Manual Selection (Round Robin)");
    result.decisionSnapshot.mode = "Manual Selection";
    
    // Filter valid IDs
    let targetCategories = settings.selectedCategories.filter(id => BLOG_CATEGORIES.some(c => c.id === id));
    if (targetCategories.length === 0) targetCategories = BLOG_CATEGORIES.map(c => c.id); // Fallback

    // Wrap around index
    if (currentState.categoryIndex >= targetCategories.length) {
      currentState.categoryIndex = 0;
    }
    
    categoryId = targetCategories[currentState.categoryIndex];
    categoryDef = BLOG_CATEGORIES.find(c => c.id === categoryId)!;

    // Determine Target Tag
    let availableTags: string[] = [...(categoryDef.defaultTags || [])];
    
    // Merge Dynamic Tags if Mode is ALL
    if (settings.tagsMode === "ALL") {
      try {
        const dynamicTagsMap = await getDynamicTags();
        const dynamicForCategory = dynamicTagsMap[categoryId] || [];
        for (const tag of dynamicForCategory) {
          if (!tag) continue;
          if (!availableTags.some(t => t && t.toLowerCase() === tag.toLowerCase())) {
            availableTags.push(tag);
          }
        }
        result.analysisSnapshot.dynamicTagsFound = dynamicForCategory;
      } catch (err) {
        console.warn("[Scheduler] Failed to fetch dynamic tags:", err);
      }
    }
    
    if (settings.tagsMode === "SELECTED" && settings.selectedTags[categoryId]?.length > 0) {
      availableTags = settings.selectedTags[categoryId];
    }

    let tagIndex = currentState.tagIndexes[categoryId] || 0;
    if (tagIndex >= availableTags.length) tagIndex = 0;
    targetTag = availableTags[tagIndex];

    // Rotate Pointers
    currentState.tagIndexes[categoryId] = tagIndex + 1;
    currentState.categoryIndex = currentState.categoryIndex + 1;
  }

  console.log(`[Scheduler] Target: [${categoryDef.label}] > [${targetTag}]`);
  result.decisionSnapshot.selectedCategory = categoryDef.label;
  result.decisionSnapshot.selectedTag = targetTag;
  
  // Fix: Also set keys expected by Frontend/Insights (category, tag)
  result.decisionSnapshot.category = categoryDef.label;
  result.decisionSnapshot.tag = targetTag;

  // Update progress: Target Selected
  if (runId) {
    try {
      await storage.updateAutomationRun(runId, {
        reason: `Alvo definido: ${categoryDef.label} > ${targetTag}. Iniciando ideação...`,
        decisionSnapshot: result.decisionSnapshot,
        analysisSnapshot: result.analysisSnapshot
      });
    } catch (e) { console.warn("[Scheduler] Failed to update run progress (Target)", e); }
  }

  try {
    // 2. Generate Content
    const existingPosts = await storage.getAllBlogPostSlugs();
    const recentPosts = await storage.getRecentBlogPosts(50);
    const recentTitles = recentPosts.map(p => p.title || "").filter(Boolean);
    
    // Suggest Topic (Retry Loop for Dedup)
    let topic = "";
    let isUnique = false;
    let attempts = 0;
    const maxAttempts = 3;
    const dedupLogs: any[] = [];
    const avoidTitles: string[] = [...recentTitles];
    let sourceIdeas = "";

    try {
      sourceIdeas = await getSourceIdeasForTag(targetTag, settings.sources || []);
    } catch (err) {
      console.warn("[Scheduler] Failed to extract source ideas for tag:", err);
    }

    // Update progress: Topic Ideation
    if (runId) {
        try {
          await storage.updateAutomationRun(runId, {
            reason: `Ideando tópicos para ${targetTag}...`,
          });
        } catch (e) { console.warn("[Scheduler] Failed to update run progress (Topic)", e); }
    }

    // Prepare history for check
    const history = recentPosts.map(p => {
      let keywords: string[] = [];
      const raw = (p as any).seoParams;
      try {
        const seo = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (seo?.keywords && Array.isArray(seo.keywords)) {
          keywords = seo.keywords.filter(Boolean);
        }
      } catch {}
      const category = (p as any).category || "";
      const context = [category, ...keywords].filter(Boolean);
      return {
        title: p.title || "",
        context
      };
    });

    while (!isUnique && attempts < maxAttempts) {
        attempts++;
        const contextParts = [
          `Tag alvo: ${targetTag}`,
          sourceIdeas ? `Ideias principais extraídas das fontes:\n${sourceIdeas}` : "",
          `Evite repetir temas recentes e variações muito próximas.`,
          `Tentativa ${attempts}.`
        ].filter(Boolean);

        topic = await suggestTopic(
          categoryDef.label,
          contextParts.join("\n\n"),
          avoidTitles
        );
        
        const dupCheck = checkDuplication(topic, [categoryDef.label, targetTag], history);

        dedupLogs.push({ attempt: attempts, topic, check: dupCheck });

        if (dupCheck.isDuplicate) {
            console.log(`[Scheduler] Topic "${topic}" rejected by Dedup Gate (Attempt ${attempts}/${maxAttempts}). Reason: ${dupCheck.reason}`);
            avoidTitles.push(topic);
            if (attempts === maxAttempts) {
              console.log("[Scheduler] Max attempts reached. Skipping slot to preserve quality.");
              result.status = "SKIP";
              result.reason = "Dedup Gate rejected all attempts";
              result.generationSnapshot.dedupLogs = dedupLogs;
              await finalizeRun(runId, result);
              return result;
            }
        } else {
            isUnique = true;
        }
    }
    
    result.generationSnapshot.dedupLogs = dedupLogs;
    result.generationSnapshot.finalTopic = topic;

    // Update progress: Generating Content
    if (runId) {
        try {
          await storage.updateAutomationRun(runId, {
            reason: `Gerando conteúdo para: "${topic}"...`,
            generationSnapshot: { ...result.generationSnapshot } // Partial snapshot
          });
        } catch (e) { console.warn("[Scheduler] Failed to update run progress (Generation)", e); }
    }

    const params: GenerateParams = {
      topic,
      category: categoryDef.label,
      sources: settings.sources,
      existingPosts: existingPosts.map(p => p.slug),
      existingPostCatalog: existingPosts,
      targetTag, // Pass the tag explicitly for image/content focus
      ctaContext: (categoryDef as any).ctaContext // Pass the new CTA context
    };

    console.log(`[Scheduler] Generating post: ${topic}`);
    // Wrapper with timeout to prevent infinite hang
    let generated;
    try {
      generated = await Promise.race([
        generateBlogPost(params),
        new Promise<any>((_, reject) => setTimeout(() => reject(new Error("Timeout generation (120s)")), 120000))
      ]);
    } catch (err: any) {
        console.error("[Scheduler] Generation timed out or failed:", err);
        result.status = "FAIL";
        result.reason = err.message || "Timeout during content generation";
        await finalizeRun(runId, result);
        return result;
    }

    // CRITICAL CHECK: Did the AI actually generate content?
    // If we have no content, we must not mark as success/review. It's a FAILURE.
    if (generated && (!generated.content || generated.content === "Conteúdo pendente" || generated.content.length < 50)) {
        console.error("[Scheduler] Generation failed: Content is empty or invalid.");
        result.status = "FAIL";
        result.reason = generated.metaDescription || "AI returned empty content (Rate Limit or Provider Error).";
        
        // We do NOT save the post if content is empty, to avoid pollution.
        // Or we can save it as DRAFT for debugging?
        // User prefers NO fake success. So let's fail.
        await finalizeRun(runId, result);
        return result;
    }

    if (generated) {
      // Capture generation details
      result.generationSnapshot.imageSearchTerms = generated.imageSearchTerms;
      result.generationSnapshot.unsplashResult = generated.unsplashResult;
      result.generationSnapshot.imageBrief = generated.imageBrief;
      
      if (generated.unsplashResult) {
          result.generationSnapshot.imageQueryUsed = generated.unsplashResult.queryUsed;
          result.generationSnapshot.imageScoreTop3 = generated.unsplashResult.candidatesSnapshot;
      }

      // 4. Validate & Save
      // Update progress: Validating SEO
      if (runId) {
          try {
            await storage.updateAutomationRun(runId, {
              reason: `Validando SEO e preparando publicação...`,
              generationSnapshot: { ...result.generationSnapshot }
            });
          } catch (e) { console.warn("[Scheduler] Failed to update run progress (Validation)", e); }
      }

      const validation = validateSeo({
        title: generated.title,
        content: generated.content,
        metaTitle: generated.metaTitle,
        metaDescription: generated.metaDescription
      });
      
      result.generationSnapshot.seoValidation = validation;

      const status = validation.isValid ? "published" : "review"; // Auto-publish if valid!
      
      if (status === "review") {
          result.reason = `Post generated but flagged for review (${validation.errors.length} issues)`;
          console.log(`[Scheduler] Post flagged for review: ${validation.errors.join(", ")}`);
      } else {
          result.reason = "Post generated and published successfully";
      }

      // Append validation errors to seoParams
      const seoParams = {
        ...(generated.seoParams || {}),
        validationErrors: validation.errors,
        validationWarnings: validation.warnings // Also save warnings
      };

      // Safety check for Review status
      if (status === "review" && (!seoParams.validationErrors || seoParams.validationErrors.length === 0)) {
         console.error("[Scheduler] CRITICAL: Post flagged for review but no errors recorded!");
         seoParams.validationErrors = ["Erro desconhecido: Post marcado para revisão sem erros específicos."];
      }

      // Final Dedup Gate before save (protect against LLM drifting to similar titles)
      const schemaHint = /schema\.org|json-ld|structured data|dados estruturados/i.test(generated.title || "") ? ["schema.org"] : [];
      const finalDup = checkDuplication(generated.title || "", [categoryDef.label, targetTag, ...schemaHint], history);
      if (finalDup.isDuplicate) {
          console.log(`[Scheduler] Final Dedup blocked save: ${finalDup.reason}`);
          result.status = "SKIP";
          result.reason = `Final Dedup: ${finalDup.reason}`;
          await finalizeRun(runId, result);
          return result;
      }

      console.log(`[Scheduler] Saving post with seoParams:`, JSON.stringify(seoParams, null, 2));

      let pickedAuthor = { name: AI_AUTHOR_NAME, role: "Automation", bio: "Conteúdo gerado automaticamente (Autopilot)" };
      try {
        const configuredAuthors = await storage.getSystemSetting("blog_authors");
        const pool: Array<{ name: string; role?: string; bio?: string }> = Array.isArray(configuredAuthors) && configuredAuthors.length > 0 
          ? configuredAuthors 
          : AUTHORS;
        if (Array.isArray(pool) && pool.length > 0) {
          const idx = Math.floor(Math.random() * pool.length);
          const a = pool[idx];
          pickedAuthor = { name: a.name, role: "Automation", bio: a.bio || pickedAuthor.bio };
        }
      } catch {}
      const savedPost = await storage.createBlogPost({
        title: generated.title || "Rascunho Automático",
        slug: generated.slug || `draft-${Date.now()}`,
        category: categoryDef.label,
        excerpt: (generated.excerpt && String(generated.excerpt).trim()) || deriveExcerptFromHtml(generated.content || "", generated.metaDescription || "") || "Resumo pendente",
        content: generated.content || "Conteúdo pendente",
        contentJson: generated.contentJson || [],
        metaTitle: generated.metaTitle || generated.title || "Título pendente",
        metaDescription: generated.metaDescription || "Descrição pendente",
        canonicalPath: generated.canonicalPath || `/blog/${generated.slug || `draft-${Date.now()}`}`,
        coverImage: generated.coverImage || DEFAULT_COVER_IMAGE,
        coverImageAlt: String((generated as any).coverImageAlt || generated.unsplashResult?.alt || generated.title || "").trim() || null,
        author: pickedAuthor.name,
        authorRole: pickedAuthor.role,
        authorBio: pickedAuthor.bio,
        status: status,
        readingTime: estimateReadingTimeFromHtml(generated.content || ""),
        sourceRefs: generated.sourceRefs,
        internalLinks: generated.relatedSlugs,
        seoParams: seoParams,
        toc: Array.isArray(generated.contentJson) 
          ? generated.contentJson.filter((b: any) => b.type === 'heading').map((b: any) => ({ id: b.id || '', text: b.content, level: b.level }))
          : [],
        
      });

      console.log(`[Scheduler] Success! Post created: ${generated.title} (${status})`);
      result.postId = savedPost.id;
      result.status = "SUCCESS";

      // 4. Update State
      currentState.lastRunAt = new Date().toISOString();
      if ((settings.postingMode || "INTERVAL") === "INTERVAL") {
        const minSec = Math.max(60, settings.intervalMinSeconds || 60);
        const maxSec = Math.max(minSec, settings.intervalMaxSeconds || 24 * 60 * 60);
        const base = savedPost.publishedAt ? new Date(savedPost.publishedAt) : new Date();
        const delaySec = Math.floor(Math.random() * (maxSec - minSec + 1)) + minSec;
        const next = new Date(base.getTime() + delaySec * 1000);
        currentState.lastScheduledAt = next.toISOString();
      } else {
        currentState.lastScheduledAt = new Date().toISOString();
      }

      await storage.setSystemSetting("blog_automation_state", currentState);
      rescheduleSchedulerTimer();
    }

  } catch (error) {
    console.error("[Scheduler] Generation failed:", error);
    result.status = "FAIL";
    result.reason = error instanceof Error ? error.message : String(error);
  }
  
  return result;
}
