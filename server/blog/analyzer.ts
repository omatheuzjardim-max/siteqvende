import { storage } from "../storage";
import { BLOG_CATEGORIES } from "../../shared/constants";

// 1. Mapeamento de Erros para Categorias e Tags
// Define qual conteúdo deve ser gerado quando um erro específico é encontrado.
export const ERROR_TO_CONTENT_MAP: Record<string, { categoryId: string; tag: string; weight: number }> = {
  // Rastreamento
  'install-ga4': { categoryId: 'rastreamento', tag: 'Google Analytics 4', weight: 5 },
  'add-pixel': { categoryId: 'rastreamento', tag: 'Meta Pixel', weight: 5 },
  'add-heatmap': { categoryId: 'rastreamento', tag: 'Heatmap', weight: 3 },
  'add-tracking': { categoryId: 'rastreamento', tag: 'GTM', weight: 5 },
  'adjust-tracking': { categoryId: 'rastreamento', tag: 'GTM', weight: 3 },

  // Conversão
  'add-whatsapp': { categoryId: 'conversao', tag: 'WhatsApp', weight: 5 },
  'add-form': { categoryId: 'conversao', tag: 'Formulários', weight: 5 },
  'remove-form': { categoryId: 'conversao', tag: 'UX', weight: 2 },
  'reduce-external-links': { categoryId: 'conversao', tag: 'Retenção', weight: 3 },
  'add-cta': { categoryId: 'conversao', tag: 'CTA', weight: 4 },
  'add-testimonials': { categoryId: 'conversao', tag: 'Prova Social', weight: 4 },

  // SEO
  'add-meta-desc': { categoryId: 'seo', tag: 'Meta Description', weight: 4 },
  'add-title': { categoryId: 'seo', tag: 'Title Tag', weight: 5 },
  'add-schema': { categoryId: 'seo', tag: 'Schema.org', weight: 3 },
  'add-open-graph': { categoryId: 'seo', tag: 'Open Graph', weight: 3 },
  'add-sitemap': { categoryId: 'seo', tag: 'Sitemap XML', weight: 3 },
  'allow-indexing': { categoryId: 'seo', tag: 'Indexação', weight: 5 },
  'add-h1': { categoryId: 'seo', tag: 'H1', weight: 2 },
  'fix-multiple-h1': { categoryId: 'seo', tag: 'Hierarquia H1', weight: 2 },
  'add-image-alt': { categoryId: 'seo', tag: 'ALT em Imagens', weight: 2 },
  
  // Tecnologia
  'optimize-wp-home': { categoryId: 'tecnologia', tag: 'WordPress', weight: 4 },

  // Estratégia
  'create-blog': { categoryId: 'estrategia', tag: 'Marketing de Conteúdo', weight: 5 },
};

export interface FrequencyWeights {
  categoryWeights: Record<string, number>;
  tagWeights: Record<string, Record<string, number>>;
  topErrors: Array<{ id: string; count: number; label: string }>;
}

/**
 * Analisa os diagnósticos recentes e calcula pesos de frequência para categorias e tags.
 * Implementa "Diversity Lock" para impedir que uma categoria domine > 60% da pauta.
 */
export async function getDiagnosticFrequencyWeights(): Promise<FrequencyWeights> {
  // 1. Buscar diagnósticos recentes (últimos 100 para ter amostra relevante)
  // Usamos getRecentDiagnostics para buscar ordenado por data (DESC) diretamente do DB.
  const recentDiagnostics = await storage.getRecentDiagnostics(100);

  const errorCounts: Record<string, number> = {};
  const categoryScores: Record<string, number> = {};
  const tagScores: Record<string, Record<string, number>> = {};

  // Inicializar scores com valor base (para garantir que categorias sem erros também tenham chance mínima)
  BLOG_CATEGORIES.forEach(cat => {
    categoryScores[cat.id] = 1; // Base score
    tagScores[cat.id] = {};
  });

  // 2. Extrair e Contar Erros
  for (const diag of recentDiagnostics) {
    const suggestions = (diag.suggestions || []) as Array<{ id: string }>;
    for (const suggestion of suggestions) {
      if (!suggestion.id) continue;
      
      // Contar ocorrência do erro
      errorCounts[suggestion.id] = (errorCounts[suggestion.id] || 0) + 1;

      // Mapear para conteúdo
      const mapping = ERROR_TO_CONTENT_MAP[suggestion.id];
      if (mapping) {
        // Incrementar score da categoria
        categoryScores[mapping.categoryId] = (categoryScores[mapping.categoryId] || 0) + mapping.weight;
        
        // Incrementar score da tag dentro da categoria
        if (!tagScores[mapping.categoryId][mapping.tag]) {
          tagScores[mapping.categoryId][mapping.tag] = 0;
        }
        tagScores[mapping.categoryId][mapping.tag] += mapping.weight;
      }
    }
  }

  // 3. Normalizar e Aplicar Diversity Lock (Max 60% share)
  const totalScore = Object.values(categoryScores).reduce((a, b) => a + b, 0);
  const normalizedCategories: Record<string, number> = {};
  
  if (totalScore > 0) {
    for (const [catId, score] of Object.entries(categoryScores)) {
      let share = score / totalScore;
      
      // Trava de diversidade: Cap em 60%
      if (share > 0.60) {
        share = 0.60;
      }
      // Garantir mínimo de 5% para diversidade
      if (share < 0.05) {
        share = 0.05;
      }
      
      normalizedCategories[catId] = share;
    }
  }

  // Recalcular total após caps (aproximado)
  const finalTotal = Object.values(normalizedCategories).reduce((a, b) => a + b, 0);
  // Re-normalizar para somar 1.0
  for (const key in normalizedCategories) {
    normalizedCategories[key] = normalizedCategories[key] / finalTotal;
  }

  // 4. Preparar Top Errors
  const topErrors = Object.entries(errorCounts)
    .map(([id, count]) => ({ 
      id, 
      count, 
      label: ERROR_TO_CONTENT_MAP[id]?.tag || id 
    }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 10);

  return {
    categoryWeights: normalizedCategories,
    tagWeights: tagScores,
    topErrors
  };
}

export function selectWeightedCategory(weights: Record<string, number>): string {
  const rand = Math.random();
  let cumulative = 0;
  
  for (const [catId, weight] of Object.entries(weights)) {
    cumulative += weight;
    if (rand <= cumulative) {
      return catId;
    }
  }
  
  // Fallback to first
  return Object.keys(weights)[0] || BLOG_CATEGORIES[0].id;
}

export function selectWeightedTag(categoryId: string, tagWeights: Record<string, Record<string, number>>): string | null {
  const tags = tagWeights[categoryId];
  if (!tags || Object.keys(tags).length === 0) return null;
  
  // Simple weighted random for tags
  const total = Object.values(tags).reduce((a, b) => a + b, 0);
  const rand = Math.random() * total;
  let cumulative = 0;
  
  for (const [tag, weight] of Object.entries(tags)) {
    cumulative += weight;
    if (rand <= cumulative) {
      return tag;
    }
  }
  
  return Object.keys(tags)[0];
}

/**
 * Extrai tags dinâmicas dos diagnósticos (ex: tecnologias detectadas)
 * para expandir o pool de assuntos além do seed inicial.
 */
export async function getDynamicTags(): Promise<Record<string, string[]>> {
  // Busca um histórico razoável para capturar tecnologias recentes
  const diagnostics = await storage.getRecentDiagnostics(200);
  
  const dynamicTags: Record<string, Set<string>> = {};
  
  // Initialize sets for known categories
  BLOG_CATEGORIES.forEach(c => {
    dynamicTags[c.id] = new Set();
  });

  for (const d of diagnostics) {
    const checks = (typeof d.checks === "string" ? (() => {
      try {
        return JSON.parse(d.checks);
      } catch {
        return {};
      }
    })() : (d.checks as any)) || {};
    
    // Tecnologia (cmsHints)
    if (checks?.tech?.cmsHints && Array.isArray(checks.tech.cmsHints)) {
      checks.tech.cmsHints.forEach((t: string) => {
        if (t) dynamicTags['tecnologia']?.add(t);
      });
    }

    // Rastreamento (Booleans -> Tags)
    // Garante que ferramentas detectadas entrem na rotação mesmo se removidas do seed
    if (checks?.tracking) {
      if (checks.tracking.hasGA4) dynamicTags['rastreamento']?.add('Google Analytics 4');
      if (checks.tracking.hasMetaPixel) dynamicTags['rastreamento']?.add('Meta Pixel');
      if (checks.tracking.hasHotjar) dynamicTags['rastreamento']?.add('Heatmap');
      if (checks.tracking.hasClarity) dynamicTags['rastreamento']?.add('Heatmap');
      if (checks.tracking.hasGoogleAdsTag) dynamicTags['rastreamento']?.add('Google Ads Tag');
    }

    // Conversão
    if (checks?.hasWhatsApp) dynamicTags['conversao']?.add('WhatsApp');
    if (checks?.hasForm) dynamicTags['conversao']?.add('Formulários');

    // SEO
    if (checks?.seoExtras?.hasSchemaOrg) dynamicTags['seo']?.add('Schema.org');
  }

  // Convert Sets to Arrays
  const result: Record<string, string[]> = {};
  for (const [catId, set] of Object.entries(dynamicTags)) {
    result[catId] = Array.from(set);
  }
  
  return result;
}

/**
 * Busca posts recomendados para um erro específico (Loop Fechado).
 * Match 1: Tag exata na categoria mapeada.
 * Match 2: Busca por keywords (fallback).
 */
export async function getRecommendedPostsForError(errorId: string): Promise<Array<{ title: string; slug: string; matchType: "tag" | "keyword" }>> {
  const mapping = ERROR_TO_CONTENT_MAP[errorId];
  if (!mapping) return [];

  // 1. Try Exact Tag Match (Priority A)
  // Search within the specific category for posts that have the mapped tag
  const categoryPosts = await storage.listBlogPosts({ 
    category: mapping.categoryId,
    status: 'published',
    limit: 50 // Look at last 50 posts in category
  });

  const tagMatches = categoryPosts.filter(p => {
    const keywords = (p.seoParams as any)?.keywords || [];
    // Case insensitive match
    return keywords.some((k: string) => k && k.toLowerCase() === mapping.tag.toLowerCase());
  });

  if (tagMatches.length > 0) {
    return tagMatches.slice(0, 3).map(p => ({
      title: p.title,
      slug: p.slug,
      matchType: "tag"
    }));
  }

  // 2. Fallback: Keyword Search (Priority B)
  // If no specific tag match found, search for the tag name as a keyword/title match
  const keywordMatches = await storage.searchBlogPosts(mapping.tag);
  
  const validKeywordMatches = keywordMatches
    .filter(p => p.category === mapping.categoryId) // Keep it relevant to the category context
    .slice(0, 3);

  if (validKeywordMatches.length > 0) {
    return validKeywordMatches.map(p => ({
      title: p.title,
      slug: p.slug,
      matchType: "keyword"
    }));
  }

  return [];
}
