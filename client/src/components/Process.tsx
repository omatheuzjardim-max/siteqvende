import { Section } from "@/components/ui/section";

export function Process() {
  const steps = [
    {
      num: "01",
      title: "Diagnóstico",
      desc: "Você envia seu site (ou ideia do negócio) e recebe um painel com score geral, principais erros técnicos, oportunidades de crescimento e um plano recomendado. Aqui definimos por onde começar."
    },
    {
      num: "02",
      title: "Setup da Estrutura",
      desc: "Configuramos a base técnica necessária: Sitemap e Search Console, estrutura de categorias, schema essencial e ajustes iniciais indicados pelo diagnóstico. Se for criação de site, ele já nasce com essa base pronta."
    },
    {
      num: "03",
      title: "Produção e Otimização Contínua",
      desc: "Publicamos conteúdos mensais já estruturados para indexação correta, organização por tema (cluster nos planos superiores), interlink estratégico e SEO on-page aplicado. Nada de post aleatório: tudo segue um mapa."
    },
    {
      num: "04",
      title: "Acompanhamento e Ajustes",
      desc: "Você recebe relatórios claros com páginas indexadas, impressões, cliques e evolução por tema. Fazemos ajustes técnicos conforme o plano contratado."
    }
  ];

  return (
    <Section id="how-it-works" className="bg-secondary/30">
      <h2 className="text-4xl md:text-5xl font-display font-bold mb-16 text-center">Como funciona</h2>
      
      <div className="grid md:grid-cols-2 lg:grid-cols-4 gap-8">
        {steps.map((step, i) => (
          <div key={i} className="relative p-8 rounded-3xl border border-border bg-card overflow-hidden group hover:border-foreground/30 transition-all duration-300">
            <div className="absolute top-0 right-0 p-8 opacity-10 font-display font-bold text-6xl lg:text-8xl leading-none select-none group-hover:opacity-20 transition-opacity text-foreground">
              {step.num}
            </div>
            <div className="relative z-10 pt-12">
              <h3 className="text-2xl font-bold mb-4">{step.title}</h3>
              <p className="text-muted-foreground leading-relaxed">{step.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}
