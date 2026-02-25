import { Section } from "@/components/ui/section";
import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";
import { FaWhatsapp } from "react-icons/fa";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";

export function Plans() {
  const phoneNumber = "5521992393713";

  const seoEssential = {
    name: "Essencial",
    posts: "16 postagens por mês",
    price: "R$ 397/mês",
    highlight: false,
    badges: [] as string[],
    includes: [
      "Produção contínua de conteúdo estratégico",
      "Artigos focados no que seus clientes realmente pesquisam",
      "SEO aplicado em cada publicação",
      "Estrutura organizada para crescimento por tema",
      "Relatório mensal simples e objetivo",
    ],
    setup: "+ Setup Inicial: R$ 299 (pagamento único)",
    setupDetails: "Reestruturação técnica + correções críticas + Google configurado",
    description: "Ideal para quem quer começar a crescer no Google com investimento controlado.",
  };

  const seoIntensive = {
    name: "Intensivo",
    posts: "32 postagens por mês",
    price: "R$ 499/mês",
    highlight: true,
    badges: ["Mais escolhido"],
    includes: [
      "Produção em ritmo acelerado",
      "Estratégia por intenção de busca (cluster por tema)",
      "Schema avançado (FAQ, HowTo, Breadcrumb)",
      "Arquitetura otimizada para autoridade regional",
      "Auditoria técnica mensal",
      "Relatório executivo estratégico",
    ],
    setup: "+ Setup Inicial: R$ 299 (pagamento único)",
    setupDetails: "Base técnica ajustada para o plano performar desde o início",
    description: "Para quem quer ganhar volume, acelerar autoridade e reduzir dependência de anúncios.",
  };

  const siteEssential = {
    name: "Essencial",
    posts: "16 postagens por mês",
    price: "R$ 599/mês",
    highlight: false,
    badges: [] as string[],
    includes: [
      "Landing page profissional inclusa",
      "Estrutura pronta para indexação",
      "Conteúdo estratégico mensal",
      "SEO aplicado em cada post",
      "Crescimento organizado por tema",
    ],
    setup: "Landing + Setup Inicial inclusos",
    setupDetails: "(Sem custo de entrada)",
    description: "Ideal para quem quer começar do zero já estruturado para aparecer no Google.",
  };

  const siteIntensive = {
    name: "Intensivo",
    posts: "32 postagens por mês",
    price: "R$ 699/mês",
    highlight: true,
    badges: ["Mais escolhido"],
    includes: [
      "Site profissional incluso",
      "Produção intensa de conteúdo mensal",
      "Estratégia por intenção + cluster completo",
      "Schema avançado e otimizações profundas",
      "Auditoria técnica mensal",
      "Relatório executivo estratégico",
    ],
    setup: "Landing + Setup inclusos",
    setupDetails: "(de R$ 699 por incluso no plano)",
    description: "Para quem quer crescer forte, consolidar presença e virar referência na região.",
  };

  const renderPlanCard = (plan: typeof seoEssential, planLabel: string) => {
    const message =
      `Olá! Gostaria de contratar o *${planLabel} — ${plan.name}*.\n\n` +
      `${plan.posts}\n` +
      `Preço: ${plan.price}\n` +
      `${plan.description}\n\n` +
      `Inclui:\n${plan.includes.map((f) => `✅ ${f}`).join("\n")}\n\n` +
      `Setup:\n${plan.setup}\n${plan.setupDetails}`;

    const link = `https://wa.me/${phoneNumber}?text=${encodeURIComponent(message)}`;

    return (
      <div className={`p-8 rounded-3xl border bg-background flex flex-col ${plan.highlight ? "border-primary shadow-xl ring-2 ring-primary/20" : "border-border hover:border-primary/20 hover:shadow-lg"}`}>
        <div className="mb-6">
          <div className="flex items-center justify-between gap-3 mb-2">
            <h3 className="font-bold text-xl">{plan.name}</h3>
            {plan.badges.length > 0 && (
              <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-primary text-primary-foreground">
                {plan.badges[0]}
              </span>
            )}
          </div>
          <div className="text-sm font-medium text-muted-foreground">{plan.posts}</div>
          <div className="flex items-baseline gap-2">
            <span className="text-3xl md:text-4xl font-display font-bold">{plan.price}</span>
          </div>
          <p className="text-sm mt-2 text-muted-foreground">{plan.description}</p>
        </div>

        <div className="space-y-4 mb-6">
          {plan.includes.map((feature, i) => (
            <div key={i} className="flex items-start gap-3 text-sm">
              <Check className="w-5 h-5 shrink-0 text-muted-foreground" />
              <span className="text-muted-foreground">{feature}</span>
            </div>
          ))}
        </div>

        <div className="space-y-2 mb-6 text-sm">
          <div className="font-semibold text-foreground">{plan.setup}</div>
          <div className="text-muted-foreground">{plan.setupDetails}</div>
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
        <div className="mt-6 max-w-3xl mx-auto text-left bg-white/70 border border-border rounded-2xl p-6">
          <div className="text-sm font-semibold text-foreground mb-3">Estrutura pensada para:</div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-sm text-muted-foreground">
            <div>Cliente leigo entender</div>
            <div>Você manter autoridade</div>
            <div>Escada de valor natural</div>
            <div>Setup visível, mas não protagonista</div>
          </div>
        </div>
      </div>

      <Tabs defaultValue="seo-blog" className="max-w-5xl mx-auto">
        <TabsList className="bg-white border p-1 h-auto grid grid-cols-1 md:grid-cols-2 gap-2">
          <TabsTrigger value="seo-blog" className="data-[state=active]:bg-muted data-[state=active]:text-foreground py-2">Plano SEO + BLOG</TabsTrigger>
          <TabsTrigger value="free-site" className="data-[state=active]:bg-muted data-[state=active]:text-foreground py-2">Plano Site grátis, SEO + BLOG</TabsTrigger>
        </TabsList>

        <TabsContent value="seo-blog" className="mt-8">
          <div className="text-sm text-muted-foreground mb-4">(Para quem já tem site)</div>
          <div className="grid md:grid-cols-2 gap-8">
            {renderPlanCard(seoEssential, "Plano SEO + BLOG")}
            {renderPlanCard(seoIntensive, "Plano SEO + BLOG")}
          </div>
        </TabsContent>

        <TabsContent value="free-site" className="mt-8">
          <div className="text-sm text-muted-foreground mb-4">(Para quem ainda não tem site ou quer recomeçar certo)</div>
          <div className="grid md:grid-cols-2 gap-8">
            {renderPlanCard(siteEssential, "Plano Site + SEO + BLOG")}
            {renderPlanCard(siteIntensive, "Plano Site + SEO + BLOG")}
          </div>
        </TabsContent>
      </Tabs>

      <div className="text-center mt-8 text-sm text-muted-foreground space-y-1">
        <div>Produção realizada com equipe + processo estruturado de IA.</div>
        <div>Fidelidade mínima recomendada: 6 meses.</div>
      </div>
    </Section>
  );
}
