import { Section } from "@/components/ui/section";

export function Testimonials() {
  return (
    <Section className="bg-background">
      <div className="max-w-4xl mx-auto text-center">
        <div className="mb-8 text-6xl text-white/10 font-serif">"</div>
        <h3 className="text-2xl md:text-4xl font-display font-medium leading-tight mb-8">
          Having instant access to design support has been a game changer. Whether we’re delivering an engaging marketing site, or designing complex web apps, these guys take it to the next level.
        </h3>
        <div className="flex items-center justify-center gap-4">
           <div className="w-12 h-12 rounded-full bg-white/10 border border-white/20 overflow-hidden">
             {/* Placeholder for avatar */}
             <div className="w-full h-full bg-gradient-to-tr from-blue-500 to-purple-500 opacity-50" />
           </div>
           <div className="text-left">
             <div className="font-bold text-white">Dave Cumings</div>
             <div className="text-sm text-muted-foreground">CEO - Leadflare</div>
           </div>
        </div>
      </div>
    </Section>
  );
}
