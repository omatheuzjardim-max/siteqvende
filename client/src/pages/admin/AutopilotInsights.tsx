import { useEffect, useState } from "react";
import AdminLayout from "@/layouts/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { apiRequest } from "@/lib/queryClient";
import { Activity, AlertTriangle, CheckCircle, XCircle, AlertOctagon, FileText, Check, PenTool } from "lucide-react";

interface InsightsData {
  period: string;
  summary: {
    total: number;
    success: number;
    fail: number;
    skip: number;
  };
  distribution: {
    categories: Record<string, number>;
    tags: Record<string, number>;
  };
  topErrors: Array<{ id: string; count: number; label: string }>;
  emergingTags: Record<string, number>;
  postStats: {
    published: number;
    draft: number;
    total: number;
  };
  runs: any[];
}

export default function AutopilotInsights() {
  const [data, setData] = useState<InsightsData | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();

  useEffect(() => {
    fetchInsights();
  }, []);

  const fetchInsights = async () => {
    try {
      const res = await apiRequest("GET", "/api/admin/blog/automation/insights?days=7");
      const json = await res.json();
      setData(json);
    } catch (error) {
      toast({
        title: "Erro",
        description: "Não foi possível carregar os insights.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  if (loading) return <AdminLayout><div>Carregando...</div></AdminLayout>;
  if (!data) return <AdminLayout><div>Erro ao carregar dados.</div></AdminLayout>;

  return (
    <AdminLayout>
      <div className="mb-6">
        <h1 className="text-3xl font-bold tracking-tight">Autopilot Insights</h1>
        <p className="text-slate-500">Visão geral dos últimos {data.period}</p>
      </div>

      <div className="grid gap-4 md:grid-cols-4 mb-8">
        <MetricCard 
          title="Total Runs" 
          value={data.summary.total} 
          icon={<Activity className="h-4 w-4 text-slate-500" />} 
        />
        <MetricCard 
          title="Success" 
          value={data.summary.success} 
          icon={<CheckCircle className="h-4 w-4 text-green-500" />} 
        />
        <MetricCard 
          title="Skipped" 
          value={data.summary.skip} 
          icon={<AlertTriangle className="h-4 w-4 text-yellow-500" />} 
        />
        <MetricCard 
          title="Failed" 
          value={data.summary.fail} 
          icon={<XCircle className="h-4 w-4 text-red-500" />} 
        />
      </div>

      <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3 mb-6">
        <Card>
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <FileText className="h-4 w-4 text-primary"/>
                    Posts Gerados
                </CardTitle>
                <CardDescription>Status atual do conteúdo</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center text-sm">
                            <Check className="h-4 w-4 text-green-500 mr-2"/>
                            Publicados
                        </div>
                        <span className="font-bold">{data.postStats.published}</span>
                    </div>
                    <div className="flex items-center justify-between">
                        <div className="flex items-center text-sm">
                            <PenTool className="h-4 w-4 text-slate-500 mr-2"/>
                            Rascunhos (Aguardando)
                        </div>
                        <span className="font-bold">{data.postStats.draft}</span>
                    </div>
                    <div className="pt-2 border-t mt-2">
                        <div className="flex items-center justify-between text-sm font-medium">
                            <span>Total</span>
                            <span>{data.postStats.total}</span>
                        </div>
                    </div>
                </div>
            </CardContent>
        </Card>

        <Card className="col-span-1 lg:col-span-2">
            <CardHeader>
                <CardTitle className="flex items-center gap-2">
                    <AlertOctagon className="h-4 w-4 text-red-500"/>
                    Top Erros (Diagnósticos)
                </CardTitle>
                <CardDescription>Erros frequentes guiando a pauta</CardDescription>
            </CardHeader>
            <CardContent>
                <div className="space-y-4">
                    {data.topErrors.length === 0 ? (
                        <div className="text-sm text-slate-500">Sem erros registrados recentemente.</div>
                    ) : (
                        data.topErrors.map(err => (
                            <div key={err.id} className="flex items-center justify-between">
                                <div className="space-y-0.5">
                                    <div className="text-sm font-medium">{err.label}</div>
                                    <div className="text-xs text-slate-500 font-mono">{err.id}</div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <div className="w-32 h-2 bg-slate-100 rounded-full overflow-hidden">
                                        <div className="h-full bg-red-400" style={{ width: `${Math.min(100, (err.count / (data.topErrors[0]?.count || 1)) * 100)}%` }} />
                                    </div>
                                    <span className="text-sm font-bold w-8 text-right">{err.count}</span>
                                </div>
                            </div>
                        ))
                    )}
                </div>
            </CardContent>
        </Card>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Distribuição por Categoria</CardTitle>
            <CardDescription>O que o sistema tem priorizado</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="space-y-4">
              {Object.entries(data.distribution.categories).length === 0 ? (
                <div className="text-sm text-slate-500">Sem dados de categoria.</div>
              ) : (
                Object.entries(data.distribution.categories)
                  .sort(([, a], [, b]) => b - a)
                  .map(([cat, count]) => (
                  <div key={cat} className="space-y-1">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-medium">{cat}</span>
                      <span className="text-slate-500">{count} ({Math.round((count / data.summary.total) * 100)}%)</span>
                    </div>
                    <div className="h-2 w-full bg-slate-100 rounded-full overflow-hidden">
                      <div 
                        className="h-full bg-primary" 
                        style={{ width: `${(count / data.summary.total) * 100}%` }}
                      />
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Tags em Alta</CardTitle>
            <CardDescription>Sugeridas pelos diagnósticos</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="flex flex-wrap gap-2">
              {Object.entries(data.emergingTags || {}).length === 0 ? (
                <div className="text-sm text-slate-500">Sem dados de tags.</div>
              ) : (
                Object.entries(data.emergingTags)
                  .sort(([, a], [, b]) => b - a)
                  .slice(0, 15)
                  .map(([tag, count]) => (
                  <div key={tag} className="flex items-center gap-2 bg-slate-100 px-3 py-1.5 rounded-full text-sm">
                    <span className="font-medium">{tag}</span>
                    <span className="bg-white px-1.5 rounded-full text-xs font-bold shadow-sm">{count}</span>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}

function MetricCard({ title, value, icon }: { title: string; value: number; icon: React.ReactNode }) {
  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
        <CardTitle className="text-sm font-medium">{title}</CardTitle>
        {icon}
      </CardHeader>
      <CardContent>
        <div className="text-2xl font-bold">{value}</div>
      </CardContent>
    </Card>
  );
}
