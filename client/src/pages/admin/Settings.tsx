
import { useState, useEffect } from "react";
import AdminLayout from "@/layouts/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Label } from "@/components/ui/label";
import { useToast } from "@/hooks/use-toast";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Loader2, Key, Bot, Globe, Eye, EyeOff } from "lucide-react";

import { Badge } from "@/components/ui/badge";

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
  const [validationStatus, setValidationStatus] = useState<Record<string, { valid: boolean; error?: string }>>({
    primary: { valid: false },
    fallback1: { valid: false },
    fallback2: { valid: false }
  });
  const [isTestingAll, setIsTestingAll] = useState(false);
  const [serperKey, setSerperKey] = useState<string>("");
  const [visibleProviderKeys, setVisibleProviderKeys] = useState<Record<keyof AIConfig, boolean>>({
    primary: false,
    fallback1: false,
    fallback2: false,
  });
  const [showSerperKey, setShowSerperKey] = useState(false);
  const SERPER_ENV_PLACEHOLDER = "Chave ativa via ENV (não exibida)";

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

  useEffect(() => {
    if (!serperKey) {
      if (serverSerper) {
        setSerperKey(serverSerper);
      } else if (serperStatus?.source === 'env') {
        setSerperKey(SERPER_ENV_PLACEHOLDER);
      }
    }
  }, [serverSerper, serperStatus, serperKey]);

  const handleToggleSerperVisibility = async () => {
    const nextVisible = !showSerperKey;
    if (
      nextVisible &&
      serperStatus?.source === "env" &&
      serperKey === SERPER_ENV_PLACEHOLDER
    ) {
      try {
        const res = await fetch("/api/admin/serper-reveal");
        const data = await res.json();
        if (!res.ok || !data?.ok) {
          throw new Error(data?.message || "Falha ao revelar chave do Serper");
        }
        setSerperKey(typeof data?.key === "string" ? data.key : "");
      } catch (error) {
        toast({
          title: "Erro ao revelar chave",
          description: (error as Error).message,
          variant: "destructive",
        });
        return;
      }
    }
    setShowSerperKey(nextVisible);
  };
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

  const saveSerperMutation = useMutation({
    mutationFn: async (key: string) => {
      const normalized = key.trim().toLowerCase();
      if (
        normalized.includes("chave ativa via env") ||
        normalized.includes("não exibida") ||
        normalized.includes("nao exibida")
      ) {
        throw new Error("Valor inválido: placeholder de chave não pode ser salvo.");
      }
      const res = await fetch("/api/admin/settings/serper_api_key", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ key })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data?.message || "Falha ao salvar chave Serper");
      return data;
    },
    onSuccess: () => {
      toast({ title: "Chave Serper salva!", description: "Configuração de imagens atualizada." });
      queryClient.invalidateQueries({ queryKey: ['settings', 'serper_api_key'] });
      queryClient.invalidateQueries({ queryKey: ['settings', 'serper_status'] });
      setIsDirty(false);
    },
    onError: (error) => {
      toast({
        title: "Erro ao salvar chave Serper",
        description: (error as Error).message,
        variant: "destructive",
      });
    },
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
            <div className="relative">
              <Input 
                type={visibleProviderKeys[slot] ? "text" : "password"}
                className="h-9 pr-10" 
                value={config.apiKey} 
                onChange={(e) => updateConfig(slot, "apiKey", e.target.value)}
                placeholder="sk-..." 
              />
              <button
                type="button"
                onClick={() =>
                  setVisibleProviderKeys((prev) => ({ ...prev, [slot]: !prev[slot] }))
                }
                className="absolute inset-y-0 right-0 px-3 text-slate-500 hover:text-slate-700"
                aria-label={visibleProviderKeys[slot] ? "Ocultar chave" : "Mostrar chave"}
                title={visibleProviderKeys[slot] ? "Ocultar chave" : "Mostrar chave"}
              >
                {visibleProviderKeys[slot] ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
              </button>
            </div>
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

      <div className="space-y-6">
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
                  <div className="relative">
                    <Input 
                      type={showSerperKey ? "text" : "password"}
                      className="h-9 pr-10" 
                      value={serperKey} 
                      onChange={(e) => { setSerperKey(e.target.value); setIsDirty(true); }} 
                      placeholder="..." 
                    />
                    <button
                      type="button"
                      onClick={handleToggleSerperVisibility}
                      className="absolute inset-y-0 right-0 px-3 text-slate-500 hover:text-slate-700"
                      aria-label={showSerperKey ? "Ocultar chave Serper" : "Mostrar chave Serper"}
                      title={showSerperKey ? "Ocultar chave Serper" : "Mostrar chave Serper"}
                    >
                      {showSerperKey ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>
                <div className="flex items-end">
                  <Button 
                    onClick={() => saveSerperMutation.mutate(serperKey)} 
                    disabled={
                      saveSerperMutation.isPending ||
                      !serperKey ||
                      (serperStatus?.source === 'env' && !serverSerper && serperKey === SERPER_ENV_PLACEHOLDER) ||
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
      </div>
    </AdminLayout>
  );
}
