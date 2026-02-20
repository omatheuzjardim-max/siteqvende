import { Section } from "@/components/ui/section";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";

export function FAQ() {
  const faqs = [
    {
      question: "Qual a diferença entre os planos Base, Crescimento e Autoridade?",
      answer: "Os três planos partem do mesmo princípio: criar uma estrutura técnica preparada para indexação no Google. O Plano Base organiza o essencial para começar a gerar sinais orgânicos. O Plano Crescimento adiciona uma cadência maior de conteúdos para ganhar tração. Já o Plano Autoridade aprofunda por temas (clusters) e consolida sua presença em torno dos assuntos principais do seu negócio."
    },
    {
      question: "Como funciona o pagamento e o cancelamento?",
      answer: "Os planos são mensais, sem contrato amarrado. Você inicia o plano, acompanha o trabalho mês a mês e pode cancelar a qualquer momento se não fizer mais sentido continuar. Risco zero: não há multa de fidelidade, apenas a cobrança proporcional ao período já trabalhado."
    },
    {
      question: "O que exatamente está incluso na estrutura?",
      answer: "Trabalhamos na base técnica e estratégica: site organizado, headings estruturados, slugs limpos, sitemap, integração com Google Search Console e schema essencial. Nos planos superiores, organizamos os conteúdos em clusters por tema, com interlink pensado para o Google entender melhor o contexto do seu negócio."
    },
    {
      question: "Em quanto tempo começo a ver resultado orgânico?",
      answer: "Estrutura e indexação acontecem logo no início do trabalho. Já o crescimento orgânico é construído ao longo de meses, conforme o Google rastreia, entende e passa a exibir seus conteúdos. Não fazemos promessa irreal de resultado imediato: trabalhamos para gerar consistência e crescimento sustentável."
    },
    {
      question: "Eu preciso escrever os textos do site e do blog?",
      answer: "Não. A criação dos conteúdos faz parte do trabalho. Usamos o diagnóstico, seu briefing e as intenções de busca mais relevantes para montar textos claros, organizados e preparados para SEO. Você pode revisar e ajustar a comunicação, mas não começa do zero."
    },
    {
      question: "Já tenho site. Preciso refazer tudo do zero?",
      answer: "Nem sempre. Primeiro fazemos um diagnóstico da sua estrutura atual. Quando possível, ajustamos o que já existe (títulos, headings, URLs, interlinks). Se o site estiver muito travado tecnicamente ou confuso para o usuário e para o Google, recomendamos uma nova estrutura, mas sempre com base no que você já tem hoje."
    },
    {
      question: "Preciso investir em anúncios para ter resultado?",
      answer: "Não é obrigatório. O foco aqui é estruturar sua presença para crescer organicamente, com site e conteúdos preparados para o Google. Tráfego pago pode acelerar resultados, mas é um complemento e não substitui uma base bem feita. Se você já investe em anúncios, a estrutura ajuda a aproveitar melhor cada clique."
    },
    {
      question: "O que eu preciso enviar para começar?",
      answer: "Você precisa compartilhar o site atual (se tiver), informações sobre o seu negócio, serviços, público e região de atendimento. A partir disso, fazemos o diagnóstico, definimos prioridades e iniciamos o trabalho de estrutura e conteúdo conforme o plano contratado."
    }
  ];

  return (
    <Section id="faq" className="bg-background pb-0 md:pb-0">
      <div className="max-w-3xl mx-auto">
        <h2 className="text-4xl md:text-5xl font-display font-bold mb-12 text-center text-foreground">Perguntas frequentes</h2>
        <Accordion type="single" collapsible className="w-full">
          {faqs.map((faq, i) => (
            <AccordionItem key={i} value={`item-${i}`} className="border-border">
              <AccordionTrigger className="text-left text-xl hover:no-underline text-foreground hover:text-primary transition-colors">
                {faq.question}
              </AccordionTrigger>
              <AccordionContent className="text-muted-foreground text-lg leading-relaxed">
                {faq.answer}
              </AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </div>
    </Section>
  );
}
