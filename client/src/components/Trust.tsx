import { Section } from "@/components/ui/section";

export function Trust() {
  const logos = [
    "Google", "Microsoft", "Spotify", "Amazon", "Netflix", "Adobe", "Shopify"
  ];

  return (
    <div className="w-full bg-background py-10 border-y border-white/5 overflow-hidden">
      <div className="max-w-7xl mx-auto px-4 mb-8 text-center">
        <p className="text-sm font-medium text-muted-foreground uppercase tracking-widest">Loved by Founders at</p>
      </div>
      
      <div className="flex relative overflow-hidden group">
        <div className="flex animate-scroll whitespace-nowrap gap-16 md:gap-32 items-center">
          {[...logos, ...logos, ...logos].map((logo, i) => (
            <span key={i} className="text-2xl font-display font-bold text-white/20 hover:text-white/40 transition-colors cursor-default">
              {logo}
            </span>
          ))}
        </div>
        
        <div className="absolute inset-y-0 left-0 w-20 bg-gradient-to-r from-background to-transparent z-10" />
        <div className="absolute inset-y-0 right-0 w-20 bg-gradient-to-l from-background to-transparent z-10" />
      </div>

      <style jsx>{`
        .animate-scroll {
          animation: scroll 40s linear infinite;
        }
        @keyframes scroll {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
      `}</style>
    </div>
  );
}
