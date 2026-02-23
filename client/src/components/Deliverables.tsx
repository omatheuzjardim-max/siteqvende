import { Section } from "@/components/ui/section";

export function Deliverables() {
  return (
    <Section id="work" className="noise-bg pt-10 md:pt-10">
      <div className="max-w-6xl mx-auto flex flex-col gap-20">
        {[
          {
            title: "Estrutura técnica do site",
            subtitle: "Estrutura sólida desde o início",
            description: "Site construído ou ajustado para performance, rastreamento e conversão",
            bullets: [
              "Estrutura leve e organizada",
              "Código limpo e rastreável",
              "Sitemap e robots.txt configurados",
              "Integração com Google Search Console",
              "Schema básico aplicado",
              "Páginas preparadas para indexação correta",
              "Arquitetura pensada para facilitar leitura pelo Google"
            ],
            note: "Aqui você posiciona: o site já nasce ou é ajustado para SEO técnico.",
            image: "/blocos-home-site-q-vende/Estrutura-sólida-desde-o-início.png",
            reverse: false
          },
          {
            title: "SEO estrutural e otimização contínua",
            subtitle: "SEO aplicado na base do site",
            description: "Otimização técnica + semântica nas páginas principais",
            bullets: [
              "Title e meta description estratégicos",
              "Headings organizados (H1, H2, H3)",
              "Slugs limpos e consistentes",
              "Interlinks internos estruturais",
              "Correção de problemas de rastreio",
              "Ajustes baseados em dados reais (Search Console)"
            ],
            note: "Aqui entra o SEO de verdade — não só blog.",
            image: "/blocos-home-site-q-vende/SEO-aplicado-na-base-do-site.png",
            reverse: true
          },
          {
            title: "Produção estratégica de conteúdo (Blog)",
            subtitle: "Conteúdo como expansão de autoridade",
            description: "Blog estruturado para ampliar presença orgânica",
            bullets: [
              "Postagens mensais estruturadas",
              "Cada artigo já nasce otimizado",
              "Interlinks conectando páginas do site",
              "Estrutura pilar + satélites (planos superiores)",
              "Foco em temas relevantes para o negócio"
            ],
            note: "O blog vira extensão da estratégia, não o centro.",
            image: "/blocos-home-site-q-vende/Conteúdo-como-expansão-de-autoridade.png",
            reverse: false
          },
          {
            title: "Método sustentável",
            subtitle: "Crescimento baseado em estrutura + consistência",
            description: "Sem promessas irreais",
            bullets: [
              "Sem “SEO mágico”",
              "Base técnica correta",
              "Conteúdo com propósito estratégico",
              "Construção gradual de autoridade"
            ],
            note: "",
            image: "/blocos-home-site-q-vende/crescimento-baseado-em-estrutura-consistencia.png",
            reverse: true
          }
        ].map((block) => (
          <div key={block.title} className={`flex flex-col ${block.reverse ? "md:flex-row-reverse" : "md:flex-row"} gap-8 items-center`}>
            <div className="w-full md:w-1/2 space-y-4">
              <div className="text-sm font-semibold text-primary uppercase tracking-wider">{block.title}</div>
              <h3 className="text-3xl md:text-4xl font-display font-bold text-foreground">{block.subtitle}</h3>
              <p className="text-lg text-muted-foreground">{block.description}</p>
              <ul className="list-disc list-inside text-base md:text-lg text-foreground/80 space-y-1">
                {block.bullets.map((item) => (
                  <li key={item}>{item}</li>
                ))}
              </ul>
              {block.note && (
                <p className="text-base md:text-lg text-foreground font-medium">{block.note}</p>
              )}
            </div>
            <div className="w-full md:w-1/2">
              <img
                src={block.image}
                alt={block.title}
                className="w-full h-auto object-contain"
                loading="lazy"
              />
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}
