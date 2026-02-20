import React, { useState, useEffect, useMemo } from "react";
import { useLocation } from "wouter";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import AdminLayout from "@/layouts/AdminLayout";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Switch } from "@/components/ui/switch";
import { Checkbox } from "@/components/ui/checkbox";
import { useToast } from "@/hooks/use-toast";
import { Badge } from "@/components/ui/badge";
import { Loader2, Bot, ArrowLeft, Plus, Trash2, Save, Wifi, Settings as SettingsIcon, ShieldCheck, Clock, FileText, BrainCircuit, Activity, Search, AlertTriangle, CheckCircle2, Play, Eye } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

import { BLOG_CATEGORIES } from "@shared/constants";

// Types matching Backend & Settings.tsx
interface SchedulerState {
  lastRunAt: string | null;
  lastScheduledAt: string | null;
}

interface AutomationSettings {
  enabled?: boolean;
  categoriesMode?: 'ALL' | 'SELECTED';
  selectedCategories?: string[];
  tagsMode?: 'ALL' | 'SELECTED';
  selectedTags?: Record<string, string[]>;
  sources?: string[];
  timezone?: string;
  postingMode?: 'SLOTS' | 'INTERVAL';
  intervalMinSeconds?: number;
  intervalMaxSeconds?: number;
  schedulerState?: SchedulerState;
}

interface TodayStats {
  today: string;
  timezone: string;
  postsPerDay: number;
  counts: {
    total: number;
    automation: number;
    manual: number;
  };
}

export default function BlogGenerator() {
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();

  // MANUAL GENERATION STATE
  const [formData, setFormData] = useState({
    topic: "",
    category: BLOG_CATEGORIES[0].id, // Default to first category id
    targetService: "",
    sources: [""]
  });

  // AUTOMATION SETTINGS STATE
  const [autoSettings, setAutoSettings] = useState<AutomationSettings>({});
  const [newSource, setNewSource] = useState("");

  const { data: serverSettings, isLoading: isLoadingSettings } = useQuery<AutomationSettings>({
    queryKey: ['blog-automation-settings'],
    queryFn: async () => {
      const res = await fetch("/api/admin/settings/blog_automation");
      if (!res.ok) throw new Error("Failed to load settings");
      const data = await res.json();
      return data || null;
    }
  });

  const { data: todayStats } = useQuery<TodayStats>({
    queryKey: ['blog-automation-today-stats'],
    queryFn: async () => {
      const res = await fetch("/api/admin/blog/automation/today-stats");
      if (!res.ok) throw new Error("Failed to load today stats");
      return res.json();
    },
    refetchInterval: 60000
  });

  // FETCH DYNAMIC TAGS FROM DIAGNOSTICS
  const { data: dynamicTags } = useQuery<Array<{ tag: string, count: number, categoryId: string }>>({
    queryKey: ['/api/admin/diagnostics/tags'],
    queryFn: async () => {
      const res = await fetch("/api/admin/diagnostics/tags");
      if (res.ok) return res.json();
      return [];
    }
  });

  // FETCH EMERGING TAGS (HOT)
  const { data: emergingTags } = useQuery<Record<string, number>>({
    queryKey: ['blog-insights-tags'],
    queryFn: async () => {
      const res = await fetch("/api/admin/blog/automation/insights?days=7");
      if (!res.ok) return {};
      const data = await res.json();
      return data.emergingTags || {};
    }
  });

  // FETCH AUTOMATION RULES
  const { data: automationRules } = useQuery({
    queryKey: ['blog-automation-rules'],
    queryFn: async () => {
      const res = await fetch("/api/admin/blog/automation/rules");
      if (!res.ok) return null;
      return res.json();
    }
  });

  // FETCH LATEST AUTOMATION RUN
  const { data: lastRun } = useQuery({
    queryKey: ['blog-automation-last-run'],
    queryFn: async () => {
      const res = await fetch("/api/admin/blog/automation/runs?limit=1");
      if (!res.ok) return null;
      const data = await res.json();
      return data[0] || null;
    },
    refetchInterval: (query) => {
      const data = query.state.data as any;
      // Poll every 2s if running, otherwise 30s
      return data?.status === 'RUNNING' ? 2000 : 30000;
    }
  });

  const [showRunDetails, setShowRunDetails] = useState(false);

  const automationDefaults = useMemo(() => automationRules?.defaults || {}, [automationRules]);
  const mergedServerSettings = useMemo(() => {
    return serverSettings ? { ...automationDefaults, ...serverSettings } : automationDefaults;
  }, [serverSettings, automationDefaults]);

  useEffect(() => {
    if (Object.keys(mergedServerSettings).length > 0) {
      setAutoSettings(mergedServerSettings);
    }
  }, [mergedServerSettings]);

  const isDirty = JSON.stringify(autoSettings) !== JSON.stringify(mergedServerSettings);
  const effectiveAutomation = useMemo(() => ({ ...automationDefaults, ...autoSettings }), [automationDefaults, autoSettings]);

  const categories = BLOG_CATEGORIES.map(c => c.label);

  const isValidUrl = (url: string) => {
    try {
      new URL(url);
      return true;
    } catch {
      return false;
    }
  };

  // HANDLERS MANUAL
  const handleChange = (field: string, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  const handleSourceChange = (index: number, value: string) => {
    const newSources = [...formData.sources];
    newSources[index] = value;
    setFormData(prev => ({ ...prev, sources: newSources }));
  };

  const addSource = () => {
    setFormData(prev => ({ ...prev, sources: [...prev.sources, ""] }));
  };

  const removeSource = (index: number) => {
    const newSources = formData.sources.filter((_, i) => i !== index);
    setFormData(prev => ({ ...prev, sources: newSources }));
  };

  // HANDLERS AUTOMATION
  const updateAutomation = (key: keyof AutomationSettings, value: any) => {
    setAutoSettings(prev => ({ ...prev, [key]: value }));
  };

  const addAutoSource = () => {
    if (!newSource) return;
    
    if (!isValidUrl(newSource)) {
      toast({
        title: "URL Inválida",
        description: "Por favor insira uma URL válida (ex: https://site.com)",
        variant: "destructive"
      });
      return;
    }

    const currentSources = effectiveAutomation.sources || [];
    if (!currentSources.includes(newSource)) {
      updateAutomation('sources', [...currentSources, newSource]);
      setNewSource("");
    }
  };

  const removeAutoSource = (source: string) => {
    updateAutomation('sources', (effectiveAutomation.sources || []).filter((s: string) => s !== source));
  };

  // Helper to get tags for current manual category
  const getCurrentCategoryTags = () => {
    const cat = BLOG_CATEGORIES.find(c => c.id === formData.category);
    if (!cat) return [];
    
    // Merge default tags with dynamic tags that match this category
    const dynamicForCat = dynamicTags?.filter(t => t.categoryId === cat.id).map(t => t.tag) || [];
    let allTags = Array.from(new Set([...cat.defaultTags, ...dynamicForCat]));

    // Sort by "Hotness" (emerging tags first)
    if (emergingTags) {
      allTags = allTags.sort((a, b) => {
        const scoreA = emergingTags[a] || 0;
        const scoreB = emergingTags[b] || 0;
        return scoreB - scoreA; // Descending order
      });
    }

    return allTags;
  };

  const handleTopicSelection = (tag: string) => {
    setFormData(prev => ({ 
      ...prev, 
      topic: `${tag}: Como otimizar e melhorar resultados`,
      targetService: `Consultoria em ${tag}`
    }));
  };

  // MUTATIONS
  const generateMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...formData,
        sources: formData.sources.filter(s => s.trim().length > 0)
      };

      const res = await fetch("/api/admin/blog/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Falha na geração");
      }
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Post Gerado!",
        description: "Redirecionando para edição...",
      });
      setLocation(`/admin/blog/${data.post.id}`);
    },
    onError: (error: Error) => {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const saveSettingsMutation = useMutation({
    mutationFn: async () => {
      // Save Automation Settings
      const payload = {
        ...automationDefaults,
        ...(serverSettings || {}),
        ...autoSettings
      };
      const resAuto = await fetch("/api/admin/settings/blog_automation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!resAuto.ok) throw new Error("Falha ao salvar automação");
      const resp = await resAuto.json();
      return resp;
    },
    onSuccess: async (resp: any) => {
      toast({ title: "Configurações Salvas!", description: "A automação foi atualizada." });
      const mergedImmediate = { ...automationDefaults, ...autoSettings };
      if (resp?.schedulerState) {
        mergedImmediate.schedulerState = resp.schedulerState;
      }
      setAutoSettings(mergedImmediate);
      await queryClient.invalidateQueries({ queryKey: ['blog-automation-settings'] });
      try {
        const res = await fetch("/api/admin/settings/blog_automation");
        if (res.ok) {
          const data = await res.json();
          const mergedFresh = data ? { ...automationDefaults, ...data } : automationDefaults;
          setAutoSettings(mergedFresh);
        }
      } catch {}
    },
    onError: (error: Error) => {
      toast({ title: "Erro", description: error.message, variant: "destructive" });
    }
  });

  const suggestTopic = useMutation({
    mutationFn: async () => {
      // Use tags as context if available
      const tags = getCurrentCategoryTags();
      const context = tags.length > 0 ? `Tags Populares: ${tags.join(", ")}` : "";
      
      const res = await fetch("/api/admin/blog/suggest", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ 
          category: formData.category,
          context // Pass tags as context
        })
      });
      if (!res.ok) throw new Error("Falha ao sugerir");
      return res.json();
    },
    onSuccess: (data) => {
      handleChange("topic", data.topic);
    }
  });

  const triggerAutomation = useMutation({
    mutationFn: async () => {
      const res = await fetch("/api/admin/blog/automation/run", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ manualOverride: true })
      });
      if (!res.ok) throw new Error("Falha ao executar");
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Automação Iniciada",
        description: data.message || "Execução iniciada em segundo plano. Verifique os logs em alguns minutos.",
        variant: "default"
      });
      queryClient.invalidateQueries({ queryKey: ["blog-automation-insights"] });
      queryClient.invalidateQueries({ queryKey: ["blog-automation-settings"] });
    },
    onError: () => {
      toast({
        title: "Erro",
        description: "Não foi possível iniciar a automação manualmente.",
        variant: "destructive"
      });
    }
  });

  const formatTimeAgo = (dateStr: string | null | undefined) => {
    if (!dateStr) return "Nunca";
    const date = new Date(dateStr);
    const now = new Date();
    const diffMs = now.getTime() - date.getTime();
    const diffMins = Math.floor(diffMs / 60000);
    
    if (diffMins < 1) return "Agora mesmo";
    if (diffMins < 60) return `${diffMins} min atrás`;
    const diffHours = Math.floor(diffMins / 60);
    return `${diffHours}h atrás`;
  };

  const calculateNextRun = () => {
    if (!effectiveAutomation.enabled) return "Pausado";
    const next = effectiveAutomation.schedulerState?.lastScheduledAt;
    if (!next) return "Aguardando agendamento";
    return `Próximo: ${formatTimeAgo(next)}`;
  };

  const splitSecondsToHM = (secs?: number) => {
    const totalMins = Math.floor((secs ?? 0) / 60);
    const hours = Math.floor(totalMins / 60);
    const minutes = totalMins % 60;
    return { hours, minutes };
  };

  const [countdown, setCountdown] = useState<string>("");
  useEffect(() => {
    const computeCountdown = () => {
      if (!effectiveAutomation.enabled) {
        setCountdown("--:--:--");
        return;
      }
      const nextStr = effectiveAutomation.schedulerState?.lastScheduledAt;
      if (!nextStr) {
        setCountdown("--:--:--");
        return;
      }
      const target = Number.isFinite(Date.parse(nextStr)) ? Date.parse(nextStr) : new Date(nextStr).getTime();
      if (!Number.isFinite(target)) {
        setCountdown("--:--:--");
        return;
      }
      const now = Date.now();
      const diff = target - now;
      const totalSec = Math.max(0, Math.floor(diff / 1000));
      const hours = Math.floor(totalSec / 3600);
      const minutes = Math.floor((totalSec % 3600) / 60);
      const seconds = totalSec % 60;
      const hh = hours.toString().padStart(2, "0");
      const mm = minutes.toString().padStart(2, "0");
      const ss = seconds.toString().padStart(2, "0");
      setCountdown(`${hh}:${mm}:${ss}`);
    };

    computeCountdown();
    const id = setInterval(computeCountdown, 1000);
    return () => clearInterval(id);
  }, [effectiveAutomation.enabled, effectiveAutomation.schedulerState?.lastScheduledAt]);

  return (
    <AdminLayout>
      <div className="flex flex-col h-full max-w-4xl mx-auto">
        <div className="flex items-center gap-4 mb-6">
          <Button variant="ghost" className="pl-0 mb-4 hover:bg-transparent hover:text-blue-600" onClick={() => setLocation("/admin/blog")}>
            <ArrowLeft className="mr-2 h-4 w-4" />
            Voltar para lista
          </Button>
          <div>
            <h1 className="text-3xl font-bold text-slate-900">IA & Automação</h1>
            <p className="text-slate-500 mt-1">Gerencie a criação de conteúdo assistida por Inteligência Artificial.</p>
          </div>
        </div>

        <Tabs defaultValue="manual" className="space-y-6">
          <TabsList className="bg-white border p-1 h-auto grid grid-cols-3 gap-2">
            <TabsTrigger 
              value="manual" 
              className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 py-2"
            >
              <Bot className="w-4 h-4 mr-2" />
              Gerador Manual
            </TabsTrigger>
            <TabsTrigger 
              value="auto"
              className="data-[state=active]:bg-purple-50 data-[state=active]:text-purple-700 py-2"
            >
              <Wifi className="w-4 h-4 mr-2" />
              Piloto Automático
            </TabsTrigger>
            <TabsTrigger 
              value="logic"
              className="data-[state=active]:bg-slate-100 data-[state=active]:text-slate-700 py-2"
            >
              <BrainCircuit className="w-4 h-4 mr-2" />
              Lógica & Segurança
            </TabsTrigger>
          </TabsList>

          <TabsContent value="manual" className="animate-in fade-in slide-in-from-bottom-2 duration-500">
            <Card className="border-blue-100 shadow-sm">
              <CardHeader>
                <CardTitle className="text-blue-800">Gerar Post Único</CardTitle>
                <CardDescription>
                  Crie um rascunho específico agora mesmo a partir de um tópico.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label>Tópico Principal</Label>
                    <Button 
                      variant="ghost" 
                      size="sm" 
                      className="h-6 text-xs text-blue-600"
                      onClick={() => suggestTopic.mutate()}
                      disabled={suggestTopic.isPending}
                    >
                      {suggestTopic.isPending ? <Loader2 className="w-3 h-3 animate-spin mr-1" /> : <Bot className="w-3 h-3 mr-1" />}
                      Sugerir Tópico
                    </Button>
                  </div>
                  <Input 
                    value={formData.topic} 
                    onChange={(e) => handleChange("topic", e.target.value)}
                    placeholder="Ex: Como otimizar Landing Pages para conversão"
                    className="bg-slate-50"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  <div className="space-y-2">
                    <Label>Categoria</Label>
                    <Select 
                      value={formData.category} 
                      onValueChange={(val) => handleChange("category", val)}
                    >
                      <SelectTrigger className="bg-slate-50">
                        <SelectValue placeholder="Selecione..." />
                      </SelectTrigger>
                      <SelectContent>
                        {BLOG_CATEGORIES.map(c => (
                          <SelectItem key={c.id} value={c.id}>
                            {c.label}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label>Serviço Alvo (CTA)</Label>
                    <Input 
                      value={formData.targetService} 
                      onChange={(e) => handleChange("targetService", e.target.value)}
                      placeholder="Ex: Criação de Sites"
                      className="bg-slate-50"
                    />
                  </div>
                </div>

                {/* SUGGESTED TAGS */}
                <div className="space-y-2">
                  <Label className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                    Tags Sugeridas (Baseadas na Categoria)
                  </Label>
                  <div className="flex flex-wrap gap-2 p-3 bg-slate-50 rounded-lg border border-slate-100">
                    {getCurrentCategoryTags().map(tag => {
                      const isHot = emergingTags && emergingTags[tag] > 0;
                      return (
                        <Badge 
                          key={tag} 
                          variant={isHot ? "default" : "outline"}
                          className={`cursor-pointer transition-colors ${!isHot && 'hover:bg-primary hover:text-white'}`}
                          onClick={() => handleTopicSelection(tag)}
                        >
                          {isHot && <span className="mr-1">🔥</span>}
                          {tag}
                        </Badge>
                      );
                    })}
                    {getCurrentCategoryTags().length === 0 && (
                      <span className="text-xs text-slate-400 italic">Selecione uma categoria para ver tags</span>
                    )}
                  </div>
                </div>

                <div className="space-y-2">
                  <Label>Fontes de Referência (URLs)</Label>
                  {formData.sources.map((source, index) => (
                    <div key={index} className="flex gap-2">
                      <Input 
                        value={source} 
                        onChange={(e) => handleSourceChange(index, e.target.value)}
                        placeholder="https://..."
                        className="bg-slate-50"
                      />
                      <Button variant="ghost" size="icon" onClick={() => removeSource(index)} disabled={formData.sources.length === 1}>
                        <Trash2 className="h-4 w-4 text-muted-foreground hover:text-red-500" />
                      </Button>
                    </div>
                  ))}
                  <Button variant="outline" size="sm" onClick={addSource} className="mt-2 text-blue-600 border-blue-200 hover:bg-blue-50">
                    <Plus className="mr-2 h-4 w-4" /> Adicionar Fonte
                  </Button>
                </div>

                <Button 
                  className="w-full" 
                  onClick={() => generateMutation.mutate()}
                  disabled={generateMutation.isPending || !formData.topic || !formData.category}
                >
                  {generateMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Gerando... (Isso pode levar alguns segundos)
                    </>
                  ) : (
                    <>
                      <Bot className="mr-2 h-4 w-4" />
                      Gerar Rascunho
                    </>
                  )}
                </Button>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="auto" className="animate-in fade-in slide-in-from-bottom-2 duration-500 space-y-6">
            
            {/* LIVE PROGRESS CARD - Only for Manual Triggers */}
            {lastRun?.status === "RUNNING" && lastRun?.decisionSnapshot?.trigger === "manual" && (
              <Card className="border-blue-500 bg-blue-50/50 shadow-md animate-pulse">
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <Loader2 className="w-5 h-5 text-blue-600 animate-spin" />
                      <CardTitle className="text-blue-700">Automação em Andamento</CardTitle>
                    </div>
                    <Badge variant="outline" className="bg-white text-blue-600 border-blue-200">
                      Processando
                    </Badge>
                  </div>
                  <CardDescription className="text-blue-600/80">
                    O robô está trabalhando na geração do seu conteúdo agora mesmo.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="space-y-4">
                    <div className="bg-white p-4 rounded-md border border-blue-100 shadow-sm">
                      <p className="text-sm font-medium text-slate-700 mb-1">Etapa Atual:</p>
                      <p className="text-lg text-blue-800 font-semibold">
                        {lastRun.reason || "Inicializando..."}
                      </p>
                    </div>
                    
                    {/* Live Snapshots */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                      {lastRun.decisionSnapshot?.category && (
                        <div className="bg-white p-2 rounded border border-blue-100">
                          <span className="text-slate-500 block">Categoria</span>
                          <span className="font-medium">{lastRun.decisionSnapshot.category}</span>
                        </div>
                      )}
                      {lastRun.decisionSnapshot?.tag && (
                        <div className="bg-white p-2 rounded border border-blue-100">
                          <span className="text-slate-500 block">Tag Alvo</span>
                          <span className="font-medium">{lastRun.decisionSnapshot.tag}</span>
                        </div>
                      )}
                      {lastRun.generationSnapshot?.finalTopic && (
                        <div className="bg-white p-2 rounded border border-blue-100 col-span-1 md:col-span-3">
                          <span className="text-slate-500 block">Tópico Gerado</span>
                          <span className="font-medium">{lastRun.generationSnapshot.finalTopic}</span>
                        </div>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )}

            {/* STATUS DASHBOARD */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Card className="bg-slate-50 border-slate-200">
                <CardHeader className="p-4 pb-2 flex flex-row items-center justify-between space-y-0">
                  <CardTitle className="text-sm font-medium text-slate-500">Status do Robô</CardTitle>
                  <div className="flex gap-2">
                    {lastRun && (
                       <Button 
                        size="sm" 
                        variant="ghost" 
                        className="h-6 text-xs text-slate-600 hover:text-blue-600"
                        onClick={() => setShowRunDetails(true)}
                      >
                        <Eye className="w-3 h-3 mr-1" />
                        Ver Última
                      </Button>
                    )}
                  </div>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  <div className="flex items-center gap-2 mb-1">
                    <div className={`w-3 h-3 rounded-full ${effectiveAutomation.enabled ? 'bg-green-500 animate-pulse' : 'bg-slate-300'}`} />
                    <span className="text-2xl font-bold text-slate-700">{effectiveAutomation.enabled ? 'Ativo' : 'Pausado'}</span>
                  </div>
                  <div className="text-xs text-slate-500 flex flex-col gap-1">
                     <span className="flex items-center gap-1"><Clock className="w-3 h-3" /> Última verificação: {formatTimeAgo(effectiveAutomation.schedulerState?.lastRunAt)}</span>
                     <span className="flex items-center gap-1 text-blue-600 font-medium"><Activity className="w-3 h-3" /> {calculateNextRun()}</span>
                  </div>
                </CardContent>
              </Card>
              <Card className="bg-slate-50 border-slate-200">
                <CardHeader className="p-4 pb-2">
                  <CardTitle className="text-sm font-medium text-slate-500">Timer de Postagem</CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                  {(() => {
                    const minHM = splitSecondsToHM(effectiveAutomation.intervalMinSeconds);
                    const maxHM = splitSecondsToHM(effectiveAutomation.intervalMaxSeconds);
                    return (
                      <>
                        <div className="text-2xl font-bold text-slate-700">
                        {effectiveAutomation.postingMode || automationDefaults.postingMode || ''}
                      </div>
                      <p className="text-xs text-slate-400 mt-1">
                        {effectiveAutomation.postingMode === 'INTERVAL' ? (
                          <>
                            Intervalo: {minHM.hours}h{minHM.minutes.toString().padStart(2, "0")} – {maxHM.hours}h{maxHM.minutes.toString().padStart(2, "0")}
                          </>
                        ) : (
                          <>Modo SLOTS ativo</>
                        )}
                      </p>
                    </>
                    );
                  })()}
                  <div className="mt-2 text-xs text-slate-500">
                    {effectiveAutomation.schedulerState?.lastScheduledAt ? (
                      <span>Próximo agendado: {formatTimeAgo(effectiveAutomation.schedulerState.lastScheduledAt)}</span>
                    ) : (
                      <span>Aguardando próximo agendamento...</span>
                    )}
                    <div className="mt-1">
                      <span>Contagem regressiva: {countdown || "Calculando..."}</span>
                    </div>
                  </div>
                </CardContent>
              </Card>
              <Card className="bg-slate-50 border-slate-200">
                <CardHeader className="p-4 pb-2">
                  <CardTitle className="text-sm font-medium text-slate-500">Configuração AI</CardTitle>
                </CardHeader>
                <CardContent className="p-4 pt-0">
                   <Button 
                    variant="ghost" 
                    className="p-0 h-auto text-blue-600"
                    onClick={() => setLocation("/admin/settings")}
                  >
                    Gerenciar Chaves & Modelos <ArrowLeft className="ml-1 w-3 h-3 rotate-180" />
                  </Button>
                </CardContent>
              </Card>
            </div>

            <Card className="border-orange-100 shadow-sm">
              <CardHeader>
                <CardTitle className="flex items-center gap-2 text-orange-800">
                  <Wifi className="w-5 h-5" />
                  Regras do Piloto Automático
                </CardTitle>
                <CardDescription>
                  Configure a geração e publicação automática de posts para o blog.
                </CardDescription>
              </CardHeader>
              <CardContent className="space-y-6">
                
                <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg border">
                  <div className="space-y-0.5">
                    <Label className="text-base">Ativar Automação</Label>
                    <p className="text-sm text-slate-500">
                      Habilita o agendamento automático de posts.
                    </p>
                  </div>
                  <Switch 
                      checked={!!effectiveAutomation.enabled}
                      onCheckedChange={(checked) => updateAutomation('enabled', checked)}
                  />
                </div>

                <div className="space-y-4 border p-4 rounded-lg">
                  <div className="flex flex-col space-y-1">
                    <h3 className="text-base font-semibold">Modo & Intervalos</h3>
                    <p className="text-sm text-slate-500">
                      Defina o modo de postagem e o intervalo mínimo/máximo entre publicações (horas e minutos).
                    </p>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="space-y-1">
                      <Label className="text-xs">Modo</Label>
                      <Select
                        value={String(effectiveAutomation.postingMode || automationDefaults.postingMode || "")}
                        onValueChange={(val) => updateAutomation("postingMode", val as 'SLOTS' | 'INTERVAL')}
                      >
                        <SelectTrigger className="h-9">
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="INTERVAL">INTERVAL</SelectItem>
                          <SelectItem value="SLOTS">SLOTS</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>
                    {(() => {
                      const minHM = splitSecondsToHM(effectiveAutomation.intervalMinSeconds);
                      const maxHM = splitSecondsToHM(effectiveAutomation.intervalMaxSeconds);
                      return (
                        <>
                          <div className="space-y-1">
                            <Label className="text-xs">Intervalo mínimo (h:m)</Label>
                            <div className="flex gap-2">
                              <Input
                                type="number"
                                min={0}
                                value={minHM.hours}
                                onChange={(e) => {
                                  const h = parseInt(e.target.value || "0", 10);
                                  if (Number.isNaN(h) || h < 0) return;
                                  const mins = minHM.minutes;
                                  const totalMins = h * 60 + mins;
                                  const secs = Math.max(0, totalMins * 60);
                                  const maxSecs = effectiveAutomation.intervalMaxSeconds ?? secs;
                                  updateAutomation("intervalMinSeconds", secs);
                                  if (maxSecs < secs) {
                                    updateAutomation("intervalMaxSeconds", secs);
                                  }
                                }}
                                className="h-9 w-16"
                              />
                              <Input
                                type="number"
                                min={0}
                                max={59}
                                value={minHM.minutes}
                                onChange={(e) => {
                                  const m = parseInt(e.target.value || "0", 10);
                                  if (Number.isNaN(m) || m < 0 || m > 59) return;
                                  const h = minHM.hours;
                                  const totalMins = h * 60 + m;
                                  const secs = Math.max(0, totalMins * 60);
                                  const maxSecs = effectiveAutomation.intervalMaxSeconds ?? secs;
                                  updateAutomation("intervalMinSeconds", secs);
                                  if (maxSecs < secs) {
                                    updateAutomation("intervalMaxSeconds", secs);
                                  }
                                }}
                                className="h-9 w-16"
                              />
                            </div>
                          </div>
                          <div className="space-y-1">
                            <Label className="text-xs">Intervalo máximo (h:m)</Label>
                            <div className="flex gap-2">
                              <Input
                                type="number"
                                min={0}
                                value={maxHM.hours}
                                onChange={(e) => {
                                  const h = parseInt(e.target.value || "0", 10);
                                  if (Number.isNaN(h) || h < 0) return;
                                  const mins = maxHM.minutes;
                                  const totalMins = h * 60 + mins;
                                  let secs = Math.max(0, totalMins * 60);
                                  const minSecs = effectiveAutomation.intervalMinSeconds ?? secs;
                                  if (secs < minSecs) secs = minSecs;
                                  updateAutomation("intervalMaxSeconds", secs);
                                }}
                                className="h-9 w-16"
                              />
                              <Input
                                type="number"
                                min={0}
                                max={59}
                                value={maxHM.minutes}
                                onChange={(e) => {
                                  const m = parseInt(e.target.value || "0", 10);
                                  if (Number.isNaN(m) || m < 0 || m > 59) return;
                                  const h = maxHM.hours;
                                  const totalMins = h * 60 + m;
                                  let secs = Math.max(0, totalMins * 60);
                                  const minSecs = effectiveAutomation.intervalMinSeconds ?? secs;
                                  if (secs < minSecs) secs = minSecs;
                                  updateAutomation("intervalMaxSeconds", secs);
                                }}
                                className="h-9 w-16"
                              />
                            </div>
                          </div>
                        </>
                      );
                    })()}
                  </div>
                </div>

                {/* Sources */}
                <div className="space-y-4 border p-4 rounded-lg">
                  <div className="flex flex-col space-y-2">
                      <h3 className="text-base font-semibold">Fontes de Conteúdo (Referências)</h3>
                      <p className="text-sm text-slate-500">
                      Adicione URLs de sites confiáveis para o "Editor Chefe" usar como base de pesquisa.
                      </p>
                  </div>
                  
                  <div className="flex gap-2">
                    <Input 
                      value={newSource}
                      onChange={(e) => setNewSource(e.target.value)}
                      placeholder="https://..."
                    />
                    <Button variant="outline" onClick={addAutoSource}>
                      <Plus className="w-4 h-4" />
                    </Button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {(effectiveAutomation.sources || []).map((src: string, i: number) => (
                       <Badge key={i} variant="secondary" className="pl-3 pr-1 py-1 flex gap-2">
                         {src}
                         <Button variant="ghost" size="icon" className="h-4 w-4 hover:bg-red-100 rounded-full" onClick={() => removeAutoSource(src)}>
                            <Trash2 className="w-3 h-3 text-red-500" />
                         </Button>
                       </Badge>
                    ))}
                  </div>
                </div>

                {/* Categories Mode */}
                <div className="space-y-4 border p-4 rounded-lg">
                  <div className="flex flex-col space-y-2">
                    <h3 className="text-base font-semibold">Categorias Permitidas</h3>
                    <p className="text-sm text-slate-500">
                      Quais assuntos o robô pode abordar?
                    </p>
                  </div>
                  
                  <div className="flex items-center gap-4">
                    <div className="flex items-center space-x-2">
                      <Checkbox 
                        id="cat_all" 
                        checked={effectiveAutomation.categoriesMode === 'ALL'}
                        onCheckedChange={(checked) => checked && updateAutomation('categoriesMode', 'ALL')}
                      />
                      <label htmlFor="cat_all" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                        Todas as Categorias
                      </label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox 
                        id="cat_sel" 
                        checked={effectiveAutomation.categoriesMode === 'SELECTED'}
                        onCheckedChange={(checked) => checked && updateAutomation('categoriesMode', 'SELECTED')}
                      />
                      <label htmlFor="cat_sel" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                        Selecionar Manualmente
                      </label>
                    </div>
                  </div>

                  {effectiveAutomation.categoriesMode === 'SELECTED' && (
                    <div className="grid grid-cols-2 gap-2 mt-2 pl-4 border-l-2 border-slate-200">
                      {BLOG_CATEGORIES.map(cat => (
                        <div key={cat.id} className="flex items-center space-x-2">
                          <Checkbox 
                            id={`c_${cat.id}`}
                            checked={(effectiveAutomation.selectedCategories || []).includes(cat.id)}
                            onCheckedChange={(checked) => {
                              const current = effectiveAutomation.selectedCategories || [];
                              const newSel = checked 
                                ? [...current, cat.id]
                                : current.filter((c: string) => c !== cat.id);
                              updateAutomation('selectedCategories', newSel);
                            }}
                          />
                          <label htmlFor={`c_${cat.id}`} className="text-sm">{cat.label}</label>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {/* Tags Mode */}
                <div className="space-y-4 border p-4 rounded-lg">
                  <div className="flex flex-col space-y-2">
                    <h3 className="text-base font-semibold">Tags & Tópicos</h3>
                    <p className="text-sm text-slate-500">
                      Restringir assuntos específicos dentro das categorias?
                    </p>
                  </div>
                  
                  <div className="flex items-center gap-4">
                    <div className="flex items-center space-x-2">
                      <Checkbox 
                        id="tag_all" 
                        checked={effectiveAutomation.tagsMode === 'ALL'}
                        onCheckedChange={(checked) => checked && updateAutomation('tagsMode', 'ALL')}
                      />
                      <label htmlFor="tag_all" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                        Qualquer Tópico Relevante
                      </label>
                    </div>
                    <div className="flex items-center space-x-2">
                      <Checkbox 
                        id="tag_sel" 
                        checked={effectiveAutomation.tagsMode === 'SELECTED'}
                        onCheckedChange={(checked) => checked && updateAutomation('tagsMode', 'SELECTED')}
                      />
                      <label htmlFor="tag_sel" className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                        Restringir Tags
                      </label>
                    </div>
                  </div>

                  {effectiveAutomation.tagsMode === 'SELECTED' && (
                    <div className="mt-2 pl-4 border-l-2 border-slate-200">
                      <p className="text-xs text-orange-600 mb-2">
                        Nota: O sistema priorizará estas tags, mas poderá variar se necessário para manter a qualidade.
                      </p>
                      <p className="text-sm text-slate-400 italic">
                         (Seletor de tags em manutenção - usando modo automático por enquanto)
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex justify-end mt-6">
                  <Button 
                    onClick={() => saveSettingsMutation.mutate()} 
                    disabled={saveSettingsMutation.isPending || !isDirty}
                    className={!isDirty ? "opacity-50 cursor-not-allowed" : ""}
                  >
                    {saveSettingsMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Save className="mr-2 h-4 w-4" />}
                    {isDirty ? "Salvar Alterações" : "Salvo"}
                  </Button>
                </div>
              </CardContent>
            </Card>
          </TabsContent>

          <TabsContent value="logic" className="animate-in fade-in slide-in-from-bottom-2 duration-500 space-y-6">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              
              {/* CARD 1: PIPELINE */}
              <Card className="md:col-span-2 border-slate-200 shadow-sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-slate-800">
                    <BrainCircuit className="w-5 h-5 text-purple-600" />
                    Fluxo de Criação (Pipeline)
                  </CardTitle>
                  <CardDescription>
                    Entenda o caminho que a IA percorre para criar cada postagem.
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="relative flex items-center justify-between text-sm text-slate-600 px-4 py-8 bg-slate-50 rounded-lg border border-slate-100 overflow-x-auto">
                    {/* Step 1 */}
                    <div className="flex flex-col items-center gap-2 min-w-[100px] z-10">
                      <div className="w-10 h-10 rounded-full bg-blue-100 flex items-center justify-center text-blue-600 border border-blue-200">
                        <Search className="w-5 h-5" />
                      </div>
                      <span className="font-semibold text-center">1. Escolha de<br/>Tópico</span>
                      <span className="text-xs text-slate-400 text-center max-w-[120px]">Baseado em erros, tendências ou tags</span>
                    </div>

                    {/* Connector */}
                    <div className="flex-1 h-0.5 bg-slate-200 mx-2 -mt-8"></div>

                    {/* Step 2 */}
                    <div className="flex flex-col items-center gap-2 min-w-[100px] z-10">
                      <div className="w-10 h-10 rounded-full bg-orange-100 flex items-center justify-center text-orange-600 border border-orange-200">
                        <ShieldCheck className="w-5 h-5" />
                      </div>
                      <span className="font-semibold text-center">2. Trava de<br/>Segurança</span>
                      <span className="text-xs text-slate-400 text-center max-w-[120px]">Verifica duplicidade nos últimos 50 posts</span>
                    </div>

                    {/* Connector */}
                    <div className="flex-1 h-0.5 bg-slate-200 mx-2 -mt-8"></div>

                    {/* Step 3 */}
                    <div className="flex flex-col items-center gap-2 min-w-[100px] z-10">
                      <div className="w-10 h-10 rounded-full bg-purple-100 flex items-center justify-center text-purple-600 border border-purple-200">
                        <Bot className="w-5 h-5" />
                      </div>
                      <span className="font-semibold text-center">3. Geração<br/>(IA)</span>
                      <span className="text-xs text-slate-400 text-center max-w-[120px]">Usa fontes + conhecimento para escrever</span>
                    </div>

                    {/* Connector */}
                    <div className="flex-1 h-0.5 bg-slate-200 mx-2 -mt-8"></div>

                    {/* Step 4 */}
                    <div className="flex flex-col items-center gap-2 min-w-[100px] z-10">
                      <div className="w-10 h-10 rounded-full bg-green-100 flex items-center justify-center text-green-600 border border-green-200">
                        <FileText className="w-5 h-5" />
                      </div>
                      <span className="font-semibold text-center">4. Auditoria<br/>SEO</span>
                      <span className="text-xs text-slate-400 text-center max-w-[120px]">Valida estrutura, meta tags e links</span>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* CARD 2: DEDUP RULES */}
              <Card className="border-orange-100 shadow-sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-orange-800">
                    <ShieldCheck className="w-5 h-5" />
                    Travas de Segurança (Anti-Duplicação)
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-slate-600">
                    O sistema verifica cada sugestão de tópico contra os últimos <span className="font-bold text-slate-900">{automationRules?.dedup?.lookbackPosts || 50} posts</span> publicados para evitar repetições.
                  </p>
                  
                  <div className="space-y-3">
                    <div className="flex items-start gap-3 p-3 bg-orange-50 rounded border border-orange-100">
                      <AlertTriangle className="w-5 h-5 text-orange-500 mt-0.5" />
                      <div>
                        <h4 className="font-semibold text-sm text-orange-900">1. Similaridade de Título</h4>
                        <p className="text-xs text-orange-700 mt-1">
                          Bloqueia se o título for mais de <span className="font-bold">{automationRules?.dedup?.titleSimilarityThreshold ? (automationRules.dedup.titleSimilarityThreshold * 100).toFixed(0) : 72}% similar</span> a um post existente.
                          <br/><i>Ex: "Como fazer SEO" vs "Como fazer SEO Básico"</i>
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 p-3 bg-orange-50 rounded border border-orange-100">
                      <AlertTriangle className="w-5 h-5 text-orange-500 mt-0.5" />
                      <div>
                        <h4 className="font-semibold text-sm text-orange-900">2. Sobreposição de Contexto</h4>
                        <p className="text-xs text-orange-700 mt-1">
                          Bloqueia se as tags/keywords forem <span className="font-bold">{automationRules?.dedup?.contextOverlapThreshold ? (automationRules.dedup.contextOverlapThreshold * 100).toFixed(0) : 45}% idênticas</span> a um post recente.
                        </p>
                      </div>
                    </div>

                    <div className="flex items-start gap-3 p-3 bg-orange-50 rounded border border-orange-100">
                      <AlertTriangle className="w-5 h-5 text-orange-500 mt-0.5" />
                      <div>
                        <h4 className="font-semibold text-sm text-orange-900">3. Tentativas de Regeneração</h4>
                        <p className="text-xs text-orange-700 mt-1">
                          O sistema tenta gerar um novo tópico até <span className="font-bold">{automationRules?.dedup?.maxAttempts || 3} vezes</span> antes de desistir do slot para preservar a qualidade.
                        </p>
                      </div>
                    </div>
                  </div>
                </CardContent>
              </Card>

              {/* CARD 3: SEO AUDIT RULES */}
              <Card className="border-green-100 shadow-sm">
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-green-800">
                    <CheckCircle2 className="w-5 h-5" />
                    Auditoria de Qualidade (SEO Gate)
                  </CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <p className="text-sm text-slate-600">
                    Antes de publicar, um "Auditor Virtual" verifica se o post atende aos critérios mínimos de qualidade definidos no backend.
                  </p>
                  
                  <div className="grid grid-cols-1 gap-2">
                    {[
                      `Mínimo de ${automationRules?.seoGate?.minH2 || 4} seções (H2)`,
                      `Meta Title < ${automationRules?.seoGate?.metaTitleMax || 60} caracteres`,
                      `Meta Description entre ${automationRules?.seoGate?.metaDescMin || 140}-${automationRules?.seoGate?.metaDescMax || 165} chars`,
                      "Seção obrigatória: 'Quando usar'",
                      "Seção obrigatória: 'Erros comuns'",
                      `Mínimo de ${automationRules?.seoGate?.minInternalLinks || 3} Links Internos`,
                      automationRules?.seoGate?.requireCTA ? "Presença de Call-to-Action (CTA)" : "CTA Opcional"
                    ].map((rule, i) => (
                      <div key={i} className="flex items-center gap-2 text-sm text-slate-700 p-2 bg-green-50 rounded border border-green-100">
                        <div className="w-1.5 h-1.5 rounded-full bg-green-500" />
                        {rule}
                      </div>
                    ))}
                  </div>
                  <p className="text-xs text-slate-500 mt-2 italic">
                    * Posts que falham nestes testes ficam como "Rascunho" ou "Revisão" e não vão ao ar automaticamente.
                  </p>
                </CardContent>
              </Card>

              {/* CARD 4: SELECTION LOGIC */}
              <Card className="md:col-span-2 border-slate-200 shadow-sm">
                 <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-slate-800">
                    <Activity className="w-5 h-5 text-blue-600" />
                    Como o Robô Escolhe o que Escrever?
                  </CardTitle>
                  <CardDescription>
                    Lógica de decisão para seleção de Categoria e Tag.
                  </CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-1 md:grid-cols-2 gap-6">
                  <div className={`p-4 rounded-lg border ${effectiveAutomation.categoriesMode === 'ALL' ? 'bg-blue-50 border-blue-200 ring-2 ring-blue-100' : 'bg-slate-50 border-slate-100 opacity-60'}`}>
                    <div className="flex items-center gap-2 mb-2">
                      <div className={`w-3 h-3 rounded-full ${effectiveAutomation.categoriesMode === 'ALL' ? 'bg-blue-500' : 'bg-slate-300'}`} />
                      <h4 className="font-semibold text-slate-900">Modo Inteligente (Frequency-Driven)</h4>
                    </div>
                    <p className="text-sm text-slate-600 mb-2">
                      Analisa os <strong>Diagnósticos de Oportunidade</strong> para identificar quais categorias e tags estão com maior demanda ou erros frequentes.
                    </p>
                    <ul className="text-xs text-slate-500 list-disc list-inside space-y-1">
                      <li>Calcula pesos baseados na frequência de diagnósticos</li>
                      <li>Prioriza tags "quentes" (Emerging Tags)</li>
                      <li>Fallback para Round-Robin se não houver dados suficientes</li>
                    </ul>
                  </div>

                  <div className={`p-4 rounded-lg border ${effectiveAutomation.categoriesMode === 'SELECTED' ? 'bg-blue-50 border-blue-200 ring-2 ring-blue-100' : 'bg-slate-50 border-slate-100 opacity-60'}`}>
                    <div className="flex items-center gap-2 mb-2">
                      <div className={`w-3 h-3 rounded-full ${effectiveAutomation.categoriesMode === 'SELECTED' ? 'bg-blue-500' : 'bg-slate-300'}`} />
                      <h4 className="font-semibold text-slate-900">Modo Manual (Round-Robin)</h4>
                    </div>
                    <p className="text-sm text-slate-600 mb-2">
                      Segue uma lista fixa de categorias selecionadas por você, alternando sequencialmente entre elas.
                    </p>
                    <ul className="text-xs text-slate-500 list-disc list-inside space-y-1">
                      <li>Respeita a ordem das categorias selecionadas</li>
                      <li>Alterna as tags de cada categoria sequencialmente</li>
                      <li>Garante cobertura igualitária de tópicos</li>
                    </ul>
                  </div>
                </CardContent>
              </Card>

              {/* CARD 4: PROMPT TEMPLATE */}
              <Card className="md:col-span-2 border-slate-200 shadow-sm">
                 <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-slate-800">
                    <FileText className="w-5 h-5 text-blue-600" />
                    Prompt do Editor Chefe
                  </CardTitle>
                  <CardDescription>
                    Estrutura base utilizada para orientar a Inteligência Artificial na escrita. (Carregado do Backend)
                  </CardDescription>
                </CardHeader>
                <CardContent>
                  <div className="bg-slate-900 text-slate-300 p-4 rounded-lg font-mono text-xs overflow-x-auto whitespace-pre-wrap">
                    {automationRules?.systemPrompt || "Carregando prompt do servidor..."}
                  </div>
                </CardContent>
              </Card>

              {/* MODAL: LAST RUN DETAILS */}
              <Dialog open={showRunDetails} onOpenChange={setShowRunDetails}>
                <DialogContent className="max-w-3xl max-h-[80vh] overflow-y-auto">
                  <DialogHeader>
                    <DialogTitle>Detalhes da Última Execução</DialogTitle>
                    <DialogDescription>
                      Log técnico da última vez que o robô tentou criar um post.
                    </DialogDescription>
                  </DialogHeader>
                  
                  {lastRun ? (
                    <div className="space-y-4 text-sm">
                      <div className="grid grid-cols-2 gap-4">
                        <div className="p-3 bg-slate-50 rounded border">
                          <span className="text-xs text-slate-500 block">Status</span>
                          <Badge variant={lastRun.status === 'SUCCESS' ? 'default' : 'destructive'}>{lastRun.status}</Badge>
                        </div>
                         <div className="p-3 bg-slate-50 rounded border">
                          <span className="text-xs text-slate-500 block">Data</span>
                          <span className="font-mono">{new Date(lastRun.finishedAt).toLocaleString()}</span>
                        </div>
                      </div>

                      {lastRun.reason && (
                        <div className="p-3 bg-orange-50 text-orange-800 rounded border border-orange-100">
                          <strong>Mensagem:</strong> {lastRun.reason}
                        </div>
                      )}

                      <div className="space-y-2">
                        <h4 className="font-semibold border-b pb-1">Decisão (O que fazer?)</h4>
                        <pre className="bg-slate-950 text-slate-50 p-3 rounded text-xs overflow-x-auto">
                          {JSON.stringify(lastRun.decisionSnapshot, null, 2)}
                        </pre>
                      </div>

                      {lastRun.generationSnapshot && (
                        <div className="space-y-2">
                          <h4 className="font-semibold border-b pb-1">Geração & Validação</h4>
                          <div className="grid grid-cols-1 gap-2">
                             {lastRun.generationSnapshot.finalTopic && (
                               <div className="p-2 bg-blue-50 border border-blue-100 rounded">
                                 <span className="font-bold text-blue-800">Tópico Escolhido:</span> {lastRun.generationSnapshot.finalTopic}
                               </div>
                             )}
                             {lastRun.generationSnapshot.seoValidation && (
                               <div className="p-2 bg-slate-50 border rounded">
                                 <span className="font-bold">Auditoria SEO:</span> 
                                 <pre className="text-xs mt-1">{JSON.stringify(lastRun.generationSnapshot.seoValidation, null, 2)}</pre>
                               </div>
                             )}
                          </div>
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="py-8 text-center text-slate-500">Nenhum registro encontrado.</div>
                  )}
                </DialogContent>
              </Dialog>

            </div>
          </TabsContent>
        </Tabs>
      </div>
    </AdminLayout>
  );
}
