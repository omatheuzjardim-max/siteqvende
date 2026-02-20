
import { useEffect, useState } from "react";
import AdminLayout from "@/layouts/AdminLayout";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { MessageCircle, ExternalLink, RefreshCw } from "lucide-react";
import { AdminDiagnosticsListResponse } from "@shared/types";
import { LEAD_STAGES } from "@shared/constants";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

const STAGE_COLORS: Record<string, string> = {
  frio: "bg-blue-50 border-blue-200",
  morno: "bg-orange-50 border-orange-200",
  quente: "bg-red-50 border-red-200"
};

const COLUMNS = LEAD_STAGES.map(stage => ({
  id: stage.value,
  label: stage.label,
  color: STAGE_COLORS[stage.value] || "bg-slate-50 border-slate-200"
}));

const getLeadStageFromScore = (score: number | undefined) => {
  if (score == null) return "frio";
  if (score <= 50) return "quente";
  if (score <= 65) return "morno";
  return "frio";
};

const CRM_STAGES = [
  { id: "contato1", label: "Contato 1" },
  { id: "contato2", label: "Contato 2" },
  { id: "em_atendimento", label: "Em atendimento" },
  { id: "reuniao_marcada", label: "Reunião marcada" },
  { id: "followup1", label: "Follow up 1" },
  { id: "followup2", label: "Follow up 2" }
] as const;

const QUEUE_STAGES = [
  { id: "contrato_pagamento", label: "Contrato/Pagamento" },
  { id: "briefing", label: "Briefing" },
  { id: "setup", label: "Setup da Estrutura" },
  { id: "producao_otimizacao", label: "Produção e Otimização Contínua" },
  { id: "acompanhamento_ajustes", label: "Acompanhamento e Ajustes" }
] as const;

const getCrmStageLabel = (id?: string | null) => {
  return CRM_STAGES.find(s => s.id === id)?.label;
};

const getQueueStageLabel = (id?: string | null) => {
  return QUEUE_STAGES.find(s => s.id === id)?.label;
};

export default function AdminOpportunities() {
  const [items, setItems] = useState<AdminDiagnosticsListResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<"pipeline" | "crm" | "queue">("pipeline");
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  useEffect(() => {
    const run = async () => {
      try {
        if (!localStorage.getItem("crmQueueResetDone")) {
          await fetch("/api/admin/diagnostics/reset-stages", { method: "POST" });
          localStorage.setItem("crmQueueResetDone", "1");
        }
      } catch (_) {}
      loadData();
    };

    run();
  }, []);

  const loadData = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/diagnostics?limit=10000"); // Buscar todos para o Kanban
      if (!res.ok) throw new Error("Falha ao carregar");
      const data = await res.json();
      setItems(data);
    } catch (e) {
      toast({ title: "Erro", description: "Erro ao carregar oportunidades", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const moveCard = async (id: number, newStage: string) => {
    // Optimistic update
    setItems(prev => prev.map(item => 
      item.id === id ? { ...item, leadStage: newStage } : item
    ));

    try {
      const res = await fetch(`/api/admin/diagnostics/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ leadStage: newStage })
      });
      if (!res.ok) throw new Error("Falha ao salvar");
    } catch (error) {
      toast({ title: "Erro", description: "Não foi possível mover o card.", variant: "destructive" });
      loadData(); // Revert on error
    }
  };

  const openWhatsApp = (phones: string[]) => {
    if (!phones || phones.length === 0) {
      toast({ title: "Sem WhatsApp", description: "Nenhum número detectado.", variant: "destructive" });
      return;
    }
    const phone = phones[0].replace(/\D/g, "");
    window.open(`https://wa.me/${phone}`, '_blank');
  };

  const moveCrmStage = async (id: number, newStage: (typeof CRM_STAGES)[number]["id"] | null) => {
    setItems(prev => prev.map(item => 
      item.id === id ? { ...item, crmStage: newStage || undefined, queueStage: undefined } : item
    ));

    try {
      const res = await fetch(`/api/admin/diagnostics/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ crmStage: newStage, queueStage: null })
      });
      if (!res.ok) throw new Error("Falha ao salvar");
      await loadData();
    } catch (error) {
      toast({ title: "Erro", description: "Não foi possível mover o card no CRM.", variant: "destructive" });
      loadData();
    }
  };

  const moveQueueStage = async (id: number, newStage: (typeof QUEUE_STAGES)[number]["id"] | null) => {
    setItems(prev => prev.map(item => 
      item.id === id ? { ...item, queueStage: newStage || undefined, crmStage: undefined } : item
    ));

    try {
      const res = await fetch(`/api/admin/diagnostics/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ queueStage: newStage, crmStage: null })
      });
      if (!res.ok) throw new Error("Falha ao salvar");
      await loadData();
    } catch (error) {
      toast({ title: "Erro", description: "Não foi possível mover o card na fila de produção.", variant: "destructive" });
      loadData();
    }
  };

  const renderLeadColumns = (sourceItems: AdminDiagnosticsListResponse[]) => {
    return (
      <div className="flex gap-4 overflow-x-auto pb-8 min-h-[500px]">
        {COLUMNS.map(col => {
          const colItems = sourceItems.filter(i => {
            if (i.crmStage || i.queueStage) return false;
            const score = (i.scores as any)?.global as number | undefined;
            return getLeadStageFromScore(score) === col.id;
          });
          
          return (
            <div
              key={col.id}
              className={`flex-shrink-0 w-80 flex flex-col rounded-lg ${col.color} p-4 border shadow-sm`}
            >
              <h3 className="font-bold text-slate-800 mb-4 flex justify-between items-center">
                {col.label}
                <Badge variant="secondary" className="ml-2 bg-white/60 text-slate-700 hover:bg-white/80 border-0">
                  {colItems.length}
                </Badge>
              </h3>
              
              <div className="flex-1 overflow-y-auto space-y-3">
                {colItems.map((item) => (
                  <Card
                    key={item.id}
                    className="shadow-sm hover:shadow-md transition-all cursor-pointer bg-white border-slate-200"
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('a')) return;
                      setLocation(`/admin/diagnostics/${item.id}`);
                    }}
                  >
                    <CardContent className="p-4 space-y-3">
                      <div className="flex justify-between items-start">
                        <h4 className="font-semibold text-sm truncate w-full text-slate-900" title={item.hostname}>
                          {item.hostname}
                        </h4>
                        <a href={item.url} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-blue-600 ml-2">
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>

                      {(item.crmStage || item.queueStage) && (
                        <div className="flex flex-wrap gap-1 mt-1">
                          {item.crmStage && (
                            <Badge
                              variant="outline"
                              className="text-[9px] h-5 px-1.5 bg-blue-50 text-blue-700 border-blue-200"
                            >
                              CRM: {getCrmStageLabel(item.crmStage)}
                            </Badge>
                          )}
                          {item.queueStage && (
                            <Badge
                              variant="outline"
                              className="text-[9px] h-5 px-1.5 bg-purple-50 text-purple-700 border-purple-200"
                            >
                              Fila: {getQueueStageLabel(item.queueStage)}
                            </Badge>
                          )}
                        </div>
                      )}

                      <div className="flex flex-wrap gap-2">
                        <Badge variant={item.scores.global >= 50 ? "default" : "destructive"} className="text-[10px] h-5 px-1.5">
                          {item.scores.global} pts
                        </Badge>
                        {item.technologies?.[0] && (
                          <Badge variant="outline" className="text-[10px] h-5 bg-slate-50 text-slate-600 border-slate-200 px-1.5">
                            {item.technologies[0]}
                          </Badge>
                        )}
                      </div>

                      <div className="pt-3 flex justify-between items-center border-t border-slate-100 mt-2">
                        {item.contacts?.whatsappNumbers?.length > 0 ? (
                          <Button 
                            size="sm" 
                            className="h-7 text-xs bg-green-600 hover:bg-green-700 w-full text-white"
                            onClick={() => openWhatsApp(item.contacts.whatsappNumbers)}
                          >
                            <MessageCircle className="w-3 h-3 mr-1" />
                            WhatsApp
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-400 italic text-center w-full">Sem contato</span>
                        )}
                      </div>

                      <div className="flex gap-2 mt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[10px] flex-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveCrmStage(item.id, "contato1");
                          }}
                        >
                          Enviar para CRM
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[10px] flex-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveQueueStage(item.id, "contrato_pagamento");
                          }}
                        >
                          Enviar para Fila
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderCrmColumns = (sourceItems: AdminDiagnosticsListResponse[]) => {
    return (
      <div className="flex gap-4 overflow-x-auto pb-8 min-h-[500px]">
        {CRM_STAGES.map(col => {
          const colItems = sourceItems.filter(i => i.crmStage === col.id);

          return (
            <div
              key={col.id}
              className="flex-shrink-0 w-80 flex flex-col rounded-lg bg-slate-50 border-slate-200 p-4 border shadow-sm"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const idStr = e.dataTransfer.getData("text/plain");
                const id = Number(idStr);
                if (!id) return;
                moveCrmStage(id, col.id);
              }}
            >
              <h3 className="font-bold text-slate-800 mb-4 flex justify-between items-center">
                {col.label}
                <Badge variant="secondary" className="ml-2 bg-white/60 text-slate-700 hover:bg-white/80 border-0">
                  {colItems.length}
                </Badge>
              </h3>

              <div className="flex-1 overflow-y-auto space-y-3">
                {colItems.map((item) => (
                  <Card
                    key={item.id}
                    className="shadow-sm hover:shadow-md transition-all cursor-pointer bg-white border-slate-200"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", String(item.id));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('a')) return;
                      setLocation(`/admin/diagnostics/${item.id}`);
                    }}
                  >
                    <CardContent className="p-4 space-y-3">
                      <div className="flex justify-between items-start">
                        <h4 className="font-semibold text-sm truncate w-full text-slate-900" title={item.hostname}>
                          {item.hostname}
                        </h4>
                        <a href={item.url} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-blue-600 ml-2">
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Badge variant={item.scores.global >= 50 ? "default" : "destructive"} className="text-[10px] h-5 px-1.5">
                          {item.scores.global} pts
                        </Badge>
                        {item.technologies?.[0] && (
                          <Badge variant="outline" className="text-[10px] h-5 bg-slate-50 text-slate-600 border-slate-200 px-1.5">
                            {item.technologies[0]}
                          </Badge>
                        )}
                      </div>

                      <div className="pt-3 flex justify-between items-center border-t border-slate-100 mt-2">
                        {item.contacts?.whatsappNumbers?.length > 0 ? (
                          <Button 
                            size="sm" 
                            className="h-7 text-xs bg-green-600 hover:bg-green-700 w-full text-white"
                            onClick={() => openWhatsApp(item.contacts.whatsappNumbers)}
                          >
                            <MessageCircle className="w-3 h-3 mr-1" />
                            WhatsApp
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-400 italic text-center w-full">Sem contato</span>
                        )}
                      </div>

                      <div className="flex gap-2 mt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[10px] flex-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveCrmStage(item.id, null);
                          }}
                        >
                          Voltar p/ Pipeline
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[10px] flex-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveQueueStage(item.id, "contrato_pagamento");
                          }}
                        >
                          Enviar p/ Fila
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  const renderQueueColumns = (sourceItems: AdminDiagnosticsListResponse[]) => {
    return (
      <div className="flex gap-4 overflow-x-auto pb-8 min-h-[500px]">
        {QUEUE_STAGES.map(col => {
          const colItems = sourceItems.filter(i => i.queueStage === col.id);

          return (
            <div
              key={col.id}
              className="flex-shrink-0 w-80 flex flex-col rounded-lg bg-slate-50 border-slate-200 p-4 border shadow-sm"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const idStr = e.dataTransfer.getData("text/plain");
                const id = Number(idStr);
                if (!id) return;
                moveQueueStage(id, col.id);
              }}
            >
              <h3 className="font-bold text-slate-800 mb-4 flex justify-between items-center">
                {col.label}
                <Badge variant="secondary" className="ml-2 bg-white/60 text-slate-700 hover:bg-white/80 border-0">
                  {colItems.length}
                </Badge>
              </h3>

              <div className="flex-1 overflow-y-auto space-y-3">
                {colItems.map((item) => (
                  <Card
                    key={item.id}
                    className="shadow-sm hover:shadow-md transition-all cursor-pointer bg-white border-slate-200"
                    draggable
                    onDragStart={(e) => {
                      e.dataTransfer.setData("text/plain", String(item.id));
                      e.dataTransfer.effectAllowed = "move";
                    }}
                    onClick={(e) => {
                      if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('a')) return;
                      setLocation(`/admin/diagnostics/${item.id}`);
                    }}
                  >
                    <CardContent className="p-4 space-y-3">
                      <div className="flex justify-between items-start">
                        <h4 className="font-semibold text-sm truncate w-full text-slate-900" title={item.hostname}>
                          {item.hostname}
                        </h4>
                        <a href={item.url} target="_blank" rel="noreferrer" className="text-slate-400 hover:text-blue-600 ml-2">
                          <ExternalLink className="w-3 h-3" />
                        </a>
                      </div>

                      <div className="flex flex-wrap gap-2">
                        <Badge variant={item.scores.global >= 50 ? "default" : "destructive"} className="text-[10px] h-5 px-1.5">
                          {item.scores.global} pts
                        </Badge>
                        {item.technologies?.[0] && (
                          <Badge variant="outline" className="text-[10px] h-5 bg-slate-50 text-slate-600 border-slate-200 px-1.5">
                            {item.technologies[0]}
                          </Badge>
                        )}
                      </div>

                      <div className="pt-3 flex justify-between items-center border-t border-slate-100 mt-2">
                        {item.contacts?.whatsappNumbers?.length > 0 ? (
                          <Button 
                            size="sm" 
                            className="h-7 text-xs bg-green-600 hover:bg-green-700 w-full text-white"
                            onClick={() => openWhatsApp(item.contacts.whatsappNumbers)}
                          >
                            <MessageCircle className="w-3 h-3 mr-1" />
                            WhatsApp
                          </Button>
                        ) : (
                          <span className="text-xs text-slate-400 italic text-center w-full">Sem contato</span>
                        )}
                      </div>

                      <div className="flex gap-2 mt-2">
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[10px] flex-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveQueueStage(item.id, null);
                          }}
                        >
                          Voltar p/ Pipeline
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          className="h-7 text-[10px] flex-1"
                          onClick={(e) => {
                            e.stopPropagation();
                            moveCrmStage(item.id, "contato1");
                          }}
                        >
                          Enviar p/ CRM
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    );
  };

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6 mb-8">
        <div className="flex justify-between items-center">
          <div>
            <h1 className="text-3xl font-bold text-slate-900">Pipeline de Oportunidades</h1>
            <p className="text-slate-500 mt-2">Gerencie a temperatura dos leads com a mesma visão do restante do painel.</p>
          </div>
          <Button
            variant="outline"
            onClick={loadData}
            disabled={loading}
            className="bg-white border-slate-200 text-slate-700 hover:bg-slate-50"
          >
            <RefreshCw className={`w-4 h-4 mr-2 ${loading ? "animate-spin" : ""}`} />
            Atualizar
          </Button>
        </div>

        <Card className="border-slate-200 shadow-sm">
          <CardContent className="p-4 space-y-4">
            <Tabs
              value={activeTab}
              onValueChange={(v) => setActiveTab(v as typeof activeTab)}
              className="space-y-4"
            >
              <TabsList className="bg-white border border-slate-200 rounded-md p-1 h-auto inline-flex gap-1">
                <TabsTrigger
                  value="pipeline"
                  className="px-3 py-1.5 text-sm data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700"
                >
                  Pipeline
                </TabsTrigger>
                <TabsTrigger
                  value="crm"
                  className="px-3 py-1.5 text-sm data-[state=active]:bg-emerald-50 data-[state=active]:text-emerald-700"
                >
                  CRM
                </TabsTrigger>
                <TabsTrigger
                  value="queue"
                  className="px-3 py-1.5 text-sm data-[state=active]:bg-purple-50 data-[state=active]:text-purple-700"
                >
                  Criação e Fila
                </TabsTrigger>
              </TabsList>

              <TabsContent value="pipeline">
                {renderLeadColumns(items)}
              </TabsContent>

              <TabsContent value="crm">
                {renderCrmColumns(items.filter(i => i.crmStage))}
              </TabsContent>

              <TabsContent value="queue">
                {renderQueueColumns(items.filter(i => i.queueStage))}
              </TabsContent>
            </Tabs>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}
