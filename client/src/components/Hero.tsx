import { motion } from "framer-motion";
import { ArrowRight, Gift } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/ui/section";

export function Hero() {
  const tags = [
    "Site + Blog",
    "Domínio grátis",
    "Servidor grátis"
  ];

  return (
    <Section id="hero" className="pt-28 md:pt-48 pb-5 flex flex-col items-center justify-center noise-bg overflow-hidden">
      <div className="text-center mx-auto space-y-4 w-full">
        {/* Mobile Marquee */}
        <div className="md:hidden w-full overflow-hidden mb-6">
          <div className="flex animate-marquee gap-2">
            {[...tags, ...tags, ...tags, ...tags].map((tag, i) => (
              <span key={i} className="flex items-center gap-2 px-4 py-1.5 rounded-full border border-border bg-secondary/50 text-sm font-medium text-foreground backdrop-blur-sm whitespace-nowrap">
                <Gift className="w-4 h-4 text-primary" />
                {tag}
              </span>
            ))}
          </div>
        </div>

        {/* Desktop Static */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5 }}
          className="hidden md:flex flex-wrap items-center justify-center gap-2 mb-2"
        >
          {tags.map((tag, i) => (
            <span key={i} className="flex items-center gap-2 px-4 py-1.5 rounded-full border border-border bg-secondary/50 text-sm font-medium text-foreground backdrop-blur-sm">
              <Gift className="w-4 h-4 text-primary" />
              {tag}
            </span>
          ))}
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.1 }}
          className="text-5xl md:text-7xl lg:text-8xl font-display font-bold leading-[0.9] tracking-tight"
        >
          <span className="text-gradient">Criamos seu SITE, com SEO e BLOG para aparecer no google sem pagar tráfego</span>
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.2 }}
          className="text-lg md:text-xl text-muted-foreground max-w-2xl mx-auto leading-relaxed"
        >
          Criamos site institucional com BLOG estruturado, produção recorrente de conteúdo e otimização técnica para que seu negócio apareça no Google e gere contatos de forma consistente.
        </motion.p>
      </div>
    </Section>
  );
}
