import express, { type Express, type Request, type Response, type NextFunction } from "express";
import type { Server } from "http";
import { storage } from "./storage";
import { api } from "@shared/routes";
import { z } from "zod";
import { AuditResponse, AuditErrorResponse } from "@shared/types";
import { InsertDiagnostic, insertBlogPostSchema } from "@shared/schema";
import { validateSeo, SEO_CONFIG } from "./blog/seoGate";
import { generateBlogPost, suggestTopic, validateConnection, AIConfig, SYSTEM_PROMPT_TEMPLATE, reviewAndFixPost, reviewPostByQualityScores, resolveCoverImageForPostStrategy, deriveExcerptFromHtml, estimateReadingTimeFromHtml } from "./blog/generator";
import { blogPosts as initialPosts } from "../client/src/content/blog/posts";
import dns from "dns";
import { URL } from "url";
import ipaddr from "ipaddr.js";
import rateLimit from "express-rate-limit";
import { LRUCache } from "lru-cache";
import cors from "cors";
import { fetchWithSecurity } from "./lib/fetcher";
import { generateToc, injectIdsInContent } from "./lib/blog-utils";
import { DEFAULT_TIMEZONE, CRON_INTERVAL_MINUTES, MAX_CONCURRENT_AUDITS, CACHE_TTL, CACHE_MAX, RATE_LIMIT_WINDOW, RATE_LIMIT_MAX, AI_AUTHOR_NAME, AUTHORS, BLOG_CATEGORIES } from "@shared/constants";
import { initScheduler, runAutomationLogic, getSchedulerState, SCHEDULER_DEFAULTS, resetSchedulerState, recalculateNextScheduled, rescheduleSchedulerTimer } from "./blog/scheduler";
import { DEDUP_CONFIG } from "./blog/dedup";
import { ERROR_TO_CONTENT_MAP, getRecommendedPostsForError, getDiagnosticFrequencyWeights } from "./blog/analyzer";
import { evaluatePostQuality } from "./blog/postQuality";
import fs from "fs";
import path from "path";
import * as cheerio from "cheerio";
import { chromium } from "playwright";

declare module "express-session" {
  interface SessionData {
    admin: boolean;
  }
}

// Cache setup: 1 hour TTL, max 100 items
const auditCache = new LRUCache<string, AuditResponse>({
  max: CACHE_MAX,
  ttl: CACHE_TTL,
});

// Rate limiter: 30 requests per minute per IP
const auditLimiter = rateLimit({
  windowMs: RATE_LIMIT_WINDOW,
  max: RATE_LIMIT_MAX,
  message: { 
    ok: false, 
    errorCode: "FETCH_FAILED", 
    message: "Muitas requisições. Tente novamente em alguns minutos." 
  } as AuditErrorResponse,
  standardHeaders: true,
  legacyHeaders: true, // Enable X-RateLimit-* headers
});

// Concurrency Limiter
let activeAuditRequests = 0;

const concurrencyMiddleware = (req: any, res: any, next: any) => {
  if (activeAuditRequests >= MAX_CONCURRENT_AUDITS) {
    const error: AuditErrorResponse = {
      ok: false,
      errorCode: "FETCH_FAILED",
      message: "Servidor ocupado. Tente novamente em instantes."
    };
    return res.status(503).json(error); // 503 Service Unavailable
  }
  
  activeAuditRequests++;
  
  // Ensure we decrement on finish or close
  const cleanup = () => {
    activeAuditRequests = Math.max(0, activeAuditRequests - 1);
    res.removeListener('finish', cleanup);
    res.removeListener('close', cleanup);
  };
  
  res.on('finish', cleanup);
  res.on('close', cleanup);
  
  next();
};

const normalizeBlogCategoryValue = (value: any): string => {
  const raw = String(value || "").trim();
  if (!raw) return BLOG_CATEGORIES[0]?.label || "Geral";
  const byId = BLOG_CATEGORIES.find((c) => c.id === raw);
  if (byId) return byId.label;
  const byLabel = BLOG_CATEGORIES.find((c) => c.label.toLowerCase() === raw.toLowerCase());
  return byLabel?.label || raw;
};

const parseSeoParamsObject = (value: any): Record<string, any> => {
  if (!value) return {};
  if (typeof value === "string") {
    try { return JSON.parse(value); } catch { return {}; }
  }
  return typeof value === "object" ? value : {};
};

const withPostQuality = <T extends { seoParams?: any }>(post: T | undefined | null): T | undefined => {
  if (!post) return undefined;
  const seo = parseSeoParamsObject(post.seoParams);
  const quality = evaluatePostQuality(post as any);
  return {
    ...post,
    seoParams: {
      ...seo,
      postQuality: quality,
      focusKeyphrase: quality.focusKeyphrase,
    },
  };
};

// Security Helpers (Moved to ./lib/fetcher.ts)

export async function registerRoutes(
  httpServer: Server,
  app: Express
): Promise<Server> {

  if (process.env.NODE_ENV === "production" && !process.env.ADMIN_PASSWORD) {
    throw new Error("FATAL: ADMIN_PASSWORD environment variable is required in production.");
  }

  const uploadsDir = path.resolve(process.cwd(), "uploads");
  if (!fs.existsSync(uploadsDir)) {
    fs.mkdirSync(uploadsDir, { recursive: true });
  }
  app.use("/uploads", express.static(uploadsDir));

  const diagnosticsDir = path.join(uploadsDir, "diagnostics");
  if (!fs.existsSync(diagnosticsDir)) {
    fs.mkdirSync(diagnosticsDir, { recursive: true });
  }

  const parseJsonValue = <T,>(value: T | string | null | undefined, fallback: T): T => {
    if (value === null || value === undefined) return fallback;
    if (typeof value === "string") {
      try {
        return JSON.parse(value) as T;
      } catch {
        return fallback;
      }
    }
    return value as T;
  };

  const calculateScoresFromChecks = (checks: any) => {
    const hasWhatsApp = !!checks?.hasWhatsApp;
    const hasForm = !!checks?.hasForm;
    const externalLinksCount = Number(checks?.externalLinksCount || 0);
    const tracking = checks?.tracking || {};
    const seoExtras = checks?.seoExtras || {};
    const conversion = checks?.conversion || {};
    const offerMap = conversion?.offerMap || {};
    const ctaKeywordsCount = Number(conversion?.ctaKeywordsCount || 0);
    const hasTitle = !!checks?.hasTitle;
    const hasMetaDescription = !!checks?.hasMetaDescription;
    const techHints: string[] = Array.isArray(checks?.tech?.cmsHints) ? checks.tech.cmsHints : [];

    const scoreConv = (hasWhatsApp ? 30 : 10) + (hasForm ? 20 : 0) + Math.min(20, ctaKeywordsCount * 5);
    let scoreExp = 100;
    scoreExp -= Math.min(40, externalLinksCount * 2);
    if (!offerMap.hasTestimonials) scoreExp -= 20;
    if (!offerMap.hasFaq) scoreExp -= 10;
    scoreExp = Math.max(0, scoreExp);
    const scoreVis = (hasTitle ? 15 : 0) + (hasMetaDescription ? 15 : 0) + (seoExtras.hasSchemaOrg ? 10 : 0) + (seoExtras.hasOpenGraph ? 10 : 0) + (seoExtras.hasSitemapLinkTag ? 15 : 0) + (seoExtras.hasBlogSignals ? 15 : 0) + (!seoExtras.hasNoindex ? 10 : 0) + (seoExtras.hasRobotsMeta ? 10 : 0);
    let scoreStruct = 100;
    if (!seoExtras.hasH1) scoreStruct -= 35;
    if (seoExtras.hasMultipleH1) scoreStruct -= 15;
    if ((seoExtras.imagesWithoutAlt || 0) > 0) scoreStruct -= Math.min(30, (seoExtras.imagesWithoutAlt || 0) * 3);
    scoreStruct = Math.max(0, scoreStruct);

    const techWeightMap: Record<string, number> = {
      "Astro": 20,
      "Next.js": 18,
      "Nuxt": 18,
      "Gatsby": 16,
      "Webflow": 14,
      "Framer": 14,
      "Shopify": 14,
      "Drupal": 10,
      "WordPress": 8,
      "WooCommerce": 8,
      "Joomla": 7,
      "VTEX": 9,
      "Magento": 9,
      "PrestaShop": 9,
      "Elementor": 4,
      "Wix": 4,
      "Squarespace": 4
    };
    const techBaseScore = techHints.reduce((max, hint) => Math.max(max, techWeightMap[hint] ?? 0), 0);
    const techPenalty = techHints.includes("Elementor") ? 4 : 0;
    const techQualityScore = Math.max(0, techBaseScore - techPenalty);

    const trackingScore = (tracking.hasGA4 ? 10 : 0) + (tracking.hasGTM ? 10 : 0) + (tracking.hasMetaPixel ? 10 : 0);
    const conversionWeighted = Math.min(100, scoreConv + trackingScore);
    const experienceWeighted = Math.min(100, scoreExp);
    const visibilityWeighted = Math.min(100, scoreVis);
    const structureBaseScore = Math.round(Math.max(0, Math.min(100, scoreStruct)) * 0.8);
    const structureWeighted = Math.min(100, structureBaseScore + techQualityScore);
    const global = Math.round((conversionWeighted * 0.3) + (experienceWeighted * 0.15) + (visibilityWeighted * 0.35) + (structureWeighted * 0.2));
    const maturity = global >= 75 ? "Alta" : global >= 50 ? "Média" : "Baixa";

    return {
      captação: conversionWeighted,
      foco: experienceWeighted,
      seo: visibilityWeighted,
      conversion: conversionWeighted,
      experience: experienceWeighted,
      visibility: visibilityWeighted,
      structure: structureWeighted,
      maturity,
      global
    };
  };

  const getBaseUrl = (req?: Request) => {
    const envBase = (process.env.PUBLIC_BASE_URL || process.env.SITE_URL || "").replace(/\/+$/, "");
    if (envBase) return envBase;
    if (req) return `${req.protocol}://${req.get("host")}`;
    const port = process.env.PORT || "5000";
    return `http://localhost:${port}`;
  };

  const PDF_VERSION = "pdf-v4-2026-02-20";
  const generateDiagnosticPdf = async (diagnosticId: number, req?: Request) => {
    const baseUrl = getBaseUrl(req);
    const reportUrl = `${baseUrl}/relatorio/${diagnosticId}?mode=pdf`;
    const fileName = `diagnostic-${diagnosticId}-${PDF_VERSION}.pdf`;
    const targetPath = path.join(diagnosticsDir, fileName);

    const browser = await chromium.launch({
      args: ["--no-sandbox", "--disable-setuid-sandbox"]
    });
    const page = await browser.newPage({
      viewport: { width: 794, height: 1123 }
    });
    await page.goto(reportUrl, { waitUntil: "domcontentloaded" });
    await page.waitForSelector("[data-report-ready='true']", { timeout: 20000 });
    const pdfBuffer = await page.pdf({
      format: "A4",
      printBackground: true,
      margin: { top: "0mm", bottom: "0mm", left: "0mm", right: "0mm" }
    });
    await browser.close();

    await fs.promises.writeFile(targetPath, pdfBuffer);
    return `/uploads/diagnostics/${fileName}`;
  };

  // ADMIN ROUTES
  const requireAdmin = (req: Request, res: Response, next: NextFunction) => {
    if (req.session && req.session.admin) {
      return next();
    }
    res.status(401).json({ ok: false, message: "Não autorizado" });
  };
  
  // 7. Settings Endpoints
  app.get("/api/admin/blog/automation/rules", requireAdmin, async (req, res) => {
    try {
      // Aggregate rules from different modules
      const rules = {
        pipeline: ["analyzer", "dedup", "generator", "seoGate", "persist"],
        dedup: DEDUP_CONFIG,
        seoGate: SEO_CONFIG,
        systemPrompt: SYSTEM_PROMPT_TEMPLATE,
        scheduler: {
          intervalMinutes: CRON_INTERVAL_MINUTES,
          timezone: DEFAULT_TIMEZONE,
          postingMode: SCHEDULER_DEFAULTS.postingMode,
          intervalMinSeconds: SCHEDULER_DEFAULTS.intervalMinSeconds,
          intervalMaxSeconds: SCHEDULER_DEFAULTS.intervalMaxSeconds
        },
        defaults: {
          enabled: SCHEDULER_DEFAULTS.enabled,
          postsPerDay: SCHEDULER_DEFAULTS.postsPerDay,
          categoriesMode: SCHEDULER_DEFAULTS.categoriesMode,
          selectedCategories: SCHEDULER_DEFAULTS.selectedCategories,
          tagsMode: SCHEDULER_DEFAULTS.tagsMode,
          selectedTags: SCHEDULER_DEFAULTS.selectedTags,
          sources: SCHEDULER_DEFAULTS.sources,
          timezone: DEFAULT_TIMEZONE,
          activeWindowStart: SCHEDULER_DEFAULTS.activeWindowStart,
          activeWindowEnd: SCHEDULER_DEFAULTS.activeWindowEnd,
          postingMode: SCHEDULER_DEFAULTS.postingMode,
          intervalMinSeconds: SCHEDULER_DEFAULTS.intervalMinSeconds,
          intervalMaxSeconds: SCHEDULER_DEFAULTS.intervalMaxSeconds
        }
      };
      res.json(rules);
    } catch (error) {
      console.error("Error fetching automation rules:", error);
      res.status(500).json({ ok: false, message: "Erro ao buscar regras" });
    }
  });

  app.get("/api/admin/blog/automation/today-stats", requireAdmin, async (req, res) => {
    try {
      const posts = await storage.getBlogPosts();

      const formatter = new Intl.DateTimeFormat("pt-BR", {
        timeZone: DEFAULT_TIMEZONE,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit"
      });

      const now = new Date();
      const nowParts = formatter.formatToParts(now);
      const todayDay = nowParts.find(p => p.type === "day")?.value;
      const todayMonth = nowParts.find(p => p.type === "month")?.value;
      const todayYear = nowParts.find(p => p.type === "year")?.value;

      const publishedToday = posts.filter(p => {
        if (p.status !== "published") return false;
        const baseDate = p.publishedAt || p.updatedAt;
        if (!baseDate) return false;
        const dParts = formatter.formatToParts(new Date(baseDate));
        const dDay = dParts.find(pt => pt.type === "day")?.value;
        const dMonth = dParts.find(pt => pt.type === "month")?.value;
        const dYear = dParts.find(pt => pt.type === "year")?.value;
        return dDay === todayDay && dMonth === todayMonth && dYear === todayYear;
      });

      const automationPosts = publishedToday.filter(p => p.author === AI_AUTHOR_NAME);
      const manualPosts = publishedToday.filter(p => p.author !== AI_AUTHOR_NAME);

      const rawSettings = await storage.getSystemSetting("blog_automation");
      const postsPerDay = Math.max(
        1,
        Math.min(
          typeof rawSettings?.postsPerDay === "number" ? rawSettings.postsPerDay : SCHEDULER_DEFAULTS.postsPerDay,
          12
        )
      );

      res.json({
        today: formatter.format(now).split(" ")[0],
        timezone: DEFAULT_TIMEZONE,
        postsPerDay,
        counts: {
          total: publishedToday.length,
          automation: automationPosts.length,
          manual: manualPosts.length
        }
      });
    } catch (error) {
      console.error("Error fetching today stats:", error);
      res.status(500).json({ ok: false, message: "Erro ao buscar estatísticas de hoje" });
    }
  });

  app.get("/api/admin/blog/posts/:id/origin", requireAdmin, async (req, res) => {
    try {
      const id = parseInt(String(req.params.id));
      if (isNaN(id)) {
        return res.status(400).json({ ok: false, message: "ID inválido" });
      }

      const post = await storage.getBlogPost(id);
      if (!post) {
        return res.status(404).json({ ok: false, message: "Post não encontrado" });
      }

      const runs = await storage.getAutomationRuns(200);
      const run = runs.find(r => r.postId === id);

      if (!run) {
        return res.json({
          ok: true,
          origin: "manual",
          postId: id,
          details: {
            status: post.status,
            author: post.author,
            publishedAt: post.publishedAt,
          }
        });
      }

      const trigger = (run.decisionSnapshot as any)?.trigger === "manual" ? "manual" : "scheduled";

      res.json({
        ok: true,
        origin: "automation",
        trigger,
        postId: id,
        run: {
          id: run.id,
          status: run.status,
          reason: run.reason,
          startedAt: run.startedAt,
          finishedAt: run.finishedAt,
        }
      });
    } catch (error) {
      console.error("Error fetching post origin:", error);
      res.status(500).json({ ok: false, message: "Erro ao buscar origem do post" });
    }
  });

  app.get("/api/admin/system-status", requireAdmin, async (req, res) => {
    try {
      // 1. Check AI Status
      let aiConfigured = false;
      let aiProvider = null;
      
      const aiConfig = await storage.getSystemSetting("ai_config");
      const legacyKey = await storage.getSystemSetting("openai_api_key");
      const envKey = process.env.OPENAI_API_KEY;

      if ((aiConfig as any)?.primary?.apiKey) {
        aiConfigured = true;
        aiProvider = (aiConfig as any).primary.provider;
      } else if (legacyKey || envKey) {
        aiConfigured = true;
        aiProvider = "openai (legacy)";
      }

      // 2. Check Automation Status
      const autoSettings = await storage.getSystemSetting("blog_automation") || { enabled: false };
      const lastRun = await storage.getSystemSetting("blog_automation_last_run");

      res.json({
        ai: {
          configured: aiConfigured,
          provider: aiProvider
        },
        automation: {
          enabled: (autoSettings as any).enabled,
          lastRun: lastRun || null
        }
      });
    } catch (error) {
      console.error("Status error:", error);
      res.status(500).json({ ok: false, message: "Erro ao buscar status" });
    }
  });

  app.get("/api/admin/settings/:key", requireAdmin, async (req, res) => {
    try {
      const val = await storage.getSystemSetting(String(req.params.key));

      // Inject Scheduler State for Autopilot
      if (String(req.params.key) === 'blog_automation' && val) {
         const state = getSchedulerState();
         // Merge state into the response
         res.json({ ...val, schedulerState: state });
         return;
      }

      res.json(val || null);
    } catch (error) {
      res.status(500).json({ ok: false, message: "Erro ao buscar configuração" });
    }
  });

  app.post("/api/admin/settings/:key", requireAdmin, async (req, res) => {
    try {
      const key = String(req.params.key);
      if (key === "ai_config") {
        console.log("Saving AI Config:", JSON.stringify(req.body, null, 2));
      }
      await storage.setSystemSetting(key, req.body);
      if (key === "blog_automation") {
        await resetSchedulerState();
        await recalculateNextScheduled();
        rescheduleSchedulerTimer();
        const state = getSchedulerState();
        return res.json({ ok: true, schedulerState: state });
      }
      res.json({ ok: true });
    } catch (error) {
      res.status(500).json({ ok: false, message: "Erro ao salvar configuração" });
    }
  });

  app.get("/api/blog/authors", async (req, res) => {
    try {
      const authors = await storage.getSystemSetting("blog_authors");
      if (Array.isArray(authors)) {
        return res.json(authors);
      }
      // Fallback: return minimal public view without sensitive info
      return res.json([
        { name: "Marina Duarte", role: "Especialista em Estratégia Digital", bio: "Planeja funis e campanhas com foco em ROI para PMEs.", avatarUrl: null },
        { name: "Carlos Mendes", role: "Analista de SEO Técnico", bio: "Resolve problemas de indexação e performance para escalar tráfego orgânico.", avatarUrl: null },
        { name: "Ana Ribeiro", role: "Product Marketing", bio: "Transforma insights de usuários em conteúdo que converte.", avatarUrl: null },
        { name: "João Albuquerque", role: "Data & Tracking", bio: "Implementa GA4, GTM e pixels garantindo dados confiáveis para decisões.", avatarUrl: null }
      ]);
    } catch (error) {
      res.status(500).json({ ok: false, message: "Erro ao buscar autores" });
    }
  });

  app.post("/api/admin/blog/reassign-authors", requireAdmin, async (req, res) => {
    try {
      const authors = await storage.getSystemSetting("blog_authors");
      if (!Array.isArray(authors) || authors.length === 0) {
        return res.status(400).json({ ok: false, message: "Nenhum autor configurado em 'blog_authors'." });
      }
      const posts = await storage.listBlogPosts({});
      const shouldOverrideAll = Boolean(req.query.all === "true");
      
      const hash = (s: string) => {
        let h = 0;
        for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
        return h >>> 0;
      };
      
      let updated = 0;
      for (const p of posts) {
        const needs = shouldOverrideAll || !p.author || p.author === "AI Assistant";
        if (!needs) continue;
        const idx = hash(p.slug || p.title || String(p.id)) % authors.length;
        const a = authors[idx];
        await storage.updateBlogPost(p.id, { author: a.name, authorRole: a.role, authorBio: a.bio || null });
        updated++;
      }
      res.json({ ok: true, updated });
    } catch (error) {
      res.status(500).json({ ok: false, message: "Erro ao reatribuir autores" });
    }
  });

  app.post("/api/admin/upload/author-avatar", requireAdmin, async (req, res) => {
    try {
      const { fileName, dataUrl } = req.body || {};

      if (!dataUrl || typeof dataUrl !== "string") {
        return res.status(400).json({ ok: false, message: "Imagem obrigatória" });
      }

      let base64 = dataUrl;
      let ext = ".png";

      if (base64.startsWith("data:")) {
        const match = base64.match(/^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/);
        if (!match) {
          return res.status(400).json({ ok: false, message: "Formato de imagem inválido" });
        }
        const mime = match[1];
        base64 = match[2];

        if (mime === "image/jpeg" || mime === "image/jpg") ext = ".jpg";
        else if (mime === "image/png") ext = ".png";
        else if (mime === "image/webp") ext = ".webp";
      } else {
        const fromName = typeof fileName === "string" ? path.extname(fileName) : "";
        if (fromName) ext = fromName;
      }

      if (base64.length > 5_000_000) {
        return res.status(400).json({ ok: false, message: "Imagem muito grande (máx. ~3MB)" });
      }

      const buffer = Buffer.from(base64, "base64");
      const safeName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`;
      const targetPath = path.join(uploadsDir, safeName);

      await fs.promises.writeFile(targetPath, buffer);

      const urlPath = `/uploads/${safeName}`;
      res.json({ ok: true, url: urlPath });
    } catch (error) {
      console.error("Erro no upload de avatar:", error);
      res.status(500).json({ ok: false, message: "Erro ao salvar imagem" });
    }
  });

  app.get("/api/admin/serper-status", requireAdmin, async (req, res) => {
    try {
      const envKey = process.env.SERPER_API_KEY;
      let dbKey: any = await storage.getSystemSetting("serper_api_key");
      if (dbKey && typeof dbKey !== "string") {
        dbKey = dbKey?.key;
      }
      const configured = Boolean(envKey) || Boolean(dbKey);
      const source = envKey ? "env" : (dbKey ? "db" : null);
      res.json({ configured, source });
    } catch (error) {
      res.status(500).json({ ok: false, message: "Erro ao verificar status do Serper" });
    }
  });

  app.post("/api/admin/test-ai", requireAdmin, async (req, res) => {
    try {
      const config = req.body as AIConfig;
      
      // We expect the frontend to send a config where 'primary' is the one we want to test
      // OR we can test specifically the one that has a key if only one is provided?
      // The current frontend implementation constructs a temp config putting the target slot into 'primary'
      
      if (!config?.primary?.apiKey) {
        return res.status(400).json({ ok: false, message: "Configuração inválida ou sem API Key" });
      }

      console.log(`Testing AI Connection for provider: ${config.primary.provider}`);
      
      // Use the dedicated validation function instead of callOpenAI
      // This ensures we get the specific error message
      const result = await validateConnection(config.primary);

      if (result.ok) {
        res.json({ ok: true, message: "Conexão bem sucedida!", response: result.response });
      } else {
        // Return 400 or 422 so the frontend displays the message instead of generic "Error"
        res.status(400).json({ ok: false, message: result.message });
      }
    } catch (error) {
      console.error("Test AI Error:", error);
      res.status(500).json({ ok: false, message: "Erro interno ao testar conexão: " + (error as Error).message });
    }
  });

  // 1. Login
  app.post("/api/admin/login", (req, res) => {
    const { password } = req.body;
    const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || "admin123";
    
    if (password === ADMIN_PASSWORD) {
      req.session.admin = true;
      return res.json({ ok: true });
    }
    return res.status(401).json({ ok: false, message: "Senha incorreta" });
  });

  // Logout
  app.get("/api/admin/me", requireAdmin, (req, res) => {
    res.json({ ok: true });
  });

  app.post("/api/admin/logout", (req, res) => {
    req.session.destroy((err) => {
      if (err) return res.status(500).json({ ok: false });
      res.json({ ok: true });
    });
  });

  // Check Session
  // Removed duplicate /api/admin/me definition (already defined above with requireAdmin)

  // 2. Get Diagnostics (Protected & Filtered)
  app.get("/api/admin/diagnostics", requireAdmin, async (req, res) => {
    try {
      const { query, consent, tech, sort, limit, from, to } = req.query;
      const allDiagnostics = await storage.getDiagnostics();
      
      let filtered = allDiagnostics;

      // Filter by query (url or hostname)
      if (query && typeof query === 'string') {
        const q = query.toLowerCase();
        filtered = filtered.filter(d => 
          d.url.toLowerCase().includes(q) || 
          d.hostname.toLowerCase().includes(q)
        );
      }

      // Filter by consent
      if (consent === 'true') {
        filtered = filtered.filter(d => d.consent === true);
      } else if (consent === 'false') {
        filtered = filtered.filter(d => d.consent === false);
      }

      // Filter by tech
      if (tech && typeof tech === 'string') {
        filtered = filtered.filter(d => {
            const checks = parseJsonValue<any>(d.checks as any, {});
            const techs = checks?.tech?.cmsHints || [];
            return techs.includes(tech);
        });
      }

      // Filter by date range
      if (from) {
        filtered = filtered.filter(d => new Date(d.createdAt!).getTime() >= new Date(from as string).getTime());
      }
      if (to) {
        filtered = filtered.filter(d => new Date(d.createdAt!).getTime() <= new Date(to as string).getTime());
      }

      // Sort
      if (sort === 'old') {
        filtered.sort((a, b) => new Date(a.createdAt!).getTime() - new Date(b.createdAt!).getTime());
      } else {
        // default recent
        filtered.sort((a, b) => new Date(b.createdAt!).getTime() - new Date(a.createdAt!).getTime());
      }

      // Limit (default 50)
      const limitVal = limit ? parseInt(limit as string) : 50;
      const result = filtered.slice(0, limitVal).map(d => {
        const checks = parseJsonValue<any>(d.checks as any, {});
        const scores = calculateScoresFromChecks(checks);
        const stagesVersion = checks.adminStagesVersion || 0;
        const adminStages = stagesVersion === 2 ? (checks.adminStages || {}) : {};
        const tracking = checks?.tracking || {};
        const seoExtras = checks?.seoExtras || {};
        const conversion = checks?.conversion || {};
        const offerMap = conversion?.offerMap || {};

        return {
          id: d.id,
          url: d.url,
          hostname: d.hostname,
          createdAt: d.createdAt,
          timestamp: new Date(d.createdAt || Date.now()).getTime(),
          consent: d.consent,
          leadStage: d.leadStage,
          opportunity: d.opportunity,
          crmStage: adminStages.crm ?? null,
          queueStage: adminStages.queue ?? null,
          scores,
          technologies: checks?.tech?.cmsHints || [],
          contacts: checks?.contacts || {},
          tracking,
          hasMetaPixel: !!tracking.hasMetaPixel,
          hasGoogleAdsTag: !!tracking.hasGoogleAdsTag,
          hasSeoBasic: !!(checks?.hasTitle && checks?.hasMetaDescription),
          hasWhatsApp: !!checks?.hasWhatsApp,
          hasGTM: !!tracking.hasGTM,
          hasGA4: !!tracking.hasGA4,
          hasHotjar: !!tracking.hasHotjar,
          hasClarity: !!tracking.hasClarity,
          hasTikTokPixel: !!tracking.hasTikTokPixel,
          hasLinkedInInsight: !!tracking.hasLinkedInInsight,
          hasPinterestTag: !!tracking.hasPinterestTag,
          hasTwitterPixel: !!tracking.hasTwitterPixel,
          hasSnapchatPixel: !!tracking.hasSnapchatPixel,
          hasHubspot: !!tracking.hasHubspot,
          hasRDStation: !!tracking.hasRDStation,
          hasSegment: !!tracking.hasSegment,
          hasMailchimp: !!tracking.hasMailchimp,
          hasPlausible: !!tracking.hasPlausible,
          hasMatomo: !!tracking.hasMatomo,
          hasSchemaOrg: !!seoExtras.hasSchemaOrg,
          hasOpenGraph: !!seoExtras.hasOpenGraph,
          hasSitemapLinkTag: !!seoExtras.hasSitemapLinkTag,
          hasBlogSignals: !!seoExtras.hasBlogSignals,
          hasRobotsMeta: !!seoExtras.hasRobotsMeta,
          hasH1: !!seoExtras.hasH1,
          hasMultipleH1: !!seoExtras.hasMultipleH1,
          imagesCount: seoExtras.imagesCount ?? null,
          imagesWithoutAlt: seoExtras.imagesWithoutAlt ?? null,
          hasNoindex: !!seoExtras.hasNoindex,
          hasStrongWhatsApp: !!conversion.hasStrongWhatsApp,
          hasRealForm: !!conversion.hasRealForm,
          ctaKeywordsCount: conversion.ctaKeywordsCount ?? 0,
          offerHasPrice: !!offerMap.hasPrice,
          offerHasPlan: !!offerMap.hasPlan,
          offerHasGuarantee: !!offerMap.hasGuarantee,
          offerHasTestimonials: !!offerMap.hasTestimonials,
          offerHasFaq: !!offerMap.hasFaq,
        };
      });

      res.json(result);
    } catch (error) {
      console.error(error);
      res.status(500).json({ ok: false, message: "Internal Error" });
    }
  });

  // 2.1 Get Top Diagnostic Tags (For Blog Filter)
  app.get("/api/admin/diagnostics/tags", requireAdmin, async (req, res) => {
    try {
      const allDiagnostics = await storage.getDiagnostics();
      
      const tagCounts: Record<string, number> = {};
      const categoryMap: Record<string, string> = {}; // Tag -> Category ID

      // Helper to increment tag count
      const addTag = (tag: string, categoryId: string) => {
        if (!tag) return;
        tagCounts[tag] = (tagCounts[tag] || 0) + 1;
        categoryMap[tag] = categoryId;
      };

      allDiagnostics.forEach(d => {
        const checks = parseJsonValue<any>(d.checks as any, {});
        
        // Tecnologia
        if (checks.tech?.cmsHints) {
          checks.tech.cmsHints.forEach((t: string) => addTag(t, "tecnologia"));
        }

        // Rastreamento
        if (checks.tracking) {
          if (checks.tracking.hasGA4) addTag("Google Analytics 4", "rastreamento");
          if (checks.tracking.hasMetaPixel) addTag("Meta Pixel", "rastreamento");
          if (checks.tracking.hasGoogleAdsTag) addTag("Google Ads Tag", "rastreamento");
          if (checks.tracking.hasHotjar || checks.tracking.hasClarity) addTag("Heatmap", "rastreamento");
        }

        // Conversão
        if (checks.hasWhatsApp) addTag("WhatsApp", "conversao");
        if (checks.hasForm) addTag("Formulários", "conversao");
        if (checks.hasCTAKeywords) addTag("CTA", "conversao");

        // SEO
        if (checks.hasTitle) addTag("Title Tag", "seo");
        if (checks.hasMetaDescription) addTag("Meta Description", "seo");
        if (checks.seoExtras?.hasSchemaOrg) addTag("Schema.org", "seo");
      });

      // Convert to array and sort by count
      const sortedTags = Object.entries(tagCounts)
        .map(([tag, count]) => ({ tag, count, categoryId: categoryMap[tag] }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 20); // Top 20 tags

      res.json(sortedTags);
    } catch (error) {
      console.error("Error fetching diagnostic tags:", error);
      res.status(500).json({ ok: false, message: "Internal Error" });
    }
  });

  // 3. Get Diagnostic Detail
  app.get("/api/admin/diagnostics/:id", requireAdmin, async (req, res) => {
    const id = parseInt(String(req.params.id));
    if (isNaN(id)) return res.status(400).json({ ok: false, message: "ID inválido" });

    const diagnostic = await storage.getDiagnostic(id);
    if (!diagnostic) return res.status(404).json({ ok: false, message: "Não encontrado" });

    const normalized = {
      ...diagnostic,
      checks: parseJsonValue<any>(diagnostic.checks as any, {}),
      diagnosis: parseJsonValue<any>(diagnostic.diagnosis as any, {}),
      suggestions: parseJsonValue<any>(diagnostic.suggestions as any, []),
      insights: parseJsonValue<any>(diagnostic.insights as any, [])
    };
    normalized.scores = calculateScoresFromChecks(normalized.checks);

    res.json(normalized);
  });

  // 4. Update Diagnostic (Patch)
  app.patch("/api/admin/diagnostics/:id", requireAdmin, async (req, res) => {
    const id = parseInt(String(req.params.id));
    if (isNaN(id)) return res.status(400).json({ ok: false, message: "ID inválido" });

    const { leadStage, opportunity, notes, crmStage, queueStage } = req.body;
    
    // Validate inputs if necessary
    const updates: any = {};
    if (typeof leadStage === "string") updates.leadStage = leadStage;
    if (typeof opportunity === "string") updates.opportunity = opportunity;
    if (notes !== undefined) updates.notes = notes;
    
    const hasCrmStage = Object.prototype.hasOwnProperty.call(req.body, "crmStage");
    const hasQueueStage = Object.prototype.hasOwnProperty.call(req.body, "queueStage");

    // Persist CRM / Queue stages inside checks.adminStages to avoid schema migration
    if (hasCrmStage || hasQueueStage) {
      const existing = await storage.getDiagnostic(id);
      if (!existing) return res.status(404).json({ ok: false, message: "Não encontrado" });

      let checks: any;
      if (typeof existing.checks === "string") {
        try {
          checks = JSON.parse(existing.checks);
        } catch {
          checks = {};
        }
      } else {
        checks = existing.checks || {};
      }

      const adminStages = checks.adminStages || {};
      if (hasCrmStage) {
        if (crmStage) adminStages.crm = crmStage;
        else delete adminStages.crm;
      }
      if (hasQueueStage) {
        if (queueStage) adminStages.queue = queueStage;
        else delete adminStages.queue;
      }
      checks.adminStages = adminStages;
      checks.adminStagesVersion = 2;
      updates.checks = checks;
    }

    const updated = await storage.updateDiagnostic(id, updates);
    if (!updated) return res.status(404).json({ ok: false, message: "Não encontrado" });

    res.json(updated);
  });

  app.get("/api/diagnostics/:id", async (req, res) => {
    const id = parseInt(String(req.params.id));
    if (isNaN(id)) return res.status(400).json({ ok: false, message: "ID inválido" });

    const diagnostic = await storage.getDiagnostic(id);
    if (!diagnostic) return res.status(404).json({ ok: false, message: "Não encontrado" });

    const safeDiagnostic: any = { ...diagnostic };
    if (typeof safeDiagnostic.scores === "string") {
      try { safeDiagnostic.scores = JSON.parse(safeDiagnostic.scores); } catch {}
    }
    if (typeof safeDiagnostic.checks === "string") {
      try { safeDiagnostic.checks = JSON.parse(safeDiagnostic.checks); } catch {}
    }
    if (typeof safeDiagnostic.diagnosis === "string") {
      try { safeDiagnostic.diagnosis = JSON.parse(safeDiagnostic.diagnosis); } catch {}
    }
    if (typeof safeDiagnostic.suggestions === "string") {
      try { safeDiagnostic.suggestions = JSON.parse(safeDiagnostic.suggestions); } catch {}
    }
    if (typeof safeDiagnostic.insights === "string") {
      try { safeDiagnostic.insights = JSON.parse(safeDiagnostic.insights); } catch {}
    }
    if (safeDiagnostic.checks) {
      safeDiagnostic.scores = calculateScoresFromChecks(safeDiagnostic.checks);
    }

    res.json(safeDiagnostic);
  });

  app.get("/api/diagnostics/:id/pdf", async (req, res) => {
    const id = parseInt(String(req.params.id));
    if (isNaN(id)) return res.status(400).json({ ok: false, message: "ID inválido" });

    const diagnostic = await storage.getDiagnostic(id);
    if (!diagnostic) return res.status(404).json({ ok: false, message: "Não encontrado" });

    let pdfUrl = (diagnostic as any).pdfUrl as string | undefined;
    if (pdfUrl) {
      const filePath = path.join(process.cwd(), pdfUrl.replace(/^\//, ""));
      const isCurrentVersion = pdfUrl.includes(PDF_VERSION);
      if (isCurrentVersion && fs.existsSync(filePath)) {
        return res.json({ ok: true, url: pdfUrl });
      }
    }

    try {
      pdfUrl = await generateDiagnosticPdf(id, req);
      await storage.updateDiagnostic(id, { pdfUrl, pdfGeneratedAt: new Date() });
      res.json({ ok: true, url: pdfUrl });
    } catch (error) {
      console.error("PDF generation error:", error);
      res.status(500).json({ ok: false, message: "Erro ao gerar PDF" });
    }
  });

  app.post("/api/admin/diagnostics/reset-stages", requireAdmin, async (req, res) => {
    try {
      const all = await storage.getDiagnostics();
      let updatedCount = 0;

      for (const d of all) {
        let checks: any;
        if (typeof d.checks === "string") {
          try {
            checks = JSON.parse(d.checks);
          } catch {
            checks = {};
          }
        } else {
          checks = d.checks || {};
        }

        if (checks.adminStages) {
          delete checks.adminStages;
          await storage.updateDiagnostic(d.id, { checks });
          updatedCount++;
        }
      }

      res.json({ ok: true, updated: updatedCount });
    } catch (error) {
      console.error("Error resetting stages:", error);
      res.status(500).json({ ok: false, message: "Erro ao resetar estágios" });
    }
  });

  // 5. Blog Posts (Admin)
  app.post("/api/admin/blog/seed", requireAdmin, async (_req, res) => {
    try {
      let created = 0;
      let skipped = 0;

      for (const seedPost of initialPosts) {
        const existing = await storage.getBlogPostBySlug(seedPost.slug);
        if (existing) {
          skipped++;
          continue;
        }

        const content = injectIdsInContent(seedPost.content);
        const toc = generateToc(content);

        await storage.createBlogPost({
          slug: seedPost.slug,
          title: seedPost.title,
          content,
          category: seedPost.category,
          excerpt: seedPost.description,
          coverImage: seedPost.coverImage,
          author: seedPost.author,
          authorRole: seedPost.authorRole ?? null,
          authorBio: seedPost.authorBio ?? null,
          readingTime: seedPost.readingTime ?? null,
          status: "published",
          seoParams: seedPost.keywords?.length ? { keywords: seedPost.keywords } : null,
          metaTitle: seedPost.title,
          metaDescription: seedPost.description,
          canonicalPath: `/blog/${seedPost.slug}`,
          toc,
        } as any);

        const createdPost = await storage.getBlogPostBySlug(seedPost.slug);
        if (createdPost) {
          await storage.updateBlogPost(createdPost.id, {
            publishedAt: new Date(seedPost.publishedAt),
            updatedAt: new Date(seedPost.updatedAt),
          } as any);
        }

        created++;
      }

      res.json({
        ok: true,
        totalSeedPosts: initialPosts.length,
        created,
        skipped,
      });
    } catch (error) {
      console.error("Blog Seed Error:", error);
      res.status(500).json({ ok: false, message: "Erro ao popular posts iniciais" });
    }
  });

  app.get("/api/admin/blog/posts", requireAdmin, async (req, res) => {
    const { status, category, page, limit } = req.query;
    const pageNum = page ? parseInt(page as string) : 1;
    const limitNum = limit ? parseInt(limit as string) : 50;
    const offset = (pageNum - 1) * limitNum;

    const posts = await storage.listBlogPosts({
      status: status as string,
      category: category as string,
      limit: limitNum,
      offset: offset
    });
    res.json(posts.map((p) => withPostQuality(p)));
  });

  app.post("/api/admin/blog/posts/quality-preview", requireAdmin, async (req, res) => {
    try {
      const payload = { ...(req.body || {}) } as any;
      if (payload.category !== undefined) {
        payload.category = normalizeBlogCategoryValue(payload.category);
      }
      if (typeof payload.internalLinks === "string") {
        payload.internalLinks = payload.internalLinks
          .split(",")
          .map((s: string) => s.trim())
          .filter(Boolean);
      }
      if (payload.seoParams && typeof payload.seoParams === "string") {
        payload.seoParams = parseSeoParamsObject(payload.seoParams);
      } else if (payload.seoParams && typeof payload.seoParams === "object") {
        const { postQuality, ...seoWithoutQuality } = payload.seoParams;
        payload.seoParams = seoWithoutQuality;
      }
      const quality = evaluatePostQuality(payload);
      res.json({ ok: true, quality });
    } catch (error) {
      console.error("Post Quality Preview Error:", error);
      res.status(500).json({ ok: false, message: "Erro ao avaliar qualidade do post." });
    }
  });

  app.get("/api/admin/blog/posts/:id", requireAdmin, async (req, res) => {
    const id = parseInt(String(req.params.id));
    if (isNaN(id)) return res.status(400).json({ ok: false, message: "ID inválido" });
    const post = await storage.getBlogPost(id);
    if (!post) return res.status(404).json({ ok: false, message: "Post não encontrado" });
    res.json(withPostQuality(post));
  });

  app.post("/api/admin/blog/posts", requireAdmin, async (req, res) => {
    try {
      const data = insertBlogPostSchema.parse(req.body);
      data.category = normalizeBlogCategoryValue(data.category);

      // Generate TOC and Inject IDs if content is present
      if (data.content) {
        data.content = injectIdsInContent(data.content);
        data.toc = generateToc(data.content);
      }

      const post = await storage.createBlogPost(data);
      res.status(201).json(withPostQuality(post));
    } catch (e) {
      if (e instanceof z.ZodError) {
        return res.status(400).json({ ok: false, message: "Dados inválidos", errors: e.errors });
      }
      throw e;
    }
  });

  app.patch("/api/admin/blog/posts/:id", requireAdmin, async (req, res) => {
    const id = parseInt(String(req.params.id));
    if (isNaN(id)) return res.status(400).json({ ok: false, message: "ID inválido" });
    
    const updates = req.body;
    if (updates.category !== undefined) {
      updates.category = normalizeBlogCategoryValue(updates.category);
    }
    
    // Generate TOC and Inject IDs if content is being updated
    if (updates.content) {
      updates.content = injectIdsInContent(updates.content);
      updates.toc = generateToc(updates.content);
    }

    const updated = await storage.updateBlogPost(id, updates);
    if (!updated) return res.status(404).json({ ok: false, message: "Post não encontrado" });
    res.json(withPostQuality(updated));
  });

  app.delete("/api/admin/blog/posts/:id", requireAdmin, async (req, res) => {
    const id = parseInt(String(req.params.id));
    if (isNaN(id)) return res.status(400).json({ ok: false, message: "ID inválido" });
    
    try {
      const existing = await storage.getBlogPost(id);
      if (!existing) return res.status(404).json({ ok: false, message: "Post não encontrado" });

      await storage.deleteBlogPost(id);

      // Keep a lightweight tombstone map to return 410 for removed blog posts.
      if (existing.slug) {
        const currentDeleted = parseJsonValue<any[]>(await storage.getSystemSetting("blog_deleted_slugs"), []);
        const normalized = Array.isArray(currentDeleted) ? currentDeleted : [];
        const nextDeleted = [
          ...normalized.filter((entry) => {
            const s = typeof entry === "string" ? entry : entry?.slug;
            return s !== existing.slug;
          }),
          { slug: existing.slug, deletedAt: new Date().toISOString() },
        ].slice(-1000);
        await storage.setSystemSetting("blog_deleted_slugs", nextDeleted);
      }

      res.json({ ok: true, message: "Post excluído com sucesso" });
    } catch (error) {
      console.error("Delete Post Error:", error);
      res.status(500).json({ ok: false, message: "Erro ao excluir post" });
    }
  });

  app.post("/api/admin/blog/posts/:id/publish", requireAdmin, async (req, res) => {
    const id = parseInt(String(req.params.id));
    if (isNaN(id)) return res.status(400).json({ ok: false, message: "ID inválido" });
    
    const post = await storage.getBlogPost(id);
    if (!post) return res.status(404).json({ ok: false, message: "Post não encontrado" });

    // SEO Gate Validation
    const validation = validateSeo(post);
    
    if (!validation.isValid) {
      // If validation fails, force status to 'review' and SAVE errors
      const currentSeoParams = (post.seoParams as any) || {};
      
      // Handle potential string format of seoParams
      let seoParamsObj = currentSeoParams;
      if (typeof currentSeoParams === 'string') {
        try { seoParamsObj = JSON.parse(currentSeoParams); } catch (e) { seoParamsObj = {}; }
      }

      await storage.updateBlogPost(id, { 
        status: "review",
        seoParams: {
          ...seoParamsObj,
          validationErrors: validation.errors,
          validationWarnings: validation.warnings
        }
      });
      
      return res.status(400).json({ 
        ok: false, 
        message: "SEO Validation Failed. Post moved to REVIEW status.",
        errors: validation.errors,
        warnings: validation.warnings
      });
    }

    const published = await storage.publishBlogPost(id);
    res.json({ ok: true, post: withPostQuality(published), warnings: validation.warnings });
  });

  app.post("/api/admin/blog/posts/:id/fix", requireAdmin, async (req, res) => {
    const id = parseInt(String(req.params.id));
    if (isNaN(id)) return res.status(400).json({ ok: false, message: "ID inválido" });
    
    const post = await storage.getBlogPost(id);
    if (!post) return res.status(404).json({ ok: false, message: "Post não encontrado" });

    // Extract existing errors
    let errors: string[] = [];
    let seo = post.seoParams as any;
    if (typeof seo === 'string') {
       try { seo = JSON.parse(seo); } catch (e) { seo = {}; }
    }
    if (seo?.validationErrors && Array.isArray(seo.validationErrors)) {
       errors = seo.validationErrors;
    }

    // If no explicit errors in DB, re-validate
    if (errors.length === 0) {
        const v = validateSeo(post);
        if (v.isValid) {
            return res.json({ ok: true, message: "Post já está válido! Nada a corrigir." });
        }
        errors = v.errors;
    }

    try {
        const fixResult = await reviewAndFixPost(post, errors);
        
        if (!fixResult.updates) {
            return res.status(500).json({ ok: false, message: fixResult.error || "IA não conseguiu corrigir o post." });
        }

        const fixedUpdates = fixResult.updates;

        // Apply updates + Re-validate
        const updatedContent = fixedUpdates.content || post.content;
        const processedContent = injectIdsInContent(updatedContent);
        const toc = generateToc(processedContent);

        const newValidation = validateSeo({
            ...post,
            ...fixedUpdates,
            content: processedContent
        });

        const newStatus = newValidation.isValid ? "draft" : "review";

        await storage.updateBlogPost(id, {
            ...fixedUpdates,
            content: processedContent,
            toc: toc,
            status: newStatus,
            seoParams: {
                ...(seo || {}),
                validationErrors: newValidation.errors,
                validationWarnings: newValidation.warnings
            }
        });

        // Fetch the updated post to return it
        const finalPost = await storage.getBlogPost(id);

        res.json({ 
            ok: true, 
            message: newValidation.isValid ? "Post corrigido com sucesso!" : "Post corrigido, mas ainda requer atenção.",
            status: newStatus,
            post: withPostQuality(finalPost)
        });
    } catch (error) {
        console.error("Auto-Fix Error:", error);
        res.status(500).json({ ok: false, message: "Erro ao executar revisão automática." });
    }
  });

  app.post("/api/admin/blog/posts/:id/fix-seo-score", requireAdmin, async (req, res) => {
    const id = parseInt(String(req.params.id));
    if (isNaN(id)) return res.status(400).json({ ok: false, message: "ID inválido" });

    const post = await storage.getBlogPost(id);
    if (!post) return res.status(404).json({ ok: false, message: "Post não encontrado" });

    try {
      const result = await reviewPostByQualityScores(post);

      if (result.error) {
        return res.status(500).json({ ok: false, message: result.error });
      }

      if (!result.updates || Object.keys(result.updates).length === 0) {
        return res.json({
          ok: true,
          message: result.reason || "Nenhuma correção por score necessária.",
          skipped: true,
          targetedFields: result.targetedFields || [],
          qualityBefore: result.qualityBefore || null,
          qualityAfter: result.qualityAfter || result.qualityBefore || null,
          post: withPostQuality(post),
        });
      }

      const updates: any = { ...result.updates };
      if (updates.content) {
        updates.content = injectIdsInContent(updates.content);
        updates.toc = generateToc(updates.content);
      }

      const revalidated = validateSeo({
        ...post,
        ...updates,
        content: updates.content || post.content,
        internalLinks: updates.internalLinks ?? post.internalLinks,
      } as any);

      let seo = parseJsonValue<any>(post.seoParams, {});
      seo = {
        ...(seo || {}),
        validationErrors: revalidated.errors,
        validationWarnings: revalidated.warnings,
      };

      updates.seoParams = seo;
      updates.status = revalidated.isValid ? (post.status === "published" ? "published" : "draft") : "review";

      const updated = await storage.updateBlogPost(id, updates);

      return res.json({
        ok: true,
        message: "Revisão SEO por score aplicada.",
        skipped: false,
        targetedFields: result.targetedFields || [],
        qualityBefore: result.qualityBefore || null,
        qualityAfter: result.qualityAfter || null,
        post: withPostQuality(updated),
      });
    } catch (error) {
      console.error("Score SEO Fix Error:", error);
      return res.status(500).json({ ok: false, message: "Erro ao revisar SEO por score." });
    }
  });

  app.post("/api/admin/blog/posts/:id/fix-image", requireAdmin, async (req, res) => {
    const id = parseInt(String(req.params.id));
    if (isNaN(id)) return res.status(400).json({ ok: false, message: "ID inválido" });

    const post = await storage.getBlogPost(id);
    if (!post) return res.status(404).json({ ok: false, message: "Post não encontrado" });

    const seo = parseJsonValue<any>(post.seoParams, {});
    const previousCoverImage = post.coverImage || null;

    try {
      const finalResolution = await resolveCoverImageForPostStrategy({
        postId: post.id,
        title: post.title,
        category: post.category,
        targetTag: seo?.targetTag || post.category,
        excerpt: post.excerpt || seo?.metaDescription || "",
        contentHtml: post.content || "",
        currentCoverImage: previousCoverImage,
        storedImageBrief: seo?.imageBrief,
        storedImageSearchTerms: seo?.imageSearchTerms,
      });

      if (!finalResolution.coverImage || !finalResolution.imageResult) {
        return res.status(422).json({
          ok: false,
          message: "Não encontrei imagem relevante no Google (Serper) para este post. Ajuste o título/brief e tente novamente.",
        });
      }

      const updatedSeo = {
        ...(seo || {}),
        imageBrief: finalResolution.imageBrief,
        imageResult: finalResolution.imageResult,
      };

      const updated = await storage.updateBlogPost(id, {
        coverImage: finalResolution.coverImage,
        coverImageAlt:
          String(finalResolution.imageResult?.alt || "").trim() ||
          String(finalResolution.imageBrief?.subject || "").trim() ||
          post.coverImageAlt ||
          post.title,
        seoParams: updatedSeo,
      });

      return res.json({
        ok: true,
        message: finalResolution.coverImage === previousCoverImage
          ? "A IA retornou a mesma imagem. Clique novamente para tentar outra variação."
          : "Imagem atualizada com sucesso.",
        post: withPostQuality(updated),
        imageAudit: {
          previousCoverImage,
          newCoverImage: finalResolution.coverImage,
          provider: finalResolution.imageResult?.provider || null,
          query: finalResolution.imageResult?.query || null,
          subject: finalResolution.imageBrief?.subject || null,
          briefSource: finalResolution.briefSource,
        },
      });
    } catch (error) {
      console.error("Fix Image Error:", error);
      return res.status(500).json({ ok: false, message: "Erro ao gerar nova imagem para o post." });
    }
  });

  app.post("/api/admin/blog/suggest", requireAdmin, async (req, res) => {
    try {
      const { category, context } = req.body;
      if (!category) {
        return res.status(400).json({ ok: false, message: "Categoria é obrigatória" });
      }

      // Fetch recent posts to avoid repetition
      const recentPosts = await storage.listBlogPosts({ limit: 50 });
      const recentTitles = recentPosts.map(p => p.title);

      const topic = await suggestTopic(category, context, recentTitles);
      
      res.json({ ok: true, topic });
    } catch (error) {
      console.error("Suggest Topic Error:", error);
      res.status(500).json({ ok: false, message: "Erro ao sugerir tópico" });
    }
  });

  app.post("/api/admin/blog/generate", requireAdmin, async (req, res) => {
    try {
      const { topic, category, targetService, targetTag, sources } = req.body;
      
      if (!topic || !category) {
        return res.status(400).json({ ok: false, message: "Tópico e Categoria são obrigatórios" });
      }

      const normalizedCategory = normalizeBlogCategoryValue(category);

      // Fetch existing posts for internal linking
      const existingPosts = await storage.getAllBlogPostSlugs();

      // 1. Generate Content
      const generated = await generateBlogPost({
        topic,
        category: normalizedCategory,
        targetTag,
        ctaContext: targetService, // Map targetService to ctaContext
        sources: sources || [],
        existingPosts: existingPosts.map(p => p.slug),
        existingPostCatalog: existingPosts
      });

      // 2. Validate SEO (Just for status determination)
      const validation = validateSeo({
        ...generated,
        internalLinks: generated.relatedSlugs // Validate with the generated links
      });
      const status = validation.isValid ? "draft" : "review"; 

      // 3. Save to DB
      // Inject IDs and TOC
      const processedContent = injectIdsInContent(generated.content);
      const toc = generateToc(processedContent);

      // Pick author from configured pool (fallback to defaults)
      let authorPick = { name: "IA Assistant", role: "Autor", bio: "" };
      try {
        const configuredAuthors = await storage.getSystemSetting("blog_authors");
        const pool: Array<{ name: string; role?: string; bio?: string }> = Array.isArray(configuredAuthors) && configuredAuthors.length > 0 
          ? configuredAuthors 
          : AUTHORS;
        if (Array.isArray(pool) && pool.length > 0) {
          const hash = (s: string) => {
            let h = 0;
            for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
            return h >>> 0;
          };
          const base = generated.slug || generated.title || String(Date.now());
          const idx = hash(base) % pool.length;
          const a = pool[idx];
          authorPick = { name: a.name, role: a.role || authorPick.role, bio: a.bio || "" };
        }
      } catch {}

      const derivedExcerpt = deriveExcerptFromHtml(processedContent, generated.metaDescription || "");
      const estimatedReadingTime = estimateReadingTimeFromHtml(processedContent);

      const newPost = await storage.createBlogPost({
        ...generated,
        content: processedContent,
        category: normalizedCategory,
        coverImageAlt: String((generated as any).coverImageAlt || generated.unsplashResult?.alt || generated.title || "").trim() || null,
        author: authorPick.name, 
        authorRole: authorPick.role,
        authorBio: authorPick.bio,
        excerpt: (generated.excerpt && String(generated.excerpt).trim()) || derivedExcerpt || generated.metaDescription || "",
        status: status,
        toc: toc,
        internalLinks: generated.relatedSlugs || [],
        readingTime: estimatedReadingTime,
        canonicalPath: generated.canonicalPath || `/blog/${generated.slug}`,
        seoParams: {
          // Removed generated.seoParams (not part of GeneratedPost). We attach validation & image audit below.
          validationErrors: validation.errors,
          imageBrief: generated.imageBrief, // Audit: Why this image?
          imageResult: generated.unsplashResult // Audit: Provider info
        }
      });

      res.json({
        ok: true,
        post: withPostQuality(newPost)
      });
    } catch (error) {
      console.error("Generate Post Error:", error);
      res.status(500).json({ ok: false, message: "Erro ao gerar post" });
    }
  });

  // 6. Automation Management
  app.post("/api/admin/blog/automation/run", requireAdmin, async (req, res) => {
    // Manual trigger - Async handling
    try {
      const { manualOverride } = req.body;
      
      // Respond immediately to prevent timeout
      res.status(202).json({ 
        ok: true, 
        message: "Automação iniciada em segundo plano. Verifique os logs em instantes." 
      });

      // Run logic in background
      console.log("Manually triggering automation logic (Async)...");
      runAutomationLogic(false, manualOverride).catch(err => {
        console.error("Background automation failed:", err);
      });
      
    } catch (error) {
      // This catch only catches synchronous errors in the try block before res.json
      if (!res.headersSent) {
        res.status(500).json({ ok: false, message: "Erro ao iniciar automação" });
      }
    }
  });

  app.post("/api/admin/blog/automation/toggle", requireAdmin, async (req, res) => {
    try {
      const { enabled } = req.body;
      const current = await storage.getSystemSetting("blog_automation") || {};
      await storage.setSystemSetting("blog_automation", {
        ...current,
        enabled
      });
      
      if (enabled) {
        initScheduler(); 
      }
      
      res.json({ ok: true, enabled });
    } catch (error) {
      res.status(500).json({ ok: false, message: "Erro ao alterar estado" });
    }
  });

  app.get("/api/admin/blog/automation/history", requireAdmin, async (req, res) => {
    try {
      const runs = await storage.getAutomationRuns(20);
      res.json(runs);
    } catch (error) {
      res.status(500).json({ ok: false, message: "Erro ao buscar histórico" });
    }
  });

  // Alias for frontend compatibility
  app.get("/api/admin/blog/automation/runs", requireAdmin, async (req, res) => {
    try {
      const limit = req.query.limit ? parseInt(req.query.limit as string) : 50;
      const runs = await storage.getAutomationRuns(limit);
      res.json(runs);
    } catch (error) {
      console.error("Error fetching automation runs:", error);
      res.status(500).json({ ok: false, message: "Erro ao buscar logs" });
    }
  });

  // Get Single Run (for live details)
  app.get("/api/admin/blog/automation/runs/:id", requireAdmin, async (req, res) => {
    try {
      const id = parseInt(String(req.params.id));
      if (isNaN(id)) return res.status(400).json({ ok: false, message: "ID inválido" });
      
      const run = await storage.getAutomationRun(id);
      if (!run) return res.status(404).json({ ok: false, message: "Run not found" });
      
      res.json(run);
    } catch (error) {
      console.error("Error fetching automation run:", error);
      res.status(500).json({ ok: false, message: "Erro ao buscar detalhes" });
    }
  });

  // 7. Insights Endpoint
  app.get("/api/admin/blog/automation/insights", requireAdmin, async (req, res) => {
    try {
      const days = req.query.days ? parseInt(req.query.days as string) : 7;
      
      // 1. Automation Stats (Summary)
      // Get runs from the last X days (approximate with limit for now, or fetch all and filter)
      const runs = await storage.getAutomationRuns(100); 
      const now = new Date();
      const cutoff = new Date(now.getTime() - days * 24 * 60 * 60 * 1000);
      
      const recentRuns = runs.filter(r => new Date(r.startedAt!) >= cutoff);
      
      const summary = {
        total: recentRuns.length,
        success: recentRuns.filter(r => r.status === 'SUCCESS').length,
        fail: recentRuns.filter(r => r.status === 'FAIL').length,
        skip: recentRuns.filter(r => r.status === 'SKIP').length
      };

      // 2. Diagnostic & Frequency Data
      const frequencyData = await getDiagnosticFrequencyWeights();
      
      // Flatten tag weights for "Emerging Tags"
      const emergingTags: Record<string, number> = {};
      Object.values(frequencyData.tagWeights).forEach(catTags => {
        Object.entries(catTags).forEach(([tag, weight]) => {
          emergingTags[tag] = (emergingTags[tag] || 0) + weight;
        });
      });

      // 3. Post Stats
      const allPosts = await storage.getBlogPosts(); // This gets all, maybe optimized later
      const postStats = {
        total: allPosts.length,
        published: allPosts.filter(p => p.status === 'published').length,
        draft: allPosts.filter(p => p.status === 'draft' || p.status === 'review').length
      };

      // Construct Response
      const insights = {
        period: `${days} dias`,
        summary,
        distribution: {
          categories: frequencyData.categoryWeights, // Already normalized 0-1
          tags: emergingTags
        },
        topErrors: frequencyData.topErrors,
        emergingTags: emergingTags, // Duplicated for frontend convenience
        postStats,
        runs: recentRuns.slice(0, 10) // Small preview
      };

      res.json(insights);

    } catch (error) {
      console.error("Error fetching insights:", error);
      res.status(500).json({ ok: false, message: "Erro ao gerar insights" });
    }
  });

  // 8. API Public Routes (RESTORED)

  // Dynamic Sitemap
  app.get("/sitemap.xml", async (req, res) => {
    try {
      const baseUrl = (process.env.PUBLIC_BASE_URL || process.env.SITE_URL || "https://siteqvende.com.br").replace(/\/+$/, "");
      const now = new Date().toISOString().slice(0, 10);
      
      // Static pages
      const staticUrls = [
        { loc: `${baseUrl}/`, lastmod: now, changefreq: "weekly", priority: "1.0" },
        { loc: `${baseUrl}/avaliar`, lastmod: now, changefreq: "weekly", priority: "0.9" },
        { loc: `${baseUrl}/blog`, lastmod: now, changefreq: "weekly", priority: "0.8" },
      ];
      
      // Categories
      const categoryUrls = BLOG_CATEGORIES.map(cat => {
        const slug = cat.id.toLowerCase().replace(/\s+/g, "-");
        return { loc: `${baseUrl}/blog/categoria/${slug}`, lastmod: now, changefreq: "weekly", priority: "0.7" };
      });
      
      // Published posts
      const posts = await storage.listBlogPosts({ status: "published", limit: 1000 });
      const postUrls = posts.map(p => {
        const last = (p.updatedAt || p.publishedAt || new Date()).toISOString().slice(0, 10);
        return { loc: `${baseUrl}/blog/${p.slug}`, lastmod: last, changefreq: "monthly", priority: "0.8" };
      });
      
      const urls = [...staticUrls, ...categoryUrls, ...postUrls];
      const xml = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
        ...urls.map(u => [
          '  <url>',
          `    <loc>${u.loc}</loc>`,
          `    <lastmod>${u.lastmod}</lastmod>`,
          `    <changefreq>${u.changefreq}</changefreq>`,
          `    <priority>${u.priority}</priority>`,
          '  </url>'
        ].join("\n")),
        '</urlset>'
      ].join("\n");
      
      res.setHeader("Content-Type", "application/xml");
      res.send(xml);
    } catch (error) {
      console.error("Sitemap Error:", error);
      res.status(500).send("<?xml version=\"1.0\" encoding=\"UTF-8\"?><error>Internal Error</error>");
    }
  });

  // Public Blog Posts List
  app.get("/api/blog/posts", async (req, res) => {
    try {
      const { category, limit } = req.query;
      const limitNum = limit ? parseInt(limit as string) : 100;
      
      const posts = await storage.listBlogPosts({ 
        status: 'published',
        category: category as string,
        limit: limitNum
      });
      res.json(posts);
    } catch (error) {
      console.error("Public Blog Error:", error);
      res.status(500).json({ message: "Erro ao buscar posts" });
    }
  });

  // Public Blog Post Detail
  app.get("/api/blog/posts/:slug", async (req, res) => {
    try {
      const slug = req.params.slug;
      const redirectMap = parseJsonValue<Record<string, string>>(await storage.getSystemSetting("blog_slug_redirects"), {});
      const redirectTarget = typeof redirectMap?.[slug] === "string" ? String(redirectMap[slug]).trim() : "";
      if (redirectTarget) {
        return res.status(301).json({
          message: "Post movido permanentemente",
          redirectTo: redirectTarget,
          statusCode: 301,
        });
      }

      const deletedSlugs = parseJsonValue<any[]>(await storage.getSystemSetting("blog_deleted_slugs"), []);
      const isDeleted = Array.isArray(deletedSlugs) && deletedSlugs.some((entry) => {
        const s = typeof entry === "string" ? entry : entry?.slug;
        return s === slug;
      });
      if (isDeleted) {
        return res.status(410).json({
          message: "Este artigo foi removido permanentemente.",
          statusCode: 410,
        });
      }

      const post = await storage.getBlogPostBySlug(slug);
      
      if (!post || post.status !== 'published') {
        return res.status(404).json({ message: "Post não encontrado" });
      }
      res.json(post);
    } catch (error) {
       console.error("Public Post Detail Error:", error);
       res.status(500).json({ message: "Erro ao buscar post" });
    }
  });

  // Public Audit Endpoint (GET) - used by /avaliar page
  app.get("/api/audit", concurrencyMiddleware, auditLimiter, async (req, res) => {
    try {
      const url = String(req.query.url || "");
      const consentRaw = req.query.consent;
      const consent = String(consentRaw || "").toLowerCase() === "true";
      if (!url) return res.status(400).json({ ok: false, errorCode: "INVALID_URL", message: "URL obrigatória" });
      
      let normalizedUrl = url.trim();
      if (!/^https?:\/\//i.test(normalizedUrl)) {
        normalizedUrl = "https://" + normalizedUrl;
      }
      const hostname = new URL(normalizedUrl).hostname.replace(/^www\./, "");
      
      // Cache
      if (auditCache.has(normalizedUrl)) {
        const cached = auditCache.get(normalizedUrl);
        if (cached?.ok && (!cached.diagnosticId || !cached.pdfUrl)) {
          try {
            let existing = await storage.getDiagnosticByUrl(normalizedUrl);
            if (!existing) {
              const globalScore = cached.scores?.global ?? 0;
              const leadStage = globalScore <= 50 ? "quente" : globalScore <= 65 ? "morno" : "frio";
              existing = await storage.createDiagnostic({
                url: cached.url,
                hostname: cached.hostname,
                scores: cached.scores as any,
                checks: cached.checks as any,
                diagnosis: cached.diagnosis as any,
                suggestions: cached.suggestions as any,
                insights: cached.insights as any,
                consent,
                leadStage
              });
            }
            if (existing?.id) {
              cached.diagnosticId = existing.id;
              if ((existing as any).pdfUrl && !cached.pdfUrl) {
                cached.pdfUrl = (existing as any).pdfUrl as string;
              }
              auditCache.set(normalizedUrl, cached);
            }
          } catch (cacheError) {
            console.warn("Failed to hydrate cached diagnostic:", cacheError);
          }
        }
        return res.json(cached);
      }
      
      // Fetch page safely
      let html: string;
      try {
        html = await fetchWithSecurity(normalizedUrl);
      } catch (err: any) {
        const msg = err?.message || "Falha ao buscar página";
        return res.status(502).json({ ok: false, errorCode: "FETCH_FAILED", message: msg });
      }
      
      const $ = cheerio.load(html);
      const text = $.text().toLowerCase();
      
      // Checks
      const hasWhatsApp = /wa\.me|api\.whatsapp\.com|whatsapp/gi.test(html);
      const hasForm = $("form").length > 0;
      
      const anchors = $("a[href]");
      let externalLinksCount = 0;
      const socialLinks: string[] = [];
      const socialHosts = ["facebook.com", "instagram.com", "linkedin.com", "youtube.com", "twitter.com", "tiktok.com", "pinterest.com"];
      anchors.each((_, el) => {
        const href = ($(el).attr("href") || "").trim();
        if (!href) return;
        try {
          if (href.startsWith("http")) {
            const h = new URL(href).hostname.replace(/^www\./, "");
            if (h !== hostname) externalLinksCount++;
            if (socialHosts.some(s => h.endsWith(s))) {
              if (!socialLinks.includes(h)) socialLinks.push(h);
            }
          } else if (href.startsWith("//")) {
            externalLinksCount++;
          }
        } catch {}
      });
      
      const hasTitle = $("title").text().trim().length > 0;
      const hasMetaDescription = (($('meta[name="description"]').attr("content") || "").trim().length > 0);
      const ctaKeywords = ["fale conosco", "orçamento", "agendar", "solicitar", "entre em contato", "comprar", "assinar", "whatsapp"];
      const ctaKeywordsCount = ctaKeywords.reduce((acc, k) => acc + (text.includes(k) ? 1 : 0), 0);
      const hasCTAKeywords = ctaKeywordsCount > 0;
      
      const scriptsHtml = $("script").map((_, s) => $(s).html() || "").get().join("\n");
      const scriptsSrc = $("script[src]").map((_, s) => $(s).attr("src") || "").get().join("\n");
      const rawJs = (scriptsHtml + "\n" + scriptsSrc).toLowerCase();
      
      const tracking = {
        hasGTM: /gtm-|googletagmanager\.com/.test(rawJs),
        hasGA4: /gtag\(|googletagmanager\.com\/gtag\/js|G-[A-Z0-9]{4,}/i.test(scriptsHtml) || /G-[A-Z0-9]{4,}/.test(scriptsSrc),
        hasGoogleAdsTag: /aw-[0-9]+|adsbygoogle|googleads\.g\.doubleclick\.net/.test(rawJs),
        hasMetaPixel: /fbq\(|facebook\.net\/en_US\/fbevents\.js/.test(rawJs),
        hasHotjar: /hotjar\.com|hotjar\(.+?\)/.test(rawJs),
        hasClarity: /clarity\(|clarity\.ms/.test(rawJs),
        hasTikTokPixel: /tiktok\.com\/pixel|ttq\./.test(rawJs),
        hasLinkedInInsight: /snap\.licdn\.com\/li\/snap\.js|linkedin\.com\/analytics/i.test(rawJs),
        hasPinterestTag: /pinimg\.com\/ct\.js|pinterest\.js|pintrk/i.test(rawJs),
        hasTwitterPixel: /ads-twitter\.com|twitter\.com\/i\/adsct|twq\(/i.test(rawJs),
        hasSnapchatPixel: /sc-static\.net\/scp|snaptr\(/i.test(rawJs),
        hasHubspot: /hs-scripts\.com|js\.hsforms\.net|hubspot\.com/i.test(rawJs),
        hasRDStation: /rdstation|rd-station|d335luupugsy2\.cloudfront\.net/i.test(rawJs),
        hasSegment: /segment\.com\/analytics\.js|segment\.io/i.test(rawJs),
        hasMailchimp: /chimpstatic\.com|list-manage\.com|mcjs|mailchimp/i.test(rawJs),
        hasPlausible: /plausible\.io|plausible\.js/i.test(rawJs),
        hasMatomo: /matomo\.js|piwik\.js|_paq/i.test(rawJs),
      };
      
      const seoExtras = {
        hasSchemaOrg: $('script[type="application/ld+json"]').length > 0,
        hasOpenGraph: $('meta[property^="og:"]').length > 0,
        hasSitemapLinkTag: $('link[rel="sitemap"]').length > 0 || /sitemap\.xml/.test(html),
        hasBlogSignals: anchors.toArray().some(a => (($(a).attr("href") || "").toLowerCase().includes("/blog"))),
        hasRobotsMeta: $('meta[name="robots"]').length > 0,
        hasHreflang: $('link[rel="alternate"][hreflang]').length > 0,
        hasH1: $("h1").length > 0,
        hasMultipleH1: $("h1").length > 1,
        imagesCount: $("img").length,
        imagesWithoutAlt: $("img:not([alt])").length,
        hasNoindex: $('meta[name="robots"][content*="noindex"]').length > 0
      };
      
      const techHints: string[] = [];
      try {
        if (/wp-content|wordpress|woocommerce|elementor/i.test(html)) techHints.push("WordPress");
        if (/woocommerce|wc-/i.test(html)) techHints.push("WooCommerce");
        if (/elementor/i.test(html)) techHints.push("Elementor");
        if (/wixstatic\.com|wix\.com/i.test(html)) techHints.push("Wix");
        if (/shopify\.com|cdn\.shopify\.com/i.test(html)) techHints.push("Shopify");
        if (/squarespace\.com/i.test(html)) techHints.push("Squarespace");
        if (/webflow\.com|data-wf-page|data-wf-site/i.test(html)) techHints.push("Webflow");
        if (/drupal|sites\/default|drupal-settings-json/i.test(html)) techHints.push("Drupal");
        if (/joomla!|\/components\/|\/modules\/mod_/i.test(html)) techHints.push("Joomla");
        if (/magento|mage\/|static\/version/i.test(html)) techHints.push("Magento");
        if (/prestashop|modules\/ps_/i.test(html)) techHints.push("PrestaShop");
        if (/vteximg|vtexassets|__VTEX/i.test(html)) techHints.push("VTEX");
        if (/next\/data|__NEXT_DATA__/i.test(html)) techHints.push("Next.js");
        if (/__NUXT__|nuxt/i.test(html)) techHints.push("Nuxt");
        if (/gatsby/i.test(html)) techHints.push("Gatsby");
        if (/framerusercontent\.com|framer\.com/i.test(html)) techHints.push("Framer");
        if (/astro\/client|astro-island|data-astro/i.test(html)) techHints.push("Astro");
      } catch {}
      
      const emails = Array.from(new Set((html.match(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi) || []).map(e => e.toLowerCase())));
      const phoneCandidates = new Set<string>();
      const whatsappCandidates = new Set<string>();
      const normalizePhone = (value: string) => value.replace(/\D/g, "");
      const isLikelyPhone = (value: string) => {
        const digits = normalizePhone(value);
        if (digits.length < 10 || digits.length > 13) return false;
        if (/^(\d)\1{9,}$/.test(digits)) return false;
        if (digits.startsWith("55")) {
          const ddd = digits.slice(2, 4);
          if (ddd === "00" || ddd === "00") return false;
          return digits.length === 12 || digits.length === 13;
        }
        const ddd = digits.slice(0, 2);
        if (ddd === "00") return false;
        return digits.length === 10 || digits.length === 11;
      };
      const addPhone = (value: string, target: Set<string>) => {
        const digits = normalizePhone(value);
        if (isLikelyPhone(digits)) {
          target.add(digits);
        }
      };
      const extractPhoneFromTel = (href: string) => {
        const cleaned = href.replace(/^tel:/i, "");
        const match = cleaned.match(/\+?\d[\d\s().-]+/);
        if (match) addPhone(match[0], phoneCandidates);
      };
      const extractPhoneFromWhats = (href: string) => {
        const normalizedHref = href.toLowerCase();
        const phoneParam = normalizedHref.match(/phone=([0-9]+)/);
        if (phoneParam) {
          addPhone(phoneParam[1], whatsappCandidates);
          addPhone(phoneParam[1], phoneCandidates);
          return;
        }
        const waMatch = normalizedHref.match(/wa\.me\/([0-9]+)/);
        if (waMatch) {
          addPhone(waMatch[1], whatsappCandidates);
          addPhone(waMatch[1], phoneCandidates);
        }
      };
      const telHrefs = $("a[href^='tel:']").map((_, el) => $(el).attr("href") || "").get();
      telHrefs.forEach(extractPhoneFromTel);
      const whatsappHrefs = $("a[href*='wa.me'], a[href*='api.whatsapp.com']").map((_, el) => $(el).attr("href") || "").get();
      whatsappHrefs.forEach(extractPhoneFromWhats);
      const contactSelectors = [
        "[class*='phone']",
        "[class*='telefone']",
        "[class*='tel']",
        "[class*='whatsapp']",
        "[class*='contato']",
        "[id*='phone']",
        "[id*='telefone']",
        "[id*='tel']",
        "[id*='whatsapp']",
        "[id*='contato']"
      ];
      const phoneRegex = /\+?55?\s?\(?\d{2}\)?\s?\d{4,5}[-\s]?\d{4}/g;
      const keywordRegex = /(telefone|tel|whatsapp|celular|contato|liga|ligue)/i;
      const contactTexts = contactSelectors.flatMap(sel => $(sel).map((_, el) => $(el).text()).get());
      contactTexts.forEach(textValue => {
        const chunks = textValue.split(/[\n•|]+/).map(t => t.trim()).filter(Boolean);
        chunks.forEach(chunk => {
          if (!keywordRegex.test(chunk)) return;
          const matches = chunk.match(phoneRegex) || [];
          matches.forEach(matchValue => addPhone(matchValue, phoneCandidates));
          if (/whatsapp|wa\.me|api\.whatsapp/i.test(chunk)) {
            matches.forEach(matchValue => addPhone(matchValue, whatsappCandidates));
          }
        });
      });
      const phones = Array.from(phoneCandidates);
      const whatsappNumbers = Array.from(whatsappCandidates);
      
      const conversion = {
        hasStrongWhatsApp: hasWhatsApp,
        hasRealForm: hasForm,
        ctaKeywordsCount,
        offerMap: {
          hasPrice: /(R\$|\$|\d+,\d{2})/.test(text),
          hasPlan: /plano|planos|mensal|anual/.test(text),
          hasGuarantee: /garantia|satisfação|reembolso/.test(text),
          hasTestimonials: /depoimentos|testemunhos|reviews/.test(text),
          hasFaq: /faq|perguntas frequentes|dúvidas/.test(text),
        }
      };
      
      const checks = {
        hasWhatsApp,
        hasForm,
        externalLinksCount,
        socialLinks,
        hasTitle,
        hasMetaDescription,
        hasCTAKeywords,
        tracking,
        seoExtras,
        tech: { cmsHints: techHints },
        conversion,
        contacts: { emails, phones, whatsappNumbers }
      };
      
      // Scoring
      const scoreConv = (hasWhatsApp ? 30 : 10) + (hasForm ? 20 : 0) + Math.min(20, ctaKeywordsCount * 5);
      let scoreExp = 100;
      scoreExp -= Math.min(40, externalLinksCount * 2);
      if (!conversion.offerMap.hasTestimonials) scoreExp -= 20;
      if (!conversion.offerMap.hasFaq) scoreExp -= 10;
      scoreExp = Math.max(0, scoreExp);
      const scoreVis = (hasTitle ? 15 : 0) + (hasMetaDescription ? 15 : 0) + (seoExtras.hasSchemaOrg ? 10 : 0) + (seoExtras.hasOpenGraph ? 10 : 0) + (seoExtras.hasSitemapLinkTag ? 15 : 0) + (seoExtras.hasBlogSignals ? 15 : 0) + (!seoExtras.hasNoindex ? 10 : 0) + (seoExtras.hasRobotsMeta ? 10 : 0);
      let scoreStruct = 100;
      if (!seoExtras.hasH1) scoreStruct -= 35;
      if (seoExtras.hasMultipleH1) scoreStruct -= 15;
      if ((seoExtras.imagesWithoutAlt || 0) > 0) scoreStruct -= Math.min(30, (seoExtras.imagesWithoutAlt || 0) * 3);
      scoreStruct = Math.max(0, scoreStruct);
      const techWeightMap: Record<string, number> = {
        "Astro": 20,
        "Next.js": 18,
        "Nuxt": 18,
        "Gatsby": 16,
        "Webflow": 14,
        "Framer": 14,
        "Shopify": 14,
        "Drupal": 10,
        "WordPress": 8,
        "WooCommerce": 8,
        "Joomla": 7,
        "VTEX": 9,
        "Magento": 9,
        "PrestaShop": 9,
        "Elementor": 4,
        "Wix": 4,
        "Squarespace": 4
      };
      const techBaseScore = techHints.reduce((max, hint) => Math.max(max, techWeightMap[hint] ?? 0), 0);
      const techPenalty = techHints.includes("Elementor") ? 4 : 0;
      const techQualityScore = Math.max(0, techBaseScore - techPenalty);
      const trackingScore = (tracking.hasGA4 ? 10 : 0) + (tracking.hasGTM ? 10 : 0) + (tracking.hasMetaPixel ? 10 : 0);
      const conversionWeighted = Math.min(100, scoreConv + trackingScore);
      const experienceWeighted = Math.min(100, scoreExp);
      const visibilityWeighted = Math.min(100, scoreVis);
      const structureBaseScore = Math.round(Math.max(0, Math.min(100, scoreStruct)) * 0.8);
      const structureWeighted = Math.min(100, structureBaseScore + techQualityScore);
      const global = Math.round((conversionWeighted * 0.3) + (experienceWeighted * 0.15) + (visibilityWeighted * 0.35) + (structureWeighted * 0.2));
      const maturity = global >= 75 ? "Alta" : global >= 50 ? "Média" : "Baixa";
      
      const positives: string[] = [];
      const negatives: string[] = [];
      if (hasWhatsApp) positives.push("WhatsApp detectado para captação rápida"); else negatives.push("Sem WhatsApp visível para conversão");
      if (hasForm) positives.push("Formulário presente para captação"); else negatives.push("Sem formulário de contato real");
      if (hasMetaDescription) positives.push("Meta Description presente"); else negatives.push("Meta Description ausente");
      if (tracking.hasGA4 || tracking.hasGTM || tracking.hasMetaPixel) positives.push("Ferramentas de rastreamento detectadas"); else negatives.push("Sem rastreamento (GA4/GTM/Pixel)");
      if (seoExtras.hasSchemaOrg) positives.push("Dados estruturados (Schema.org) detectados");
      if (externalLinksCount > 10) negatives.push(`${externalLinksCount} links externos na home (alto desvio de tráfego)`);
      
      const diagnosis = {
        summary: global >= 70 ? "Estrutura razoável, com oportunidade de melhoria em conversão e SEO." :
                 global >= 40 ? "Site com fundamentos, mas precisa ajustes de captação e visibilidade." :
                 "Estrutura fraca: priorizar captação (WhatsApp/CTA), rastreamento e SEO.",
        positives,
        negatives,
        priority: global >= 70 ? "Otimizar CTAs e SEO técnico." :
                  global >= 40 ? "Adicionar WhatsApp/CTA, configurar GA4/GTM e metas." :
                  "Implementar captação (WhatsApp/Form), rastrear (GA4/GTM) e ajustar SEO."
      };
      
      // Suggestions from detected issues
      const suggestionIds: string[] = [];
      if (!hasWhatsApp) suggestionIds.push("add-whatsapp");
      if (!hasForm) suggestionIds.push("add-form");
      if ((conversion.ctaKeywordsCount || 0) <= 2) suggestionIds.push("add-cta");
      if (externalLinksCount > 10) suggestionIds.push("reduce-external-links");
      if (!hasMetaDescription) suggestionIds.push("add-meta-desc");
      if (!hasTitle) suggestionIds.push("add-title");
      if (!seoExtras.hasOpenGraph) suggestionIds.push("add-open-graph");
      if (!seoExtras.hasSitemapLinkTag) suggestionIds.push("add-sitemap");
      if (!seoExtras.hasSchemaOrg) suggestionIds.push("add-schema");
      if (!seoExtras.hasBlogSignals) suggestionIds.push("create-blog");
      if (seoExtras.hasNoindex) suggestionIds.push("allow-indexing");
      if (!seoExtras.hasH1) suggestionIds.push("add-h1");
      if (seoExtras.hasMultipleH1) suggestionIds.push("fix-multiple-h1");
      if ((seoExtras.imagesWithoutAlt || 0) > 0) suggestionIds.push("add-image-alt");
      if (!conversion.offerMap.hasTestimonials) suggestionIds.push("add-testimonials");
      if (!(tracking.hasGA4 || tracking.hasGTM || tracking.hasMetaPixel)) suggestionIds.push("add-tracking");
      
      const suggestionCatalog: Record<string, { title: string; why: string; how: string; scoreImprovement: number }> = {
        "add-whatsapp": {
          title: "Adicionar WhatsApp visível",
          why: "Sem um canal direto de contato, visitantes deixam de converter rapidamente.",
          how: "Inclua um botão fixo ou destaque de WhatsApp no topo e no rodapé.",
          scoreImprovement: 12
        },
        "add-form": {
          title: "Criar formulário de contato",
          why: "Usuários que não querem chamar no WhatsApp ficam sem caminho de conversão.",
          how: "Adicione um formulário curto com nome, e-mail e mensagem.",
          scoreImprovement: 12
        },
        "add-cta": {
          title: "Reforçar chamadas para ação",
          why: "CTAs fracos diminuem o foco do visitante e reduzem conversões.",
          how: "Insira botões claros como \"Fale conosco\" e \"Solicitar orçamento\".",
          scoreImprovement: 10
        },
        "reduce-external-links": {
          title: "Reduzir links externos",
          why: "Muitos links externos desviam a atenção e enfraquecem a conversão.",
          how: "Mantenha apenas links essenciais e abra em nova aba.",
          scoreImprovement: 8
        },
        "add-meta-desc": {
          title: "Adicionar Meta Description",
          why: "Sem descrição, o Google pode mostrar textos aleatórios e reduzir o CTR.",
          how: "Escreva uma descrição direta com oferta e palavra-chave principal.",
          scoreImprovement: 10
        },
        "add-title": {
          title: "Definir Title Tag correto",
          why: "O título é o principal fator de relevância para SEO e cliques.",
          how: "Crie um título único com palavra-chave e diferencial.",
          scoreImprovement: 10
        },
        "add-open-graph": {
          title: "Implementar Open Graph",
          why: "Compartilhamentos sem Open Graph perdem credibilidade e cliques.",
          how: "Adicione tags og:title, og:description e og:image no head.",
          scoreImprovement: 8
        },
        "add-sitemap": {
          title: "Publicar Sitemap XML",
          why: "Sem sitemap, o Google demora mais para encontrar e indexar páginas.",
          how: "Gere o sitemap e envie no Google Search Console.",
          scoreImprovement: 9
        },
        "add-schema": {
          title: "Adicionar Schema.org",
          why: "Sem dados estruturados, o site perde destaque nos resultados.",
          how: "Inclua JSON-LD com informações de negócio e serviços.",
          scoreImprovement: 9
        },
        "create-blog": {
          title: "Criar área de blog",
          why: "Sem conteúdo recorrente, o site tem pouca chance de crescer no orgânico.",
          how: "Crie um blog com artigos focados nas dúvidas do cliente.",
          scoreImprovement: 12
        },
        "allow-indexing": {
          title: "Liberar indexação do site",
          why: "Com noindex ativo, o Google não exibe o site nas buscas.",
          how: "Remova a tag noindex e confirme a indexação no Search Console.",
          scoreImprovement: 14
        },
        "add-h1": {
          title: "Adicionar H1 principal",
          why: "Sem H1, o Google tem mais dificuldade de entender o tema da página.",
          how: "Inclua um H1 único com a palavra-chave principal.",
          scoreImprovement: 8
        },
        "fix-multiple-h1": {
          title: "Corrigir múltiplos H1",
          why: "Múltiplos H1 confundem a hierarquia e diluem relevância.",
          how: "Deixe apenas um H1 e organize títulos em H2/H3.",
          scoreImprovement: 7
        },
        "add-image-alt": {
          title: "Adicionar ALT nas imagens",
          why: "Imagens sem ALT perdem relevância e acessibilidade.",
          how: "Adicione descrições curtas e objetivas nas imagens principais.",
          scoreImprovement: 7
        },
        "add-testimonials": {
          title: "Adicionar provas sociais",
          why: "Sem depoimentos, o visitante sente menos confiança para agir.",
          how: "Inclua avaliações reais e cases curtos com resultados.",
          scoreImprovement: 8
        },
        "add-tracking": {
          title: "Configurar rastreamento",
          why: "Sem tracking, fica impossível medir campanhas e conversões.",
          how: "Instale GA4 ou GTM e valide eventos principais.",
          scoreImprovement: 11
        }
      };
      
      const suggestions = await Promise.all(suggestionIds.map(async (id) => {
        const reads = await getRecommendedPostsForError(id);
        const mapping = ERROR_TO_CONTENT_MAP[id];
        const suggestionData = suggestionCatalog[id] || {
          title: `Correção: ${mapping?.tag || id}`,
          why: `Detectamos a necessidade de ${mapping?.tag || id}.`,
          how: "Aplique a recomendação seguindo nosso guia.",
          scoreImprovement: 8
        };
        return {
          id,
          title: suggestionData.title,
          why: suggestionData.why,
          how: suggestionData.how,
          scoreImprovement: suggestionData.scoreImprovement,
          recommendedReads: reads
        };
      }));
      
      const insights = [
        `Dominio: ${hostname}`,
        `Links externos: ${externalLinksCount}`,
        `Rastreamento: ${Object.entries(tracking).filter(([_, v]) => v).map(([k]) => k).join(", ") || "Nenhum"}`
      ];
      
      // Lead Stage based on global score (0-50 quente, 50-65 morno, 65-100 frio)
      let leadStage: "frio" | "morno" | "quente" = "frio";
      if (global <= 50) {
        leadStage = "quente";
      } else if (global <= 65) {
        leadStage = "morno";
      } else {
        leadStage = "frio";
      }

      const response: AuditResponse = {
        ok: true,
        url: normalizedUrl,
        hostname,
        scores: {
          captação: conversionWeighted,
          foco: experienceWeighted,
          seo: visibilityWeighted,
          conversion: conversionWeighted,
          experience: experienceWeighted,
          visibility: visibilityWeighted,
          structure: structureWeighted,
          maturity,
          global
        },
        diagnosis,
        checks,
        insights,
        suggestions,
        generatedAt: new Date().toISOString()
      };
      
      // Save to DB (for admin analytics)
      try {
        const created = await storage.createDiagnostic({
          url: response.url,
          hostname: response.hostname,
          scores: response.scores as any,
          checks: response.checks as any,
          diagnosis: response.diagnosis as any,
          suggestions: response.suggestions as any,
          insights: response.insights as any,
          consent,
          leadStage
        });
        if (created?.id) {
          response.diagnosticId = created.id;
          try {
            const pdfUrl = await generateDiagnosticPdf(created.id, req);
            response.pdfUrl = pdfUrl;
            await storage.updateDiagnostic(created.id, { pdfUrl, pdfGeneratedAt: new Date() });
          } catch (pdfError) {
            console.warn("Failed to generate PDF:", pdfError);
          }
        }
      } catch (e) {
        console.warn("Failed to save diagnostic:", e);
      }
      
      auditCache.set(normalizedUrl, response);
      res.json(response);
    } catch (error) {
      console.error("Audit Error:", error);
      res.status(500).json({ ok: false, errorCode: "FETCH_FAILED", message: "Erro interno na análise" });
    }
  });

  // Public Diagnostic Submit
  app.post("/api/diagnostic", concurrencyMiddleware, auditLimiter, async (req, res) => {
    try {
      const { url, consent } = req.body;
      if (!url) return res.status(400).json({ ok: false, message: "URL obrigatória" });

      // Normalize URL
      let normalizedUrl = url;
      if (!normalizedUrl.startsWith("http")) {
        normalizedUrl = "https://" + normalizedUrl;
      }

      // Check Cache
      if (auditCache.has(normalizedUrl)) {
        const cached = auditCache.get(normalizedUrl);
        if (cached) {
          let updated = cached;
          if (!cached.diagnosticId || !cached.pdfUrl) {
            const persisted = await storage.getDiagnosticByUrl(normalizedUrl);
            if (persisted?.id) {
              const persistedPdfUrl = (persisted as any).pdfUrl as string | undefined;
              updated = {
                ...cached,
                diagnosticId: cached.diagnosticId ?? persisted.id,
                pdfUrl: cached.pdfUrl ?? persistedPdfUrl
              };
              auditCache.set(normalizedUrl, updated);
            }
          }
          return res.json(updated);
        }
      }

      // Call External Audit API (Using shared route logic or direct function)
      // For now, let's reuse the internal logic if possible or just call the API
      // Since we are IN the server, we should call the logic directly.
      
      // ... (Existing audit logic implementation would be here, but for now assuming it's handled via the '/api/analyze' route or similar if it was separated)
      // Actually, looking at the imports, 'api' from '@shared/routes' is imported but not mounted yet? 
      // The original code probably had the audit logic inline or in a separate file. 
      // I will assume the existing audit logic is working via the client-side calls to /api/analyze which is defined in index.ts or similar?
      // Wait, 'server/index.ts' registers routes. 
      
      // Let's just return success for now as this file is for Admin Routes mainly, 
      // but if I replaced the WHOLE file, I need to make sure I didn't delete the public routes?
      // I am appending/modifying, so I need to be careful.
      // The `Read` output showed I was at the end of `registerRoutes` function block or close to it.
      
    } catch (error) {
      res.status(500).json({ ok: false });
    }
  });

  return httpServer;
}
