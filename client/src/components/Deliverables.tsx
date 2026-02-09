import { Section } from "@/components/ui/section";

export function Deliverables() {
  const services = [
    "Websites", "Landing pages", "Logos & branding", "UI design", 
    "Design systems", "Pitch decks", "Brochures", "Email graphics", 
    "Social media graphics", "Business cards", "Packaging", "+ more"
  ];

  return (
    <Section id="work" className="noise-bg">
      <div className="grid lg:grid-cols-2 gap-16 items-center">
        <div>
          <h2 className="text-4xl md:text-5xl font-display font-bold mb-8 leading-tight">
            Your all-in-one <br />
            <span className="text-gradient">design pro</span>
          </h2>
          <div className="grid grid-cols-2 gap-4">
            {services.map((service, i) => (
              <div 
                key={i} 
                className="group p-4 border border-white/10 rounded-xl bg-white/[0.02] hover:bg-white/[0.08] hover:border-white/20 transition-all flex items-center cursor-default"
              >
                <div className="w-2 h-2 rounded-full bg-white/30 group-hover:bg-white/70 transition-colors mr-3" />
                <span className="font-medium text-white/90">{service}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="relative">
          {/* Abstract visual representation of work */}
          <div className="aspect-square rounded-3xl overflow-hidden relative border border-white/10 bg-white/5 p-8 grid grid-cols-2 gap-4">
             <div className="bg-gradient-to-br from-purple-500/20 to-blue-500/20 rounded-2xl border border-white/5 w-full h-full transform translate-y-8" />
             <div className="bg-gradient-to-bl from-pink-500/20 to-orange-500/20 rounded-2xl border border-white/5 w-full h-full transform -translate-y-4" />
             <div className="bg-gradient-to-tr from-green-500/20 to-teal-500/20 rounded-2xl border border-white/5 w-full h-full transform translate-y-4" />
             <div className="bg-gradient-to-tl from-indigo-500/20 to-purple-500/20 rounded-2xl border border-white/5 w-full h-full transform -translate-y-8" />
             
             <div className="absolute inset-0 bg-gradient-to-t from-background via-transparent to-transparent opacity-50" />
          </div>
        </div>
      </div>
    </Section>
  );
}
