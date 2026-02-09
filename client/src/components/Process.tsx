import { Section } from "@/components/ui/section";

export function Process() {
  const steps = [
    {
      num: "01",
      title: "Subscribe",
      desc: "Choose a plan and sign up. You'll get access to your personal Trello board instantly."
    },
    {
      num: "02",
      title: "Request",
      desc: "Add as many design requests as you'd like to your board. We'll work through them one by one."
    },
    {
      num: "03",
      title: "Revise",
      desc: "We'll deliver designs in 2-3 days on average. Need changes? No problem, revisions are unlimited."
    }
  ];

  return (
    <Section id="process" className="bg-white/[0.02]">
      <h2 className="text-4xl md:text-5xl font-display font-bold mb-16 text-center">How it works</h2>
      
      <div className="grid md:grid-cols-3 gap-8">
        {steps.map((step, i) => (
          <div key={i} className="relative p-8 rounded-3xl border border-white/10 bg-black/50 overflow-hidden group hover:border-white/30 transition-all duration-300">
            <div className="absolute top-0 right-0 p-8 opacity-10 font-display font-bold text-8xl leading-none select-none group-hover:opacity-20 transition-opacity">
              {step.num}
            </div>
            <div className="relative z-10 pt-12">
              <h3 className="text-2xl font-bold mb-4">{step.title}</h3>
              <p className="text-muted-foreground">{step.desc}</p>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}
