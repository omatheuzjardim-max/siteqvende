import { useEffect, useState } from "react";
import AdminLayout from "@/layouts/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { BlogAutomationRun } from "@shared/schema";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { ScrollArea } from "@/components/ui/scroll-area";
import { formatDateToBrazil } from "@/lib/dateUtils";
import { useQuery } from "@tanstack/react-query";
import { useLocation } from "wouter";
import { adminAuth } from "@/lib/adminAuth";

export default function AutopilotLogs() {
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  const { data: runs = [], isLoading: loading, refetch, error } = useQuery<BlogAutomationRun[]>({
    queryKey: ["/api/admin/blog/automation/runs"],
    queryFn: async () => {
      const res = await fetch("/api/admin/blog/automation/runs?limit=50", { credentials: "include" });
      if (!res.ok) throw new Error("Falha ao buscar logs");
      return res.json();
    },
    refetchInterval: 3000,
    refetchOnWindowFocus: true
  });

  useEffect(() => {
    if (!error) return;
    const message = error instanceof Error ? error.message : "";
    if (/401|Não autorizado/i.test(message)) {
      adminAuth.checkAuth().then((isAuthenticated) => {
        if (!isAuthenticated) {
          setLocation("/admin/login");
        }
      });
    }
  }, [error, setLocation]);

  const triggerRun = async () => {
    try {
      toast({ title: "Iniciando...", description: "Automação disparada em segundo plano." });
      await apiRequest("POST", "/api/admin/blog/automation/run", { manualOverride: true });
      
      toast({ title: "Sucesso", description: "Comando enviado. Aguarde alguns segundos..." });
      
      // Force immediate refetch then let polling take over
      setTimeout(() => refetch(), 1000);
    } catch (error) {
      toast({
        title: "Erro",
        description: "Falha ao iniciar automação.",
        variant: "destructive",
      });
    }
  };

  return (
    <AdminLayout>
      <div className="flex justify-between items-center mb-6">
        <h1 className="text-3xl font-bold tracking-tight">Autopilot Logs</h1>
        <div className="flex gap-2">
            <Button onClick={() => triggerRun()}>Executar Agora</Button>
            <Button onClick={() => refetch()} variant="outline">Atualizar</Button>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Execuções Recentes</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Data/Hora</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Motivo</TableHead>
                <TableHead>Decisão</TableHead>
                <TableHead>Detalhes</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center">Carregando...</TableCell>
                </TableRow>
              ) : runs.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="text-center">Nenhuma execução registrada.</TableCell>
                </TableRow>
              ) : (
                runs.map((run) => (
                  <TableRow key={run.id}>
                    <TableCell>
                      {formatDateToBrazil(run.startedAt)}
                    </TableCell>
                    <TableCell>
                      <Badge variant={run.status === "SUCCESS" ? "default" : run.status === "SKIP" ? "secondary" : "destructive"}>
                        {run.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="max-w-[200px] truncate" title={run.reason || ""}>
                      {run.reason}
                    </TableCell>
                    <TableCell>
                      {(run.decisionSnapshot as any)?.category ? (
                        <div className="flex gap-2">
                          <Badge variant="outline">{(run.decisionSnapshot as any).category}</Badge>
                          {(run.decisionSnapshot as any).tag && <Badge variant="outline">{(run.decisionSnapshot as any).tag}</Badge>}
                        </div>
                      ) : "-"}
                    </TableCell>
                    <TableCell>
                      <RunDetailsDialog run={run} />
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </AdminLayout>
  );
}

import { CheckCircle, XCircle, AlertTriangle, ArrowRight, Circle, Clock } from "lucide-react";

function TimelineStep({ title, status, details, error }: { title: string, status: 'success' | 'error' | 'warning' | 'pending', details?: React.ReactNode, error?: React.ReactNode }) {
  const icons = {
    success: <CheckCircle className="w-5 h-5 text-green-500" />,
    error: <XCircle className="w-5 h-5 text-red-500" />,
    warning: <AlertTriangle className="w-5 h-5 text-orange-500" />,
    pending: <Circle className="w-5 h-5 text-slate-300" />
  };

  const colors = {
    success: "border-green-200 bg-green-50",
    error: "border-red-200 bg-red-50",
    warning: "border-orange-200 bg-orange-50",
    pending: "border-slate-200 bg-slate-50 opacity-60"
  };

  return (
    <div className={`flex items-start gap-3 p-3 rounded-lg border ${colors[status]}`}>
      <div className="mt-0.5">{icons[status]}</div>
      <div className="flex-1">
        <h4 className="font-semibold text-sm text-slate-900">{title}</h4>
        {details && <div className="text-xs text-slate-600 mt-1">{details}</div>}
        {error && (
            <div className="text-xs text-red-700 font-medium mt-2 bg-red-100/50 p-2 rounded border border-red-100">
                {typeof error === 'string' ? error : error}
            </div>
        )}
      </div>
    </div>
  );
}

function RunTimeline({ run }: { run: BlogAutomationRun }) {
  const analysis = run.analysisSnapshot as any;
  const decision = run.decisionSnapshot as any;
  const generation = run.generationSnapshot as any;
  const dedupLogs = generation?.dedupLogs || [];
  
  // 1. Topic Selection
  const step1Status = decision?.selectedCategory ? 'success' : (run.status === 'FAIL' ? 'error' : 'pending');
  
  // 2. Dedup Gate
  // If we have dedup logs and the last one failed, or run failed with dedup reason
  const dedupFailed = dedupLogs.some((l: any) => l.check?.isDuplicate) && run.status === 'SKIP';
  const step2Status = dedupFailed ? 'error' : (step1Status === 'success' ? 'success' : 'pending');
  
  const dedupDetails = dedupLogs.length > 0 ? (
      <div className="mt-1">
          <p className="mb-1">{dedupLogs.length} tentativas verificadas:</p>
          <ul className="list-disc pl-4 space-y-0.5 text-xs text-slate-500">
            {dedupLogs.map((l: any, i: number) => (
                <li key={i}>
                    <span className="font-medium">"{l.topic}"</span>
                    {l.check?.isDuplicate && <span className="text-red-500 ml-1">- Rejeitado: {l.check.reason}</span>}
                </li>
            ))}
          </ul>
      </div>
  ) : undefined;

  // 3. Generation
  const step3Status = generation?.finalTopic && !generation?.seoValidation ? 'pending' : (generation?.finalTopic ? 'success' : (step2Status === 'success' && run.status === 'FAIL' ? 'error' : 'pending'));
  const step3Error = step3Status === 'error' ? run.reason : undefined;

  // 4. SEO Gate
  const seoValidation = generation?.seoValidation;
  const seoErrors = seoValidation?.errors || [];
  const seoWarnings = seoValidation?.warnings || [];
  
  let step4Status: 'success' | 'warning' | 'error' | 'pending' = 'pending';
  
  if (step3Status === 'success') {
      if (!seoValidation) {
          // If generation success but no validation data:
          // If run failed, it likely failed here or before saving validation
          step4Status = run.status === 'FAIL' ? 'error' : 'pending';
      } else {
          step4Status = seoErrors.length > 0 ? 'warning' : 'success';
      }
  }

  const seoErrorContent = seoErrors.length > 0 ? (
      <div>
          <p className="font-semibold mb-1">Problemas encontrados:</p>
          <ul className="list-disc pl-4 space-y-0.5">
              {seoErrors.map((e: string, i: number) => <li key={i}>{e}</li>)}
          </ul>
      </div>
  ) : undefined;

  // 5. Publishing
  // If SEO status is warning, then publishing was "successful" but into Review state.
  // If SEO status is success, then publishing was "successful" into Published state.
  // If run.status is FAIL, then publishing failed.
  
  let step5Status: 'success' | 'warning' | 'error' | 'pending' = 'pending';
  let step5Details: string | undefined = undefined;
  let step5Error: string | undefined = undefined;

  if (run.status === 'FAIL') {
      if (step4Status === 'success' || step4Status === 'warning') {
          // If SEO passed (or warned), but overall FAIL -> Publishing failed
          step5Status = 'error';
          step5Error = `Falha na publicação: ${run.reason}`;
      } else {
          step5Status = 'pending';
      }
  } else if (run.status === 'SUCCESS') {
      if (step4Status === 'warning') {
          step5Status = 'warning';
          step5Details = "Post salvo como 'Revisão' (Retido pelo SEO Gate)";
      } else if (step4Status === 'success') {
          step5Status = 'success';
          step5Details = "Post publicado com sucesso";
      }
  } else if (run.status === 'SKIP') {
      // If skipped, we don't reach publishing usually
      step5Status = 'pending';
  }

  return (
    <div className="space-y-4 my-6 relative">
      <div className="absolute left-5 top-4 bottom-4 w-0.5 bg-slate-200 -z-10" />
      
      <TimelineStep 
        title="1. Seleção de Tópico" 
        status={step1Status} 
        details={decision?.selectedCategory ? `${decision.selectedCategory} > ${decision.selectedTag}` : "Aguardando..."}
      />
      
      <TimelineStep 
        title="2. Trava de Segurança (Dedup)" 
        status={step2Status} 
        details={dedupDetails}
        error={dedupFailed ? "Todas as tentativas foram rejeitadas por duplicidade." : undefined}
      />

      <TimelineStep 
        title="3. Geração de Conteúdo" 
        status={step3Status} 
        details={generation?.finalTopic ? `Tópico: "${generation.finalTopic}"` : undefined}
        error={step3Error}
      />

      <TimelineStep 
        title="4. Validação SEO" 
        status={step4Status} 
        details={
            seoErrors.length > 0 
            ? `${seoErrors.length} problemas críticos encontrados` 
            : (step4Status === 'success' ? "Aprovado pelo Editor Chefe" : undefined)
        }
        error={seoErrorContent}
      />

      <TimelineStep 
        title="5. Publicação" 
        status={step5Status} 
        details={step5Details}
        error={step5Error}
      />
    </div>
  );
}

function RunDetailsDialog({ run: initialRun }: { run: BlogAutomationRun }) {
  const { data: run } = useQuery<BlogAutomationRun>({
    queryKey: ["/api/admin/blog/automation/runs", initialRun.id],
    queryFn: async () => {
        const res = await fetch(`/api/admin/blog/automation/runs/${initialRun.id}`);
        if (!res.ok) throw new Error("Failed");
        return res.json();
    },
    initialData: initialRun,
    refetchInterval: (query) => {
        const data = query.state.data as BlogAutomationRun | undefined;
        if (!data) return false;
        return data.status === "RUNNING" ? 1000 : false;
    }
  });

  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="ghost" size="sm">Ver Tudo</Button>
      </DialogTrigger>
      <DialogContent className="max-w-3xl max-h-[80vh]">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            Detalhes da Execução #{run.id}
            {run.status === "RUNNING" && <Badge variant="outline" className="animate-pulse text-blue-500 border-blue-200">Em Andamento</Badge>}
          </DialogTitle>
        </DialogHeader>
        <ScrollArea className="h-[60vh] pr-4">
          <div className="space-y-6">
            <RunTimeline run={run} />

            <Section title="Dados Técnicos (Raw)" data={{
                analysis: run.analysisSnapshot,
                decision: run.decisionSnapshot,
                generation: run.generationSnapshot
            }} />
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}

function Section({ title, data }: { title: string; data: any }) {
  if (!data || Object.keys(data).length === 0) return null;
  return (
    <div className="space-y-2">
      <h3 className="font-semibold text-lg border-b pb-1">{title}</h3>
      <pre className="bg-slate-950 text-slate-50 p-4 rounded-md overflow-x-auto text-xs">
        {JSON.stringify(data, null, 2)}
      </pre>
    </div>
  );
}
