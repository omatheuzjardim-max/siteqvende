import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Star } from "lucide-react";

export function Testimonials() {
  const testimonialsTop = [
    {
      name: "Mariana Alves",
      role: "CEO – Clínica Vida & Saúde",
      content: "“Antes eu dependia quase totalmente de indicação e tráfego pago. Hoje tenho uma estrutura que está sendo indexada corretamente e começando a gerar buscas orgânicas. O mais importante é que sei exatamente o que está sendo feito todo mês.”",
      initials: "MA",
      image: "Mariana Alves.jpg"
    },
    {
      name: "Lucas Moreira",
      role: "Proprietário – AutoTech Serviços Automotivos",
      content: "“O diagnóstico deixou claro onde eu estava errando. Corrigimos estrutura, organizamos o blog por temas e comecei a aparecer para buscas que eu nem imaginava. Não é mágica, é organização.”",
      initials: "LM",
      image: "Lucas Moreira.jpg"
    },
    {
      name: "Beatriz Costa",
      role: "Fundadora – Estúdio Beleza Pura",
      content: "“O que me deu segurança foi o relatório mensal. Consigo ver páginas indexadas, termos aparecendo e evolução real. Não é promessa vazia — é acompanhamento.”",
      initials: "BC",
      image: "Beatriz Costa.jpg"
    }
  ];

  const testimonialsBottom = [
    {
      name: "André Ribeiro",
      role: "Sócio – Prime Consultoria Financeira",
      content: "“A estrutura em cluster mudou completamente a forma como o site conversa com o Google. Hoje temos conteúdos conectados e estratégicos, não posts soltos.”",
      initials: "AR",
      image: "André Ribeiro.jpg"
    },
    {
      name: "Juliana Martins",
      role: "Fundadora – JM Psicologia & Desenvolvimento",
      content: "“Eu já tinha site, mas ele não crescia. Com os ajustes técnicos, organização de conteúdo e estratégia por intenção de busca, finalmente comecei a ganhar consistência.”",
      initials: "JM",
      image: "Juliana Martins.jpg"
    },
    {
      name: "Rafael Pinto",
      role: "Diretor – ConstruMais Reformas",
      content: "“Não queria refazer tudo do zero sem entender o que estava errado. O diagnóstico mostrou os bloqueios, o plano corrigiu a base e agora o crescimento é previsível. É construção de médio prazo, mas é sólida.”",
      initials: "RP",
      image: "Rafael Pinto.jpg"
    }
  ];

  return (
    <section className="bg-background overflow-hidden py-20 md:py-32 pb-0 md:pb-0">
      <div className="container mx-auto px-4 mb-12">
        <div className="text-center mb-12">
          <h2 className="text-4xl md:text-5xl font-bold font-display mb-4">
            O que nossos clientes estão construindo
          </h2>
          <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
            Empresas que decidiram estruturar o crescimento, não depender apenas de anúncios.
          </p>
        </div>
      </div>
      
      <div className="space-y-8 w-full">
        {/* Top Row - Scroll Right */}
        <div className="flex relative overflow-hidden group">
          <div className="flex animate-scroll-reverse whitespace-nowrap gap-6 items-stretch">
            {[...testimonialsTop, ...testimonialsTop, ...testimonialsTop].map((testimonial, index) => (
              <div key={index} className="flex-shrink-0 w-[350px] md:w-[400px]">
                <Card className="h-full bg-card border-border/50 hover:border-primary/50 transition-colors flex flex-col whitespace-normal">
                  <CardHeader className="flex flex-row items-center gap-4 pb-2">
                    <Avatar className="h-12 w-12 border border-primary/10">
                      <AvatarImage src={`/testemunhos-img/${testimonial.image}`} alt={testimonial.name} />
                      <AvatarFallback className="bg-primary/10 text-primary font-semibold">{testimonial.initials}</AvatarFallback>
                    </Avatar>
                    <div className="flex flex-col">
                      <h4 className="font-semibold text-base">{testimonial.name}</h4>
                      <p className="text-sm text-muted-foreground">{testimonial.role}</p>
                    </div>
                  </CardHeader>
                  <CardContent className="flex-1">
                    <div className="flex gap-0.5 mb-3">
                      {[...Array(5)].map((_, i) => (
                        <Star key={i} className="w-4 h-4 fill-primary text-primary" />
                      ))}
                    </div>
                    <p className="text-muted-foreground text-base leading-relaxed italic">
                      {testimonial.content}
                    </p>
                  </CardContent>
                </Card>
              </div>
            ))}
          </div>
        </div>

        {/* Bottom Row - Scroll Left */}
        <div className="flex relative overflow-hidden group">
          <div className="flex animate-scroll whitespace-nowrap gap-6 items-stretch">
            {[...testimonialsBottom, ...testimonialsBottom, ...testimonialsBottom].map((testimonial, index) => (
              <div key={index} className="flex-shrink-0 w-[350px] md:w-[400px]">
                <Card className="h-full bg-card border-border/50 hover:border-primary/50 transition-colors flex flex-col whitespace-normal">
                  <CardHeader className="flex flex-row items-center gap-4 pb-2">
                    <Avatar className="h-12 w-12 border border-primary/10">
                      <AvatarImage src={`/testemunhos-img/${testimonial.image}`} alt={testimonial.name} />
                      <AvatarFallback className="bg-primary/10 text-primary font-semibold">{testimonial.initials}</AvatarFallback>
                    </Avatar>
                    <div className="flex flex-col">
                      <h4 className="font-semibold text-base">{testimonial.name}</h4>
                      <p className="text-sm text-muted-foreground">{testimonial.role}</p>
                    </div>
                  </CardHeader>
                  <CardContent className="flex-1">
                    <div className="flex gap-0.5 mb-3">
                      {[...Array(5)].map((_, i) => (
                        <Star key={i} className="w-4 h-4 fill-primary text-primary" />
                      ))}
                    </div>
                    <p className="text-muted-foreground text-base leading-relaxed italic">
                      {testimonial.content}
                    </p>
                  </CardContent>
                </Card>
              </div>
            ))}
          </div>
        </div>
      </div>

      <style>{`
        .animate-scroll {
          animation: scroll 80s linear infinite;
        }
        .animate-scroll-reverse {
          animation: scroll-reverse 80s linear infinite;
        }
        @keyframes scroll {
          0% { transform: translateX(0); }
          100% { transform: translateX(-33.33%); }
        }
        @keyframes scroll-reverse {
          0% { transform: translateX(-33.33%); }
          100% { transform: translateX(0); }
        }
      `}</style>
    </section>
  );
}
