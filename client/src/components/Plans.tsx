import { Section } from "@/components/ui/section";
import { Button } from "@/components/ui/button";
import { Check } from "lucide-react";

export function Plans() {
  const plans = [
    {
      name: "Single Design Request",
      price: "£999",
      period: "One off payment",
      features: [
        "Experienced senior designer",
        "1 design request",
        "2 revisions",
        "3 day turn around",
        "25% off your first month with a dedicated designer"
      ],
      cta: "Submit a request",
      variant: "outline"
    },
    {
      name: "Dedicated Designer",
      price: "£2,499/m",
      period: "Pause or cancel anytime",
      featured: true,
      features: [
        "Dedicated senior designer",
        "On hand Monday to Friday",
        "2-3 day turn around",
        "Weekly check-in",
        "Kanban for easy project tracking",
        "One active project at a time"
      ],
      cta: "Start today",
      variant: "default"
    },
    {
      name: "Dedicated Designer +",
      price: "£2,999/m",
      period: "Pause or cancel anytime",
      features: [
        "Dedicated senior designer",
        "On hand Monday to Friday",
        "2-3 day turn around",
        "Weekly check-in",
        "Kanban for easy project tracking",
        "One active project at a time",
        "Webflow development"
      ],
      cta: "Start today",
      variant: "outline"
    }
  ];

  return (
    <Section id="plans" darker>
      <div className="text-center mb-16">
        <h2 className="text-4xl md:text-5xl font-display font-bold mb-4">Simple, transparent pricing</h2>
        <p className="text-xl text-muted-foreground">No hidden fees. No contracts. Cancel anytime.</p>
      </div>

      <div className="grid lg:grid-cols-3 gap-8 max-w-6xl mx-auto">
        {plans.map((plan, i) => (
          <div 
            key={i} 
            className={`
              relative p-8 rounded-3xl border flex flex-col
              ${plan.featured 
                ? "bg-white text-black border-white ring-4 ring-white/20" 
                : "bg-white/[0.03] text-white border-white/10 hover:border-white/20 transition-colors"
              }
            `}
          >
            {plan.featured && (
              <div className="absolute -top-4 left-1/2 -translate-x-1/2 px-4 py-1 bg-gradient-to-r from-purple-500 to-blue-500 text-white text-xs font-bold uppercase tracking-widest rounded-full">
                Most Popular
              </div>
            )}
            
            <div className="mb-8">
              <h3 className={`font-bold text-xl mb-2 ${plan.featured ? "text-black" : "text-white"}`}>{plan.name}</h3>
              <div className="flex items-baseline gap-1">
                <span className="text-4xl font-display font-bold">{plan.price}</span>
                <span className={`text-sm ${plan.featured ? "text-black/60" : "text-muted-foreground"}`}>{plan.period}</span>
              </div>
            </div>

            <div className="flex-1 mb-8 space-y-4">
              {plan.features.map((feature, j) => (
                <div key={j} className="flex items-start gap-3 text-sm">
                  <Check className={`w-5 h-5 shrink-0 ${plan.featured ? "text-black" : "text-white"}`} />
                  <span className={plan.featured ? "text-black/80" : "text-muted-foreground"}>{feature}</span>
                </div>
              ))}
            </div>

            <Button 
              size="lg"
              className={`w-full rounded-xl font-semibold ${
                plan.featured 
                  ? "bg-black text-white hover:bg-black/80" 
                  : "bg-white text-black hover:bg-white/90"
              }`}
            >
              {plan.cta}
            </Button>
          </div>
        ))}
      </div>
      
      <div className="mt-12 text-center">
        <p className="text-muted-foreground text-sm">All prices include VAT where applicable.</p>
      </div>
    </Section>
  );
}
