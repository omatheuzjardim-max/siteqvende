import { useEffect, useState } from "react";
import AdminLayout from "@/layouts/AdminLayout";
import { useRoute, useLocation } from "wouter";
import { useToast } from "@/hooks/use-toast";
import { DiagnosticResult } from "@shared/schema";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Separator } from "@/components/ui/separator";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { ExternalLink, CheckCircle, XCircle, MessageCircle, Save, ArrowLeft } from "lucide-react";
import { LEAD_STAGES, OPPORTUNITY_TYPES } from "@shared/constants";

export default function DiagnosticDetail() {
  const [, params] = useRoute("/admin/diagnostics/:id");
  const id = params?.id;
  const [diagnostic, setDiagnostic] = useState<DiagnosticResult | null>(null);
  const [loading, setLoading] = useState(true);
  const { toast } = useToast();
  const [, setLocation] = useLocation();

  // Form state
  const [formState, setFormState] = useState({
    leadStage: LEAD_STAGES[0].value,
    opportunity: OPPORTUNITY_TYPES[0].value,
    notes: ""
  });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (id) fetchDiagnostic(id);
  }, [id]);

  const fetchDiagnostic = async (diagId: string) => {
    try {
      const res = await fetch(`/api/admin/diagnostics/${diagId}`);
      if (!res.ok) throw new Error("Erro ao carregar");
      const data = await res.json();
      // Safe JSON parsing for string fields (DB may return JSON as strings)
      try {
        if (typeof data.scores === 'string') data.scores = JSON.parse(data.scores);
      } catch {}
      try {
        if (typeof data.diagnosis === 'string') data.diagnosis = JSON.parse(data.diagnosis);
      } catch {}
      try {
        if (typeof data.checks === 'string') data.checks = JSON.parse(data.checks);
      } catch {}
      try {
        if (typeof data.suggestions === 'string') data.suggestions = JSON.parse(data.suggestions);
      } catch {}
      setDiagnostic(data);
      setFormState({
        leadStage: data.leadStage || "frio",
        opportunity: data.opportunity || "vender_site",
        notes: data.notes || ""
      });
    } catch (error) {
      toast({ title: "Erro", description: "Diagnóstico não encontrado", variant: "destructive" });
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      // Find what changed
      const updates: any = {};
      if (formState.leadStage !== diagnostic?.leadStage) updates.leadStage = formState.leadStage;
      if (formState.opportunity !== diagnostic?.opportunity) updates.opportunity = formState.opportunity;
      if (formState.notes !== diagnostic?.notes) updates.notes = formState.notes;

      if (Object.keys(updates).length === 0) {
        toast({ title: "Sem alterações", description: "Nada para salvar." });
        setSaving(false);
        return;
      }

      const res = await fetch(`/api/admin/diagnostics/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(updates)
      });
      if (!res.ok) throw new Error("Erro ao salvar");
      
      const updated = await res.json();
      setDiagnostic(updated); // Update local state with response
      toast({ title: "Salvo", description: "Alterações registradas com sucesso." });
    } catch (error) {
      toast({ title: "Erro", description: "Não foi possível salvar.", variant: "destructive" });
    } finally {
      setSaving(false);
    }
  };

  const getWhatsAppLink = () => {
    if (!diagnostic) return null;
    const contacts = (diagnostic?.checks as any)?.contacts;
    if (!contacts?.whatsappNumbers?.length) return null;
    const phone = contacts.whatsappNumbers[0].replace(/\D/g, "");
    const text = `Olá! Fizemos uma análise do ${diagnostic.hostname} e encontramos algumas oportunidades de melhoria. Gostaria de ver o relatório?`;
    return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
  };

  if (loading) return <AdminLayout><div>Carregando...</div></AdminLayout>;
  if (!diagnostic) return <AdminLayout><div>Não encontrado</div></AdminLayout>;

  return (
    <AdminLayout>
      <div className="mb-6">
        <Button variant="outline" className="pl-2 mb-4 bg-white border-slate-200 text-slate-700 hover:bg-slate-50" onClick={() => setLocation("/admin/diagnostics")}>
          <ArrowLeft className="w-4 h-4 mr-2" /> Voltar para lista
        </Button>
        
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <div>
            <h1 className="text-3xl font-bold text-slate-900 flex items-center gap-2">
              {diagnostic.hostname}
              <a href={diagnostic.url} target="_blank" rel="noreferrer">
                <ExternalLink className="w-5 h-5 text-slate-400 hover:text-blue-600" />
              </a>
            </h1>
            <p className="text-slate-500 text-sm mt-1">
              Analisado em {new Date(diagnostic.createdAt!).toLocaleString()} • ID: {diagnostic.id}
            </p>
          </div>
          <div className="flex gap-2">
            <Badge variant={diagnostic.consent ? "default" : "secondary"} className={diagnostic.consent ? "bg-green-600 hover:bg-green-700" : "bg-slate-100 text-slate-500 border-slate-200"}>
              {diagnostic.consent ? "Consentimento Aceito" : "Sem Consentimento"}
            </Badge>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        {/* Main Content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Summary Card */}
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-100 pb-4">
              <CardTitle className="text-xl text-slate-800">Resumo da Análise</CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              {(() => {
                const scores = diagnostic.scores as any;
                return (
                <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4 mb-6">
                <div className="p-4 bg-slate-50 border border-slate-100 rounded-lg text-center">
                  <div className="text-sm text-slate-500 mb-1">Nota Global</div>
                  <div className="text-2xl font-bold text-blue-600">{scores?.global ?? '-'}/100</div>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-100 rounded-lg text-center">
                  <div className="text-sm text-slate-500 mb-1">Maturidade</div>
                  <div className="text-xl font-semibold text-slate-800">{scores?.maturity ?? '-'}</div>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-100 rounded-lg text-center">
                  <div className="text-sm text-slate-500 mb-1">SEO</div>
                  <div className="text-xl font-semibold text-slate-800">{scores?.visibility ?? '-'}/100</div>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-100 rounded-lg text-center">
                  <div className="text-sm text-slate-500 mb-1">Experiência</div>
                  <div className="text-xl font-semibold text-slate-800">{scores?.experience ?? '-'}/100</div>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-100 rounded-lg text-center">
                  <div className="text-sm text-slate-500 mb-1">Estrutura</div>
                  <div className="text-xl font-semibold text-slate-800">{scores?.structure ?? '-'}/100</div>
                </div>
                <div className="p-4 bg-slate-50 border border-slate-100 rounded-lg text-center">
                  <div className="text-sm text-slate-500 mb-1">Conversão</div>
                  <div className="text-xl font-semibold text-slate-800">{scores?.conversion ?? '-'}/100</div>
                </div>
              </div>
              )})()}
              <div className="bg-blue-50/50 border border-blue-100 p-4 rounded-md">
                <p className="text-slate-700 leading-relaxed">{(diagnostic.diagnosis as any)?.summary}</p>
              </div>
            </CardContent>
          </Card>

          {/* Details Card */}
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-100 pb-4">
              <CardTitle className="text-xl text-slate-800">Pontos Avaliados</CardTitle>
            </CardHeader>
            <CardContent className="space-y-6 pt-6">
              <div>
                <h3 className="font-semibold text-slate-900 mb-3">Tecnologias Detectadas</h3>
                <div className="flex flex-wrap gap-2">
                  {(diagnostic.checks as any)?.tech?.cmsHints?.map((tech: string) => (
                    <Badge key={tech} variant="outline" className="bg-slate-50 text-slate-700 border-slate-200 px-3 py-1">{tech}</Badge>
                  ))}
                  {((diagnostic.checks as any)?.tech?.cmsHints?.length || 0) === 0 && <span className="text-slate-500 text-sm">Nenhuma detectada</span>}
                </div>
              </div>
              
              <Separator className="bg-slate-100" />

              <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                <div>
                  <h3 className="font-semibold text-slate-900 mb-3">Rastreamento</h3>
                  <ul className="space-y-3 text-sm">
                    <li className="flex items-center gap-2 text-slate-600">
                      {(diagnostic.checks as any)?.tracking?.hasMetaPixel ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-300" />}
                      Meta Pixel
                    </li>
                    <li className="flex items-center gap-2 text-slate-600">
                      {(diagnostic.checks as any)?.tracking?.hasGoogleAdsTag ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-300" />}
                      Google Ads Tag
                    </li>
                    <li className="flex items-center gap-2 text-slate-600">
                      {(diagnostic.checks as any)?.tracking?.hasGTM ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-300" />}
                      Google Tag Manager
                    </li>
                    <li className="flex items-center gap-2 text-slate-600">
                      {(diagnostic.checks as any)?.tracking?.hasGA4 ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-300" />}
                      Google Analytics 4
                    </li>
                    <li className="flex items-center gap-2 text-slate-600">
                      {(diagnostic.checks as any)?.tracking?.hasLinkedInInsight ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-300" />}
                      LinkedIn Insight
                    </li>
                    <li className="flex items-center gap-2 text-slate-600">
                      {(diagnostic.checks as any)?.tracking?.hasTikTokPixel ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-300" />}
                      TikTok Pixel
                    </li>
                    <li className="flex items-center gap-2 text-slate-600">
                      {(diagnostic.checks as any)?.tracking?.hasPinterestTag ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-300" />}
                      Pinterest Tag
                    </li>
                    <li className="flex items-center gap-2 text-slate-600">
                      {(diagnostic.checks as any)?.tracking?.hasHotjar ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-300" />}
                      Hotjar
                    </li>
                    <li className="flex items-center gap-2 text-slate-600">
                      {(diagnostic.checks as any)?.tracking?.hasClarity ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-300" />}
                      Microsoft Clarity
                    </li>
                    <li className="flex items-center gap-2 text-slate-600">
                      {(diagnostic.checks as any)?.tracking?.hasHubspot ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-300" />}
                      HubSpot
                    </li>
                    <li className="flex items-center gap-2 text-slate-600">
                      {(diagnostic.checks as any)?.tracking?.hasRDStation ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-300" />}
                      RD Station
                    </li>
                  </ul>
                </div>
                <div>
                  <h3 className="font-semibold text-slate-900 mb-3">Conversão</h3>
                  <ul className="space-y-3 text-sm">
                    <li className="flex items-center gap-2 text-slate-600">
                      {(diagnostic.checks as any)?.hasWhatsApp ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-300" />}
                      Botão WhatsApp
                    </li>
                    <li className="flex items-center gap-2 text-slate-600">
                      {(diagnostic.checks as any)?.hasForm ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-300" />}
                      Formulário de Contato
                    </li>
                    <li className="flex items-center gap-2 text-slate-600">
                      {(diagnostic.checks as any)?.hasCTAKeywords ? <CheckCircle className="w-5 h-5 text-green-500" /> : <XCircle className="w-5 h-5 text-red-300" />}
                      Chamadas para Ação (CTAs)
                    </li>
                  </ul>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Suggestions */}
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-100 pb-4">
              <CardTitle className="text-xl text-slate-800">Sugestões de Melhoria</CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
              {(() => {
                const suggestions: any[] = Array.isArray(diagnostic.suggestions) 
                  ? (diagnostic.suggestions as any[]) 
                  : [];
                return (
              <div className="space-y-4">
                {suggestions.map((s: any, i: number) => (
                  <div key={i} className="border-l-4 border-blue-500 pl-4 py-2 relative bg-slate-50/50 rounded-r-md">
                    {s.scoreImprovement && (
                      <Badge variant="outline" className="absolute right-2 top-2 text-green-600 border-green-200 bg-green-50">
                        +{s.scoreImprovement} pts
                      </Badge>
                    )}
                    <h4 className="font-semibold text-slate-900 pr-20">{s.title}</h4>
                    <p className="text-sm text-slate-600 mt-1 leading-relaxed">{s.why}</p>
                  </div>
                ))}
              </div>
                );
              })()}
            </CardContent>
          </Card>

          {/* Contacts (Protected) */}
          <Card className="border-slate-200 shadow-sm">
            <CardHeader className="border-b border-slate-100 pb-4">
              <CardTitle className="text-xl text-slate-800">Contatos Encontrados</CardTitle>
            </CardHeader>
            <CardContent className="pt-6">
                  {diagnostic.consent ? (
                <div className="space-y-4">
                  {(diagnostic.checks as any)?.contacts?.emails?.length > 0 && (
                    <div>
                      <span className="text-sm font-semibold text-slate-700 block mb-2">E-mails:</span>
                      <div className="flex flex-wrap gap-2">
                        {(diagnostic.checks as any).contacts.emails.map((e: string) => (
                          <Badge key={e} variant="secondary" className="bg-slate-100 text-slate-700 hover:bg-slate-200">{e}</Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  {(diagnostic.checks as any)?.contacts?.phones?.length > 0 && (
                    <div>
                      <span className="text-sm font-semibold text-slate-700 block mb-2">Telefones:</span>
                      <div className="flex flex-wrap gap-2">
                        {(diagnostic.checks as any).contacts.phones.map((p: string) => (
                          <Badge key={p} variant="secondary" className="bg-slate-100 text-slate-700 hover:bg-slate-200">{p}</Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  {(diagnostic.checks as any)?.contacts?.whatsappNumbers?.length > 0 && (
                    <div>
                      <span className="text-sm font-semibold text-slate-700 block mb-2">WhatsApp:</span>
                      <div className="flex flex-wrap gap-2">
                        {(diagnostic.checks as any).contacts.whatsappNumbers.map((w: string) => (
                          <Badge key={w} variant="secondary" className="bg-green-100 text-green-800 border border-green-200 hover:bg-green-200">{w}</Badge>
                        ))}
                      </div>
                    </div>
                  )}
                  {!((diagnostic.checks as any)?.contacts?.emails?.length) && !((diagnostic.checks as any)?.contacts?.phones?.length) && (
                    <p className="text-slate-500 text-sm italic">Nenhum contato público encontrado no site.</p>
                  )}
                </div>
              ) : (
                <div className="bg-slate-50 p-8 rounded-lg text-center border border-slate-200 border-dashed">
                  <div className="text-slate-400 mb-2 font-semibold">Conteúdo Bloqueado</div>
                  <p className="text-sm text-slate-500">O lead não deu consentimento explícito para contato comercial.</p>
                </div>
              )}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar Actions */}
        <div className="space-y-6">
          <Card className="sticky top-6 border-slate-200 shadow-sm">
            <CardHeader className="bg-slate-50/50 border-b border-slate-100 pb-4">
              <CardTitle className="text-lg text-slate-800">Gestão do Lead</CardTitle>
            </CardHeader>
            <CardContent className="space-y-5 pt-6">
              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Estágio (Temperatura)</label>
                <Select 
                  value={formState.leadStage} 
                  onValueChange={(v) => setFormState({...formState, leadStage: v as any})}
                >
                  <SelectTrigger className="bg-slate-50 border-slate-200">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="frio">Frio ❄️</SelectItem>
                    <SelectItem value="morno">Morno 🌤️</SelectItem>
                    <SelectItem value="quente">Quente 🔥</SelectItem>
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Oportunidade Identificada</label>
                <Select 
                  value={formState.opportunity} 
                  onValueChange={(v) => setFormState({...formState, opportunity: v as any})}
                >
                  <SelectTrigger className="bg-slate-50 border-slate-200">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {OPPORTUNITY_TYPES.map(opp => (
                      <SelectItem key={opp.value} value={opp.value}>{opp.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>

              <div className="space-y-2">
                <label className="text-sm font-medium text-slate-700">Anotações Internas</label>
                <Textarea 
                  placeholder="Escreva observações sobre este lead..." 
                  className="h-32 bg-slate-50 border-slate-200 resize-none"
                  value={formState.notes}
                  onChange={(e) => setFormState({...formState, notes: e.target.value})}
                />
              </div>

              <Button className="w-full font-medium" onClick={handleSave} disabled={saving}>
                <Save className="w-4 h-4 mr-2" />
                {saving ? "Salvando..." : "Salvar Alterações"}
              </Button>

              <Separator className="my-4 bg-slate-100" />

              {diagnostic.consent && getWhatsAppLink() ? (
                <Button 
                  className="w-full bg-green-600 hover:bg-green-700 text-white font-medium" 
                  onClick={() => window.open(getWhatsAppLink()!, '_blank')}
                >
                  <MessageCircle className="w-4 h-4 mr-2" />
                  Chamar no WhatsApp
                </Button>
              ) : (
                <Button variant="outline" className="w-full bg-slate-50 text-slate-400 border-slate-200" disabled>
                  <MessageCircle className="w-4 h-4 mr-2" />
                  WhatsApp Indisponível
                </Button>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </AdminLayout>
  );
}
