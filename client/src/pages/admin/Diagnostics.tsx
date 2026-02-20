
import { useEffect, useState } from "react";
import AdminLayout from "@/layouts/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Eye, ExternalLink, Search } from "lucide-react";
import { AdminDiagnosticsListResponse } from "@shared/types";
import { useToast } from "@/hooks/use-toast";
import { useLocation } from "wouter";
import { OPPORTUNITY_TYPES } from "@shared/constants";

export default function AdminDiagnostics() {
  const [diagnostics, setDiagnostics] = useState<AdminDiagnosticsListResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [filters, setFilters] = useState({
    query: "",
    consent: "all",
    tech: "all",
    sort: "recent"
  });
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      fetchDiagnostics();
    }, 300); // Debounce search
    return () => clearTimeout(timeoutId);
  }, [filters]);

  const fetchDiagnostics = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();
      if (filters.query) params.append("query", filters.query);
      if (filters.consent !== "all") params.append("consent", filters.consent === "sim" ? "true" : "false");
      if (filters.tech !== "all") params.append("tech", filters.tech);
      params.append("sort", filters.sort);

      const res = await fetch(`/api/admin/diagnostics?${params.toString()}`);
      if (!res.ok) throw new Error("Falha ao carregar");
      const data = await res.json();
      setDiagnostics(data);
    } catch (error) {
      toast({
        title: "Erro",
        description: "Não foi possível carregar os diagnósticos.",
        variant: "destructive",
      });
    } finally {
      setLoading(false);
    }
  };

  const getOpportunityColor = (opp: string | null) => {
    switch(opp) {
      case "vender_site": return "bg-red-100 text-red-800";
      case "site_trafego": return "bg-orange-100 text-orange-800";
      case "trafego": return "bg-green-100 text-green-800";
      default: return "bg-slate-100 text-slate-800";
    }
  };

  const getOpportunityLabel = (opp: string | null) => {
    const found = OPPORTUNITY_TYPES.find(o => o.value === opp);
    return found ? found.label : "Analisar";
  };

  return (
    <AdminLayout>
      <div className="flex flex-col gap-6 mb-8">
        <div>
          <h1 className="text-3xl font-bold text-slate-900">Diagnósticos Realizados</h1>
          <p className="text-slate-500 mt-2">Visão geral de todos os sites analisados pelo sistema.</p>
        </div>

        <Card className="border-slate-200 shadow-sm">
          <CardContent className="p-4 flex flex-col md:flex-row gap-4">
            <div className="relative flex-1">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar por domínio..."
                className="pl-9 bg-slate-50 border-slate-200"
                value={filters.query}
                onChange={(e) => setFilters({ ...filters, query: e.target.value })}
              />
            </div>
            <Select value={filters.consent} onValueChange={(v) => setFilters({ ...filters, consent: v })}>
              <SelectTrigger className="w-[180px] bg-slate-50 border-slate-200">
                <SelectValue placeholder="Consentimento" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos</SelectItem>
                <SelectItem value="sim">Sim</SelectItem>
                <SelectItem value="nao">Não</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filters.tech} onValueChange={(v) => setFilters({ ...filters, tech: v })}>
              <SelectTrigger className="w-[180px] bg-slate-50 border-slate-200">
                <SelectValue placeholder="Tecnologia" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todas</SelectItem>
                <SelectItem value="WordPress">WordPress</SelectItem>
                <SelectItem value="WooCommerce">WooCommerce</SelectItem>
                <SelectItem value="Elementor">Elementor</SelectItem>
                <SelectItem value="Wix">Wix</SelectItem>
                <SelectItem value="Shopify">Shopify</SelectItem>
                <SelectItem value="Webflow">Webflow</SelectItem>
                <SelectItem value="Squarespace">Squarespace</SelectItem>
                <SelectItem value="Drupal">Drupal</SelectItem>
                <SelectItem value="Joomla">Joomla</SelectItem>
                <SelectItem value="Magento">Magento</SelectItem>
                <SelectItem value="PrestaShop">PrestaShop</SelectItem>
                <SelectItem value="VTEX">VTEX</SelectItem>
                <SelectItem value="Next.js">Next.js</SelectItem>
                <SelectItem value="Nuxt">Nuxt</SelectItem>
                <SelectItem value="Gatsby">Gatsby</SelectItem>
                <SelectItem value="Framer">Framer</SelectItem>
                <SelectItem value="Astro">Astro</SelectItem>
              </SelectContent>
            </Select>
            <Select value={filters.sort} onValueChange={(v) => setFilters({ ...filters, sort: v })}>
              <SelectTrigger className="w-[180px] bg-slate-50 border-slate-200">
                <SelectValue placeholder="Ordenação" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="recent">Mais recentes</SelectItem>
                <SelectItem value="old">Mais antigos</SelectItem>
              </SelectContent>
            </Select>
            <Button variant="outline" onClick={fetchDiagnostics} className="bg-white border-slate-200 hover:bg-slate-50 text-slate-700">Atualizar</Button>
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-0">
          {loading && diagnostics.length === 0 ? (
            <div className="text-center py-10">
              <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-blue-600 mx-auto mb-2"></div>
              <p className="text-slate-500">Carregando...</p>
            </div>
          ) : diagnostics.length === 0 ? (
            <div className="text-center py-10 text-slate-500">Nenhum diagnóstico encontrado.</div>
          ) : (
            <Table>
              <TableHeader>
                <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                  <TableHead className="font-semibold text-slate-700">Data</TableHead>
                  <TableHead className="font-semibold text-slate-700">Site</TableHead>
                  <TableHead className="font-semibold text-slate-700">Nota Global</TableHead>
                  <TableHead className="font-semibold text-slate-700">Oportunidade</TableHead>
                  <TableHead className="font-semibold text-slate-700">Tecnologias</TableHead>
                  <TableHead className="font-semibold text-slate-700">Consentimento</TableHead>
                  <TableHead className="text-right font-semibold text-slate-700">Ações</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {diagnostics.map((diag) => {
                   return (
                    <TableRow key={diag.id} className="hover:bg-slate-50/50 transition-colors">
                      <TableCell className="whitespace-nowrap">
                        <span className="text-slate-700">{new Date(diag.timestamp).toLocaleDateString()}</span> <br/>
                        <span className="text-xs text-slate-400">{new Date(diag.timestamp).toLocaleTimeString()}</span>
                      </TableCell>
                      <TableCell className="font-medium">
                        <a href={diag.url} target="_blank" rel="noreferrer" className="flex items-center text-blue-600 hover:text-blue-800 hover:underline">
                          {diag.hostname} <ExternalLink className="w-3 h-3 ml-1" />
                        </a>
                      </TableCell>
                      <TableCell>
                        <Badge variant={diag.scores.global >= 80 ? "default" : diag.scores.global >= 50 ? "secondary" : "destructive"}>
                          {diag.scores.global}/100
                        </Badge>
                      </TableCell>
                      <TableCell>
                        <span className={`px-2 py-1 rounded-full text-xs font-semibold ${getOpportunityColor(diag.opportunity)}`}>
                          {getOpportunityLabel(diag.opportunity)}
                        </span>
                      </TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {(diag.technologies || []).slice(0, 2).map(t => (
                            <Badge key={t} variant="outline" className="text-xs border-slate-200 bg-slate-50 text-slate-600">{t}</Badge>
                          ))}
                        </div>
                      </TableCell>
                      <TableCell>
                        {diag.consent ? (
                          <Badge variant="outline" className="text-green-600 border-green-200 bg-green-50">Sim</Badge>
                        ) : (
                          <Badge variant="outline" className="text-slate-500 border-slate-200 bg-slate-50">Não</Badge>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button size="sm" variant="ghost" className="text-slate-500 hover:text-blue-600 hover:bg-blue-50" onClick={() => setLocation(`/admin/diagnostics/${diag.id}`)}>
                          <Eye className="w-4 h-4 mr-2" />
                          Ver
                        </Button>
                      </TableCell>
                    </TableRow>
                   );
                })}
              </TableBody>
            </Table>
          )}
        </CardContent>
      </Card>
    </AdminLayout>
  );
}
