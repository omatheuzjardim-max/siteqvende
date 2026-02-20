
import { AuditResponse } from "@shared/types";
import { Check, X, Target, Search, Cpu, Activity, AlertTriangle, CheckCircle2, XCircle, MessageCircle } from "lucide-react";

interface DiagnosticReportProps {
  data: AuditResponse;
  mode?: "screen" | "pdf";
}

export function DiagnosticReport({ data, mode = "screen" }: DiagnosticReportProps) {
  const pdfVersion = "pdf-v4-2026-02-20";
  // Helper for colors
  const getScoreColor = (score: number) => {
    if (score >= 80) return "text-green-600";
    if (score >= 60) return "text-yellow-600";
    if (score >= 40) return "text-orange-600";
    return "text-red-600";
  };
  const isPdf = mode === "pdf";
  const PdfCircle = ({ label, className }: { label: string; className: string }) => (
    <span className={`inline-flex items-center justify-center rounded-full ${className}`}>{label}</span>
  );
  const PdfSquare = ({ label, className }: { label: string; className: string }) => (
    <span className={`inline-flex items-center justify-center rounded-md ${className}`}>{label}</span>
  );
  const whatsappRaw = data.checks.contacts?.whatsappNumbers?.[0] ?? data.checks.contacts?.phones?.[0];
  const whatsappNumber = whatsappRaw ? whatsappRaw.replace(/\D/g, "") : undefined;
  const whatsappLink = whatsappNumber ? `https://wa.me/${whatsappNumber}` : undefined;

  const rowClass = "grid grid-cols-[24px_1fr] items-center gap-3";
  const rowStartClass = "grid grid-cols-[24px_1fr] items-start gap-3";
  const pagePadding = isPdf ? "p-8" : "p-10";
  const headerSpacing = isPdf ? "pb-4 mb-6" : "pb-6 mb-8";
  const scoreSpacing = isPdf ? "mb-8" : "mb-10";
  const gridSpacing = isPdf ? "gap-x-5 gap-y-5" : "gap-x-6 gap-y-6";
  const cardPadding = isPdf ? "p-4" : "p-5";
  const cardHeaderSpacing = isPdf ? "mb-3 pb-2" : "mb-4 pb-3";
  const descLeading = isPdf ? "leading-snug" : "leading-relaxed";
  const trackingEnabled = !!(data.checks.tracking?.hasGoogleAdsTag || data.checks.tracking?.hasMetaPixel || data.checks.tracking?.hasGA4 || data.checks.tracking?.hasGTM || data.checks.tracking?.hasHotjar || data.checks.tracking?.hasClarity || data.checks.tracking?.hasTikTokPixel || data.checks.tracking?.hasLinkedInInsight || data.checks.tracking?.hasPinterestTag || data.checks.tracking?.hasTwitterPixel || data.checks.tracking?.hasSnapchatPixel || data.checks.tracking?.hasHubspot || data.checks.tracking?.hasRDStation || data.checks.tracking?.hasSegment || data.checks.tracking?.hasMailchimp || data.checks.tracking?.hasPlausible || data.checks.tracking?.hasMatomo);
  const ctaCount = data.checks.conversion?.ctaKeywordsCount || 0;
  const imagesWithoutAlt = data.checks.seoExtras?.imagesWithoutAlt ?? 0;

  const visibilityMissing: string[] = [];
  if (!data.checks.hasTitle) visibilityMissing.push("Title Tag");
  if (!data.checks.hasMetaDescription) visibilityMissing.push("Meta Description");
  if (!data.checks.seoExtras?.hasOpenGraph) visibilityMissing.push("Open Graph");
  if (!data.checks.seoExtras?.hasSchemaOrg) visibilityMissing.push("Schema.org");
  if (!data.checks.seoExtras?.hasSitemapLinkTag) visibilityMissing.push("Sitemap XML");
  if (!data.checks.seoExtras?.hasBlogSignals) visibilityMissing.push("Blog / Conteúdo");
  if (data.checks.seoExtras?.hasNoindex) visibilityMissing.push("Indexação bloqueada");
  if (!data.checks.seoExtras?.hasRobotsMeta) visibilityMissing.push("Meta Robots");

  const experienceMissing: string[] = [];
  if (data.checks.externalLinksCount > 5) experienceMissing.push("Links externos em excesso");
  if (!data.checks.conversion?.offerMap?.hasTestimonials) experienceMissing.push("Falta prova social");
  if (!data.checks.conversion?.offerMap?.hasFaq) experienceMissing.push("FAQ ausente");

  const structureMissing: string[] = [];
  if (!data.checks.seoExtras?.hasH1) structureMissing.push("H1 principal ausente");
  if (data.checks.seoExtras?.hasMultipleH1) structureMissing.push("Múltiplos H1");
  if (imagesWithoutAlt > 0) structureMissing.push(`${imagesWithoutAlt} imagens sem ALT`);

  const conversionMissing: string[] = [];
  if (!data.checks.hasWhatsApp) conversionMissing.push("WhatsApp não identificado");
  if (!data.checks.hasForm) conversionMissing.push("Formulário ausente");
  if (ctaCount <= 2) conversionMissing.push("CTAs fracas");
  if (!trackingEnabled) conversionMissing.push("Sem rastreamento");

  const suggestionsPerPage = isPdf ? 3 : data.suggestions.length || 1;
  const suggestionPages = isPdf
    ? Array.from({ length: Math.max(1, Math.ceil(data.suggestions.length / suggestionsPerPage)) }, (_, pageIndex) =>
        data.suggestions.slice(pageIndex * suggestionsPerPage, pageIndex * suggestionsPerPage + suggestionsPerPage)
      )
    : [data.suggestions];
  const totalPages = 1 + suggestionPages.length;

  return (
    <div className="flex flex-col gap-6 bg-gray-100 p-6">
      {/* --- PÁGINA 1: Capa e Diagnóstico Geral --- */}
      <div id="report-page-1" className={`w-[794px] h-[1123px] bg-white ${pagePadding} text-slate-900 font-sans relative shrink-0 shadow-lg mx-auto overflow-hidden`} style={isPdf ? { lineHeight: "1.2" } : undefined}>
        {isPdf && (
          <div className="absolute top-4 left-4 text-[10px] text-slate-400 font-mono">
            {pdfVersion}
          </div>
        )}
        {/* Marca d'água decorativa */}
        <div className="absolute top-0 right-0 w-48 h-48 bg-blue-50 rounded-bl-full opacity-50 pointer-events-none" />

        {/* Header */}
        <div className={`flex justify-between items-start border-b border-slate-200 ${headerSpacing} relative z-10`}>
          <div className="flex flex-col gap-2">
             <div className="flex items-center gap-3">
               <img src="/logo-criacao-site-e-landing-page.png" className="h-16 object-contain self-start" alt="Site & Lead" />
               {whatsappLink && (
                 <a
                   href={whatsappLink}
                   target={isPdf ? undefined : "_blank"}
                   rel={isPdf ? undefined : "noreferrer"}
                   className="w-11 h-11 rounded-full bg-green-500 text-white flex items-center justify-center shadow-sm"
                 >
                   {isPdf ? <PdfCircle label="WA" className="w-8 h-8 text-white bg-green-600 text-[10px] font-bold" /> : <MessageCircle className="w-5 h-5" />}
                 </a>
               )}
             </div>
             <p className="text-slate-500 text-sm mt-2">Diagnóstico de Presença Digital</p>
          </div>
          <div className="text-right">
             <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">Site Analisado</p>
             <p className="text-lg font-mono font-medium text-blue-600 bg-blue-50 px-3 py-1 rounded">{data.hostname}</p>
             <p className="text-xs text-slate-400 mt-2">{new Date().toLocaleDateString('pt-BR')}</p>
          </div>
        </div>

        {/* Global Score Section */}
        <div className={`${scoreSpacing} flex items-center justify-between gap-6 relative z-10`}>
           <div className="flex-1">
              <h2 className="text-3xl font-bold mb-4 text-slate-800">Resultado da Análise</h2>
              <p className={`text-slate-600 text-base ${descLeading} max-w-md`}>
                 Avaliamos seu site com base em 4 pilares fundamentais de performance digital. 
                 Esta nota representa o quão preparado seu site está para gerar negócios hoje.
              </p>
           </div>
           <div className="flex flex-col items-center justify-center bg-slate-50 rounded-3xl px-6 pt-6 pb-5 border border-slate-100 shadow-sm min-w-[220px]">
              <span className={`text-7xl font-black leading-none ${getScoreColor(data.scores.global || 0)}`}>
                 {data.scores.global || 0}
              </span>
              <span className="text-xs uppercase tracking-wide text-slate-400 font-bold mt-3">Nota Global / 100</span>
           </div>
        </div>

        {/* Pillars Grid */}
        <div className={`grid grid-cols-2 ${gridSpacing} relative z-10`}>
           {/* Conversão */}
          <div className={`border border-slate-200 rounded-2xl ${cardPadding} shadow-sm bg-white`}>
             <div className={`flex justify-between items-center ${cardHeaderSpacing} border-b border-slate-100`}>
                 <div className="flex items-center gap-3 font-bold text-slate-700 text-lg">
                    <div className="p-2 bg-green-50 rounded-lg">
                        {isPdf ? <PdfSquare label="C" className="w-6 h-6 text-green-700 bg-green-100 text-xs font-bold" /> : <Activity className="w-6 h-6 text-green-600" />}
                    </div>
                    Conversão
                 </div>
                 <span className={`font-bold text-2xl ${getScoreColor(data.scores.conversion || 0)}`}>{data.scores.conversion || 0}</span>
              </div>
             <div className="space-y-3 text-sm">
                  <div className={rowClass}>
                     {data.checks.hasWhatsApp ? (isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-white bg-green-500 text-[11px] font-bold" /> : <Check className="w-5 h-5 text-white bg-green-500 rounded-full p-1 shrink-0" />) : (isPdf ? <PdfCircle label="✕" className="w-5 h-5 text-white bg-red-400 text-[11px] font-bold" /> : <X className="w-5 h-5 text-white bg-red-400 rounded-full p-1 shrink-0" />)} 
                     <span className="text-slate-600 font-medium">WhatsApp Integrado</span>
                  </div>
                  <div className={rowClass}>
                     {data.checks.hasForm ? (isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-white bg-green-500 text-[11px] font-bold" /> : <Check className="w-5 h-5 text-white bg-green-500 rounded-full p-1 shrink-0" />) : (isPdf ? <PdfCircle label="✕" className="w-5 h-5 text-white bg-slate-300 text-[11px] font-bold" /> : <X className="w-5 h-5 text-white bg-slate-300 rounded-full p-1 shrink-0" />)} 
                     <span className="text-slate-600 font-medium">Formulário de Contato</span>
                  </div>
                  <div className={rowClass}>
                     {ctaCount > 2 ? (isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-white bg-green-500 text-[11px] font-bold" /> : <Check className="w-5 h-5 text-white bg-green-500 rounded-full p-1 shrink-0" />) : (isPdf ? <PdfCircle label="✕" className="w-5 h-5 text-white bg-slate-300 text-[11px] font-bold" /> : <X className="w-5 h-5 text-white bg-slate-300 rounded-full p-1 shrink-0" />)} 
                     <span className="text-slate-600 font-medium">Chamadas para Ação (CTA)</span>
                  </div>
                 <div className={rowClass}>
                    {trackingEnabled ? (isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-white bg-green-500 text-[11px] font-bold" /> : <Check className="w-5 h-5 text-white bg-green-500 rounded-full p-1 shrink-0" />) : (isPdf ? <PdfCircle label="✕" className="w-5 h-5 text-white bg-slate-300 text-[11px] font-bold" /> : <X className="w-5 h-5 text-white bg-slate-300 rounded-full p-1 shrink-0" />)} 
                    <span className="text-slate-600 font-medium">Rastreamento Configurado</span>
                 </div>
                  {conversionMissing.length > 0 ? (
                    <div className="mt-4 rounded-xl bg-red-50 text-red-700 p-4">
                      <div className="text-xs font-bold uppercase tracking-wide mb-2">Faltas detectadas</div>
                      <div className="flex flex-wrap gap-2 text-sm">
                        {conversionMissing.map(item => (
                          <span key={item} className="bg-white/70 text-red-700 px-2 py-1 rounded-md border border-red-100">{item}</span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-xl bg-green-50 text-green-700 p-4 text-sm">
                      Fluxo de conversão básico está presente no site.
                    </div>
                  )}
              </div>
           </div>

           {/* Experiência */}
          <div className={`border border-slate-200 rounded-2xl ${cardPadding} shadow-sm bg-white`}>
             <div className={`flex justify-between items-center ${cardHeaderSpacing} border-b border-slate-100`}>
                 <div className="flex items-center gap-3 font-bold text-slate-700 text-lg">
                    <div className="p-2 bg-blue-50 rounded-lg">
                        {isPdf ? <PdfSquare label="E" className="w-6 h-6 text-blue-700 bg-blue-100 text-xs font-bold" /> : <Target className="w-6 h-6 text-blue-600" />}
                    </div>
                    Experiência
                 </div>
                 <span className={`font-bold text-2xl ${getScoreColor(data.scores.experience || 0)}`}>{data.scores.experience || 0}</span>
              </div>
               <div className="text-sm text-slate-600 h-full space-y-3">
                 {data.checks.externalLinksCount > 5 
                  ? <div className={`${rowStartClass} text-red-600 bg-red-50 p-4 rounded-xl leading-snug`}>{isPdf ? <PdfCircle label="!" className="w-5 h-5 text-red-700 bg-red-100 text-[11px] font-bold" /> : <AlertTriangle className="w-5 h-5 shrink-0" />} <span><b>{data.checks.externalLinksCount} links externos</b> desviando a atenção do visitante para fora do site.</span></div> 
                  : <div className={`${rowClass} text-green-700 bg-green-50 p-4 rounded-xl leading-snug`}>{isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-green-700 bg-green-100 text-[11px] font-bold" /> : <Check className="w-5 h-5 shrink-0" />} <span>Boa retenção de tráfego. O site mantém o foco no seu conteúdo.</span></div>}
                 <div className={rowClass}>
                    {data.checks.conversion?.offerMap?.hasTestimonials ? (isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-white bg-green-500 text-[11px] font-bold" /> : <Check className="w-5 h-5 text-white bg-green-500 rounded-full p-1 shrink-0" />) : (isPdf ? <PdfCircle label="✕" className="w-5 h-5 text-white bg-red-400 text-[11px] font-bold" /> : <X className="w-5 h-5 text-white bg-red-400 rounded-full p-1 shrink-0" />)} 
                    <span className="text-slate-600 font-medium">Prova social (depoimentos)</span>
                 </div>
                 <div className={rowClass}>
                    {data.checks.conversion?.offerMap?.hasFaq ? (isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-white bg-green-500 text-[11px] font-bold" /> : <Check className="w-5 h-5 text-white bg-green-500 rounded-full p-1 shrink-0" />) : (isPdf ? <PdfCircle label="✕" className="w-5 h-5 text-white bg-red-400 text-[11px] font-bold" /> : <X className="w-5 h-5 text-white bg-red-400 rounded-full p-1 shrink-0" />)} 
                    <span className="text-slate-600 font-medium">FAQ / dúvidas frequentes</span>
                 </div>
                  {experienceMissing.length > 0 ? (
                    <div className="rounded-xl bg-red-50 text-red-700 p-4">
                      <div className="text-xs font-bold uppercase tracking-wide mb-2">Faltas detectadas</div>
                      <div className="flex flex-wrap gap-2 text-sm">
                        {experienceMissing.map(item => (
                          <span key={item} className="bg-white/70 text-red-700 px-2 py-1 rounded-md border border-red-100">{item}</span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-green-50 text-green-700 p-4 text-sm">
                      Experiência com boa retenção e confiança inicial.
                    </div>
                  )}
               </div>
           </div>

           {/* SEO */}
          <div className={`border border-slate-200 rounded-2xl ${cardPadding} shadow-sm bg-white`}>
             <div className={`flex justify-between items-center ${cardHeaderSpacing} border-b border-slate-100`}>
                 <div className="flex items-center gap-3 font-bold text-slate-700 text-lg">
                    <div className="p-2 bg-purple-50 rounded-lg">
                        {isPdf ? <PdfSquare label="V" className="w-6 h-6 text-purple-700 bg-purple-100 text-xs font-bold" /> : <Search className="w-6 h-6 text-purple-600" />}
                    </div>
                    Visibilidade
                 </div>
                 <span className={`font-bold text-2xl ${getScoreColor(data.scores.visibility || 0)}`}>{data.scores.visibility || 0}</span>
              </div>
             <div className="space-y-3 text-sm">
                  <div className={rowClass}>
                     {data.checks.hasTitle ? (isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-white bg-green-500 text-[11px] font-bold" /> : <Check className="w-5 h-5 text-white bg-green-500 rounded-full p-1 shrink-0" />) : (isPdf ? <PdfCircle label="✕" className="w-5 h-5 text-white bg-red-400 text-[11px] font-bold" /> : <X className="w-5 h-5 text-white bg-red-400 rounded-full p-1 shrink-0" />)} 
                     <span className="text-slate-600 font-medium">Título da Página (SEO)</span>
                  </div>
                  <div className={rowClass}>
                     {data.checks.hasMetaDescription ? (isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-white bg-green-500 text-[11px] font-bold" /> : <Check className="w-5 h-5 text-white bg-green-500 rounded-full p-1 shrink-0" />) : (isPdf ? <PdfCircle label="✕" className="w-5 h-5 text-white bg-red-400 text-[11px] font-bold" /> : <X className="w-5 h-5 text-white bg-red-400 rounded-full p-1 shrink-0" />)} 
                     <span className="text-slate-600 font-medium">Descrição para Google</span>
                  </div>
                 <div className={rowClass}>
                    {data.checks.seoExtras?.hasOpenGraph ? (isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-white bg-green-500 text-[11px] font-bold" /> : <Check className="w-5 h-5 text-white bg-green-500 rounded-full p-1 shrink-0" />) : (isPdf ? <PdfCircle label="✕" className="w-5 h-5 text-white bg-slate-300 text-[11px] font-bold" /> : <X className="w-5 h-5 text-white bg-slate-300 rounded-full p-1 shrink-0" />)} 
                    <span className="text-slate-600 font-medium">Open Graph</span>
                 </div>
                 <div className={rowClass}>
                    {!data.checks.seoExtras?.hasNoindex ? (isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-white bg-green-500 text-[11px] font-bold" /> : <Check className="w-5 h-5 text-white bg-green-500 rounded-full p-1 shrink-0" />) : (isPdf ? <PdfCircle label="✕" className="w-5 h-5 text-white bg-red-400 text-[11px] font-bold" /> : <X className="w-5 h-5 text-white bg-red-400 rounded-full p-1 shrink-0" />)} 
                    <span className="text-slate-600 font-medium">Indexação Liberada</span>
                 </div>
                 <div className={rowClass}>
                    {data.checks.seoExtras?.hasSchemaOrg ? (isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-white bg-green-500 text-[11px] font-bold" /> : <Check className="w-5 h-5 text-white bg-green-500 rounded-full p-1 shrink-0" />) : (isPdf ? <PdfCircle label="✕" className="w-5 h-5 text-white bg-red-400 text-[11px] font-bold" /> : <X className="w-5 h-5 text-white bg-red-400 rounded-full p-1 shrink-0" />)} 
                    <span className="text-slate-600 font-medium">Schema.org</span>
                 </div>
                 <div className={rowClass}>
                    {data.checks.seoExtras?.hasSitemapLinkTag ? (isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-white bg-green-500 text-[11px] font-bold" /> : <Check className="w-5 h-5 text-white bg-green-500 rounded-full p-1 shrink-0" />) : (isPdf ? <PdfCircle label="✕" className="w-5 h-5 text-white bg-red-400 text-[11px] font-bold" /> : <X className="w-5 h-5 text-white bg-red-400 rounded-full p-1 shrink-0" />)} 
                    <span className="text-slate-600 font-medium">Sitemap XML</span>
                 </div>
                 <div className={rowClass}>
                    {data.checks.seoExtras?.hasBlogSignals ? (isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-white bg-green-500 text-[11px] font-bold" /> : <Check className="w-5 h-5 text-white bg-green-500 rounded-full p-1 shrink-0" />) : (isPdf ? <PdfCircle label="✕" className="w-5 h-5 text-white bg-red-400 text-[11px] font-bold" /> : <X className="w-5 h-5 text-white bg-red-400 rounded-full p-1 shrink-0" />)} 
                    <span className="text-slate-600 font-medium">Blog / Conteúdo</span>
                 </div>
                 <div className={rowClass}>
                    {data.checks.seoExtras?.hasRobotsMeta ? (isPdf ? <PdfCircle label="✓" className="w-5 h-5 text-white bg-green-500 text-[11px] font-bold" /> : <Check className="w-5 h-5 text-white bg-green-500 rounded-full p-1 shrink-0" />) : (isPdf ? <PdfCircle label="✕" className="w-5 h-5 text-white bg-slate-300 text-[11px] font-bold" /> : <X className="w-5 h-5 text-white bg-slate-300 rounded-full p-1 shrink-0" />)} 
                    <span className="text-slate-600 font-medium">Meta Robots</span>
                 </div>
                  {visibilityMissing.length > 0 ? (
                    <div className="mt-4 rounded-xl bg-red-50 text-red-700 p-4">
                      <div className="text-xs font-bold uppercase tracking-wide mb-2">Faltas detectadas</div>
                      <div className="flex flex-wrap gap-2 text-sm">
                        {visibilityMissing.map(item => (
                          <span key={item} className="bg-white/70 text-red-700 px-2 py-1 rounded-md border border-red-100">{item}</span>
                        ))}
                      </div>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-xl bg-green-50 text-green-700 p-4 text-sm">
                      Base de SEO presente e bem configurada.
                    </div>
                  )}
              </div>
           </div>

           {/* Tecnologia */}
          <div className={`border border-slate-200 rounded-2xl ${cardPadding} shadow-sm bg-white`}>
             <div className={`flex justify-between items-center ${cardHeaderSpacing} border-b border-slate-100`}>
                 <div className="flex items-center gap-3 font-bold text-slate-700 text-lg">
                    <div className="p-2 bg-slate-100 rounded-lg">
                        {isPdf ? <PdfSquare label="T" className="w-6 h-6 text-slate-700 bg-slate-200 text-xs font-bold" /> : <Cpu className="w-6 h-6 text-slate-600" />}
                    </div>
                    Tecnologia
                 </div>
                 <span className={`font-bold text-2xl ${getScoreColor(data.scores.structure || 50)}`}>{data.scores.structure || 50}</span>
              </div>
              <div className="flex flex-wrap gap-2 content-start">
                 {data.checks.tech?.cmsHints?.map(cms => (
                    <span key={cms} className="bg-slate-100 px-3 py-1.5 rounded-md text-xs font-semibold text-slate-700 border border-slate-200 uppercase tracking-wide">{cms}</span>
                 ))}
                 {data.checks.tech?.cmsHints?.length === 0 && <span className="text-sm text-slate-400 italic p-2">Nenhuma tecnologia específica detectada</span>}
              </div>
              {structureMissing.length > 0 ? (
                <div className="mt-4 rounded-xl bg-red-50 text-red-700 p-4 text-sm">
                  <div className="text-xs font-bold uppercase tracking-wide mb-2">Faltas detectadas</div>
                  <div className="flex flex-wrap gap-2">
                    {structureMissing.map(item => (
                      <span key={item} className="bg-white/70 text-red-700 px-2 py-1 rounded-md border border-red-100">{item}</span>
                    ))}
                  </div>
                </div>
              ) : (
                <div className="mt-4 rounded-xl bg-green-50 text-green-700 p-4 text-sm">
                  Estrutura básica bem organizada para leitura e SEO.
                </div>
              )}
           </div>
        </div>
        
        {/* Footer Page 1 */}
        <div className="absolute bottom-12 left-12 right-12 pt-6 border-t border-slate-100 flex justify-between items-center text-slate-400 text-xs">
             <span>Site & Lead - Diagnóstico Digital</span>
             <span>Página 1 de {totalPages}</span>
        </div>
      </div>

      {/* --- PÁGINA 2: Plano de Ação --- */}
      {suggestionPages.map((pageSuggestions, pageIndex) => (
        <div key={pageIndex} id={`report-page-2-${pageIndex + 1}`} className={`w-[794px] h-[1123px] bg-white ${pagePadding} text-slate-900 font-sans relative shrink-0 shadow-lg mx-auto overflow-hidden`} style={isPdf ? { lineHeight: "1.2" } : undefined}>
          {isPdf && (
            <div className="absolute top-4 left-4 text-[10px] text-slate-400 font-mono">
              {pdfVersion}
            </div>
          )}
           {/* Marca d'água decorativa */}
           <div className="absolute bottom-0 left-0 w-64 h-64 bg-slate-50 rounded-tr-full opacity-50 pointer-events-none" />
           
           {/* Header Simplificado */}
          <div className={`flex justify-between items-center border-b border-slate-200 ${headerSpacing}`}>
              <span className="text-slate-400 text-sm font-medium uppercase tracking-wider">Continuação do Relatório</span>
              <span className="text-slate-400 text-sm font-medium">{data.hostname}</span>
           </div>

           {/* Suggestions */}
          <div className={`bg-slate-50 rounded-3xl ${isPdf ? "p-6" : "p-8"} border border-slate-200 relative z-10 ${isPdf ? "min-h-[800px]" : "h-[800px]"}`}>
              <h3 className="font-bold text-2xl mb-6 flex items-center gap-3 text-slate-800">
                 <span className="bg-yellow-400 w-2 h-8 rounded-full block shadow-sm"></span>
                 Plano de Melhorias Prioritárias
              </h3>
              <div className="space-y-4">
                 {pageSuggestions.map((suggestion, i) => {
                   const suggestionIndex = pageIndex * suggestionsPerPage + i;
                   return (
                    <div key={suggestionIndex} className="bg-white p-5 rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow relative overflow-hidden">
                       {/* Score Improvement Badge */}
                       {suggestion.scoreImprovement && (
                          <div className="absolute top-0 right-0 bg-green-100 text-green-700 text-xs font-bold px-3 py-1 rounded-bl-xl border-b border-l border-green-200">
                             +{suggestion.scoreImprovement} pts
                          </div>
                       )}
                       
                       <h4 className="font-bold text-slate-900 text-lg mb-3 grid grid-cols-[24px_1fr] items-start gap-3 pr-12">
                          <span className="bg-slate-900 text-white text-xs w-6 h-6 rounded-full flex items-center justify-center shrink-0 mt-0.5">{suggestionIndex + 1}</span>
                          {suggestion.title}
                       </h4>
                       <div className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-sm ml-9">
                          <span className="font-bold text-red-500 uppercase text-xs tracking-wide self-start mt-0.5">Problema</span>
                          <span className="text-slate-600 leading-relaxed">{suggestion.why}</span>
                          
                          <span className="font-bold text-green-600 uppercase text-xs tracking-wide self-start mt-0.5">Solução</span>
                          <span className="text-slate-900 font-medium leading-relaxed">{suggestion.how}</span>
                       </div>
                    </div>
                   );
                 })}
                 
                 {data.suggestions.length === 0 && (
                    <div className="text-center py-12 text-slate-500">
                       {isPdf ? <PdfCircle label="✓" className="w-16 h-16 text-green-700 bg-green-100 text-2xl font-bold mx-auto mb-4 opacity-70" /> : <CheckCircle2 className="w-16 h-16 text-green-500 mx-auto mb-4 opacity-50" />}
                       <p className="text-lg font-medium">Parabéns! Não encontramos problemas críticos urgentes.</p>
                       <p className="text-sm mt-2">Continue monitorando seu site para manter a performance alta.</p>
                    </div>
                 )}
              </div>
           </div>
           
           {/* Call to Action Final */}
           <div className="mt-10 text-center relative z-10">
               <p className="text-slate-500 mb-2 font-medium">Precisa de ajuda para implementar?</p>
               <p className="text-blue-600 font-bold text-lg">Fale com nosso time de especialistas.</p>
           </div>

           {/* Footer Page 2 */}
           <div className="absolute bottom-12 left-12 right-12 pt-6 border-t border-slate-100 flex justify-between items-center text-slate-400 text-xs">
               <div>
                  <p className="font-bold text-slate-500">Site & Lead</p>
                  <p>Estratégia e Inteligência Digital</p>
               </div>
               <span>Página {pageIndex + 2} de {totalPages}</span>
           </div>
        </div>
      ))}
    </div>
  );
}
