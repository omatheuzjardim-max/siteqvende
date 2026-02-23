import fetch from "node-fetch";
import { storage } from "../storage";

let SERPER_KEY: string | undefined = process.env.SERPER_API_KEY;
async function getSerperKey(): Promise<string | undefined> {
  if (SERPER_KEY) return SERPER_KEY;
  try {
    const val = await storage.getSystemSetting("serper_api_key");
    if (!val) return undefined;
    if (typeof val === "string") {
      SERPER_KEY = val;
      return SERPER_KEY;
    }
    if ((val as any).key) {
      SERPER_KEY = String((val as any).key);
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

/**
 * Calculates a relevance score for an image result based on the brief
 */
function calculateScore(item: any, brief: ImageBrief): { score: number, reasons: string[] } {
    let score = 0;
    const reasons: string[] = [];
    
    const text = `${item.title || ""} ${item.snippet || ""} ${item.alt || ""} ${item.link || ""}`.toLowerCase();
    
    // 1. Subject Match (+5 if full subject, +2 for partial keywords)
    if (brief.subject) {
        if (text.includes(brief.subject.toLowerCase())) {
            score += 5;
            reasons.push("Matches full subject");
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
        }
    }

    // 3. Must Have (+5 each) - Strong boost
    if (brief.mustHave) {
        brief.mustHave.forEach(term => {
            if (text.includes(term.toLowerCase())) {
                score += 5;
                reasons.push(`Contains required '${term}'`);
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
        }

        // Contextual Style Scoring
        if (isIllustration) {
             if (text.includes("vector") || text.includes("illustration") || text.includes("clipart") || text.includes("3d")) {
                 score += 3;
                 reasons.push("Matches illustration context");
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

    return { score, reasons };
}

export async function searchSerperImage(queryOrBrief: string | ImageBrief, tags: string[] = []): Promise<SerperImage | null> {
  const key = await getSerperKey();
  if (!key) {
    console.warn("SERPER_API_KEY not set.");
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

  const SITE_FILTER = SAFE_DOMAIN_ALLOWLIST.map(d => `site:${d}`).join(" OR ");

  for (const query of attempts) {
      // Apply Style-Aware Query Augmentation
      let augmentedQuery = query;
      if (brief.style) {
          const s = brief.style.toLowerCase();
          if (s.includes("illustration") || s.includes("vector") || s.includes("drawing")) {
              augmentedQuery += " (vector OR illustration OR flat design)";
          } else if (s.includes("3d")) {
              augmentedQuery += " (3d render OR isometric)";
          } else if (s.includes("diagram") || s.includes("chart")) {
              augmentedQuery += " (diagram OR flowchart OR schematic)";
          } else if (s.includes("photo") || s.includes("realistic")) {
              augmentedQuery += " (photo OR photography)";
          }
      }

      // Append site filter to force safe domains
      const q = `${augmentedQuery} (${SITE_FILTER})`.trim(); 
      
      try {
        const res = await fetch("https://google.serper.dev/images", {
          method: "POST",
          headers: {
            "X-API-KEY": key,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({
            q,
            gl: "br",
            hl: "pt-br",
            num: 20, // Increased to get more candidates
            autocorrect: true,
          }),
        });
    
        if (!res.ok) {
          console.error("Serper error:", res.status, await res.text());
          continue; // Try next term
        }
    
        const data: any = await res.json();
        const items: any[] = data?.images || data?.organic || [];

        // Debug: Log found domains
        const domains = items.map(it => getHost(it.link || it.pageUrl)).slice(0, 10);
        console.log(`Serper found domains for '${q}':`, domains.join(", "));
    
        // 1. Filter Safe Domains
        const safeItems = items.filter(it => {
            const img = it.imageUrl || it.image || it.thumbnailUrl;
            const page = it.link || it.pageUrl;
            return (img && isAllowed(img)) || (page && isAllowed(page));
        });

        if (safeItems.length === 0) {
            console.log(`Serper: No safe images found for '${q}'.`);
            continue;
        }

        // 2. Score Items
        const scoredItems = safeItems.map(item => {
            const { score, reasons } = calculateScore(item, brief);
            return { item, score, reasons };
        });

        // 3. Sort by Score (Desc)
        scoredItems.sort((a, b) => b.score - a.score);

        // 4. Pick Best (must have non-negative score if possible, or just best available)
        const best = scoredItems[0];
        
        if (best) {
            const pick = best.item;
            const imageUrl = pick.imageUrl || pick.image || pick.thumbnailUrl;
            const pageUrl = pick.link || pick.pageUrl;
            const creditLink = pageUrl || imageUrl;
            const creditHost = getHost(creditLink) || "Fonte";
            
            const reasoning = `Score: ${best.score}. ${best.reasons.join(", ")}`;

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

      } catch (error) {
          console.error("Serper exception:", error);
      }
  }

  return null;
}
