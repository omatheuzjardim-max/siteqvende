import { useState, useEffect } from "react";
import { Link } from "react-scroll";
import { Link as RouterLink, useLocation } from "wouter";
import { Menu, X, ArrowRight } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [location] = useLocation();
  const isHomePage = location === "/";

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const navLinks = [
    { name: "Processo", to: "work" },
    { name: "Como funciona", to: "how-it-works" },
    { name: "Sobre", to: "about" },
    { name: "Planos", to: "plans" },
    { name: "Blog", href: "/blog" },
  ];

  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50 transition-all duration-300",
        scrolled ? "bg-black/5 backdrop-blur-md border-b border-white/10 py-4 shadow-sm" : "bg-transparent py-6"
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
        <RouterLink href="/">
          <div className="flex items-center gap-2 cursor-pointer group">
            <img src="/logo-criacao-site-e-landing-page.png" alt="Siteqvende" className="h-10 w-auto" />
          </div>
        </RouterLink>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-8">
          {navLinks.map((link) => (
            link.href ? (
              <RouterLink 
                key={link.name} 
                href={link.href}
                className="text-[1.1rem] font-medium text-foreground hover:text-foreground/80 transition-colors cursor-pointer"
              >
                {link.name}
              </RouterLink>
            ) : (
              isHomePage ? (
                <Link
                  key={link.name}
                  to={link.to || ""}
                  smooth={true}
                  duration={500}
                  className="text-[1.1rem] font-medium text-foreground hover:text-foreground/80 transition-colors cursor-pointer"
                >
                  {link.name}
                </Link>
              ) : (
                <RouterLink 
                  key={link.name} 
                  href={`/#${link.to}`}
                  className="text-[1.1rem] font-medium text-foreground hover:text-foreground/80 transition-colors cursor-pointer"
                >
                  {link.name}
                </RouterLink>
              )
            )
          ))}
          <Button 
            asChild
            size="lg"
            className="h-14 px-8 text-lg rounded-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold hover:scale-105 transition-all duration-200"
          >
            <RouterLink href="/avaliar">
              Diagnóstico Grátis
              <ArrowRight className="ml-2 w-5 h-5" />
            </RouterLink>
          </Button>
        </nav>

        {/* Mobile Menu Toggle */}
        <button
          className="md:hidden text-foreground"
          onClick={() => setIsOpen(!isOpen)}
          aria-label="Toggle menu"
        >
          {isOpen ? <X /> : <Menu />}
        </button>
      </div>

      {/* Mobile Nav */}
      {isOpen && (
        <div className="md:hidden absolute top-full left-0 right-0 bg-background/95 backdrop-blur-xl border-b border-border p-4 flex flex-col gap-4 animate-in slide-in-from-top-5">
          {navLinks.map((link) => (
            link.href ? (
              <RouterLink key={link.name} href={link.href}>
                <a 
                  className="text-lg font-medium text-muted-foreground hover:text-foreground py-2"
                  onClick={() => setIsOpen(false)}
                >
                  {link.name}
                </a>
              </RouterLink>
            ) : (
              isHomePage ? (
                <Link
                  key={link.name}
                  to={link.to || ""}
                  smooth={true}
                  duration={500}
                  className="text-lg font-medium text-muted-foreground hover:text-foreground py-2"
                  onClick={() => setIsOpen(false)}
                >
                  {link.name}
                </Link>
              ) : (
                <RouterLink key={link.name} href={`/#${link.to}`}>
                  <a 
                    className="text-lg font-medium text-muted-foreground hover:text-foreground py-2"
                    onClick={() => setIsOpen(false)}
                  >
                    {link.name}
                  </a>
                </RouterLink>
              )
            )
          ))}
          <RouterLink href="/avaliar">
            <Button 
              size="lg"
              className="w-full h-14 text-lg rounded-full bg-primary text-primary-foreground hover:bg-primary/90 font-semibold"
              onClick={() => setIsOpen(false)}
            >
              Diagnóstico Grátis
              <ArrowRight className="ml-2 w-5 h-5" />
            </Button>
          </RouterLink>
        </div>
      )}
    </header>
  );
}
