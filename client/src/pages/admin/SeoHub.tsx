import AdminLayout from "@/layouts/AdminLayout";
import { useQuery } from "@tanstack/react-query";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertTriangle, CheckCircle2, Globe, FileText, Radar, Search, ArrowRight } from "lucide-react";
import { Link } from "wouter";

type InventoryAlert = {
  severity: "high" | "medium" | "low";
  domain: "site" | "blog" | "inventory" | "diagnostics";
  code: string;
  message: string;
  action: string;
  actionHref?: string;
  actionLabel?: string;
};

type InventoryAlertGroup = {
  domain: "site" | "blog" | "inventory" | "diagnostics";
  total: number;
  high: number;
  medium: number;
  low: number;
  topAlert: InventoryAlert | null;
  actionHref?: string;
  actionLabel?: string;
};

type SeoInventory = {
  generatedAt: string;
  scores?: {
    internalSeoMother: number | null;
    siteStructureBase: number | null;
    blogEditorialAverage: number | null;
    blogSeoAverage: number | null;
    gscConnected?: number | null;
  };
  site: {
    infra: {
      publicBaseUrl: string | null;
      canonicalBaseUrlConfigured: boolean;
      robots: {
        exists: boolean;
        hasSitemapDirective: boolean;
        disallowAll: boolean;
      };
      sitemap: {
        ok: boolean;
        urlCount: number;
        publishedPostUrlCount: number;
        categoryUrlCount: number;
      };
      redirects: {
        redirects301Count: number;
        tombstones410Count: number;
      };
    };
    pages: {
      keyPagesCoverage?: {
        coreRoutes: Array<{ url: string }>;
        blogCategories: Array<{ url: string; label: string }>;
        recentPublishedSample: Array<{
          url: string;
          title: string;
          hasMetaTitle: boolean;
          hasMetaDescription: boolean;
          hasCanonicalPath: boolean;
          hasCoverImage: boolean;
        }>;
      };
    };
  };
  blog: {
    totals: {
      all: number;
      published: number;
      review: number;
      draft: number;
      scheduled: number;
    };
    scores: {
      averageFinal: number | null;
      averageSeo: number | null;
      averageEditorialNaturalness: number | null;
      averageEditorialDepth: number | null;
      publishedWithBlockers: number;
      publishedWithWarnings: number;
    };
    topIssues: Array<{ key: string; label: string; count: number; severity: "fail" | "warn" }>;
    worstPosts: Array<{ id: number; title: string; slug: string; score: number; topIssues: Array<{ field: string; check: string; status: string }> }>;
    clusters: {
      byCategory: Array<{ category: string; count: number }>;
      byTargetTag: Array<{ tag: string; count: number }>;
    };
    gscConnected?: {
      trackedPosts: number;
      indexedPosts: number;
      untrackedPosts: number;
      trackedCoveragePct: number | null;
      indexedCoveragePct: number | null;
      totalImpressions28d: number;
      totalClicks28d: number;
      avgCtr28d: number | null;
      avgPosition28d: number | null;
      statuses: Record<string, number>;
    };
  };
  diagnostics: {
    totals: { total: number };
    coverage: Record<string, { count: number; pct: number | null }>;
    topIssues: Array<{ key: string; label: string; count: number }>;
  };
  alerts: InventoryAlert[];
  groupedAlerts?: InventoryAlertGroup[];
  marketAlerts?: InventoryAlert[];
  groupedMarketAlerts?: InventoryAlertGroup[];
};

function statusChip(ok: boolean) {
  return ok ? (
    <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700">
      <CheckCircle2 className="h-3 w-3" /> OK
    </span>
  ) : (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-1 text-xs font-medium text-amber-700">
      <AlertTriangle className="h-3 w-3" /> Atenção
    </span>
  );
}

function scorePill(value: number | null) {
  if (value === null || Number.isNaN(value)) {
    return <span className="rounded-full bg-slate-100 px-2 py-1 text-xs font-medium text-slate-600">Sem dados</span>;
  }
  const cls =
    value >= 80
      ? "bg-emerald-50 text-emerald-700"
      : value >= 60
        ? "bg-amber-50 text-amber-700"
        : "bg-rose-50 text-rose-700";
  return <span className={`rounded-full px-2 py-1 text-xs font-semibold ${cls}`}>{value}/100</span>;
}

function domainLabel(domain: InventoryAlertGroup["domain"]) {
  switch (domain) {
    case "site": return "Site";
    case "blog": return "Blog";
    case "diagnostics": return "Diagnósticos";
    case "inventory": return "Inventário";
  }
}

export default function SeoHub() {
  const { data, isLoading, error } = useQuery<SeoInventory>({
    queryKey: ["/api/admin/seo/inventory"],
  });
  const topScores = data?.scores ?? {
    internalSeoMother: null,
    siteStructureBase: null,
    blogEditorialAverage: null,
    blogSeoAverage: null,
    gscConnected: null,
  };

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">SEO</h1>
            <p className="text-slate-500">Inventário unificado de Site + SEO + Blog</p>
          </div>
          {data?.generatedAt && (
            <div className="text-xs text-slate-500">
              Atualizado em {new Date(data.generatedAt).toLocaleString("pt-BR")}
            </div>
          )}
        </div>

        {isLoading && <div className="text-sm text-slate-500">Carregando inventário SEO...</div>}
        {error && <div className="text-sm text-red-600">Erro ao carregar inventário SEO.</div>}

        {data && (
          <>
            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Search className="h-4 w-4 text-primary" />
                  Nota Mãe SEO (interno)
                </CardTitle>
                <CardDescription>Combina base estrutural do site + qualidade editorial média do blog (backend)</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                <div className="flex items-center gap-3">
                  {scorePill(topScores.internalSeoMother)}
                  <span className="text-sm text-slate-600">Visão consolidada do nosso ecossistema (sem diagnósticos de terceiros)</span>
                </div>
                <div className="flex flex-wrap gap-2 text-xs">
                  {scorePill(topScores.siteStructureBase)}
                  <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600">Base estrutural</span>
                  {scorePill(topScores.blogEditorialAverage)}
                  <span className="rounded-full bg-slate-100 px-2 py-1 text-slate-600">Blog (média final)</span>
                </div>
              </CardContent>
            </Card>

            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Globe className="h-4 w-4 text-primary" />
                    Site (Base Técnica)
                  </CardTitle>
                  <CardDescription>Infra de rastreamento e indexação</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span>Robots</span>
                    {statusChip(data.site.infra.robots.exists && data.site.infra.robots.hasSitemapDirective && !data.site.infra.robots.disallowAll)}
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Sitemap</span>
                    <span className="font-medium">{data.site.infra.sitemap.urlCount} URLs</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Canonical base</span>
                    {statusChip(data.site.infra.canonicalBaseUrlConfigured)}
                  </div>
                  <div className="text-xs text-slate-500">
                    301: {data.site.infra.redirects.redirects301Count} · 410: {data.site.infra.redirects.tombstones410Count}
                  </div>
                  <Link href="/admin/seo/indexacao" className="inline-flex items-center text-xs font-medium text-primary hover:underline">
                    Ver detalhes <ArrowRight className="ml-1 h-3 w-3" />
                  </Link>
                  <Link href="/admin/seo/redirecionamentos" className="inline-flex items-center text-xs font-medium text-primary hover:underline">
                    Gerenciar 301/410 <ArrowRight className="ml-1 h-3 w-3" />
                  </Link>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Search className="h-4 w-4 text-primary" />
                    SEO (Inventário)
                  </CardTitle>
                  <CardDescription>Alertas internos (site + blog)</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span>Alertas críticos</span>
                    <span className="font-medium">
                      {data.alerts.filter((a) => a.severity === "high").length}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Grupos acionáveis</span>
                    <span className="font-medium">{(data.groupedAlerts || []).length}</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Site + Blog. Os diagnósticos de terceiros ficam separados em “Mercado”.
                  </div>
                  <Link href="/admin/seo/indexacao" className="inline-flex items-center text-xs font-medium text-primary hover:underline">
                    Ver indexação <ArrowRight className="ml-1 h-3 w-3" />
                  </Link>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FileText className="h-4 w-4 text-primary" />
                    Blog
                  </CardTitle>
                  <CardDescription>Qualidade editorial e consistência</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span>Score médio</span>
                    {scorePill(data.blog.scores.averageFinal)}
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Publicados</span>
                    <span className="font-medium">{data.blog.totals.published}</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Blockers: {data.blog.scores.publishedWithBlockers} · Warnings: {data.blog.scores.publishedWithWarnings}
                  </div>
                  <Link href="/admin/seo/blog" className="inline-flex items-center text-xs font-medium text-primary hover:underline">
                    Ver detalhes <ArrowRight className="ml-1 h-3 w-3" />
                  </Link>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Search className="h-4 w-4 text-primary" />
                    SEO Conectado (Google)
                  </CardTitle>
                  <CardDescription>Acompanhamento manual de indexação e performance</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span>Cobertura (manual)</span>
                    {scorePill(topScores.gscConnected ?? null)}
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Indexados</span>
                    <span className="font-medium">
                      {data.blog.gscConnected?.indexedPosts ?? 0}/{data.blog.totals.published}
                    </span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Rastreados: {data.blog.gscConnected?.trackedPosts ?? 0} · Sem acompanhamento: {data.blog.gscConnected?.untrackedPosts ?? data.blog.totals.published}
                  </div>
                  <div className="text-xs text-slate-500">
                    28d: {data.blog.gscConnected?.totalImpressions28d ?? 0} impressões · {data.blog.gscConnected?.totalClicks28d ?? 0} cliques
                  </div>
                  <Link href="/admin/seo/blog?status=published" className="inline-flex items-center text-xs font-medium text-primary hover:underline">
                    Atualizar status/métricas <ArrowRight className="ml-1 h-3 w-3" />
                  </Link>
                </CardContent>
              </Card>

              <Card>
                <CardHeader className="pb-3">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Radar className="h-4 w-4 text-primary" />
                    Mercado (Diagnósticos)
                  </CardTitle>
                  <CardDescription>O que os sites auditados mostram</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3 text-sm">
                  <div className="flex items-center justify-between">
                    <span>Top falha</span>
                    <span className="max-w-[150px] truncate text-right font-medium">
                      {data.diagnostics.topIssues[0]?.label || "Sem dados"}
                    </span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span>Blog signals</span>
                    <span className="font-medium">{data.diagnostics.coverage.blogSignals?.pct ?? "-"}%</span>
                  </div>
                  <div className="text-xs text-slate-500">
                    Diagnósticos de sites de terceiros (não é auditoria do nosso domínio).
                  </div>
                  <div className="text-xs text-slate-500">
                    Alertas de mercado: {data.marketAlerts?.length ?? 0}
                  </div>
                  <Link href="/admin/blog/automation/insights" className="inline-flex items-center text-xs font-medium text-primary hover:underline">
                    Ver insights <ArrowRight className="ml-1 h-3 w-3" />
                  </Link>
                  <Link href="/admin/inteligencia" className="inline-flex items-center text-xs font-medium text-primary hover:underline">
                    Abrir diagnósticos (terceiros) <ArrowRight className="ml-1 h-3 w-3" />
                  </Link>
                </CardContent>
              </Card>
            </div>

            <div className="grid gap-6 lg:grid-cols-3">
              <Card className="lg:col-span-2">
                <CardHeader>
                  <CardTitle>Alertas SEO (acionáveis)</CardTitle>
                  <CardDescription>Prioridades imediatas para Site + SEO + Blog</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {data.alerts.length === 0 ? (
                    <div className="text-sm text-slate-500">Sem alertas no momento.</div>
                  ) : (
                    data.alerts.map((alert) => (
                      <div key={alert.code} className="rounded-lg border p-3">
                        <div className="mb-1 flex items-center gap-2">
                          <span
                            className={`rounded-full px-2 py-0.5 text-[11px] font-semibold uppercase ${
                              alert.severity === "high"
                                ? "bg-rose-50 text-rose-700"
                                : alert.severity === "medium"
                                  ? "bg-amber-50 text-amber-700"
                                  : "bg-sky-50 text-sky-700"
                            }`}
                          >
                            {alert.severity}
                          </span>
                          <span className="text-sm font-medium">{alert.message}</span>
                        </div>
                        <div className="text-xs text-slate-500">{alert.action}</div>
                        {alert.actionHref && (
                          <div className="mt-2">
                            <Link
                              href={alert.actionHref}
                              className="inline-flex items-center text-xs font-medium text-primary hover:underline"
                            >
                              {alert.actionLabel || "Ir para ação"} <ArrowRight className="ml-1 h-3 w-3" />
                            </Link>
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Top Pendências (Blog)</CardTitle>
                  <CardDescription>Checks mais frequentes nos posts publicados</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {data.blog.topIssues.length === 0 ? (
                    <div className="text-sm text-slate-500">Sem pendências agregadas.</div>
                  ) : (
                    data.blog.topIssues.slice(0, 8).map((issue) => (
                      <div key={issue.key} className="flex items-center justify-between gap-3 text-sm">
                        <span className="line-clamp-2 text-slate-700">{issue.label}</span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold">{issue.count}</span>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>

              <Card>
                <CardHeader>
                  <CardTitle>Grupos de Alertas (ações rápidas)</CardTitle>
                  <CardDescription>Agrupado no backend para SEO interno (site + blog)</CardDescription>
                </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-4">
                {(data.groupedAlerts || []).length === 0 ? (
                  <div className="text-sm text-slate-500">Sem grupos de alertas no momento.</div>
                ) : (
                  (data.groupedAlerts || []).map((group) => (
                    <div key={group.domain} className="rounded-xl border p-4">
                      <div className="mb-2 flex items-center justify-between">
                        <div className="text-sm font-semibold">{domainLabel(group.domain)}</div>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold">{group.total}</span>
                      </div>
                      <div className="mb-2 flex flex-wrap gap-1 text-xs">
                        {group.high > 0 && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-700">high {group.high}</span>}
                        {group.medium > 0 && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">medium {group.medium}</span>}
                        {group.low > 0 && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-700">low {group.low}</span>}
                      </div>
                      <div className="text-xs text-slate-600 line-clamp-3">
                        {group.topAlert?.message || "Sem alerta principal"}
                      </div>
                      {group.actionHref && (
                        <div className="mt-3">
                          <Link href={group.actionHref} className="inline-flex items-center text-xs font-medium text-primary hover:underline">
                            {group.actionLabel || "Ir para ação"} <ArrowRight className="ml-1 h-3 w-3" />
                          </Link>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Alertas de Mercado (diagnósticos de terceiros)</CardTitle>
                <CardDescription>
                  Separado do SEO interno. Serve para pauta/produto, não para avaliar a estrutura do nosso domínio.
                </CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {(data.groupedMarketAlerts || []).length === 0 ? (
                  <div className="text-sm text-slate-500">Sem alertas de mercado no momento.</div>
                ) : (
                  (data.groupedMarketAlerts || []).map((group) => (
                    <div key={`market-${group.domain}`} className="rounded-xl border p-4">
                      <div className="mb-2 flex items-center justify-between">
                        <div className="text-sm font-semibold">{domainLabel(group.domain)}</div>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-xs font-semibold">{group.total}</span>
                      </div>
                      <div className="text-xs text-slate-600 line-clamp-3">
                        {group.topAlert?.message || "Sem alerta principal"}
                      </div>
                      {group.actionHref && (
                        <div className="mt-3">
                          <Link href={group.actionHref} className="inline-flex items-center text-xs font-medium text-primary hover:underline">
                            {group.actionLabel || "Ir para ação"} <ArrowRight className="ml-1 h-3 w-3" />
                          </Link>
                        </div>
                      )}
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
