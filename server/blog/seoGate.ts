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

export function validateSeo(post: Partial<BlogPost>): SeoValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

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
  if (h2Count < SEO_CONFIG.minH2) {
    errors.push(`Post deve ter pelo menos ${SEO_CONFIG.minH2} seções H2 (encontrado: ${h2Count}).`);
  }

  // Check Required Section Intents (semantic, not rigid heading labels)
  const headings = $("h2, h3").map((_, el) => normalizeHeadingText($(el).text())).get().filter(Boolean);
  const usageIntentPatterns = [
    /\bquando usar\b/,
    /\bcenarios?\b/,
    /\bcases? de uso\b/,
    /\baplicac(?:ao|oes)\b/,
    /\bonde faz sentido\b/,
    /\bquando vale\b/,
    /\bonde usar\b/,
  ];
  const cautionIntentPatterns = [
    /\bquando nao usar\b/,
    /\bquando não usar\b/,
    /\bquando evitar\b/,
    /\bcontra.?indic/,
    /\blimites?\b/,
    /\berros?\b/,
    /\barmadilhas?\b/,
    /\bdesafios?\b/,
    /\bproblemas?\b/,
    /\bobstaculos?\b/,
    /\bpontos? criticos?\b/,
    /\bo que evitar\b/,
  ];
  const pitfallsIntentPatterns = [
    /\berros? comuns?\b/,
    /\barmadilhas?\b/,
    /\bfalhas?\b/,
    /\bdesafios?\b/,
    /\bproblemas?\b/,
    /\bobstaculos?\b/,
    /\bfric(?:ao|oes)\b/,
    /\bgargalos?\b/,
    /\bpontos? criticos?\b/,
    /\bequivocos?\b/,
    /\bdeslizes?\b/,
    /\bo que evitar\b/,
  ];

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

  if (internalLinksCount < SEO_CONFIG.minInternalLinks) {
    warnings.push(`Recomendado pelo menos ${SEO_CONFIG.minInternalLinks} links internos (encontrado: ${internalLinksCount}).`);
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
          "Quando usar",
          "Cenários práticos",
          "Aplicações",
          "Limites",
          "Quando evitar",
          "Desafios e limites",
        ],
        pitfalls: [
          "Erros comuns",
          "Armadilhas",
          "Falhas",
          "Desafios comuns",
          "Problemas frequentes",
          "Pontos críticos",
          "O que evitar",
        ],
      },
    },
  };
}
