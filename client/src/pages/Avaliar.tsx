import { useState, useRef } from "react";
import jsPDF from "jspdf";
import { useMutation } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Checkbox } from "@/components/ui/checkbox";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { AuditResponse, AuditErrorResponse } from "@shared/types";
import { Badge } from "@/components/ui/badge";
import { ArrowRight, CheckCircle2, AlertTriangle, XCircle, Loader2, ArrowLeft, Check, X, Ghost, Info, Zap, Contact, Layers, Cpu, BarChart3, Activity, ThumbsUp, ThumbsDown, Target, Search, Download } from "lucide-react";
import { BaseLayout } from "@/layouts/BaseLayout";
import { Link } from "wouter";
import { motion, AnimatePresence } from "framer-motion";
import { Helmet } from "react-helmet-async";

export default function Avaliar() {
  const [url, setUrl] = useState("");
  const [agreed, setAgreed] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const reportRef = useRef<HTMLDivElement>(null);
  const { toast } = useToast();
  const [step, setStep] = useState<"initial" | "loading" | "success" | "error">("initial");
  const [result, setResult] = useState<AuditResponse | null>(null);
  const [errorDetails, setErrorDetails] = useState<AuditErrorResponse | null>(null);

  const handleDownloadPDF = async () => {
    if (!result) {
      toast({ title: "Erro", description: "Relatório não pronto para download.", variant: "destructive" });
      return;
    }
    try {
      setIsDownloading(true);
      toast({ title: "Preparando PDF...", description: "Montando arquivo no servidor..." });
      let currentResult = result;
      if (!currentResult.diagnosticId && !currentResult.pdfUrl) {
        const refresh = await apiRequest("GET", `/api/audit?url=${encodeURIComponent(currentResult.url)}&consent=${agreed}`);
        if (refresh.ok) {
          const refreshed = (await refresh.json()) as AuditResponse;
          if (refreshed?.ok) {
            currentResult = refreshed;
            setResult(refreshed);
          }
        }
      }

      let serverUrl: string | undefined = currentResult.pdfUrl;
      if (!serverUrl && currentResult.diagnosticId) {
        const response = await fetch(`/api/diagnostics/${currentResult.diagnosticId}/pdf`);
        if (response.ok) {
          const payload = await response.json();
          if (payload?.url) {
            serverUrl = payload.url;
          }
        }
      }
      if (!serverUrl) {
        toast({ title: "Erro", description: "PDF não disponível no servidor.", variant: "destructive" });
        return;
      }

      window.open(serverUrl, "_blank");
      toast({ title: "PDF pronto!", description: "Arquivo aberto em uma nova aba." });
      return;

      if (false) {
        const result = currentResult;
        toast({ title: "Gerando PDF...", description: "Montando layout profissional..." });

      const pdf = new jsPDF({
        orientation: "portrait",
        unit: "mm",
        format: "a4"
      });

      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      const margin = 14;
      const contentWidth = pageWidth - margin * 2;
      let y = margin;

      const colors = {
        text: [24, 24, 24] as [number, number, number],
        muted: [100, 116, 139] as [number, number, number],
        border: [226, 232, 240] as [number, number, number],
        panel: [248, 250, 252] as [number, number, number],
        primary: [37, 99, 235] as [number, number, number],
        primarySoft: [239, 246, 255] as [number, number, number],
        green: [22, 163, 74] as [number, number, number],
        red: [220, 38, 38] as [number, number, number]
      };

      const setText = (size: number, style: "normal" | "bold", color: [number, number, number] = colors.text) => {
        pdf.setFont("helvetica", style);
        pdf.setFontSize(size);
        pdf.setTextColor(color[0], color[1], color[2]);
      };

      const lineHeight = (size: number) => size * 0.38;
      const splitLines = (text: string, size: number, width: number) => pdf.splitTextToSize(text, width);

      const drawText = (text: string, size = 11, style: "normal" | "bold" = "normal", maxWidth = contentWidth, color?: [number, number, number]) => {
        setText(size, style, color);
        const lines = splitLines(text, size, maxWidth);
        const height = lines.length * lineHeight(size);
        if (y + height > pageHeight - margin) {
          pdf.addPage();
          y = margin;
        }
        pdf.text(lines, margin, y);
        y += height;
      };

      const spacer = (h = 4) => {
        if (y + h > pageHeight - margin) {
          pdf.addPage();
          y = margin;
        }
        y += h;
      };

      const ensureSpace = (height: number) => {
        if (y + height > pageHeight - margin) {
          pdf.addPage();
          y = margin;
        }
      };

      const drawSectionTitle = (text: string) => {
        spacer(2);
        drawText(text, 14, "bold");
        spacer(2);
      };

      const normalizeText = (value: string) =>
        value
          .replace(/✅/g, "OK")
          .replace(/❌/g, "NOK")
          .replace(/🚨/g, "ALERTA:")
          .replace(/🚀/g, "Prioridade:")
          .replace(/•/g, "-")
          .replace(/✕/g, "NOK")
          .replace(/✓/g, "OK");

      const clampLines = (text: string, size: number, width: number, maxLines: number) => {
        const lines = splitLines(normalizeText(text), size, width);
        if (lines.length <= maxLines) return lines;
        const trimmed = lines.slice(0, maxLines);
        const last = trimmed[maxLines - 1];
        trimmed[maxLines - 1] = last.length > 3 ? last.replace(/\s+\S*$/, "...") : `${last}...`;
        return trimmed;
      };

      const clampItemLines = (items: string[], size: number, width: number, maxLines: number) => {
        const lines = items.flatMap(item => splitLines(normalizeText(item), size, width));
        if (lines.length <= maxLines) return lines;
        const trimmed = lines.slice(0, maxLines);
        const last = trimmed[maxLines - 1];
        trimmed[maxLines - 1] = last.length > 3 ? last.replace(/\s+\S*$/, "...") : `${last}...`;
        return trimmed;
      };

      const getPanelHeight = (bodyLines: string[], bodySize: number, padding: number, titleSize: number, hasHeader = true) => {
        const bodyHeight = bodyLines.length * lineHeight(bodySize);
        const headerHeight = hasHeader ? lineHeight(titleSize) + 2 : 0;
        return padding * 2 + headerHeight + bodyHeight;
      };

      const drawPanel = (
        x: number,
        top: number,
        w: number,
        title: string,
        bodyLines: string[],
        options?: {
          titleSize?: number;
          bodySize?: number;
          score?: string;
          scoreColor?: [number, number, number];
          headerFill?: [number, number, number];
          iconLabel?: string;
          iconFill?: [number, number, number];
        }
      ) => {
        const titleSize = options?.titleSize ?? 11;
        const bodySize = options?.bodySize ?? 10;
        const padding = 5;
        const height = getPanelHeight(bodyLines, bodySize, padding, titleSize);
        pdf.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
        pdf.setFillColor(colors.panel[0], colors.panel[1], colors.panel[2]);
        pdf.roundedRect(x, top, w, height, 3, 3, "FD");
        if (options?.headerFill) {
          pdf.setFillColor(options.headerFill[0], options.headerFill[1], options.headerFill[2]);
          pdf.roundedRect(x, top, w, lineHeight(titleSize) + padding * 1.2, 3, 3, "F");
        }
        setText(titleSize, "bold");
        const titleX = options?.iconLabel ? x + padding + 6 : x + padding;
        pdf.text(title, titleX, top + padding + lineHeight(titleSize));
        if (options?.score) {
          pdf.setFontSize(titleSize);
          const c = options.scoreColor ?? colors.text;
          pdf.setTextColor(c[0], c[1], c[2]);
          pdf.text(options.score, x + w - padding, top + padding + lineHeight(titleSize), { align: "right" });
          pdf.setTextColor(colors.text[0], colors.text[1], colors.text[2]);
        }
        if (options?.iconLabel) {
          const iconX = x + padding + 2.5;
          const iconY = top + padding + 2.2;
          const iconSize = 4.2;
          const iconFill = options.iconFill ?? colors.primary;
          pdf.setFillColor(iconFill[0], iconFill[1], iconFill[2]);
          pdf.roundedRect(iconX, iconY, iconSize, iconSize, 1, 1, "F");
          setText(7, "bold", [255, 255, 255]);
          pdf.text(options.iconLabel, iconX + iconSize / 2, iconY + iconSize - 0.6, { align: "center" });
          setText(bodySize, "normal", colors.text);
        }
        setText(bodySize, "normal");
        let textY = top + padding + lineHeight(titleSize) + 2 + lineHeight(bodySize);
        bodyLines.forEach(line => {
          pdf.text(line, x + padding, textY);
          textY += lineHeight(bodySize);
        });
        return height;
      };

      const scoreColor = (score: number) => {
        if (score >= 80) return [22, 163, 74] as [number, number, number];
        if (score >= 60) return [202, 138, 4] as [number, number, number];
        if (score >= 40) return [234, 88, 12] as [number, number, number];
        return [220, 38, 38] as [number, number, number];
      };

      const globalScore = result.scores.global || 0;
      const headerTop = y;
      const titleSize = 18;
      const subtitleSize = 11;
      const scoreBoxW = 52;
      const scoreBoxH = 22;
      const scoreBoxX = pageWidth - margin - scoreBoxW;
      const scoreBoxY = headerTop + 2;

      pdf.setFillColor(colors.primarySoft[0], colors.primarySoft[1], colors.primarySoft[2]);
      pdf.roundedRect(margin, y - 2, pageWidth - margin * 2, 24, 4, 4, "F");
      drawText("Diagnóstico de Presença Digital", titleSize, "bold", contentWidth - scoreBoxW - 6, colors.text);
      drawText(`Site analisado: ${result.hostname || result.url || "Site"}`, subtitleSize, "normal", contentWidth - scoreBoxW - 6, colors.muted);
      drawText(`Data: ${new Date().toLocaleDateString("pt-BR")}`, subtitleSize, "normal", contentWidth - scoreBoxW - 6, colors.muted);

      pdf.setFillColor(colors.panel[0], colors.panel[1], colors.panel[2]);
      pdf.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
      pdf.roundedRect(scoreBoxX, scoreBoxY, scoreBoxW, scoreBoxH, 4, 4, "FD");
      setText(14, "bold");
      const color = scoreColor(globalScore);
      pdf.setTextColor(color[0], color[1], color[2]);
      pdf.text(`${globalScore}`, scoreBoxX + scoreBoxW / 2, scoreBoxY + 9, { align: "center" });
      pdf.setFontSize(8);
      pdf.setTextColor(colors.muted[0], colors.muted[1], colors.muted[2]);
      pdf.text("Nota Global / 100", scoreBoxX + scoreBoxW / 2, scoreBoxY + 16, { align: "center" });
      pdf.setTextColor(colors.text[0], colors.text[1], colors.text[2]);

      y = Math.max(y, scoreBoxY + scoreBoxH + 6);

      const colGap = 6;
      const colW = (contentWidth - colGap) / 2;
      const summaryTop = y;
      const summaryPadding = 6;
      const summaryBoxH = 58;
      const summaryTitleSize = 12;
      const summaryTextSize = 9.5;
      const summaryLines = clampLines(result.diagnosis?.summary || "Análise concluída.", summaryTextSize, contentWidth - summaryPadding * 2, 3);
      const positiveItems = result.diagnosis?.positives || [];
      const negativeItems = result.diagnosis?.negatives || [];
      const columnHeadingSize = 9.5;
      const columnItemSize = 9;
      const positiveLines = clampItemLines(
        positiveItems.length ? positiveItems.map(item => `- ${item}`) : ["- Sem pontos fortes destacados."],
        columnItemSize,
        colW - summaryPadding * 2,
        3
      );
      const negativeLines = clampItemLines(
        negativeItems.length ? negativeItems.map(item => `- ${item}`) : ["- Sem alertas críticos."],
        columnItemSize,
        colW - summaryPadding * 2,
        3
      );
      const priorityLabelSize = 9;
      const priorityTextSize = 9;
      const priorityLines = result.diagnosis?.priority
        ? clampLines(result.diagnosis.priority, priorityTextSize, contentWidth - summaryPadding * 2, 2)
        : [];

      ensureSpace(summaryBoxH + 8);
      pdf.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
      pdf.setFillColor(241, 245, 249);
      pdf.roundedRect(margin, summaryTop, contentWidth, summaryBoxH, 4, 4, "FD");
      setText(summaryTitleSize, "bold", colors.primary);
      pdf.text("Resumo do Especialista", margin + summaryPadding, summaryTop + summaryPadding + lineHeight(summaryTitleSize));
      setText(summaryTextSize, "normal", colors.text);
      let summaryY = summaryTop + summaryPadding + lineHeight(summaryTitleSize) + lineHeight(summaryTextSize);
      summaryLines.forEach((line: string) => {
        pdf.text(line, margin + summaryPadding, summaryY);
        summaryY += lineHeight(summaryTextSize);
      });

      const columnStartY = summaryTop + 28;
      setText(columnHeadingSize, "bold", colors.green);
      pdf.text("Pontos Fortes", margin + summaryPadding, columnStartY);
      setText(columnHeadingSize, "bold", colors.red);
      pdf.text("Atenção", margin + summaryPadding + colW + colGap, columnStartY);
      setText(columnItemSize, "normal", colors.text);
      let posY = columnStartY + lineHeight(columnItemSize);
      positiveLines.forEach(line => {
        pdf.text(line, margin + summaryPadding, posY);
        posY += lineHeight(columnItemSize);
      });
      let negY = columnStartY + lineHeight(columnItemSize);
      negativeLines.forEach(line => {
        pdf.text(line, margin + summaryPadding + colW + colGap, negY);
        negY += lineHeight(columnItemSize);
      });
      const priorityY = summaryTop + 46;
      if (priorityLines.length) {
        setText(priorityLabelSize, "bold", colors.primary);
        pdf.text("Prioridade Recomendada:", margin + summaryPadding, priorityY);
        setText(priorityTextSize, "normal", colors.muted);
        let priorityTextY = priorityY + lineHeight(priorityTextSize);
        priorityLines.forEach((line: string) => {
          pdf.text(line, margin + summaryPadding, priorityTextY);
          priorityTextY += lineHeight(priorityTextSize);
        });
      }
      y = summaryTop + summaryBoxH + 8;

      drawSectionTitle("Avaliação por Categoria");

      const cardHeight = 54;
      const drawCategoryCard = (
        x: number,
        top: number,
        w: number,
        title: string,
        scoreText: string,
        description: string,
        items: string[]
      ) => {
        const padding = 5;
        const titleSize = 11;
        const descSize = 9;
        const itemSize = 9;
        const descLines = clampLines(description, descSize, w - padding * 2, 2);
        const itemLines = clampItemLines(items, itemSize, w - padding * 2, 4);
        pdf.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
        pdf.setFillColor(255, 255, 255);
        pdf.roundedRect(x, top, w, cardHeight, 4, 4, "FD");
        setText(titleSize, "bold", colors.text);
        pdf.text(title, x + padding, top + padding + lineHeight(titleSize));
        setText(titleSize, "bold", scoreColor(parseInt(scoreText, 10)));
        pdf.text(scoreText, x + w - padding, top + padding + lineHeight(titleSize), { align: "right" });
        setText(descSize, "normal", colors.muted);
        let textY = top + padding + lineHeight(titleSize) + lineHeight(descSize);
        descLines.forEach((line: string) => {
          pdf.text(line, x + padding, textY);
          textY += lineHeight(descSize);
        });
        setText(itemSize, "normal", colors.text);
        textY += 1;
        itemLines.forEach(line => {
          pdf.text(line, x + padding, textY);
          textY += lineHeight(itemSize);
        });
      };

      const tracking = result.checks.tracking ?? {};
      const hasAnyTracking = Object.values(tracking as Record<string, boolean>).some(Boolean);

      const conversionItems = [
        normalizeText(`${result.checks.hasWhatsApp ? "✅" : "❌"} WhatsApp`),
        normalizeText(`${result.checks.hasForm ? "✅" : "❌"} Formulário`),
        normalizeText(`${result.checks.hasCTAKeywords ? "✅" : "❌"} CTAs Claros`),
        normalizeText(hasAnyTracking ? "✅ Rastreios detectados" : "❌ Nenhum rastreador identificado")
      ];
      const experienceItems = [
        normalizeText(
          result.checks.externalLinksCount > 5
            ? `🚨 ${result.checks.externalLinksCount} links externos desviando tráfego.`
            : "✅ Poucas distrações externas."
        )
      ];
      const seoItems = [
        normalizeText(`${result.checks.hasTitle ? "✅" : "❌"} Título Otimizado`),
        normalizeText(`${result.checks.seoExtras?.hasBlogSignals ? "✅" : "❌"} Blog/Conteúdo`),
        normalizeText(`${result.checks.seoExtras?.hasH1 && !result.checks.seoExtras?.hasMultipleH1 ? "✅" : "❌"} H1 Único`),
        normalizeText(`${result.checks.seoExtras?.hasSchemaOrg ? "✅" : "❌"} Schema`),
        normalizeText(`${result.checks.seoExtras?.hasOpenGraph ? "✅" : "❌"} Open Graph`),
        normalizeText(`${result.checks.hasMetaDescription ? "✅" : "❌"} Descrição`),
        normalizeText(`${result.checks.seoExtras?.hasSitemapLinkTag ? "✅" : "❌"} Sitemap`),
        normalizeText(`${!result.checks.seoExtras?.hasNoindex ? "✅" : "❌"} Indexação liberada`),
        normalizeText(`${result.checks.seoExtras?.hasRobotsMeta ? "✅" : "❌"} Meta Robots`)
      ];
      const techItems = (result.checks.tech?.cmsHints || []).length
        ? (result.checks.tech?.cmsHints || []).map(cms => normalizeText(`- ${cms}`))
        : [normalizeText("Tecnologia padrão")];

      const rowGap = 6;
      const row1Top = y;
      ensureSpace(cardHeight * 2 + rowGap + 8);
      drawCategoryCard(
        margin,
        row1Top,
        colW,
        "Conversão & Captação",
        `${result.scores.conversion || 0}/100`,
        "Capacidade do site de transformar visitantes em contatos.",
        conversionItems
      );
      drawCategoryCard(
        margin + colW + colGap,
        row1Top,
        colW,
        "Foco & Experiência",
        `${result.scores.experience || 0}/100`,
        "O visitante é guiado ou distraído?",
        experienceItems
      );
      const row2Top = row1Top + cardHeight + rowGap;
      drawCategoryCard(
        margin,
        row2Top,
        colW,
        "SEO & Visibilidade",
        `${result.scores.visibility || 0}/100`,
        "O Google entende e recomenda seu site?",
        seoItems
      );
      drawCategoryCard(
        margin + colW + colGap,
        row2Top,
        colW,
        "Estrutura & Tecnologia",
        `${result.scores.structure || 0}/100`,
        "Qualidade técnica e preparação para crescimento.",
        techItems
      );
      y = row2Top + cardHeight + 6;

      const maturityText =
        result.scores.maturity === "Alta"
          ? "Empresa já investe em tráfego e mensuração avançada."
          : result.scores.maturity === "Média"
            ? "Tem ferramentas básicas, mas falta integração estratégica."
            : "Operação digital inicial, sem inteligência de dados.";
      const maturityLines = clampLines(maturityText, 9.5, contentWidth - 12, 2);
      const maturityHeight = 26;
      ensureSpace(maturityHeight + 10);
      pdf.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
      pdf.setFillColor(255, 247, 237);
      pdf.roundedRect(margin, y, contentWidth, maturityHeight, 4, 4, "FD");
      setText(11, "bold", colors.text);
      pdf.text("Maturidade de Marketing", margin + 6, y + 6 + lineHeight(11));
      setText(11, "bold", result.scores.maturity === "Alta" ? colors.green : result.scores.maturity === "Média" ? [202, 138, 4] : colors.red);
      pdf.text(result.scores.maturity || "Baixa", margin + contentWidth - 6, y + 6 + lineHeight(11), { align: "right" });
      setText(9.5, "normal", colors.muted);
      let maturityY = y + 6 + lineHeight(11) + lineHeight(9.5);
      maturityLines.forEach((line: string) => {
        pdf.text(line, margin + 6, maturityY);
        maturityY += lineHeight(9.5);
      });
      y += maturityHeight + 8;

      drawSectionTitle("Ver Detalhes Técnicos Completos");
      const detailsHeight = 36;
      ensureSpace(detailsHeight + 8);
      const offerMap = result.checks.conversion?.offerMap;
      const resolvedOfferMap = offerMap ?? {
        hasPrice: false,
        hasPlan: false,
        hasGuarantee: false,
        hasTestimonials: false,
        hasFaq: false
      };
      const offerLines = offerMap
        ? [
            normalizeText(`${resolvedOfferMap.hasPrice ? "✅" : "❌"} Price`),
            normalizeText(`${resolvedOfferMap.hasPlan ? "✅" : "❌"} Plan`),
            normalizeText(`${resolvedOfferMap.hasGuarantee ? "✅" : "❌"} Guarantee`),
            normalizeText(`${resolvedOfferMap.hasTestimonials ? "✅" : "❌"} Testimonials`),
            normalizeText(`${resolvedOfferMap.hasFaq ? "✅" : "❌"} FAQ`)
          ]
        : [normalizeText("Mapa de Oferta indisponível.")];
      const trackingLines = hasAnyTracking
        ? Object.entries(tracking as Record<string, boolean>)
            .filter(([, value]) => value)
            .map(([key]) => normalizeText(`- ${key}`))
        : [normalizeText("Nenhuma tag de rastreamento detectada.")];

      const drawDetailCard = (x: number, top: number, w: number, title: string, lines: string[]) => {
        const padding = 5;
        const titleSize = 10.5;
        const bodySize = 9;
        const bodyLines = clampItemLines(lines, bodySize, w - padding * 2, 4);
        pdf.setDrawColor(colors.border[0], colors.border[1], colors.border[2]);
        pdf.setFillColor(248, 250, 252);
        pdf.roundedRect(x, top, w, detailsHeight, 4, 4, "FD");
        setText(titleSize, "bold", colors.text);
        pdf.text(title, x + padding, top + padding + lineHeight(titleSize));
        setText(bodySize, "normal", colors.text);
        let textY = top + padding + lineHeight(titleSize) + lineHeight(bodySize);
        bodyLines.forEach(line => {
          pdf.text(line, x + padding, textY);
          textY += lineHeight(bodySize);
        });
      };

      drawDetailCard(margin, y, colW, "Mapa de Oferta", offerLines);
      drawDetailCard(margin + colW + colGap, y, colW, "Rastreamento", trackingLines);
      y += detailsHeight + 8;

      if (result.suggestions.length > 0) {
        pdf.addPage();
        y = margin;
        drawText("Plano de Melhorias Prioritárias", 16, "bold");
        spacer(4);
        result.suggestions.forEach((s, index) => {
          const lines = [
            `Problema: ${s.why}`,
            `Solução: ${s.how}`
          ];
          const titleSize = 11;
          const bodySize = 10;
          const padding = 5;
          const cardHeight = getPanelHeight(lines, bodySize, padding, titleSize);
          if (y + cardHeight > pageHeight - margin) {
            pdf.addPage();
            y = margin;
            drawText("Plano de Melhorias Prioritárias", 16, "bold");
            spacer(4);
          }
          drawPanel(margin, y, contentWidth, `${index + 1}. ${s.title}`, lines, { titleSize, bodySize, headerFill: colors.primarySoft });
          y += cardHeight + 6;
        });
      }

      const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
      const filename = `Diagnostico-${result.hostname || "Site"}-${timestamp}.pdf`;
      pdf.save(filename);

      toast({ title: "PDF Baixado!", description: "Arquivo salvo com sucesso." });
      }
    } catch (error) {
      console.error("PDF Error:", error);
      toast({ title: "Erro ao gerar PDF", description: "Tente novamente.", variant: "destructive" });
    } finally {
      setIsDownloading(false);
    }
  };

  const auditMutation = useMutation({
    mutationFn: async (targetUrl: string) => {
      const res = await apiRequest("GET", `/api/audit?url=${encodeURIComponent(targetUrl)}&consent=${agreed}`);
      if (!res.ok) {
        const error: AuditErrorResponse = await res.json();
        throw error;
      }
      return res.json() as Promise<AuditResponse>;
    },
    onMutate: () => {
      setStep("loading");
      setErrorDetails(null);
    },
    onSuccess: (data) => {
      setResult(data);
      setStep("success");
    },
    onError: (error: any) => {
      setStep("error");
      const details = error.errorCode ? (error as AuditErrorResponse) : {
        ok: false as const,
        errorCode: "FETCH_FAILED" as const,
        message: error.message || "Erro desconhecido",
      };
      
      setErrorDetails(details);
      toast({
        title: "Erro na análise",
        description: details.message,
        variant: "destructive",
      });
    },
  });

  const handleAnalyze = () => {
    if (!url) {
      toast({ title: "Digite uma URL válida", variant: "destructive" });
      return;
    }
    if (!agreed) {
      toast({ title: "Você precisa concordar com os termos", variant: "destructive" });
      return;
    }
    auditMutation.mutate(url);
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return "text-green-500";
    if (score >= 60) return "text-yellow-500";
    if (score >= 40) return "text-orange-500";
    return "text-red-500";
  };

  const getWhatsAppLink = () => {
    if (!result) return "#";
    
    // 1. Identify Main Problem
    let mainProblem = "Baixa conversão";
    if (!result.checks.hasWhatsApp) mainProblem = "Site sem WhatsApp de fácil acesso";
    else if (result.checks.externalLinksCount > 10) mainProblem = `${result.checks.externalLinksCount} links externos na home (muitas saídas)`;
    else if (!result.checks.hasTitle) mainProblem = "Site sem título definido (ruim para SEO)";
    else if (result.checks.hasForm && result.checks.hasWhatsApp) mainProblem = "Formulário dividindo atenção com WhatsApp";

    // 2. Identify Opportunity
    let opportunity = "Otimizar estrutura para vendas";
    if (result.checks.tracking?.hasGoogleAdsTag || result.checks.tracking?.hasMetaPixel) opportunity = "Tag Ads detectada (precisa ajustar conversão)";
    else if (result.checks.tracking?.hasGTM && !result.checks.tracking?.hasGA4) opportunity = "GTM sem GA4 configurado corretamente";
    else if (result.checks.seoExtras && !result.checks.seoExtras.hasBlogSignals) opportunity = "Sem blog (perda de tráfego orgânico)";
    else if (result.checks.seoExtras && !result.checks.seoExtras.hasSchemaOrg) opportunity = "Sem dados estruturados (Google não entende o negócio)";
    
    const message = `Olá! Fiz o diagnóstico do meu site (${result.url}) no Siteqvende e o resultado foi:\n\n` +
      `📊 Nota Geral: ${result.scores.global}/100\n` +
      `🚨 Problema crítico: ${mainProblem}\n` +
      `💡 Oportunidade: ${opportunity}\n\n` +
      `Gostaria de ajuda especializada para resolver isso.`;
      
    return `https://wa.me/5521992393713?text=${encodeURIComponent(message)}`;
  };

  return (
    <BaseLayout>
      <Helmet>
        <title>Diagnóstico Gratuito de Site | Site & Lead</title>
        <meta 
          name="description" 
          content="Descubra por que seu site não vende. Receba um diagnóstico completo e gratuito com pontos de melhoria em conversão, SEO e performance." 
        />
        <link rel="canonical" href={window.location.origin + "/avaliar"} />
      </Helmet>
      <div className="min-h-screen pt-32 pb-20 px-4 sm:px-6 lg:px-8 bg-gradient-to-b from-background to-muted/20">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-12 items-start">
          
          {/* Coluna Esquerda: Onboarding */}
          <div className="space-y-8 lg:sticky lg:top-32">
            <div className="space-y-4">
              <Link href="/">
                <Button variant="ghost" className="pl-0 hover:bg-transparent hover:text-primary mb-4">
                  <ArrowLeft className="mr-2 h-4 w-4" /> Voltar a home
                </Button>
              </Link>
              <h1 className="text-4xl md:text-5xl font-bold tracking-tight">
                Diagnóstico Gratuito <br/>
                <span className="text-primary">do seu Site</span>
              </h1>
              <p className="text-xl text-muted-foreground">
                Descubra em segundos por que seu site não está vendendo tanto quanto poderia.
                Análise baseada em dados, sem "achismos".
              </p>
            </div>

            <Card className="border-2 border-primary/10 shadow-xl">
              <CardContent className="pt-6 space-y-6">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Qual o endereço do seu site?</label>
                  <Input 
                    placeholder="exemplo.com.br" 
                    className="h-12 text-lg"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    disabled={step === "loading"}
                  />
                </div>

                <div className="flex items-center space-x-2">
                  <Checkbox 
                    id="terms" 
                    checked={agreed} 
                    onCheckedChange={(c) => setAgreed(c as boolean)}
                    disabled={step === "loading"}
                  />
                  <label htmlFor="terms" className="text-sm text-muted-foreground leading-none peer-disabled:cursor-not-allowed peer-disabled:opacity-70">
                    Concordo com a <Link href="/privacy-policy" className="underline hover:text-primary">Política de Privacidade</Link> e em receber o diagnóstico.
                  </label>
                </div>

                <Button 
                  size="lg" 
                  className="w-full h-14 text-lg font-bold rounded-xl"
                  onClick={handleAnalyze}
                  disabled={step === "loading" || !url || !agreed}
                >
                  {step === "loading" ? (
                    <>
                      <Loader2 className="mr-2 h-5 w-5 animate-spin" /> Analisando...
                    </>
                  ) : (
                    "Gerar Diagnóstico Grátis"
                  )}
                </Button>

                {step === "loading" && (
                  <div className="space-y-2 pt-2">
                    <div className="flex items-center gap-2 text-sm text-muted-foreground animate-pulse">
                      <CheckCircle2 className="h-4 w-4 text-primary" /> Lendo página...
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground animate-pulse delay-100">
                      <CheckCircle2 className="h-4 w-4 text-primary" /> Analisando conversão...
                    </div>
                    <div className="flex items-center gap-2 text-sm text-muted-foreground animate-pulse delay-200">
                      <CheckCircle2 className="h-4 w-4 text-primary" /> Gerando diagnóstico médico...
                    </div>
                  </div>
                )}
              </CardContent>
            </Card>

            <div className="pt-8 border-t">
              <p className="text-sm text-muted-foreground mb-4">O que analisamos:</p>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-center text-xs font-medium text-muted-foreground">
                <div className="p-2 bg-muted/50 rounded-lg flex flex-col items-center justify-center">
                  <Zap className="w-5 h-5 text-yellow-500 mb-1" /> Conversão
                </div>
                <div className="p-2 bg-muted/50 rounded-lg flex flex-col items-center justify-center">
                  <Target className="w-5 h-5 text-blue-500 mb-1" /> Experiência
                </div>
                <div className="p-2 bg-muted/50 rounded-lg flex flex-col items-center justify-center">
                  <Search className="w-5 h-5 text-green-500 mb-1" /> SEO
                </div>
                <div className="p-2 bg-muted/50 rounded-lg flex flex-col items-center justify-center">
                  <Cpu className="w-5 h-5 text-purple-500 mb-1" /> Tecnologia
                </div>
                <div className="p-2 bg-muted/50 rounded-lg flex flex-col items-center justify-center col-span-2 sm:col-span-1">
                  <BarChart3 className="w-5 h-5 text-orange-500 mb-1" /> Maturidade
                </div>
              </div>
            </div>
          </div>

          {/* Coluna Direita: Resultados */}
          <div className="relative min-h-[600px] bg-card rounded-2xl border border-border shadow-sm p-6 md:p-8 flex flex-col justify-center">
            <AnimatePresence mode="wait">
              {step === "initial" && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="flex flex-col items-center justify-center text-center space-y-6 text-muted-foreground w-full"
                >
                  <div className="w-24 h-24 bg-muted rounded-full flex items-center justify-center">
                    <Ghost className="w-10 h-10 opacity-50" />
                  </div>
                  <div>
                    <h3 className="text-xl font-semibold text-foreground">Aguardando URL</h3>
                    <p className="max-w-xs mx-auto mt-2">Digite o site ao lado para ver o relatório completo aqui.</p>
                  </div>
                </motion.div>
              )}

              {step === "loading" && (
                <motion.div 
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="space-y-6"
                >
                  <div className="h-32 bg-muted/50 animate-pulse rounded-xl" />
                  <div className="grid grid-cols-3 gap-4">
                    <div className="h-24 bg-muted/50 animate-pulse rounded-xl" />
                    <div className="h-24 bg-muted/50 animate-pulse rounded-xl" />
                    <div className="h-24 bg-muted/50 animate-pulse rounded-xl" />
                  </div>
                  <div className="h-64 bg-muted/50 animate-pulse rounded-xl" />
                </motion.div>
              )}

              {step === "success" && result && (
                <motion.div
                  initial={{ opacity: 0, y: 20 }}
                  animate={{ opacity: 1, y: 0 }}
                >
                  <div ref={reportRef} className="space-y-8">
                  <div className="flex items-center justify-between pb-6 border-b">
                    <div>
                      <h2 className="text-2xl font-bold">Diagnóstico do Site</h2>
                      <p className="text-muted-foreground text-sm truncate max-w-[300px]">{result.url}</p>
                      <Button 
                        variant="outline" 
                        size="sm" 
                        className="mt-2"
                        onClick={handleDownloadPDF} 
                        disabled={isDownloading}
                      >
                        {isDownloading ? (
                          <Loader2 className="w-4 h-4 animate-spin mr-2" />
                        ) : (
                          <Download className="w-4 h-4 mr-2" />
                        )}
                        Baixar PDF
                      </Button>
                    </div>
                    <div className="text-right">
                      <span className={`block text-3xl font-bold ${getScoreColor(result.scores.global || 0)}`}>
                        {result.scores.global || 0}<span className="text-muted-foreground text-lg font-normal">/100</span>
                      </span>
                      <span className="text-xs text-muted-foreground">Nota Geral</span>
                    </div>
                  </div>

                  {/* NÍVEL 3: DIAGNÓSTICO FINAL (O "LAUDO MÉDICO") */}
                  <Card className="border-primary/20 bg-primary/5 shadow-md">
                    <CardHeader className="pb-2">
                      <CardTitle className="flex items-center gap-2 text-lg text-primary">
                        <Activity className="w-5 h-5" /> Resumo do Especialista
                      </CardTitle>
                    </CardHeader>
                    <CardContent className="space-y-4">
                      <p className="text-base font-medium leading-relaxed">
                        {result.diagnosis?.summary || "Análise concluída."}
                      </p>
                      
                      <div className="grid md:grid-cols-2 gap-4 text-sm">
                        <div className="space-y-2">
                          <p className="font-semibold text-green-600 flex items-center gap-2"><ThumbsUp className="w-4 h-4" /> Pontos Fortes</p>
                          <ul className="space-y-1">
                            {result.diagnosis?.positives?.map((p, i) => (
                              <li key={i} className="flex items-start gap-2 text-muted-foreground">
                                <CheckCircle2 className="w-3 h-3 mt-1 text-green-500 shrink-0" /> {p}
                              </li>
                            ))}
                          </ul>
                        </div>
                        <div className="space-y-2">
                          <p className="font-semibold text-red-600 flex items-center gap-2"><ThumbsDown className="w-4 h-4" /> Atenção</p>
                          <ul className="space-y-1">
                            {result.diagnosis?.negatives?.map((n, i) => (
                              <li key={i} className="flex items-start gap-2 text-muted-foreground">
                                <AlertTriangle className="w-3 h-3 mt-1 text-red-500 shrink-0" /> {n}
                              </li>
                            ))}
                          </ul>
                        </div>
                      </div>

                      <div className="mt-4 pt-4 border-t border-primary/10">
                        <p className="text-sm font-semibold text-primary mb-1">🚀 Prioridade Recomendada:</p>
                        <p className="text-sm text-muted-foreground">{result.diagnosis?.priority}</p>
                      </div>
                    </CardContent>
                  </Card>

                  {/* NÍVEL 1: CATEGORIAS PRINCIPAIS */}
                  <div className="space-y-4">
                    <h3 className="font-semibold text-lg flex items-center gap-2">
                      <Layers className="w-5 h-5" /> Avaliação por Categoria
                    </h3>
                    
                    {/* 1. Conversão & Captação */}
                    <Card>
                      <CardHeader className="pb-2">
                        <div className="flex justify-between items-center">
                          <CardTitle className="text-base flex items-center gap-2">
                            <Zap className="w-4 h-4 text-yellow-500" /> Conversão & Captação
                          </CardTitle>
                          <span className={`font-bold ${getScoreColor(result.scores.conversion || 0)}`}>
                            {result.scores.conversion || 0}/100
                          </span>
                        </div>
                        <CardDescription>Capacidade do site de transformar visitantes em contatos.</CardDescription>
                      </CardHeader>
                      <CardContent className="text-sm space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex items-center gap-2">
                            {result.checks.hasWhatsApp ? <Check className="w-3 h-3 text-green-500" /> : <X className="w-3 h-3 text-red-500" />} WhatsApp
                          </div>
                          <div className="flex items-center gap-2">
                            {result.checks.hasForm ? <Check className="w-3 h-3 text-green-500" /> : <X className="w-3 h-3 text-gray-400" />} Formulário
                          </div>
                          <div className="flex items-center gap-2">
                            {(result.checks.tracking?.hasGoogleAdsTag || result.checks.tracking?.hasMetaPixel || result.checks.tracking?.hasGA4 || result.checks.tracking?.hasGTM || result.checks.tracking?.hasHotjar || result.checks.tracking?.hasClarity || result.checks.tracking?.hasTikTokPixel || result.checks.tracking?.hasLinkedInInsight || result.checks.tracking?.hasPinterestTag || result.checks.tracking?.hasTwitterPixel || result.checks.tracking?.hasSnapchatPixel || result.checks.tracking?.hasHubspot || result.checks.tracking?.hasRDStation || result.checks.tracking?.hasSegment || result.checks.tracking?.hasMailchimp || result.checks.tracking?.hasPlausible || result.checks.tracking?.hasMatomo) ? <Check className="w-3 h-3 text-green-500" /> : <X className="w-3 h-3 text-gray-400" />} Tracking
                          </div>
                          <div className="flex items-center gap-2">
                            {(result.checks.conversion?.ctaKeywordsCount || 0) > 2 ? <Check className="w-3 h-3 text-green-500" /> : <X className="w-3 h-3 text-gray-400" />} CTAs Claros
                          </div>
                        </div>
                        <div className="mt-3">
                          <p className="text-xs text-muted-foreground mb-2">Rastreios detectados</p>
                          {(() => {
                            const tracking = result.checks.tracking || {};
                            const trackingLabels = [
                              { key: "hasGTM", label: "GTM" },
                              { key: "hasGA4", label: "GA4" },
                              { key: "hasGoogleAdsTag", label: "Google Ads" },
                              { key: "hasMetaPixel", label: "Meta Pixel" },
                              { key: "hasHotjar", label: "Hotjar" },
                              { key: "hasClarity", label: "Clarity" },
                              { key: "hasTikTokPixel", label: "TikTok Pixel" },
                              { key: "hasLinkedInInsight", label: "LinkedIn Insight" },
                              { key: "hasPinterestTag", label: "Pinterest Tag" },
                              { key: "hasTwitterPixel", label: "Twitter Pixel" },
                              { key: "hasSnapchatPixel", label: "Snapchat Pixel" },
                              { key: "hasHubspot", label: "HubSpot" },
                              { key: "hasRDStation", label: "RD Station" },
                              { key: "hasSegment", label: "Segment" },
                              { key: "hasMailchimp", label: "Mailchimp" },
                              { key: "hasPlausible", label: "Plausible" },
                              { key: "hasMatomo", label: "Matomo" }
                            ];
                            const detected = trackingLabels.filter(item => (tracking as any)[item.key]);
                            if (detected.length === 0) {
                              return <span className="text-muted-foreground text-xs">Nenhum rastreador identificado</span>;
                            }
                            return (
                              <div className="flex flex-wrap gap-2">
                                {detected.map(item => (
                                  <Badge key={item.key} variant="secondary">{item.label}</Badge>
                                ))}
                              </div>
                            );
                          })()}
                        </div>
                      </CardContent>
                    </Card>

                    {/* 2. Foco & Experiência */}
                    <Card>
                      <CardHeader className="pb-2">
                        <div className="flex justify-between items-center">
                          <CardTitle className="text-base flex items-center gap-2">
                            <Target className="w-4 h-4 text-blue-500" /> Foco & Experiência
                          </CardTitle>
                          <span className={`font-bold ${getScoreColor(result.scores.experience || 0)}`}>
                            {result.scores.experience || 0}/100
                          </span>
                        </div>
                        <CardDescription>O visitante é guiado ou distraído?</CardDescription>
                      </CardHeader>
                      <CardContent className="text-sm">
                        <p className="text-muted-foreground">
                          {result.checks.externalLinksCount > 5 
                            ? `🚨 ${result.checks.externalLinksCount} links externos desviando tráfego.` 
                            : "✅ Poucas distrações externas."}
                        </p>
                      </CardContent>
                    </Card>

                    {/* 3. SEO & Visibilidade */}
                    <Card>
                      <CardHeader className="pb-2">
                        <div className="flex justify-between items-center">
                          <CardTitle className="text-base flex items-center gap-2">
                            <Search className="w-4 h-4 text-purple-500" /> SEO & Visibilidade
                          </CardTitle>
                          <span className={`font-bold ${getScoreColor(result.scores.visibility || 0)}`}>
                            {result.scores.visibility || 0}/100
                          </span>
                        </div>
                        <CardDescription>O Google entende e recomenda seu site?</CardDescription>
                      </CardHeader>
                      <CardContent className="text-sm space-y-2">
                        <div className="grid grid-cols-2 gap-2">
                          <div className="flex items-center gap-2">
                            {result.checks.hasTitle ? <Check className="w-3 h-3 text-green-500" /> : <X className="w-3 h-3 text-red-500" />} Título Otimizado
                          </div>
                          <div className="flex items-center gap-2">
                            {result.checks.seoExtras?.hasBlogSignals ? <Check className="w-3 h-3 text-green-500" /> : <X className="w-3 h-3 text-red-500" />} Blog/Conteúdo
                          </div>
                          <div className="flex items-center gap-2">
                            {result.checks.seoExtras?.hasH1 && !result.checks.seoExtras?.hasMultipleH1 ? <Check className="w-3 h-3 text-green-500" /> : <X className="w-3 h-3 text-red-500" />} H1 Único
                          </div>
                          <div className="flex items-center gap-2">
                            {result.checks.seoExtras?.hasSchemaOrg ? <Check className="w-3 h-3 text-green-500" /> : <X className="w-3 h-3 text-gray-400" />} Schema
                          </div>
                          <div className="flex items-center gap-2">
                            {result.checks.seoExtras?.hasOpenGraph ? <Check className="w-3 h-3 text-green-500" /> : <X className="w-3 h-3 text-gray-400" />} Open Graph
                          </div>
                          <div className="flex items-center gap-2">
                            {result.checks.hasMetaDescription ? <Check className="w-3 h-3 text-green-500" /> : <X className="w-3 h-3 text-red-500" />} Descrição
                          </div>
                          <div className="flex items-center gap-2">
                            {result.checks.seoExtras?.hasSitemapLinkTag ? <Check className="w-3 h-3 text-green-500" /> : <X className="w-3 h-3 text-gray-400" />} Sitemap
                          </div>
                          <div className="flex items-center gap-2">
                            {!result.checks.seoExtras?.hasNoindex ? <Check className="w-3 h-3 text-green-500" /> : <X className="w-3 h-3 text-red-500" />} Indexação liberada
                          </div>
                          <div className="flex items-center gap-2">
                            {result.checks.seoExtras?.hasRobotsMeta ? <Check className="w-3 h-3 text-green-500" /> : <X className="w-3 h-3 text-gray-400" />} Meta Robots
                          </div>
                        </div>
                      </CardContent>
                    </Card>

                    {/* 4. Estrutura & Tecnologia */}
                    <Card>
                      <CardHeader className="pb-2">
                        <div className="flex justify-between items-center">
                          <CardTitle className="text-base flex items-center gap-2">
                            <Cpu className="w-4 h-4 text-slate-500" /> Estrutura & Tecnologia
                          </CardTitle>
                          <span className={`font-bold ${getScoreColor(result.scores.structure || 50)}`}>
                            {result.scores.structure || 50}/100
                          </span>
                        </div>
                        <CardDescription>Qualidade técnica e preparação para crescimento.</CardDescription>
                      </CardHeader>
                      <CardContent className="text-sm">
                        <div className="flex flex-wrap gap-2">
                          {result.checks.tech?.cmsHints?.map(cms => (
                            <Badge key={cms} variant="secondary">{cms}</Badge>
                          ))}
                          {result.checks.tech?.cmsHints?.length === 0 && <span className="text-muted-foreground">Tecnologia padrão</span>}
                        </div>
                      </CardContent>
                    </Card>

                    {/* 5. Maturidade de Marketing */}
                    <Card className="bg-gradient-to-r from-muted/50 to-muted/10 border-dashed">
                      <CardHeader className="pb-2">
                        <div className="flex justify-between items-center">
                          <CardTitle className="text-base flex items-center gap-2">
                            <BarChart3 className="w-4 h-4 text-orange-500" /> Maturidade de Marketing
                          </CardTitle>
                          <Badge className={`${result.scores.maturity === "Alta" ? "bg-green-100 text-green-700" : result.scores.maturity === "Média" ? "bg-yellow-100 text-yellow-700" : "bg-red-100 text-red-700"}`}>
                            {result.scores.maturity || "Baixa"}
                          </Badge>
                        </div>
                        <CardDescription>Nível de inteligência de dados e estratégia.</CardDescription>
                      </CardHeader>
                      <CardContent className="text-sm text-muted-foreground">
                        {result.scores.maturity === "Alta" && "Empresa já investe em tráfego e mensuração avançada."}
                        {result.scores.maturity === "Média" && "Tem ferramentas básicas, mas falta integração estratégica."}
                        {result.scores.maturity === "Baixa" && "Operação digital inicial, sem inteligência de dados."}
                      </CardContent>
                    </Card>
                  </div>

                  {/* NÍVEL 2: DETALHES TÉCNICOS (EXPANSÍVEL) */}
                  <Accordion type="single" collapsible className="w-full">
                    <AccordionItem value="details">
                      <AccordionTrigger className="text-muted-foreground text-sm">
                        Ver Detalhes Técnicos Completos
                      </AccordionTrigger>
                      <AccordionContent className="space-y-6 pt-4">
                        
                        {/* Mapa de Oferta */}
                        {result.checks.conversion?.offerMap && (
                          <div className="space-y-3">
                            <h4 className="font-medium flex items-center gap-2"><Contact className="w-4 h-4" /> Mapa de Oferta</h4>
                            <div className="grid grid-cols-2 gap-2 text-sm">
                              {Object.entries(result.checks.conversion.offerMap).map(([key, value]) => (
                                <div key={key} className={`p-2 rounded border flex items-center gap-2 ${value ? 'bg-green-50/50 border-green-100' : 'bg-red-50/50 border-red-100 opacity-60'}`}>
                                  {value ? <CheckCircle2 className="w-4 h-4 text-green-600" /> : <XCircle className="w-4 h-4 text-red-400" />}
                                  <span className="capitalize">{key.replace('has', '').replace(/([A-Z])/g, ' $1').trim()}</span>
                                </div>
                              ))}
                            </div>
                          </div>
                        )}

                        {/* Tecnologias */}
                        {result.checks.tracking && (
                          <div className="space-y-3">
                            <h4 className="font-medium flex items-center gap-2"><Cpu className="w-4 h-4" /> Tecnologias Detectadas</h4>
                            <div className="flex flex-wrap gap-2">
                              {Object.entries(result.checks.tracking).filter(([, v]) => v).map(([k]) => (
                                <Badge key={k} variant="outline" className="border-primary/20 bg-primary/5">
                                  {k.replace('has', '').replace(/([A-Z])/g, ' $1').trim()}
                                </Badge>
                              ))}
                              {(!result.checks.tracking || Object.values(result.checks.tracking).every(v => !v)) && (
                                <span className="text-sm text-muted-foreground">Nenhuma tag de rastreamento detectada.</span>
                              )}
                            </div>
                          </div>
                        )}

                        {/* Contatos */}
                         {(result.checks.contacts && (result.checks.contacts.emails?.length > 0 || result.checks.contacts.phones?.length > 0 || result.checks.contacts.whatsappNumbers?.length > 0)) && (
                            <div className="space-y-3 pt-4 border-t">
                              <h4 className="font-medium flex items-center gap-2"><Contact className="w-4 h-4" /> Contatos Encontrados</h4>
                              <div className="grid gap-2 text-sm">
                                {result.checks.contacts.whatsappNumbers?.map(n => <div key={n}>WhatsApp: {n}</div>)}
                                {result.checks.contacts.phones?.map(n => <div key={n}>Tel: {n}</div>)}
                                {result.checks.contacts.emails?.map(n => <div key={n}>Email: {n}</div>)}
                              </div>
                            </div>
                         )}
                      </AccordionContent>
                    </AccordionItem>
                  </Accordion>

                  {/* Sugestões de Melhoria */}
                  <div className="space-y-4 pt-4 border-t">
                    <h3 className="font-semibold text-lg">💡 Sugestões de Otimização</h3>
                    <div className="grid gap-4">
                      {result.suggestions.map((suggestion) => (
                        <Card key={suggestion.id} className="bg-muted/30 relative overflow-hidden">
                           {suggestion.scoreImprovement && (
                            <div className="absolute top-0 right-0 bg-green-100 text-green-700 text-xs font-bold px-3 py-1 rounded-bl-xl border-b border-l border-green-200">
                              +{suggestion.scoreImprovement} pts
                            </div>
                          )}
                          <CardHeader className="p-4">
                            <CardTitle className="text-base pr-12">{suggestion.title}</CardTitle>
                            <CardDescription className="mt-1">
                              <span className="font-medium text-foreground block mb-1">Por que?</span> {suggestion.why}
                            </CardDescription>
                          </CardHeader>
                          <CardContent className="p-4 pt-0 text-sm text-muted-foreground">
                            <span className="font-medium text-foreground">Como fazer:</span> {suggestion.how}
                          </CardContent>
                        </Card>
                      ))}
                    </div>
                  </div>

                  {/* CTA Final */}
                  <div className="pt-8 text-center space-y-4">
                    <p className="text-muted-foreground">Quer ajuda para implementar essas melhorias?</p>
                    <a 
                      href={getWhatsAppLink()} 
                      target="_blank" 
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center rounded-xl text-lg font-bold ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 bg-green-600 text-white hover:bg-green-700 h-14 px-8 w-full md:w-auto shadow-lg shadow-green-900/20"
                    >
                      <img src="https://upload.wikimedia.org/wikipedia/commons/6/6b/WhatsApp.svg" className="w-6 h-6 mr-2 brightness-0 invert" alt="WhatsApp" />
                      Falar com Especialista
                    </a>
                    <p className="text-xs text-muted-foreground max-w-sm mx-auto">
                      Ao clicar, você enviará o relatório automaticamente para nossa equipe analisar.
                    </p>
                  </div>
                  </div>
                </motion.div>
              )}

              {step === "error" && (
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="h-full flex flex-col items-center justify-center text-center space-y-4"
                >
                  <div className="w-16 h-16 bg-red-100 rounded-full flex items-center justify-center mb-2">
                    <XCircle className="w-8 h-8 text-red-500" />
                  </div>
                  <h3 className="text-xl font-bold text-foreground">Não foi possível analisar</h3>
                  <p className="text-muted-foreground max-w-xs mx-auto">
                    {errorDetails?.message || "Verifique se o site está no ar e tente novamente."}
                  </p>
                  <Button variant="outline" onClick={() => setStep("initial")} className="mt-4">
                    Tentar Novamente
                  </Button>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </BaseLayout>
  );
}
