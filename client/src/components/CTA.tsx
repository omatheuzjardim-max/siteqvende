import { Section } from "@/components/ui/section";
import { Button } from "@/components/ui/button";

export function CTA() {
  return (
    <Section className="overflow-hidden bg-background">
       <div className="max-w-6xl mx-auto">
         <div className="bg-primary text-primary-foreground rounded-[3rem] p-12 md:p-24 text-center relative overflow-hidden shadow-2xl">
           <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_top_right,rgba(255,255,255,0.1)_0%,rgba(255,255,255,0)_60%)] pointer-events-none" />
           
           <div className="relative z-10 max-w-3xl mx-auto">
             <h2 className="text-4xl md:text-6xl font-display font-bold mb-8 leading-tight">
               Pronto para ter um site que realmente ajude o seu negócio a gerar contatos?
             </h2>
             <p className="text-xl md:text-2xl text-primary-foreground/80 mb-12">
               Sem promessas vazias. <br/>
               Sem complicação. <br/>
               Sem enrolação.
             </p>
             <Button 
               size="lg" 
               className="h-16 px-10 text-xl rounded-full bg-background text-foreground hover:bg-background/90 hover:scale-105 transition-all font-bold"
               onClick={() => document.getElementById("plans")?.scrollIntoView({ behavior: "smooth" })}
             >
               Começar hoje
             </Button>
           </div>
         </div>

         <div className="text-center mt-20 md:mt-32">
            <h2 className="text-4xl md:text-7xl font-display font-bold leading-tight max-w-5xl mx-auto text-foreground">
              Estrutura para vender, <br className="hidden md:block" /> 
              não apenas design.
            </h2>
         </div>
       </div>
    </Section>
  );
}
