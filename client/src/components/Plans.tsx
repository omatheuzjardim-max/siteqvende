import { Section } from "@/components/ui/section";
import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

export function Plans() {
  const phoneNumber = "5521992393713";

  const leftCard = (
    <div className="p-8 rounded-3xl border bg-foreground text-white border-foreground ring-4 ring-foreground/5 shadow-xl">
      <div className="max-w-md w-full mx-auto">
        <div className="mb-6">
          <h3 className="font-bold text-xl mb-2">🔹 Estrutura Inicial (obrigatória)</h3>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl md:text-4xl font-display font-bold">Setup único: R$699</span>
          </div>
          <p className="text-xs mt-1 text-white/80">Pagamento único</p>
        </div>
        <div className="space-y-4 mb-6">
          {[
            "Criação ou reestruturação técnica do site",
            "Blog preparado para indexação",
            "Configuração Google Search Console",
            "Sitemap + estrutura rastreável",
            "Aplicação das correções críticas do diagnóstico",
          ].map((feature, i) => (
            <div key={i} className="flex items-start gap-3 text-sm">
              <Check className="w-5 h-5 shrink-0 text-white" />
              <span className="text-white/90">{feature}</span>
            </div>
          ))}
        </div>
        <div className="text-sm font-medium bg-white/10 border border-white/20 rounded-xl px-4 py-3">
          É a fundação. Sem isso, nada cresce.
        </div>
      </div>
    </div>
  );

  const basePlan = {
    name: "Plano Base",
    price: "R$99/mês",
    focus: "Foco: começar a construir presença no Google",
    includes: [
      "8 postagens no blog por mês",
      "SEO on-page aplicado em cada post",
      "Sitemap + robots",
      "Schema básico (Organization + Article)",
      "Interlink simples entre conteúdos",
      "Envio automático para o Google (GSC)",
      "Relatório mensal (indexação + impressões + cliques)",
    ],
    audience: ["quem quer começar a aparecer", "quem quer construir base orgânica com baixo investimento"],
  };

  const growthPlan = {
    name: "Plano Crescimento",
    price: "R$197/mês",
    focus: "Foco: crescer com estrutura estratégica",
    includes: [
      "Inclui tudo do BASE +",
      "16 postagens no blog por mês",
      "Estrutura em cluster (pilar + satélites)",
      "Interlink estratégico (hub-and-spoke)",
      "Correção contínua dos principais erros do diagnóstico",
      "Ajustes leves de performance",
      "Relatório quinzenal com evolução por tema",
    ],
    audience: [
      "já anuncia",
      "quer reduzir dependência de tráfego pago",
      "quer acelerar autoridade",
    ],
  };

  const authorityPlan = {
    name: "Plano Autoridade",
    price: "R$297/mês",
    focus: "Foco: consolidar presença e ganhar volume",
    includes: [
      "Inclui tudo do CRESCIMENTO +",
      "32 postagens no blog por mês",
      "Estratégia de palavras-chave por intenção",
      "Schema avançado (FAQ, HowTo, Breadcrumb)",
      "Ajustes de arquitetura (categorias, silos)",
      "Otimizações técnicas mais profundas",
      "Auditoria técnica mensal",
      "Relatório executivo estratégico",
    ],
    audience: [
      "quem quer volume consistente",
      "quem quer virar referência regional",
      "quem quer escalar orgânico com método",
    ],
  };

  const renderRightCard = (plan: typeof basePlan) => {
    const message =
      `Olá! Gostaria de contratar o *${plan.name}*.\n\n` +
      `Preço: ${plan.price}\n` +
      `${plan.focus}\n\n` +
      `Inclui:\n${plan.includes.map((f) => `✅ ${f}`).join("\n")}\n\n` +
      `Para quem:\n${plan.audience.map((a) => `➡️ ${a}`).join("\n")}`;

    const link = `https://wa.me/${phoneNumber}?text=${encodeURIComponent(message)}`;

    return (
      <div className="p-8 rounded-3xl border bg-background border-border hover:border-primary/20 hover:shadow-lg flex flex-col">
        <div className="mb-6">
          <h3 className="font-bold text-xl mb-2">{plan.name}</h3>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl md:text-4xl font-display font-bold">{plan.price}</span>
          </div>
          <p className="text-sm mt-2 text-muted-foreground">{plan.focus}</p>
        </div>

        <div className="space-y-4 mb-6">
          {plan.includes.map((feature, i) => (
            <div key={i} className="flex items-start gap-3 text-sm">
              <Check className="w-5 h-5 shrink-0 text-muted-foreground" />
              <span className="text-muted-foreground">{feature}</span>
            </div>
          ))}
        </div>

        <div className="space-y-2 mb-6">
          <div className="text-sm font-semibold text-foreground">Para quem:</div>
          {plan.audience.map((a, i) => (
            <div key={i} className="text-sm text-muted-foreground">• {a}</div>
          ))}
        </div>

        <Button
          size="lg"
          className="w-full rounded-xl font-semibold gap-2 bg-white text-black hover:bg-white/90"
          onClick={() => window.open(link, "_blank")}
        >
          <FaWhatsapp className="w-5 h-5" />
          Quero contratar
        </Button>
      </div>
    );
  };

  return (
    <Section id="plans" darker>
      <div className="text-center mb-12">
        <h2 className="text-4xl md:text-5xl font-display font-bold mb-4">Planos simples e transparentes</h2>
        <p className="text-xl text-muted-foreground">Sem contrato confuso. Sem promessa irreal de resultado imediato. Apenas estrutura bem feita e crescimento consistente.</p>
        <p className="text-lg font-medium text-green-600 mt-4">Risco zero, após iniciar o plano mensal você poderá cancelar a qualquer momento</p>
      </div>

      <Tabs defaultValue="base" className="max-w-5xl mx-auto">
        <TabsList className="bg-white border p-1 h-auto grid grid-cols-1 md:grid-cols-3 gap-2">
          <TabsTrigger value="base" className="data-[state=active]:bg-muted data-[state=active]:text-foreground py-2">Plano Base</TabsTrigger>
          <TabsTrigger value="growth" className="data-[state=active]:bg-muted data-[state=active]:text-foreground py-2">Plano Crescimento</TabsTrigger>
          <TabsTrigger value="authority" className="data-[state=active]:bg-muted data-[state=active]:text-foreground py-2">Plano Autoridade</TabsTrigger>
        </TabsList>

        <TabsContent value="base" className="mt-8">
          <div className="grid md:grid-cols-2 gap-8">
            {leftCard}
            {renderRightCard(basePlan)}
          </div>
        </TabsContent>

        <TabsContent value="growth" className="mt-8">
          <div className="grid md:grid-cols-2 gap-8">
            {leftCard}
            {renderRightCard(growthPlan)}
          </div>
        </TabsContent>

        <TabsContent value="authority" className="mt-8">
          <div className="grid md:grid-cols-2 gap-8">
            {leftCard}
            {renderRightCard(authorityPlan)}
          </div>
        </TabsContent>
      </Tabs>

      <div className="text-center mt-8 text-sm text-muted-foreground">
        Pagamentos realizados via link seguro da Infinity Pay.
      </div>
    </Section>
  );
}
