import React, { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import AdminLayout from "@/layouts/AdminLayout";
import { BlogPost } from "@shared/schema";
import { useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Separator } from "@/components/ui/separator";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  Activity,
  AlertTriangle,
  Bot,
  Clock,
  Database,
  Edit,
  FileText,
  Loader2,
  Play,
  Plus,
  Search,
  Settings2,
  Trash2,
  Wand2,
  X,
} from "lucide-react";
import { formatDateToBrazilShort } from "@/lib/dateUtils";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { BLOG_CATEGORIES } from "@shared/constants";

type PostQualityLite = {
  scores?: {
    final?: number;
    seo?: number;
    readability?: number;
  };
};

type AutomationSettings = {
  enabled?: boolean;
  intervalMinutes?: number;
  postsPerDay?: number;
  categoriesMode?: "ALL" | "SELECTED";
  selectedCategories?: string[];
  tagsMode?: "ALL" | "SELECTED";
  selectedTags?: Record<string, string[]>;
  sources?: string[];
  timezone?: string;
  activeWindowStart?: number;
  activeWindowEnd?: number;
  postingMode?: "SLOTS" | "INTERVAL";
  intervalMinSeconds?: number;
  intervalMaxSeconds?: number;
  schedulerState?: {
    nextScheduledAt?: string | null;
    lastRunAt?: string | null;
    lastScheduledAt?: string | null;
    categoryIndex?: number;
    tagIndexes?: Record<string, number>;
  } | null;
};

type AutomationRules = {
  pipeline: string[];
  dedup?: unknown;
  seoGate?: unknown;
  systemPrompt?: string;
  scheduler?: {
    intervalMinutes?: number;
    timezone?: string;
    postingMode?: "SLOTS" | "INTERVAL";
    fixedIntervalMinutes?: number;
    intervalMinSeconds?: number;
    intervalMaxSeconds?: number;
  };
  defaults?: Partial<AutomationSettings>;
};

type AutomationRunLite = {
  id: number;
  status: string;
  reason?: string | null;
  startedAt?: string | null;
  finishedAt?: string | null;
  postId?: number | null;
  decisionSnapshot?: any;
};

type AutomationInsights = {
  summary?: {
    total?: number;
    success?: number;
    fail?: number;
    skip?: number;
  };
};

type BlogAuthor = {
  name: string;
  role: string;
  bio?: string;
  avatarUrl?: string;
};

function extractPostQualityScore(post: BlogPost): number | null {
  let seo: any = (post as any).seoParams;
  if (typeof seo === "string") {
    try {
      seo = JSON.parse(seo);
    } catch {
      seo = null;
    }
  }
  const q = seo && typeof seo === "object" ? (seo.postQuality as PostQualityLite | undefined) : undefined;
  const score = q?.scores?.final;
  return Number.isFinite(score) ? Math.max(0, Math.min(100, Number(score))) : null;
}

function scoreVisual(score: number | null) {
  if (score == null) {
    return {
      badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
      label: "Sem nota",
    };
  }
  if (score >= 80) return { badgeClass: "bg-green-50 text-green-700 border-green-200", label: "Bom" };
  if (score >= 60) return { badgeClass: "bg-amber-50 text-amber-700 border-amber-200", label: "Ajustar" };
  return { badgeClass: "bg-red-50 text-red-700 border-red-200", label: "Crítico" };
}

function formatRunStatus(status: string) {
  if (status === "SUCCESS") return "Sucesso";
  if (status === "FAIL") return "Falha";
  if (status === "SKIP") return "Skip";
  return status;
}

export default function BlogList() {
  const [, setLocation] = useLocation();
  const [activeTab, setActiveTab] = useState<"campaign" | "posts">("posts");
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedReviewPost, setSelectedReviewPost] = useState<BlogPost | null>(null);
  const [postToDelete, setPostToDelete] = useState<BlogPost | null>(null);
  const [bulkDeleteDialogOpen, setBulkDeleteDialogOpen] = useState(false);
  const [selectedPostIds, setSelectedPostIds] = useState<number[]>([]);
  const [automationConfig, setAutomationConfig] = useState<AutomationSettings>({});
  const [automationDirty, setAutomationDirty] = useState(false);
  const [newSource, setNewSource] = useState("");
  const [authors, setAuthors] = useState<BlogAuthor[]>([]);
  const { toast } = useToast();
  const queryClient = useQueryClient();

  const { data: posts, isLoading } = useQuery<BlogPost[]>({
    queryKey: ["/api/admin/blog/posts", { query: searchTerm }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (searchTerm) params.append("query", searchTerm);
      const res = await fetch(`/api/admin/blog/posts?${params.toString()}`, { credentials: "include" });
      if (!res.ok) throw new Error("Failed to fetch posts");
      return res.json();
    },
  });

  const { data: automationRules } = useQuery<AutomationRules>({
    queryKey: ["/api/admin/blog/automation/rules"],
    queryFn: async () => {
      const res = await fetch("/api/admin/blog/automation/rules", { credentials: "include" });
      if (!res.ok) throw new Error("Falha ao carregar regras da campanha");
      return res.json();
    },
  });

  const { data: serverAutomationConfig } = useQuery<AutomationSettings | null>({
    queryKey: ["/api/admin/settings/blog_automation"],
    queryFn: async () => {
      const res = await fetch("/api/admin/settings/blog_automation", { credentials: "include" });
      if (!res.ok) throw new Error("Falha ao carregar configuração da campanha");
      return res.json();
    },
  });

  const { data: automationRuns = [] } = useQuery<AutomationRunLite[]>({
    queryKey: ["/api/admin/blog/automation/runs", { limit: 10 }],
    queryFn: async () => {
      const res = await fetch("/api/admin/blog/automation/runs?limit=10", { credentials: "include" });
      if (!res.ok) throw new Error("Falha ao carregar execuções");
      return res.json();
    },
    refetchInterval: activeTab === "campaign" ? 5000 : false,
  });

  const { data: automationInsights } = useQuery<AutomationInsights>({
    queryKey: ["/api/admin/blog/automation/insights", { days: 7 }],
    queryFn: async () => {
      const res = await fetch("/api/admin/blog/automation/insights?days=7", { credentials: "include" });
      if (!res.ok) throw new Error("Falha ao carregar insights");
      return res.json();
    },
  });

  const { data: dynamicTags = [] } = useQuery<Array<{ tag: string; count: number; categoryId: string }>>({
    queryKey: ["/api/admin/diagnostics/tags"],
    queryFn: async () => {
      const res = await fetch("/api/admin/diagnostics/tags", { credentials: "include" });
      if (!res.ok) throw new Error("Falha ao carregar tags de diagnóstico");
      return res.json();
    },
  });

  const { data: serverAuthors = [] } = useQuery<BlogAuthor[]>({
    queryKey: ["/api/admin/settings/blog_authors"],
    queryFn: async () => {
      const res = await fetch("/api/admin/settings/blog_authors", { credentials: "include" });
      if (!res.ok) throw new Error("Falha ao carregar autores");
      return res.json();
    },
  });

  const effectiveAutomation = React.useMemo<AutomationSettings>(() => ({
    ...(automationRules?.defaults || {}),
    ...(serverAutomationConfig || {}),
    ...(automationConfig || {}),
  }), [automationRules, serverAutomationConfig, automationConfig]);

  React.useEffect(() => {
    if (automationDirty) return;
    if (!automationRules?.defaults && !serverAutomationConfig) return;
    setAutomationConfig({
      ...(automationRules?.defaults || {}),
      ...(serverAutomationConfig || {}),
    });
  }, [automationRules, serverAutomationConfig, automationDirty]);

  React.useEffect(() => {
    if (Array.isArray(serverAuthors)) {
      setAuthors(serverAuthors);
    }
  }, [serverAuthors]);

  React.useEffect(() => {
    (async () => {
      if (authors.length > 0) return;
      try {
        const res = await fetch("/api/blog/authors", { credentials: "include" });
        if (!res.ok) return;
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) setAuthors(data);
      } catch {
        // best-effort fallback for local defaults
      }
    })();
  }, [authors.length]);

  const filteredPosts = posts?.filter((post) =>
    post.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    post.slug.toLowerCase().includes(searchTerm.toLowerCase())
  ) || [];

  React.useEffect(() => {
    const visibleIds = new Set(filteredPosts.map((p) => p.id));
    setSelectedPostIds((prev) => prev.filter((id) => visibleIds.has(id)));
  }, [filteredPosts]);

  const qualityStats = React.useMemo(() => {
    const scores = filteredPosts
      .map((p) => extractPostQualityScore(p))
      .filter((v): v is number => v !== null);
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
    return { avg, scoredCount: scores.length, totalCount: filteredPosts.length };
  }, [filteredPosts]);

  const schedulerTiming = React.useMemo(() => {
    const intervalMinutes = Math.max(1, Number(effectiveAutomation.intervalMinutes || 60));
    const runs = Array.isArray(automationRuns) ? automationRuns : [];
    const latestRunDate = runs
      .map((run) => {
        const raw = run.finishedAt || run.startedAt;
        const dt = raw ? new Date(raw) : null;
        return dt && !Number.isNaN(dt.getTime()) ? dt : null;
      })
      .filter((d): d is Date => !!d)
      .sort((a, b) => b.getTime() - a.getTime())[0] || null;

    const nextRunDate = latestRunDate ? new Date(latestRunDate.getTime() + intervalMinutes * 60_000) : null;
    const tz = effectiveAutomation.timezone || "America/Sao_Paulo";

    const formatHour = (value: Date | null) => {
      if (!value) return "—";
      try {
        return value.toLocaleTimeString("pt-BR", {
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: tz,
        });
      } catch {
        return value.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", hour12: false });
      }
    };

    const formatDateTime = (value: Date | null) => {
      if (!value) return "";
      try {
        return value.toLocaleString("pt-BR", {
          day: "2-digit",
          month: "2-digit",
          hour: "2-digit",
          minute: "2-digit",
          hour12: false,
          timeZone: tz,
        });
      } catch {
        return value.toLocaleString("pt-BR");
      }
    };

    return {
      intervalMinutes,
      latestRunDate,
      nextRunDate,
      latestRunHour: formatHour(latestRunDate),
      nextRunHour: formatHour(nextRunDate),
      latestRunFull: formatDateTime(latestRunDate),
      nextRunFull: formatDateTime(nextRunDate),
    };
  }, [automationRuns, effectiveAutomation.intervalMinutes, effectiveAutomation.timezone]);

  const getCategoryTags = React.useCallback((catId: string, defaultTags: readonly string[]) => {
    const dyn = dynamicTags.filter((d) => d.categoryId === catId).map((d) => d.tag);
    return Array.from(new Set([...(defaultTags as string[]), ...dyn]));
  }, [dynamicTags]);

  const updateAutomation = (field: keyof AutomationSettings, value: any) => {
    setAutomationConfig((prev) => ({ ...prev, [field]: value }));
    setAutomationDirty(true);
  };

  const addSource = () => {
    const value = newSource.trim();
    if (!value) return;
    const current = effectiveAutomation.sources || [];
    if (current.includes(value)) return;
    updateAutomation("sources", [...current, value]);
    setNewSource("");
  };

  const removeSource = (source: string) => {
    updateAutomation("sources", (effectiveAutomation.sources || []).filter((s) => s !== source));
  };

  const saveAutomationMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...(serverAutomationConfig || {}),
        ...automationConfig,
      };
      await apiRequest("POST", "/api/admin/settings/blog_automation", payload);
    },
    onSuccess: async () => {
      setAutomationDirty(false);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/admin/settings/blog_automation"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/automation/runs"] }),
      ]);
      toast({ title: "Campanha salva", description: "Scheduler e configurações atualizados." });
    },
    onError: (error: any) => {
      toast({ title: "Erro", description: error?.message || "Falha ao salvar campanha.", variant: "destructive" });
    },
  });

  const saveAuthorsMutation = useMutation({
    mutationFn: async (list: BlogAuthor[]) => {
      const res = await fetch("/api/admin/settings/blog_authors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify(list),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error((data as any)?.message || "Falha ao salvar autores");
      return data;
    },
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["/api/admin/settings/blog_authors"] });
      toast({ title: "Autores atualizados", description: "Lista de autores salva com sucesso." });
    },
    onError: (error: any) => {
      toast({ title: "Erro", description: error?.message || "Falha ao salvar autores.", variant: "destructive" });
    },
  });

  const uploadAvatarMutation = useMutation({
    mutationFn: async ({ index, file }: { index: number; file: File }) => {
      const toDataUrl = (f: File) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = (e) => reject(e);
          reader.readAsDataURL(f);
        });

      const dataUrl = await toDataUrl(file);
      const res = await fetch("/api/admin/upload/author-avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "include",
        body: JSON.stringify({ fileName: file.name, dataUrl }),
      });

      const text = await res.text();
      if (!res.ok) {
        let message = "Falha ao enviar imagem";
        try {
          const err = text ? JSON.parse(text) : null;
          if (err?.message) message = err.message;
        } catch {
          if (text.trim().toLowerCase().startsWith("<!doctype")) {
            message = "Resposta inválida do servidor (HTML). Recarregue a página ou reinicie o servidor.";
          }
        }
        throw new Error(message);
      }

      let parsed: any = null;
      try {
        parsed = text ? JSON.parse(text) : null;
      } catch {
        throw new Error("Resposta inesperada do servidor ao enviar imagem.");
      }
      if (!parsed?.url) throw new Error("Servidor não retornou a URL da imagem.");
      return { index, url: String(parsed.url) };
    },
    onSuccess: ({ index, url }) => {
      setAuthors((prev) => {
        const next = [...prev];
        next[index] = { ...next[index], avatarUrl: url };
        return next;
      });
      toast({ title: "Imagem atualizada", description: "Foto do autor atualizada com sucesso." });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao enviar", description: error?.message || "Não foi possível enviar a imagem.", variant: "destructive" });
    },
  });

  const runAutomationMutation = useMutation({
    mutationFn: async () => apiRequest("POST", "/api/admin/blog/automation/run", { manualOverride: true }),
    onSuccess: async () => {
      toast({ title: "Execução iniciada", description: "A campanha foi disparada em segundo plano." });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/automation/runs"] }),
        queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/automation/insights"] }),
      ]);
    },
    onError: (error: any) => {
      toast({ title: "Erro ao executar", description: error?.message || "Falha ao disparar a campanha.", variant: "destructive" });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/admin/blog/posts/${id}`);
    },
    onSuccess: (_, deletedId) => {
      toast({ title: "Post excluído", description: "O post foi removido com sucesso." });
      queryClient.setQueryData<BlogPost[]>(
        ["/api/admin/blog/posts", { query: searchTerm }],
        (oldData) => oldData ? oldData.filter((post) => post.id !== deletedId) : []
      );
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/posts"] });
      setPostToDelete(null);
    },
    onError: () => {
      toast({ title: "Erro ao excluir", description: "Não foi possível excluir o post.", variant: "destructive" });
    },
  });

  const bulkDeleteMutation = useMutation({
    mutationFn: async (ids: number[]) => {
      const res = await apiRequest("POST", "/api/admin/blog/posts/bulk-delete", { ids });
      return res.json();
    },
    onSuccess: (data: any) => {
      const deletedIds = Array.isArray(data?.deletedIds) ? data.deletedIds.map((v: any) => Number(v)) : [];
      const deletedSet = new Set(deletedIds);
      queryClient.setQueryData<BlogPost[]>(
        ["/api/admin/blog/posts", { query: searchTerm }],
        (oldData) => oldData ? oldData.filter((post) => !deletedSet.has(post.id)) : []
      );
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/posts"] });
      setSelectedPostIds([]);
      setBulkDeleteDialogOpen(false);
      toast({
        title: "Exclusão em massa concluída",
        description: `${deletedIds.length} post(s) excluído(s).${data?.failed?.length ? ` Falhas: ${data.failed.length}.` : ""}`,
        variant: data?.failed?.length ? "destructive" : "default",
      });
    },
    onError: (error: any) => {
      toast({ title: "Erro ao excluir em massa", description: error?.message || "Falha ao excluir posts selecionados.", variant: "destructive" });
    },
  });

  const fixPostMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", `/api/admin/blog/posts/${id}/fix`);
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: data.ok ? (data.status === "draft" ? "Revisão Concluída" : "Revisão Parcial") : "Erro",
        description: data.message,
        variant: data.ok && data.status === "draft" ? "default" : "destructive",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/posts"] });
      if (data.ok) {
        if (data.status === "draft") setSelectedReviewPost(null);
        else if (data.post) setSelectedReviewPost(data.post);
      }
    },
    onError: (error: any) => {
      toast({ title: "Erro na Revisão", description: error.message || "Não foi possível realizar a revisão automática.", variant: "destructive" });
    },
  });

  const addAuthor = () => {
    setAuthors((prev) => [...prev, { name: "", role: "", bio: "", avatarUrl: "" }]);
  };

  const removeAuthor = (index: number) => {
    setAuthors((prev) => prev.filter((_, i) => i !== index));
  };

  const updateAuthor = (index: number, field: keyof BlogAuthor, value: string) => {
    setAuthors((prev) => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
  };

  const getReviewErrors = (post: BlogPost) => {
    let seo = post.seoParams as any;
    if (typeof seo === "string") {
      try { seo = JSON.parse(seo); } catch { seo = {}; }
    }
    if (typeof seo === "string") {
      try { seo = JSON.parse(seo); } catch { seo = {}; }
    }
    return Array.isArray(seo?.validationErrors) ? seo.validationErrors : [];
  };

  const flowSteps = [
    ["1. Scheduler decide se deve rodar agora", "Lê blog_automation e blog_automation_state para avaliar o intervalo fixo (intervalMinutes) e o próximo agendamento."],
    ["2. Escolha da categoria e tag alvo (inclui diagnósticos)", "Usa categoriesMode/tagsMode, rotação e tags dinâmicas do analisador de diagnósticos para definir a pauta base."],
    ["3. Fontes entram na ideação", "As URLs de blog_automation.sources alimentam getSourceIdeasForTag(...) e enriquecem a sugestão de tópico."],
    ["4. Sugestão de tópico com deduplicação", "suggestTopic(...) recebe categoria/tag/fontes/títulos recentes; o Dedup Gate tenta até 3 vezes e pode gerar SKIP."],
    ["5. Geração do post (core)", "generateBlogPost(...) roda IA principal, Editor Chefe (validateSeo), score-guided review, naturalidade/profundidade e fluxo de imagem."],
    ["6. Validação e decisão de status", "Scheduler roda validateSeo(...) no resultado e decide published/review, incluindo dedup final pelo título."],
    ["7. Persistência do post", "Salva conteúdo, meta, canonical, coverImage, coverImageAlt, links internos, sourceRefs, readingTime e seoParams."],
    ["8. Próximo agendamento", "Atualiza blog_automation_state, recalcula o próximo disparo e chama rescheduleSchedulerTimer()."],
  ] as const;

  const selectedVisibleCount = filteredPosts.filter((p) => selectedPostIds.includes(p.id)).length;
  const allVisibleSelected = filteredPosts.length > 0 && selectedVisibleCount === filteredPosts.length;
  const someVisibleSelected = selectedVisibleCount > 0 && !allVisibleSelected;

  const toggleSelectAllVisible = (checked: boolean) => {
    if (checked) {
      setSelectedPostIds(Array.from(new Set(filteredPosts.map((p) => p.id))));
    } else {
      setSelectedPostIds([]);
    }
  };

  const toggleSelectPost = (id: number, checked: boolean) => {
    setSelectedPostIds((prev) =>
      checked ? Array.from(new Set([...prev, id])) : prev.filter((v) => v !== id)
    );
  };

  return (
    <AdminLayout>
      <Dialog open={bulkDeleteDialogOpen} onOpenChange={setBulkDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir posts selecionados</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir {selectedPostIds.length} post(s)? Esta ação remove os posts de verdade e cria tombstone 410 para os slugs.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => setBulkDeleteDialogOpen(false)}>Cancelar</Button>
            <Button
              variant="destructive"
              onClick={() => bulkDeleteMutation.mutate(selectedPostIds)}
              disabled={bulkDeleteMutation.isPending || selectedPostIds.length === 0}
            >
              {bulkDeleteMutation.isPending ? "Excluindo..." : `Excluir ${selectedPostIds.length} post(s)`}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!postToDelete} onOpenChange={(open) => !open && setPostToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir Post</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir o post "{postToDelete?.title}"? Esta ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => setPostToDelete(null)}>Cancelar</Button>
            <Button variant="destructive" onClick={() => postToDelete && deleteMutation.mutate(postToDelete.id)} disabled={deleteMutation.isPending}>
              {deleteMutation.isPending ? "Excluindo..." : "Excluir"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedReviewPost} onOpenChange={(open) => !open && setSelectedReviewPost(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-amber-700">
              <AlertTriangle className="h-5 w-5" />
              {selectedReviewPost && getReviewErrors(selectedReviewPost).length > 0 ? "Retido pelo SEO Gate" : "Post em Revisão"}
            </DialogTitle>
            <DialogDescription>
              {selectedReviewPost && getReviewErrors(selectedReviewPost).length > 0
                ? "Este post foi gerado mas retido por não atender aos critérios de qualidade abaixo:"
                : "Este post está em revisão. Verifique os detalhes abaixo."}
            </DialogDescription>
          </DialogHeader>
          {selectedReviewPost && (
            <div className="space-y-4">
              <div className="p-3 bg-slate-50 border rounded-md">
                <h4 className="font-semibold text-sm mb-1 text-slate-700">Motivos da Retenção:</h4>
                {getReviewErrors(selectedReviewPost).length > 0 ? (
                  <ul className="list-disc pl-5 text-sm text-red-600 space-y-1">
                    {getReviewErrors(selectedReviewPost).map((err: string, i: number) => <li key={i}>{err}</li>)}
                  </ul>
                ) : (
                  <p className="text-sm text-slate-500 italic">
                    Nenhum erro específico de validação foi registrado nos metadados.
                    <br />
                    <span className="text-xs text-slate-400">Pode ter sido marcado manualmente como revisão ou o log de erro foi perdido.</span>
                  </p>
                )}
              </div>
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setSelectedReviewPost(null)}>Fechar</Button>
                <Button
                  variant="secondary"
                  className="bg-purple-50 text-purple-700 hover:bg-purple-100 border-purple-200 border"
                  onClick={() => selectedReviewPost && fixPostMutation.mutate(selectedReviewPost.id)}
                  disabled={fixPostMutation.isPending}
                >
                  {fixPostMutation.isPending ? (
                    <>
                      <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-purple-700 mr-2"></div>
                      Revisando...
                    </>
                  ) : (
                    <>
                      <Wand2 className="w-4 h-4 mr-2" />
                      Revisar com IA
                    </>
                  )}
                </Button>
                <Button onClick={() => setLocation(`/admin/blog/${selectedReviewPost.id}`)}>
                  <Edit className="w-4 h-4 mr-2" />
                  Manual
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Blog</h1>
          <p className="text-slate-500 mt-2">Operação editorial e campanha automática no mesmo painel.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => setLocation("/admin/blog/automation/logs")}>
            <Activity className="mr-2 h-4 w-4" />
            Logs do Piloto
          </Button>
          <Button onClick={() => setLocation("/admin/blog/new")}>
            <Plus className="mr-2 h-4 w-4" />
            Novo Post
          </Button>
        </div>
      </div>

      <Tabs value={activeTab} onValueChange={(value) => setActiveTab(value as "campaign" | "posts")} className="space-y-6">
        <TabsList className="bg-white border p-1 h-auto grid grid-cols-1 sm:grid-cols-2 gap-2">
          <TabsTrigger value="campaign" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 py-2">
            <Bot className="w-4 h-4 mr-2" />
            Campanha Automática IA
          </TabsTrigger>
          <TabsTrigger value="posts" className="data-[state=active]:bg-slate-100 data-[state=active]:text-slate-800 py-2">
            <FileText className="w-4 h-4 mr-2" />
            Postagens
          </TabsTrigger>
        </TabsList>

        <TabsContent value="campaign" className="space-y-6">
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-4 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="text-sm font-semibold text-slate-800">Campanha</div>
                  <Badge variant="outline" className={effectiveAutomation.enabled ? "bg-green-50 text-green-700 border-green-200" : "bg-slate-100 text-slate-600 border-slate-200"}>
                    {effectiveAutomation.enabled ? "Ativa" : "Pausada"}
                  </Badge>
                </div>
                <div className="text-xs text-slate-500">Modo: <span className="font-medium text-slate-700">INTERVALO FIXO</span></div>
                <div className="text-xs text-slate-500">Timezone: <span className="font-medium text-slate-700">{effectiveAutomation.timezone || "America/Sao_Paulo"}</span></div>
                <div className="text-xs text-slate-500">Intervalo: <span className="font-medium text-slate-700">{effectiveAutomation.intervalMinutes ?? 60} min</span></div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-4 space-y-2">
                <div className="text-sm font-semibold text-slate-800">Execuções (7 dias)</div>
                <div className="grid grid-cols-4 gap-2 text-xs">
                  <div className="rounded border bg-slate-50 p-2"><div className="text-slate-500">Total</div><div className="font-bold text-slate-800">{automationInsights?.summary?.total ?? 0}</div></div>
                  <div className="rounded border bg-green-50 p-2"><div className="text-green-700">OK</div><div className="font-bold text-green-800">{automationInsights?.summary?.success ?? 0}</div></div>
                  <div className="rounded border bg-amber-50 p-2"><div className="text-amber-700">Skip</div><div className="font-bold text-amber-800">{automationInsights?.summary?.skip ?? 0}</div></div>
                  <div className="rounded border bg-red-50 p-2"><div className="text-red-700">Fail</div><div className="font-bold text-red-800">{automationInsights?.summary?.fail ?? 0}</div></div>
                </div>
              </CardContent>
            </Card>

            <Card className="border-slate-200 shadow-sm">
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                  <Clock className="w-4 h-4" />
                  Estado do Scheduler
                </div>
                <div className="text-xs text-slate-500">
                  Último run:{" "}
                  <span className="font-medium text-slate-700" title={schedulerTiming.latestRunFull || undefined}>
                    {schedulerTiming.latestRunHour}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  Próximo run (estimado):{" "}
                  <span className="font-medium text-slate-700" title={schedulerTiming.nextRunFull || undefined}>
                    {schedulerTiming.nextRunHour}
                  </span>
                </div>
                <div className="text-xs text-slate-500">
                  Cálculo: último run + {schedulerTiming.intervalMinutes} min
                </div>
                <div className="flex gap-2">
                  <Button size="sm" className="flex-1" onClick={() => runAutomationMutation.mutate()} disabled={runAutomationMutation.isPending}>
                    {runAutomationMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : <Play className="w-4 h-4 mr-2" />}
                    Executar agora
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setLocation("/admin/blog/automation/logs")}>Logs</Button>
                </div>
              </CardContent>
            </Card>
          </div>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2"><Settings2 className="w-4 h-4" /> Configurações da Campanha</CardTitle>
              <CardDescription>Controle backend-driven de scheduler, categorias, tags de pauta e fontes de ideação.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-6">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between rounded-lg border bg-slate-50 p-4">
                <div>
                  <div className="font-medium text-slate-800">Ativar campanha automática</div>
                  <div className="text-sm text-slate-500">Espelha blog_automation.enabled no backend.</div>
                </div>
                <div className="flex items-center gap-3">
                  <Switch checked={!!effectiveAutomation.enabled} onCheckedChange={(checked) => updateAutomation("enabled", checked)} />
                  <Button onClick={() => saveAutomationMutation.mutate()} disabled={saveAutomationMutation.isPending}>
                    {saveAutomationMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                    Salvar campanha
                  </Button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
                <div className="space-y-2">
                  <Label>Intervalo fixo (minutos)</Label>
                  <Input
                    type="number"
                    min={1}
                    max={1440}
                    value={effectiveAutomation.intervalMinutes ?? 60}
                    onChange={(e) => {
                      const minutes = Math.max(1, Math.min(1440, parseInt(e.target.value) || 1));
                      setAutomationConfig((prev) => ({
                        ...prev,
                        intervalMinutes: minutes,
                        postingMode: "INTERVAL",
                        intervalMinSeconds: minutes * 60,
                        intervalMaxSeconds: minutes * 60,
                      }));
                      setAutomationDirty(true);
                    }}
                  />
                </div>
                <div className="space-y-2">
                  <Label>Resumo da cadência</Label>
                  <div className="h-10 rounded-md border bg-slate-50 px-3 flex items-center text-sm text-slate-700">
                    A cada {effectiveAutomation.intervalMinutes ?? 60} minutos
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Faixa suportada</Label>
                  <div className="h-10 rounded-md border bg-slate-50 px-3 flex items-center text-sm text-slate-700">
                    1 min até 24h (1440 min)
                  </div>
                </div>
                <div className="space-y-2">
                  <Label>Modelo</Label>
                  <div className="h-10 rounded-md border bg-slate-50 px-3 flex items-center text-xs text-slate-600">
                    Intervalo fixo (sem posts/dia e sem janela horária)
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
                <Card className="border-slate-200 shadow-none">
                  <CardHeader>
                    <CardTitle className="text-base">Categorias e Tags (pauta)</CardTitle>
                    <CardDescription>Espelha a seleção de categoria/tag usada pelo scheduler antes da ideação e deduplicação.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="flex items-center justify-between gap-3">
                      <Label>Modo de categorias</Label>
                      <Select value={effectiveAutomation.categoriesMode || "ALL"} onValueChange={(val: "ALL" | "SELECTED") => updateAutomation("categoriesMode", val)}>
                        <SelectTrigger className="w-[170px]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ALL">ALL (rotação)</SelectItem>
                          <SelectItem value="SELECTED">SELECTED</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {(effectiveAutomation.categoriesMode || "ALL") === "SELECTED" && (
                      <div className="max-h-44 overflow-y-auto rounded border bg-slate-50 p-3 space-y-2">
                        {BLOG_CATEGORIES.map((cat) => {
                          const checked = (effectiveAutomation.selectedCategories || []).includes(cat.id);
                          return (
                            <div key={cat.id} className="flex items-center gap-2">
                              <Checkbox
                                id={`cat-${cat.id}`}
                                checked={checked}
                                onCheckedChange={(next) => {
                                  const current = effectiveAutomation.selectedCategories || [];
                                  const updated = next ? Array.from(new Set([...current, cat.id])) : current.filter((id) => id !== cat.id);
                                  updateAutomation("selectedCategories", updated);
                                }}
                              />
                              <label htmlFor={`cat-${cat.id}`} className="text-sm cursor-pointer">{cat.label}</label>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    <Separator />

                    <div className="flex items-center justify-between gap-3">
                      <Label>Modo de tags</Label>
                      <Select value={effectiveAutomation.tagsMode || "ALL"} onValueChange={(val: "ALL" | "SELECTED") => updateAutomation("tagsMode", val)}>
                        <SelectTrigger className="w-[170px]"><SelectValue /></SelectTrigger>
                        <SelectContent>
                          <SelectItem value="ALL">ALL (inclui diagnósticos)</SelectItem>
                          <SelectItem value="SELECTED">SELECTED</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    {(effectiveAutomation.tagsMode || "ALL") === "ALL" ? (
                      <div className="text-xs text-slate-500 space-y-2 rounded border bg-slate-50 p-3">
                        <p>O backend mescla tags padrão da categoria com tags dinâmicas vindas do analisador de diagnósticos.</p>
                        <div className="flex flex-wrap gap-1">
                          {dynamicTags.slice(0, 10).map((t) => (
                            <Badge key={`${t.categoryId}-${t.tag}`} variant="outline" className="text-[10px]">{t.tag} ({t.count})</Badge>
                          ))}
                          {dynamicTags.length === 0 && <span className="italic text-slate-400">Nenhuma tag dinâmica detectada.</span>}
                        </div>
                      </div>
                    ) : (
                      <div className="max-h-64 overflow-y-auto rounded border bg-slate-50 p-3 space-y-3">
                        {BLOG_CATEGORIES
                          .filter((cat) => (effectiveAutomation.categoriesMode || "ALL") === "ALL" || (effectiveAutomation.selectedCategories || []).includes(cat.id))
                          .map((cat) => {
                            const tags = getCategoryTags(cat.id, cat.defaultTags);
                            return (
                              <div key={cat.id} className="space-y-2">
                                <div className="text-xs font-semibold text-slate-700">{cat.label}</div>
                                <div className="space-y-1">
                                  {tags.map((tag) => {
                                    const checked = !!effectiveAutomation.selectedTags?.[cat.id]?.includes(tag);
                                    return (
                                      <div key={`${cat.id}-${tag}`} className="flex items-center gap-2">
                                        <Checkbox
                                          id={`tag-${cat.id}-${tag}`}
                                          checked={checked}
                                          onCheckedChange={(next) => {
                                            const currentTags = effectiveAutomation.selectedTags?.[cat.id] || [];
                                            const nextTags = next ? Array.from(new Set([...currentTags, tag])) : currentTags.filter((t) => t !== tag);
                                            updateAutomation("selectedTags", {
                                              ...(effectiveAutomation.selectedTags || {}),
                                              [cat.id]: nextTags,
                                            });
                                          }}
                                        />
                                        <label htmlFor={`tag-${cat.id}-${tag}`} className="text-xs cursor-pointer">{tag}</label>
                                      </div>
                                    );
                                  })}
                                </div>
                              </div>
                            );
                          })}
                      </div>
                    )}
                  </CardContent>
                </Card>

                <Card className="border-slate-200 shadow-none">
                  <CardHeader>
                    <CardTitle className="text-base">Fontes e Regras do Pipeline</CardTitle>
                    <CardDescription>Fontes afetam a ideação (getSourceIdeasForTag). Regras abaixo são espelhadas do backend.</CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Fontes (URLs)</Label>
                      <div className="flex gap-2">
                        <Input
                          placeholder="https://exemplo.com/blog"
                          value={newSource}
                          onChange={(e) => setNewSource(e.target.value)}
                          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addSource(); } }}
                        />
                        <Button variant="outline" onClick={addSource}>Adicionar</Button>
                      </div>
                      <div className="min-h-[44px] rounded border border-dashed bg-slate-50 p-2 flex flex-wrap gap-2">
                        {(effectiveAutomation.sources || []).length === 0 ? (
                          <span className="text-xs text-slate-400 italic">Sem fontes específicas configuradas.</span>
                        ) : (
                          (effectiveAutomation.sources || []).map((source) => (
                            <Badge key={source} variant="secondary" className="gap-2">
                              <span className="max-w-[220px] truncate">{source}</span>
                              <button type="button" className="text-xs opacity-70 hover:opacity-100" onClick={() => removeSource(source)}>×</button>
                            </Badge>
                          ))
                        )}
                      </div>
                    </div>

                    <Separator />

                    <div className="grid grid-cols-1 gap-3 text-xs">
                      <div className="rounded border bg-slate-50 p-3">
                        <div className="font-semibold text-slate-700 mb-1">Pipeline (backend)</div>
                        <div className="text-slate-600">{automationRules?.pipeline?.join(" → ") || "—"}</div>
                      </div>
                      <div className="rounded border bg-slate-50 p-3">
                        <div className="font-semibold text-slate-700 mb-1">Scheduler base</div>
                        <div className="text-slate-600">
                          loop {automationRules?.scheduler?.intervalMinutes ?? "—"} min · intervalo fixo padrão {automationRules?.scheduler?.fixedIntervalMinutes ?? automationRules?.scheduler?.intervalMinutes ?? "—"} min
                        </div>
                      </div>
                      <details className="rounded border p-3">
                        <summary className="cursor-pointer font-semibold text-slate-700">System Prompt (espelhado do backend)</summary>
                        <Textarea readOnly value={automationRules?.systemPrompt || ""} className="mt-3 min-h-[180px] text-xs bg-slate-50" />
                      </details>
                    </div>
                  </CardContent>
                </Card>
              </div>
            </CardContent>
          </Card>

          <Card className="border-emerald-100 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-emerald-800">
                <Database className="w-5 h-5" />
                Autores do Blog
              </CardTitle>
              <CardDescription>
                Gestão de autores usada pelo fluxo atual de criação e pela renderização dos posts.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {authors.length === 0 && (
                <div className="text-sm text-slate-500">Nenhum autor cadastrado.</div>
              )}
              <div className="space-y-3">
                {authors.map((a, i) => (
                  <div key={`${a.name || "author"}-${i}`} className="p-4 border rounded-lg bg-slate-50 grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Nome</Label>
                      <Input value={a.name || ""} onChange={(e) => updateAuthor(i, "name", e.target.value)} placeholder="Ex.: Marina Duarte" className="h-9" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Função</Label>
                      <Input value={a.role || ""} onChange={(e) => updateAuthor(i, "role", e.target.value)} placeholder="Ex.: SEO Técnico" className="h-9" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Foto do Autor</Label>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-slate-200 overflow-hidden flex items-center justify-center text-[10px] text-slate-500">
                          {a.avatarUrl ? <img src={a.avatarUrl} alt={a.name || "Autor"} className="w-full h-full object-cover" /> : "Sem foto"}
                        </div>
                        <div className="flex-1 flex flex-col gap-1">
                          <Input
                            value={a.avatarUrl || ""}
                            onChange={(e) => updateAuthor(i, "avatarUrl", e.target.value)}
                            placeholder="https://... ou use o upload"
                            className="h-9"
                          />
                          <div className="flex items-center gap-2">
                            <input
                              id={`campaign-avatar-file-${i}`}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                uploadAvatarMutation.mutate({ index: i, file });
                                e.target.value = "";
                              }}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8"
                              disabled={uploadAvatarMutation.isPending}
                              onClick={() => (document.getElementById(`campaign-avatar-file-${i}`) as HTMLInputElement | null)?.click()}
                            >
                              {uploadAvatarMutation.isPending ? "Enviando..." : "Carregar imagem"}
                            </Button>
                          </div>
                          <p className="text-[10px] text-slate-500">
                            Recomendado: 240x240px, JPG/PNG.
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Bio</Label>
                      <Input value={a.bio || ""} onChange={(e) => updateAuthor(i, "bio", e.target.value)} placeholder="Breve descrição" className="h-9" />
                    </div>
                    <div className="md:col-span-4 flex justify-end">
                      <Button variant="outline" onClick={() => removeAuthor(i)} className="text-red-600 border-red-200 hover:bg-red-50">
                        <X className="w-4 h-4 mr-2" />
                        Remover
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Button onClick={addAuthor} variant="secondary">
                  <Plus className="w-4 h-4 mr-2" />
                  Adicionar Autor
                </Button>
                <Button onClick={() => saveAuthorsMutation.mutate(authors)} disabled={saveAuthorsMutation.isPending}>
                  {saveAuthorsMutation.isPending ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
                  Salvar Autores
                </Button>
                <Button
                  variant="outline"
                  onClick={async () => {
                    try {
                      const res = await fetch("/api/admin/blog/reassign-authors", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        credentials: "include",
                      });
                      const data = await res.json().catch(() => ({}));
                      if (!res.ok) throw new Error((data as any)?.message || "Falha ao aplicar");
                      toast({ title: "Autores aplicados!", description: `Posts atualizados: ${(data as any)?.updated ?? 0}` });
                    } catch (e: any) {
                      toast({ title: "Erro", description: e?.message || "Falha ao aplicar autores.", variant: "destructive" });
                    }
                  }}
                >
                  Aplicar aos posts existentes
                </Button>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle>Últimas execuções da campanha</CardTitle>
              <CardDescription>Resumo operacional. Logs completos e timeline detalhada continuam na página de logs.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2">
              {automationRuns.length === 0 ? (
                <div className="rounded border bg-slate-50 p-4 text-sm text-slate-500">Nenhuma execução registrada.</div>
              ) : (
                automationRuns.map((run) => (
                  <div key={run.id} className="rounded-lg border p-3 flex flex-col md:flex-row md:items-center md:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <Badge variant="outline" className={
                          run.status === "SUCCESS" ? "bg-green-50 text-green-700 border-green-200" :
                          run.status === "SKIP" ? "bg-amber-50 text-amber-700 border-amber-200" :
                          "bg-red-50 text-red-700 border-red-200"
                        }>{formatRunStatus(run.status)}</Badge>
                        <span className="text-sm font-medium text-slate-800">Run #{run.id}</span>
                        {(run.decisionSnapshot as any)?.trigger && (
                          <Badge variant="secondary">{(run.decisionSnapshot as any).trigger === "manual" ? "manual" : "scheduled"}</Badge>
                        )}
                      </div>
                      <div className="text-xs text-slate-500">
                        {run.startedAt ? new Date(run.startedAt).toLocaleString("pt-BR") : "—"}
                        {(run.decisionSnapshot as any)?.category ? ` · ${(run.decisionSnapshot as any).category}` : ""}
                        {(run.decisionSnapshot as any)?.tag ? ` > ${(run.decisionSnapshot as any).tag}` : ""}
                        {run.postId ? ` · Post #${run.postId}` : ""}
                      </div>
                      {run.reason && <div className="text-xs text-slate-600 line-clamp-2">{run.reason}</div>}
                    </div>
                    <div className="flex gap-2">
                      {run.postId && <Button variant="outline" size="sm" onClick={() => setLocation(`/admin/blog/${run.postId}`)}>Abrir post</Button>}
                      <Button variant="outline" size="sm" onClick={() => setLocation("/admin/blog/automation/logs")}>Detalhes</Button>
                    </div>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardHeader>
              <CardTitle>Fluxo da campanha (1–8)</CardTitle>
              <CardDescription>Guia operacional do scheduler até a persistência final do post. Esse texto documenta o fluxo real que está no backend.</CardDescription>
            </CardHeader>
            <CardContent>
              <div className="grid gap-3">
                {flowSteps.map(([title, body]) => (
                  <div key={title} className="rounded-lg border bg-slate-50 p-3">
                    <div className="font-medium text-sm text-slate-800">{title}</div>
                    <div className="text-xs text-slate-600 mt-1 leading-relaxed">{body}</div>
                  </div>
                ))}
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="posts" className="space-y-6">
          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-4">
              <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="relative max-w-md w-full">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
                  <Input
                    placeholder="Buscar posts por título..."
                    className="pl-9 bg-slate-50 border-slate-200"
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                  />
                </div>
                <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
                  <div className="text-xs text-slate-500 leading-tight">
                    <div className="font-medium text-slate-700">Qualidade média do blog</div>
                    <div>{qualityStats.scoredCount}/{qualityStats.totalCount} posts com nota</div>
                  </div>
                  <Badge variant="outline" className={`text-sm font-bold px-3 py-1 ${scoreVisual(qualityStats.avg).badgeClass}`}>
                    {qualityStats.avg ?? "--"}/100
                  </Badge>
                </div>
              </div>
              <div className="mt-4 flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="text-sm text-slate-600">
                  Selecionados: <span className="font-semibold text-slate-900">{selectedPostIds.length}</span>
                  {filteredPosts.length > 0 && (
                    <span className="text-slate-500"> · visíveis: {selectedVisibleCount}/{filteredPosts.length}</span>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => toggleSelectAllVisible(!allVisibleSelected)}
                    disabled={filteredPosts.length === 0}
                  >
                    {allVisibleSelected ? "Desmarcar visíveis" : "Selecionar visíveis"}
                  </Button>
                  <Button
                    variant="destructive"
                    size="sm"
                    onClick={() => setBulkDeleteDialogOpen(true)}
                    disabled={selectedPostIds.length === 0 || bulkDeleteMutation.isPending}
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Excluir selecionados
                  </Button>
                </div>
              </div>
            </CardContent>
          </Card>

          <Card className="border-slate-200 shadow-sm">
            <CardContent className="p-0">
              <Table>
                <TableHeader>
                  <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                    <TableHead className="pl-4 w-[52px]">
                      <Checkbox
                        checked={allVisibleSelected ? true : (someVisibleSelected ? "indeterminate" : false)}
                        onCheckedChange={(checked) => toggleSelectAllVisible(checked === true)}
                        aria-label="Selecionar todos os posts visíveis"
                      />
                    </TableHead>
                    <TableHead className="pl-6 font-semibold text-slate-700">Título</TableHead>
                    <TableHead className="font-semibold text-slate-700">Nota</TableHead>
                    <TableHead className="font-semibold text-slate-700">Status</TableHead>
                    <TableHead className="font-semibold text-slate-700">Categoria</TableHead>
                    <TableHead className="font-semibold text-slate-700">Data</TableHead>
                    <TableHead className="w-[100px] pr-6 font-semibold text-slate-700">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {isLoading ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-8 text-slate-500">
                        <div className="flex justify-center items-center gap-2">
                          <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                          Carregando...
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : filteredPosts.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={7} className="text-center py-12 text-muted-foreground">
                        <div className="flex flex-col items-center gap-2">
                          <FileText className="h-8 w-8 text-slate-300" />
                          <p>Nenhum post encontrado.</p>
                        </div>
                      </TableCell>
                    </TableRow>
                  ) : (
                    filteredPosts.map((post) => {
                      const postScore = extractPostQualityScore(post);
                      const sv = scoreVisual(postScore);
                      return (
                        <TableRow key={post.id} className="hover:bg-slate-50/50">
                          <TableCell className="pl-4">
                            <Checkbox
                              checked={selectedPostIds.includes(post.id)}
                              onCheckedChange={(checked) => toggleSelectPost(post.id, checked === true)}
                              aria-label={`Selecionar post ${post.title}`}
                            />
                          </TableCell>
                          <TableCell className="font-medium pl-6">
                            <div className="flex flex-col">
                              <span className="text-slate-900">{post.title}</span>
                              <span className="text-xs text-slate-400">/{post.slug}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            <div className="flex flex-col gap-1">
                              <Badge variant="outline" className={`w-fit font-bold ${sv.badgeClass}`}>{postScore ?? "--"}/100</Badge>
                              <span className="text-[11px] text-slate-500">{sv.label}</span>
                            </div>
                          </TableCell>
                          <TableCell>
                            {post.status === "review" ? (
                              <div className="flex items-center gap-2">
                                <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">Revisão</Badge>
                                <Button
                                  variant="ghost"
                                  size="sm"
                                  className="h-6 w-6 p-0 text-amber-600 hover:text-amber-800 hover:bg-amber-100 rounded-full"
                                  onClick={() => setSelectedReviewPost(post)}
                                  title="Ver motivo"
                                >
                                  <AlertTriangle className="h-4 w-4" />
                                </Button>
                              </div>
                            ) : (
                              <Badge variant="outline" className={post.status === "published" ? "bg-green-50 text-green-700 border-green-200" : "bg-slate-100 text-slate-600 border-slate-200"}>
                                {post.status === "published" ? "Publicado" : "Rascunho"}
                              </Badge>
                            )}
                          </TableCell>
                          <TableCell>
                            <Badge variant="secondary" className="font-normal text-slate-600 bg-slate-100">{post.category}</Badge>
                          </TableCell>
                          <TableCell className="text-slate-500 text-sm">{formatDateToBrazilShort(post.publishedAt)}</TableCell>
                          <TableCell className="pr-6">
                            <div className="flex items-center gap-1">
                              <Button variant="ghost" size="sm" onClick={() => setLocation(`/admin/blog/${post.id}`)} className="text-slate-400 hover:text-blue-600">
                                <Edit className="h-4 w-4" />
                              </Button>
                              <Button variant="ghost" size="sm" onClick={() => setPostToDelete(post)} className="text-slate-400 hover:text-red-600">
                                <Trash2 className="h-4 w-4" />
                              </Button>
                            </div>
                          </TableCell>
                        </TableRow>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </AdminLayout>
  );
}
