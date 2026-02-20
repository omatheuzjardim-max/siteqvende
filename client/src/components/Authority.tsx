import { Section } from "@/components/ui/section";
import { Star } from "lucide-react";

export function Authority() {
  return (
    <Section id="about">
      <div className="mx-auto bg-gradient-to-b from-secondary to-transparent p-1 rounded-[2rem]">
        <div className="bg-card rounded-[1.9rem] border border-border flex flex-col md:flex-row overflow-hidden">
          <div className="w-full md:w-[400px] shrink-0 relative min-h-[300px] md:min-h-full">
            <img src="/matheus-jardim.png" alt="Matheus Jardim" className="w-full h-full object-cover" />
            <div className="absolute bottom-4 right-4 bg-green-500 w-6 h-6 rounded-full border-4 border-card" title="Online" />
          </div>
            
          <div className="flex-1 p-8 md:p-12 text-center md:text-left">
              <div className="flex items-center justify-center md:justify-start gap-2 mb-2">
                <div className="flex text-yellow-500">
                  <Star className="w-4 h-4 fill-current" />
                  <Star className="w-4 h-4 fill-current" />
                  <Star className="w-4 h-4 fill-current" />
                  <Star className="w-4 h-4 fill-current" />
                  <Star className="w-4 h-4 fill-current" />
                </div>
                <span className="text-sm text-muted-foreground">Especialista Sênior</span>
              </div>
              
              <h2 className="text-4xl md:text-5xl font-display font-bold mb-2">Matheus Jardim</h2>
              <div className="text-xl font-medium text-foreground mb-4">Estrutura Digital & Crescimento Orgânico</div>
              <p className="text-lg text-muted-foreground mb-6">
                Sou Matheus Jardim, especialista em estrutura digital, SEO técnico e geração de oportunidades através de conteúdo estratégico. Há mais de 10 anos atuo em projetos focados não apenas em design, mas em organização, clareza e conversão — criando estruturas que permitem crescimento consistente no Google.
              </p>
              <p className="text-lg text-muted-foreground mb-6">
                Já participei de dezenas de projetos digitais e fui premiado em um concurso internacional promovido pela 99designs. Aqui você fala diretamente com quem diagnostica, estrutura e acompanha o crescimento do seu projeto.
              </p>
              
              <div className="inline-flex flex-col sm:flex-row gap-8 text-sm font-medium text-white/80 p-6 rounded-xl bg-white/5 border border-white/5">
                <div>
                  <div className="text-muted-foreground text-xs uppercase tracking-wider mb-1">Experiência</div>
                  <div className="text-foreground">10+ anos</div>
                </div>
                <div>
                  <div className="text-muted-foreground text-xs uppercase tracking-wider mb-1">Status</div>
                  <div className="text-green-600">Disponível</div>
                </div>
                <div>
                  <div className="text-muted-foreground text-xs uppercase tracking-wider mb-1">Localização</div>
                  <div className="text-foreground">Teresópolis – RJ (atendimento remoto)</div>
                </div>
              </div>
          </div>
        </div>
      </div>
    </Section>
  );
}
