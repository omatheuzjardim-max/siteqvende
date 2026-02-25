import * as cheerio from "cheerio";
import type { BlogPost } from "@shared/schema";
import { SEO_META_LIMITS } from "@shared/constants";
import { validateSeo } from "./seoGate";
import { assessCoverImageRelevance } from "./generator";

type CheckStatus = "pass" | "warn" | "fail";

export interface PostQualityCheck {
  id: string;
  label: string;
  status: CheckStatus;
  message: string;
  points: number;
  maxPoints: number;
  source: "google-guideline" | "heuristic";
}

export interface PostQualityFieldScore {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  status: CheckStatus;
  checks: PostQualityCheck[];
}

export interface PostQualityReport {
  version: 1;
  computedAt: string;
  focusKeyphrase: string;
  focusKeyphraseSource: "override" | "targetTag" | "title" | "category" | "fallback";
  scores: {
    final: number;
    seo: number;
    readability: number;
    editorial: number;
    depth: number;
  };
  fieldScores: Record<string, PostQualityFieldScore>;
  blockers: string[];
  warnings: string[];
  recommendations: string[];
}

type SeoParamsLike = Record<string, any>;

const STOPWORDS = new Set([
  "como","para","com","sem","das","dos","uma","um","que","de","da","do","e","o","a","os","as","por","em","no","na","nos","nas","mais","se","ao"
]);

const GENERIC_META_STARTS = [
  "neste artigo",
  "nesse artigo",
  "aprenda tudo sobre",
  "aprenda mais sobre",
  "saiba tudo sobre",
  "descubra tudo sobre",
];

const GENERIC_EXCERPT_STARTS = [
  "este artigo explica",
  "este artigo vai explicar",
  "neste artigo voce",
  "neste artigo você",
  "vamos explicar",
];

const GENERIC_INTRO_STARTS = [
  "voce sabia que",
  "você sabia que",
  "neste guia",
  "nesse guia",
  "vamos explorar",
  "neste artigo",
  "nesse artigo",
  "ao longo deste artigo",
];

const TEMPLATE_HEADING_PATTERNS = [
  /\bo que e\b/,
  /\bquando usar\b/,
  /\bquando nao usar\b/,
  /\bquando não usar\b/,
  /contra.?indic/,
  /\berros comuns\b/,
  /\barmadilhas\b/,
  /\bpasso a passo\b/,
  /\bcomo aplicar\b/,
  /\bconclusa[oã]\b/,
];

const GENERIC_HEADING_STARTS = [
  "o que e",
  "o que é",
  "quando usar",
  "quando nao usar",
  "quando não usar",
  "erros comuns",
  "passo a passo",
  "como aplicar",
  "conclusao",
  "conclusão",
];

const EXAMPLE_MARKERS = [
  "por exemplo",
  "exemplo:",
  "ex.:",
  "cenario real",
  "cenário real",
  "caso real",
  "na pratica",
  "na prática",
];

const ACTION_MARKERS = [
  "configure",
  "configurar",
  "defina",
  "definir",
  "implemente",
  "implementar",
  "valide",
  "validar",
  "teste",
  "testar",
  "meca",
  "medir",
  "acompanhe",
  "acompanhar",
  "ajuste",
  "ajustar",
];

const DEPTH_FLUFF_PHRASES = [
  "divisor de aguas",
  "divisor de águas",
  "transformar sua estrategia",
  "transformar sua estratégia",
  "maximizar suas conversoes",
  "maximizar suas conversões",
  "otimizar seus resultados",
  "levar seu negocio ao proximo nivel",
  "levar seu negócio ao próximo nível",
  "poderosa ferramenta",
];

function normalizeText(value: any): string {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function tokenize(value: any): string[] {
  return normalizeText(value)
    .split(/[^a-z0-9]+/)
    .filter((t) => t.length >= 3 && !STOPWORDS.has(t));
}

function clamp(n: number, min: number, max: number) {
  return Math.max(min, Math.min(max, n));
}

function scoreToStatus(score: number, maxScore: number): CheckStatus {
  const pct = maxScore > 0 ? (score / maxScore) * 100 : 0;
  if (pct >= 80) return "pass";
  if (pct >= 50) return "warn";
  return "fail";
}

function pushCheck(
  checks: PostQualityCheck[],
  check: Omit<PostQualityCheck, "status" | "points"> & { ok?: boolean; warn?: boolean; fail?: boolean; pointsIfPass: number; pointsIfWarn?: number }
) {
  let status: CheckStatus = "fail";
  let points = 0;
  if (check.ok) {
    status = "pass";
    points = check.pointsIfPass;
  } else if (check.warn) {
    status = "warn";
    points = check.pointsIfWarn ?? Math.floor(check.pointsIfPass / 2);
  } else if (check.fail) {
    status = "fail";
    points = 0;
  }
  checks.push({
    id: check.id,
    label: check.label,
    status,
    message: check.message,
    points,
    maxPoints: check.maxPoints,
    source: check.source,
  });
}

function buildFieldScore(id: string, label: string, checks: PostQualityCheck[]): PostQualityFieldScore {
  const maxScore = checks.reduce((sum, c) => sum + c.maxPoints, 0);
  const rawScore = checks.reduce((sum, c) => sum + c.points, 0);
  return {
    id,
    label,
    score: clamp(rawScore, 0, maxScore),
    maxScore,
    status: scoreToStatus(rawScore, maxScore),
    checks,
  };
}

function parseSeoParams(value: any): SeoParamsLike {
  if (!value) return {};
  if (typeof value === "string") {
    try {
      return JSON.parse(value);
    } catch {
      return {};
    }
  }
  return typeof value === "object" ? value : {};
}

function deriveFocusKeyphrase(post: Partial<BlogPost>, seo: SeoParamsLike): { keyphrase: string; source: PostQualityReport["focusKeyphraseSource"] } {
  const override = String(seo?.focusKeyphraseOverride || "").trim();
  if (override) return { keyphrase: override, source: "override" };

  const targetTag = String(seo?.targetTag || "").trim();
  if (targetTag) return { keyphrase: targetTag, source: "targetTag" };

  const title = String(post.title || "").trim();
  const titleTokens = tokenize(title).slice(0, 4);
  if (titleTokens.length >= 2) return { keyphrase: titleTokens.slice(0, 2).join(" "), source: "title" };
  if (titleTokens.length === 1) return { keyphrase: titleTokens[0], source: "title" };

  const category = String(post.category || "").trim();
  if (category) return { keyphrase: category, source: "category" };

  return { keyphrase: "marketing digital", source: "fallback" };
}

function containsAnyToken(text: string, tokens: string[]): number {
  if (!tokens.length) return 0;
  return tokens.filter((t) => text.includes(t)).length;
}

function countExactOccurrences(text: string, term: string): number {
  const t = normalizeText(text);
  const q = normalizeText(term);
  if (!t || !q) return 0;
  let count = 0;
  let idx = 0;
  while (true) {
    idx = t.indexOf(q, idx);
    if (idx === -1) break;
    count++;
    idx += q.length;
  }
  return count;
}

function countPhraseOccurrences(text: string, phrases: string[]): number {
  const n = normalizeText(text);
  if (!n) return 0;
  let total = 0;
  for (const phrase of phrases) {
    const p = normalizeText(phrase);
    if (!p) continue;
    let idx = 0;
    while (true) {
      idx = n.indexOf(p, idx);
      if (idx === -1) break;
      total++;
      idx += p.length;
    }
  }
  return total;
}

function firstWords(text: string, n: number): string[] {
  return tokenize(text).slice(0, n);
}

function keyphraseInFirstWords(text: string, keyphraseTokens: string[], n: number): boolean {
  if (!keyphraseTokens.length) return false;
  const first = firstWords(text, n);
  const hits = keyphraseTokens.filter((t) => first.includes(t)).length;
  return hits >= Math.min(2, keyphraseTokens.length);
}

function tokenSimilarity(a: string, b: string): number {
  const ta = new Set(tokenize(a));
  const tb = new Set(tokenize(b));
  if (!ta.size || !tb.size) return 0;
  let intersection = 0;
  for (const t of ta) if (tb.has(t)) intersection++;
  const union = new Set([...ta, ...tb]).size || 1;
  return intersection / union;
}

function startsWithAny(text: string, phrases: string[]): boolean {
  const n = normalizeText(text);
  return phrases.some((p) => n.startsWith(normalizeText(p)));
}

function headingTemplateMatchCount(headings: string[]): number {
  return headings.filter((txt) => {
    const n = normalizeText(txt);
    return TEMPLATE_HEADING_PATTERNS.some((rx) => rx.test(n));
  }).length;
}

function headingGenericStartsCount(headings: string[]): number {
  return headings.filter((txt) => startsWithAny(txt, GENERIC_HEADING_STARTS)).length;
}

function extractSpecificityTerms(targetTag: string, title: string): string[] {
  const base = Array.from(new Set([
    ...tokenize(targetTag),
    ...tokenize(title),
  ])).filter((t) => t.length >= 4);

  const hay = normalizeText(`${targetTag} ${title}`);
  const extras = new Set<string>();

  if (hay.includes("gtm") || hay.includes("google tag manager") || hay.includes("rastreamento")) {
    ["gtm", "tag", "gatilho", "evento", "conversao", "conversão", "ga4", "datalayer", "pixel"].forEach((t) => extras.add(normalizeText(t)));
  }
  if (hay.includes("ga4") || hay.includes("analytics")) {
    ["ga4", "evento", "conversao", "conversão", "relatorio", "relatório", "parametro", "exploracao", "exploração"].forEach((t) => extras.add(normalizeText(t)));
  }
  if (hay.includes("seo")) {
    ["serp", "intencao", "intenção", "palavra-chave", "palavra chave", "indexacao", "indexação", "ranking", "search console"].forEach((t) => extras.add(normalizeText(t)));
  }
  if (hay.includes("whatsapp")) {
    ["conversa", "mensagem", "lista", "grupo", "funil", "atendimento", "crm"].forEach((t) => extras.add(normalizeText(t)));
  }
  if (hay.includes("landing")) {
    ["cta", "conversao", "conversão", "headline", "oferta", "prova social", "formulario", "formulário"].forEach((t) => extras.add(normalizeText(t)));
  }

  return Array.from(new Set([...base, ...Array.from(extras)])).filter((t) => t.length >= 3).slice(0, 18);
}

export function evaluatePostQuality(post: Partial<BlogPost>): PostQualityReport {
  const seo = parseSeoParams(post.seoParams);
  const { keyphrase, source: focusKeyphraseSource } = deriveFocusKeyphrase(post, seo);
  const keyphraseNorm = normalizeText(keyphrase);
  const keyphraseTokens = tokenize(keyphrase);

  const title = String(post.title || "");
  const slug = String(post.slug || "");
  const metaTitle = String(post.metaTitle || "");
  const metaDescription = String(post.metaDescription || "");
  const excerpt = String(post.excerpt || "");
  const canonicalPath = String(post.canonicalPath || "");
  const coverImage = String(post.coverImage || "");
  const coverImageAlt = String((post as any).coverImageAlt || seo?.imageResult?.alt || "");
  const internalLinks = Array.isArray(post.internalLinks) ? (post.internalLinks as string[]) : [];
  const content = String(post.content || "");

  const $ = cheerio.load(content || "");
  const bodyText = $("body").text().replace(/\s+/g, " ").trim();
  const firstParagraphText = $("p").first().text().replace(/\s+/g, " ").trim();
  const headingsText = $("h1,h2,h3").map((_, el) => $(el).text()).get().join(" | ");
  const h2h3HeadingTexts = $("h2,h3").map((_, el) => $(el).text()).get().filter(Boolean);
  const allLinksInHtml = $("a").map((_, el) => $(el).attr("href") || "").get().filter(Boolean);
  const paragraphs = $("p").map((_, el) => $(el).text().replace(/\s+/g, " ").trim()).get().filter(Boolean);
  const sentences = bodyText.split(/(?<=[.!?])\s+/).filter(Boolean);

  const normalizedTitle = normalizeText(title);
  const normalizedMetaTitle = normalizeText(metaTitle);
  const normalizedMetaDescription = normalizeText(metaDescription);
  const normalizedExcerpt = normalizeText(excerpt);
  const normalizedCoverImageAlt = normalizeText(coverImageAlt);
  const normalizedSlug = normalizeText(slug.replace(/-/g, " "));
  const normalizedCanonical = normalizeText(canonicalPath);
  const normalizedBody = normalizeText(bodyText);
  const normalizedHeadings = normalizeText(headingsText);
  const normalizedIntro = normalizeText(firstParagraphText || bodyText.slice(0, 400));
  const normalizedH2H3Headings = h2h3HeadingTexts.map((h) => normalizeText(h));

  const seoValidation = validateSeo({
    ...post,
    internalLinks,
    content,
  });

  const fieldScores: Record<string, PostQualityFieldScore> = {};
  const blockers: string[] = [];
  const warnings: string[] = [];
  const recommendations = new Set<string>();

  // META TITLE
  {
    const checks: PostQualityCheck[] = [];
    const len = metaTitle.length;
    const metaTitleTokenSimilarityToTitle = tokenSimilarity(metaTitle, title);
    pushCheck(checks, {
      id: "meta-title-presence",
      label: "Meta Title presente",
      ok: !!metaTitle.trim(),
      fail: !metaTitle.trim(),
      message: metaTitle.trim() ? "Meta Title preenchido." : "Meta Title ausente.",
      pointsIfPass: 4,
      maxPoints: 4,
      source: "google-guideline",
    });
    pushCheck(checks, {
      id: "meta-title-length",
      label: "Tamanho do Meta Title",
      ok: len >= 30 && len <= SEO_META_LIMITS.titleMax,
      warn: len > 0 && ((len >= 20 && len < 30) || (len > SEO_META_LIMITS.titleMax && len <= 70)),
      fail: len === 0 || len < 20 || len > 70,
      message: `Meta Title com ${len} caracteres (ideal: 30-${SEO_META_LIMITS.titleMax}).`,
      pointsIfPass: 3,
      pointsIfWarn: 1,
      maxPoints: 3,
      source: "heuristic",
    });
    const titleKeyHits = containsAnyToken(normalizedMetaTitle, keyphraseTokens);
    pushCheck(checks, {
      id: "meta-title-keyphrase",
      label: "Termo foco no Meta Title",
      ok: !!keyphraseNorm && (normalizedMetaTitle.includes(keyphraseNorm) || titleKeyHits >= Math.min(2, keyphraseTokens.length)),
      warn: titleKeyHits >= 1,
      fail: !metaTitle.trim() || titleKeyHits === 0,
      message: keyphraseNorm ? `Keyphrase foco: "${keyphrase}"` : "Sem termo foco definido.",
      pointsIfPass: 3,
      pointsIfWarn: 2,
      maxPoints: 3,
      source: "google-guideline",
    });
    const firstThird = normalizedMetaTitle.slice(0, Math.max(1, Math.floor(normalizedMetaTitle.length / 3)));
    const earlyHit = keyphraseTokens.some((t) => firstThird.includes(t));
    pushCheck(checks, {
      id: "meta-title-keyphrase-position",
      label: "Termo foco cedo no Meta Title",
      ok: earlyHit,
      warn: titleKeyHits > 0,
      fail: titleKeyHits === 0,
      message: earlyHit ? "Keyphrase aparece cedo no título." : "Keyphrase está ausente ou longe do início.",
      pointsIfPass: 1,
      pointsIfWarn: 1,
      maxPoints: 1,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "meta-title-not-identical-title",
      label: "Meta Title não replica o H1",
      ok: !!metaTitle.trim() && !!title.trim() && normalizeText(metaTitle) !== normalizeText(title) && metaTitleTokenSimilarityToTitle < 0.95,
      warn: !!metaTitle.trim(),
      fail: !metaTitle.trim(),
      message: metaTitleTokenSimilarityToTitle >= 0.95 ? "Meta Title muito parecido com o título (H1)." : "Meta Title pode otimizar CTR sem copiar o H1.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    const hasTruncatedEnding = /(\.\.\.|…)\s*$/.test(metaTitle.trim());
    pushCheck(checks, {
      id: "meta-title-no-truncation-ending",
      label: "Final do Meta Title sem truncamento",
      ok: !!metaTitle.trim() && !hasTruncatedEnding,
      warn: !!metaTitle.trim(),
      fail: !metaTitle.trim(),
      message: hasTruncatedEnding ? "Meta Title termina com truncamento (…)." : "Final do Meta Title legível.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    fieldScores.metaTitle = buildFieldScore("metaTitle", "Meta Title", checks);
  }

  // TITLE (H1 / post title)
  {
    const checks: PostQualityCheck[] = [];
    const len = title.length;
    const titleHits = containsAnyToken(normalizedTitle, keyphraseTokens);
    const startsWithStopword = STOPWORDS.has(tokenize(title)[0] || "");
    const titleFocusExactOccurrences = keyphraseNorm ? countExactOccurrences(title, keyphraseNorm) : 0;
    const titleFocusEarly = keyphraseNorm ? (normalizedTitle.startsWith(keyphraseNorm) || keyphraseInFirstWords(title, keyphraseTokens, 7)) : false;
    pushCheck(checks, {
      id: "title-presence",
      label: "Título presente",
      ok: !!title.trim(),
      fail: !title.trim(),
      message: title.trim() ? "Título preenchido." : "Título ausente.",
      pointsIfPass: 3,
      maxPoints: 3,
      source: "google-guideline",
    });
    pushCheck(checks, {
      id: "title-length",
      label: "Tamanho do título",
      ok: len >= 20 && len <= 90,
      warn: len > 0 && ((len >= 10 && len < 20) || (len > 90 && len <= 120)),
      fail: len === 0 || len < 10 || len > 120,
      message: `Título com ${len} caracteres.`,
      pointsIfPass: 1,
      pointsIfWarn: 1,
      maxPoints: 1,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "title-keyphrase",
      label: "Tema foco no título",
      ok: keyphraseNorm ? (normalizedTitle.includes(keyphraseNorm) || titleHits >= 1) : true,
      warn: titleHits >= 1,
      fail: !!title.trim() && keyphraseTokens.length > 0 && titleHits === 0,
      message: keyphraseNorm ? `Keyphrase foco: "${keyphrase}"` : "Sem termo foco definido.",
      pointsIfPass: 3,
      pointsIfWarn: 2,
      maxPoints: 3,
      source: "google-guideline",
    });
    pushCheck(checks, {
      id: "title-keyphrase-position",
      label: "Termo foco no início do título",
      ok: !!title.trim() && (keyphraseTokens.length === 0 || titleFocusEarly),
      warn: !!title.trim() && titleHits > 0,
      fail: !!title.trim() && keyphraseTokens.length > 0 && titleHits === 0,
      message: titleFocusEarly ? "Termo foco aparece cedo no título." : "Mover o termo foco para mais perto do início pode ajudar.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "title-start-stopword",
      label: "Início do título direto (sem stopword genérica)",
      ok: !!title.trim() && !startsWithStopword,
      warn: !!title.trim(),
      fail: !title.trim(),
      message: startsWithStopword ? "Título começa com stopword. Pode ser válido, mas avalie ser mais direto." : "Início do título está direto.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "title-keyphrase-no-repeat",
      label: "Sem repetição desnecessária do termo foco",
      ok: !!title.trim() && (keyphraseTokens.length === 0 || titleFocusExactOccurrences <= 1),
      warn: !!title.trim(),
      fail: !title.trim(),
      message: titleFocusExactOccurrences > 1 ? "Termo foco repetido no título." : "Sem repetição desnecessária do termo foco.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    fieldScores.title = buildFieldScore("title", "Título", checks);
  }

  // META DESCRIPTION
  {
    const checks: PostQualityCheck[] = [];
    const len = metaDescription.length;
    const descStartsWithFocus = keyphraseNorm ? normalizedMetaDescription.startsWith(keyphraseNorm) || keyphraseInFirstWords(metaDescription, keyphraseTokens, 6) : false;
    const descStartsGeneric = startsWithAny(metaDescription, GENERIC_META_STARTS);
    const descSimilarToTitle = tokenSimilarity(metaDescription, title) >= 0.75 || (normalizedTitle && normalizedMetaDescription.includes(normalizedTitle));
    pushCheck(checks, {
      id: "meta-desc-presence",
      label: "Meta Description presente",
      ok: !!metaDescription.trim(),
      fail: !metaDescription.trim(),
      message: metaDescription.trim() ? "Meta Description preenchida." : "Meta Description ausente.",
      pointsIfPass: 3,
      maxPoints: 3,
      source: "google-guideline",
    });
    pushCheck(checks, {
      id: "meta-desc-length",
      label: "Tamanho da Meta Description",
      ok: len >= SEO_META_LIMITS.descriptionMin && len <= SEO_META_LIMITS.descriptionMax,
      warn: len > 0 && ((len >= 120 && len < SEO_META_LIMITS.descriptionMin) || (len > SEO_META_LIMITS.descriptionMax && len <= 180)),
      fail: len === 0 || len < 120 || len > 180,
      message: `Meta Description com ${len} caracteres (ideal: ${SEO_META_LIMITS.descriptionMin}-${SEO_META_LIMITS.descriptionMax}).`,
      pointsIfPass: 3,
      pointsIfWarn: 2,
      maxPoints: 3,
      source: "heuristic",
    });
    const descKeyHits = containsAnyToken(normalizedMetaDescription, keyphraseTokens);
    pushCheck(checks, {
      id: "meta-desc-keyphrase",
      label: "Termo foco na Meta Description",
      ok: !!keyphraseNorm && (normalizedMetaDescription.includes(keyphraseNorm) || descKeyHits >= 1),
      warn: descKeyHits >= 1,
      fail: !metaDescription.trim() || descKeyHits === 0,
      message: keyphraseNorm ? `Keyphrase foco: "${keyphrase}"` : "Sem termo foco definido.",
      pointsIfPass: 3,
      pointsIfWarn: 1,
      maxPoints: 3,
      source: "google-guideline",
    });
    const ctaTerms = ["saiba", "veja", "entenda", "descubra", "fale", "agende", "solicite", "aprenda"];
    const hasCtaHint = ctaTerms.some((t) => normalizedMetaDescription.includes(t));
    pushCheck(checks, {
      id: "meta-desc-cta",
      label: "Meta Description orientada a ação",
      ok: hasCtaHint,
      warn: metaDescription.trim().length > 0,
      fail: !metaDescription.trim(),
      message: hasCtaHint ? "Tem sinal de CTA/ação." : "Pode melhorar CTR com verbo de ação.",
      pointsIfPass: 1,
      pointsIfWarn: 1,
      maxPoints: 1,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "meta-desc-keyphrase-position",
      label: "Termo foco cedo na Meta Description",
      ok: !!metaDescription.trim() && (keyphraseTokens.length === 0 || descStartsWithFocus),
      warn: !!metaDescription.trim() && descKeyHits > 0,
      fail: !!metaDescription.trim() && keyphraseTokens.length > 0 && descKeyHits === 0,
      message: descStartsWithFocus ? "Termo foco aparece cedo na descrição." : "Trazer o termo foco para o início pode ajudar.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "meta-desc-not-generic-start",
      label: "Início da Meta Description específico",
      ok: !!metaDescription.trim() && !descStartsGeneric,
      warn: !!metaDescription.trim(),
      fail: !metaDescription.trim(),
      message: descStartsGeneric ? "Início genérico detectado. Prefira benefício/contexto mais específico." : "Início da descrição está específico.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "meta-desc-not-title-repeat",
      label: "Meta Description não repete o título",
      ok: !!metaDescription.trim() && !descSimilarToTitle,
      warn: !!metaDescription.trim(),
      fail: !metaDescription.trim(),
      message: descSimilarToTitle ? "Meta Description muito parecida com o título." : "Meta Description complementa o título.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    fieldScores.metaDescription = buildFieldScore("metaDescription", "Meta Description", checks);
  }

  // SLUG
  {
    const checks: PostQualityCheck[] = [];
    const slugRegex = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
    const slugTokens = slug.split("-").filter(Boolean);
    const slugFocusHits = keyphraseTokens.length > 0 ? slugTokens.filter((t) => keyphraseTokens.includes(t)).length : 0;
    const slugCleanFocusMirror = slugTokens.length > 0 && slugFocusHits >= Math.min(2, keyphraseTokens.length || 1);
    const endsWithIsolatedNumber = slugTokens.length > 1 && /^\d+$/.test(slugTokens[slugTokens.length - 1] || "");
    pushCheck(checks, {
      id: "slug-presence",
      label: "Slug presente",
      ok: !!slug.trim(),
      fail: !slug.trim(),
      message: slug.trim() ? "Slug preenchido." : "Slug ausente.",
      pointsIfPass: 3,
      maxPoints: 3,
      source: "google-guideline",
    });
    pushCheck(checks, {
      id: "slug-format",
      label: "Formato SEO do slug",
      ok: slugRegex.test(slug),
      warn: !!slug.trim(),
      fail: !slug.trim(),
      message: slugRegex.test(slug) ? "Slug limpo (lowercase-hyphen)." : "Use lowercase + hífen, sem caracteres especiais.",
      pointsIfPass: 3,
      pointsIfWarn: 1,
      maxPoints: 3,
      source: "google-guideline",
    });
    pushCheck(checks, {
      id: "slug-keyphrase",
      label: "Termo foco no slug",
      ok: keyphraseTokens.length > 0 && containsAnyToken(normalizedSlug, keyphraseTokens) >= 1,
      warn: slug.trim().length > 0 && keyphraseTokens.length > 0,
      fail: !slug.trim(),
      message: "Slug deve refletir o tema principal.",
      pointsIfPass: 2,
      pointsIfWarn: 1,
      maxPoints: 2,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "slug-clean-focus-mirror",
      label: "Slug espelha foco principal",
      ok: !!slug.trim() && (keyphraseTokens.length === 0 || slugCleanFocusMirror),
      warn: !!slug.trim(),
      fail: !slug.trim(),
      message: slugCleanFocusMirror ? "Slug reflete bem o termo foco." : "Slug pode refletir melhor o termo foco principal.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "slug-no-trailing-isolated-number",
      label: "Slug sem número isolado no final",
      ok: !!slug.trim() && !endsWithIsolatedNumber,
      warn: !!slug.trim(),
      fail: !slug.trim(),
      message: endsWithIsolatedNumber ? "Slug termina com número isolado (revise se faz sentido)." : "Final do slug está estável.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    fieldScores.slug = buildFieldScore("slug", "Slug", checks);
  }

  // CANONICAL
  {
    const checks: PostQualityCheck[] = [];
    const expectedCanonical = slug ? `/blog/${slug}` : "";
    pushCheck(checks, {
      id: "canonical-presence",
      label: "Canonical presente",
      ok: !!canonicalPath.trim(),
      warn: !!slug.trim(),
      fail: !slug.trim() && !canonicalPath.trim(),
      message: canonicalPath ? `Canonical: ${canonicalPath}` : "Canonical ausente (recomendado).",
      pointsIfPass: 3,
      pointsIfWarn: 1,
      maxPoints: 3,
      source: "google-guideline",
    });
    pushCheck(checks, {
      id: "canonical-format",
      label: "Formato do canonical",
      ok: canonicalPath.startsWith("/blog/"),
      warn: canonicalPath.startsWith("http"),
      fail: !!canonicalPath && !canonicalPath.startsWith("/blog/") && !canonicalPath.startsWith("http"),
      message: "Canonical ideal: /blog/slug (ou URL absoluta equivalente).",
      pointsIfPass: 2,
      pointsIfWarn: 1,
      maxPoints: 2,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "canonical-slug-match",
      label: "Canonical coerente com slug",
      ok: !!slug && (!!canonicalPath && (canonicalPath.endsWith(`/${slug}`) || canonicalPath === expectedCanonical)),
      warn: !!canonicalPath && !!slug,
      fail: !canonicalPath,
      message: expectedCanonical ? `Esperado: ${expectedCanonical}` : "Defina slug para validar canonical.",
      pointsIfPass: 2,
      pointsIfWarn: 1,
      maxPoints: 2,
      source: "heuristic",
    });
    fieldScores.canonicalPath = buildFieldScore("canonicalPath", "Canonical", checks);
  }

  // EXCERPT
  {
    const checks: PostQualityCheck[] = [];
    const len = excerpt.length;
    const excerptStartsWithFocus = keyphraseNorm ? normalizedExcerpt.startsWith(keyphraseNorm) || keyphraseInFirstWords(excerpt, keyphraseTokens, 8) : false;
    const excerptStartsGeneric = startsWithAny(excerpt, GENERIC_EXCERPT_STARTS);
    pushCheck(checks, {
      id: "excerpt-presence",
      label: "Resumo (excerpt) presente",
      ok: !!excerpt.trim(),
      fail: !excerpt.trim(),
      message: excerpt.trim() ? "Excerpt preenchido." : "Excerpt ausente.",
      pointsIfPass: 2,
      maxPoints: 2,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "excerpt-length",
      label: "Tamanho do excerpt",
      ok: len >= 120 && len <= 220,
      warn: len > 0 && ((len >= 80 && len < 120) || (len > 220 && len <= 280)),
      fail: len === 0 || len < 80 || len > 280,
      message: `Excerpt com ${len} caracteres (ideal: 120-220).`,
      pointsIfPass: 3,
      pointsIfWarn: 1,
      maxPoints: 3,
      source: "heuristic",
    });
    const differsFromMeta = !!normalizeText(excerpt) && normalizeText(excerpt) !== normalizeText(metaDescription);
    pushCheck(checks, {
      id: "excerpt-not-meta-desc",
      label: "Excerpt não replica meta description",
      ok: !!excerpt.trim() && differsFromMeta,
      warn: !!excerpt.trim(),
      fail: !excerpt.trim(),
      message: differsFromMeta ? "Excerpt e meta description cumprem papéis diferentes." : "Excerpt igual à meta description (aceitável, mas pode melhorar).",
      pointsIfPass: 1,
      pointsIfWarn: 1,
      maxPoints: 1,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "excerpt-keyphrase-early",
      label: "Termo foco cedo no excerpt",
      ok: !!excerpt.trim() && (keyphraseTokens.length === 0 || excerptStartsWithFocus),
      warn: !!excerpt.trim() && containsAnyToken(normalizedExcerpt, keyphraseTokens) > 0,
      fail: !!excerpt.trim() && keyphraseTokens.length > 0 && containsAnyToken(normalizedExcerpt, keyphraseTokens) === 0,
      message: excerptStartsWithFocus ? "Excerpt contextualiza o termo foco logo no início." : "Trazer o termo foco para o começo do excerpt pode melhorar clareza.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "excerpt-not-generic-start",
      label: "Início do excerpt sem fórmula genérica",
      ok: !!excerpt.trim() && !excerptStartsGeneric,
      warn: !!excerpt.trim(),
      fail: !excerpt.trim(),
      message: excerptStartsGeneric ? "Excerpt começa genérico (ex.: 'Este artigo...'). Prefira contexto específico." : "Início do excerpt está específico.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    fieldScores.excerpt = buildFieldScore("excerpt", "Excerpt", checks);
  }

  // CONTENT / STRUCTURE
  {
    const checks: PostQualityCheck[] = [];
    const h1Count = $("h1").length;
    const h2Count = $("h2").length;
    const h2h3Texts = h2h3HeadingTexts;
    const h2h3FocusCoverage = h2h3Texts.filter((txt) => {
      const n = normalizeText(txt);
      return keyphraseNorm ? n.includes(keyphraseNorm) || containsAnyToken(n, keyphraseTokens) > 0 : false;
    }).length;
    const bodyWordCount = bodyText.split(/\s+/).filter(Boolean).length;
    const exactFocusOccurrencesInBody = keyphraseNorm ? countExactOccurrences(bodyText, keyphraseNorm) : 0;
    const focusOveruseThreshold = keyphraseTokens.length <= 1
      ? Math.max(8, Math.ceil(bodyWordCount / 90))
      : Math.max(5, Math.ceil(bodyWordCount / 180));
    const focusOverused = keyphraseNorm ? exactFocusOccurrencesInBody > focusOveruseThreshold : false;
    pushCheck(checks, {
      id: "content-presence",
      label: "Conteúdo presente",
      ok: bodyText.length >= 300,
      warn: bodyText.length > 0 && bodyText.length < 300,
      fail: bodyText.length === 0,
      message: `Texto com ${bodyText.length} caracteres.`,
      pointsIfPass: 4,
      pointsIfWarn: 2,
      maxPoints: 4,
      source: "google-guideline",
    });
    pushCheck(checks, {
      id: "h1-presence",
      label: "H1 presente",
      ok: h1Count === 1,
      warn: h1Count > 1,
      fail: h1Count === 0,
      message: `H1 encontrados: ${h1Count}.`,
      pointsIfPass: 3,
      pointsIfWarn: 1,
      maxPoints: 3,
      source: "google-guideline",
    });
    pushCheck(checks, {
      id: "h2-minimum",
      label: "Mínimo de H2",
      ok: h2Count >= 4,
      warn: h2Count >= 2,
      fail: h2Count < 2,
      message: `H2 encontrados: ${h2Count} (ideal >= 4).`,
      pointsIfPass: 4,
      pointsIfWarn: 2,
      maxPoints: 4,
      source: "heuristic",
    });
    const headingKeyHits = containsAnyToken(normalizedHeadings, keyphraseTokens);
    pushCheck(checks, {
      id: "heading-keyphrase-coverage",
      label: "Tema aparece em headings",
      ok: headingKeyHits >= 2 || normalizedHeadings.includes(keyphraseNorm),
      warn: headingKeyHits >= 1,
      fail: keyphraseTokens.length > 0 && headingKeyHits === 0,
      message: `Ocorrências do termo foco em headings: ${headingKeyHits}.`,
      pointsIfPass: 3,
      pointsIfWarn: 2,
      maxPoints: 3,
      source: "google-guideline",
    });
    const introHits = containsAnyToken(normalizedIntro, keyphraseTokens);
    pushCheck(checks, {
      id: "intro-keyphrase",
      label: "Termo foco no início do conteúdo",
      ok: keyphraseNorm ? (normalizedIntro.includes(keyphraseNorm) || introHits >= 1) : true,
      warn: keyphraseTokens.length > 0 && introHits >= 1,
      fail: keyphraseTokens.length > 0 && introHits === 0,
      message: "Primeiro parágrafo deve contextualizar o tema principal.",
      pointsIfPass: 2,
      pointsIfWarn: 2,
      maxPoints: 2,
      source: "google-guideline",
    });
    pushCheck(checks, {
      id: "subheadings-keyphrase-depth",
      label: "Termo foco em múltiplos subtítulos (H2/H3)",
      ok: keyphraseTokens.length === 0 || h2h3FocusCoverage >= 2,
      warn: h2h3FocusCoverage >= 1,
      fail: keyphraseTokens.length > 0 && h2h3FocusCoverage === 0,
      message: `H2/H3 com termo foco: ${h2h3FocusCoverage}.`,
      pointsIfPass: 2,
      pointsIfWarn: 1,
      maxPoints: 2,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "content-focus-overuse",
      label: "Sem repetição excessiva do termo foco",
      ok: !focusOverused,
      warn: bodyWordCount > 0,
      fail: bodyWordCount === 0,
      message: keyphraseNorm
        ? `Ocorrências exatas do foco: ${exactFocusOccurrencesInBody} (limiar heurístico ~${focusOveruseThreshold}).`
        : "Sem termo foco definido para medir repetição.",
      pointsIfPass: 2,
      pointsIfWarn: 1,
      maxPoints: 2,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "seo-gate-errors",
      label: "Sem erros críticos no SEO Gate",
      ok: seoValidation.errors.length === 0,
      warn: seoValidation.errors.length === 1,
      fail: seoValidation.errors.length > 1,
      message: seoValidation.errors.length === 0 ? "Sem erros críticos detectados." : seoValidation.errors.join(" | "),
      pointsIfPass: 5,
      pointsIfWarn: 2,
      maxPoints: 5,
      source: "heuristic",
    });
    fieldScores.content = buildFieldScore("content", "Conteúdo & Estrutura", checks);
  }

  // INTERNAL LINKS
  {
    const checks: PostQualityCheck[] = [];
    const linkCount = internalLinks.length;
    const uniqueCount = new Set(internalLinks).size;
    const htmlInternalAnchors = $("a")
      .map((_, el) => {
        const href = ($(el).attr("href") || "").trim();
        if (!(href.startsWith("/blog/") || href.includes("/blog/"))) return null;
        const anchorText = $(el).text().replace(/\s+/g, " ").trim();
        const parentText = ($(el).closest("p,li").first().text() || $(el).parent().text() || "")
          .replace(/\s+/g, " ")
          .trim();
        return { href, anchorText, parentText };
      })
      .get()
      .filter(Boolean) as Array<{ href: string; anchorText: string; parentText: string }>;
    const htmlInternalCount = htmlInternalAnchors.length;
    const contextualLinkHits = htmlInternalAnchors.filter((a) => {
      const context = normalizeText(`${a.anchorText} ${a.parentText}`);
      return keyphraseTokens.length > 0 && containsAnyToken(context, keyphraseTokens) >= 1;
    }).length;
    const repeatedAnchorTexts = (() => {
      const counts = new Map<string, number>();
      for (const a of htmlInternalAnchors) {
        const k = normalizeText(a.anchorText);
        if (!k) continue;
        counts.set(k, (counts.get(k) || 0) + 1);
      }
      return Array.from(counts.values()).filter((n) => n >= 4).length;
    })();
    pushCheck(checks, {
      id: "internal-links-count",
      label: "Quantidade de links internos",
      ok: linkCount >= 3,
      warn: linkCount >= 1,
      fail: linkCount === 0,
      message: `internalLinks: ${linkCount} (ideal >= 3).`,
      pointsIfPass: 4,
      pointsIfWarn: 2,
      maxPoints: 4,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "internal-links-unique",
      label: "Links internos sem duplicação",
      ok: linkCount === uniqueCount,
      warn: uniqueCount >= 1,
      fail: linkCount === 0,
      message: `Únicos: ${uniqueCount}/${linkCount}.`,
      pointsIfPass: 2,
      pointsIfWarn: 1,
      maxPoints: 2,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "internal-links-in-html",
      label: "Links internos aplicados no HTML",
      ok: htmlInternalCount >= Math.min(2, Math.max(1, linkCount)),
      warn: htmlInternalCount > 0,
      fail: htmlInternalCount === 0,
      message: `Links /blog/ no HTML: ${htmlInternalCount}.`,
      pointsIfPass: 4,
      pointsIfWarn: 2,
      maxPoints: 4,
      source: "google-guideline",
    });
    pushCheck(checks, {
      id: "internal-links-contextual",
      label: "Links internos com contexto semântico",
      ok: keyphraseTokens.length === 0 ? htmlInternalCount > 0 : contextualLinkHits >= 1,
      warn: htmlInternalCount > 0,
      fail: htmlInternalCount === 0,
      message: `Links com contexto do tema: ${contextualLinkHits}/${htmlInternalCount}.`,
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "internal-links-anchor-diversity",
      label: "Âncoras sem repetição excessiva",
      ok: htmlInternalCount === 0 || repeatedAnchorTexts === 0,
      warn: htmlInternalCount > 0,
      fail: false,
      message: repeatedAnchorTexts > 0 ? "Há texto âncora repetido muitas vezes no HTML." : "Âncoras com diversidade adequada.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    fieldScores.internalLinks = buildFieldScore("internalLinks", "Links Internos", checks);
  }

  // COVER IMAGE
  {
    const checks: PostQualityCheck[] = [];
    const imageAssessment = assessCoverImageRelevance({
      topic: title || metaTitle || "",
      targetTag: String(seo?.targetTag || post.category || ""),
      coverImage: coverImage || null,
      imageBrief: seo?.imageBrief,
      imageResult: seo?.imageResult,
    });
    const isPlaceholder = coverImage.includes("placehold.co") || String(seo?.imageResult?.provider || "") === "placeholder";
    pushCheck(checks, {
      id: "cover-image-presence",
      label: "Imagem de capa presente",
      ok: !!coverImage,
      fail: !coverImage,
      message: coverImage ? "Imagem de capa definida." : "Sem imagem de capa.",
      pointsIfPass: 3,
      maxPoints: 3,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "cover-image-not-placeholder",
      label: "Imagem não é placeholder",
      ok: !!coverImage && !isPlaceholder,
      warn: !!coverImage,
      fail: !coverImage,
      message: isPlaceholder ? "Placeholder detectado." : "Sem placeholder.",
      pointsIfPass: 3,
      pointsIfWarn: 1,
      maxPoints: 3,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "cover-image-audit",
      label: "Auditoria de imagem presente",
      ok: !!seo?.imageBrief && !!seo?.imageResult,
      warn: !!coverImage,
      fail: !coverImage,
      message: seo?.imageResult?.provider ? `Provider: ${seo.imageResult.provider}` : "Sem imageBrief/imageResult em seoParams.",
      pointsIfPass: 2,
      pointsIfWarn: 1,
      maxPoints: 2,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "cover-image-relevance",
      label: "Relevância da imagem ao tema",
      ok: imageAssessment.decision === "ok" && imageAssessment.score >= 75,
      warn: imageAssessment.decision !== "replace",
      fail: imageAssessment.decision === "replace",
      message: `Score de imagem: ${imageAssessment.score}/100 (${imageAssessment.decision}).`,
      pointsIfPass: 3,
      pointsIfWarn: 2,
      maxPoints: 3,
      source: "heuristic",
    });
    const altKeyHits = containsAnyToken(normalizedCoverImageAlt, keyphraseTokens);
    pushCheck(checks, {
      id: "cover-image-alt-focus",
      label: "ALT da capa contextualiza o termo foco",
      ok: !!coverImage && !!coverImageAlt.trim() && (keyphraseTokens.length === 0 || normalizedCoverImageAlt.includes(keyphraseNorm) || altKeyHits >= 1),
      warn: !!coverImage,
      fail: !coverImage,
      message: coverImageAlt.trim()
        ? (altKeyHits > 0 || normalizedCoverImageAlt.includes(keyphraseNorm)
            ? "ALT da capa inclui contexto do tema."
            : "ALT da capa existe, mas pode ficar mais alinhado ao termo foco.")
        : "Imagem sem ALT editorial definido.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    fieldScores.coverImage = buildFieldScore("coverImage", "Imagem de Capa", checks);
  }

  // COVER IMAGE ALT (separate field score for editor guidance)
  {
    const checks: PostQualityCheck[] = [];
    const altKeyHits = containsAnyToken(normalizedCoverImageAlt, keyphraseTokens);
    pushCheck(checks, {
      id: "cover-image-alt-presence",
      label: "ALT da capa presente",
      ok: !!coverImage && !!coverImageAlt.trim(),
      warn: !!coverImage,
      fail: !coverImage,
      message: coverImage
        ? (coverImageAlt.trim() ? "ALT da capa preenchido." : "ALT da capa ausente.")
        : "Sem imagem de capa para avaliar ALT.",
      pointsIfPass: 2,
      pointsIfWarn: 0,
      maxPoints: 2,
      source: "google-guideline",
    });
    pushCheck(checks, {
      id: "cover-image-alt-length",
      label: "Tamanho do ALT da capa",
      ok: !!coverImageAlt.trim() && coverImageAlt.trim().length >= 40 && coverImageAlt.trim().length <= 160,
      warn: !!coverImageAlt.trim(),
      fail: !coverImageAlt.trim(),
      message: `ALT com ${coverImageAlt.trim().length} caracteres (ideal ~40-160).`,
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "cover-image-alt-keyphrase",
      label: "ALT da capa menciona o foco",
      ok: !!coverImageAlt.trim() && (keyphraseTokens.length === 0 || normalizedCoverImageAlt.includes(keyphraseNorm) || altKeyHits >= 1),
      warn: !!coverImageAlt.trim(),
      fail: !coverImageAlt.trim(),
      message: keyphraseTokens.length
        ? (altKeyHits > 0 || normalizedCoverImageAlt.includes(keyphraseNorm)
            ? "ALT menciona o termo foco."
            : "Inclua o termo foco (ou variação) no ALT da capa.")
        : "Sem termo foco definido para validar ALT.",
      pointsIfPass: 1,
      pointsIfWarn: 0,
      maxPoints: 1,
      source: "google-guideline",
    });
    fieldScores.coverImageAlt = buildFieldScore("coverImageAlt", "ALT da Capa", checks);
  }

  // READABILITY
  {
    const checks: PostQualityCheck[] = [];
    const avgParagraphWords = paragraphs.length
      ? Math.round(paragraphs.reduce((sum, p) => sum + p.split(/\s+/).filter(Boolean).length, 0) / paragraphs.length)
      : 0;
    const avgSentenceWords = sentences.length
      ? Math.round(sentences.reduce((sum, s) => sum + s.split(/\s+/).filter(Boolean).length, 0) / sentences.length)
      : 0;
    const hasLists = $("ul,ol").length > 0;
    const transitionTerms = ["porém","alem disso","além disso","portanto","assim","ou seja","por isso","enquanto","primeiro","depois","por fim"];
    const transitionHits = transitionTerms.filter((t) => normalizedBody.includes(normalizeText(t))).length;

    pushCheck(checks, {
      id: "readability-paragraphs",
      label: "Parágrafos com tamanho razoável",
      ok: avgParagraphWords > 0 && avgParagraphWords <= 90,
      warn: avgParagraphWords > 0 && avgParagraphWords <= 130,
      fail: avgParagraphWords === 0 || avgParagraphWords > 130,
      message: `Média de ${avgParagraphWords} palavras por parágrafo.`,
      pointsIfPass: 4,
      pointsIfWarn: 2,
      maxPoints: 4,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "readability-sentences",
      label: "Frases com tamanho razoável",
      ok: avgSentenceWords > 0 && avgSentenceWords <= 26,
      warn: avgSentenceWords > 0 && avgSentenceWords <= 34,
      fail: avgSentenceWords === 0 || avgSentenceWords > 34,
      message: `Média de ${avgSentenceWords} palavras por frase.`,
      pointsIfPass: 3,
      pointsIfWarn: 1,
      maxPoints: 3,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "readability-scannability",
      label: "Escaneabilidade (listas/subtítulos)",
      ok: $("h2,h3").length >= 4 && hasLists,
      warn: $("h2,h3").length >= 3 || hasLists,
      fail: $("h2,h3").length < 3 && !hasLists,
      message: `H2/H3: ${$("h2,h3").length}; listas: ${hasLists ? "sim" : "não"}.`,
      pointsIfPass: 3,
      pointsIfWarn: 1,
      maxPoints: 3,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "readability-transitions",
      label: "Conectivos / transições",
      ok: transitionHits >= 3,
      warn: transitionHits >= 1,
      fail: transitionHits === 0,
      message: `Conectivos detectados: ${transitionHits}.`,
      pointsIfPass: 2,
      pointsIfWarn: 1,
      maxPoints: 2,
      source: "heuristic",
    });
    fieldScores.readability = buildFieldScore("readability", "Legibilidade", checks);
  }

  // EDITORIAL NATURALNESS (separate score: anti-template + profundidade prática)
  {
    const checks: PostQualityCheck[] = [];
    const bodyWordCount = bodyText.split(/\s+/).filter(Boolean).length;
    const introLooksGeneric = startsWithAny(firstParagraphText || bodyText, GENERIC_INTRO_STARTS);
    const templateHeadingMatches = headingTemplateMatchCount(h2h3HeadingTexts);
    const genericHeadingStarts = headingGenericStartsCount(h2h3HeadingTexts);
    const specificityTerms = extractSpecificityTerms(String(seo?.targetTag || post.category || ""), title || metaTitle);
    const specificityHits = specificityTerms.length
      ? specificityTerms.filter((term) => normalizedBody.includes(term) || normalizedHeadings.includes(term)).length
      : 0;
    const numericSpecificityHits = (bodyText.match(/\b\d+(?:[.,]\d+)?\b/g) || []).length;
    const hasConcreteExampleMarker = EXAMPLE_MARKERS.some((m) => normalizedBody.includes(normalizeText(m)));
    const lowSpecificityForLength = bodyWordCount >= 450 && specificityHits < Math.max(2, Math.min(5, Math.floor(Math.max(1, specificityTerms.length) / 4)));
    const headingVarietyRatio = (() => {
      const all = normalizedH2H3Headings.filter(Boolean);
      if (all.length === 0) return 1;
      const stems = all.map((h) => h.split(/\s+/).slice(0, 3).join(" "));
      return new Set(stems).size / all.length;
    })();
    const listItemCount = $("li").length;
    const paragraphCount = paragraphs.length;
    const listToParagraphRatio = paragraphCount > 0 ? listItemCount / paragraphCount : (listItemCount > 0 ? listItemCount : 0);
    const listOveruse = listItemCount >= 12 && paragraphCount > 0 && listToParagraphRatio > 2.2;

    pushCheck(checks, {
      id: "editorial-intro-generic-opening",
      label: "Introdução sem abertura genérica",
      ok: bodyText.length > 0 && !introLooksGeneric,
      warn: bodyText.length > 0,
      fail: bodyText.length === 0,
      message: introLooksGeneric
        ? "Introdução começa com fórmula genérica (ex.: 'Você sabia que...', 'Neste guia...')."
        : "Abertura mais específica e menos previsível.",
      pointsIfPass: 3,
      pointsIfWarn: 1,
      maxPoints: 3,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "editorial-heading-template-overuse",
      label: "Subtítulos sem padrão repetitivo",
      ok: h2h3HeadingTexts.length === 0 || (templateHeadingMatches <= 2 && genericHeadingStarts <= 2),
      warn: h2h3HeadingTexts.length > 0 && (templateHeadingMatches <= 4 && genericHeadingStarts <= 4),
      fail: h2h3HeadingTexts.length > 0 && (templateHeadingMatches > 4 || genericHeadingStarts > 4),
      message: `H2/H3 template detectados: ${templateHeadingMatches}; inícios genéricos: ${genericHeadingStarts}.`,
      pointsIfPass: 4,
      pointsIfWarn: 2,
      maxPoints: 4,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "editorial-heading-variety",
      label: "Variedade de subtítulos",
      ok: h2h3HeadingTexts.length === 0 || headingVarietyRatio >= 0.75,
      warn: h2h3HeadingTexts.length > 0 && headingVarietyRatio >= 0.55,
      fail: h2h3HeadingTexts.length > 0 && headingVarietyRatio < 0.55,
      message: `Variedade de headings: ${Math.round(headingVarietyRatio * 100)}%.`,
      pointsIfPass: 3,
      pointsIfWarn: 1,
      maxPoints: 3,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "editorial-specificity-by-theme",
      label: "Especificidade técnica por tema",
      ok: bodyWordCount === 0 || !specificityTerms.length || !lowSpecificityForLength,
      warn: bodyWordCount > 0,
      fail: false,
      message: specificityTerms.length
        ? `Sinais de especificidade: ${specificityHits}/${specificityTerms.length} termos esperados (heurístico).`
        : "Sem termos suficientes para medir especificidade temática.",
      pointsIfPass: 4,
      pointsIfWarn: 2,
      maxPoints: 4,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "editorial-concrete-examples",
      label: "Exemplos concretos / aplicação prática",
      ok: hasConcreteExampleMarker || numericSpecificityHits >= 3,
      warn: bodyWordCount > 0,
      fail: bodyText.length === 0,
      message: hasConcreteExampleMarker || numericSpecificityHits >= 3
        ? "Há sinais de exemplos/concretude no texto."
        : "Faltam exemplos concretos, cenários ou detalhes práticos.",
      pointsIfPass: 3,
      pointsIfWarn: 1,
      maxPoints: 3,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "editorial-list-balance",
      label: "Equilíbrio entre listas e explicação",
      ok: !listOveruse,
      warn: listItemCount > 0,
      fail: false,
      message: `Listas: ${listItemCount} itens; parágrafos: ${paragraphCount}; razão ~${listToParagraphRatio.toFixed(1)}.`,
      pointsIfPass: 2,
      pointsIfWarn: 1,
      maxPoints: 2,
      source: "heuristic",
    });

    fieldScores.editorialNaturalness = buildFieldScore("editorialNaturalness", "Naturalidade Editorial", checks);
  }

  // EDITORIAL DEPTH (separate score: profundidade e valor prático)
  {
    const checks: PostQualityCheck[] = [];
    const bodyWordCount = bodyText.split(/\s+/).filter(Boolean).length;
    const h2Count = $("h2").length;
    const h2h3Count = $("h2,h3").length;
    const wordsPerSection = h2Count > 0 ? Math.round(bodyWordCount / h2Count) : bodyWordCount;
    const longParagraphs = paragraphs.filter((p) => p.split(/\s+/).filter(Boolean).length >= 28).length;
    const developedParagraphRatio = paragraphs.length > 0 ? longParagraphs / paragraphs.length : 0;
    const actionMarkerHits = ACTION_MARKERS.filter((m) => normalizedBody.includes(normalizeText(m))).length;
    const exampleMarkerHits = EXAMPLE_MARKERS.filter((m) => normalizedBody.includes(normalizeText(m))).length;
    const numericHits = (bodyText.match(/\b\d+(?:[.,]\d+)?\b/g) || []).length;
    const fluffHits = countPhraseOccurrences(bodyText, DEPTH_FLUFF_PHRASES);
    const targetTag = String(seo?.targetTag || post.category || "");
    const specificityTerms = extractSpecificityTerms(targetTag, title || metaTitle);
    const specificityHits = specificityTerms.length
      ? specificityTerms.filter((term) => normalizedBody.includes(term) || normalizedHeadings.includes(term)).length
      : 0;
    const specificityCoveragePct = specificityTerms.length ? specificityHits / specificityTerms.length : 1;
    const hasStructuredImplementation = $("ol").length > 0 || normalizedHeadings.includes("checklist") || normalizedHeadings.includes("implement");

    pushCheck(checks, {
      id: "depth-total-length",
      label: "Extensão total do conteúdo",
      ok: bodyWordCount >= 900,
      warn: bodyWordCount >= 600,
      fail: bodyWordCount < 600,
      message: `Texto com ~${bodyWordCount} palavras (alvo editorial: >= 900).`,
      pointsIfPass: 5,
      pointsIfWarn: 2,
      maxPoints: 5,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "depth-per-section",
      label: "Desenvolvimento por seção",
      ok: h2Count >= 3 && wordsPerSection >= 110,
      warn: h2Count >= 2 && wordsPerSection >= 75,
      fail: h2Count < 2 || wordsPerSection < 75,
      message: `H2: ${h2Count}; média ~${wordsPerSection} palavras por seção.`,
      pointsIfPass: 4,
      pointsIfWarn: 2,
      maxPoints: 4,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "depth-developed-paragraphs",
      label: "Parágrafos com desenvolvimento (não só bullets)",
      ok: paragraphs.length === 0 ? false : developedParagraphRatio >= 0.35,
      warn: paragraphs.length > 0 && developedParagraphRatio >= 0.2,
      fail: paragraphs.length === 0 || developedParagraphRatio < 0.2,
      message: `Parágrafos desenvolvidos: ${longParagraphs}/${paragraphs.length} (${Math.round(developedParagraphRatio * 100)}%).`,
      pointsIfPass: 3,
      pointsIfWarn: 1,
      maxPoints: 3,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "depth-practical-signals",
      label: "Sinais de aplicação prática (ações / exemplos / números)",
      ok: (actionMarkerHits >= 3 && (exampleMarkerHits >= 1 || numericHits >= 4)),
      warn: actionMarkerHits >= 1 || exampleMarkerHits >= 1 || numericHits >= 2,
      fail: bodyWordCount === 0,
      message: `Ações: ${actionMarkerHits}; exemplos: ${exampleMarkerHits}; números: ${numericHits}.`,
      pointsIfPass: 4,
      pointsIfWarn: 2,
      maxPoints: 4,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "depth-theme-specificity",
      label: "Cobertura técnica específica do tema",
      ok: !specificityTerms.length || (specificityCoveragePct >= 0.28 && specificityHits >= 3),
      warn: specificityHits >= 1,
      fail: bodyWordCount === 0,
      message: specificityTerms.length
        ? `Cobertura de termos específicos: ${specificityHits}/${specificityTerms.length} (~${Math.round(specificityCoveragePct * 100)}%).`
        : "Sem base suficiente para medir especificidade por tema.",
      pointsIfPass: 4,
      pointsIfWarn: 1,
      maxPoints: 4,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "depth-fluff-control",
      label: "Baixa dependência de frases vagas/genéricas",
      ok: fluffHits === 0,
      warn: fluffHits <= 2,
      fail: fluffHits > 2,
      message: `Frases genéricas/vagas detectadas: ${fluffHits}.`,
      pointsIfPass: 2,
      pointsIfWarn: 1,
      maxPoints: 2,
      source: "heuristic",
    });
    pushCheck(checks, {
      id: "depth-implementation-structure",
      label: "Estrutura de aplicação (passos/checklist) quando pertinente",
      ok: h2h3Count >= 4 && (hasStructuredImplementation || actionMarkerHits >= 4),
      warn: h2h3Count >= 3,
      fail: h2h3Count < 3,
      message: hasStructuredImplementation
        ? "Há sinais de estrutura de implementação/checklist."
        : "Faltam sinais mais claros de aplicação prática estruturada.",
      pointsIfPass: 3,
      pointsIfWarn: 1,
      maxPoints: 3,
      source: "heuristic",
    });

    fieldScores.editorialDepth = buildFieldScore("editorialDepth", "Profundidade Editorial", checks);
  }

  // Aggregate warnings/blockers/recommendations from checks + seoGate
  Object.values(fieldScores).forEach((field) => {
    for (const check of field.checks) {
      if (check.status === "fail") {
        blockers.push(`${field.label}: ${check.message}`);
      } else if (check.status === "warn") {
        warnings.push(`${field.label}: ${check.message}`);
      }
    }
  });

  for (const e of seoValidation.errors) blockers.push(e);
  for (const w of seoValidation.warnings) warnings.push(w);

  if (fieldScores.title.status !== "pass") recommendations.add("Ajustar título (H1) com tema claro e foco principal.");
  if (fieldScores.metaTitle.status !== "pass") recommendations.add("Ajustar Meta Title (tamanho + termo foco).");
  if (fieldScores.metaDescription.status !== "pass") recommendations.add("Melhorar Meta Description (tamanho + intenção de clique).");
  if (fieldScores.internalLinks.score < fieldScores.internalLinks.maxScore * 0.7) recommendations.add("Adicionar links internos relevantes e aplicá-los no HTML.");
  if (fieldScores.coverImage.status !== "pass") recommendations.add("Revisar imagem de capa e auditoria (relevância/placeholder).");
  if (fieldScores.coverImageAlt.status !== "pass") recommendations.add("Definir ALT da capa descritivo com contexto do tema foco.");
  if (fieldScores.content.status !== "pass") recommendations.add("Reforçar estrutura do artigo (H2 obrigatórios, seções essenciais, CTA).");
  if (fieldScores.editorialNaturalness && fieldScores.editorialNaturalness.status !== "pass") {
    recommendations.add("Reduzir padrão de automação: variar subtítulos, remover aberturas genéricas e incluir exemplos práticos específicos.");
  }
  if (fieldScores.editorialDepth && fieldScores.editorialDepth.status !== "pass") {
    recommendations.add("Enriquecer o post: aprofundar seções, adicionar exemplos concretos e detalhes operacionais por etapa.");
  }
  if (fieldScores.readability.status !== "pass") recommendations.add("Melhorar legibilidade (parágrafos, frases e escaneabilidade).");

  const seoFields = ["title", "metaTitle", "metaDescription", "slug", "canonicalPath", "excerpt", "content", "internalLinks", "coverImage", "coverImageAlt"];
  const seoScoreRaw = seoFields.reduce((sum, key) => sum + (fieldScores[key]?.score || 0), 0);
  const seoScoreMax = seoFields.reduce((sum, key) => sum + (fieldScores[key]?.maxScore || 0), 0);
  const readabilityScoreRaw = fieldScores.readability.score;
  const readabilityScoreMax = fieldScores.readability.maxScore;
  const editorialScoreRaw = fieldScores.editorialNaturalness?.score || 0;
  const editorialScoreMax = fieldScores.editorialNaturalness?.maxScore || 0;
  const depthScoreRaw = fieldScores.editorialDepth?.score || 0;
  const depthScoreMax = fieldScores.editorialDepth?.maxScore || 0;
  const seoScorePct = seoScoreMax ? Math.round((seoScoreRaw / seoScoreMax) * 100) : 0;
  const readabilityScorePct = readabilityScoreMax ? Math.round((readabilityScoreRaw / readabilityScoreMax) * 100) : 0;
  const editorialScorePct = editorialScoreMax ? Math.round((editorialScoreRaw / editorialScoreMax) * 100) : 0;
  const depthScorePct = depthScoreMax ? Math.round((depthScoreRaw / depthScoreMax) * 100) : 0;
  const finalScore = clamp(Math.round(seoScorePct * 0.5 + readabilityScorePct * 0.15 + editorialScorePct * 0.15 + depthScorePct * 0.2), 0, 100);

  return {
    version: 1,
    computedAt: new Date().toISOString(),
    focusKeyphrase: keyphrase,
    focusKeyphraseSource,
    scores: {
      final: finalScore,
      seo: seoScorePct,
      readability: readabilityScorePct,
      editorial: editorialScorePct,
      depth: depthScorePct,
    },
    fieldScores,
    blockers: Array.from(new Set(blockers)),
    warnings: Array.from(new Set(warnings)),
    recommendations: Array.from(recommendations),
  };
}
