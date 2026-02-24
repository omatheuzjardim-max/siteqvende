import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import AdminLayout from "@/layouts/AdminLayout";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { apiRequest } from "@/lib/queryClient";
import { useToast } from "@/hooks/use-toast";
import { ArrowRightLeft, Trash2 } from "lucide-react";

type RedirectsResponse = {
  summary: {
    redirects301Count: number;
    tombstones410Count: number;
  };
  redirects: Array<{ fromSlug: string; to: string }>;
  tombstones: Array<{ slug: string; deletedAt: string | null }>;
};

export default function SeoRedirects() {
  const queryClient = useQueryClient();
  const { toast } = useToast();

  const [redirectForm, setRedirectForm] = useState({ fromSlug: "", to: "" });
  const [tombstoneSlug, setTombstoneSlug] = useState("");

  const { data, isLoading, error } = useQuery<RedirectsResponse>({
    queryKey: ["/api/admin/seo/redirecionamentos"],
  });

  const refresh = () => queryClient.invalidateQueries({ queryKey: ["/api/admin/seo/redirecionamentos"] });

  const createRedirectMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/seo/redirecionamentos/301", redirectForm);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "301 salvo", description: "Redirecionamento criado/atualizado com sucesso." });
      setRedirectForm({ fromSlug: "", to: "" });
      refresh();
    },
    onError: (err: any) => {
      toast({ title: "Erro", description: err?.message || "Não foi possível salvar o 301.", variant: "destructive" });
    },
  });

  const removeRedirectMutation = useMutation({
    mutationFn: async (slug: string) => {
      const res = await apiRequest("DELETE", `/api/admin/seo/redirecionamentos/301/${encodeURIComponent(slug)}`);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "301 removido" });
      refresh();
    },
    onError: (err: any) => {
      toast({ title: "Erro", description: err?.message || "Não foi possível remover o 301.", variant: "destructive" });
    },
  });

  const createTombstoneMutation = useMutation({
    mutationFn: async () => {
      const res = await apiRequest("POST", "/api/admin/seo/redirecionamentos/410", { slug: tombstoneSlug });
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "410 salvo", description: "Tombstone criado/atualizado com sucesso." });
      setTombstoneSlug("");
      refresh();
    },
    onError: (err: any) => {
      toast({ title: "Erro", description: err?.message || "Não foi possível salvar o 410.", variant: "destructive" });
    },
  });

  const removeTombstoneMutation = useMutation({
    mutationFn: async (slug: string) => {
      const res = await apiRequest("DELETE", `/api/admin/seo/redirecionamentos/410/${encodeURIComponent(slug)}`);
      return res.json();
    },
    onSuccess: () => {
      toast({ title: "410 removido" });
      refresh();
    },
    onError: (err: any) => {
      toast({ title: "Erro", description: err?.message || "Não foi possível remover o 410.", variant: "destructive" });
    },
  });

  return (
    <AdminLayout>
      <div className="space-y-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Redirecionamentos</h1>
          <p className="text-slate-500">Gerencie 301 e 410 usados pelo fluxo público de `/blog/:slug`</p>
        </div>

        {isLoading && <div className="text-sm text-slate-500">Carregando redirecionamentos...</div>}
        {error && <div className="text-sm text-red-600">Erro ao carregar redirecionamentos.</div>}

        {data && (
          <>
            <div className="grid gap-4 md:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Resumo</CardTitle>
                  <CardDescription>Dados lidos do backend (`blog_slug_redirects` / `blog_deleted_slugs`)</CardDescription>
                </CardHeader>
                <CardContent className="grid grid-cols-2 gap-4">
                  <div className="rounded-lg border p-4">
                    <div className="text-xs text-slate-500">Redirects 301</div>
                    <div className="text-2xl font-bold">{data.summary.redirects301Count}</div>
                  </div>
                  <div className="rounded-lg border p-4">
                    <div className="text-xs text-slate-500">Tombstones 410</div>
                    <div className="text-2xl font-bold">{data.summary.tombstones410Count}</div>
                  </div>
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2">
                    <ArrowRightLeft className="h-4 w-4 text-primary" />
                    Adicionar 301
                  </CardTitle>
                  <CardDescription>Origem é slug antigo. Destino pode ser slug, `/blog/...` ou URL completa.</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  <Input
                    placeholder="slug-antigo"
                    value={redirectForm.fromSlug}
                    onChange={(e) => setRedirectForm((s) => ({ ...s, fromSlug: e.target.value }))}
                  />
                  <Input
                    placeholder="slug-novo ou /blog/slug-novo ou https://..."
                    value={redirectForm.to}
                    onChange={(e) => setRedirectForm((s) => ({ ...s, to: e.target.value }))}
                  />
                  <Button onClick={() => createRedirectMutation.mutate()} disabled={createRedirectMutation.isPending}>
                    Salvar 301
                  </Button>
                </CardContent>
              </Card>
            </div>

            <Card>
              <CardHeader>
                <CardTitle>Adicionar / manter 410</CardTitle>
                <CardDescription>Use para slugs removidos permanentemente sem substituto.</CardDescription>
              </CardHeader>
              <CardContent className="flex flex-col gap-3 md:flex-row md:items-center">
                <Input
                  className="md:max-w-md"
                  placeholder="slug-removido"
                  value={tombstoneSlug}
                  onChange={(e) => setTombstoneSlug(e.target.value)}
                />
                <Button onClick={() => createTombstoneMutation.mutate()} disabled={createTombstoneMutation.isPending}>
                  Salvar 410
                </Button>
              </CardContent>
            </Card>

            <div className="grid gap-6 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle>Redirects 301</CardTitle>
                  <CardDescription>Aplicados antes de 404/410 no endpoint público do blog</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {data.redirects.length === 0 ? (
                    <div className="text-sm text-slate-500">Nenhum redirect 301 cadastrado.</div>
                  ) : (
                    data.redirects.map((r) => (
                      <div key={r.fromSlug} className="flex items-start justify-between gap-3 rounded-lg border p-3">
                        <div className="min-w-0">
                          <div className="text-sm font-medium break-all">/blog/{r.fromSlug}</div>
                          <div className="text-xs text-slate-500 break-all">→ {r.to}</div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => removeRedirectMutation.mutate(r.fromSlug)}
                          disabled={removeRedirectMutation.isPending}
                          aria-label={`Remover redirect ${r.fromSlug}`}
                        >
                          <Trash2 className="h-4 w-4 text-rose-600" />
                        </Button>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle>Tombstones 410</CardTitle>
                  <CardDescription>Slugs removidos permanentemente (sem substituto)</CardDescription>
                </CardHeader>
                <CardContent className="space-y-3">
                  {data.tombstones.length === 0 ? (
                    <div className="text-sm text-slate-500">Nenhum tombstone 410 cadastrado.</div>
                  ) : (
                    data.tombstones.map((t) => (
                      <div key={t.slug} className="flex items-start justify-between gap-3 rounded-lg border p-3">
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <div className="text-sm font-medium break-all">/blog/{t.slug}</div>
                            <Badge variant="outline">410</Badge>
                          </div>
                          <div className="text-xs text-slate-500">
                            {t.deletedAt ? `Removido em ${new Date(t.deletedAt).toLocaleString("pt-BR")}` : "Data não registrada"}
                          </div>
                        </div>
                        <Button
                          variant="ghost"
                          size="icon"
                          onClick={() => removeTombstoneMutation.mutate(t.slug)}
                          disabled={removeTombstoneMutation.isPending}
                          aria-label={`Remover tombstone ${t.slug}`}
                        >
                          <Trash2 className="h-4 w-4 text-rose-600" />
                        </Button>
                      </div>
                    ))
                  )}
                </CardContent>
              </Card>
            </div>
          </>
        )}
      </div>
    </AdminLayout>
  );
}

