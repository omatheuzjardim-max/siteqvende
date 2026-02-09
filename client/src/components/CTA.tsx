import { Section } from "@/components/ui/section";
import { Button } from "@/components/ui/button";

export function CTA() {
  return (
    <Section className="py-32 overflow-hidden">
       <div className="max-w-6xl mx-auto">
         <div className="bg-white text-black rounded-[3rem] p-12 md:p-24 text-center relative overflow-hidden mb-24">
           <div className="absolute top-0 left-0 w-full h-full bg-[radial-gradient(circle_at_top_right,rgba(0,0,0,0.1)_0%,rgba(0,0,0,0)_60%)] pointer-events-none" />
           
           <div className="relative z-10 max-w-3xl mx-auto">
             <h2 className="text-4xl md:text-6xl font-display font-bold mb-8 leading-tight">
               Say hello to your new <br/> senior designer
             </h2>
             <p className="text-xl md:text-2xl text-black/70 mb-12">
               All the benefits of hiring in-house, without the long term commitment.
             </p>
             <Button 
               size="lg" 
               className="h-16 px-10 text-xl rounded-full bg-black text-white hover:bg-black/80 hover:scale-105 transition-all"
               onClick={() => document.getElementById("plans")?.scrollIntoView({ behavior: "smooth" })}
             >
               Get started today
             </Button>
           </div>
         </div>

         <div className="text-center">
            <h2 className="text-4xl md:text-7xl font-display font-bold leading-tight max-w-5xl mx-auto">
              No salaries. No recruiters. <br className="hidden md:block" /> 
              No vetting CVs. No interviewing. <br className="hidden md:block" /> 
              No HR hoops. No worries.
            </h2>
         </div>
       </div>
    </Section>
  );
}
