import { Section } from "@/components/ui/section";
import { Zap, Type, Search, Layout } from "lucide-react";

export function Problem() {
  const benefits = [
    {
      icon: <Layout className="w-6 h-6" />,
      title: "Estrutura profissional",
      description: "Você recebe uma estrutura pensada para conversão, não apenas um site “bonito”."
    },
    {
      icon: <Type className="w-6 h-6" />,
      title: "Copy profissional",
      description: "Textos claros, objetivos e orientados à ação, escritos para gerar contato real."
    },
    {
      icon: <Search className="w-6 h-6" />,
      title: "SEO básico desde o início",
      description: "Configuração técnica essencial para o Google entender, indexar e exibir seu site corretamente."
    },
    {
      icon: <Zap className="w-6 h-6" />,
      title: "Entrega rápida",
      description: "Projeto entregue em até 7 dias, após briefing preenchido e pagamento confirmado."
    }
  ];

  return (
    <Section className="bg-secondary/30">
      <div className="grid md:grid-cols-2 gap-8 lg:gap-12">
        {benefits.map((benefit, i) => (
          <div key={i} className="flex gap-6 group hover:bg-background p-6 rounded-2xl transition-colors border border-transparent hover:border-border">
            <div className="shrink-0 w-12 h-12 rounded-xl bg-muted flex items-center justify-center text-foreground group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
              {benefit.icon}
            </div>
            <div>
              <h3 className="text-xl font-bold mb-2 text-foreground">{benefit.title}</h3>
              <p className="text-muted-foreground leading-relaxed">{benefit.description}</p>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}
