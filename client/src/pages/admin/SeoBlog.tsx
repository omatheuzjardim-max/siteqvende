import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { Link } from "wouter";
import AdminLayout from "@/layouts/AdminLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ExternalLink, Filter, Search, ShieldAlert } from "lucide-react";
import { GSC_INDEXATION_STATUSES } from "@shared/constants";

type SeoBlogRow = {
  id: number;
  title: string;
  slug: string;
  status: string;
  category: string;
  targetTag: string | null;
  gsc: {
    indexationStatus: string;
    lastCheckedAt: string | null;
    impressions28d: number | null;
    clicks28d: number | null;
    ctr28d: number | null;
    avgPosition28d: number | null;
    notes: string;
  };
  publishedAt: string | null;
  updatedAt: string | null;
  scores: {
    final: number;
    seo: number;
    readability: number;
    editorial: number;
    depth: number;
  };
  blockersCount: number;
  warningsCount: number;
  topIssues: Array<{ fieldId: string; fieldLabel: string; checkId: string; checkLabel: string; status: string }>;
};

type SeoBlogResponse = {
  filters: {
    status: string;
    category: string;
    tag: string;
    gscStatus?: string;
    issueField?: string;
    issueStatus?: string;
    minScore: number | null;
    search: string;
    limit: number;
  };
  summary: {
    totalRows: number;
    filteredRows: number;
    returnedRows: number;
    averageFinal: number | null;
    averageSeo: number | null;
    averageEditorial: number | null;
    averageDepth: number | null;
    withBlockers: number;
    withWarnings: number;
    trackedInGsc?: number;
    indexedInGsc?: number;
    totalImpressions28d?: number;
    totalClicks28d?: number;
  };
  facets: {
    statuses: Array<{ value: string; count: number }>;
    categories: Array<{ value: string; count: number }>;
    targetTags: Array<{ value: string; count: number }>;
    gscStatuses: Array<{ value: string; count: number }>;
    issueFields: Array<{ value: string; label: string; count: number }>;
  };
  rows: SeoBlogRow[];
};

function scoreClass(score: number | null) {
  if (score === null || Number.isNaN(score)) return "bg-slate-100 text-slate-600";
  if (score >= 80) return "bg-emerald-50 text-emerald-700 border-emerald-200";
  if (score >= 60) return "bg-amber-50 text-amber-700 border-amber-200";
  return "bg-rose-50 text-rose-700 border-rose-200";
}

function ScoreBadge({ label, score }: { label: string; score: number | null }) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-2 py-1 text-xs font-semibold ${scoreClass(score)}`}>
      <span>{label}</span>
      <span>{score ?? "-"}/100</span>
    </span>
  );
}

function formatDate(value: string | null) {
  if (!value) return "—";
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "—";
  return date.toLocaleDateString("pt-BR");
}

function gscStatusLabel(value: string | null | undefined) {
  const found = GSC_INDEXATION_STATUSES.find((s) => s.id === value);
  return found?.label || "Não verificado";
}

export default function SeoBlog() {
  const initialParams = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  const [status, setStatus] = useState(initialParams.get("status") || "all");
  const [category, setCategory] = useState(initialParams.get("category") || "all");
  const [tag, setTag] = useState(initialParams.get("tag") || "all");
  const [gscStatus, setGscStatus] = useState(initialParams.get("gscStatus") || "all");
  const [issueField, setIssueField] = useState(initialParams.get("issueField") || "all");
  const [issueStatus, setIssueStatus] = useState(initialParams.get("issueStatus") || "all");
  const [minScore, setMinScore] = useState(initialParams.get("minScore") || "all");
  const [search, setSearch] = useState(initialParams.get("search") || "");

  const queryString = useMemo(() => {
    const params = new URLSearchParams();
    if (status !== "all") params.set("status", status);
    if (category !== "all") params.set("category", category);
    if (tag !== "all") params.set("tag", tag);
    if (gscStatus !== "all") params.set("gscStatus", gscStatus);
    if (issueField !== "all") params.set("issueField", issueField);
    if (issueStatus !== "all") params.set("issueStatus", issueStatus);
    if (minScore !== "all") params.set("minScore", minScore);
    if (search.trim()) params.set("search", search.trim());
    params.set("limit", "200");
    return params.toString();
  }, [status, category, tag, gscStatus, issueField, issueStatus, minScore, search]);

  const { data, isLoading, error, refetch, isFetching } = useQuery<SeoBlogResponse>({
    queryKey: [`/api/admin/seo/blog${queryString ? `?${queryString}` : ""}`],
  });

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div className="flex flex-col gap-2 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight">SEO do Blog</h1>
            <p className="text-slate-500">Posts ordenados por score, pendências e prioridade de ação</p>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetch()} disabled={isFetching}>
            Atualizar
          </Button>
        </div>

        <Card>
          <CardHeader className="pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <Filter className="h-4 w-4 text-primary" />
              Filtros (backend)
            </CardTitle>
            <CardDescription>Filtros enviados ao endpoint `/api/admin/seo/blog`</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-7">
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Buscar</label>
                <div className="relative">
                  <Search className="pointer-events-none absolute left-2 top-2.5 h-4 w-4 text-slate-400" />
                  <Input className="pl-8" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Título, slug, tag..." />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Status</label>
                <Select value={status} onValueChange={setStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    {(data?.facets.statuses || []).map((item) => (
                      <SelectItem key={item.value} value={item.value}>{item.value} ({item.count})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Categoria</label>
                <Select value={category} onValueChange={setCategory}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas</SelectItem>
                    {(data?.facets.categories || []).map((item) => (
                      <SelectItem key={item.value} value={item.value}>{item.value} ({item.count})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Tag alvo</label>
                <Select value={tag} onValueChange={setTag}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todas</SelectItem>
                    {(data?.facets.targetTags || []).map((item) => (
                      <SelectItem key={item.value} value={item.value}>{item.value} ({item.count})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Campo com pendência</label>
                <Select value={issueField} onValueChange={setIssueField}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    {(data?.facets.issueFields || []).map((item) => (
                      <SelectItem key={item.value} value={item.value}>{item.label} ({item.count})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Score mínimo</label>
                <Select value={minScore} onValueChange={setMinScore}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Sem mínimo</SelectItem>
                    <SelectItem value="40">40+</SelectItem>
                    <SelectItem value="60">60+</SelectItem>
                    <SelectItem value="70">70+</SelectItem>
                    <SelectItem value="80">80+</SelectItem>
                    <SelectItem value="90">90+</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Indexação (GSC manual)</label>
                <Select value={gscStatus} onValueChange={setGscStatus}>
                  <SelectTrigger><SelectValue placeholder="Todos" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Todos</SelectItem>
                    {(data?.facets.gscStatuses || []).map((item) => (
                      <SelectItem key={item.value} value={item.value}>{gscStatusLabel(item.value)} ({item.count})</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-slate-600">Severidade da pendência</label>
                <Select value={issueStatus} onValueChange={setIssueStatus}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">Fail + Warn</SelectItem>
                    <SelectItem value="fail">Apenas fail</SelectItem>
                    <SelectItem value="warn">Apenas warn</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
          </CardContent>
        </Card>

        {isLoading && <div className="text-sm text-slate-500">Carregando visão de SEO do blog...</div>}
        {error && <div className="text-sm text-red-600">Erro ao carregar visão de SEO do blog.</div>}

        {data && (
          <>
            <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-8">
              <Card><CardContent className="pt-6"><div className="text-xs text-slate-500">Posts no escopo</div><div className="text-2xl font-bold">{data.summary.filteredRows}</div></CardContent></Card>
              <Card><CardContent className="pt-6"><div className="text-xs text-slate-500">Média final</div><div className="text-2xl font-bold">{data.summary.averageFinal ?? "-"}<span className="text-sm text-slate-500">/100</span></div></CardContent></Card>
              <Card><CardContent className="pt-6"><div className="text-xs text-slate-500">SEO</div><div className="text-2xl font-bold">{data.summary.averageSeo ?? "-"}<span className="text-sm text-slate-500">/100</span></div></CardContent></Card>
              <Card><CardContent className="pt-6"><div className="text-xs text-slate-500">Naturalidade</div><div className="text-2xl font-bold">{data.summary.averageEditorial ?? "-"}<span className="text-sm text-slate-500">/100</span></div></CardContent></Card>
              <Card><CardContent className="pt-6"><div className="text-xs text-slate-500">Profundidade</div><div className="text-2xl font-bold">{data.summary.averageDepth ?? "-"}<span className="text-sm text-slate-500">/100</span></div></CardContent></Card>
              <Card><CardContent className="pt-6"><div className="text-xs text-slate-500">Blockers / Warnings</div><div className="text-2xl font-bold">{data.summary.withBlockers}/{data.summary.withWarnings}</div></CardContent></Card>
              <Card><CardContent className="pt-6"><div className="text-xs text-slate-500">Indexados (manual)</div><div className="text-2xl font-bold">{data.summary.indexedInGsc ?? 0}<span className="text-sm text-slate-500">/{data.summary.trackedInGsc ?? 0}</span></div></CardContent></Card>
              <Card><CardContent className="pt-6"><div className="text-xs text-slate-500">Impr./Cliques 28d</div><div className="text-2xl font-bold">{data.summary.totalImpressions28d ?? 0}<span className="text-sm text-slate-500">/{data.summary.totalClicks28d ?? 0}</span></div></CardContent></Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Posts (prioridade de correção)</CardTitle>
                <CardDescription>
                  Ordenado por score final (pior para melhor). Tudo derivado do backend (`/api/admin/seo/blog`).
                </CardDescription>
              </CardHeader>
              <CardContent>
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[1280px] text-sm">
                    <thead className="text-left text-xs uppercase tracking-wide text-slate-500">
                      <tr className="border-b">
                        <th className="py-2 pr-3">Post</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 pr-3">Categoria</th>
                        <th className="py-2 pr-3">Tag</th>
                        <th className="py-2 pr-3">Indexação (GSC)</th>
                        <th className="py-2 pr-3">Scores</th>
                        <th className="py-2 pr-3">Pendências</th>
                        <th className="py-2 pr-3">Datas</th>
                        <th className="py-2">Ações</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.rows.length === 0 ? (
                        <tr>
                          <td colSpan={9} className="py-6 text-center text-slate-500">Nenhum post no filtro atual.</td>
                        </tr>
                      ) : (
                        data.rows.map((row) => (
                          <tr key={row.id} className="border-b align-top">
                            <td className="py-3 pr-3">
                              <div className="font-medium text-slate-900">{row.title}</div>
                              <div className="text-xs text-slate-500">/{row.slug}</div>
                            </td>
                            <td className="py-3 pr-3">
                              <Badge variant="outline" className="capitalize">{row.status}</Badge>
                            </td>
                            <td className="py-3 pr-3 text-slate-700">{row.category || "—"}</td>
                            <td className="py-3 pr-3">
                              {row.targetTag ? <Badge variant="secondary">{row.targetTag}</Badge> : <span className="text-slate-400">—</span>}
                            </td>
                            <td className="py-3 pr-3">
                              <div className="space-y-1 text-xs">
                                <Badge variant="outline" className="whitespace-nowrap">{gscStatusLabel(row.gsc?.indexationStatus)}</Badge>
                                <div className="text-slate-500">
                                  {row.gsc?.impressions28d ?? 0} impr. · {row.gsc?.clicks28d ?? 0} cliques
                                </div>
                                {row.gsc?.avgPosition28d !== null && row.gsc?.avgPosition28d !== undefined && (
                                  <div className="text-slate-500">Pos. méd.: {row.gsc.avgPosition28d}</div>
                                )}
                              </div>
                            </td>
                            <td className="py-3 pr-3">
                              <div className="flex flex-wrap gap-2">
                                <ScoreBadge label="Final" score={row.scores.final} />
                                <ScoreBadge label="SEO" score={row.scores.seo} />
                                <ScoreBadge label="Nat." score={row.scores.editorial} />
                                <ScoreBadge label="Prof." score={row.scores.depth} />
                              </div>
                            </td>
                            <td className="py-3 pr-3">
                              <div className="space-y-1">
                                <div className="text-xs text-slate-600">
                                  <span className="font-semibold text-rose-700">{row.blockersCount}</span> blockers ·{" "}
                                  <span className="font-semibold text-amber-700">{row.warningsCount}</span> warnings
                                </div>
                                <div className="flex max-w-[260px] flex-wrap gap-1">
                                  {row.topIssues.length === 0 ? (
                                    <span className="text-xs text-slate-400">Sem pendências principais</span>
                                  ) : (
                                    row.topIssues.map((issue) => (
                                      <Badge
                                        key={`${row.id}-${issue.fieldId}-${issue.checkId}`}
                                        variant="outline"
                                        className={
                                          issue.status === "fail"
                                            ? "border-rose-200 bg-rose-50 text-rose-700"
                                            : "border-amber-200 bg-amber-50 text-amber-700"
                                        }
                                      >
                                        {issue.fieldLabel}
                                      </Badge>
                                    ))
                                  )}
                                </div>
                              </div>
                            </td>
                            <td className="py-3 pr-3 text-xs text-slate-600">
                              <div>Pub.: {formatDate(row.publishedAt)}</div>
                              <div>Upd.: {formatDate(row.updatedAt)}</div>
                            </td>
                            <td className="py-3">
                              <div className="flex flex-col items-start gap-2">
                                <Link href={`/admin/blog/${row.id}`}>
                                  <Button size="sm" variant="outline">Abrir editor</Button>
                                </Link>
                                <a href={`/blog/${row.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center text-xs font-medium text-primary hover:underline">
                                  Ver post <ExternalLink className="ml-1 h-3 w-3" />
                                </a>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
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
