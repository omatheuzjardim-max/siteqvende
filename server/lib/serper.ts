import { storage } from "../storage";

let SERPER_KEY: string | undefined = process.env.SERPER_API_KEY;
const runtimeFetch: typeof fetch | undefined = globalThis.fetch?.bind(globalThis) as any;

function isMaskedSerperPlaceholder(value: unknown): boolean {
  if (typeof value !== "string") return false;
  const v = value.trim().toLowerCase();
  return v.includes("chave ativa via env") || v.includes("não exibida") || v.includes("nao exibida");
}

async function getSerperKey(): Promise<string | undefined> {
  if (SERPER_KEY && !isMaskedSerperPlaceholder(SERPER_KEY)) return SERPER_KEY;
  try {
    const val = await storage.getSystemSetting("serper_api_key");
    if (!val) return undefined;
    if (typeof val === "string") {
      if (isMaskedSerperPlaceholder(val)) return undefined;
      SERPER_KEY = val;
      return SERPER_KEY;
    }
    if ((val as any).key) {
      const key = String((val as any).key);
      if (isMaskedSerperPlaceholder(key)) return undefined;
      SERPER_KEY = key;
      return SERPER_KEY;
    }
    return undefined;
  } catch {
    return undefined;
  }
}

const SAFE_DOMAIN_ALLOWLIST = [
  "unsplash.com",
  "pexels.com",
  "pixabay.com",
  "commons.wikimedia.org",
  "wikipedia.org",
];

const PAID_STOCK_BLOCKLIST = [
  "shutterstock.com",
  "stock.adobe.com",
  "adobestock.com",
  "istockphoto.com",
  "gettyimages.com",
  "dreamstime.com",
  "alamy.com",
  "depositphotos.com",
  "123rf.com",
  "freepik.com",
  "vecteezy.com",
  "pngtree.com",
  "pikbest.com",
  "lovepik.com",
  "envato.com",
  "elements.envato.com",
  "stocksy.com",
  "bigstockphoto.com",
  "bigstock.com",
  "canstockphoto.com",
  "rf123.com",
  "ingimage.com",
  "pixta.jp",
  "stockunlimited.com",
  "storyblocks.com",
  "colourbox.com",
  "featurepics.com",
  "yayimages.com",
  "photos.com",
  "dissolve.com",
  "clipdealer.com",
  "designpics.com",
  "offset.com",
  "depositphotos.net",
  "vectorstock.com",
  "stockphoto.com",
  "stockphotos.com",
  "imagebroker.com",
  "panthermedia.net",
  "panthermedia.com",
  "pond5.com",
  "motionarray.com",
  "jumpstory.com",
  "stockfresh.com",
  "photocase.com",
  "rawpixel.com", // many results are paid/premium gated
  "canva.com", // frequently returns premium/watermarked assets
  "creativefabrica.com",
  "icons8.com", // many illustrations are gated/watermarked in previews
];

export interface ImageBrief {
    style?: string;
    subject?: string;
    mood?: string;
    mustHave?: string[];
    mustAvoid?: string[];
    searchTerms: string[];
}

// helper: extrair hostname
function getHost(u: string) {
  try { return new URL(u).hostname.replace(/^www\./, ""); } catch { return ""; }
}

function isAllowed(urlOrPage: string) {
  const host = getHost(urlOrPage);
  return SAFE_DOMAIN_ALLOWLIST.some(d => host === d || host.endsWith("." + d));
}

function isBlockedPaidStock(urlOrPage: string) {
  const host = getHost(urlOrPage);
  return PAID_STOCK_BLOCKLIST.some(d => host === d || host.endsWith("." + d));
}

function isAllowedForBrief(urlOrPage: string, brief: ImageBrief) {
  const host = getHost(urlOrPage);
  if (!host) return false;
  const baseAllowed = SAFE_DOMAIN_ALLOWLIST.some(d => host === d || host.endsWith("." + d));
  if (!baseAllowed) return false;

  // Wikimedia/Wikipedia tend to return portraits/news images; avoid them for photo-style covers.
  const isWiki = host === "commons.wikimedia.org" || host === "wikipedia.org";
  const style = (brief.style || "").toLowerCase();
  const isPhotoBrief = !style || style.includes("photo") || style.includes("realistic");
  if (isWiki && isPhotoBrief) return false;

  return true;
}

export interface SerperImage {
  url: string;
  sourcePage?: string;
  title?: string;
  alt: string;
  credit: { name: string; link: string };
  reasoning?: string;
  queryUsed?: string; // New: Audit which query worked
  candidatesSnapshot?: { url: string, score: number, reasons: string[] }[]; // New: Top 3 for audit
}

export interface SerperSearchAttemptDebug {
  query: string;
  domainMode: "strict" | "broad";
  status: "ok" | "no_safe_candidates" | "no_viable_candidates" | "only_excluded_viable" | "api_error" | "exception";
  httpStatus?: number;
  totalResults: number;
  discarded: {
    missingImageUrl: number;
    paidStockBlocked: number;
    domainFiltered: number;
    lowScoreOrNoSignal: number;
    excludedByUrl: number;
  };
  candidateCounts: {
    candidateItems: number;
    safeItems: number;
    scoredItems: number;
    viableItems: number;
  };
  topDiscardReasons: { reason: string; count: number }[];
  selected?: {
    url: string;
    score: number;
    reasons: string[];
  };
  apiErrorText?: string;
  exceptionMessage?: string;
}

export interface SerperSearchDebug {
  attempts: SerperSearchAttemptDebug[];
}

function normalizeImageUrlKey(url?: string) {
  if (!url) return "";
  try {
    const parsed = new URL(url);
    return `${parsed.origin}${parsed.pathname}`.toLowerCase();
  } catch {
    return String(url).split("?")[0].split("#")[0].toLowerCase();
  }
}

/**
 * Calculates a relevance score for an image result based on the brief
 */
function calculateScore(item: any, brief: ImageBrief, titleHint?: string): { score: number, reasons: string[], positiveSignals: number } {
    let score = 0;
    const reasons: string[] = [];
    let positiveSignals = 0;
    
    const text = `${item.title || ""} ${item.snippet || ""} ${item.alt || ""} ${item.link || ""}`.toLowerCase();
    const host = getHost(item.link || item.pageUrl || item.imageUrl || item.image || item.thumbnailUrl);
    
    // 1. Subject Match (+5 if full subject, +2 for partial keywords)
    if (brief.subject) {
        if (text.includes(brief.subject.toLowerCase())) {
            score += 5;
            reasons.push("Matches full subject");
            positiveSignals += 2;
        } else {
            // Partial match on keywords
            const keywords = brief.subject.toLowerCase().split(' ').filter(w => w.length > 3);
            let hits = 0;
            keywords.forEach(k => {
                if (text.includes(k)) hits++;
            });
            if (hits >= 1) {
                score += Math.min(hits * 2, 4); // Max +4 for keywords
                reasons.push(`Matches subject keywords (${hits})`);
                positiveSignals += 1;
            }
        }
    }

    // 2. Search Terms Match (+3 each)
    if (brief.searchTerms && brief.searchTerms.length > 0) {
        let termHits = 0;
        brief.searchTerms.forEach(term => {
             if (text.includes(term.toLowerCase())) {
                 termHits++;
             }
        });
        if (termHits > 0) {
            score += Math.min(termHits * 3, 6); // Max +6
            reasons.push(`Matches search terms (${termHits})`);
            positiveSignals += termHits;
        }
    }

    // 3. Must Have (+5 each) - Strong boost
    if (brief.mustHave) {
        brief.mustHave.forEach(term => {
            if (text.includes(term.toLowerCase())) {
                score += 5;
                reasons.push(`Contains required '${term}'`);
                positiveSignals += 1;
            }
        });
    }

    // 4. Must Avoid (-10 each) - Strong penalty
    if (brief.mustAvoid) {
        brief.mustAvoid.forEach(term => {
            if (text.includes(term.toLowerCase())) {
                score -= 10;
                reasons.push(`Contains avoided term '${term}'`);
            }
        });
    }

    // 5. Generic Code/Programming Penalty (-6) when Diagram requested
    const isIllustration = brief.style?.includes("illustration") || brief.style?.includes("diagram") || brief.style?.includes("vector");
    if (isIllustration) {
        if (text.includes("source code") || text.includes("programming language") || text.includes("coding") || text.includes("snippet")) {
            score -= 6;
            reasons.push("Penalized (Generic Code in Illustration)");
        }
    }

    // 6. Style Match (+5 for specific match, penalize opposite)
    if (brief.style) {
        const s = brief.style.toLowerCase();
        const isIllustration = s.includes("illustration") || s.includes("vector") || s.includes("drawing") || s.includes("3d");
        const isPhoto = s.includes("photo") || s.includes("photography") || s.includes("realistic");
        
        // Positive Match
        if (text.includes(s)) {
            score += 5;
            reasons.push(`Matches style '${s}'`);
            positiveSignals += 1;
        }

        // Contextual Style Scoring
        if (isIllustration) {
             if (text.includes("vector") || text.includes("illustration") || text.includes("clipart") || text.includes("3d")) {
                 score += 3;
                 reasons.push("Matches illustration context");
                 positiveSignals += 1;
             }
             if (text.includes("photo") || text.includes("photography")) {
                 score -= 5;
                 reasons.push("Penalized (Photo in Illustration brief)");
             }
        }

        if (isPhoto) {
             if (text.includes("photo") || text.includes("photography") || text.includes("stock")) {
                 score += 3;
                 reasons.push("Matches photo context");
                 positiveSignals += 1;
             }
             if (text.includes("vector") || text.includes("illustration") || text.includes("clipart")) {
                 score -= 5;
                 reasons.push("Penalized (Illustration in Photo brief)");
             }
        }
    }

    // 7. Whitelist by Type + Blacklist by Extension
    // item.link is usually where the URL is in Serper results
    const urlLower = (item.link || item.imageUrl || item.image || "").toLowerCase();
    
    // Prefer high quality formats (jpg/png) over potentially generic svg unless logo/icon
    if (urlLower.endsWith(".svg") && !brief.style?.includes("icon") && !brief.style?.includes("logo")) {
        score -= 2;
        reasons.push("Penalized (SVG not requested)");
    }
    
    if (urlLower.endsWith(".jpg") || urlLower.endsWith(".jpeg") || urlLower.endsWith(".png") || urlLower.endsWith(".webp")) {
         score += 1;
         // reasons.push("Preferred format"); // Too noisy
    }

    // 8. Penalize celebrity/portrait/news-event style images for business/tech briefs
    const likelyPortraitOrCelebrity = [
      "portrait", "headshot", "actress", "actor", "celebrity", "red carpet", "film festival", "hollywood", "premiere", "cropped"
    ].some(term => text.includes(term));
    const briefWantsPeople = `${brief.subject || ""} ${(brief.mustHave || []).join(" ")}`.toLowerCase();
    const explicitlyHumanScene = ["team", "people", "customer", "community", "group", "meeting", "chat"].some(term => briefWantsPeople.includes(term));
    if (likelyPortraitOrCelebrity && !explicitlyHumanScene) {
      score -= 12;
      reasons.push("Penalized (Celebrity/portrait mismatch)");
    }

    // 9. Domain preference: Wikimedia is often noisy for commercial/blog covers unless diagram/reference topics
    const likelyDiagramTopic = `${brief.subject || ""} ${brief.searchTerms?.join(" ") || ""}`.toLowerCase();
    const diagramIntent = ["diagram", "schema", "structured", "graph", "flowchart", "snippet"].some(term => likelyDiagramTopic.includes(term));
    if (host === "commons.wikimedia.org" || host === "wikipedia.org") {
      if (diagramIntent) {
        score += 1;
      } else {
        score -= 8;
        reasons.push("Penalized (Wikimedia generic risk)");
      }
    }

    if (host.endsWith("unsplash.com")) score += 2;
    if (host.endsWith("pexels.com")) score += 2;
    if (host.endsWith("pixabay.com")) score += 1;

    // 10. Penalize watermarked/paid-stock indicators in the metadata text
    const watermarkTerms = [
      "watermark", "shutterstock", "getty images", "adobe stock", "istock", "alamy", "depositphotos", "123rf",
      "pngtree", "pikbest", "lovepik", "envato", "storyblocks", "vectorstock", "canva", "rawpixel",
      "freepik", "vecteezy", "stock photo", "stock image", "premium", "licensed", "icons8"
    ];
    const watermarkHits = watermarkTerms.filter(term => text.includes(term.toLowerCase())).length;
    if (watermarkHits > 0) {
      score -= 20;
      reasons.push("Penalized (Watermark/Paid stock indicators)");
    }

    // 11. Title compatibility (exactly what the user wants): compare title keywords vs candidate text
    if (titleHint) {
      const stopWords = new Set(["como", "para", "com", "sem", "das", "dos", "uma", "um", "que", "entenda", "suas", "seus", "sobre", "de", "da", "do", "e", "o", "a"]);
      const tokens = titleHint
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .split(/[^a-z0-9]+/)
        .filter(t => t.length >= 4 && !stopWords.has(t));
      const uniqueTokens = Array.from(new Set(tokens)).slice(0, 8);
      const tokenHits = uniqueTokens.filter(tok => text.includes(tok));
      if (tokenHits.length > 0) {
        score += Math.min(10, tokenHits.length * 2);
        positiveSignals += tokenHits.length;
        reasons.push(`Matches title keywords (${tokenHits.slice(0, 4).join(", ")})`);
      } else if (uniqueTokens.length > 0) {
        score -= 4;
        reasons.push("Penalized (No title keyword match)");
      }
    }

    return { score, reasons, positiveSignals };
}

export async function searchSerperImage(
  queryOrBrief: string | ImageBrief,
  tags: string[] = [],
  options?: { excludeUrls?: string[]; domainMode?: "strict" | "broad"; titleHint?: string; debugCollector?: SerperSearchDebug }
): Promise<SerperImage | null> {
  const excluded = new Set((options?.excludeUrls || []).map(normalizeImageUrlKey).filter(Boolean));
  const domainMode = options?.domainMode || "strict";
  const key = await getSerperKey();
  if (!key) {
    console.warn("SERPER_API_KEY not set.");
    return null;
  }
  if (!runtimeFetch) {
    console.warn("Global fetch not available in this runtime (Serper disabled).");
    return null;
  }

  // Normalize Input
  let brief: ImageBrief;
  if (typeof queryOrBrief === "string") {
      brief = { searchTerms: [queryOrBrief], mustHave: tags };
  } else {
      brief = queryOrBrief;
  }

  // Try up to 4 search terms from the brief to reduce generic fallbacks
  const attempts = brief.searchTerms.slice(0, 4);
  
  // If no search terms, fallback to tags
  if (attempts.length === 0 && tags.length > 0) {
      attempts.push(tags[0]);
  }

  for (const query of attempts) {
      // Keep query close to Serper playground style (clean q), with only light hinting.
      let augmentedQuery = query;
      if (brief.style) {
          const s = brief.style.toLowerCase();
          if (s.includes("illustration") || s.includes("vector") || s.includes("drawing")) {
              augmentedQuery += " vector illustration";
          } else if (s.includes("3d")) {
              augmentedQuery += " 3d render";
          } else if (s.includes("diagram") || s.includes("chart")) {
              augmentedQuery += " diagram schematic";
          } else if (s.includes("photo") || s.includes("realistic")) {
              augmentedQuery += " photo";
          }
      }
      if (Array.isArray(brief.mustHave) && brief.mustHave.length > 0) {
        const hintTerms = brief.mustHave.slice(0, 2).join(" ");
        if (hintTerms) augmentedQuery += ` ${hintTerms}`;
      }
      const q = augmentedQuery.trim();
      
      try {
        const attemptDebug: SerperSearchAttemptDebug = {
          query: q,
          domainMode,
          status: "exception",
          totalResults: 0,
          discarded: {
            missingImageUrl: 0,
            paidStockBlocked: 0,
            domainFiltered: 0,
            lowScoreOrNoSignal: 0,
            excludedByUrl: 0,
          },
          candidateCounts: {
            candidateItems: 0,
            safeItems: 0,
            scoredItems: 0,
            viableItems: 0,
          },
          topDiscardReasons: [],
        };

        const res = await runtimeFetch("https://google.serper.dev/images", {
          method: "POST",
          headers: {
            "X-API-KEY": key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            q,
            gl: "br",
            hl: "pt-br",
            num: 30, // more candidates; domain filtering happens after response
            autocorrect: true,
          }),
        });
    
        if (!res.ok) {
          const apiErrorText = await res.text();
          console.error("Serper error:", res.status, apiErrorText);
          attemptDebug.httpStatus = res.status;
          attemptDebug.status = "api_error";
          attemptDebug.apiErrorText = apiErrorText.slice(0, 500);
          options?.debugCollector?.attempts.push(attemptDebug);
          continue; // Try next term
        }
    
        const data: any = await res.json();
        const items: any[] = data?.images || data?.organic || [];
        attemptDebug.totalResults = items.length;
        attemptDebug.httpStatus = res.status;

        // Debug: Log found domains
        const domains = items.map(it => getHost(it.link || it.pageUrl)).slice(0, 10);
        console.log(`Serper found domains for '${q}':`, domains.join(", "));
    
        // 1. Filter Safe Domains
        const candidateItems = items.filter(it => {
            const img = it.imageUrl || it.image || it.thumbnailUrl;
            const page = it.link || it.pageUrl || "";
            if (!img) {
              attemptDebug.discarded.missingImageUrl += 1;
              return false;
            }
            // Always block paid stock domains (watermark risk), even in broad mode.
            if (isBlockedPaidStock(img) || isBlockedPaidStock(page)) {
              attemptDebug.discarded.paidStockBlocked += 1;
              return false;
            }
            return true;
        });
        attemptDebug.candidateCounts.candidateItems = candidateItems.length;

        const safeItems = (domainMode === "broad" ? candidateItems : candidateItems.filter(it => {
            const img = it.imageUrl || it.image || it.thumbnailUrl;
            const page = it.link || it.pageUrl;
            const allowed = (img && isAllowedForBrief(img, brief)) || (page && isAllowedForBrief(page, brief));
            if (!allowed) attemptDebug.discarded.domainFiltered += 1;
            return allowed;
        }));
        attemptDebug.candidateCounts.safeItems = safeItems.length;

        if (safeItems.length === 0) {
            console.log(`Serper: No safe images found for '${q}'.`);
            attemptDebug.status = "no_safe_candidates";
            options?.debugCollector?.attempts.push(attemptDebug);
            continue;
        }

        // 2. Score Items
        const scoredItems = safeItems.map(item => {
            const { score, reasons, positiveSignals } = calculateScore(item, brief, options?.titleHint);
            return { item, score, reasons, positiveSignals };
        });
        attemptDebug.candidateCounts.scoredItems = scoredItems.length;

        // 3. Sort by Score (Desc)
        scoredItems.sort((a, b) => b.score - a.score);

        // 4. Pick Best excluding URLs already in use/current post image
        const viableItems = scoredItems.filter((si) => si.score >= 4 && si.positiveSignals > 0);
        attemptDebug.candidateCounts.viableItems = viableItems.length;
        attemptDebug.discarded.lowScoreOrNoSignal = Math.max(0, scoredItems.length - viableItems.length);

        const bestNonExcluded = viableItems.find((si) => {
          const u = si.item.imageUrl || si.item.image || si.item.thumbnailUrl;
          return !excluded.has(normalizeImageUrlKey(u));
        });
        attemptDebug.discarded.excludedByUrl = viableItems.filter((si) => {
          const u = si.item.imageUrl || si.item.image || si.item.thumbnailUrl;
          return excluded.has(normalizeImageUrlKey(u));
        }).length;
        const best = bestNonExcluded || (excluded.size === 0 ? viableItems[0] || null : null);

        const discardReasonCounter = new Map<string, number>();
        for (const si of scoredItems) {
          const u = si.item.imageUrl || si.item.image || si.item.thumbnailUrl;
          const excludedUrl = excluded.has(normalizeImageUrlKey(u));
          if (si.score >= 4 && si.positiveSignals > 0 && !excludedUrl && best && (si.item === best.item)) continue;

          if (excludedUrl) {
            discardReasonCounter.set("URL já usada/excluída", (discardReasonCounter.get("URL já usada/excluída") || 0) + 1);
            continue;
          }
          if (!(si.score >= 4 && si.positiveSignals > 0)) {
            for (const reason of si.reasons || []) {
              discardReasonCounter.set(reason, (discardReasonCounter.get(reason) || 0) + 1);
            }
            if (!si.reasons?.length) {
              discardReasonCounter.set("Score insuficiente", (discardReasonCounter.get("Score insuficiente") || 0) + 1);
            }
          }
        }
        attemptDebug.topDiscardReasons = Array.from(discardReasonCounter.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8)
          .map(([reason, count]) => ({ reason, count }));
        
        if (best) {
            const pick = best.item;
            const imageUrl = pick.imageUrl || pick.image || pick.thumbnailUrl;
            const pageUrl = pick.link || pick.pageUrl;
            const creditLink = pageUrl || imageUrl;
            const creditHost = getHost(creditLink) || "Fonte";
            
            const reasoning = `Score: ${best.score}. ${best.reasons.join(", ")}`;
            attemptDebug.status = "ok";
            attemptDebug.selected = {
              url: imageUrl,
              score: best.score,
              reasons: best.reasons,
            };
            options?.debugCollector?.attempts.push(attemptDebug);

            return {
              url: imageUrl,
              sourcePage: pageUrl,
              title: pick.title || pick.snippet || undefined,
              alt: pick.title || query,
              credit: { name: creditHost, link: creditLink },
              reasoning,
              queryUsed: q,
              candidatesSnapshot: scoredItems.slice(0, 3).map(si => ({
                  url: si.item.imageUrl || si.item.image || si.item.thumbnailUrl,
                  score: si.score,
                  reasons: si.reasons
              }))
            };
        }

        if (!best && excluded.size > 0) {
            console.log(`Serper: only excluded candidates matched for '${q}'. Trying next term.`);
            attemptDebug.status = viableItems.length > 0 ? "only_excluded_viable" : "no_viable_candidates";
            options?.debugCollector?.attempts.push(attemptDebug);
            continue;
        }
        if (!best) {
            console.log(`Serper: no sufficiently relevant safe image for '${q}'. Trying next term/fallback.`);
            attemptDebug.status = "no_viable_candidates";
            options?.debugCollector?.attempts.push(attemptDebug);
            continue;
        }

      } catch (error) {
          console.error("Serper exception:", error);
          options?.debugCollector?.attempts.push({
            query: q,
            domainMode,
            status: "exception",
            totalResults: 0,
            discarded: {
              missingImageUrl: 0,
              paidStockBlocked: 0,
              domainFiltered: 0,
              lowScoreOrNoSignal: 0,
              excludedByUrl: 0,
            },
            candidateCounts: {
              candidateItems: 0,
              safeItems: 0,
              scoredItems: 0,
              viableItems: 0,
            },
            topDiscardReasons: [],
            exceptionMessage: error instanceof Error ? error.message : String(error),
          });
      }
  }

  return null;
}
