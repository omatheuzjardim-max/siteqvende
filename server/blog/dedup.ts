
// Dedup Logic for Blog Automation
// Implements 2-layer gate: Fuzzy (Title) + Semantic (Content/Context)

/**
 * Normalizes text for comparison:
 * - Lowercase
 * - Remove special chars/accents
 * - Remove stopwords (pt-br)
 * - Remove numbers
 */
export function normalizeText(text: string): string {
  if (!text) return "";
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "") // Remove accents
    .replace(/[^a-z\s]/g, "") // Keep only letters and spaces
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Generates bigrams from a string
 */
function getBigrams(text: string): Set<string> {
  const words = text.split(" ");
  const bigrams = new Set<string>();
  for (let i = 0; i < words.length - 1; i++) {
    bigrams.add(`${words[i]} ${words[i + 1]}`);
  }
  return bigrams;
}

/**
 * Calculates Dice Coefficient (Sørensen–Dice index)
 * Used for Title similarity
 * Range: 0.0 to 1.0
 */
export function diceCoefficient(str1: string, str2: string): number {
  const s1 = normalizeText(str1);
  const s2 = normalizeText(str2);

  if (s1 === s2) return 1.0;
  if (s1.length < 2 || s2.length < 2) return 0.0;

  const bg1 = getBigrams(s1);
  const bg2 = getBigrams(s2);

  let intersection = 0;
  bg1.forEach((bg) => {
    if (bg2.has(bg)) intersection++;
  });

  return (2 * intersection) / (bg1.size + bg2.size);
}

/**
 * Calculates Jaccard Similarity
 * Used for Semantic/Context overlap (keywords/tags)
 * Range: 0.0 to 1.0
 */
export function jaccardSimilarity(set1: Set<string> | string[], set2: Set<string> | string[]): number {
  const s1 = new Set(set1);
  const s2 = new Set(set2);

  if (s1.size === 0 && s2.size === 0) return 1.0;

  let intersection = 0;
  s1.forEach((item) => {
    if (s2.has(item)) intersection++;
  });

  const union = s1.size + s2.size - intersection;
  return intersection / union;
}

export const DEDUP_CONFIG = {
  titleSimilarityThreshold: 0.72,
  contextOverlapThreshold: 0.6,
  lookbackPosts: 50, // This is implied by usage in scheduler, but good to have here if we can enforce it
  maxAttempts: 3 // Also implied in scheduler
};

const SENSITIVE_TOPICS = {
  schemaorg: {
    keywords: ["schema", "schema org", "schema.org", "json ld", "json-ld", "structured data", "dados estruturados", "rich snippets"],
    titleThreshold: 0.65,
    contextThreshold: 0.4
  }
} as const;

function normalizeContextWithSynonyms(items: string[]): string[] {
  const out: string[] = [];
  for (const raw of items) {
    const t = normalizeText(raw);
    if (!t) continue;
    let mapped = t;
    // Map any sensitive keywords to canonical tokens
    for (const [token, def] of Object.entries(SENSITIVE_TOPICS)) {
      for (const kw of def.keywords) {
        const nk = normalizeText(kw);
        if (mapped.includes(nk)) {
          mapped = token;
          break;
        }
      }
    }
    out.push(mapped);
  }
  return out;
}

/**
 * Main Dedup Gate
 * @param newTitle Title of the proposed post
 * @param newContext Keywords/Tags/Context of the proposed post
 * @param history Array of { title, context? } from recent posts
 * @returns { isDuplicate: boolean, reason?: string }
 */
export function checkDuplication(
  newTitle: string, 
  newContext: string[], 
  history: Array<{ title: string; context?: string[] }>
): { isDuplicate: boolean; reason?: string } {
  
  // Prepare context with synonyms
  const preparedContext = normalizeContextWithSynonyms(newContext);
  const hasSensitive = preparedContext.includes("schemaorg");
  const titleThreshold = hasSensitive ? (SENSITIVE_TOPICS.schemaorg.titleThreshold) : DEDUP_CONFIG.titleSimilarityThreshold;
  const ctxThreshold = hasSensitive ? (SENSITIVE_TOPICS.schemaorg.contextThreshold) : DEDUP_CONFIG.contextOverlapThreshold;

  // Gate A: Title Fuzzy Similarity (Dice)
  for (const item of history) {
    const score = diceCoefficient(newTitle, item.title);
    if (score > titleThreshold) {
      return { isDuplicate: true, reason: `Title similarity (${(score*100).toFixed(1)}%) with: "${item.title}"` };
    }
  }

  // Gate B: Semantic/Context Overlap (Jaccard)
  if (preparedContext.length > 0) {
    for (const item of history) {
      if (!item.context || item.context.length === 0) continue;
      
      const normalizedItemContext = normalizeContextWithSynonyms(item.context);
      const score = jaccardSimilarity(preparedContext, normalizedItemContext);
      
      if (score > ctxThreshold) {
        return { isDuplicate: true, reason: `Context overlap (${(score*100).toFixed(1)}%) with: "${item.title}"` };
      }
    }
  }

  return { isDuplicate: false };
}
