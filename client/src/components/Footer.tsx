import { useState } from "react";
import { Link } from "wouter";
import { useSubscribeNewsletter } from "@/hooks/use-contact";
import { Ghost, Twitter, Instagram, Linkedin, Github } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

export function Footer() {
  const [email, setEmail] = useState("");
  const subscribe = useSubscribeNewsletter();

  const handleSubscribe = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email) return;
    
    subscribe.mutate({ email }, {
      onSuccess: () => setEmail("")
    });
  };

  return (
    <footer className="bg-background border-t border-border pt-20 pb-10 px-4">
      <div className="max-w-7xl mx-auto">
        <div className="grid md:grid-cols-4 gap-12 mb-16">
          <div className="col-span-1 md:col-span-2">
            <div className="flex items-center gap-2 mb-6">
              <img src="/logo-criacao-site-e-landing-page.png" alt="Siteqvende" className="h-10 w-auto" />
            </div>
            <p className="text-foreground max-w-sm mb-8">
              Estruturas digitais focadas em conversão e clareza.
            </p>
          </div>

          <div>
            <h4 className="font-bold mb-6 text-foreground text-[1.1rem]">Mapa do site</h4>
            <ul className="space-y-4 text-foreground text-[1.1rem]">
              <li>
                <Link href="/#hero" className="hover:text-primary transition-colors">
                  Início
                </Link>
              </li>
              <li>
                <Link href="/#work" className="hover:text-primary transition-colors">
                  Processo
                </Link>
              </li>
              <li>
                <Link href="/#plans" className="hover:text-primary transition-colors">
                  Planos
                </Link>
              </li>
              <li>
                <Link href="/#about" className="hover:text-primary transition-colors">
                  Sobre
                </Link>
              </li>
              <li>
                <Link href="/blog" className="hover:text-primary transition-colors">
                  Blog
                </Link>
              </li>
            </ul>
          </div>

          <div>
             <h4 className="font-bold mb-6 text-foreground text-[1.1rem]">Contato</h4>
             <ul className="space-y-4 text-foreground text-[1.1rem]">
              <li><a href="https://wa.me/5521992393713" target="_blank" rel="noopener noreferrer" className="hover:text-primary transition-colors">Atendimento via WhatsApp</a></li>
            </ul>
          </div>
        </div>

        <div className="border-t border-border pt-8 flex flex-col md:flex-row justify-between items-center gap-4 text-[1.1rem] text-foreground">
          <div className="flex flex-col md:flex-row gap-4 items-center">
            <p>© 2026 Siteqvende — Todos os direitos reservados</p>
            <p>CNPJ: 17.149.376/0001-65</p>
          </div>
          <div className="flex gap-6">
            <Link href="/privacy-policy" className="hover:text-primary transition-colors">
              Política de Privacidade
            </Link>
            <Link href="/terms-of-service" className="hover:text-primary transition-colors">
              Termos de Serviço
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}
