import { useState, useEffect } from "react";
import { Link } from "react-scroll";
import { Menu, X, Ghost } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";

export function Navbar() {
  const [isOpen, setIsOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const handleScroll = () => {
      setScrolled(window.scrollY > 50);
    };
    window.addEventListener("scroll", handleScroll);
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const navLinks = [
    { name: "Process", to: "process" },
    { name: "Work", to: "work" },
    { name: "About", to: "about" },
    { name: "Plans", to: "plans" },
  ];

  return (
    <header
      className={cn(
        "fixed top-0 left-0 right-0 z-50 transition-all duration-300",
        scrolled ? "bg-background/80 backdrop-blur-md border-b border-white/5 py-4" : "bg-transparent py-6"
      )}
    >
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 flex items-center justify-between">
        <Link to="hero" smooth={true} duration={500} className="flex items-center gap-2 cursor-pointer group">
          <div className="bg-white text-black p-1.5 rounded-lg group-hover:bg-white/90 transition-colors">
            <Ghost className="w-5 h-5" />
          </div>
          <span className="font-display font-bold text-xl tracking-tight">GhostDesigner</span>
        </Link>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-8">
          {navLinks.map((link) => (
            <Link
              key={link.name}
              to={link.to}
              smooth={true}
              duration={500}
              className="text-sm font-medium text-muted-foreground hover:text-white transition-colors cursor-pointer"
            >
              {link.name}
            </Link>
          ))}
          <Button 
            className="bg-white text-black hover:bg-white/90 font-semibold"
            onClick={() => document.getElementById("plans")?.scrollIntoView({ behavior: "smooth" })}
          >
            Start today
          </Button>
        </nav>

        {/* Mobile Menu Toggle */}
        <button
          className="md:hidden text-white"
          onClick={() => setIsOpen(!isOpen)}
          aria-label="Toggle menu"
        >
          {isOpen ? <X /> : <Menu />}
        </button>
      </div>

      {/* Mobile Nav */}
      {isOpen && (
        <div className="md:hidden absolute top-full left-0 right-0 bg-black/95 backdrop-blur-xl border-b border-white/10 p-4 flex flex-col gap-4 animate-in slide-in-from-top-5">
          {navLinks.map((link) => (
            <Link
              key={link.name}
              to={link.to}
              smooth={true}
              duration={500}
              className="text-lg font-medium text-muted-foreground hover:text-white py-2"
              onClick={() => setIsOpen(false)}
            >
              {link.name}
            </Link>
          ))}
          <Button 
            className="w-full bg-white text-black hover:bg-white/90"
            onClick={() => {
              setIsOpen(false);
              document.getElementById("plans")?.scrollIntoView({ behavior: "smooth" });
            }}
          >
            Start today
          </Button>
        </div>
      )}
    </header>
  );
}
