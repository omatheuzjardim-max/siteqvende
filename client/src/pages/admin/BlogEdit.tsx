import React, { useState, useEffect, useMemo } from "react";
import { useRoute, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import AdminLayout from "@/layouts/AdminLayout";
import { BlogPost } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { BlogPostPreview } from "@/components/blog/BlogPostPreview";
import { Loader2, Save, ArrowLeft, CheckCircle, AlertTriangle, Globe, Image as ImageIcon, RefreshCcw, Wand2, Trash2 } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import {
  BLOG_CATEGORIES,
  BLOG_POST_STATUSES,
  QUALITY_SCORE_THRESHOLDS,
  READING_TIME_WORDS_PER_MINUTE,
  SEO_META_LIMITS,
  GSC_INDEXATION_STATUSES,
} from "@shared/constants";

type QualityCheck = {
  id: string;
  label: string;
  status: "pass" | "warn" | "fail";
  message: string;
  points: number;
  maxPoints: number;
  source?: string;
};

type QualityField = {
  id: string;
  label: string;
  score: number;
  maxScore: number;
  status: "pass" | "warn" | "fail";
  checks: QualityCheck[];
};

type PostQuality = {
  version: 1;
  computedAt: string;
  focusKeyphrase: string;
  focusKeyphraseSource: string;
  scores: { final: number; seo: number; readability: number; editorial?: number; depth?: number };
  fieldScores: Record<string, QualityField>;
  blockers: string[];
  warnings: string[];
  recommendations: string[];
};

type GscTracking = {
  indexationStatus: string;
  lastCheckedAt: string | null;
  impressions28d: number | null;
  clicks28d: number | null;
  ctr28d: number | null;
  avgPosition28d: number | null;
  notes: string;
};

type FixImageDebugPayload = {
  briefSource?: string | null;
  targetTag?: string | null;
  subject?: string | null;
  searchTerms?: string[];
  serperDiscardSummary?: {
    attempts?: number;
    totals?: Record<string, number>;
    topDiscardReasons?: Array<{ reason: string; count: number }>;
  };
  queriesTried?: Array<{
    primaryTerm: string;
    rotatedTerms: string[];
    serperAttempts?: Array<any>;
    unsplashAttempted?: boolean;
    unsplashMatched?: boolean;
  }>;
};

function getScoreVisual(score: number) {
  if (score >= QUALITY_SCORE_THRESHOLDS.goodFrom) {
    return {
      badgeClass: "bg-green-600 text-white border-green-700",
      panelClass: "border-green-200 bg-green-50 text-green-800",
      label: score >= QUALITY_SCORE_THRESHOLDS.excellentFrom ? "Excelente" : "Bom",
    };
  }
  if (score >= QUALITY_SCORE_THRESHOLDS.criticalBelow) {
    return {
      badgeClass: "bg-yellow-500 text-white border-yellow-600",
      panelClass: "border-yellow-200 bg-yellow-50 text-yellow-800",
      label: "Ajustar",
    };
  }
  return {
    badgeClass: "bg-red-600 text-white border-red-700",
    panelClass: "border-red-200 bg-red-50 text-red-800",
    label: "Crítico",
  };
}

function FieldQualityHint({
  field,
  actionMap,
}: {
  field?: QualityField;
  actionMap?: Record<string, string>;
}) {
  if (!field) {
    return (
      <div className="rounded border p-2 text-xs border-slate-200 bg-slate-50 text-slate-600">
        <div className="flex items-center justify-between gap-2">
          <span className="font-semibold">Diagnóstico</span>
          <span className="font-mono">--/100</span>
        </div>
        <div className="mt-1">Sem avaliação deste campo ainda (aguardando recálculo).</div>
      </div>
    );
  }

  const firstFail = field.checks.find((c) => c.status === "fail");
  const firstWarn = field.checks.find((c) => c.status === "warn");
  const primary = firstFail || firstWarn || field.checks.find((c) => c.status === "pass");
  const level = firstFail ? "fail" : firstWarn ? "warn" : "pass";
  const action = actionMap?.[field.id];
  const normalizedScore = Math.round((field.score / Math.max(1, field.maxScore)) * 100);
  const { panelClass, badgeClass, label } = getScoreVisual(normalizedScore);

  return (
    <div className={`rounded border p-2 text-xs ${panelClass}`}>
      <div className="flex items-center justify-between gap-2">
        <span className="font-semibold">{field.label}</span>
        <div className="flex items-center gap-2">
          <span className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-bold ${badgeClass}`}>
            {normalizedScore}/100
          </span>
          <span className="font-medium opacity-80">{label}</span>
        </div>
      </div>
      <div className="mt-1 text-[11px] opacity-80">Pontos internos: {field.score}/{field.maxScore}</div>
      {primary && <div className="mt-1">{primary.message}</div>}
      {action && (level === "warn" || level === "fail") && (
        <div className="mt-1"><strong>Ação:</strong> {action}</div>
      )}
    </div>
  );
}

export default function BlogEdit() {
  const [match, params] = useRoute("/admin/blog/:id");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isNew = params?.id === "new";
  const id = params?.id && !isNew ? parseInt(params.id) : null;

  const [formData, setFormData] = useState<Partial<BlogPost>>({
    title: "",
    slug: "",
    category: BLOG_CATEGORIES[0]?.id || "Geral",
    content: "",
    excerpt: "",
    metaTitle: "",
    metaDescription: "",
    coverImage: "",
    coverImageAlt: "",
    author: "",
    authorRole: "",
    status: "draft",
    internalLinks: []
  });

  const [internalLinksInput, setInternalLinksInput] = useState("");
  type SeoValidationDebug = {
    headingsDetected?: string[];
    intents?: {
      usageOrCaution?: boolean;
      pitfalls?: boolean;
    };
    missingIntents?: string[];
    acceptedHeadingExamples?: {
      usageOrCaution?: string[];
      pitfalls?: string[];
    };
  };
  const [seoValidation, setSeoValidation] = useState<{
    errors: string[];
    warnings: string[];
    debug?: SeoValidationDebug | null;
  } | null>(null);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [persistedPostQuality, setPersistedPostQuality] = useState<PostQuality | null>(null);
  const [livePostQuality, setLivePostQuality] = useState<PostQuality | null>(null);
  const [qualityPreviewLoading, setQualityPreviewLoading] = useState(false);
  const [imageDebugDialogOpen, setImageDebugDialogOpen] = useState(false);
  const [imageDebugPayload, setImageDebugPayload] = useState<FixImageDebugPayload | null>(null);
  const [imageDebugMessage, setImageDebugMessage] = useState<string>("");

  const extractPostQuality = (seoParams: any): PostQuality | null => {
    let seo = seoParams;
    if (typeof seo === "string") {
      try { seo = JSON.parse(seo); } catch { seo = null; }
    }
    if (seo && typeof seo === "object" && seo.postQuality && typeof seo.postQuality === "object") {
      return seo.postQuality as PostQuality;
    }
    return null;
  };

  const parseSeoParamsForForm = (seoParams: any): Record<string, any> => {
    let seo = seoParams;
    if (typeof seo === "string") {
      try { seo = JSON.parse(seo); } catch { seo = {}; }
    }
    if (!seo || typeof seo !== "object") return {};
    return seo as Record<string, any>;
  };

  const updateSeoParam = (key: string, value: string) => {
    setFormData((prev) => {
      const nextSeo = { ...parseSeoParamsForForm(prev.seoParams) };
      const trimmed = String(value ?? "").trim();
      if (!trimmed) {
        delete nextSeo[key];
      } else {
        nextSeo[key] = trimmed;
      }
      return { ...prev, seoParams: nextSeo };
    });
  };

  const updateGscTrackingField = (key: keyof GscTracking, value: any) => {
    setFormData((prev) => {
      const nextSeo = { ...parseSeoParamsForForm(prev.seoParams) };
      const currentGsc = (nextSeo.gsc && typeof nextSeo.gsc === "object") ? { ...nextSeo.gsc } : {};
      currentGsc[key] = value;
      nextSeo.gsc = currentGsc;
      return { ...prev, seoParams: nextSeo };
    });
  };

  const toDatetimeLocalValue = (iso: string | null) => {
    if (!iso) return "";
    const date = new Date(iso);
    if (Number.isNaN(date.getTime())) return "";
    const pad = (n: number) => String(n).padStart(2, "0");
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
  };


  const fieldActionMap: Record<string, string> = {
    title: "Ajuste o H1 para refletir claramente o tema principal e incluir o termo foco.",
    metaTitle: "Ajuste tamanho e inclua o termo foco mais cedo no título.",
    metaDescription: `Ajuste tamanho (${SEO_META_LIMITS.descriptionMin}-${SEO_META_LIMITS.descriptionMax}) e inclua termo foco com uma chamada de ação clara.`,
    slug: "Use slug curto, limpo, com hífens e alinhado ao tema principal.",
    canonicalPath: "Defina o canonical no formato /blog/seu-slug e mantenha coerência com o slug.",
    excerpt: "Crie um resumo específico (120-220 chars), sem copiar a meta description.",
    content: "Corrija headings/seções obrigatórias e garanta cobertura do tema + CTA.",
    internalLinks: "Adicione links internos reais e aplique-os no HTML do conteúdo.",
    coverImage: "Revise a imagem e gere uma capa mais relevante (sem placeholder).",
    coverImageAlt: "Defina um ALT descritivo da capa com o tema foco do post (sem keyword stuffing).",
    readability: "Quebre parágrafos e frases longas; melhore listas e conectivos.",
    editorialNaturalness: "Varie subtítulos, remova aberturas genéricas e adicione exemplos práticos/técnicos.",
    editorialDepth: "Encorpe seções com explicações operacionais, exemplos concretos e mais detalhes por etapa.",
  };

  const toCategorySelectValue = (value: string | null | undefined) => {
    const raw = String(value || "").trim();
    if (!raw) return BLOG_CATEGORIES[0]?.id || "conversao";
    const byId = BLOG_CATEGORIES.find((c) => c.id === raw);
    if (byId) return byId.id;
    const byLabel = BLOG_CATEGORIES.find((c) => c.label.toLowerCase() === raw.toLowerCase());
    return byLabel?.id || (BLOG_CATEGORIES[0]?.id || "conversao");
  };

  const categorySelectOptions = (() => {
    const base = BLOG_CATEGORIES.map((c) => ({ id: c.id, label: c.label }));
    const raw = String(formData.category || "").trim();
    if (!raw) return base;
    const known = BLOG_CATEGORIES.some((c) => c.id === raw || c.label.toLowerCase() === raw.toLowerCase());
    if (known) return base;
    return [...base, { id: raw, label: `${raw} (custom)` }];
  })();

  const statusSelectOptions = (() => {
    const base = BLOG_POST_STATUSES.map((s) => ({ id: s.id, label: s.label }));
    const raw = String(formData.status || "").trim();
    if (!raw) return base;
    const known = base.some((s) => s.id === raw);
    if (known) return base;
    return [...base, { id: raw, label: `${raw} (custom)` }];
  })();

  const currentQuality = livePostQuality || persistedPostQuality;
  const seoParamsForForm = useMemo(() => parseSeoParamsForForm(formData.seoParams), [formData.seoParams]);
  const gscForForm = useMemo<GscTracking>(() => {
    const gsc = (seoParamsForForm.gsc && typeof seoParamsForForm.gsc === "object") ? seoParamsForForm.gsc : {};
    const toNumber = (v: any) => {
      if (v === "" || v === null || v === undefined) return null;
      const n = Number(v);
      return Number.isFinite(n) ? n : null;
    };
    return {
      indexationStatus: typeof gsc.indexationStatus === "string" ? gsc.indexationStatus : "unknown",
      lastCheckedAt: typeof gsc.lastCheckedAt === "string" ? gsc.lastCheckedAt : null,
      impressions28d: toNumber(gsc.impressions28d),
      clicks28d: toNumber(gsc.clicks28d),
      ctr28d: toNumber(gsc.ctr28d),
      avgPosition28d: toNumber(gsc.avgPosition28d),
      notes: typeof gsc.notes === "string" ? gsc.notes : "",
    };
  }, [seoParamsForForm]);
  const seoDebugJson = useMemo(() => {
    const seo = { ...seoParamsForForm };
    delete (seo as any).postQuality;
    try {
      return JSON.stringify(seo, null, 2);
    } catch {
      return "{}";
    }
  }, [seoParamsForForm]);
  const previewPayload = useMemo(() => {
    const internalLinks = internalLinksInput
      .split(",")
      .map((s) => s.trim())
      .filter((s) => s.length > 0);
    const seoParams = (() => {
      let seo: any = parseSeoParamsForForm(formData.seoParams);
      const { postQuality: _pq, ...rest } = seo;
      if (!rest.focusKeyphraseOverride && persistedPostQuality?.focusKeyphrase) {
        rest.focusKeyphraseOverride = persistedPostQuality.focusKeyphrase;
      }
      return rest;
    })();
    return {
      title: formData.title || "",
      slug: formData.slug || "",
      category: formData.category || "",
      content: formData.content || "",
      excerpt: formData.excerpt || "",
      metaTitle: formData.metaTitle || "",
      metaDescription: formData.metaDescription || "",
      coverImage: formData.coverImage || "",
      coverImageAlt: (formData as any).coverImageAlt || "",
      canonicalPath: (formData as any).canonicalPath || "",
      internalLinks,
      seoParams,
    };
  }, [
    formData.title,
    formData.slug,
    formData.category,
    formData.content,
    formData.excerpt,
    formData.metaTitle,
    formData.metaDescription,
    formData.coverImage,
    (formData as any).coverImageAlt,
    (formData as any).canonicalPath,
    formData.seoParams,
    persistedPostQuality?.focusKeyphrase,
    internalLinksInput,
  ]);

  // Fetch post data if editing
  const { data: post, isLoading: isLoadingPost } = useQuery<BlogPost>({
    queryKey: [`/api/admin/blog/posts/${id}`],
    enabled: !!id,
  });

  useEffect(() => {
    if (post) {
      setFormData({
        ...post,
        // Ensure fields are not null
        metaTitle: post.metaTitle || "",
        metaDescription: post.metaDescription || "",
        excerpt: post.excerpt || "",
        coverImage: post.coverImage || "",
        coverImageAlt: (post as any).coverImageAlt || "",
        category: post.category || BLOG_CATEGORIES[0]?.id || "conversao",
        internalLinks: Array.isArray(post.internalLinks)
          ? post.internalLinks
          : (typeof post.internalLinks === "string"
              ? (() => {
                  try { const parsed = JSON.parse(post.internalLinks as any); return Array.isArray(parsed) ? parsed : []; }
                  catch { return []; }
                })()
              : [])
      });
      // Convert internalLinks array to string for input
      const linksArray = Array.isArray(post.internalLinks)
        ? (post.internalLinks as string[])
        : (typeof post.internalLinks === "string"
            ? (() => {
                try { const parsed = JSON.parse(post.internalLinks as any); return Array.isArray(parsed) ? parsed : []; }
                catch { return []; }
              })()
            : []);
      setInternalLinksInput(linksArray.join(", "));
      const loadedQuality = extractPostQuality(post.seoParams);
      setPersistedPostQuality(loadedQuality);
      setLivePostQuality(null);
      
      // Load validation errors if present in seoParams
      let seo = post.seoParams as any;

      // Safety check: if seoParams comes as a string, parse it
      if (typeof seo === 'string') {
        try {
            seo = JSON.parse(seo);
        } catch (e) {
            console.error("Failed to parse seoParams", e);
            seo = {};
        }
      }

      if (seo?.validationErrors && Array.isArray(seo.validationErrors) && seo.validationErrors.length > 0) {
        setSeoValidation({
          errors: seo.validationErrors,
          warnings: Array.isArray(seo?.validationWarnings) ? seo.validationWarnings : [],
          debug: seo?.validationDebug && typeof seo.validationDebug === "object" ? seo.validationDebug : null,
        });
      } else if (post.status === 'review') {
         // Fallback if status is review but no explicit errors found
         setSeoValidation({
            errors: ["O post foi marcado para revisão, mas nenhum erro específico foi registrado nos metadados."],
            warnings: Array.isArray(seo?.validationWarnings) ? seo.validationWarnings : [],
            debug: seo?.validationDebug && typeof seo.validationDebug === "object" ? seo.validationDebug : null,
         });
      } else if (Array.isArray(seo?.validationWarnings) && seo.validationWarnings.length > 0) {
        setSeoValidation({
          errors: [],
          warnings: seo.validationWarnings,
          debug: seo?.validationDebug && typeof seo.validationDebug === "object" ? seo.validationDebug : null,
        });
      } else {
        setSeoValidation(null);
      }
    }
  }, [post]);

  // Handle Input Change
  const handleChange = (field: keyof BlogPost, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  // Auto-generate slug from title if new or slug is empty
  useEffect(() => {
    if ((isNew || !formData.slug) && formData.title) {
      const slug = formData.title
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      handleChange("slug", slug);
    }
  }, [formData.title, isNew]);

  // Live post-quality preview (Yoast-like) with debounce, using backend evaluator as single source of truth.
  useEffect(() => {
    const hasSomeData =
      !!String(previewPayload.title || "").trim() ||
      !!String(previewPayload.content || "").trim() ||
      !!String(previewPayload.metaTitle || "").trim() ||
      !!String((previewPayload as any).coverImageAlt || "").trim();
    if (!hasSomeData) return;

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        setQualityPreviewLoading(true);
        const res = await fetch("/api/admin/blog/posts/quality-preview", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          credentials: "same-origin",
          body: JSON.stringify(previewPayload),
          signal: controller.signal,
        });
        const data = await res.json();
        if (!res.ok) return;
        if (data?.quality) setLivePostQuality(data.quality);
      } catch (err: any) {
        if (err?.name !== "AbortError") {
          console.error("Post quality preview error:", err);
        }
      } finally {
        if (!controller.signal.aborted) setQualityPreviewLoading(false);
      }
    }, 500);

    return () => {
      controller.abort();
      clearTimeout(timer);
    };
  }, [previewPayload, isNew]);

  // Mutation for Saving
  const saveMutation = useMutation({
    mutationFn: async (data: Partial<BlogPost>) => {
      // Parse internal links
      const internalLinks = internalLinksInput
        .split(",")
        .map(s => s.trim())
        .filter(s => s.length > 0);
      
      const payload = {
        ...data,
        internalLinks: internalLinks
      };

      const url = isNew 
        ? "/api/admin/blog/posts" 
        : `/api/admin/blog/posts/${id}`;
      
      const method = isNew ? "POST" : "PATCH";
      
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Failed to save post");
      }
      return res.json();
    },
    onSuccess: (data) => {
      if (data && typeof data === "object") {
        setFormData(prev => ({
          ...prev,
          ...data,
          metaTitle: data.metaTitle || "",
          metaDescription: data.metaDescription || "",
          excerpt: data.excerpt || "",
          coverImage: data.coverImage || "",
          coverImageAlt: (data as any).coverImageAlt || "",
        }));
        if (Array.isArray((data as any).internalLinks)) {
          setInternalLinksInput(((data as any).internalLinks as string[]).join(", "));
        }
        const savedQuality = extractPostQuality((data as any).seoParams);
        setPersistedPostQuality(savedQuality);
        setLivePostQuality(savedQuality);
      }
      toast({
        title: "Sucesso",
        description: "Post salvo com sucesso.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/posts"] });
      if (!isNew && id) {
        queryClient.invalidateQueries({ queryKey: [`/api/admin/blog/posts/${id}`] });
      }
      if (isNew) {
        setLocation(`/admin/blog/${data.id}`);
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Mutation for Publishing (Validation)
  const publishMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/admin/blog/posts/${id}/publish`, {
        method: "POST"
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        // If validation failed, data contains errors/warnings
        if (data.errors) {
          setSeoValidation({
            errors: data.errors,
            warnings: data.warnings || [],
            debug: data.debug || null,
          });
          throw new Error("Validação SEO falhou.");
        }
        throw new Error(data.message || "Falha ao publicar");
      }
      return data;
    },
    onSuccess: (data) => {
      toast({
        title: "Publicado!",
        description: "Post publicado com sucesso.",
      });
      setSeoValidation(null);
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/posts"] });
      queryClient.invalidateQueries({ queryKey: [`/api/admin/blog/posts/${id}`] });
      
      if (data.warnings && data.warnings.length > 0) {
        setSeoValidation({ errors: [], warnings: data.warnings, debug: null });
      }
      if (data?.post) {
        const publishedQuality = extractPostQuality(data.post.seoParams);
        setPersistedPostQuality(publishedQuality);
        setLivePostQuality(publishedQuality);
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Erro na Publicação",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const fixImageMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/admin/blog/posts/${id}/fix-image`, { method: "POST" });
      const raw = await res.text();
      let data: any = {};
      try { data = raw ? JSON.parse(raw) : {}; } catch { data = { message: raw || "Falha ao corrigir imagem" }; }
      if (!res.ok) {
        const err: any = new Error(data.message || "Falha ao corrigir imagem");
        err.status = res.status;
        err.imageDebug = data?.imageDebug || null;
        throw err;
      }
      return data;
    },
    onSuccess: (data) => {
      if (data?.post) {
        setFormData(prev => ({
          ...prev,
          coverImage: data.post.coverImage || prev.coverImage || "",
          coverImageAlt: (data.post as any).coverImageAlt || prev.coverImageAlt || "",
          seoParams: data.post.seoParams ?? prev.seoParams,
        }));
        const imageQuality = extractPostQuality(data.post.seoParams);
        setPersistedPostQuality(imageQuality);
        setLivePostQuality(imageQuality);
      }
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/posts"] });
      queryClient.invalidateQueries({ queryKey: [`/api/admin/blog/posts/${id}`] });
      toast({
        title: "Imagem processada",
        description: data?.message || "Imagem atualizada.",
      });
    },
    onError: (error: any) => {
      if (error?.status === 422 && error?.imageDebug) {
        setImageDebugPayload(error.imageDebug as FixImageDebugPayload);
        setImageDebugMessage(error.message || "Não foi possível encontrar imagem relevante.");
        setImageDebugDialogOpen(true);
      }
      toast({
        title: "Erro ao corrigir imagem",
        description: error?.message || "Falha ao corrigir imagem.",
        variant: "destructive",
      });
    }
  });

  const fixSeoScoreMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/admin/blog/posts/${id}/fix-seo-score`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Falha ao revisar SEO por score");
      return data;
    },
    onSuccess: (data) => {
      if (data?.post) {
        setFormData(prev => ({
          ...prev,
          ...data.post,
          metaTitle: data.post.metaTitle || "",
          metaDescription: data.post.metaDescription || "",
          excerpt: data.post.excerpt || "",
          coverImage: data.post.coverImage || "",
          coverImageAlt: data.post.coverImageAlt || "",
        }));
        if (Array.isArray(data.post.internalLinks)) {
          setInternalLinksInput((data.post.internalLinks as string[]).join(", "));
        }
        const q = extractPostQuality(data.post.seoParams);
        setPersistedPostQuality(q);
        setLivePostQuality(q);
      }
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/posts"] });
      queryClient.invalidateQueries({ queryKey: [`/api/admin/blog/posts/${id}`] });
      toast({
        title: data?.skipped ? "Sem correções por score" : "Revisão SEO por score concluída",
        description: data?.message || "Processo concluído.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro na revisão por score",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  const saveGscMutation = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error("Post inválido");
      const payload = {
        indexationStatus: gscForForm.indexationStatus || "unknown",
        lastCheckedAt: gscForForm.lastCheckedAt || null,
        impressions28d: gscForForm.impressions28d,
        clicks28d: gscForForm.clicks28d,
        ctr28d: gscForForm.ctr28d,
        avgPosition28d: gscForForm.avgPosition28d,
        notes: gscForForm.notes || "",
      };
      const res = await fetch(`/api/admin/blog/posts/${id}/gsc`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Falha ao salvar dados de indexação");
      return data;
    },
    onSuccess: (data) => {
      if (data?.post) {
        setFormData((prev) => ({
          ...prev,
          seoParams: data.post.seoParams ?? prev.seoParams,
        }));
        const q = extractPostQuality(data.post.seoParams);
        setPersistedPostQuality(q);
        setLivePostQuality(q);
      }
      queryClient.invalidateQueries({ queryKey: [`/api/admin/blog/posts/${id}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/seo/blog"] });
      toast({
        title: "SEO Conectado atualizado",
        description: data?.message || "Dados de indexação/performance salvos.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao salvar SEO Conectado",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const fetchGoogleGscMutation = useMutation({
    mutationFn: async () => {
      if (!id) throw new Error("Post inválido");
      const res = await fetch(`/api/admin/blog/posts/${id}/gsc/fetch-google`, {
        method: "POST",
        credentials: "include",
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Falha ao buscar dados no Google");
      return data;
    },
    onSuccess: (data) => {
      if (data?.post) {
        setFormData((prev) => ({
          ...prev,
          seoParams: data.post.seoParams ?? prev.seoParams,
        }));
        const q = extractPostQuality(data.post.seoParams);
        setPersistedPostQuality(q);
        setLivePostQuality(q);
      }
      queryClient.invalidateQueries({ queryKey: [`/api/admin/blog/posts/${id}`] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/seo/blog"] });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/seo/inventory"] });
      toast({
        title: "Dados do Google sincronizados",
        description: data?.message || "Métricas do Search Console atualizadas.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao buscar no Google",
        description: error.message,
        variant: "destructive",
      });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/admin/blog/posts/${id}`, { method: "DELETE" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Falha ao excluir post");
      return data;
    },
    onSuccess: (data) => {
      setDeleteDialogOpen(false);
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/posts"] });
      toast({
        title: "Post excluído",
        description: data?.message || "Post removido com sucesso.",
      });
      setLocation("/admin/blog");
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao excluir post",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  if (isLoadingPost) {
    return (
      <AdminLayout>
        <div className="flex justify-center items-center h-full">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <Dialog open={imageDebugDialogOpen} onOpenChange={setImageDebugDialogOpen}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>Diagnóstico da busca de imagem (IA)</DialogTitle>
            <DialogDescription>
              {imageDebugMessage || "O backend não encontrou imagem relevante no Google (Serper) para este post."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-3 text-sm">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <div className="rounded border p-2 bg-slate-50">
                <div className="text-xs text-slate-500">briefSource</div>
                <div className="font-mono break-all">{imageDebugPayload?.briefSource || "-"}</div>
              </div>
              <div className="rounded border p-2 bg-slate-50">
                <div className="text-xs text-slate-500">targetTag</div>
                <div className="font-mono break-all">{imageDebugPayload?.targetTag || "-"}</div>
              </div>
              <div className="rounded border p-2 bg-slate-50 md:col-span-2">
                <div className="text-xs text-slate-500">subject</div>
                <div className="font-mono break-all">{imageDebugPayload?.subject || "-"}</div>
              </div>
              <div className="rounded border p-2 bg-slate-50 md:col-span-2">
                <div className="text-xs text-slate-500">searchTerms</div>
                <div className="font-mono break-all">
                  {Array.isArray(imageDebugPayload?.searchTerms) && imageDebugPayload!.searchTerms!.length > 0
                    ? imageDebugPayload!.searchTerms!.join(" | ")
                    : "-"}
                </div>
              </div>
            </div>

            {!!imageDebugPayload?.serperDiscardSummary && (
              <div className="rounded border p-3 bg-amber-50 border-amber-200">
                <div className="font-semibold text-amber-900 mb-1">Resumo de descartes (Serper)</div>
                <div className="text-xs text-amber-900/80">
                  Tentativas: {imageDebugPayload.serperDiscardSummary.attempts ?? 0}
                </div>
                <pre className="mt-2 text-xs whitespace-pre-wrap break-words font-mono">
{JSON.stringify(imageDebugPayload.serperDiscardSummary, null, 2)}
                </pre>
              </div>
            )}

            <div className="rounded border p-3 bg-slate-50">
              <div className="font-semibold mb-1">Queries tentadas</div>
              <pre className="text-xs whitespace-pre-wrap break-words font-mono max-h-72 overflow-auto">
{JSON.stringify(imageDebugPayload?.queriesTried || [], null, 2)}
              </pre>
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setImageDebugDialogOpen(false)}>Fechar</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={deleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir Post</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir este post? Esta ação remove o registro no banco e não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setDeleteDialogOpen(false)}>
              Cancelar
            </Button>
            <Button
              variant="destructive"
              onClick={() => deleteMutation.mutate()}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
              Excluir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className="flex flex-col h-[calc(100vh-100px)]">
        {/* Header */}
        <div className="flex justify-between items-start mb-8">
          <div className="flex flex-col gap-2">
            <Button variant="ghost" className="pl-0 w-fit hover:bg-transparent hover:text-blue-600" onClick={() => setLocation("/admin/blog")}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Voltar para lista
            </Button>
            <div>
              <h1 className="text-3xl font-bold text-slate-900">
                {isNew ? "Novo Post" : "Editar Post"}
              </h1>
              <p className="text-slate-500 mt-2 text-sm font-mono bg-slate-100 px-2 py-1 rounded w-fit">
                {formData.slug ? `/blog/${formData.slug}` : "Rascunho sem slug"}
              </p>
            </div>
          </div>
          <div className="flex gap-2 mt-8">
            {!isNew && (
              <Button
                variant="outline"
                onClick={() => fixSeoScoreMutation.mutate()}
                disabled={fixSeoScoreMutation.isPending}
                className="bg-white"
              >
                {fixSeoScoreMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Wand2 className="mr-2 h-4 w-4" />}
                Corrigir SEO (Score)
              </Button>
            )}
            {!isNew && (
              <Button
                variant="outline"
                onClick={() => fixImageMutation.mutate()}
                disabled={fixImageMutation.isPending}
                className="bg-white"
              >
                {fixImageMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImageIcon className="mr-2 h-4 w-4" />}
                Corrigir Imagem (IA)
              </Button>
            )}
            <Button 
              variant="outline" 
              onClick={() => saveMutation.mutate(formData)}
              disabled={saveMutation.isPending}
              className="bg-white"
            >
              {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <Save className="mr-2 h-4 w-4" />
              Salvar Rascunho
            </Button>
            
            {!isNew && (
              <Button 
                onClick={() => publishMutation.mutate()}
                disabled={publishMutation.isPending}
                className={formData.status === 'published' ? "bg-green-600 hover:bg-green-700" : ""}
              >
                {publishMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {formData.status === 'published' ? (
                  <>
                    <CheckCircle className="mr-2 h-4 w-4" /> Publicado
                  </>
                ) : (
                  <>
                    <Globe className="mr-2 h-4 w-4" /> Publicar
                  </>
                )}
              </Button>
            )}
            {!isNew && (
              <Button
                variant="destructive"
                onClick={() => setDeleteDialogOpen(true)}
                disabled={deleteMutation.isPending}
              >
                {deleteMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Trash2 className="mr-2 h-4 w-4" />}
                Excluir
              </Button>
            )}
          </div>
        </div>

        {currentQuality && (
          <div className="mb-4 sticky top-0 z-10">
            <div className="rounded-lg border bg-white/95 backdrop-blur p-3 shadow-sm">
              <div className="flex flex-wrap items-center gap-2 justify-between">
                <div className="flex items-center gap-2">
                  <span className="text-sm font-semibold">Nota SEO Editorial</span>
                  <span className={`inline-flex items-center rounded-md border px-3 py-1 text-sm font-bold ${getScoreVisual(currentQuality.scores.final).badgeClass}`}>
                    {currentQuality.scores.final}/100
                  </span>
                  <span className="text-xs font-medium text-slate-600">{getScoreVisual(currentQuality.scores.final).label}</span>
                  {qualityPreviewLoading && (
                    <span className="text-xs text-muted-foreground flex items-center gap-1">
                      <Loader2 className="h-3 w-3 animate-spin" /> recalculando...
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span className={`inline-flex items-center rounded-md border px-2 py-1 font-semibold ${getScoreVisual(currentQuality.scores.seo).badgeClass}`}>
                    SEO {currentQuality.scores.seo}/100
                  </span>
                  <span className={`inline-flex items-center rounded-md border px-2 py-1 font-semibold ${getScoreVisual(currentQuality.scores.editorial ?? 0).badgeClass}`}>
                    Naturalidade {(currentQuality.scores.editorial ?? 0)}/100
                  </span>
                  <span className={`inline-flex items-center rounded-md border px-2 py-1 font-semibold ${getScoreVisual(currentQuality.scores.depth ?? 0).badgeClass}`}>
                    Profundidade {(currentQuality.scores.depth ?? 0)}/100
                  </span>
                  <span className={`inline-flex items-center rounded-md border px-2 py-1 font-semibold ${getScoreVisual(currentQuality.scores.readability).badgeClass}`}>
                    Legibilidade {currentQuality.scores.readability}/100
                  </span>
                  <Badge variant="outline">Termo foco: {currentQuality.focusKeyphrase}</Badge>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Validation Feedback */}
        {seoValidation && (
          <div className="mb-6 space-y-2">
            {seoValidation.errors.length > 0 && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Erros de Validação (Impedem publicação)</AlertTitle>
                <AlertDescription>
                  <ul className="list-disc pl-5">
                    {seoValidation.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
            {seoValidation.warnings.length > 0 && (
              <Alert className="border-yellow-500 text-yellow-700 bg-yellow-50">
                <AlertTriangle className="h-4 w-4 text-yellow-600" />
                <AlertTitle className="text-yellow-800">Avisos de Melhoria</AlertTitle>
                <AlertDescription>
                  <ul className="list-disc pl-5">
                    {seoValidation.warnings.map((warn, i) => (
                      <li key={i}>{warn}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
            {seoValidation.debug && (
              <Alert className="border-slate-300 bg-slate-50 text-slate-800">
                <AlertTriangle className="h-4 w-4 text-slate-600" />
                <AlertTitle className="text-slate-900">Debug de Intenções SEO (Gate)</AlertTitle>
                <AlertDescription>
                  <div className="space-y-3 text-xs">
                    <div>
                      <div className="font-semibold mb-1">Intenções detectadas</div>
                      <div className="flex flex-wrap gap-2">
                        <Badge variant={seoValidation.debug.intents?.usageOrCaution ? "default" : "outline"}>
                          Contexto de uso: {seoValidation.debug.intents?.usageOrCaution ? "OK" : "Faltando"}
                        </Badge>
                        <Badge variant={seoValidation.debug.intents?.pitfalls ? "default" : "outline"}>
                          Erros/armadilhas: {seoValidation.debug.intents?.pitfalls ? "OK" : "Faltando"}
                        </Badge>
                      </div>
                    </div>

                    {Array.isArray(seoValidation.debug.missingIntents) && seoValidation.debug.missingIntents.length > 0 && (
                      <div>
                        <div className="font-semibold mb-1">Intenções faltantes</div>
                        <ul className="list-disc pl-5">
                          {seoValidation.debug.missingIntents.map((item, idx) => (
                            <li key={`missing-${idx}`}>{item}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    {Array.isArray(seoValidation.debug.headingsDetected) && seoValidation.debug.headingsDetected.length > 0 && (
                      <div>
                        <div className="font-semibold mb-1">Headings detectados (h2/h3)</div>
                        <ul className="list-disc pl-5 max-h-40 overflow-auto">
                          {seoValidation.debug.headingsDetected.map((h, idx) => (
                            <li key={`heading-${idx}`}>{h}</li>
                          ))}
                        </ul>
                      </div>
                    )}

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div>
                        <div className="font-semibold mb-1">Exemplos aceitos (contexto de uso)</div>
                        <ul className="list-disc pl-5">
                          {(seoValidation.debug.acceptedHeadingExamples?.usageOrCaution || []).map((h, idx) => (
                            <li key={`usage-example-${idx}`}>{h}</li>
                          ))}
                        </ul>
                      </div>
                      <div>
                        <div className="font-semibold mb-1">Exemplos aceitos (erros/armadilhas)</div>
                        <ul className="list-disc pl-5">
                          {(seoValidation.debug.acceptedHeadingExamples?.pitfalls || []).map((h, idx) => (
                            <li key={`pitfall-example-${idx}`}>{h}</li>
                          ))}
                        </ul>
                      </div>
                    </div>
                  </div>
                </AlertDescription>
              </Alert>
            )}
          </div>
        )}

        {/* Main Content */}
        <Tabs defaultValue="edit" className="flex-1 flex flex-col">
          <TabsList className="bg-white border p-1 h-auto grid grid-cols-2 w-[300px] mb-4">
            <TabsTrigger 
              value="edit"
              className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700"
            >
              Edição
            </TabsTrigger>
            <TabsTrigger 
              value="preview"
              className="data-[state=active]:bg-purple-50 data-[state=active]:text-purple-700"
            >
              Preview
            </TabsTrigger>
          </TabsList>
          
          <TabsContent value="edit" className="flex-1 overflow-auto py-4">
            <div className="grid grid-cols-3 gap-6">
              <div className="col-span-2 space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Conteúdo Principal</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Título (H1)</Label>
                      <Input 
                        value={formData.title ?? ""} 
                        onChange={(e) => handleChange("title", e.target.value)}
                        placeholder="Título do artigo..."
                      />
                      <FieldQualityHint field={currentQuality?.fieldScores?.title} actionMap={fieldActionMap} />
                    </div>
                    
                    <div className="space-y-2">
                      <Label>Conteúdo (HTML)</Label>
                      <Textarea 
                        className="min-h-[500px] font-mono text-sm"
                        value={formData.content ?? ""}
                        onChange={(e) => handleChange("content", e.target.value)}
                        placeholder="<p>Escreva seu conteúdo aqui...</p>"
                      />
                      <p className="text-xs text-muted-foreground">
                        Dica: Use tags HTML (h2, h3, p, ul, li) para estruturar o conteúdo.
                      </p>
                      <FieldQualityHint field={currentQuality?.fieldScores?.content} actionMap={fieldActionMap} />
                      <FieldQualityHint field={currentQuality?.fieldScores?.editorialDepth} actionMap={fieldActionMap} />
                      <FieldQualityHint field={currentQuality?.fieldScores?.editorialNaturalness} actionMap={fieldActionMap} />
                      <FieldQualityHint field={currentQuality?.fieldScores?.readability} actionMap={fieldActionMap} />
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>SEO e Metadados</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Meta Title</Label>
                      <div className="flex gap-2">
                        <Input 
                          value={formData.metaTitle ?? ""} 
                          onChange={(e) => handleChange("metaTitle", e.target.value)}
                          maxLength={SEO_META_LIMITS.titleMax}
                        />
                        <Badge variant={(formData.metaTitle ?? "").length > SEO_META_LIMITS.titleMax ? "destructive" : "secondary"}>
                          {(formData.metaTitle ?? "").length}/{SEO_META_LIMITS.titleMax}
                        </Badge>
                      </div>
                      <FieldQualityHint field={currentQuality?.fieldScores?.metaTitle} actionMap={fieldActionMap} />
                    </div>

                    <div className="space-y-2">
                      <Label>Meta Description</Label>
                      <Textarea 
                        value={formData.metaDescription ?? ""} 
                        onChange={(e) => handleChange("metaDescription", e.target.value)}
                        rows={3}
                      />
                      <div className="flex justify-end">
                         <Badge variant={
                           (((formData.metaDescription ?? "").length < SEO_META_LIMITS.descriptionMin) || ((formData.metaDescription ?? "").length > SEO_META_LIMITS.descriptionMax)) 
                           ? "outline" 
                           : "default"
                         }>
                          {(formData.metaDescription ?? "").length} chars (ideal: {SEO_META_LIMITS.descriptionMin}-{SEO_META_LIMITS.descriptionMax})
                        </Badge>
                      </div>
                      <FieldQualityHint field={currentQuality?.fieldScores?.metaDescription} actionMap={fieldActionMap} />
                    </div>

                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <Label>Tag alvo (SEO / IA)</Label>
                        <Input
                          value={String(seoParamsForForm.targetTag ?? "")}
                          onChange={(e) => updateSeoParam("targetTag", e.target.value)}
                          placeholder="Ex: Google Tag Manager, CRO, SEO Local"
                        />
                        <p className="text-xs text-muted-foreground">
                          Usado como foco temático para score, links internos e geração/correção de imagem.
                        </p>
                      </div>
                      <div className="space-y-2">
                        <Label>Termo foco (override)</Label>
                        <Input
                          value={String(seoParamsForForm.focusKeyphraseOverride ?? "")}
                          onChange={(e) => updateSeoParam("focusKeyphraseOverride", e.target.value)}
                          placeholder="Opcional: força o termo foco da régua"
                        />
                        <p className="text-xs text-muted-foreground">
                          Se vazio, o backend deriva automaticamente via targetTag / título / categoria.
                        </p>
                      </div>
                    </div>

                    {currentQuality && (
                      <div className="rounded border bg-slate-50 p-2 text-xs text-slate-700">
                        <div><strong>Termo foco ativo:</strong> {currentQuality.focusKeyphrase}</div>
                        <div><strong>Origem:</strong> {currentQuality.focusKeyphraseSource}</div>
                      </div>
                    )}
                  </CardContent>
                </Card>
              </div>

              <div className="col-span-1 space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Configurações</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Status</Label>
                      <Select 
                        value={formData.status ?? undefined} 
                        onValueChange={(val) => handleChange("status", val)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {statusSelectOptions.map((status) => (
                            <SelectItem key={status.id} value={status.id}>{status.label}</SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label>Categoria</Label>
                      <Select 
                        value={toCategorySelectValue(formData.category as any)} 
                        onValueChange={(val) => handleChange("category", val)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {categorySelectOptions.map((cat) => (
                            <SelectItem key={cat.id} value={cat.id}>
                              {cat.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label>Slug</Label>
                      <Input 
                        value={formData.slug ?? ""} 
                        onChange={(e) => handleChange("slug", e.target.value)}
                      />
                      <FieldQualityHint field={currentQuality?.fieldScores?.slug} actionMap={fieldActionMap} />
                    </div>

                    <div className="space-y-2">
                      <Label>Imagem de Capa (URL)</Label>
                      <Input 
                        value={formData.coverImage ?? ""} 
                        onChange={(e) => handleChange("coverImage", e.target.value)}
                        placeholder="https://..."
                      />
                      {formData.coverImage && (
                        <div className="aspect-video rounded overflow-hidden mt-2 border">
                          <img src={formData.coverImage || undefined} className="w-full h-full object-cover" />
                        </div>
                      )}
                      <FieldQualityHint field={currentQuality?.fieldScores?.coverImage} actionMap={fieldActionMap} />
                    </div>

                    <div className="space-y-2">
                      <Label>ALT da Imagem de Capa</Label>
                      <Input
                        value={(formData as any).coverImageAlt ?? ""}
                        onChange={(e) => handleChange("coverImageAlt" as any, e.target.value)}
                        placeholder="Descrição objetiva da imagem com contexto do tema"
                      />
                      <FieldQualityHint field={currentQuality?.fieldScores?.coverImageAlt} actionMap={fieldActionMap} />
                    </div>
                    
                    <div className="space-y-2">
                      <Label>Resumo (Excerpt)</Label>
                      <Textarea
                        value={formData.excerpt ?? ""}
                        onChange={(e) => handleChange("excerpt", e.target.value)}
                        rows={3}
                        placeholder="Resumo curto do post para cards/listagens"
                      />
                      <FieldQualityHint field={currentQuality?.fieldScores?.excerpt} actionMap={fieldActionMap} />
                    </div>

                    <div className="space-y-2">
                      <Label>Links Internos (Slugs, sep. vírgula)</Label>
                      <Textarea 
                        value={internalLinksInput} 
                        onChange={(e) => setInternalLinksInput(e.target.value)}
                        placeholder="ex: como-vender-mais, seo-para-iniciantes"
                      />
                      <FieldQualityHint field={currentQuality?.fieldScores?.internalLinks} actionMap={fieldActionMap} />
                    </div>

                    <div className="space-y-2">
                      <Label>Autor</Label>
                      <Input 
                        value={formData.author ?? ""} 
                        onChange={(e) => handleChange("author", e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Cargo do Autor</Label>
                      <Input
                        value={formData.authorRole ?? ""}
                        onChange={(e) => handleChange("authorRole", e.target.value)}
                        placeholder="Ex: Especialista em SEO"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Bio do Autor</Label>
                      <Textarea
                        value={formData.authorBio ?? ""}
                        onChange={(e) => handleChange("authorBio", e.target.value)}
                        rows={3}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Tempo de Leitura</Label>
                      <div className="flex gap-2">
                        <Input
                          value={formData.readingTime ?? ""}
                          onChange={(e) => handleChange("readingTime", e.target.value)}
                          placeholder="Ex: 6 min"
                        />
                        <Button
                          type="button"
                          variant="outline"
                          size="icon"
                          onClick={() => {
                            const text = String(formData.content || "").replace(/<[^>]+>/g, " ").replace(/\s+/g, " ").trim();
                            const minutes = Math.max(1, Math.ceil((text ? text.split(" ").filter(Boolean).length : 0) / READING_TIME_WORDS_PER_MINUTE));
                            handleChange("readingTime", `${minutes} min`);
                          }}
                          title="Recalcular"
                        >
                          <RefreshCcw className="h-4 w-4" />
                        </Button>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>Canonical Path</Label>
                      <Input
                        value={formData.canonicalPath ?? ""}
                        onChange={(e) => handleChange("canonicalPath", e.target.value)}
                        placeholder="/blog/seu-slug"
                      />
                      <FieldQualityHint field={currentQuality?.fieldScores?.canonicalPath} actionMap={fieldActionMap} />
                    </div>

                    <div className="space-y-3 rounded-md border p-3 bg-slate-50/70">
                      <div className="flex items-center justify-between gap-2">
                        <div>
                          <Label className="text-sm font-semibold">SEO Conectado (Google) — acompanhamento manual</Label>
                          <p className="text-xs text-muted-foreground mt-1">
                            Status de indexação e métricas manuais (28 dias) para acompanhamento antes da integração com GSC API.
                          </p>
                        </div>
                        <div className="flex items-center gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => fetchGoogleGscMutation.mutate()}
                            disabled={fetchGoogleGscMutation.isPending || saveGscMutation.isPending || isNew}
                          >
                            {fetchGoogleGscMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Globe className="mr-2 h-4 w-4" />}
                            Buscar do Google
                          </Button>
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={() => saveGscMutation.mutate()}
                            disabled={saveGscMutation.isPending || fetchGoogleGscMutation.isPending || isNew}
                          >
                            {saveGscMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                            Salvar SEO Conectado
                          </Button>
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                        <div className="space-y-2">
                          <Label>Status de indexação</Label>
                          <Select
                            value={gscForForm.indexationStatus || "unknown"}
                            onValueChange={(val) => updateGscTrackingField("indexationStatus", val)}
                          >
                            <SelectTrigger><SelectValue /></SelectTrigger>
                            <SelectContent>
                              {GSC_INDEXATION_STATUSES.map((s) => (
                                <SelectItem key={s.id} value={s.id}>{s.label}</SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        </div>
                        <div className="space-y-2">
                          <Label>Última checagem</Label>
                          <Input
                            type="datetime-local"
                            value={toDatetimeLocalValue(gscForForm.lastCheckedAt)}
                            onChange={(e) => {
                              const v = e.target.value;
                              updateGscTrackingField("lastCheckedAt", v ? new Date(v).toISOString() : null);
                            }}
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                        <div className="space-y-2">
                          <Label>Impressões (28d)</Label>
                          <Input
                            type="number"
                            min={0}
                            value={gscForForm.impressions28d ?? ""}
                            onChange={(e) => updateGscTrackingField("impressions28d", e.target.value === "" ? null : Number(e.target.value))}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Cliques (28d)</Label>
                          <Input
                            type="number"
                            min={0}
                            value={gscForForm.clicks28d ?? ""}
                            onChange={(e) => updateGscTrackingField("clicks28d", e.target.value === "" ? null : Number(e.target.value))}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>CTR % (28d)</Label>
                          <Input
                            type="number"
                            min={0}
                            max={100}
                            step="0.01"
                            value={gscForForm.ctr28d ?? ""}
                            onChange={(e) => updateGscTrackingField("ctr28d", e.target.value === "" ? null : Number(e.target.value))}
                          />
                        </div>
                        <div className="space-y-2">
                          <Label>Posição média (28d)</Label>
                          <Input
                            type="number"
                            min={0}
                            step="0.1"
                            value={gscForForm.avgPosition28d ?? ""}
                            onChange={(e) => updateGscTrackingField("avgPosition28d", e.target.value === "" ? null : Number(e.target.value))}
                          />
                        </div>
                      </div>

                      <div className="space-y-2">
                        <Label>Notas (GSC / cobertura / observações)</Label>
                        <Textarea
                          rows={3}
                          value={gscForForm.notes || ""}
                          onChange={(e) => updateGscTrackingField("notes", e.target.value)}
                          placeholder="Ex.: URL enviada no GSC em 24/02, indexada em 26/02, query principal começando a ganhar impressões."
                        />
                      </div>
                    </div>

                    <div className="space-y-2 text-xs text-muted-foreground border rounded-md p-3 bg-slate-50">
                      <div><strong>Publicado em:</strong> {formData.publishedAt ? new Date(formData.publishedAt as any).toLocaleString() : "-"}</div>
                      <div><strong>Atualizado em:</strong> {formData.updatedAt ? new Date(formData.updatedAt as any).toLocaleString() : "-"}</div>
                      <div><strong>contentJson:</strong> {Array.isArray(formData.contentJson as any) ? `${(formData.contentJson as any[]).length} blocos` : (formData.contentJson ? "JSON" : "-")}</div>
                      <div><strong>TOC:</strong> {Array.isArray(formData.toc as any) ? `${(formData.toc as any[]).length} itens` : (formData.toc ? "JSON" : "-")}</div>
                      <div><strong>relatedPosts:</strong> {Array.isArray(formData.relatedPosts as any) ? `${(formData.relatedPosts as any[]).length} itens` : "-"}</div>
                      <div><strong>sourceRefs:</strong> {Array.isArray(formData.sourceRefs as any) ? `${(formData.sourceRefs as any[]).length} fontes` : "-"}</div>
                    </div>

                    <details className="rounded-md border bg-slate-50">
                      <summary className="cursor-pointer select-none px-3 py-2 text-sm font-medium text-slate-700">
                        Debug técnico (seoParams / auditoria)
                      </summary>
                      <div className="border-t px-3 py-2 space-y-2">
                        <div className="text-xs text-slate-600">
                          Útil para auditar `targetTag`, `imageBrief`, `imageResult`, validações e metadados da IA.
                        </div>
                        <pre className="max-h-64 overflow-auto rounded bg-slate-900 p-3 text-[11px] leading-4 text-slate-100">
{seoDebugJson}
                        </pre>
                      </div>
                    </details>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>
          
          <TabsContent value="preview" className="flex-1 overflow-auto bg-gray-50 border rounded-lg">
             {/* We wrap preview in a container that mimics the site layout width */}
             <div className="w-full h-full bg-white min-h-[800px]">
                <BlogPostPreview post={formData as BlogPost} previewMode={true} />
             </div>
          </TabsContent>
        </Tabs>
      </div>
    </AdminLayout>
  );
}
