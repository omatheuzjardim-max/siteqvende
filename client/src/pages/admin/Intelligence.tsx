
import { useEffect, useState } from "react";
import AdminLayout from "@/layouts/AdminLayout";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AdminDiagnosticsListResponse } from "@shared/types";
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Legend } from "recharts";
import { useToast } from "@/hooks/use-toast";

type DiagnosticEntry = AdminDiagnosticsListResponse;

export default function AdminIntelligence() {
  const [data, setData] = useState<DiagnosticEntry[]>([]);
  const { toast } = useToast();

  useEffect(() => {
    fetch("/api/admin/diagnostics?limit=10000")
      .then(res => {
        if (!res.ok) throw new Error("Erro");
        return res.json();
      })
      .then(setData)
      .catch(() => toast({ title: "Erro ao carregar dados" }));
  }, []);

  // Compute Stats
  const total = data.length || 1;

  // Tecnologias (CMS)
  const techCounts: Record<string, number> = {};
  data.forEach(d => {
    (d.technologies || []).forEach(t => {
      const key = t || "Desconhecido";
      techCounts[key] = (techCounts[key] || 0) + 1;
    });
  });
  const techEntries = Object.entries(techCounts).sort((a, b) => b[1] - a[1]);
  const topTech = techEntries.slice(0, 5);
  const othersCount = techEntries.slice(5).reduce((sum, [, v]) => sum + v, 0);
  const techData = [
    ...topTech.map(([name, value]) => ({ name, value })),
    ...(othersCount > 0 ? [{ name: "Outros CMS", value: othersCount }] : []),
  ];

  const wpCount = techCounts["WordPress"] || 0;

  // Tracking - consolida tracking bruto + flags agregadas (compatível com versões antigas)
  const trackingCounts: Record<string, number> = {};

  data.forEach(d => {
    const baseTracking = ((d as any).tracking || {}) as Record<string, any>;
    const mergedTracking: Record<string, any> = { ...baseTracking };

    const flagProps: { prop: keyof DiagnosticEntry; key: string }[] = [
      { prop: "hasMetaPixel", key: "hasMetaPixel" },
      { prop: "hasGoogleAdsTag", key: "hasGoogleAdsTag" },
      { prop: "hasGA4", key: "hasGA4" },
      { prop: "hasGTM", key: "hasGTM" },
      { prop: "hasHotjar", key: "hasHotjar" },
      { prop: "hasClarity", key: "hasClarity" },
      { prop: "hasTikTokPixel", key: "hasTikTokPixel" },
      { prop: "hasLinkedInInsight", key: "hasLinkedInInsight" },
      { prop: "hasPinterestTag", key: "hasPinterestTag" },
      { prop: "hasTwitterPixel", key: "hasTwitterPixel" },
      { prop: "hasSnapchatPixel", key: "hasSnapchatPixel" },
      { prop: "hasHubspot", key: "hasHubspot" },
      { prop: "hasRDStation", key: "hasRDStation" },
      { prop: "hasSegment", key: "hasSegment" },
      { prop: "hasMailchimp", key: "hasMailchimp" },
      { prop: "hasPlausible", key: "hasPlausible" },
      { prop: "hasMatomo", key: "hasMatomo" },
    ];

    flagProps.forEach(({ prop, key }) => {
      const value = (d as any)[prop];
      if (value && mergedTracking[key] == null) {
        mergedTracking[key] = value;
      }
    });

    Object.entries(mergedTracking).forEach(([key, value]) => {
      if (value) {
        const label = key.replace(/^has/, "").replace(/([A-Z])/g, " $1").trim();
        trackingCounts[label] = (trackingCounts[label] || 0) + 1;
      }
    });
  });

  const trackingData = Object.entries(trackingCounts)
    .sort((a, b) => b[1] - a[1])
    .map(([name, value]) => ({ name, value }));

  const totalWithAnyTracking = data.filter(d => {
    const baseTracking = ((d as any).tracking || {}) as Record<string, any>;
    const mergedTracking: Record<string, any> = { ...baseTracking };

    const flagProps: (keyof DiagnosticEntry)[] = [
      "hasMetaPixel",
      "hasGoogleAdsTag",
      "hasGA4",
      "hasGTM",
      "hasHotjar",
      "hasClarity",
      "hasTikTokPixel",
      "hasLinkedInInsight",
      "hasPinterestTag",
      "hasTwitterPixel",
      "hasSnapchatPixel",
      "hasHubspot",
      "hasRDStation",
      "hasSegment",
      "hasMailchimp",
      "hasPlausible",
      "hasMatomo",
    ];

    flagProps.forEach(prop => {
      const value = (d as any)[prop];
      if (value && mergedTracking[prop as string] == null) {
        mergedTracking[prop as string] = value;
      }
    });

    return Object.values(mergedTracking).some(v => !!v);
  }).length;

  const noTrackingCount = total - totalWithAnyTracking;

  // SEO
  const seoData = [
    { name: "Schema.org", value: data.filter(d => d.hasSchemaOrg).length },
    { name: "Open Graph", value: data.filter(d => d.hasOpenGraph).length },
    { name: "Sitemap Link", value: data.filter(d => d.hasSitemapLinkTag).length },
    { name: "Sinais de Blog", value: data.filter(d => d.hasBlogSignals).length },
    { name: "Meta Robots", value: data.filter(d => d.hasRobotsMeta).length },
    { name: "H1 Presente", value: data.filter(d => d.hasH1).length },
  ].filter(item => item.value > 0);

  const noSeoBasicCount = data.filter(d => d.hasSeoBasic === false).length;
  const multipleH1Count = data.filter(d => d.hasMultipleH1).length;
  const noindexCount = data.filter(d => d.hasNoindex).length;

  // Conversão
  const strongWhatsAppCount = data.filter(d => d.hasStrongWhatsApp).length;
  const realFormCount = data.filter(d => d.hasRealForm).length;
  const ctaRichCount = data.filter(d => (d.ctaKeywordsCount || 0) >= 3).length;
  const offerPriceCount = data.filter(d => d.offerHasPrice).length;
  const offerPlanCount = data.filter(d => d.offerHasPlan).length;
  const offerGuaranteeCount = data.filter(d => d.offerHasGuarantee).length;
  const offerTestimonialsCount = data.filter(d => d.offerHasTestimonials).length;
  const offerFaqCount = data.filter(d => d.offerHasFaq).length;

  const waCount = data.filter(d => {
    if (typeof d.hasWhatsApp === "boolean") return d.hasWhatsApp;
    const phones = (d.contacts as any)?.whatsappNumbers || [];
    return Array.isArray(phones) && phones.length > 0;
  }).length;

  const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];

  return (
    <AdminLayout>
      <div className="mb-8">
        <h1 className="text-3xl font-bold text-slate-900">Inteligência de Mercado</h1>
        <p className="text-slate-500 mt-2">
          Visão consolidada das tecnologias, rastreios, SEO e conversão em toda a sua base de diagnósticos.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-8">
        <Card className="border-slate-200 shadow-sm overflow-hidden">
          <CardHeader>
            <CardTitle className="text-slate-800">Tecnologias (CMS) Detectadas</CardTitle>
          </CardHeader>
          <CardContent className="h-[280px] flex flex-col">
            <div className="flex-1 min-h-0">
              <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={techData}
                  cx="50%"
                  cy="50%"
                  innerRadius={60}
                  outerRadius={80}
                  fill="#8884d8"
                  paddingAngle={5}
                  dataKey="value"
                  label
                >
                  {techData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <Tooltip />
              </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="text-center mt-3 text-slate-600 text-xs break-words">
              <span className="font-bold text-slate-900">{Math.round((wpCount / total) * 100)}%</span> dos sites usam WordPress
            </div>
          </CardContent>
        </Card>

        <Card className="border-slate-200 shadow-sm overflow-hidden">
          <CardHeader>
            <CardTitle className="text-slate-800">Rastreio e Pixels</CardTitle>
          </CardHeader>
          <CardContent className="h-[280px] flex flex-col">
            <div className="flex-1 min-h-0">
             <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trackingData} layout="vertical">
                <XAxis type="number" hide />
                <YAxis dataKey="name" type="category" width={110} tick={{fontSize: 11, fill: '#64748b'}} />
                <Tooltip cursor={{fill: '#f1f5f9'}} />
                <Bar dataKey="value" fill="#82ca9d" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
            </div>
            <div className="text-xs text-slate-600 mt-3 break-words">
              <span className="font-bold text-slate-900">{Math.round((noTrackingCount / total) * 100)}%</span> dos sites não possuem
              nenhuma ferramenta de rastreio configurada (Pixel, GA4, Hotjar, etc.).
            </div>
          </CardContent>
        </Card>
      </div>

      <Card className="border-slate-200 shadow-sm">
        <CardHeader>
          <CardTitle className="text-slate-800">SEO e Conversão</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div>
              <h3 className="font-semibold text-slate-800 mb-3 text-sm">Cobertura de SEO</h3>
              <ul className="space-y-2 list-disc pl-5 text-slate-600 text-sm">
                <li>
                  <strong className="text-slate-900">{Math.round((noSeoBasicCount / total) * 100)}%</strong> dos sites ainda não
                  possuem título e descrição básicos configurados.
                </li>
                {seoData.map(item => (
                  <li key={item.name}>
                    <strong className="text-slate-900">
                      {Math.round((item.value / total) * 100)}%
                    </strong>{" "}
                    utilizam {item.name}.
                  </li>
                ))}
                {multipleH1Count > 0 && (
                  <li>
                    <strong className="text-slate-900">
                      {Math.round((multipleH1Count / total) * 100)}%
                    </strong>{" "}
                    dos sites possuem múltiplos H1 na mesma página.
                  </li>
                )}
                {noindexCount > 0 && (
                  <li>
                    <strong className="text-slate-900">
                      {Math.round((noindexCount / total) * 100)}%
                    </strong>{" "}
                    possuem marcação de <code>noindex</code> ativa (podem estar se auto bloqueando).
                  </li>
                )}
              </ul>
            </div>

            <div>
              <h3 className="font-semibold text-slate-800 mb-3 text-sm">Cobertura de Conversão</h3>
              <ul className="space-y-2 list-disc pl-5 text-slate-600 text-sm">
                <li>
                  <strong className="text-slate-900">{Math.round(((total - waCount) / total) * 100)}%</strong> dos sites ainda não
                  usam link direto para WhatsApp.
                </li>
                <li>
                  <strong className="text-slate-900">{Math.round((strongWhatsAppCount / total) * 100)}%</strong> possuem destaque
                  claro para WhatsApp (botão forte).
                </li>
                <li>
                  <strong className="text-slate-900">{Math.round((realFormCount / total) * 100)}%</strong> têm formulário de contato
                  real e identificável.
                </li>
                <li>
                  <strong className="text-slate-900">{Math.round((ctaRichCount / total) * 100)}%</strong> utilizam CTAs variadas ao
                  longo da página.
                </li>
                <li>
                  <strong className="text-slate-900">{Math.round((offerPriceCount / total) * 100)}%</strong> mencionam preço ou faixa
                  de investimento.
                </li>
                <li>
                  <strong className="text-slate-900">{Math.round((offerPlanCount / total) * 100)}%</strong> apresentam planos ou
                  pacotes bem definidos.
                </li>
                <li>
                  <strong className="text-slate-900">{Math.round((offerGuaranteeCount / total) * 100)}%</strong> usam algum tipo de
                  garantia na oferta.
                </li>
                <li>
                  <strong className="text-slate-900">{Math.round((offerTestimonialsCount / total) * 100)}%</strong> exibem provas
                  sociais (depoimentos, cases, reviews).
                </li>
                <li>
                  <strong className="text-slate-900">{Math.round((offerFaqCount / total) * 100)}%</strong> usam seção de perguntas
                  frequentes (FAQ) para quebrar objeções.
                </li>
              </ul>
            </div>
          </div>
        </CardContent>
      </Card>
    </AdminLayout>
  );
}
