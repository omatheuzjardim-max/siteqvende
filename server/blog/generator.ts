import { fetchWithSecurity } from "../lib/fetcher";
import * as cheerio from "cheerio";
import OpenAI from "openai";
import { storage } from "../storage";
import { BLOG_CATEGORIES, CONTENT_FOCUS_EXAMPLES, DEFAULT_AI_MODEL, DEFAULT_OPENROUTER_MODEL, READING_TIME_WORDS_PER_MINUTE } from "@shared/constants";
import { validateSeo, getSeoGateConfigSnapshot } from "./seoGate";
import { searchUnsplashImage } from '../lib/unsplash';
import { searchSerperImage, type SerperSearchDebug } from '../lib/serper';
import { BlogPost } from "@shared/schema";
const SOURCE_IDEA_CACHE = new Map<string, { points: string[], expires: number }>();
const IDEAS_TTL_MS = 6 * 60 * 60 * 1000;

export interface GenerateParams {
  topic: string;
  category: string;
  targetTag?: string; // New: Specific tag focus
  ctaContext?: string; // New: Context for the CTA
  sources: string[];
  existingPosts?: string[]; // legacy slug-only list
  existingPostCatalog?: Array<{ slug: string; title: string }>; // richer context for internal links
}

export interface GeneratedPost {
  title: string;
  slug: string;
  content: string; // HTML
  contentJson: any; // Structured blocks
  excerpt?: string;
  metaTitle: string;
  metaDescription: string;
  canonicalPath?: string;
  coverImage?: string; // New
  coverImageAlt?: string;
  sourceRefs: { url: string; title: string; accessDate: string }[];
  relatedSlugs?: string[];
  imageSearchTerms?: string[];
  imageBrief?: any; // New: Full image brief for audit
  unsplashResult?: any;
}

type QualityFieldLite = {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  status: "pass" | "warn" | "fail";
  checks: Array<{ id: string; label: string; status: "pass" | "warn" | "fail"; message: string }>;
};

type PostQualityLite = {
  focusKeyphrase: string;
  scores: { final: number; seo: number; readability: number; editorial?: number; depth?: number };
  fieldScores: Record<string, QualityFieldLite>;
};

const SCORE_GUIDED_FIELD_THRESHOLDS: Record<string, number> = {
  title: 75,
  metaTitle: 80,
  metaDescription: 80,
  slug: 75,
  canonicalPath: 75,
  excerpt: 70,
  content: 78,
  internalLinks: 70,
  readability: 70,
  editorialNaturalness: 75,
  editorialDepth: 75,
};

const SCORE_GUIDED_FIELD_ORDER = [
  "metaTitle",
  "metaDescription",
  "slug",
  "canonicalPath",
  "excerpt",
  "internalLinks",
  "content",
  "editorialDepth",
  "readability",
  "editorialNaturalness",
];

const EDITORIAL_DEPTH_TARGET_THRESHOLD = 75;
const EDITORIAL_DEPTH_CRITICAL_THRESHOLD = 60;

async function evaluatePostQualityForGeneratedDraft(payload: any): Promise<PostQualityLite | null> {
  try {
    // Dynamic import avoids a static circular dependency:
    // postQuality.ts imports assessCoverImageRelevance from this module.
    const mod = await import("./postQuality");
    const report = mod.evaluatePostQuality(payload) as PostQualityLite;
    return report;
  } catch (error) {
    console.warn("[Generator] Could not evaluate post quality for score-guided review:", error);
    return null;
  }
}

function toNormalizedFieldScore(field?: QualityFieldLite | null): number {
  if (!field) return 0;
  return Math.round((field.score / Math.max(1, field.maxScore)) * 100);
}

function getNormalizedFieldScore(quality: PostQualityLite | null, fieldId: string): number {
  return toNormalizedFieldScore(quality?.fieldScores?.[fieldId]);
}

function pickScoreGuidedTargets(quality: PostQualityLite | null): Array<{
  id: string;
  label: string;
  score: number;
  threshold: number;
  status: "pass" | "warn" | "fail";
  failedChecks: string[];
  warnedChecks: string[];
}> {
  if (!quality?.fieldScores) return [];

  const targets = SCORE_GUIDED_FIELD_ORDER.map((id) => {
    const field = quality.fieldScores[id];
    if (!field) return null;
    const score = toNormalizedFieldScore(field);
    const threshold = SCORE_GUIDED_FIELD_THRESHOLDS[id] ?? 70;
    const failedChecks = field.checks.filter((c) => c.status === "fail").map((c) => c.message);
    const warnedChecks = field.checks.filter((c) => c.status === "warn").map((c) => c.message);
    const shouldReview = score < threshold || field.status !== "pass";
    if (!shouldReview) return null;
    return {
      id,
      label: field.label,
      score,
      threshold,
      status: field.status,
      failedChecks,
      warnedChecks,
    };
  }).filter(Boolean) as Array<{
    id: string;
    label: string;
    score: number;
    threshold: number;
    status: "pass" | "warn" | "fail";
    failedChecks: string[];
    warnedChecks: string[];
  }>;

  return targets;
}

function pickManualScoreGuidedTargets(quality: PostQualityLite | null): Array<{
  id: string;
  label: string;
  score: number;
  threshold: number;
  status: "pass" | "warn" | "fail";
  failedChecks: string[];
  warnedChecks: string[];
}> {
  if (!quality?.fieldScores) return [];

  const manualOrder = [
    "title",
    "metaTitle",
    "metaDescription",
    "slug",
    "canonicalPath",
    "excerpt",
    "internalLinks",
    "content",
    "editorialDepth",
    "readability",
    "editorialNaturalness",
    "coverImageAlt",
  ];

  const customThresholds: Record<string, number> = {
    ...SCORE_GUIDED_FIELD_THRESHOLDS,
    title: 75,
    coverImageAlt: 70,
  };

  return manualOrder.map((id) => {
    const field = quality.fieldScores[id];
    if (!field) return null;
    const score = toNormalizedFieldScore(field);
    const threshold = customThresholds[id] ?? 70;
    const failedChecks = field.checks.filter((c) => c.status === "fail").map((c) => c.message);
    const warnedChecks = field.checks.filter((c) => c.status === "warn").map((c) => c.message);
    const shouldReview = score < threshold || field.status !== "pass";
    if (!shouldReview) return null;
    return { id, label: field.label, score, threshold, status: field.status, failedChecks, warnedChecks };
  }).filter(Boolean) as Array<{
    id: string;
    label: string;
    score: number;
    threshold: number;
    status: "pass" | "warn" | "fail";
    failedChecks: string[];
    warnedChecks: string[];
  }>;
}

export function buildRelatedSlugsFallback(topic: string, existingSlugs: string[] = [], currentSlug?: string): string[] {
  const normalize = (s: string) =>
    String(s || "")
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "");
  const stop = new Set(["como","para","com","sem","das","dos","uma","um","que","de","da","do","e","o","a"]);
  const topicTokens = new Set(
    normalize(topic)
      .split(/[^a-z0-9]+/)
      .filter((t) => t.length >= 4 && !stop.has(t))
  );
  const current = normalize(currentSlug || "");
  return existingSlugs
    .filter(Boolean)
    .filter((slug) => normalize(slug) !== current)
    .map((slug) => {
      const slugTokens = normalize(slug).split(/[^a-z0-9]+/).filter(Boolean);
      const hits = slugTokens.filter((t) => topicTokens.has(t)).length;
      return { slug, hits };
    })
    .filter((x) => x.hits > 0)
    .sort((a, b) => b.hits - a.hits)
    .slice(0, 6)
    .map((x) => x.slug);
}

export function sanitizeRelatedSlugs(candidate: any, existingSlugs: string[] = [], currentSlug?: string, topic?: string): string[] {
  const available = new Set((existingSlugs || []).map((s) => String(s || "").trim()).filter(Boolean));
  const current = String(currentSlug || "").trim();
  const raw = Array.isArray(candidate) ? candidate : [];
  const cleaned = raw
    .map((s) => String(s || "").trim())
    .filter(Boolean)
    .filter((s) => s !== current)
    .filter((s) => available.has(s));
  const unique = Array.from(new Set(cleaned)).slice(0, 8);
  if (unique.length > 0) return unique;
  return buildRelatedSlugsFallback(topic || "", existingSlugs, currentSlug);
}

export function estimateReadingTimeFromHtml(html: string): string {
  const text = cheerio.load(html || "")("body").text().replace(/\s+/g, " ").trim();
  const words = text ? text.split(" ").filter(Boolean).length : 0;
  const minutes = Math.max(1, Math.ceil(words / READING_TIME_WORDS_PER_MINUTE));
  return `${minutes} min`;
}

export function deriveExcerptFromHtml(html: string, fallbackMeta = "", maxLen = 220): string {
  const $ = cheerio.load(html || "");
  const firstParagraph = $("p").first().text().replace(/\s+/g, " ").trim();
  const text = (firstParagraph || $("body").text()).replace(/\s+/g, " ").trim();
  const base = text || String(fallbackMeta || "").trim();
  if (!base) return "";
  return base.length > maxLen ? `${base.slice(0, maxLen - 3).trim()}...` : base;
}

export interface CoverImageResolution {
  coverImage: string;
  imageBrief: any;
  imageResult: any;
  debug?: {
    queryTermsTried: Array<{
      primaryTerm: string;
      rotatedTerms: string[];
      serper?: SerperSearchDebug;
      unsplashAttempted?: boolean;
      unsplashMatched?: boolean;
    }>;
    exhaustedAllQueries?: boolean;
  };
}

export interface CoverImagePostStrategyResult extends CoverImageResolution {
  briefSource: "ai_regenerated" | "stored" | "fallback";
  debug?: CoverImageResolution["debug"] & {
    targetTag?: string;
    topic?: string;
  };
}

export interface CoverImageRelevanceAssessment {
  score: number;
  decision: "ok" | "review" | "replace";
  bucket: string | null;
  hardReasons: string[];
  softReasons: string[];
  matchedKeywords: string[];
  missingKeywords: string[];
}

const IMAGE_INTENT_BUCKETS: Array<{ key: string; topicTerms: string[]; expectedImageTerms: string[] }> = [
  { key: "analytics", topicTerms: ["ga4", "analytics", "tag manager", "dados"], expectedImageTerms: ["analytics", "dashboard", "data", "graph"] },
  { key: "wordpress", topicTerms: ["wordpress", "plugin", "tema"], expectedImageTerms: ["wordpress", "dashboard", "wp"] },
  { key: "landing-page", topicTerms: ["landing page", "pagina de vendas", "página de vendas"], expectedImageTerms: ["landing", "conversion", "cta", "wireframe"] },
  { key: "schema", topicTerms: ["schema", "structured data", "rich snippet"], expectedImageTerms: ["schema", "structured", "graph", "snippet"] },
  { key: "seo-serp", topicTerms: ["seo", "ranking", "google", "serp"], expectedImageTerms: ["google", "search", "serp", "seo"] },
  { key: "ads", topicTerms: ["ads", "campanha", "tráfego"], expectedImageTerms: ["marketing", "campaign", "ad", "chart", "growth"] },
];

const GENERIC_FALLBACK_SUBJECTS = new Set([
  "modern office desk with laptop and coffee",
]);

const GENERIC_FALLBACK_QUERIES = new Set([
  "modern office workspace",
  "business laptop",
]);

const GENERIC_IMAGE_WORDS = [
  "modern office",
  "workspace",
  "business laptop",
  "coffee",
  "corporate meeting",
  "office desk",
];

const TECHNICAL_TOPIC_WORDS = [
  "seo", "schema", "serp", "ga4", "analytics", "tag manager", "wordpress", "landing page", "meta description", "canonical"
];

const normalizeImageText = (value: any) =>
  String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();

const textIncludesAny = (text: string, terms: string[]) => terms.some((term) => text.includes(normalizeImageText(term)));

export function assessCoverImageRelevance(params: {
  topic: string;
  targetTag?: string;
  coverImage?: string | null;
  imageBrief?: any;
  imageResult?: any;
}): CoverImageRelevanceAssessment {
  const topicText = normalizeImageText(`${params.topic || ""} ${params.targetTag || ""}`);
  const imageBrief = params.imageBrief || {};
  const imageResult = params.imageResult || {};
  const subject = normalizeImageText(imageBrief?.subject);
  const query = normalizeImageText(imageResult?.query);
  const provider = normalizeImageText(imageResult?.provider);
  const coverUrl = normalizeImageText(params.coverImage);
  const searchTerms = Array.isArray(imageBrief?.searchTerms)
    ? imageBrief.searchTerms.map((v: any) => normalizeImageText(v)).filter(Boolean)
    : [];
  const haystack = [subject, query, ...searchTerms].filter(Boolean).join(" | ");

  const hardReasons: string[] = [];
  const softReasons: string[] = [];
  const matchedKeywords: string[] = [];
  const missingKeywords: string[] = [];

  if (!coverUrl) {
    hardReasons.push("sem-cover-image");
  }
  if (coverUrl.includes("placehold.co") || coverUrl.includes("placeholder")) {
    hardReasons.push("placeholder");
  }
  if (provider === "placeholder") {
    hardReasons.push("provider-placeholder");
  }

  if (!provider && coverUrl) softReasons.push("sem-auditoria-imageResult");
  if (!imageBrief || typeof imageBrief !== "object" || !subject) softReasons.push("sem-imageBrief");
  if (searchTerms.length === 0) softReasons.push("searchTerms-ausente");

  if (GENERIC_FALLBACK_SUBJECTS.has(subject) || GENERIC_FALLBACK_QUERIES.has(query)) {
    hardReasons.push("fallback-generico-detectado");
  }

  const bucket = IMAGE_INTENT_BUCKETS.find((b) => textIncludesAny(topicText, b.topicTerms)) || null;
  if (bucket) {
    for (const term of bucket.expectedImageTerms) {
      if (haystack.includes(normalizeImageText(term))) matchedKeywords.push(term);
      else missingKeywords.push(term);
    }
    if (matchedKeywords.length === 0) {
      softReasons.push(`mismatch-bucket-${bucket.key}`);
    } else if (matchedKeywords.length < Math.ceil(bucket.expectedImageTerms.length / 2)) {
      softReasons.push(`mismatch-bucket-${bucket.key}-parcial`);
    }
  }

  if (textIncludesAny(topicText, TECHNICAL_TOPIC_WORDS) && textIncludesAny(haystack, GENERIC_IMAGE_WORDS) && matchedKeywords.length === 0) {
    softReasons.push("mismatch-topico-tecnico-vs-imagem-generica");
  }

  let score = 100;
  score -= hardReasons.length * 30;
  score -= softReasons.length * 10;
  if (bucket && bucket.expectedImageTerms.length > 0) {
    const ratio = matchedKeywords.length / bucket.expectedImageTerms.length;
    if (ratio < 0.5) score -= 20;
    else if (ratio < 0.75) score -= 10;
  }
  score = Math.max(0, Math.min(100, score));

  let decision: CoverImageRelevanceAssessment["decision"] = "ok";
  if (hardReasons.length > 0) decision = "replace";
  else if (score < 65) decision = "review";

  return {
    score,
    decision,
    bucket: bucket?.key || null,
    hardReasons: Array.from(new Set(hardReasons)),
    softReasons: Array.from(new Set(softReasons)),
    matchedKeywords: Array.from(new Set(matchedKeywords)),
    missingKeywords: Array.from(new Set(missingKeywords)),
  };
}

export async function resolveCoverImageForTopic(params: {
  topic: string;
  targetTag?: string;
  imageBrief?: any;
  imageSearchTerms?: string[];
  excludeUrls?: string[];
  allowUnsplashFallback?: boolean;
  allowPlaceholderFallback?: boolean;
  serperDomainMode?: "strict" | "broad";
}): Promise<CoverImageResolution> {
  let coverImage = "";
  let imageResult: any = null;
  let imageBrief = params.imageBrief || (params.imageSearchTerms ? { searchTerms: params.imageSearchTerms } : null);
  const debug: NonNullable<CoverImageResolution["debug"]> = { queryTermsTried: [] };

  // Deterministic Fallback if Brief is Weak/Missing
  if (!imageBrief || !imageBrief.subject || imageBrief.subject.length < 3) {
      console.log("[Generator] Image Brief weak or missing. Applying deterministic fallback based on title.");
      imageBrief = imageBrief || { searchTerms: [] };
      if (!Array.isArray(imageBrief.searchTerms)) imageBrief.searchTerms = [];
      if (!Array.isArray(imageBrief.mustHave)) imageBrief.mustHave = [];
      if (!Array.isArray(imageBrief.mustAvoid)) imageBrief.mustAvoid = [];
      
      const t = params.topic.toLowerCase();
      
      // Heuristics
      const isConcept = t.includes("o que é") || t.includes("conceito") || t.includes("arquitetura") || t.includes("significa");
      const isComparison = t.includes("vs") || t.includes("diferença") || t.includes("melhores");

      if (t.includes("ga4") || t.includes("analytics") || t.includes("tag manager") || t.includes("dados")) {
          imageBrief.subject = "analytics dashboard on laptop screen";
          imageBrief.style = isConcept ? "illustration" : "photo";
          imageBrief.searchTerms.unshift("analytics dashboard", "data visualization");
          imageBrief.mustHave = ["dashboard", "graph"];
          imageBrief.mustAvoid = ["people meeting", "handshake"];
      } else if (t.includes("wordpress") || t.includes("plugin") || t.includes("tema")) {
          imageBrief.subject = "wordpress admin dashboard on laptop";
          imageBrief.style = "photo";
          imageBrief.searchTerms.unshift("wordpress dashboard", "web development");
          imageBrief.mustHave = ["wordpress"];
      } else if (t.includes("landing page") || t.includes("pagina de vendas") || t.includes("página de vendas")) {
          imageBrief.subject = "high converting landing page wireframe on laptop";
          imageBrief.style = isConcept ? "illustration" : "photo";
          imageBrief.searchTerms.unshift("landing page conversion design", "website conversion optimization");
          imageBrief.mustHave = ["landing page", "cta"];
          imageBrief.mustAvoid = ["wordpress admin", "code editor"];
      } else if (t.includes("schema") || t.includes("structured data") || t.includes("rich snippet")) {
          imageBrief.subject = "structured data schema diagram on screen";
          imageBrief.style = "illustration"; 
          imageBrief.searchTerms.unshift("schema.org markup", "structured data graph", "seo technical");
          imageBrief.mustHave = ["diagram", "graph", "nodes"];
          imageBrief.mustAvoid = ["code", "laptop only", "random programming"];
      } else if (t.includes("seo") || t.includes("ranking") || t.includes("google") || t.includes("serp")) {
          imageBrief.subject = "google search results page on monitor";
          imageBrief.style = isComparison ? "illustration" : "photo"; 
          imageBrief.searchTerms.unshift("google search results", "seo analysis");
          imageBrief.mustHave = ["search results", "google"];
      } else if (t.includes("whatsapp") || t.includes("comunidade") || t.includes("comunidades") || t.includes("grupo") || t.includes("grupos")) {
          imageBrief.subject = "whatsapp chat community on smartphone screen";
          imageBrief.style = "photo";
          imageBrief.searchTerms.unshift("whatsapp marketing community", "whatsapp chat smartphone", "messaging community marketing");
          imageBrief.mustHave = ["smartphone", "chat"];
          imageBrief.mustAvoid = [...(Array.isArray(imageBrief.mustAvoid) ? imageBrief.mustAvoid : []), "celebrity", "red carpet", "portrait", "actress", "actor"];
      } else if (t.includes("ads") || t.includes("campanha") || t.includes("tráfego")) {
          imageBrief.subject = "marketing campaign performance graph";
          imageBrief.style = "illustration";
          imageBrief.searchTerms.unshift("digital marketing growth", "ad performance chart");
          imageBrief.mustHave = ["chart", "growth"];
      } else {
          imageBrief.subject = "modern office desk with laptop and coffee";
          imageBrief.style = "photo";
          imageBrief.searchTerms.unshift("modern office workspace", "business laptop");
      }
      
      console.log(`[Generator] Fallback Brief Applied: ${JSON.stringify(imageBrief)}`);
  }

  // Ensure we always have at least one search term for Serper/Unsplash
  if (imageBrief) {
      if (!Array.isArray(imageBrief.searchTerms)) {
          imageBrief.searchTerms = [];
      }
      if (imageBrief.searchTerms.length === 0) {
          if (imageBrief.subject && imageBrief.subject.length > 0) {
              imageBrief.searchTerms.push(imageBrief.subject);
          }
          if (!imageBrief.searchTerms.length) {
              imageBrief.searchTerms.push(params.topic);
          } else {
              imageBrief.searchTerms.push(params.topic);
          }
      }
  }

  if (imageBrief && imageBrief.searchTerms && imageBrief.searchTerms.length > 0) {
      const tags = params.targetTag ? [params.targetTag] : [];

      const norm = (s: string) => String(s || "")
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/\s+/g, " ")
        .trim();

      const candidateTerms: string[] = [];
      const pushTerm = (term?: string | null) => {
        const value = String(term || "").trim();
        if (!value) return;
        candidateTerms.push(value);
      };

      // 1) Terms from the brief generated by AI (priority)
      for (const term of imageBrief.searchTerms) pushTerm(term);
      // 2) Subject and simplified variants
      pushTerm(imageBrief.subject);
      // 3) Topic/tag combinations for fallback recovery
      if (params.targetTag) pushTerm(`${params.targetTag} ${params.topic}`);
      pushTerm(params.topic);
      if (params.targetTag) pushTerm(params.targetTag);
      // 4) Shorter topic variant (helps when title is long/marketing-heavy)
      const topicShort = params.topic.split(/[:\-|]/)[0]?.trim();
      if (topicShort && topicShort !== params.topic) pushTerm(topicShort);

      const seen = new Set<string>();
      const uniqueTerms = candidateTerms.filter((t) => {
        const k = norm(t);
        if (!k || seen.has(k)) return false;
        seen.add(k);
        return true;
      }).slice(0, 8);

      const allowUnsplashFallback = params.allowUnsplashFallback !== false;
      const allowPlaceholderFallback = params.allowPlaceholderFallback !== false;

      for (let i = 0; i < uniqueTerms.length; i++) {
        const primaryTerm = uniqueTerms[i];
        const rotatedTerms = [primaryTerm, ...uniqueTerms.filter((t) => t !== primaryTerm)].slice(0, 4);
        const attemptBrief = { ...imageBrief, searchTerms: rotatedTerms };
        const serperDebug: SerperSearchDebug = { attempts: [] };
        const attemptDebugEntry: NonNullable<CoverImageResolution["debug"]>["queryTermsTried"][number] = {
          primaryTerm,
          rotatedTerms,
          serper: serperDebug,
          unsplashAttempted: false,
          unsplashMatched: false,
        };
        debug.queryTermsTried.push(attemptDebugEntry);

        const serperData = await searchSerperImage(attemptBrief, tags, {
          excludeUrls: params.excludeUrls,
          domainMode: params.serperDomainMode || "strict",
          titleHint: params.topic,
          debugCollector: serperDebug,
        });
        if (serperData) {
            coverImage = serperData.url;
            imageResult = { provider: "serper", ...serperData, query: primaryTerm };
            imageBrief.searchTerms = rotatedTerms;
            break;
        }

        if (allowUnsplashFallback) {
          attemptDebugEntry.unsplashAttempted = true;
          console.log(`Serper returned no safe image for '${primaryTerm}'. Trying Unsplash...`);
          const unsplashData = await searchUnsplashImage(primaryTerm, tags, { excludeUrls: params.excludeUrls });
          if (unsplashData) {
             attemptDebugEntry.unsplashMatched = true;
             coverImage = unsplashData.url;
             imageResult = { provider: "unsplash", ...unsplashData, query: primaryTerm };
             imageBrief.searchTerms = rotatedTerms;
             break;
          }
        }
      }

      if (!coverImage && allowPlaceholderFallback) {
         coverImage = "https://placehold.co/1200x630/e2e8f0/1e293b.png?text=Site%20%26%20Lead";
         imageResult = { provider: "placeholder", url: coverImage, reason: "all_queries_exhausted" };
         debug.exhaustedAllQueries = true;
      }
  }

  if (!coverImage) debug.exhaustedAllQueries = true;
  return { coverImage, imageBrief, imageResult, debug };
}

async function regenerateImageBriefFromPostContent(params: {
  title: string;
  category?: string;
  excerpt?: string;
  contentHtml?: string;
}): Promise<any | undefined> {
  try {
    const $ = cheerio.load(params.contentHtml || "");
    const contentText = $("body").text().replace(/\s+/g, " ").trim().slice(0, 2200);
    const imageBriefPrompt = `
Você é diretor(a) de arte editorial para blog de marketing/tecnologia.
Crie APENAS JSON com um imageBrief para a imagem de capa de um artigo.

TÍTULO: ${params.title}
CATEGORIA: ${params.category || ""}
EXCERTO: ${params.excerpt || ""}
CONTEÚDO (trecho): ${contentText}

Regras:
- A imagem precisa representar o tema do artigo (não pessoa famosa aleatória, não retrato de celebridade).
- Evite imagens genéricas de "office desk" se o tema for específico.
- Prefira termos de busca em inglês.
- Se o tema for WhatsApp/comunidade, foque em smartphone/chat/comunidade e NÃO retrato/celebridade.

Retorne JSON:
{
  "imageBrief": {
    "style": "photo|illustration|diagram|3d",
    "subject": "string",
    "mood": "string",
    "mustHave": ["..."],
    "mustAvoid": ["..."],
    "searchTerms": ["...", "...", "..."]
  }
}`;
    const aiRaw = await callOpenAI("Você responde somente JSON válido.", imageBriefPrompt);
    const parsed = parseJson(aiRaw);
    const briefCandidate = parsed?.imageBrief || parsed;
    if (!briefCandidate || typeof briefCandidate !== "object") return undefined;

    const existingTerms = Array.isArray(briefCandidate.searchTerms) ? briefCandidate.searchTerms : [];
    // Force exact-title search first (same behavior used in manual fix)
    briefCandidate.searchTerms = [params.title, ...existingTerms].filter(Boolean);
    return briefCandidate;
  } catch (error) {
    console.warn("[Generator] Failed to regenerate imageBrief from post content.", error);
    return undefined;
  }
}

export async function resolveCoverImageForPostStrategy(params: {
  postId?: number;
  title: string;
  category?: string;
  targetTag?: string;
  excerpt?: string;
  contentHtml?: string;
  currentCoverImage?: string | null;
  storedImageBrief?: any;
  storedImageSearchTerms?: string[];
}): Promise<CoverImagePostStrategyResult> {
  const allPosts = await storage.listBlogPosts({ limit: 1000 });
  const excludeUrls = allPosts
    .filter((p) => (typeof params.postId === "number" ? p.id !== params.postId : true))
    .map((p) => p.coverImage)
    .filter((u): u is string => !!u && typeof u === "string");
  if (params.currentCoverImage) excludeUrls.push(params.currentCoverImage);

  const regeneratedImageBrief = await regenerateImageBriefFromPostContent({
    title: params.title,
    category: params.category,
    excerpt: params.excerpt,
    contentHtml: params.contentHtml,
  });

  const firstPass = await resolveCoverImageForTopic({
    topic: params.title,
    targetTag: params.targetTag || params.category,
    imageBrief: regeneratedImageBrief || params.storedImageBrief,
    imageSearchTerms: params.storedImageSearchTerms,
    excludeUrls,
    allowUnsplashFallback: false,
    allowPlaceholderFallback: false,
    serperDomainMode: "broad",
  });

  // Retry once without any prior brief if no result, to force deterministic term construction from title/tag.
  const finalResolution =
    firstPass.coverImage && firstPass.imageResult
      ? firstPass
      : await resolveCoverImageForTopic({
          topic: params.title,
          targetTag: params.targetTag || params.category,
          imageBrief: undefined,
          imageSearchTerms: [],
          excludeUrls,
          allowUnsplashFallback: false,
          allowPlaceholderFallback: false,
          serperDomainMode: "broad",
        });

  const briefSource: CoverImagePostStrategyResult["briefSource"] = regeneratedImageBrief
    ? "ai_regenerated"
    : params.storedImageBrief
      ? "stored"
      : "fallback";

  return {
    ...finalResolution,
    briefSource,
    debug: {
      ...(finalResolution.debug || { queryTermsTried: [] }),
      targetTag: params.targetTag || params.category,
      topic: params.title,
    },
  };
}

async function fetchSourceContent(url: string): Promise<{ url: string; title: string; text: string; html: string } | null> {
  try {
    const timeout = new Promise<never>((_, reject) => 
      setTimeout(() => reject(new Error("Timeout")), 10000)
    );
    
    const htmlPromise = fetchWithSecurity(url);
    const html = await Promise.race([htmlPromise, timeout]) as string;

    const $ = cheerio.load(html);
    $("script, style, nav, footer, header, .ads, .sidebar").remove();
    
    const title = $("title").text().trim() || url;
    const text = $("body").text().replace(/\s+/g, " ").substring(0, 5000); 
    
    return { url, title, text, html };
  } catch (error) {
    console.error(`Error fetching source ${url}:`, error);
    return null;
  }
}

// Dynamic tag variants (algorithmic, no hardcode) and source ideas extraction
function buildTagVariants(tag: string): string[] {
  const base = tag.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const tokens = base.split(/[\s\.\-_/]+/).filter(Boolean);
  const variants = new Set<string>();
  variants.add(base);
  variants.add(tokens.join(" "));
  variants.add(tokens.join("-"));
  variants.add(tokens.join(""));
  if (tokens.length > 1) {
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      variants.add(t);
    }
  }
  return Array.from(variants);
}

export async function getSourceIdeasForTag(tag: string, sources: string[]): Promise<string> {
  const snippets: string[] = [];
  const lowerTag = tag.toLowerCase();
  const synonyms = buildTagVariants(lowerTag);

  for (const url of sources) {
    if (!url || !url.trim()) continue;
    try {
      const data = await fetchSourceContent(url);
      if (!data || !data.text) continue;

      const title = (data.title || data.url).trim().replace(/\s+/g, " ");
      const cacheKey = `${lowerTag}|${url}`;
      const now = Date.now();
      let points: string[] | null = null;

      const cached = SOURCE_IDEA_CACHE.get(cacheKey);
      if (cached && cached.expires > now) {
        points = cached.points;
      }

      if (!points) {
        points = [];
        try {
          const $ = cheerio.load(data.html);
          $("script, style, nav, footer, header, .ads, .sidebar").remove();
          const headingSelectors = ["h1", "h2", "h3"];
          const textLower = ($("body").text() || "").toLowerCase();
          const docRelevant = synonyms.some(term => textLower.includes(term));
          $(headingSelectors.join(",")).each((_, el) => {
            const h = $(el).text().trim().replace(/\s+/g, " ");
            const para = $(el).nextAll("p").first().text().trim().replace(/\s+/g, " ");
            const candidate = `${h}${para ? " — " + para : ""}`;
            const candLower = candidate.toLowerCase();
            if (docRelevant || synonyms.some(term => candLower.includes(term))) {
              points!.push(`- ${title}: ${candidate.substring(0, 300)}...`);
            }
          });
        } catch {}

        if (points.length < 3) {
          const text = data.text.replace(/\s+/g, " ");
          const sentences = text.split(/(?<=[.!?])\\s+/).map(s => s.trim());
          for (const s of sentences) {
            const sLower = s.toLowerCase();
            if (synonyms.some(term => sLower.includes(term))) {
              points.push(`- ${title}: ${s.substring(0, 300)}...`);
              if (points.length >= 6) break;
            }
          }
        }

        SOURCE_IDEA_CACHE.set(cacheKey, { points, expires: now + IDEAS_TTL_MS });
      }

      for (const p of points.slice(0, 3)) {
        snippets.push(p);
      }
    } catch {
      continue;
    }
  }

  if (!snippets.length) return "";
  return snippets.slice(0, 6).join("\\n");
}

// ... AI Config & Helper Functions (reuse existing logic or simplify imports if separated) ...
// For brevity in this full rewrite, I'm including the helper logic inline or assuming it's same as before.
// I will keep the existing AI Config logic to ensure compatibility.

export interface AIProviderConfig {
  provider: "openai" | "openrouter";
  apiKey: string;
  model: string;
  validated?: boolean;
}

export interface AIConfig {
  primary: AIProviderConfig;
  fallback1: AIProviderConfig;
  fallback2: AIProviderConfig;
}

async function getAIConfig(): Promise<AIConfig | null> {
  const config = await storage.getSystemSetting("ai_config");
  if (config && (config as any).primary) {
    return config as AIConfig;
  }
  // Legacy Fallback
  let apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const setting = await storage.getSystemSetting("openai_api_key");
    if (setting) {
        if (typeof setting === "string" && setting.startsWith("sk-")) apiKey = setting;
        else if ((setting as any).key) apiKey = (setting as any).key;
    }
  }
  if (apiKey) {
    return {
      primary: { provider: "openai", apiKey, model: "gpt-4o" },
      fallback1: { provider: "openai", apiKey: "", model: "" },
      fallback2: { provider: "openai", apiKey: "", model: "" }
    };
  }
  return null;
}

export async function callAI(systemPrompt: string, userPrompt: string, configOverride?: AIConfig, startIndex = 0, allowFallback = true): Promise<{ content: string, providerIndex: number, error?: string }> {
  const config = configOverride || await getAIConfig();
  if (!config) {
    console.log("No AI Config found.");
    return { content: "", providerIndex: -1, error: "No AI Config found" };
  }
  const allProviders = [config.primary, config.fallback1, config.fallback2];

  let lastError: string | undefined;

  const endIndex = allowFallback ? allProviders.length : startIndex + 1;

  for (let i = startIndex; i < endIndex; i++) {
    const providerConfig = allProviders[i];
    if (!providerConfig || !providerConfig.apiKey) continue;

    try {
      const isOpenRouter = providerConfig.provider === "openrouter";
      const baseURL = isOpenRouter ? "https://openrouter.ai/api/v1" : undefined;
      const model = providerConfig.model || (isOpenRouter ? DEFAULT_OPENROUTER_MODEL : DEFAULT_AI_MODEL);

      const openai = new OpenAI({ apiKey: providerConfig.apiKey, baseURL });
      
      // Add timeout to prevent hanging indefinitely (180 seconds for reasoning models)
      const timeoutPromise = new Promise<any>((_, reject) => 
          setTimeout(() => reject(new Error("AI Request Timeout (180s)")), 180000)
      );

      const responsePromise = openai.chat.completions.create({
        model,
        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }],
        temperature: 0.7,
      });

      const response = await Promise.race([responsePromise, timeoutPromise]);

      const content = response.choices[0]?.message?.content || "";
      if (content) return { content, providerIndex: i };
    } catch (error: any) {
      console.error(`AI provider failed (${providerConfig.provider} at index ${i}):`, error);
      lastError = error.message || String(error);
      
      // If allowFallback is false, stop immediately
      if (!allowFallback) break;
    }
  }
  return { content: "", providerIndex: -1, error: lastError };
}

export async function callOpenAI(systemPrompt: string, userPrompt: string, configOverride?: AIConfig): Promise<string> {
  const { content } = await callAI(systemPrompt, userPrompt, configOverride);
  return content;
}


export const SYSTEM_PROMPT_TEMPLATE = `
    Você é um Editor Chefe de um blog de Marketing e Tecnologia.
    Sua missão é criar um artigo PROFISSIONAL, denso, original e otimizado para SEO.
    
    ESTRUTURA OBRIGATÓRIA (HTML, por intenção editorial — títulos de seção PODEM variar):
    1. <h1>Título Otimizado (SEO)</h1>
    2. Introdução forte e específica (sem abertura genérica tipo "Você sabia que..." ou "Neste guia vamos explorar...").
    3. Uma seção explicando conceito/base do tema (ex.: definição, visão prática, contexto).
    4. Uma seção de cenários / onde faz sentido usar / aplicações reais (use <ul> quando ajudar).
    5. Uma seção de limites / contra-indicações / quando evitar.
    6. Uma seção de erros, falhas ou armadilhas (título livre; não precisa repetir "Erros comuns").
    7. Uma seção de implementação (passos, framework, checklist ou plano de ação) com densidade técnica.
    8. Conclusão + recomendação final.
    9. <div class="cta-box">...</div> (Use o contexto abaixo para criar um CTA persuasivo).
    
    REGRAS ANTI-TEMPLATE (IMPORTANTES):
    - Evite repetir literalmente headings padrão em todo post ("Erros comuns", "Passo a passo", "Quando usar", "Quando não usar", etc.).
    - Você PODE usar essas expressões se forem a melhor opção, mas priorize variação editorial natural.
    - Evite introduções genéricas e previsíveis.
    - Encorpore o texto com exemplos, detalhes práticos e contexto técnico do tema (não apenas listas superficiais).
    
    CONTEXTO DO CTA (Venda este serviço):
    "{{ctaContext}}"
    
    TAG PRINCIPAL: {{targetTag}}
    
    REGRAS VISUAIS (IMAGE BRIEF):
    - Analise o título e o conteúdo para definir a melhor imagem de capa.
    - Crie um "brief" visual detalhado para o motor de busca.
    - O campo "imageBrief" deve conter:
      - "style": (photo, illustration, 3d, diagram)
      - "subject": O objeto principal da imagem (ex: "analytics dashboard on laptop", "team meeting in modern office")
      - "mood": (clean, professional, tech, corporate)
      - "mustHave": Lista de elementos obrigatórios (ex: ["laptop", "charts"])
      - "mustAvoid": Lista de elementos proibidos (ex: ["people selfie", "text", "messy"])
      - "searchTerms": 3 termos de busca em inglês (ex: ["analytics dashboard", "business meeting", "marketing strategy"])

    OBJETIVO DE QUALIDADE SEO (RÉGUA INTERNA):
    - Não apenas "preencher campos": produza saída pensando em nota alta por campo.
    - Tente deixar o máximo possível dos campos perto de 100/100:
      * Título (H1): claro, específico, termo foco cedo, sem repetição desnecessária.
      * Meta Title: 30-60 chars, termo foco cedo, diferente do H1 (melhor CTR).
      * Meta Description: 140-165 chars, termo foco cedo, intenção/CTA, sem abertura genérica.
      * Slug: curto, limpo, lowercase-hyphen, refletindo o tema.
      * Canonical: "/blog/{slug}" coerente.
      * Excerpt: 120-220 chars, específico e diferente da meta description.
      * Conteúdo: headings fortes, termo foco no início e em subtítulos, boa estrutura.
      * Conteúdo (editorial): evitar padrão repetitivo, incluir exemplos concretos e especificidade técnica.
      * Links internos: 3-6 slugs reais relevantes e aplicáveis no conteúdo.

    Retorne APENAS JSON:
    {
      "htmlContent": "...",
      "excerpt": "...", // resumo curto para card/lista (120-220 chars)
      "metaTitle": "...", 
      "metaDescription": "...",
      "slug": "...",
      "canonicalPath": "/blog/seu-slug",
      "coverImageAlt": "...", // alt editorial sugerido para a capa (descritivo + contexto do tema)
      "imageBrief": {
        "style": "...",
        "subject": "...",
        "mood": "...",
        "mustHave": ["..."],
        "mustAvoid": ["..."],
        "searchTerms": ["..."]
      },
      "relatedSlugs": []
    }
  `;

function buildEditorialPolicyPrompt() {
  const snapshot = getSeoGateConfigSnapshot();
  const policy = snapshot.editorialPolicy;
  const formatList = (items: string[]) => items.map((item) => `- ${item}`).join("\n");
  return `
    POLÍTICA EDITORIAL DINÂMICA (obedeça sem quebrar as outras obrigações do fluxo):
    - minH2: ${snapshot.minH2}
    - minInternalLinks: ${snapshot.minInternalLinks}
    - Intenções aceitas para contexto de uso/aplicação:
    ${formatList(policy.intents.usage)}
    - Intenções aceitas para cautela/limites/evitar:
    ${formatList(policy.intents.caution)}
    - Intenções aceitas para erros/armadilhas/falhas:
    ${formatList(policy.intents.pitfalls)}
  `;
}

export async function generateBlogPost(params: GenerateParams): Promise<GeneratedPost> {
  console.log(`[Generator] Starting generation for: ${params.topic}`);

  const sourceContents = [];
  const sourceRefs = [];
  for (const url of params.sources) {
    if (!url.trim()) continue;
    const data = await fetchSourceContent(url);
    if (data) {
      sourceContents.push(data);
      try {
        const domain = new URL(data.url).hostname.replace(/^www\./, "");
        const t = (data.title || data.url).trim().replace(/\s+/g, " ");
        const short = t.length > 120 ? (t.substring(0, 117) + "...") : t;
        const cleanedTitle = `${domain} – ${short}`;
        sourceRefs.push({ url: data.url, title: cleanedTitle, accessDate: new Date().toISOString() });
      } catch {
        sourceRefs.push({ url: data.url, title: data.title || data.url, accessDate: new Date().toISOString() });
      }
    }
  }

  // 2. Construct Prompt (With CTA Context & Unsplash logic)
  const systemPrompt = SYSTEM_PROMPT_TEMPLATE
    .replace("{{topic}}", params.topic)
    .replace("{{ctaContext}}", params.ctaContext || "Nossos serviços de tecnologia e marketing.")
    .replace("{{targetTag}}", params.targetTag || params.category)
    .concat(buildEditorialPolicyPrompt());

  const existingCatalog = (params.existingPostCatalog && params.existingPostCatalog.length > 0)
    ? params.existingPostCatalog
    : (params.existingPosts || []).map((slug) => ({ slug, title: slug }));

  const userPrompt = `
    Escreva sobre: ${params.topic}.
    
    CONTEXTO DA POSTAGEM:
    - Categoria: ${params.category}
    - Tag principal (foco): ${params.targetTag || params.category}
    - Objetivo comercial / CTA: ${params.ctaContext || "Nossos serviços de tecnologia e marketing."}
    
    FONTES DE PESQUISA (PRIORIDADE MÁXIMA):
    As informações abaixo devem ser a base principal do artigo. Use seu conhecimento geral apenas para conectar os pontos, formatar ou preencher lacunas óbvias. NÃO contradiga as fontes.
    
    ${sourceContents.map((s, i) => `[Fonte ${i+1}: ${s.title}]
    ${s.text.substring(0, 2500)}...
    `).join("\n\n")}

    POSTS EXISTENTES PARA LINKAGEM INTERNA (slug -> título):
    ${existingCatalog.length
      ? existingCatalog.slice(0, 120).map((p) => `- ${p.slug} -> ${p.title}`).join("\n")
      : "(nenhum ainda)"}

    Regra obrigatória para "relatedSlugs":
    - Retorne de 3 a 6 slugs SOMENTE da lista acima.
    - Não invente slugs.
    - Escolha apenas links realmente relacionados ao tema.
    
    Regras extras de metadados:
    - Gere "excerpt" diferente de "metaDescription" quando possível (mais natural para card/lista).
    - Gere "canonicalPath" no formato "/blog/{slug}".
    - Gere "coverImageAlt" descritivo (sem keyword stuffing), alinhado ao tema foco do post.

    IMPORTANTE (score-guided writing):
    - Seu objetivo não é apenas cumprir a estrutura.
    - Seu objetivo é maximizar a qualidade dos campos de SEO (título, meta title, meta description, slug, canonical, excerpt, links internos, estrutura) e a naturalidade editorial.
    - Antes de responder, revise mentalmente se cada campo está forte e específico (não genérico).
    - Evite headings previsíveis em bloco e evite listas rasas sem explicação.
    - Inclua exemplos e detalhes técnicos compatíveis com a tag principal.
  `;

  // 3. First Pass Generation
  let generationResult = await callAI(systemPrompt, userPrompt);
  let result = parseJson(generationResult.content);
  
  if (!result) return mockFallback(params, generationResult.error || "Failed to parse AI response");

  result.relatedSlugs = sanitizeRelatedSlugs(
    result.relatedSlugs,
    existingCatalog.map((p) => p.slug),
    result.slug,
    result.metaTitle || params.topic
  );

  // 4. "Editor Chefe" - Auto-Correction Loop (1 Pass)
  const validation = validateSeo({
    title: result.metaTitle,
    content: result.htmlContent,
    metaTitle: result.metaTitle,
    metaDescription: result.metaDescription
  });

  if (!validation.isValid) {
    console.log("[Editor Chefe] Validations failed. Requesting fixes:", validation.errors);
    
    // Determine Fallback Provider (Next in line)
    const currentProviderIndex = generationResult.providerIndex;
    const nextProviderIndex = currentProviderIndex + 1;
    
    console.log(`[Editor Chefe] Switching to provider index ${nextProviderIndex} for review (Current: ${currentProviderIndex})`);

    const preFixQuality = await evaluatePostQualityForGeneratedDraft({
      title: result.metaTitle || params.topic,
      slug: result.slug || "",
      category: params.category,
      content: result.htmlContent || "",
      excerpt: result.excerpt || "",
      metaTitle: result.metaTitle || "",
      metaDescription: result.metaDescription || "",
      canonicalPath: result.canonicalPath || "",
      internalLinks: Array.isArray(result.relatedSlugs) ? result.relatedSlugs : [],
      seoParams: {
        targetTag: params.targetTag || params.category,
        imageBrief: result.imageBrief,
      },
    });
    const preFixTargets = pickScoreGuidedTargets(preFixQuality).slice(0, 6);

    const fixPrompt = `
      O artigo gerado tem problemas de SEO/Estrutura. Corrija-os mantendo o conteúdo rico.
      Objetivo adicional: além de passar na validação, melhore a nota dos campos fracos o máximo possível (sem destruir o que já está bom).
      
      JSON ATUAL GERADO (use como base e preserve os campos úteis, especialmente "imageBrief"):
      ${JSON.stringify(result)}
      
      ERROS A CORRIGIR:
      ${validation.errors.map(e => `- ${e}`).join("\n")}
      
      ${validation.warnings.map(w => `- ${w}`).join("\n")}

      CAMPOS COM SCORE BAIXO (priorize também):
      ${preFixTargets.length
        ? preFixTargets.map((t) => {
            const problems = [...t.failedChecks.slice(0, 2), ...t.warnedChecks.slice(0, 2)];
            return `- ${t.label} [${t.id}] ${t.score}/100 (alvo >= ${t.threshold})\n  ${problems.map((p) => `• ${p}`).join("\n  ")}`;
          }).join("\n")
        : "- Nenhum campo extra listado (foque nos erros de validação)."}
      
      Regras:
      - Preserve "imageBrief" e "relatedSlugs" se já estiverem coerentes.
      - Corrija apenas o necessário para passar na validação.
      - Mas, se tocar em um campo, tente deixá-lo excelente (não apenas mínimo aceitável).
      - Se houver problemas de conteúdo/legibilidade, reduza padrão de template e aumente especificidade prática.
      - Retorne o JSON completo corrigido.
      
      ${buildEditorialPolicyPrompt()}
    `;
    
    // Try with next provider
    let fixedGeneration = await callAI(systemPrompt, fixPrompt, undefined, nextProviderIndex);
    
    // If next provider failed or wasn't available, fallback to primary (0)
    if (!fixedGeneration.content) {
        console.log("[Editor Chefe] Next provider unavailable. Falling back to Primary for fixes.");
        fixedGeneration = await callAI(systemPrompt, fixPrompt, undefined, 0);
    }

    const fixedResult = parseJson(fixedGeneration.content);
    if (fixedResult) {
      // SAFE MERGE: Only overwrite if fixedResult has valid content
      if (fixedResult.htmlContent && fixedResult.htmlContent.length > 50) {
          result = fixedResult; // Accept fixes
          result.relatedSlugs = sanitizeRelatedSlugs(
            result.relatedSlugs,
            existingCatalog.map((p) => p.slug),
            result.slug,
            result.metaTitle || params.topic
          );
          console.log("[Editor Chefe] Fixes applied successfully.");
      } else {
          console.warn("[Editor Chefe] Fixed result had empty content. Discarding fixes to preserve original.");
          // We can at least try to apply metadata fixes if content failed
          if (fixedResult.metaTitle) result.metaTitle = fixedResult.metaTitle;
          if (fixedResult.metaDescription) result.metaDescription = fixedResult.metaDescription;
          if (fixedResult.relatedSlugs) {
            result.relatedSlugs = sanitizeRelatedSlugs(
              fixedResult.relatedSlugs,
              existingCatalog.map((p) => p.slug),
              result.slug,
              (fixedResult.metaTitle || result.metaTitle || params.topic)
            );
          }
      }
    }
  }

  // 4.1 Score-Guided Review (Phase 2.1)
  // Uses backend postQuality field scores (Yoast-like checks) to coach the AI on weak inputs.
  try {
    const draftForQuality = {
      title: result.metaTitle || params.topic,
      slug: result.slug || "",
      category: params.category,
      content: result.htmlContent || "",
      excerpt: result.excerpt || "",
      metaTitle: result.metaTitle || "",
      metaDescription: result.metaDescription || "",
      canonicalPath: result.canonicalPath || "",
      internalLinks: Array.isArray(result.relatedSlugs) ? result.relatedSlugs : [],
      seoParams: {
        targetTag: params.targetTag || params.category,
        imageBrief: result.imageBrief,
      },
    };

    const qualityBeforeScoreReview = await evaluatePostQualityForGeneratedDraft(draftForQuality);
    const scoreTargets = pickScoreGuidedTargets(qualityBeforeScoreReview);
    const highPriorityTargets = scoreTargets.filter((t) => t.id !== "readability" || t.score < 55);

    if (highPriorityTargets.length > 0) {
      console.log(
        "[Editor Chefe][Score Review] Targets:",
        highPriorityTargets.map((t) => `${t.id}:${t.score}<${t.threshold}`).join(", ")
      );

      const scoreGuidedPrompt = `
        O artigo abaixo já foi gerado e precisa de uma revisão fina orientada por score (campo a campo).

        JSON ATUAL GERADO (base):
        ${JSON.stringify(result)}

        TEMA:
        - Tópico: ${params.topic}
        - Categoria: ${params.category}
        - Tag principal: ${params.targetTag || params.category}
        - Termo foco avaliado: ${qualityBeforeScoreReview?.focusKeyphrase || "(não definido)"}

        CAMPOS COM NOTA ABAIXO DO LIMITE (corrigir APENAS estes, preservando o restante):
        ${highPriorityTargets.map((t) => {
          const problems = [...t.failedChecks.slice(0, 3), ...t.warnedChecks.slice(0, 2)];
          return `- ${t.label} [${t.id}] score ${t.score}/100 (alvo >= ${t.threshold})
  Problemas:
  ${problems.length ? problems.map((p) => `  • ${p}`).join("\n") : "  • Melhorar clareza e aderência ao termo foco"}`;
        }).join("\n")}

        REGRAS:
        - Preserve a estrutura geral, o conteúdo bom e os campos já fortes.
        - Preserve "imageBrief" e "relatedSlugs" se estiverem coerentes.
        - Não invente slugs em "relatedSlugs" (apenas ajuste se necessário).
        - Se o problema for de metadados, priorize corrigir metadados antes de reescrever HTML.
        - Se Conteúdo/Legibilidade/Naturalidade/Profundidade estiverem fracos, reduza headings padronizados, troque aberturas genéricas e adicione exemplos práticos/especificidade técnica.
        - Se Profundidade estiver baixa, encorpe seções com explicações operacionais (não apenas bullets curtos).
        - Reescreva HTML somente se necessário para melhorar Conteúdo/Estrutura/Links internos/Legibilidade.
        - Retorne o JSON COMPLETO corrigido (mesmo formato original).
      `;

      let scoreFix = await callAI(systemPrompt, scoreGuidedPrompt);
      let scoreFixedResult = parseJson(scoreFix.content);

      if (scoreFixedResult) {
        // Safe merge: preserve current fields if the AI omits / degrades them.
        if (scoreFixedResult.htmlContent && scoreFixedResult.htmlContent.length > 50) {
          result.htmlContent = scoreFixedResult.htmlContent;
        }
        if (scoreFixedResult.metaTitle) result.metaTitle = scoreFixedResult.metaTitle;
        if (scoreFixedResult.metaDescription) result.metaDescription = scoreFixedResult.metaDescription;
        if (scoreFixedResult.slug) result.slug = scoreFixedResult.slug;
        if (scoreFixedResult.canonicalPath) result.canonicalPath = scoreFixedResult.canonicalPath;
        if (scoreFixedResult.excerpt) result.excerpt = scoreFixedResult.excerpt;
        if (scoreFixedResult.imageBrief && typeof scoreFixedResult.imageBrief === "object") {
          result.imageBrief = scoreFixedResult.imageBrief;
        }
        result.relatedSlugs = sanitizeRelatedSlugs(
          scoreFixedResult.relatedSlugs ?? result.relatedSlugs,
          existingCatalog.map((p) => p.slug),
          scoreFixedResult.slug || result.slug,
          scoreFixedResult.metaTitle || result.metaTitle || params.topic
        );

        const qualityAfterScoreReview = await evaluatePostQualityForGeneratedDraft({
          ...draftForQuality,
          title: result.metaTitle || params.topic,
          slug: result.slug || "",
          content: result.htmlContent || "",
          excerpt: result.excerpt || "",
          metaTitle: result.metaTitle || "",
          metaDescription: result.metaDescription || "",
          canonicalPath: result.canonicalPath || "",
          internalLinks: Array.isArray(result.relatedSlugs) ? result.relatedSlugs : [],
          seoParams: {
            targetTag: params.targetTag || params.category,
            imageBrief: result.imageBrief,
          },
        });

        if (qualityBeforeScoreReview && qualityAfterScoreReview) {
          console.log(
            `[Editor Chefe][Score Review] SEO ${qualityBeforeScoreReview.scores.seo} -> ${qualityAfterScoreReview.scores.seo} | Editorial ${(qualityBeforeScoreReview.scores.editorial ?? 0)} -> ${(qualityAfterScoreReview.scores.editorial ?? 0)} | Depth ${(qualityBeforeScoreReview.scores.depth ?? 0)} -> ${(qualityAfterScoreReview.scores.depth ?? 0)} | Final ${qualityBeforeScoreReview.scores.final} -> ${qualityAfterScoreReview.scores.final}`
          );
        }
      } else {
        console.warn("[Editor Chefe][Score Review] IA retornou JSON inválido. Mantendo versão anterior.");
      }
    }
  } catch (e) {
    console.warn("[Editor Chefe][Score Review] Skipped due to error:", e);
  }

  // 4.2 Depth-Only Review (Phase 2.3)
  // Dedicated pass to improve practical depth without competing with metadata fixes.
  try {
    const draftForDepth = {
      title: result.metaTitle || params.topic,
      slug: result.slug || "",
      category: params.category,
      content: result.htmlContent || "",
      excerpt: result.excerpt || "",
      metaTitle: result.metaTitle || "",
      metaDescription: result.metaDescription || "",
      canonicalPath: result.canonicalPath || "",
      internalLinks: Array.isArray(result.relatedSlugs) ? result.relatedSlugs : [],
      seoParams: {
        targetTag: params.targetTag || params.category,
        imageBrief: result.imageBrief,
      },
    };

    let depthQuality = await evaluatePostQualityForGeneratedDraft(draftForDepth);
    let depthScore = getNormalizedFieldScore(depthQuality, "editorialDepth");
    if (depthQuality && depthScore < EDITORIAL_DEPTH_TARGET_THRESHOLD) {
      const passes = depthScore < EDITORIAL_DEPTH_CRITICAL_THRESHOLD ? 2 : 1;
      const beforeDepthScore = depthScore;
      const beforeFinalScore = depthQuality?.scores?.final ?? 0;

      for (let pass = 1; pass <= passes && depthScore < EDITORIAL_DEPTH_TARGET_THRESHOLD; pass++) {
        const depthField = depthQuality?.fieldScores?.editorialDepth;
        const contentField = depthQuality?.fieldScores?.content;
        const readabilityField = depthQuality?.fieldScores?.readability;
        const naturalField = depthQuality?.fieldScores?.editorialNaturalness;
        const depthProblems = [
          ...(depthField?.checks || []).filter((c) => c.status !== "pass").map((c) => c.message).slice(0, 6),
          ...(contentField?.checks || []).filter((c) => c.status === "fail").map((c) => `Conteúdo: ${c.message}`).slice(0, 2),
          ...(naturalField?.checks || []).filter((c) => c.status !== "pass").map((c) => `Naturalidade: ${c.message}`).slice(0, 2),
          ...(readabilityField?.checks || []).filter((c) => c.status === "fail").map((c) => `Legibilidade: ${c.message}`).slice(0, 2),
        ];

        const depthPrompt = `
          Faça UMA revisão focada exclusivamente em PROFUNDIDADE EDITORIAL (passo ${pass}/${passes}).

          OBJETIVO:
          - aumentar a profundidade do texto e o valor prático;
          - manter SEO e estrutura que já estão bons;
          - reduzir listas rasas e explicar melhor as seções.

          JSON ATUAL (base):
          ${JSON.stringify(result)}

          CONTEXTO:
          - Tópico: ${params.topic}
          - Categoria: ${params.category}
          - Tag principal: ${params.targetTag || params.category}
          - Termo foco: ${depthQuality?.focusKeyphrase || "(não definido)"}

          SCORES ATUAIS:
          - Final: ${depthQuality?.scores?.final ?? "--"}/100
          - SEO: ${depthQuality?.scores?.seo ?? "--"}/100
          - Naturalidade: ${depthQuality?.scores?.editorial ?? "--"}/100
          - Profundidade: ${depthScore}/100

          PROBLEMAS DE PROFUNDIDADE (corrigir):
          ${depthProblems.length ? depthProblems.map((p) => `- ${p}`).join("\n") : "- Encorpar seções com aplicação prática e exemplos."}

          REGRAS (MUITO IMPORTANTES):
          - Reescreva APENAS o campo "htmlContent" (e opcionalmente "excerpt" se ficar claramente melhor).
          - NÃO altere slug, metaTitle, metaDescription, canonicalPath, relatedSlugs, imageBrief.
          - Preserve CTA e links internos já existentes no HTML (se houver).
          - Para cada seção principal, adicione explicação + exemplo/situação + orientação prática/critério.
          - Evite só adicionar bullets; desenvolva pelo menos parte dos itens em texto.
          - Evite frases vagas genéricas.
          - Retorne APENAS JSON:
            { "htmlContent": "...", "excerpt": "..." }
        `;

        const depthFix = await callAI(systemPrompt, depthPrompt);
        const depthResult = parseJson(depthFix.content);
        if (!depthResult || typeof depthResult !== "object") {
          console.warn("[Editor Chefe][Depth Review] IA retornou JSON inválido. Encerrando passo.");
          break;
        }

        if (typeof depthResult.htmlContent === "string" && depthResult.htmlContent.length > 50) {
          result.htmlContent = depthResult.htmlContent;
        }
        if (typeof depthResult.excerpt === "string" && depthResult.excerpt.trim()) {
          result.excerpt = depthResult.excerpt;
        }

        depthQuality = await evaluatePostQualityForGeneratedDraft({
          ...draftForDepth,
          title: result.metaTitle || params.topic,
          slug: result.slug || "",
          content: result.htmlContent || "",
          excerpt: result.excerpt || "",
          metaTitle: result.metaTitle || "",
          metaDescription: result.metaDescription || "",
          canonicalPath: result.canonicalPath || "",
          internalLinks: Array.isArray(result.relatedSlugs) ? result.relatedSlugs : [],
          seoParams: {
            targetTag: params.targetTag || params.category,
            imageBrief: result.imageBrief,
          },
        });
        depthScore = getNormalizedFieldScore(depthQuality, "editorialDepth");
      }

      if (depthQuality) {
        console.log(
          `[Editor Chefe][Depth Review] Depth ${beforeDepthScore} -> ${getNormalizedFieldScore(depthQuality, "editorialDepth")} | Final ${beforeFinalScore} -> ${depthQuality.scores.final}`
        );
      }
    }
  } catch (e) {
    console.warn("[Editor Chefe][Depth Review] Skipped due to error:", e);
  }

  // 5. Image Generation (same strategy as manual "Corrigir Imagem (IA)":
  // regenerate brief from content + Google/Serper broad + no Unsplash/placeholder + duplicate avoidance)
  const imageResolution = await resolveCoverImageForPostStrategy({
    title: result.metaTitle || params.topic,
    category: params.category,
    targetTag: params.targetTag,
    excerpt: result.metaDescription,
    contentHtml: result.htmlContent || "",
    storedImageBrief: result.imageBrief,
    storedImageSearchTerms: result.imageSearchTerms,
  });
  const coverImage = imageResolution.coverImage;
  const imageBrief = imageResolution.imageBrief;
  const imageResult = imageResolution.imageResult;

  // 6. Final Assembly
  return {
    title: result.metaTitle || params.topic,
    slug: result.slug || params.topic.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    content: result.htmlContent || "", // Ensure content is never undefined
    contentJson: {}, // Parsing HTML to blocks could be done here if needed
    excerpt: result.excerpt,
    metaTitle: result.metaTitle,
    metaDescription: result.metaDescription,
    canonicalPath: result.canonicalPath,
    coverImageAlt: result.coverImageAlt,
    coverImage: coverImage, 
    sourceRefs,
    relatedSlugs: result.relatedSlugs || [],
    imageSearchTerms: imageBrief?.searchTerms || [],
    imageBrief: imageBrief, // Return the brief
    unsplashResult: imageResult // Mapping to 'unsplashResult' key for compatibility, but content has provider info
  };
}

export async function reviewPostByQualityScores(
  post: BlogPost
): Promise<{
  updates: Partial<BlogPost> | null;
  skipped?: boolean;
  reason?: string;
  targetedFields?: string[];
  qualityBefore?: PostQualityLite | null;
  qualityAfter?: PostQualityLite | null;
  error?: string;
}> {
  const seo = (() => {
    try {
      return typeof post.seoParams === "string" ? JSON.parse(post.seoParams as any) : ((post.seoParams as any) || {});
    } catch {
      return {};
    }
  })();

  const draftForQuality = {
    title: post.title || "",
    slug: post.slug || "",
    category: post.category || "",
    content: post.content || "",
    excerpt: (post as any).excerpt || "",
    metaTitle: post.metaTitle || "",
    metaDescription: post.metaDescription || "",
    canonicalPath: (post as any).canonicalPath || "",
    coverImage: post.coverImage || "",
    coverImageAlt: (post as any).coverImageAlt || "",
    internalLinks: Array.isArray((post as any).internalLinks) ? (post as any).internalLinks : [],
    seoParams: {
      ...(seo || {}),
      targetTag: seo?.targetTag || post.category,
    },
  };

  const qualityBefore = await evaluatePostQualityForGeneratedDraft(draftForQuality);
  const scoreTargets = pickManualScoreGuidedTargets(qualityBefore)
    .filter((t) => t.id !== "coverImage")
    .filter((t) => t.id !== "readability" || t.score < 55);

  if (scoreTargets.length === 0) {
    return {
      updates: null,
      skipped: true,
      reason: "Nenhum campo com score abaixo do limite para revisão guiada.",
      targetedFields: [],
      qualityBefore,
      qualityAfter: qualityBefore,
    };
  }

  const existingCatalog = await storage.getAllBlogPostSlugs();
  const systemPrompt = SYSTEM_PROMPT_TEMPLATE
    .replace("{{topic}}", post.title)
    .replace("{{ctaContext}}", "Conteúdo otimizado para conversão.")
    .replace("{{targetTag}}", seo?.targetTag || post.category || "marketing");

  const buildManualScoreReviewPrompt = (targets: typeof scoreTargets, currentState: any, quality: PostQualityLite | null, passIndex: number) => `
    Faça uma revisão SEO guiada por score para um post já salvo.
    OBJETIVO: maximizar a nota final e aproximar os campos-alvo de 100/100 (sem destruir o que já está bom).
    Esta é a passagem ${passIndex}/2.

    POST ATUAL (BASE):
    {
      "title": ${JSON.stringify(currentState.title || "")},
      "htmlContent": ${JSON.stringify(currentState.content || "")},
      "excerpt": ${JSON.stringify(currentState.excerpt || "")},
      "metaTitle": ${JSON.stringify(currentState.metaTitle || "")},
      "metaDescription": ${JSON.stringify(currentState.metaDescription || "")},
      "slug": ${JSON.stringify(currentState.slug || "")},
      "canonicalPath": ${JSON.stringify(currentState.canonicalPath || "")},
      "coverImageAlt": ${JSON.stringify((currentState as any).coverImageAlt || "")},
      "relatedSlugs": ${JSON.stringify(Array.isArray(currentState.internalLinks) ? currentState.internalLinks : [])}
    }

    SCORE ATUAL:
    - Final: ${quality?.scores?.final ?? "--"}/100
    - SEO: ${quality?.scores?.seo ?? "--"}/100
    - Legibilidade: ${quality?.scores?.readability ?? "--"}/100
    - Naturalidade Editorial: ${quality?.scores?.editorial ?? "--"}/100
    - Profundidade Editorial: ${quality?.scores?.depth ?? "--"}/100
    - Termo foco: ${quality?.focusKeyphrase || "(não definido)"}

    TEMA E CONTEXTO:
    - Categoria: ${post.category}
    - Tag principal: ${seo?.targetTag || post.category}

    CAMPOS A CORRIGIR (somente estes):
    ${targets.map((t) => {
      const problems = [...t.failedChecks.slice(0, 3), ...t.warnedChecks.slice(0, 3)];
      return `- ${t.label} [${t.id}] score ${t.score}/100 (alvo >= ${t.threshold})
  ${problems.length ? problems.map((p) => `• ${p}`).join("\n  ") : "• Melhorar aderência ao termo foco e clareza."}`;
    }).join("\n")}

    POSTS EXISTENTES PARA LINKAGEM INTERNA (slug -> título):
    ${existingCatalog.length ? existingCatalog.slice(0, 120).map((p) => `- ${p.slug} -> ${p.title}`).join("\n") : "(nenhum)"}

    REGRAS:
      - Não altere a URL da imagem de capa ("coverImage"). Você PODE corrigir "coverImageAlt".
      - Preserve o conteúdo bom e o estilo do artigo.
      - Se "Conteúdo", "Legibilidade", "Naturalidade Editorial" ou "Profundidade Editorial" estiverem com score baixo:
        - reduza headings genéricos/padronizados;
        - substitua aberturas genéricas;
        - adicione exemplos concretos e mais especificidade técnica.
        - encorpe seções com explicações operacionais (não apenas bullets curtos).
      - Se "Links Internos" estiver entre os campos-alvo:
        - ajuste "relatedSlugs" (3 a 6 slugs reais da lista)
        - e insira links <a href="/blog/..."> no htmlContent, em contexto natural.
    - Se "coverImageAlt" estiver com nota baixa:
      - escreva um ALT descritivo, específico e alinhado ao termo foco (sem keyword stuffing).
    - Reescreva HTML somente se necessário para elevar score (conteúdo/links/legibilidade).
    - Retorne APENAS JSON com os campos alterados:
      {
        "title": "...",           // opcional
        "htmlContent": "...",     // opcional
        "excerpt": "...",         // opcional
        "metaTitle": "...",       // opcional
        "metaDescription": "...", // opcional
        "slug": "...",            // opcional
        "canonicalPath": "...",   // opcional
        "coverImageAlt": "...",   // opcional
        "relatedSlugs": []        // opcional
      }
  `;

  const applyScoreFixToState = (currentState: any, fixed: any) => {
    const next = { ...currentState };
    if (typeof fixed.title === "string" && fixed.title.trim()) next.title = fixed.title;
    if (typeof fixed.htmlContent === "string" && fixed.htmlContent.length > 50) next.content = fixed.htmlContent;
    if (typeof fixed.excerpt === "string") next.excerpt = fixed.excerpt;
    if (typeof fixed.metaTitle === "string") next.metaTitle = fixed.metaTitle;
    if (typeof fixed.metaDescription === "string") next.metaDescription = fixed.metaDescription;
    if (typeof fixed.slug === "string" && fixed.slug.trim()) next.slug = fixed.slug;
    if (typeof fixed.canonicalPath === "string") next.canonicalPath = fixed.canonicalPath;
    if (typeof fixed.coverImageAlt === "string") next.coverImageAlt = fixed.coverImageAlt;
    next.internalLinks = sanitizeRelatedSlugs(
      fixed.relatedSlugs ?? next.internalLinks,
      existingCatalog.map((p) => p.slug),
      next.slug,
      next.metaTitle || next.title
    );
    return next;
  };

  let workingState = { ...draftForQuality };
  let workingQuality = qualityBefore;
  let remainingTargets = scoreTargets;

  for (let pass = 1; pass <= 2 && remainingTargets.length > 0; pass++) {
    const ai = await callAI(systemPrompt, buildManualScoreReviewPrompt(remainingTargets, workingState, workingQuality, pass));
    if (!ai.content) {
      return {
        updates: null,
        error: ai.error || "IA não retornou resposta para revisão por score.",
        targetedFields: scoreTargets.map((t) => t.id),
        qualityBefore,
        qualityAfter: workingQuality || qualityBefore,
      };
    }

    const fixed = parseJson(ai.content);
    if (!fixed || typeof fixed !== "object") {
      return {
        updates: null,
        error: "Resposta inválida da IA (JSON).",
        targetedFields: scoreTargets.map((t) => t.id),
        qualityBefore,
        qualityAfter: workingQuality || qualityBefore,
      };
    }

    workingState = applyScoreFixToState(workingState, fixed);
    workingQuality = await evaluatePostQualityForGeneratedDraft(workingState);
    remainingTargets = pickManualScoreGuidedTargets(workingQuality)
      .filter((t) => !["coverImage"].includes(t.id))
      .filter((t) => t.id !== "readability" || t.score < 55)
      .filter((t) => scoreTargets.some((s) => s.id === t.id));
  }

  // Dedicated depth-only pass (Phase 2.3) to avoid competing with metadata/link fixes.
  try {
    let currentDepthScore = getNormalizedFieldScore(workingQuality, "editorialDepth");
    if (workingQuality && currentDepthScore < EDITORIAL_DEPTH_TARGET_THRESHOLD) {
      const passes = currentDepthScore < EDITORIAL_DEPTH_CRITICAL_THRESHOLD ? 2 : 1;
      for (let pass = 1; pass <= passes && currentDepthScore < EDITORIAL_DEPTH_TARGET_THRESHOLD; pass++) {
        const depthField = workingQuality?.fieldScores?.editorialDepth;
        const contentField = workingQuality?.fieldScores?.content;
        const naturalField = workingQuality?.fieldScores?.editorialNaturalness;
        const depthProblems = [
          ...(depthField?.checks || []).filter((c) => c.status !== "pass").map((c) => c.message).slice(0, 6),
          ...(contentField?.checks || []).filter((c) => c.status === "fail").map((c) => `Conteúdo: ${c.message}`).slice(0, 2),
          ...(naturalField?.checks || []).filter((c) => c.status !== "pass").map((c) => `Naturalidade: ${c.message}`).slice(0, 2),
        ];

        const depthOnlyPrompt = `
          Faça uma revisão focada APENAS em PROFUNDIDADE EDITORIAL (passo ${pass}/${passes}) para um post já salvo.

          OBJETIVO:
          - elevar "Profundidade Editorial" sem estragar SEO/metadados já ajustados;
          - aprofundar o texto com explicações, critérios e exemplos práticos;
          - reduzir listas rasas.

          POST ATUAL (BASE):
          {
            "title": ${JSON.stringify(workingState.title || "")},
            "htmlContent": ${JSON.stringify(workingState.content || "")},
            "excerpt": ${JSON.stringify(workingState.excerpt || "")},
            "metaTitle": ${JSON.stringify(workingState.metaTitle || "")},
            "metaDescription": ${JSON.stringify(workingState.metaDescription || "")},
            "slug": ${JSON.stringify(workingState.slug || "")},
            "canonicalPath": ${JSON.stringify(workingState.canonicalPath || "")},
            "relatedSlugs": ${JSON.stringify(Array.isArray(workingState.internalLinks) ? workingState.internalLinks : [])}
          }

          SCORE ATUAL:
          - Final: ${workingQuality?.scores?.final ?? "--"}/100
          - SEO: ${workingQuality?.scores?.seo ?? "--"}/100
          - Naturalidade: ${workingQuality?.scores?.editorial ?? "--"}/100
          - Profundidade: ${currentDepthScore}/100
          - Termo foco: ${workingQuality?.focusKeyphrase || "(não definido)"}

          PROBLEMAS DE PROFUNDIDADE:
          ${depthProblems.length ? depthProblems.map((p) => `- ${p}`).join("\n") : "- Encorpar seções com valor prático e exemplos."}

          REGRAS:
          - Reescreva APENAS "htmlContent" (e opcionalmente "excerpt" se melhorar claramente).
          - NÃO altere metaTitle, metaDescription, slug, canonicalPath, coverImageAlt, relatedSlugs.
          - Preserve CTA e links internos já existentes no HTML (se houver).
          - Para cada H2 importante, garanta explicação + exemplo/situação + orientação prática.
          - Se usar lista, desenvolva pelo menos parte dos itens em texto.
          - Evite frases vagas genéricas e promessas vazias.
          - Retorne APENAS JSON:
            { "htmlContent": "...", "excerpt": "..." }
        `;

        const ai = await callAI(systemPrompt, depthOnlyPrompt);
        if (!ai.content) break;
        const fixed = parseJson(ai.content);
        if (!fixed || typeof fixed !== "object") break;

        if (typeof fixed.htmlContent === "string" && fixed.htmlContent.length > 50) {
          workingState.content = fixed.htmlContent;
        }
        if (typeof fixed.excerpt === "string" && fixed.excerpt.trim()) {
          workingState.excerpt = fixed.excerpt;
        }

        workingQuality = await evaluatePostQualityForGeneratedDraft(workingState);
        currentDepthScore = getNormalizedFieldScore(workingQuality, "editorialDepth");
      }
    }
  } catch (e) {
    console.warn("[ReviewByScore][Depth Pass] Skipped due to error:", e);
  }

  if (!workingState) {
    return {
      updates: null,
      error: "Falha na revisão por score.",
      targetedFields: scoreTargets.map((t) => t.id),
      qualityBefore,
      qualityAfter: workingQuality || qualityBefore,
    };
  }

  const nextState = workingState;
  const qualityAfter = workingQuality;

  const updates: Partial<BlogPost> = {};
  if (nextState.title !== (post.title || "")) updates.title = nextState.title;
  if (nextState.content !== (post.content || "")) updates.content = nextState.content;
  if (nextState.excerpt !== ((post as any).excerpt || "")) (updates as any).excerpt = nextState.excerpt;
  if (nextState.metaTitle !== (post.metaTitle || "")) updates.metaTitle = nextState.metaTitle;
  if (nextState.metaDescription !== (post.metaDescription || "")) updates.metaDescription = nextState.metaDescription;
  if (nextState.slug !== (post.slug || "")) updates.slug = nextState.slug;
  if (nextState.canonicalPath !== (((post as any).canonicalPath) || "")) (updates as any).canonicalPath = nextState.canonicalPath;
  if (String((nextState as any).coverImageAlt || "") !== String((post as any).coverImageAlt || "")) {
    (updates as any).coverImageAlt = String((nextState as any).coverImageAlt || "");
  }
  if (JSON.stringify(nextState.internalLinks) !== JSON.stringify(Array.isArray((post as any).internalLinks) ? (post as any).internalLinks : [])) {
    (updates as any).internalLinks = nextState.internalLinks;
  }

  if (Object.keys(updates).length === 0) {
    return {
      updates: null,
      skipped: true,
      reason: "IA não sugeriu mudanças úteis nos campos com nota baixa.",
      targetedFields: scoreTargets.map((t) => t.id),
      qualityBefore,
      qualityAfter,
    };
  }

  return {
    updates,
    targetedFields: scoreTargets.map((t) => t.id),
    qualityBefore,
    qualityAfter,
  };
}

export async function reviewAndFixPost(post: BlogPost, validationErrors: string[]): Promise<{ updates: Partial<BlogPost> | null, error?: string }> {
  console.log(`[ReviewAndFix] Starting fix for post: ${post.title} (ID: ${post.id})`);
  console.log(`[ReviewAndFix] Errors to fix: ${JSON.stringify(validationErrors)}`);

  // Analyze errors to determine if we need to regenerate HTML
  // Errors that require HTML changes: "H2", "seção", "Conteúdo", "links internos", "CTA"
  const contentErrors = validationErrors.filter(e => 
    e.includes("H2") || 
    e.includes("seção") || 
    e.includes("Conteúdo") || 
    e.includes("links") || 
    e.includes("CTA")
  );
  
  const isContentValid = contentErrors.length === 0;
  console.log(`[ReviewAndFix] Content valid? ${isContentValid}. (Only Metadata fix needed: ${isContentValid})`);

  // Construct System Prompt (Reusing the template to ensure structure is maintained)
  const systemPrompt = SYSTEM_PROMPT_TEMPLATE
    .replace("{{topic}}", post.title)
    .replace("{{ctaContext}}", "Conteúdo otimizado para conversão.") // Generic if missing
    .replace("{{targetTag}}", post.category);

  // Construct Fix Prompt
  const userPrompt = `
    O artigo abaixo foi gerado mas falhou na validação de SEO/Qualidade.
    
    TÍTULO: ${post.title}
    
    ${!isContentValid ? `CONTEÚDO ATUAL (HTML):\n${post.content}` : "CONTEÚDO ATUAL (HTML): (Omitido pois não requer alterações)"}
    
    ERROS A CORRIGIR (PRIORIDADE TOTAL):
    ${validationErrors.map(e => `- ${e}`).join("\n")}
    
    INSTRUÇÕES:
    1. Analise os erros.
    2. Se o erro for apenas em Meta Title ou Meta Description, APENAS gere os novos valores.
    3. Se o erro exigir mudança no texto (ex: falta H2), reescreva APENAS se necessário.
    4. IMPORTANTE: Se o HTML (conteúdo) não precisar de alterações, NÃO O RETORNE no JSON (ou retorne null). Isso economiza tempo.
    5. SEJA EXTRETAMENTE CONCISO. Evite blocos <think> muito longos se possível.
    
    Retorne JSON com APENAS os campos alterados:
    {
      "htmlContent": "...", // OMITIR SE NÃO HOUVER MUDANÇA
      "metaTitle": "...",   // Retornar sempre se houver erro ou para garantir
      "metaDescription": "..." // Retornar sempre se houver erro ou para garantir
    }
  `;

  // Determine best model for the job
  // We will use the PRIMARY provider (Index 0) to ensure consistency and avoid rate-limited fallbacks causing delays.
  console.log("[ReviewAndFix] Using Primary Provider (Index 0).");
  const startTime = Date.now();
  
  // Force Primary (Index 0) initially, but allow fallback if it fails fast (like 429)
  // We passed 'false' before to avoid long timeouts, but for 429s we want to try others.
  let result = await callAI(systemPrompt, userPrompt, undefined, 0, true);
  
  console.log(`[ReviewAndFix] AI finished in ${(Date.now() - startTime) / 1000}s. Success: ${!!result.content}`);

  if (!result.content) {
      console.error("[ReviewAndFix] Failed to get response from AI provider.", result.error);
      
      // Customize error message for frontend
      let errorMsg = "IA não retornou resposta (Timeout ou Erro)";
      if (result.error?.includes("429") || result.error?.includes("Rate limit")) {
          errorMsg = "IA sobrecarregada (Rate Limit). Tente novamente em alguns instantes.";
      } else if (result.error?.includes("Timeout")) {
          errorMsg = "IA demorou muito para responder (Timeout). Tente um texto menor ou outro modelo.";
      }
      
      return { updates: null, error: errorMsg };
  }

  const fixedData = await parseJson(result.content);
  if (!fixedData) {
      console.error("[ReviewAndFix] Failed to parse JSON response:", result.content.substring(0, 100));
      return { updates: null, error: "Erro ao processar resposta da IA (JSON inválido)" };
  }

  console.log("[ReviewAndFix] Successfully parsed fixes:", Object.keys(fixedData));

  // Map to Partial<BlogPost>
  return {
    updates: {
      content: fixedData.htmlContent || undefined, // undefined means "do not update" in Partial
      metaTitle: fixedData.metaTitle || post.metaTitle,
      metaDescription: fixedData.metaDescription || post.metaDescription,
    },
    error: undefined
  };
}

export function parseJson(raw: string): any {
  let clean = raw.trim();
  console.log("DEBUG: parseJson called. Raw length:", raw.length);
  console.log("DEBUG: Raw start:", raw.substring(0, 100));
  
  try {
    // 1. Extract from Markdown code block (priority)
    const codeBlockMatch = clean.match(/```json([\s\S]*?)```/);
    if (codeBlockMatch) {
        clean = codeBlockMatch[1].trim();
    } else {
        // Fallback: simple removal
        clean = clean.replace(/```json\s*/g, "").replace(/```/g, "");
    }
    
    // 2. Remove <think>...</think> blocks (DeepSeek R1)
    clean = clean.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    
    // 3. Find first '{' and last '}'
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    
    if (start !== -1 && end !== -1) {
        clean = clean.substring(start, end + 1);
    }

    return JSON.parse(clean);
  } catch (e) {
    console.error("JSON Parse Error.");
    console.error("Error Details:", e);
    console.error("Cleaned Input:", clean); 
    console.error("Raw Input (first 200):", raw.substring(0, 200) + "...");
    return null;
  }
}

export async function suggestTopic(category: string, context: string = "", avoidTitles: string[] = []): Promise<string> {
  const categoryId = BLOG_CATEGORIES.find(c => c.label === category)?.id;
  const focusExamples = categoryId ? CONTENT_FOCUS_EXAMPLES[categoryId] : [];
  
  const systemPrompt = `
    Atue como Estrategista de Conteúdo.
    Sugira 1 Título de Artigo INÉDITO para a categoria: ${category}.
    
    Contexto Extra: ${context}
    
    EVITE REPETIR estes temas recentes:
    ${avoidTitles.slice(0, 30).map(t => `- ${t}`).join("\n")}
    
    Estilo desejado:
    ${focusExamples.map(e => `- ${e}`).join("\n")}
    
    Retorne APENAS o título.
  `;
  
  return (await callOpenAI(systemPrompt, "Sugira um título agora."))?.replace(/"/g, "").trim() || `Guia sobre ${category}`;
}

export async function validateConnection(providerConfig: AIProviderConfig): Promise<{ ok: boolean, message?: string, response?: string }> {
  try {
    // Create a temporary full config for the callAI function to satisfy the interface
    const tempConfig: AIConfig = {
      primary: providerConfig,
      fallback1: { provider: "openai", apiKey: "", model: "" },
      fallback2: { provider: "openai", apiKey: "", model: "" }
    };

    // Use callAI directly with allowFallback=false to test only the primary provider
    const { content, error } = await callAI("Are you there?", "Ping", tempConfig, 0, false);
    
    if (content) {
      return { ok: true, response: content };
    }
    return { ok: false, message: error || "No response content received" };
  } catch (error: any) {
    console.error("Connection validation failed:", error);
    return { ok: false, message: error.message || String(error) };
  }
}

function mockFallback(params: GenerateParams, errorMsg?: string): GeneratedPost {
    return {
        title: `MOCK: ${params.topic}`,
        slug: "mock-post",
        content: `<h1>Erro na Geração IA</h1>
        <p>A inteligência artificial não retornou conteúdo válido.</p>
        <p><strong>Detalhe do Erro:</strong> ${errorMsg || "Desconhecido"}</p>
        <p>Verifique a chave de API (Settings) ou o modelo selecionado.</p>
        <hr>
        <p>Este é um post de fallback para evitar que a automação trave completamente.</p>`,
        contentJson: [],
        metaTitle: "Erro na Geração - Verificar Logs",
        metaDescription: `Falha ao gerar conteúdo para ${params.topic}. Erro: ${errorMsg}`,
        sourceRefs: [],
        coverImage: "https://placehold.co/1200x630/e2e8f0/1e293b.png?text=Erro+na+Geração"
    };
}
