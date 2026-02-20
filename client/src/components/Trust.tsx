import { Section } from "@/components/ui/section";
import { Button } from "@/components/ui/button";
import { ArrowRight } from "lucide-react";

export function Trust() {
  const logos = [
    "logo-cliente-a-profissional.png",
    "logo-cliente-acores-turismo.png",
    "logo-cliente-arte-da-floresta.png",
    "logo-cliente-atacadao-das-baterias.png",
    "logo-cliente-be-more.png",
    "logo-cliente-bet-vera.png",
    "logo-cliente-danx.png",
    "logo-cliente-dealer.png",
    "logo-cliente-dra-ana-tuleski.png",
    "logo-cliente-espaco-diamond.png",
    "logo-cliente-gambsoft.png",
    "logo-cliente-grupo-efraim.png",
    "logo-cliente-grupo-mantiqueira.png",
    "logo-cliente-levimune.png",
    "logo-cliente-meu-cert.png",
    "logo-cliente-mig-bank.png",
    "logo-cliente-nutrends.png",
    "logo-cliente-og-piscinas.png",
    "logo-cliente-rosangela-casseano.png",
    "logo-cliente-soft2win.png",
    "logo-cliente-somma-inovacao.png",
    "logo-cliente-tosta-e-carvalho-piscinas.png"
  ];

  const portfolioRow1 = [
    "criar-site-agencia-de-site (1).jpg",
    "criar-site-agencia-de-site (2).jpg",
    "criar-site-agencia-de-site (3).jpg",
    "criar-site-agencia-de-site (4).jpg",
  ];

  const portfolioRow2 = [
    "criar-site-agencia-de-site (5).jpg",
    "criar-site-agencia-de-site (6).jpg",
    "criar-site-agencia-de-site (7).jpg",
    "criar-site-agencia-de-site (8).jpg",
  ];

  const logosRow1 = logos.slice(0, Math.ceil(logos.length / 2));
  const logosRow2 = logos.slice(Math.ceil(logos.length / 2));

  return (
    <div className="w-full bg-transparent pt-0 pb-10 overflow-hidden">
      
      <div className="flex flex-col gap-8 md:gap-12 mb-12 w-full">
        {/* Logos Row 1 */}
        <div className="flex justify-center w-full overflow-hidden">
          <div className="flex items-center gap-8 md:gap-12 shrink-0">
            {logosRow1.map((logo, i) => (
              <img 
                key={i} 
                src={`/carrossel-de-logos/${logo}`} 
                alt="Logo Cliente" 
                className="h-8 w-auto object-contain mix-blend-multiply hover:scale-110 transition-all duration-300"
              />
            ))}
          </div>
        </div>

        {/* Logos Row 2 */}
        <div className="flex justify-center w-full overflow-hidden">
          <div className="flex items-center gap-8 md:gap-12 shrink-0">
            {logosRow2.map((logo, i) => (
              <img 
                key={i} 
                src={`/carrossel-de-logos/${logo}`} 
                alt="Logo Cliente" 
                className="h-8 w-auto object-contain mix-blend-multiply hover:scale-110 transition-all duration-300"
              />
            ))}
          </div>
        </div>
      </div>

      <div className="w-full space-y-8 mb-12">
        {/* Row 1 - Left Scroll */}
        <div className="flex relative overflow-hidden group">
          <div className="flex animate-scroll whitespace-nowrap gap-8 items-center">
            {[...portfolioRow1, ...portfolioRow1, ...portfolioRow1].map((img, i) => (
              <div key={i} className="flex-shrink-0 w-[280px] h-[170px] md:w-[560px] md:h-[340px] rounded-lg overflow-hidden shadow-lg border border-border/50">
                <img 
                  src={`/carrossel-portfolio/${img}`} 
                  alt="Portfolio Site" 
                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                />
              </div>
            ))}
          </div>
        </div>

        {/* Row 2 - Right Scroll */}
        <div className="flex relative overflow-hidden group">
          <div className="flex animate-scroll-reverse whitespace-nowrap gap-8 items-center">
            {[...portfolioRow2, ...portfolioRow2, ...portfolioRow2].map((img, i) => (
              <div key={i} className="flex-shrink-0 w-[280px] h-[170px] md:w-[560px] md:h-[340px] rounded-lg overflow-hidden shadow-lg border border-border/50">
                <img 
                  src={`/carrossel-portfolio/${img}`} 
                  alt="Portfolio Site" 
                  className="w-full h-full object-cover hover:scale-105 transition-transform duration-500"
                />
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="max-w-4xl mx-auto px-4 text-center">
        <div className="flex flex-col sm:flex-row items-center justify-center gap-4">
          <Button 
            size="lg" 
            className="h-14 px-8 text-lg rounded-full bg-primary text-primary-foreground hover:bg-primary/90 hover:scale-105 transition-all duration-200"
            onClick={() => document.getElementById("plans")?.scrollIntoView({ behavior: "smooth" })}
          >
            Começar agora
            <ArrowRight className="ml-2 w-5 h-5" />
          </Button>
          <Button 
            variant="outline" 
            size="lg" 
            className="h-14 px-8 text-lg rounded-full border-border hover:bg-secondary"
            onClick={() => document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" })}
          >
            Ver como funciona
          </Button>
        </div>
      </div>

      <style>{`
        .animate-scroll {
          animation: scroll 80s linear infinite;
        }
        .animate-scroll-reverse {
          animation: scroll-reverse 80s linear infinite;
        }
        @keyframes scroll {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        @keyframes scroll-reverse {
          0% { transform: translateX(-50%); }
          100% { transform: translateX(0); }
        }
      `}</style>
    </div>
  );
}
