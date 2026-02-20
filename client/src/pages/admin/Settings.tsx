
import { useState, useEffect, useMemo } from "react";
import AdminLayout from "@/layouts/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Loader2, Key, Bot, Shield, Database, Ruler, Wifi, Plus, X, Globe } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { Switch } from "@/components/ui/switch";
import { BLOG_CATEGORIES } from "@shared/constants";

interface AutomationSettings {
  enabled?: boolean;
  postsPerDay?: number;
  categoriesMode?: 'ALL' | 'SELECTED';
  selectedCategories?: string[];
  tagsMode?: 'ALL' | 'SELECTED';
  selectedTags?: Record<string, string[]>;
  sources?: string[];
  timezone?: string;
  activeWindowStart?: number;
  activeWindowEnd?: number;
  postingMode?: 'SLOTS' | 'INTERVAL';
  intervalMinSeconds?: number;
  intervalMaxSeconds?: number;
}

interface AIProviderConfig {
  provider: "openai" | "openrouter";
  apiKey: string;
  model: string;
  validated?: boolean;
}

interface AIConfig {
  primary: AIProviderConfig;
  fallback1: AIProviderConfig;
  fallback2: AIProviderConfig;
}

const DEFAULT_AI_CONFIG: AIConfig = {
  primary: { provider: "openai", apiKey: "", model: "gpt-4o" },
  fallback1: { provider: "openrouter", apiKey: "", model: "anthropic/claude-3-sonnet" },
  fallback2: { provider: "openrouter", apiKey: "", model: "meta-llama/llama-3-70b-instruct" }
};

export default function AdminSettings() {
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const [aiConfig, setAiConfig] = useState<AIConfig>(DEFAULT_AI_CONFIG);
  const [automationConfig, setAutomationConfig] = useState<AutomationSettings>({});
  const [validationStatus, setValidationStatus] = useState<Record<string, { valid: boolean; error?: string }>>({
    primary: { valid: false },
    fallback1: { valid: false },
    fallback2: { valid: false }
  });
  const [isTestingAll, setIsTestingAll] = useState(false);
  const [authors, setAuthors] = useState<Array<{ name: string; role: string; bio?: string; avatarUrl?: string }>>([]);
  const [serperKey, setSerperKey] = useState<string>("");

  const { data: serverAiConfig, isLoading: isLoadingConfig } = useQuery<AIConfig>({
    queryKey: ['settings', 'ai_config'],
    queryFn: async () => {
      // Try to fetch new config first
      const res = await fetch("/api/admin/settings/ai_config");
      if (res.ok) {
        const data = await res.json();
        if (data && data.primary) return data;
      }
      
      // Fallback: try to migrate old key if exists
      const resOld = await fetch("/api/admin/settings/openai_api_key");
      if (resOld.ok) {
        const data = await resOld.json();
        const oldKey = data?.key || (typeof data === 'string' ? data : "");
        if (oldKey) {
          return {
            ...DEFAULT_AI_CONFIG,
            primary: { ...DEFAULT_AI_CONFIG.primary, apiKey: oldKey }
          };
        }
      }
      
      return DEFAULT_AI_CONFIG;
    }
  });

  const { data: serverAutomationConfig } = useQuery<AutomationSettings | null>({
    queryKey: ['settings', 'blog_automation'],
    queryFn: async () => {
      const res = await fetch("/api/admin/settings/blog_automation");
      if (res.ok) {
        const data = await res.json();
        if (data) return data;
      }
      return null;
    }
  });

  const { data: automationRules } = useQuery({
    queryKey: ['blog-automation-rules'],
    queryFn: async () => {
      const res = await fetch("/api/admin/blog/automation/rules");
      if (!res.ok) return null;
      return res.json();
    }
  });

  const { data: automationState } = useQuery<any>({
    queryKey: ['/api/admin/settings/blog_automation_state'],
  });

  const { data: dynamicTags } = useQuery<Array<{ tag: string, count: number, categoryId: string }>>({
    queryKey: ['/api/admin/diagnostics/tags'],
    queryFn: async () => {
      const res = await fetch("/api/admin/diagnostics/tags");
      if (res.ok) return res.json();
      return [];
    }
  });

  const { data: serverAuthors } = useQuery<Array<{ name: string; role: string; bio?: string; avatarUrl?: string }>>({
    queryKey: ['settings', 'blog_authors'],
    queryFn: async () => {
      const res = await fetch("/api/admin/settings/blog_authors");
      if (res.ok) return res.json();
      return [];
    }
  });

  const { data: serverSerper } = useQuery<string>({
    queryKey: ['settings', 'serper_api_key'],
    queryFn: async () => {
      const res = await fetch("/api/admin/settings/serper_api_key");
      if (res.ok) {
        const data = await res.json();
        return typeof data === "string" ? data : (data?.key || "");
      }
      return "";
    }
  });

  const { data: serperStatus } = useQuery<{ configured: boolean; source: 'env' | 'db' | null }>({
    queryKey: ['settings', 'serper_status'],
    queryFn: async () => {
      const res = await fetch("/api/admin/serper-status");
      if (res.ok) return res.json();
      return { configured: false, source: null };
    }
  });

  // Helper to merge default and dynamic tags
  const getCategoryTags = (catId: string, defaultTags: readonly string[]) => {
    const dynamic = dynamicTags
      ?.filter(d => d.categoryId === catId)
      .map(d => d.tag) || [];
    
    // Merge and deduplicate
    return Array.from(new Set([...defaultTags, ...dynamic]));
  };

  const [newSource, setNewSource] = useState("");

  const addSource = () => {
    const currentSources = effectiveAutomation.sources || [];
    if (newSource && !currentSources.includes(newSource)) {
      setAutomationConfig(prev => ({
        ...prev,
        sources: [...currentSources, newSource]
      }));
      setNewSource("");
      setIsDirty(true);
    }
  };

  const removeSource = (source: string) => {
    setAutomationConfig(prev => ({
      ...prev,
      sources: (prev.sources || []).filter(s => s !== source)
    }));
    setIsDirty(true);
  };

  const [isDirty, setIsDirty] = useState(false);

  useEffect(() => {
    if (serverAiConfig) {
      setAiConfig(serverAiConfig);
      // Don't reset dirty here if we want independent saving, but usually we do.
      // We will handle dirty state per tab or globally. For now globally is fine.
    }
    
    // Initialize validation status from persisted config
      const initialStatus: Record<string, { valid: boolean; error?: string }> = {
        primary: { valid: !!serverAiConfig?.primary?.validated },
        fallback1: { valid: !!serverAiConfig?.fallback1?.validated },
        fallback2: { valid: !!serverAiConfig?.fallback2?.validated }
      };
      setValidationStatus(initialStatus);
  }, [serverAiConfig]);

  const automationDefaults = useMemo(() => automationRules?.defaults || {}, [automationRules]);
  const mergedAutomationSettings = useMemo(() => {
    return serverAutomationConfig ? { ...automationDefaults, ...serverAutomationConfig } : automationDefaults;
  }, [serverAutomationConfig, automationDefaults]);
  const effectiveAutomation = useMemo(() => ({ ...automationDefaults, ...automationConfig }), [automationDefaults, automationConfig]);

  useEffect(() => {
    if (Object.keys(mergedAutomationSettings).length > 0) {
      setAutomationConfig(mergedAutomationSettings);
    }
  }, [mergedAutomationSettings]);

  useEffect(() => {
    if (serverAuthors && Array.isArray(serverAuthors)) {
      setAuthors(serverAuthors);
    }
  }, [serverAuthors]);

  useEffect(() => {
    (async () => {
      if (authors.length === 0) {
        try {
          const res = await fetch("/api/blog/authors");
          if (res.ok) {
            const data = await res.json();
            if (Array.isArray(data) && data.length > 0) {
              setAuthors(data);
            }
          }
        } catch {}
      }
    })();
  }, [authors.length]);
  useEffect(() => {
    if (!serperKey) {
      if (serverSerper) {
        setSerperKey(serverSerper);
      } else if (serperStatus?.source === 'env') {
        setSerperKey("Chave ativa via ENV (não exibida)");
      }
    }
  }, [serverSerper, serperStatus, serperKey]);
  const saveConfigMutation = useMutation({
    mutationFn: async (config: AIConfig) => {
      const res = await fetch("/api/admin/settings/ai_config", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config)
      });
      if (!res.ok) throw new Error("Falha ao salvar configuração");
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Configuração Salva!", description: "As configurações de IA foram atualizadas com sucesso." });
      queryClient.invalidateQueries({ queryKey: ['ai-config'] });
      queryClient.invalidateQueries({ queryKey: ['system-status'] });
      setIsDirty(false); // Reset dirty state on success
    },
    onError: () => {
      toast({ title: "Erro", description: "Não foi possível salvar as configurações.", variant: "destructive" });
    }
  });

  const saveAutomationMutation = useMutation({
    mutationFn: async () => {
      const payload = {
        ...automationDefaults,
        ...(serverAutomationConfig || {}),
        ...automationConfig
      };
      const res = await fetch("/api/admin/settings/blog_automation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });
      if (!res.ok) throw new Error("Falha ao salvar configuração");
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Configuração Salva!", description: "As configurações de automação foram atualizadas com sucesso." });
      queryClient.invalidateQueries({ queryKey: ['settings', 'blog_automation'] });
    },
    onError: () => {
      toast({ title: "Erro", description: "Não foi possível salvar as configurações.", variant: "destructive" });
    }
  });

  const saveAuthorsMutation = useMutation({
    mutationFn: async (list: Array<{ name: string; role: string; bio?: string; avatarUrl?: string }>) => {
      const res = await fetch("/api/admin/settings/blog_authors", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(list)
      });
      if (!res.ok) throw new Error("Falha ao salvar autores");
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Autores atualizados!", description: "Lista de autores salva com sucesso." });
      queryClient.invalidateQueries({ queryKey: ['settings', 'blog_authors'] });
      setIsDirty(false);
    }
  });

  const uploadAvatarMutation = useMutation({
    mutationFn: async ({ index, file }: { index: number; file: File }) => {
      const toDataUrl = (file: File) =>
        new Promise<string>((resolve, reject) => {
          const reader = new FileReader();
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = (e) => reject(e);
          reader.readAsDataURL(file);
        });

      const dataUrl = await toDataUrl(file);

      const res = await fetch("/api/admin/upload/author-avatar", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fileName: file.name,
          dataUrl
        })
      });

      const text = await res.text();

      if (!res.ok) {
        let message = "Falha ao enviar imagem";
        try {
          const errJson = text ? JSON.parse(text) : null;
          if (errJson?.message) {
            message = errJson.message;
          }
        } catch {
          if (text.trim().toLowerCase().startsWith("<!doctype")) {
            message = "Resposta inválida do servidor (HTML). Recarregue a página ou reinicie o servidor.";
          }
        }
        throw new Error(message);
      }

      let data: any = null;
      try {
        data = text ? JSON.parse(text) : null;
      } catch {
        if (text.trim().toLowerCase().startsWith("<!doctype")) {
          throw new Error("Resposta inválida do servidor (HTML). Recarregue a página ou reinicie o servidor.");
        }
        throw new Error("Resposta inesperada do servidor ao enviar imagem.");
      }

      if (!data?.url) {
        throw new Error("Servidor não retornou a URL da imagem.");
      }

      return { index, url: data.url as string };
    },
    onSuccess: (result) => {
      updateAuthor(result.index, "avatarUrl", result.url);
      toast({
        title: "Imagem atualizada",
        description: "Foto do autor atualizada com sucesso."
      });
    },
    onError: (error: any) => {
      toast({
        title: "Erro ao enviar",
        description: error?.message || "Não foi possível enviar a imagem.",
        variant: "destructive"
      });
    }
  });

  const saveSerperMutation = useMutation({
    mutationFn: async (key: string) => {
      const res = await fetch("/api/admin/settings/serper_api_key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key })
      });
      if (!res.ok) throw new Error("Falha ao salvar chave Serper");
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "Chave Serper salva!", description: "Configuração de imagens atualizada." });
      queryClient.invalidateQueries({ queryKey: ['settings', 'serper_api_key'] });
      setIsDirty(false);
    }
  });

  const testConnectionMutation = useMutation({
    mutationFn: async (config: AIConfig) => {
      const res = await fetch("/api/admin/test-ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(config)
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Falha ao testar conexão");
      return data;
    },
    onSuccess: (data, variables) => {
      // Find which slot was tested based on the config structure
      // Note: This logic assumes we test one slot at a time by putting it in 'primary' or by knowing context
      // But here we might want to pass the slot name in context if possible, or just handle it in the caller.
      // Since this mutation is generic, let's handle the status update in the caller or create a specialized function.
    },
    onError: (error) => {
      // Handled in caller
    }
  });

  const runTestForSlot = async (slot: keyof AIConfig) => {
    const configItem = aiConfig[slot];
    if (!configItem.apiKey) return false;

    // Construct a temporary config where the target slot is the primary one
    // This forces the backend to test this specific provider
    const tempConfig: AIConfig = {
      ...DEFAULT_AI_CONFIG,
      primary: configItem
    };

    try {
      await testConnectionMutation.mutateAsync(tempConfig);
      setValidationStatus(prev => ({ ...prev, [slot]: { valid: true, error: undefined } }));
      return true;
    } catch (error) {
      setValidationStatus(prev => ({ ...prev, [slot]: { valid: false, error: (error as Error).message } }));
      return false;
    }
  };

  const handleSaveAndTest = async () => {
    setIsTestingAll(true);
    let allPassed = true;
    const slots: (keyof AIConfig)[] = ['primary', 'fallback1', 'fallback2'];
    
    // Don't reset all statuses. Keep existing valid ones.
    // setValidationStatus({ primary: false, fallback1: false, fallback2: false });

    // Use a local variable to track the *latest* config state during this loop
    // Deep copy to avoid reference issues
    let currentConfigToSave = JSON.parse(JSON.stringify(aiConfig));

    for (const slot of slots) {
      if (currentConfigToSave[slot].apiKey) {
        // Optimization: Check if already valid in current state
        if (validationStatus[slot].valid) {
            currentConfigToSave[slot].validated = true;
            continue;
        }

        const passed = await runTestForSlot(slot);
        if (!passed) {
            allPassed = false;
            currentConfigToSave[slot].validated = false;
        } else {
            currentConfigToSave[slot].validated = true;
        }
      }
    }

    if (!allPassed) {
      toast({
        title: "Atenção",
        description: "Algumas conexões falharam. Salvando configurações mesmo assim...",
        variant: "destructive"
      });
    } else {
        toast({
            title: "Tudo certo!",
            description: "Todas as chaves configuradas foram validadas.",
            className: "bg-green-50 border-green-200"
        });
    }

    saveConfigMutation.mutate(currentConfigToSave);
    setIsTestingAll(false);
  };

  const [validationErrors, setValidationErrors] = useState<Record<string, string | undefined>>({});

  const validateInput = (slot: keyof AIConfig, value: string) => {
    // Check for duplicate prefixes which indicate double paste
    const openRouterPrefixCount = (value.match(/sk-or-v1-/g) || []).length;
    const openAiPrefixCount = (value.match(/sk-proj-/g) || []).length;
    
    // Basic heuristics
    if (openRouterPrefixCount > 1) {
        return "A chave parece duplicada (colada 2x). Apague e cole novamente.";
    }
    if (openAiPrefixCount > 1) {
        return "A chave parece duplicada (colada 2x). Apague e cole novamente.";
    }
    
    // Check for spaces
    if (value.includes(" ")) {
        return "A chave não deve conter espaços.";
    }
    
    return undefined;
  };

  const updateConfig = (slot: keyof AIConfig, field: keyof AIProviderConfig, value: string) => {
    setAiConfig(prev => ({
      ...prev,
      [slot]: { ...prev[slot], [field]: value, validated: false } // Invalidate when changed
    }));
    
    setIsDirty(true); // Mark as dirty
    
    // Reset validation when changed
    setValidationStatus(prev => ({ ...prev, [slot]: { valid: false, error: undefined } }));

    // Real-time input validation for API Key
    if (field === 'apiKey') {
        const error = validateInput(slot, value);
        setValidationErrors(prev => ({ ...prev, [slot]: error }));
    }
  };

  const updateAutomation = (field: keyof AutomationSettings, value: any) => {
    setAutomationConfig(prev => ({ ...prev, [field]: value }));
    setIsDirty(true);
  };

  const addAuthor = () => {
    setAuthors(prev => [...prev, { name: "", role: "", bio: "", avatarUrl: "" }]);
    setIsDirty(true);
  };

  const removeAuthor = (index: number) => {
    setAuthors(prev => prev.filter((_, i) => i !== index));
    setIsDirty(true);
  };

  const updateAuthor = (index: number, field: 'name' | 'role' | 'bio' | 'avatarUrl', value: string) => {
    setAuthors(prev => {
      const next = [...prev];
      next[index] = { ...next[index], [field]: value };
      return next;
    });
    setIsDirty(true);
  };

  const renderProviderSlot = (slot: keyof AIConfig, title: string, description: string) => {
    const config = aiConfig[slot];
    const status = validationStatus[slot];
    const isValidated = status.valid;
    const hasKey = !!config.apiKey;

    return (
      <div className="p-4 border rounded-lg bg-slate-50 space-y-4">
        <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
                <div className={`w-2 h-2 rounded-full transition-colors ${isValidated ? "bg-green-500" : "bg-slate-300"}`} />
                <h4 className="font-semibold text-sm uppercase text-slate-700">{title}</h4>
            </div>
            {hasKey && (
                <div className="flex flex-col items-end">
                  <Badge variant={isValidated ? "default" : "outline"} className={isValidated ? "bg-green-600 hover:bg-green-700" : "text-slate-500 border-slate-300"}>
                      {isValidated ? "Conectado" : "Não Validado"}
                  </Badge>
                  {!isValidated && status.error && (
                    <span className="text-[10px] text-red-500 mt-1 max-w-[200px] text-right truncate" title={status.error}>
                      {status.error}
                    </span>
                  )}
                </div>
            )}
        </div>
        
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="space-y-2">
            <Label className="text-xs">Provedor</Label>
            <Select 
              value={config.provider} 
              onValueChange={(val: "openai" | "openrouter") => updateConfig(slot, "provider", val)}
            >
              <SelectTrigger className="h-9">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="openai">OpenAI (Oficial)</SelectItem>
                <SelectItem value="openrouter">OpenRouter</SelectItem>
              </SelectContent>
            </Select>
          </div>

          <div className="space-y-2">
            <Label className="text-xs">Modelo (ID)</Label>
            <Input 
              className="h-9" 
              value={config.model} 
              onChange={(e) => updateConfig(slot, "model", e.target.value)}
              placeholder="Ex: gpt-4o"
            />
          </div>

          <div className="space-y-2">
            <Label className="text-xs">API Key</Label>
            <Input 
              type="password" 
              className="h-9" 
              value={config.apiKey} 
              onChange={(e) => updateConfig(slot, "apiKey", e.target.value)}
              placeholder="sk-..." 
            />
          </div>
        </div>
      </div>
    );
  };

  return (
    <AdminLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900">Configurações do Sistema</h1>
        <p className="text-slate-500 mt-2">Regras de negócio, integrações e políticas.</p>
      </div>

      <Tabs defaultValue="ia" className="space-y-6">
        <TabsList className="bg-white border p-1 h-auto grid grid-cols-2 md:grid-cols-5 gap-2">
          <TabsTrigger value="ia" className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700 py-2">
            <Bot className="w-4 h-4 mr-2" />
            Inteligência Artificial
          </TabsTrigger>
          <TabsTrigger value="automacao" className="data-[state=active]:bg-orange-50 data-[state=active]:text-orange-700 py-2">
            <Wifi className="w-4 h-4 mr-2" />
            Automação Blog
          </TabsTrigger>
          <TabsTrigger value="politica" className="data-[state=active]:bg-purple-50 data-[state=active]:text-purple-700 py-2">
            <Shield className="w-4 h-4 mr-2" />
            Políticas & Privacidade
          </TabsTrigger>
          <TabsTrigger value="campos" className="data-[state=active]:bg-emerald-50 data-[state=active]:text-emerald-700 py-2">
            <Database className="w-4 h-4 mr-2" />
            Campos Coletados
          </TabsTrigger>
          <TabsTrigger value="criterios" className="data-[state=active]:bg-amber-50 data-[state=active]:text-amber-700 py-2">
            <Ruler className="w-4 h-4 mr-2" />
            Critérios de Score
          </TabsTrigger>
        </TabsList>

        <TabsContent value="ia" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
          <Card className="border-blue-100 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-blue-800">
                <Bot className="w-5 h-5" />
                Inteligência Artificial & Redundância
              </CardTitle>
              <CardDescription>
                Configure o provedor principal e até 2 fallbacks para garantir que a geração de conteúdo nunca pare.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {renderProviderSlot("primary", "Provedor Principal", "A primeira opção a ser tentada.")}
              {renderProviderSlot("fallback1", "Fallback #1", "Será usado se o principal falhar.")}
              {renderProviderSlot("fallback2", "Fallback #2", "Último recurso caso os anteriores falhem.")}

              <div className="flex justify-end pt-4 gap-3">
                <Button 
                  onClick={handleSaveAndTest} 
                  disabled={!isDirty || isTestingAll || saveConfigMutation.isPending}
                  className="w-full md:w-auto"
                >
                  {(isTestingAll || saveConfigMutation.isPending) ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Validando e Salvando...
                    </>
                  ) : (
                    <>
                      <Key className="mr-2 h-4 w-4" />
                      Salvar Configurações de IA
                    </>
                  )}
                </Button>
              </div>
              
              <p className="text-xs text-center text-slate-500 mt-2">
                As chaves são armazenadas com segurança. Recomenda-se usar modelos diferentes para maior resiliência.
              </p>
            </CardContent>
          </Card>
          <Card className="border-green-100 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-green-800">
                <Globe className="w-5 h-5" />
                Imagens (Serper)
              </CardTitle>
              <CardDescription>Configure a chave do Serper para busca de imagens.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="text-xs">
                {serperStatus?.configured ? (
                  <span className="inline-flex items-center gap-2 px-2 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    Ativo no servidor ({serperStatus.source === 'env' ? 'ENV' : 'Banco'})
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-2 px-2 py-1 rounded-full bg-slate-50 text-slate-600 border border-slate-200">
                    Nenhuma chave ativa detectada
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-2 md:col-span-2">
                  <Label className="text-xs">SERPER API Key</Label>
                  <Input 
                    type="password" 
                    className="h-9" 
                    value={serperKey} 
                    onChange={(e) => { setSerperKey(e.target.value); setIsDirty(true); }} 
                    placeholder="..." 
                  />
                </div>
                <div className="flex items-end">
                  <Button 
                    onClick={() => saveSerperMutation.mutate(serperKey)} 
                    disabled={
                      saveSerperMutation.isPending ||
                      !serperKey ||
                      (serperStatus?.source === 'env' && !serverSerper && serperKey === "Chave ativa via ENV (não exibida)") ||
                      (!!serverSerper && serperKey === serverSerper)
                    }
                    className="w-full md:w-auto"
                  >
                    <Key className="mr-2 h-4 w-4" />
                    Salvar Chave
                  </Button>
                </div>
              </div>
              <p className="text-xs text-slate-500">Usado para imagens do blog com filtro de domínios seguros.</p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="automacao" className="space-y-6 animate-in fade-in slide-in-from-bottom-2 duration-500">
          <Card className="border-orange-100 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-orange-800">
                <Wifi className="w-5 h-5" />
                Piloto Automático de Conteúdo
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
                    placeholder="https://exemplo.com/blog" 
                    value={newSource}
                    onChange={(e) => setNewSource(e.target.value)}
                    onKeyDown={(e) => e.key === 'Enter' && addSource()}
                    disabled={!effectiveAutomation.enabled}
                  />
                  <Button onClick={addSource} disabled={!effectiveAutomation.enabled || !newSource} variant="outline">
                    <Plus className="h-4 w-4 mr-2" /> Adicionar
                  </Button>
                </div>

                <div className="flex flex-wrap gap-2 mt-2 min-h-[40px] p-2 bg-slate-50 rounded border border-dashed">
                  {(effectiveAutomation.sources || []).length === 0 && (
                    <span className="text-sm text-slate-400 italic flex items-center h-full">Nenhuma fonte específica configurada (usará conhecimento geral).</span>
                  )}
                  {(effectiveAutomation.sources || []).map((source: string) => (
                    <Badge key={source} variant="secondary" className="pl-2 pr-1 py-1 flex items-center gap-1 bg-white border">
                      <span className="truncate max-w-[200px] text-xs">{source}</span>
                      <Button 
                        variant="ghost" 
                        size="icon" 
                        className="h-4 w-4 rounded-full hover:bg-red-50 hover:text-red-500"
                        onClick={() => removeSource(source)}
                      >
                        <X className="h-3 w-3" />
                      </Button>
                    </Badge>
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg border">
                <div className="space-y-0.5">
                  <Label className="text-base">Frequência de Postagem</Label>
                  <p className="text-sm text-slate-500">
                    Quantidade de posts por dia (1 a 12).
                  </p>
                </div>
                <div className="flex items-center gap-2">
                    <Input 
                        type="number" 
                        min={1} 
                        max={12} 
                        className="w-20 text-center" 
                        value={effectiveAutomation.postsPerDay ?? 1}
                        onChange={(e) => updateAutomation('postsPerDay', parseInt(e.target.value) || 1)}
                    />
                    <span className="text-sm text-slate-500">posts/dia</span>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Categorias */}
                <div className="space-y-4 border p-4 rounded-lg">
                    <div className="flex items-center justify-between">
                        <Label>Modo de Categorias</Label>
                        <Select 
                            value={effectiveAutomation.categoriesMode} 
                            onValueChange={(val: 'ALL' | 'SELECTED') => updateAutomation('categoriesMode', val)}
                        >
                            <SelectTrigger className="w-[140px]">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="ALL">Todas</SelectItem>
                                <SelectItem value="SELECTED">Selecionadas</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                    
                    {effectiveAutomation.categoriesMode === 'SELECTED' && (
                        <div className="space-y-2 mt-2 max-h-48 overflow-y-auto p-2 bg-slate-50 rounded border">
                            {BLOG_CATEGORIES.map(cat => (
                                <div key={cat.id} className="flex items-center space-x-2">
                                    <Checkbox 
                                        id={`cat-${cat.id}`}
                                        checked={(effectiveAutomation.selectedCategories || []).includes(cat.id)}
                                        onCheckedChange={(checked) => {
                                            const current = effectiveAutomation.selectedCategories || [];
                                            const newSelected = checked 
                                                ? [...current, cat.id]
                                                : current.filter((id: string) => id !== cat.id);
                                            updateAutomation('selectedCategories', newSelected);
                                        }}
                                    />
                                    <label htmlFor={`cat-${cat.id}`} className="text-sm font-medium leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70 cursor-pointer">
                                        {cat.label}
                                    </label>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Tags */}
                <div className="space-y-4 border p-4 rounded-lg">
                    <div className="flex items-center justify-between">
                        <Label>Modo de Tags</Label>
                        <Select 
                            value={effectiveAutomation.tagsMode} 
                            onValueChange={(val: 'ALL' | 'SELECTED') => updateAutomation('tagsMode', val)}
                        >
                            <SelectTrigger className="w-[140px]">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="ALL">Todas</SelectItem>
                                <SelectItem value="SELECTED">Selecionadas</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>

                    {effectiveAutomation.tagsMode === 'SELECTED' && (
                        <div className="space-y-2 mt-2 max-h-48 overflow-y-auto p-2 bg-slate-50 rounded border">
                            <p className="text-xs text-slate-500 mb-2">Selecione tags específicas por categoria:</p>
                            {BLOG_CATEGORIES.filter(c => effectiveAutomation.categoriesMode === 'ALL' || (effectiveAutomation.selectedCategories || []).includes(c.id)).map(cat => (
                                <div key={cat.id} className="mb-3">
                                    <p className="text-xs font-bold text-slate-700 mb-1">{cat.label}</p>
                                    <div className="pl-2 space-y-1">
                                        {cat.defaultTags.map(tag => (
                                            <div key={`${cat.id}-${tag}`} className="flex items-center space-x-2">
                                                <Checkbox 
                                                    id={`tag-${cat.id}-${tag}`}
                                                    checked={effectiveAutomation.selectedTags?.[cat.id]?.includes(tag)}
                                                    onCheckedChange={(checked) => {
                                                        const currentTags = effectiveAutomation.selectedTags?.[cat.id] || [];
                                                        const newTags = checked 
                                                            ? [...currentTags, tag]
                                                            : currentTags.filter((t: string) => t !== tag);
                                                        
                                                        updateAutomation('selectedTags', {
                                                            ...(effectiveAutomation.selectedTags || {}),
                                                            [cat.id]: newTags
                                                        });
                                                    }}
                                                />
                                                <label htmlFor={`tag-${cat.id}-${tag}`} className="text-xs leading-none cursor-pointer">
                                                    {tag}
                                                </label>
                                            </div>
                                        ))}
                                    </div>
                                </div>
                            ))}
                        </div>
                    )}
                </div>
              </div>

              <div className="flex items-center justify-between p-4 bg-slate-50 rounded-lg border">
                  <div className="space-y-0.5">
                      <Label>Fuso Horário</Label>
                      <p className="text-xs text-slate-500">Fixo para agendamento correto.</p>
                  </div>
                  <Badge variant="outline">{effectiveAutomation.timezone}</Badge>
              </div>

              <div className="flex justify-end pt-4">
                <Button 
                  onClick={() => saveAutomationMutation.mutate()} 
                  disabled={saveAutomationMutation.isPending}
                  className="w-full md:w-auto bg-orange-600 hover:bg-orange-700"
                >
                  {saveAutomationMutation.isPending ? (
                    <>
                      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                      Salvando...
                    </>
                  ) : (
                    <>
                      <Database className="mr-2 h-4 w-4" />
                      Salvar Automação
                    </>
                  )}
                </Button>
              </div>

            </CardContent>
          </Card>
          <Card className="border-emerald-100 shadow-sm">
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-emerald-800">
                <Database className="w-5 h-5" />
                Autores do Blog
              </CardTitle>
              <CardDescription>Gerencie nome, função, bio e foto dos autores.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {authors.length === 0 && (
                <div className="text-sm text-slate-500">Nenhum autor cadastrado.</div>
              )}
              <div className="space-y-3">
                {authors.map((a, i) => (
                  <div key={i} className="p-4 border rounded-lg bg-slate-50 grid grid-cols-1 md:grid-cols-4 gap-3">
                    <div className="space-y-1">
                      <Label className="text-xs">Nome</Label>
                      <Input value={a.name} onChange={(e) => updateAuthor(i, 'name', e.target.value)} placeholder="Ex.: Marina Duarte" className="h-9" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Função</Label>
                      <Input value={a.role} onChange={(e) => updateAuthor(i, 'role', e.target.value)} placeholder="Ex.: SEO Técnico" className="h-9" />
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Foto do Autor</Label>
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-full bg-slate-200 overflow-hidden flex items-center justify-center text-xs text-slate-500">
                          {a.avatarUrl ? (
                            <img
                              src={a.avatarUrl}
                              alt={a.name || "Autor"}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            "Sem foto"
                          )}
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
                              id={`avatar-file-${i}`}
                              type="file"
                              accept="image/*"
                              className="hidden"
                              onChange={(e) => {
                                const file = e.target.files?.[0];
                                if (file) {
                                  uploadAvatarMutation.mutate({ index: i, file });
                                  e.target.value = "";
                                }
                              }}
                            />
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              className="h-8"
                              disabled={uploadAvatarMutation.isPending}
                              onClick={() => {
                                const input = document.getElementById(`avatar-file-${i}`) as HTMLInputElement | null;
                                input?.click();
                              }}
                            >
                              {uploadAvatarMutation.isPending ? "Enviando..." : "Carregar imagem"}
                            </Button>
                          </div>
                          <p className="text-[10px] text-slate-500">
                            Tamanho recomendado: 240x240px, formato JPG ou PNG, fundo neutro.
                          </p>
                        </div>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label className="text-xs">Bio</Label>
                      <Input value={a.bio || ""} onChange={(e) => updateAuthor(i, 'bio', e.target.value)} placeholder="Breve descrição" className="h-9" />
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
              <div className="flex items-center gap-2">
                <Button onClick={addAuthor} variant="secondary">
                  <Plus className="w-4 h-4 mr-2" />
                  Adicionar Autor
                </Button>
                <Button onClick={() => saveAuthorsMutation.mutate(authors)} disabled={saveAuthorsMutation.isPending}>
                  Salvar Autores
                </Button>
                <Button 
                  variant="outline" 
                  onClick={async () => {
                    try {
                      const res = await fetch("/api/admin/blog/reassign-authors", { method: "POST", headers: { "Content-Type": "application/json" } });
                      const data = await res.json();
                      if (!res.ok) throw new Error(data?.message || "Falha ao aplicar");
                      toast({ title: "Autores aplicados!", description: `Posts atualizados: ${data.updated}` });
                    } catch (e:any) {
                      toast({ title: "Erro", description: e.message, variant: "destructive" });
                    }
                  }}
                >
                  Aplicar aos posts existentes
                </Button>
              </div>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="politica" className="animate-in fade-in slide-in-from-bottom-2 duration-500">
          <Card>
            <CardHeader>
              <CardTitle>Política de Privacidade & Dados</CardTitle>
              <CardDescription>Como os dados dos diagnósticos são tratados.</CardDescription>
            </CardHeader>
            <CardContent className="prose prose-sm max-w-none text-slate-600">
              <p>
                O sistema utiliza apenas dados publicamente acessíveis (HTML da página) para gerar os diagnósticos.
                Nenhuma invasão ou acesso a dados privados (banco de dados, logins) é realizado.
              </p>
              <p>
                Ao utilizar a ferramenta de diagnóstico, o usuário concorda implicitamente que a URL submetida será analisada
                por nossos bots para fins de geração de relatório de melhorias.
              </p>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="campos" className="animate-in fade-in slide-in-from-bottom-2 duration-500">
          <Card>
            <CardHeader>
              <CardTitle>Campos Coletados</CardTitle>
              <CardDescription>Lista técnica de dados extraídos.</CardDescription>
            </CardHeader>
            <CardContent>
              <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                <li>Meta Tags (Title, Description, Robots)</li>
                <li>Estrutura de Cabeçalhos (H1, H2)</li>
                <li>Links Externos e Internos</li>
                <li>Tags de Analytics (GA4, GTM, Pixel, Ads)</li>
                <li>Informações de Contato Públicas (Tel, Email, WhatsApp Link)</li>
                <li>Tecnologias de CMS (WordPress, Wix, etc.)</li>
                <li>Performance Básica (Tamanho da página, Imagens)</li>
              </ul>
            </CardContent>
          </Card>
        </TabsContent>

        <TabsContent value="criterios" className="animate-in fade-in slide-in-from-bottom-2 duration-500">
          <Card>
            <CardHeader>
              <CardTitle>Critérios de Score</CardTitle>
              <CardDescription>Como a nota final é calculada.</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div>
                <h4 className="font-bold text-sm">Nota Global (0-100)</h4>
                <p className="text-sm text-slate-600">Média ponderada dos 4 pilares abaixo com pesos fixos.</p>
              </div>
              <Separator />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div>
                  <h5 className="font-semibold text-sm">1. Conversão (30%)</h5>
                  <p className="text-xs text-slate-500">Presença de WhatsApp, Formulários, CTAs claros, Gatilhos mentais.</p>
                </div>
                <div>
                  <h5 className="font-semibold text-sm">2. Experiência (15%)</h5>
                  <p className="text-xs text-slate-500">Foco do usuário, ausência de distrações (links externos), uso de imagens com Alt.</p>
                </div>
                <div>
                  <h5 className="font-semibold text-sm">3. Visibilidade (SEO) (35%)</h5>
                  <p className="text-xs text-slate-500">Tags de título, descrição, sitemap, blog, HTTPS.</p>
                </div>
                <div>
                  <h5 className="font-semibold text-sm">4. Estrutura & Tecnologia (20%)</h5>
                  <p className="text-xs text-slate-500">CMS robusto, Viewport mobile, Canonical, Hreflang e bônus conforme stack detectada (Astro &gt; Next/Nuxt &gt; Webflow/Framer/Shopify &gt; WordPress &gt; builders).</p>
                </div>
              </div>
            </CardContent>
          </Card>
        </TabsContent>
      </Tabs>
    </AdminLayout>
  );
}
