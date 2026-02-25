import { BlogPost } from "@shared/schema";
import { SEO_META_LIMITS } from "@shared/constants";
import * as cheerio from "cheerio";

export interface SeoValidationResult {
  isValid: boolean;
  errors: string[];
  warnings: string[];
  debug?: {
    headingsDetected: string[];
    intents: {
      usageOrCaution: boolean;
      pitfalls: boolean;
    };
    missingIntents: string[];
    acceptedHeadingExamples: {
      usageOrCaution: string[];
      pitfalls: string[];
    };
  };
}

export const SEO_CONFIG = {
  minH2: 4,
  metaTitleMax: SEO_META_LIMITS.titleMax,
  metaDescMin: SEO_META_LIMITS.descriptionMin,
  metaDescMax: SEO_META_LIMITS.descriptionMax,
  minInternalLinks: 3,
  requireCTA: true
};

type IntentPolicy = {
  usage: string[];
  caution: string[];
  pitfalls: string[];
};

type SeoEditorialPolicy = {
  thresholds: Partial<typeof SEO_CONFIG>;
  intents: IntentPolicy;
};

export const DEFAULT_SEO_EDITORIAL_POLICY: SeoEditorialPolicy = {
  thresholds: {},
  intents: {
    usage: [
      "quando usar",
      "cenario",
      "cenarios",
      "case de uso",
      "cases de uso",
      "aplicacao",
      "aplicacoes",
      "onde faz sentido",
      "quando vale",
      "onde usar",
    ],
    caution: [
      "quando nao usar",
      "quando evitar",
      "contraindicacao",
      "contraindicacoes",
      "limite",
      "limites",
      "erros",
      "armadilhas",
      "desafios",
      "problemas",
      "obstaculos",
      "ponto critico",
      "pontos criticos",
      "o que evitar",
    ],
    pitfalls: [
      "erro comum",
      "erros comuns",
      "armadilha",
      "armadilhas",
      "falha",
      "falhas",
      "desafio",
      "desafios",
      "problema",
      "problemas",
      "obstaculo",
      "obstaculos",
      "friccao",
      "friccoes",
      "gargalo",
      "gargalos",
      "ponto critico",
      "pontos criticos",
      "equivoco",
      "equivocos",
      "deslize",
      "deslizes",
      "o que evitar",
    ],
  },
};

let seoEditorialPolicyOverride: SeoEditorialPolicy | null = null;

function normalizePolicyPhrase(value: string): string {
  return normalizeHeadingText(value);
}

function sanitizePolicyList(input: unknown, fallback: string[]): string[] {
  if (!Array.isArray(input)) return fallback;
  const cleaned = input
    .map((v) => (typeof v === "string" ? normalizePolicyPhrase(v) : ""))
    .filter(Boolean);
  return cleaned.length > 0 ? Array.from(new Set(cleaned)) : fallback;
}

function coercePositiveInt(value: unknown, fallback: number): number {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(0, Math.round(n));
}

export function getSeoEditorialPolicy(): SeoEditorialPolicy {
  return seoEditorialPolicyOverride || DEFAULT_SEO_EDITORIAL_POLICY;
}

export function setSeoEditorialPolicyOverride(raw: any) {
  if (!raw || typeof raw !== "object") {
    seoEditorialPolicyOverride = null;
    return;
  }
  seoEditorialPolicyOverride = {
    thresholds: {
      minH2: coercePositiveInt(raw?.thresholds?.minH2, SEO_CONFIG.minH2),
      minInternalLinks: coercePositiveInt(raw?.thresholds?.minInternalLinks, SEO_CONFIG.minInternalLinks),
    },
    intents: {
      usage: sanitizePolicyList(raw?.intents?.usage, DEFAULT_SEO_EDITORIAL_POLICY.intents.usage),
      caution: sanitizePolicyList(raw?.intents?.caution, DEFAULT_SEO_EDITORIAL_POLICY.intents.caution),
      pitfalls: sanitizePolicyList(raw?.intents?.pitfalls, DEFAULT_SEO_EDITORIAL_POLICY.intents.pitfalls),
    },
  };
}

export function getSeoGateConfigSnapshot() {
  const policy = getSeoEditorialPolicy();
  return {
    ...SEO_CONFIG,
    minH2: policy.thresholds.minH2 ?? SEO_CONFIG.minH2,
    minInternalLinks: policy.thresholds.minInternalLinks ?? SEO_CONFIG.minInternalLinks,
    editorialPolicy: policy,
  };
}

function normalizeHeadingText(value: string): string {
  return String(value || "")
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function hasHeadingIntent(headings: string[], patterns: RegExp[]): boolean {
  return headings.some((h) => patterns.some((rx) => rx.test(h)));
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function compileIntentPatterns(values: string[]): RegExp[] {
  return values.map((phrase) => {
    const normalized = normalizePolicyPhrase(phrase);
    const parts = normalized.split(" ").filter(Boolean).map(escapeRegExp);
    const body = parts.join("\\s+");
    return new RegExp(`\\b${body}\\b`);
  });
}

export function validateSeo(post: Partial<BlogPost>): SeoValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const policy = getSeoEditorialPolicy();
  const minH2 = policy.thresholds.minH2 ?? SEO_CONFIG.minH2;
  const minInternalLinks = policy.thresholds.minInternalLinks ?? SEO_CONFIG.minInternalLinks;

  // 1. Meta Title Length
  if (!post.metaTitle) {
    errors.push("Meta Title é obrigatório.");
  } else if (post.metaTitle.length > SEO_CONFIG.metaTitleMax) {
    // Moved to warning as per user request to not block review based on char count
    warnings.push(`Meta Title muito longo (${post.metaTitle.length} chars). Máximo ${SEO_CONFIG.metaTitleMax}.`);
  }

  // 2. Meta Description Length
  if (!post.metaDescription) {
    errors.push("Meta Description é obrigatória.");
  } else {
    const len = post.metaDescription.length;
    if (len < SEO_CONFIG.metaDescMin || len > SEO_CONFIG.metaDescMax) {
      warnings.push(`Meta Description deve ter entre ${SEO_CONFIG.metaDescMin} e ${SEO_CONFIG.metaDescMax} chars (atual: ${len}).`);
    }
  }

  // 3. Content Analysis (using Cheerio on HTML content)
  if (!post.content) {
    errors.push("Conteúdo do post está vazio.");
    return { isValid: false, errors, warnings };
  }

  const $ = cheerio.load(post.content);
  const textContent = $.text();

  // Check H2 count
  const h2Count = $("h2").length;
  if (h2Count < minH2) {
    errors.push(`Post deve ter pelo menos ${minH2} seções H2 (encontrado: ${h2Count}).`);
  }

  // Check Required Section Intents (semantic, not rigid heading labels)
  const headings = $("h2, h3").map((_, el) => normalizeHeadingText($(el).text())).get().filter(Boolean);
  const usageIntentPatterns = compileIntentPatterns(policy.intents.usage);
  const cautionIntentPatterns = compileIntentPatterns(policy.intents.caution);
  const pitfallsIntentPatterns = compileIntentPatterns(policy.intents.pitfalls);

  const hasUsageIntent = hasHeadingIntent(headings, usageIntentPatterns);
  const hasCautionIntent = hasHeadingIntent(headings, cautionIntentPatterns);
  const hasUsageOrCautionIntent = hasUsageIntent || hasCautionIntent;
  if (!hasUsageOrCautionIntent) {
    errors.push("Falta seção de contexto de uso (ex.: quando usar, cenários, limites ou quando evitar).");
  }

  const hasPitfallsIntent = hasHeadingIntent(headings, pitfallsIntentPatterns);
  if (!hasPitfallsIntent) {
    errors.push("Falta seção de erros/armadilhas (pode usar título alternativo, sem precisar ser 'Erros comuns').");
  }

  // Check Internal Links
  // We can check the internalLinks array or the actual HTML
  let internalLinksCount = 0;
  if (post.internalLinks) {
    const links = Array.isArray(post.internalLinks) ? post.internalLinks : [];
    internalLinksCount = links.length;
  } else {
    // Fallback: count internal links in HTML if internalLinks field not populated yet
    // Assuming internal links start with / or the site domain
    $("a").each((_, el) => {
      const href = $(el).attr("href");
      if (href && (href.startsWith("/") || href.includes("siteelead.com"))) {
        internalLinksCount++;
      }
    });
  }

  if (internalLinksCount < minInternalLinks) {
    warnings.push(`Recomendado pelo menos ${minInternalLinks} links internos (encontrado: ${internalLinksCount}).`);
  }

  // CTA Check
  const hasCTA = textContent.toLowerCase().includes("fale conosco") || 
                 textContent.toLowerCase().includes("agendar") || 
                 textContent.toLowerCase().includes("orçamento") ||
                 $("a.btn-cta").length > 0; // Assuming a class or specific text
  
  if (!hasCTA) {
    warnings.push("Post não parece ter um CTA claro (Fale Conosco, Agendar, etc).");
  }

  return {
    isValid: errors.length === 0,
    errors,
    warnings,
    debug: {
      headingsDetected: headings,
      intents: {
        usageOrCaution: hasUsageOrCautionIntent,
        pitfalls: hasPitfallsIntent,
      },
      missingIntents: [
        ...(hasUsageOrCautionIntent ? [] : ["usage_or_caution"]),
        ...(hasPitfallsIntent ? [] : ["pitfalls"]),
      ],
      acceptedHeadingExamples: {
        usageOrCaution: [
          ...Array.from(new Set([
            ...policy.intents.usage,
            ...policy.intents.caution.filter((v) => ["limites", "limite", "quando evitar", "o que evitar", "desafios", "problemas"].includes(v)),
          ])).map((v) => v.replace(/\b\w/g, (m) => m.toUpperCase())),
        ],
        pitfalls: [
          ...policy.intents.pitfalls.slice(0, 12).map((v) => v.replace(/\b\w/g, (m) => m.toUpperCase())),
        ],
      },
    },
  };
}
