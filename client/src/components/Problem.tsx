import { Section } from "@/components/ui/section";
import { Check, Clock, DollarSign, User } from "lucide-react";

export function Problem() {
  const benefits = [
    {
      icon: <User className="w-6 h-6" />,
      title: "Dedicated Senior Designer",
      description: "With 12+ years experience, you'll work with the same senior designer on every project. No handing off work to junior designers here."
    },
    {
      icon: <DollarSign className="w-6 h-6" />,
      title: "Fixed monthly fee",
      description: "Bye bye sky-high salaries. Add a senior designer to your team for a fixed monthly fee that fits your budget."
    },
    {
      icon: <Clock className="w-6 h-6" />,
      title: "Pause anytime",
      description: "Short of work this month? Pop your designer on hold and bank the remaining days for future use. They never expire."
    },
    {
      icon: <Check className="w-6 h-6" />,
      title: "Instant access",
      description: "You'll be paired with your designer and ready to get started in minutes. No need to sift through CVs or host interviews."
    }
  ];

  return (
    <Section className="bg-white/[0.02]">
      <div className="mb-16">
        <h2 className="text-4xl md:text-5xl font-display font-bold mb-6">Ready when you are</h2>
        <p className="text-xl text-muted-foreground max-w-2xl">
          The instant access alternative to hiring an in-house designer. Scale up or down as you need.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-8 lg:gap-12">
        {benefits.map((benefit, i) => (
          <div key={i} className="flex gap-6 group hover:bg-white/[0.02] p-6 rounded-2xl transition-colors border border-transparent hover:border-white/5">
            <div className="shrink-0 w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center text-white group-hover:bg-white group-hover:text-black transition-colors">
              {benefit.icon}
            </div>
            <div>
              <h3 className="text-xl font-bold mb-2 text-white">{benefit.title}</h3>
              <p className="text-muted-foreground leading-relaxed">{benefit.description}</p>
            </div>
          </div>
        ))}
      </div>
    </Section>
  );
}
