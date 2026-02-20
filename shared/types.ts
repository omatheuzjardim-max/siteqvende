export type AuditResponse = {
  ok: true;
  url: string;
  hostname: string;
  diagnosticId?: number;
  pdfUrl?: string;
  scores: {
    captação: number;
    foco: number;
    seo: number;
    // New Hierarchy Scores
    conversion: number;
    experience: number;
    visibility: number;
    structure: number;
    maturity: "Baixa" | "Média" | "Alta";
    global: number;
  };
  diagnosis: {
    summary: string;
    positives: string[];
    negatives: string[];
    priority: string;
  };
  checks: {
    hasWhatsApp: boolean;
    hasForm: boolean;
    externalLinksCount: number;
    socialLinks: string[];
    hasTitle: boolean;
    hasMetaDescription: boolean;
    hasCTAKeywords: boolean;
    tracking?: {
      hasGTM: boolean;
      hasGA4: boolean;
      hasGoogleAdsTag: boolean;
      hasMetaPixel: boolean;
      hasHotjar: boolean;
      hasClarity: boolean;
      hasTikTokPixel: boolean;
      hasLinkedInInsight: boolean;
      hasPinterestTag: boolean;
      hasTwitterPixel: boolean;
      hasSnapchatPixel: boolean;
      hasHubspot: boolean;
      hasRDStation: boolean;
      hasSegment: boolean;
      hasMailchimp: boolean;
      hasPlausible: boolean;
      hasMatomo: boolean;
    };
    seoExtras?: {
      hasSchemaOrg: boolean;
      hasOpenGraph: boolean;
      hasSitemapLinkTag: boolean;
      hasBlogSignals: boolean;
      hasRobotsMeta: boolean;
      hasHreflang: boolean;
      hasH1: boolean;
      hasMultipleH1: boolean;
      imagesCount: number;
      imagesWithoutAlt: number;
      hasNoindex: boolean;
    };
    tech?: {
      cmsHints: string[];
    };
    conversion?: {
        hasStrongWhatsApp: boolean;
        hasRealForm: boolean;
        ctaKeywordsCount: number;
        offerMap: {
            hasPrice: boolean;
            hasPlan: boolean;
            hasGuarantee: boolean;
            hasTestimonials: boolean;
            hasFaq: boolean;
        };
    };
    contacts?: {
      emails: string[];
      phones: string[];
      whatsappNumbers: string[];
    };
  };
  insights: string[];
  suggestions: {
    id: string;
    title: string;
    why: string;
    how: string;
    scoreImprovement: number;
    recommendedReads?: {
      title: string;
      slug: string;
      matchType: "tag" | "keyword";
    }[];
  }[];
  generatedAt: string;
};

export type AuditErrorResponse = {
  ok: false;
  errorCode: "FETCH_FAILED" | "TIMEOUT" | "BLOCKED_URL" | "INVALID_URL";
  message: string;
  details?: {
    status?: number;
  };
};

export interface AdminDiagnosticsListResponse {
  id: number;
  url: string;
  hostname: string;
  createdAt: string | Date | null;
  timestamp: number;
  consent: boolean | null;
  leadStage: string | null;
  opportunity: string | null;
  crmStage?: string | null;
  queueStage?: string | null;
  scores: any;
  technologies: string[];
  contacts: any;
  tracking?: any;
  hasMetaPixel?: boolean;
  hasGoogleAdsTag?: boolean;
  hasSeoBasic?: boolean;
  hasWhatsApp?: boolean;
  hasGTM?: boolean;
  hasGA4?: boolean;
  hasHotjar?: boolean;
  hasClarity?: boolean;
  hasTikTokPixel?: boolean;
  hasLinkedInInsight?: boolean;
  hasPinterestTag?: boolean;
  hasTwitterPixel?: boolean;
  hasSnapchatPixel?: boolean;
  hasHubspot?: boolean;
  hasRDStation?: boolean;
  hasSegment?: boolean;
  hasMailchimp?: boolean;
  hasPlausible?: boolean;
  hasMatomo?: boolean;
  hasSchemaOrg?: boolean;
  hasOpenGraph?: boolean;
  hasSitemapLinkTag?: boolean;
  hasBlogSignals?: boolean;
  hasRobotsMeta?: boolean;
  hasH1?: boolean;
  hasMultipleH1?: boolean;
  imagesCount?: number;
  imagesWithoutAlt?: number;
  hasNoindex?: boolean;
  hasStrongWhatsApp?: boolean;
  hasRealForm?: boolean;
  ctaKeywordsCount?: number;
  offerHasPrice?: boolean;
  offerHasPlan?: boolean;
  offerHasGuarantee?: boolean;
  offerHasTestimonials?: boolean;
  offerHasFaq?: boolean;
}

// Since we can't easily import from schema here without circular deps if schema imports types
// We will rely on the API response structure matching the schema
export interface AdminDiagnosticUpdateRequest {
  leadStage?: string;
  opportunity?: string;
  notes?: string;
  crmStage?: string;
  queueStage?: string;
}
