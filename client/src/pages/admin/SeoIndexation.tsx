import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import AdminLayout from "@/layouts/AdminLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Globe, Search } from "lucide-react";
import { Link } from "wouter";

type IndexRow = {
  id?: number;
  url: string;
  type: "core_route" | "blog_category" | "blog_post" | "blog_post_non_published";
  source: "site-manifest" | "category-manifest" | "blog-db";
  expectedHttpStatus: number;
  title?: string;
  slug?: string;
  status?: string;
  category?: string | null;
  targetTag?: string | null;
  metaTitleOk: boolean | null;
  metaDescriptionOk: boolean | null;
  canonicalOk: boolean | null;
  coverImageOk: boolean | null;
  coverImageAltOk: boolean | null;
  schemaStatus: "unknown" | "present" | "missing" | "error";
  ogStatus: "unknown" | "present" | "missing" | "error";
  noindexStatus: "unknown" | "indexable" | "noindex" | "error";
  actualHttpStatus?: number | null;
  scoreFinal?: number | null;
  publishedAt?: string | null;
  updatedAt?: string | null;
};

type IndexResponse = {
  generatedAt: string;
  capabilities: {
    renderInspection: boolean;
    realHttpStatusForBlogSlugHtml: boolean;
    note: string;
  };
  infra: {
    publicBaseUrl: string | null;
    canonicalBaseUrlConfigured: boolean;
    robots: { exists: boolean; hasSitemapDirective: boolean; disallowAll: boolean };
    sitemap: { dynamicRoute: string; estimatedUrlCount: number };
    redirects: { redirects301Count: number; tombstones410Count: number };
  };
  summary: {
    totalRows: number;
    coreRoutes: number;
    blogCategories: number;
    publishedBlogPosts: number;
    nonPublishedBlogPosts: number;
    knownCoverageRows: number;
    metaTitleCoveragePct: number | null;
    metaDescriptionCoveragePct: number | null;
    canonicalCoveragePct: number | null;
    coverImageCoveragePct: number | null;
    coverImageAltCoveragePct: number | null;
  };
  scores: {
    structureSeo: number | null;
    inventoryBase: number | null;
    renderInspection: number | null;
  };
  inspectionSummary: {
    enabled: boolean;
    inspectedRows: number;
    inspectedRowsWithActualStatus: number;
    httpMatchCount: number;
    httpMismatchCount: number;
    schemaMissingCount: number;
    ogMissingCount: number;
    unexpectedNoindexCount: number;
    inspectionErrorCount: number;
  };
  actionGroups: Array<{
    code: string;
    domain: "site" | "blog";
    severity: "high" | "medium" | "low";
    count: number;
    label: string;
    message: string;
    actionHref: string;
    actionLabel: string;
  }>;
  groupedActionGroups: Array<{
    domain: "site" | "blog";
    totalCount: number;
    high: number;
    medium: number;
    low: number;
    items: Array<{
      code: string;
      severity: "high" | "medium" | "low";
      count: number;
      label: string;
      message: string;
      actionHref: string;
      actionLabel: string;
    }>;
  }>;
  rows: IndexRow[];
};

function boolBadge(value: boolean | null, label = "ok") {
  if (value === null) return <Badge variant="outline" className="text-slate-500">N/D</Badge>;
  return value ? (
    <Badge className="bg-emerald-600 hover:bg-emerald-600">{label}</Badge>
  ) : (
    <Badge variant="destructive">falta</Badge>
  );
}

function scoreBadge(value: number | null, label?: string) {
  if (value === null || Number.isNaN(value)) {
    return <Badge variant="outline" className="text-slate-500">{label ? `${label}: N/D` : "N/D"}</Badge>;
  }
  const cls =
    value >= 80
      ? "bg-emerald-600 hover:bg-emerald-600"
      : value >= 60
        ? "bg-amber-600 hover:bg-amber-600"
        : "bg-rose-600 hover:bg-rose-600";
  return <Badge className={cls}>{label ? `${label}: ${value}/100` : `${value}/100`}</Badge>;
}

function statusBadge(
  kind: "schema" | "og" | "noindex",
  value: IndexRow["schemaStatus"] | IndexRow["ogStatus"] | IndexRow["noindexStatus"],
) {
  const prefix = kind === "schema" ? "Schema" : kind === "og" ? "OG" : "Noindex";
  if (value === "unknown") return <Badge variant="outline">{prefix}: N/D</Badge>;
  if (value === "error") return <Badge variant="destructive">{prefix}: erro</Badge>;
  if (kind === "noindex") {
    if (value === "indexable") return <Badge className="bg-emerald-600 hover:bg-emerald-600">{prefix}: indexável</Badge>;
    return <Badge variant="destructive">{prefix}: noindex</Badge>;
  }
  if (value === "present") return <Badge className="bg-emerald-600 hover:bg-emerald-600">{prefix}: ok</Badge>;
  return <Badge variant="destructive">{prefix}: falta</Badge>;
}

export default function SeoIndexation() {
  const initialParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const [typeFilter, setTypeFilter] = useState(initialParams.get("type") || "all");
  const [search, setSearch] = useState(initialParams.get("search") || "");
  const [showNonPublished, setShowNonPublished] = useState(initialParams.get("includeDrafts") === "true" ? "true" : "false");
  const [enableInspection, setEnableInspection] = useState(initialParams.get("inspect") === "true" ? "true" : "false");
  const [inspectLimit, setInspectLimit] = useState(initialParams.get("inspectLimit") || "40");
  const [inspectIssue, setInspectIssue] = useState(initialParams.get("inspectIssue") || "all");

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (showNonPublished === "true") params.set("includeDrafts", "true");
    params.set("limit", "200");
    if (enableInspection === "true") {
      params.set("inspect", "true");
      const parsedLimit = Number(inspectLimit);
      if (Number.isFinite(parsedLimit)) {
        params.set("inspectLimit", String(Math.max(1, Math.min(200, parsedLimit))));
      }
    }
    return params.toString();
  }, [showNonPublished, enableInspection, inspectLimit]);

  const { data, isLoading, error, refetch, isFetching } = useQuery<IndexResponse>({
    queryKey: [`/api/admin/seo/indexacao${queryString ? `?${queryString}` : ""}`],
  });

  const rows = useMemo(() => {
    if (!data) return [];
    return data.rows.filter((row) => {
      if (typeFilter !== "all" && row.type !== typeFilter) return false;
      if (inspectIssue !== "all") {
        if (inspectIssue === "httpMismatch") {
          if (!(typeof row.actualHttpStatus === "number" && row.actualHttpStatus !== row.expectedHttpStatus)) return false;
        } else if (inspectIssue === "schemaMissing") {
          if (row.schemaStatus !== "missing") return false;
        } else if (inspectIssue === "ogMissing") {
          if (row.ogStatus !== "missing") return false;
        } else if (inspectIssue === "unexpectedNoindex") {
          if (!(row.expectedHttpStatus === 200 && row.noindexStatus === "noindex")) return false;
        } else if (inspectIssue === "inspectionError") {
          if (!(row.schemaStatus === "error" || row.ogStatus === "error" || row.noindexStatus === "error")) return false;
        }
      }
      if (search.trim()) {
        const hay = `${row.url} ${row.title || ""} ${row.slug || ""} ${row.category || ""} ${row.targetTag || ""}`.toLowerCase();
        if (!hay.includes(search.trim().toLowerCase())) return false;
      }
      return true;
    });
  }, [data, typeFilter, inspectIssue, search]);

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">Indexação & Rastreio</h1>
            <p className="text-slate-500">Inventário de URLs-chave (backend-driven, sem crawler nesta fase)</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            Atualizar
          </Button>
        </div>

        {isLoading && <div className="text-sm text-slate-500">Carregando visão de indexação...</div>}
        {error && <div className="text-sm text-red-600">Erro ao carregar visão de indexação.</div>}

        {data && (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
              <Card>
                <CardContent className="pt-6">
                  <div className="text-xs text-slate-500">Nota Estrutura SEO</div>
                  <div className="mt-2">{scoreBadge(data.scores.structureSeo)}</div>
                  <div className="mt-2 text-xs text-slate-500">Geral (inventário + inspeção render, quando ativa)</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-6">
                  <div className="text-xs text-slate-500">Inventário Base</div>
                  <div className="mt-2">{scoreBadge(data.scores.inventoryBase)}</div>
                  <div className="mt-2 text-xs text-slate-500">Robots, canonical base e cobertura de metadados dos posts</div>
                </CardContent>
              </Card>
              <Card>
                <CardContent className="pt-6">
                  <div className="text-xs text-slate-500">Inspeção Renderizada</div>
                  <div className="mt-2">{scoreBadge(data.scores.renderInspection)}</div>
                  <div className="mt-2 text-xs text-slate-500">
                    {data.inspectionSummary.enabled
                      ? `${data.inspectionSummary.inspectedRows} URLs inspecionadas`
                      : "Ative a inspeção para validar schema/OG/noindex por URL"}
                  </div>
                </CardContent>
              </Card>
              <Card><CardContent className="pt-6"><div className="text-xs text-slate-500">URLs inventariadas</div><div className="text-2xl font-bold">{data.summary.totalRows}</div></CardContent></Card>
              <Card><CardContent className="pt-6"><div className="text-xs text-slate-500">Meta + Canonical (posts)</div><div className="text-2xl font-bold">{Math.round(((data.summary.metaTitleCoveragePct ?? 0) + (data.summary.metaDescriptionCoveragePct ?? 0) + (data.summary.canonicalCoveragePct ?? 0)) / 3)}%</div></CardContent></Card>
            </div>

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="flex items-center gap-2 text-base">
                  <Globe className="h-4 w-4 text-primary" />
                  Infra de Indexação
                </CardTitle>
                <CardDescription>{data.capabilities.note}</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 text-sm">
                <div className="rounded-lg border p-3 xl:col-span-4">
                  <div className="text-xs text-slate-500">Ambiente SEO (URL pública canônica)</div>
                  <div className="mt-1 font-medium">
                    {data.infra.publicBaseUrl || "Não configurado"}
                  </div>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {boolBadge(data.infra.canonicalBaseUrlConfigured, "PUBLIC_BASE_URL / SITE_URL")}
                    {!data.infra.canonicalBaseUrlConfigured && (
                      <span className="text-xs text-amber-700">
                        Configure a URL pública do site nas variáveis de ambiente do deploy/local para canonicals e links absolutos corretos.
                      </span>
                    )}
                  </div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-slate-500">Robots</div>
                  <div className="mt-1 flex gap-2">
                    {boolBadge(data.infra.robots.exists, "arquivo")}
                    {boolBadge(data.infra.robots.hasSitemapDirective, "sitemap")}
                    {data.infra.robots.disallowAll ? <Badge variant="destructive">disallow all</Badge> : <Badge variant="outline">ok</Badge>}
                  </div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-slate-500">Sitemap</div>
                  <div className="mt-1 font-medium">{data.infra.sitemap.dynamicRoute}</div>
                  <div className="text-xs text-slate-500">{data.infra.sitemap.estimatedUrlCount} URLs (estimado)</div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-slate-500">Canonical Base</div>
                  <div className="mt-1">{data.infra.publicBaseUrl || "Não configurado"}</div>
                  <div className="mt-1">{boolBadge(data.infra.canonicalBaseUrlConfigured, "baseUrl")}</div>
                </div>
                <div className="rounded-lg border p-3">
                  <div className="text-xs text-slate-500">Redirects</div>
                  <div className="mt-1 font-medium">301: {data.infra.redirects.redirects301Count}</div>
                  <div className="text-xs text-slate-500">410: {data.infra.redirects.tombstones410Count}</div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Ações rápidas (Indexação)</CardTitle>
                <CardDescription>Agrupadas no backend a partir do inventário de indexação</CardDescription>
              </CardHeader>
              <CardContent className="grid gap-4 lg:grid-cols-2">
                {(data.groupedActionGroups || []).map((group) => (
                  <div key={group.domain} className="rounded-xl border p-4">
                    <div className="mb-2 flex items-center justify-between">
                      <div className="text-sm font-semibold capitalize">{group.domain}</div>
                      <Badge variant="outline">{group.totalCount}</Badge>
                    </div>
                    <div className="mb-3 flex flex-wrap gap-1 text-xs">
                      {group.high > 0 && <span className="rounded-full bg-rose-50 px-2 py-0.5 text-rose-700">high {group.high}</span>}
                      {group.medium > 0 && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-amber-700">medium {group.medium}</span>}
                      {group.low > 0 && <span className="rounded-full bg-sky-50 px-2 py-0.5 text-sky-700">low {group.low}</span>}
                    </div>
                    <div className="space-y-2">
                      {group.items.filter((item) => item.count > 0 || item.code === "indexation_redirects_tombstones").slice(0, 4).map((item) => (
                        <div key={item.code} className="rounded-lg border p-3">
                          <div className="flex items-start justify-between gap-3">
                            <div className="text-sm font-medium">{item.label}</div>
                            <Badge variant="outline">{item.count}</Badge>
                          </div>
                          <div className="mt-1 text-xs text-slate-500">{item.message}</div>
                          <div className="mt-2">
                            <Link href={item.actionHref} className="inline-flex items-center text-xs font-medium text-primary hover:underline">
                              {item.actionLabel}
                            </Link>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                ))}
              </CardContent>
            </Card>

            {data.inspectionSummary.enabled && (
              <Card>
                <CardHeader>
                  <CardTitle>Resumo da inspeção renderizada</CardTitle>
                  <CardDescription>Calculado no backend a partir das URLs inspecionadas nesta consulta</CardDescription>
                </CardHeader>
                <CardContent className="grid gap-3 md:grid-cols-2 xl:grid-cols-6 text-sm">
                  <div className="rounded-lg border p-3"><div className="text-xs text-slate-500">Inspecionadas</div><div className="text-xl font-semibold">{data.inspectionSummary.inspectedRows}</div></div>
                  <div className="rounded-lg border p-3"><div className="text-xs text-slate-500">HTTP divergente</div><div className="text-xl font-semibold">{data.inspectionSummary.httpMismatchCount}</div></div>
                  <div className="rounded-lg border p-3"><div className="text-xs text-slate-500">Sem schema</div><div className="text-xl font-semibold">{data.inspectionSummary.schemaMissingCount}</div></div>
                  <div className="rounded-lg border p-3"><div className="text-xs text-slate-500">Sem OG</div><div className="text-xl font-semibold">{data.inspectionSummary.ogMissingCount}</div></div>
                  <div className="rounded-lg border p-3"><div className="text-xs text-slate-500">Noindex inesperado</div><div className="text-xl font-semibold">{data.inspectionSummary.unexpectedNoindexCount}</div></div>
                  <div className="rounded-lg border p-3"><div className="text-xs text-slate-500">Falhas inspeção</div><div className="text-xl font-semibold">{data.inspectionSummary.inspectionErrorCount}</div></div>
                </CardContent>
              </Card>
            )}

            <Card>
              <CardHeader className="pb-3">
                <CardTitle className="text-base">Filtros de URL (frontend, sobre inventário backend)</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">Tipo</label>
                    <Select value={typeFilter} onValueChange={setTypeFilter}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos</SelectItem>
                        <SelectItem value="core_route">Core routes</SelectItem>
                        <SelectItem value="blog_category">Categorias</SelectItem>
                        <SelectItem value="blog_post">Posts publicados</SelectItem>
                        <SelectItem value="blog_post_non_published">Posts não publicados</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">Incluir não publicados</label>
                    <Select value={showNonPublished} onValueChange={setShowNonPublished}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="false">Não</SelectItem>
                        <SelectItem value="true">Sim</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">Buscar</label>
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-slate-400" />
                      <Input className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="URL, título, slug, categoria..." />
                    </div>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">Issue (inspeção)</label>
                    <Select value={inspectIssue} onValueChange={setInspectIssue}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">Todos</SelectItem>
                        <SelectItem value="httpMismatch">HTTP divergente</SelectItem>
                        <SelectItem value="schemaMissing">Schema ausente</SelectItem>
                        <SelectItem value="ogMissing">OG ausente</SelectItem>
                        <SelectItem value="unexpectedNoindex">Noindex inesperado</SelectItem>
                        <SelectItem value="inspectionError">Falha de inspeção</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">Inspeção renderizada</label>
                    <Select value={enableInspection} onValueChange={setEnableInspection}>
                      <SelectTrigger><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="false">Desligada (rápido)</SelectItem>
                        <SelectItem value="true">Ligada (Playwright)</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-xs font-medium text-slate-600">Amostra de inspeção</label>
                    <Input
                      type="number"
                      min={1}
                      max={200}
                      value={inspectLimit}
                      onChange={(e) => setInspectLimit(e.target.value)}
                      disabled={enableInspection !== "true"}
                    />
                  </div>
                </div>
              </CardContent>
            </Card>

            <Card>
              <CardHeader>
                <CardTitle>Tabela de URLs-chave</CardTitle>
                <CardDescription>
                  Fonte única: backend (`/api/admin/seo/indexacao`). {data.capabilities.note}
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1250px] text-sm">
                    <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr className="border-b">
                        <th className="py-2 pr-3">URL</th>
                        <th className="py-2 pr-3">Tipo</th>
                        <th className="py-2 pr-3">HTTP</th>
                        <th className="py-2 pr-3">Meta</th>
                        <th className="py-2 pr-3">Canonical</th>
                        <th className="py-2 pr-3">Imagem/ALT</th>
                        <th className="py-2 pr-3">Schema / OG / Noindex</th>
                        <th className="py-2 pr-3">Score</th>
                        <th className="py-2">Origem</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rows.map((row, idx) => (
                        <tr key={`${row.url}-${idx}`} className="border-b align-top">
                          <td className="py-3 pr-3">
                            <div className="font-medium">{row.url}</div>
                            {row.title && <div className="text-xs text-slate-500">{row.title}</div>}
                          </td>
                          <td className="py-3 pr-3">
                            <Badge variant="outline">{row.type}</Badge>
                            {row.category && <div className="mt-1 text-xs text-slate-500">{row.category}</div>}
                            {row.targetTag && <div className="mt-1 text-xs text-slate-500">tag: {row.targetTag}</div>}
                          </td>
                          <td className="py-3 pr-3">
                            <div className="flex flex-wrap gap-1">
                              <Badge variant={row.expectedHttpStatus === 200 ? "secondary" : "outline"}>
                                esperado {row.expectedHttpStatus}
                              </Badge>
                              {typeof row.actualHttpStatus === "number" && (
                                <Badge
                                  variant="outline"
                                  className={
                                    row.actualHttpStatus >= 200 && row.actualHttpStatus < 300
                                      ? "border-emerald-300 text-emerald-700"
                                      : row.actualHttpStatus >= 300 && row.actualHttpStatus < 400
                                        ? "border-sky-300 text-sky-700"
                                        : row.actualHttpStatus >= 400
                                          ? "border-amber-300 text-amber-700"
                                          : undefined
                                  }
                                >
                                  atual {row.actualHttpStatus}
                                </Badge>
                              )}
                            </div>
                          </td>
                          <td className="py-3 pr-3">
                            <div className="flex flex-wrap gap-1">
                              {boolBadge(row.metaTitleOk, "title")}
                              {boolBadge(row.metaDescriptionOk, "desc")}
                            </div>
                          </td>
                          <td className="py-3 pr-3">{boolBadge(row.canonicalOk, "canonical")}</td>
                          <td className="py-3 pr-3">
                            <div className="flex flex-wrap gap-1">
                              {boolBadge(row.coverImageOk, "capa")}
                              {boolBadge(row.coverImageAltOk, "alt")}
                            </div>
                          </td>
                          <td className="py-3 pr-3">
                            <div className="flex flex-wrap gap-1">
                              {statusBadge("schema", row.schemaStatus)}
                              {statusBadge("og", row.ogStatus)}
                              {statusBadge("noindex", row.noindexStatus)}
                            </div>
                          </td>
                          <td className="py-3 pr-3">
                            {row.scoreFinal === null || row.scoreFinal === undefined ? (
                              <span className="text-slate-400">—</span>
                            ) : (
                              <Badge variant="secondary">{row.scoreFinal}/100</Badge>
                            )}
                          </td>
                          <td className="py-3">
                            <div className="text-xs text-slate-500">{row.source}</div>
                            {row.status && <div className="text-xs text-slate-400">{row.status}</div>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </CardContent>
            </Card>
          </>
        )}
      </div>
    </AdminLayout>
  );
}
