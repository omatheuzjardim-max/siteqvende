
import { useQuery } from "@tanstack/react-query";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { AlertTriangle, CheckCircle2, XCircle, Bot, ZapOff, Settings } from "lucide-react";
import { Link } from "wouter";
import { formatDistanceToNow } from "date-fns";
import { ptBR } from "date-fns/locale";
import {
  Carousel,
  CarouselContent,
  CarouselItem,
  CarouselNext,
  CarouselPrevious,
} from "@/components/ui/carousel";

interface SystemStatus {
  ai: {
    configured: boolean;
    provider: string | null;
  };
  automation: {
    enabled: boolean;
    lastRun: string | null;
  };
}

export function SystemAlerts() {
  const { data: status, isLoading } = useQuery<SystemStatus>({
    queryKey: ['system-status'],
    queryFn: async () => {
      const res = await fetch("/api/admin/system-status");
      if (!res.ok) throw new Error("Failed to fetch status");
      return res.json();
    }
  });

  if (isLoading || !status) return null;

  const alerts = [];

  // 1. AI Configuration Check (CRITICAL)
  if (!status.ai.configured) {
    alerts.push(
      <Alert variant="destructive" key="ai-missing" className="border-red-500 bg-red-50">
        <AlertTriangle className="h-4 w-4 text-red-600" />
        <AlertTitle className="text-red-700">Inteligência Artificial Desconectada</AlertTitle>
        <AlertDescription className="text-red-600 flex items-center justify-between">
          <span>
            Nenhuma chave de API foi configurada. O gerador de blog e as sugestões automáticas não funcionarão.
          </span>
          <Link href="/admin/configuracoes">
            <Button variant="outline" size="sm" className="ml-4 border-red-200 hover:bg-red-100 text-red-700">
              <Settings className="mr-2 h-3 w-3" />
              Configurar Agora
            </Button>
          </Link>
        </AlertDescription>
      </Alert>
    );
  }

  // 2. Automation Status (WARNING / INFO)
  if (status.ai.configured) {
    if (!status.automation.enabled) {
      alerts.push(
        <Alert key="auto-disabled" className="border-amber-500 bg-amber-50">
          <ZapOff className="h-4 w-4 text-amber-600" />
          <AlertTitle className="text-amber-700">Piloto Automático Desligado</AlertTitle>
          <AlertDescription className="text-amber-600 flex items-center justify-between">
            <span>
              A automação de blog está inativa. Nenhum post está sendo criado automaticamente.
            </span>
            <Link href="/admin/blog/automation/logs">
              <Button variant="outline" size="sm" className="ml-4 border-amber-200 hover:bg-amber-100 text-amber-700">
                <Bot className="mr-2 h-3 w-3" />
                Ativar Automação
              </Button>
            </Link>
          </AlertDescription>
        </Alert>
      );
    } else {
      // Automation Enabled - Check Last Run
      const lastRunDate = status.automation.lastRun ? new Date(status.automation.lastRun) : null;
      const lastRunText = lastRunDate 
        ? formatDistanceToNow(lastRunDate, { addSuffix: true, locale: ptBR })
        : "Nunca executado";

      // If enabled but never ran or ran > 25h ago, show warning
      const isStale = !lastRunDate || (Date.now() - lastRunDate.getTime() > 25 * 60 * 60 * 1000);

      if (isStale) {
        alerts.push(
          <Alert key="auto-stale" className="border-blue-400 bg-blue-50">
            <AlertTriangle className="h-4 w-4 text-blue-600" />
            <AlertTitle className="text-blue-700">Atenção na Automação</AlertTitle>
            <AlertDescription className="text-blue-600">
              O Piloto Automático está ativo, mas a última execução foi {lastRunText}. Verifique se o servidor está rodando continuamente.
            </AlertDescription>
          </Alert>
        );
      } 
    }
  }

  if (alerts.length === 0) return null;

  if (alerts.length === 1) {
    return (
      <div className="mb-6 animate-in slide-in-from-top-2 duration-300">
        {alerts[0]}
      </div>
    );
  }

  return (
    <div className="mb-6 w-full px-12">
      <Carousel
        opts={{
          align: "start",
          loop: true,
        }}
        className="w-full"
      >
        <CarouselContent>
          {alerts.map((alert, index) => (
            <CarouselItem key={index}>
              {alert}
            </CarouselItem>
          ))}
        </CarouselContent>
        <CarouselPrevious />
        <CarouselNext />
      </Carousel>
    </div>
  );
}
