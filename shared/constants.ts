
export const BLOG_CATEGORIES = [
  {
    id: "conversao",
    label: "Conversão",
    description: "Otimização de taxas, copy, CTAs e experiência do usuário.",
    defaultTags: ["WhatsApp", "Formulários", "CTA", "Copywriting", "Taxa de Conversão", "UX"],
    ctaContext: "Serviços de Otimização de Conversão (CRO) e Criação de Landing Pages de Alta Performance."
  },
  {
    id: "tecnologia",
    label: "Tecnologia",
    description: "Infraestrutura, CMS, velocidade e segurança.",
    defaultTags: ["WordPress", "Wix", "Shopify", "React", "Velocidade", "Mobile Friendly", "SSL", "Hospedagem"],
    ctaContext: "Serviços de Desenvolvimento Web, Migração de Sites e Otimização de Performance (Core Web Vitals)."
  },
  {
    id: "rastreamento",
    label: "Rastreamento",
    description: "Analytics, pixels e inteligência de dados.",
    defaultTags: ["Google Analytics 4", "Meta Pixel", "Google Ads Tag", "Heatmap", "Dados", "GTM"],
    ctaContext: "Configuração Profissional de GA4, Google Tag Manager e Rastreamento de Conversões."
  },
  {
    id: "seo",
    label: "SEO & Visibilidade",
    description: "Otimização para motores de busca e tráfego orgânico.",
    defaultTags: ["Título (Title)", "Meta Descrição", "H1/H2 (Hierarquia)", "Sitemap", "Indexação", "Palavras-chave", "Backlinks"],
    ctaContext: "Consultoria de SEO Técnico e Estratégia de Conteúdo para Blog."
  },
  {
    id: "estrategia",
    label: "Estratégia Digital",
    description: "Planejamento, funis e crescimento.",
    defaultTags: ["Funil de Vendas", "Lead Scoring", "Tráfego Pago", "Maturidade Digital", "Inbound Marketing"],
    ctaContext: "Consultoria de Estratégia Digital e Gestão de Tráfego Pago."
  }
] as const;

export type BlogCategory = typeof BLOG_CATEGORIES[number]['id'];

export const BLOG_POST_STATUSES = [
  { id: "draft", label: "Rascunho" },
  { id: "review", label: "Em Revisão" },
  { id: "published", label: "Publicado" },
  { id: "scheduled", label: "Agendado" },
] as const;

export const GSC_INDEXATION_STATUSES = [
  { id: "unknown", label: "Não verificado" },
  { id: "submitted", label: "Enviado" },
  { id: "indexed", label: "Indexado" },
  { id: "not_indexed", label: "Não indexado" },
  { id: "error", label: "Erro" },
] as const;

// SEO/editor limits (shared between backend validation and admin UI hints)
export const SEO_META_LIMITS = {
  titleMax: 60,
  descriptionMin: 140,
  descriptionMax: 165,
} as const;

export const READING_TIME_WORDS_PER_MINUTE = 200;

export const QUALITY_SCORE_THRESHOLDS = {
  criticalBelow: 60,
  goodFrom: 80,
  excellentFrom: 90,
} as const;

export const CONTENT_FOCUS_EXAMPLES: Record<string, string[]> = {
  conversao: ["Como criar CTAs que vendem", "Erro no botão WhatsApp"],
  tecnologia: ["Por que seu site Wix não rankeia", "Vantagens do Next.js"],
  rastreamento: ["Instalando o Pixel corretamente", "Sem GA4 você está cego"],
  seo: ["O título da sua página está matando seu tráfego?"],
  estrategia: ["Como sair do nível 'Frio' para 'Quente'", "Site vs Tráfego"]
};

// Automation Constants
export const DEFAULT_TIMEZONE = "America/Sao_Paulo";
export const AI_AUTHOR_NAME = "AI Assistant";
export const AUTHORS = [
  { name: "Marina Duarte", role: "Especialista em Estratégia Digital", bio: "Planeja funis e campanhas com foco em ROI para PMEs." },
  { name: "Carlos Mendes", role: "Analista de SEO Técnico", bio: "Resolve problemas de indexação e performance para escalar tráfego orgânico." },
  { name: "Ana Ribeiro", role: "Product Marketing", bio: "Transforma insights de usuários em conteúdo que converte." },
  { name: "João Albuquerque", role: "Data & Tracking", bio: "Implementa GA4, GTM e pixels garantindo dados confiáveis para decisões." }
];
export const DEFAULT_COVER_IMAGE = "https://images.unsplash.com/photo-1432821596592-e2c18b78144f?auto=format&fit=crop&w=800&q=80";
export const CRON_INTERVAL_MINUTES = 20;
export const DEFAULT_AI_MODEL = "gpt-4o";
export const DEFAULT_OPENROUTER_MODEL = "anthropic/claude-3-sonnet";
export const MAX_CONCURRENT_AUDITS = 5;
export const CACHE_TTL = 1000 * 60 * 60; // 1 hour
export const CACHE_MAX = 100;
export const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute
export const RATE_LIMIT_MAX = 30;

export const AUTOMATION_DEFAULTS = {
  enabled: false,
  // Legacy fields retained for backward compatibility/migration (not used by the new scheduler UI)
  postsPerDay: 2,
  categoriesMode: 'ALL',
  selectedCategories: [],
  tagsMode: 'ALL',
  selectedTags: {},
  sources: [],
  activeWindowStart: 8,
  activeWindowEnd: 20,
  minGapMinutes: 60,
  // Canonical cadence for the new campaign flow (fixed interval)
  intervalMinutes: 60,
  timezone: DEFAULT_TIMEZONE
} as const;

// Lead Management Constants
export const LEAD_STAGES = [
  { value: "frio", label: "Frio ❄️" },
  { value: "morno", label: "Morno 🌤️" },
  { value: "quente", label: "Quente 🔥" }
] as const;

export const OPPORTUNITY_TYPES = [
  { value: "vender_site", label: "Vender Site" },
  { value: "site_trafego", label: "Site + Tráfego" },
  { value: "trafego", label: "Apenas Tráfego" }
] as const;
