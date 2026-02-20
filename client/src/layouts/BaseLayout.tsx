import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { ReactNode } from "react";
import { Helmet } from "react-helmet-async";
import { useLocation } from "wouter";

interface BaseLayoutProps {
  children: ReactNode;
}

export function BaseLayout({ children }: BaseLayoutProps) {
  const [location] = useLocation();
  const baseUrl = (import.meta.env.VITE_PUBLIC_BASE_URL as string) || window.location.origin;
  const canonicalUrl = `${baseUrl}${location === '/' ? '' : location}`;

  return (
    <div className="min-h-screen bg-background text-foreground font-sans selection:bg-primary/20 selection:text-primary">
      <Helmet>
        <html lang="pt-BR" />
          <title>Siteqvende | Criação de Sites e Landing Pages de Alta Conversão</title>
          <meta name="description" content="Especialistas em criação de sites, landing pages e blogs otimizados para vendas. Tenha uma estrutura digital profissional que converte visitantes em clientes." />
          <meta name="keywords" content="criação de sites, landing page, site institucional, desenvolvimento web, seo, tráfego pago, marketing digital" />
          <link rel="canonical" href={canonicalUrl} />
          
          {/* Open Graph / Facebook */}
          <meta property="og:type" content="website" />
          <meta property="og:url" content={canonicalUrl} />
          <meta property="og:title" content="Siteqvende | Estruturas digitais que vendem" />
          <meta property="og:description" content="Transforme visitantes em clientes com um site profissional, rápido e otimizado para o Google. Comece hoje sua presença digital." />
          <meta property="og:image" content="https://siteqvende.com.br/cartao-siteqvende.jpg" />

          {/* Twitter */}
          <meta property="twitter:card" content="summary_large_image" />
          <meta property="twitter:url" content={canonicalUrl} />
          <meta property="twitter:title" content="Siteqvende | Estruturas digitais que vendem" />
          <meta property="twitter:description" content="Transforme visitantes em clientes com um site profissional, rápido e otimizado para o Google." />
          <meta property="twitter:image" content="https://siteqvende.com.br/cartao-siteqvende.jpg" />

          <meta name="theme-color" content="#ffffff" />
          
          <script type="application/ld+json">
            {JSON.stringify({
              "@context": "https://schema.org",
              "@type": "ProfessionalService",
              "name": "Siteqvende",
              "url": baseUrl,
              "logo": `${baseUrl}/logo-criacao-site-e-landing-page.png`,
              "image": `${baseUrl}/logo-criacao-site-e-landing-page.png`,
              "description": "Criação de landing pages e sites institucionais com copy profissional e foco em conversão.",
              "priceRange": "R$ 499 - R$ 1200",
              "address": {
                "@type": "PostalAddress",
                "addressLocality": "Teresópolis",
                "addressRegion": "RJ",
                "addressCountry": "BR"
              },
              "telephone": "+5521992393713",
              "areaServed": "Brasil",
              "openingHoursSpecification": {
                "@type": "OpeningHoursSpecification",
                "dayOfWeek": [
                  "Monday",
                  "Tuesday",
                  "Wednesday",
                  "Thursday",
                  "Friday"
                ],
                "opens": "09:00",
                "closes": "18:00"
              }
            })}
          </script>
          <script type="application/ld+json">
            {JSON.stringify({
              "@context": "https://schema.org",
              "@type": "WebSite",
              "url": baseUrl,
              "name": "Site & Lead",
              "publisher": {
                "@type": "Organization",
                "name": "Site & Lead",
                "logo": {
                  "@type": "ImageObject",
                  "url": `${baseUrl}/logo-criacao-site-e-landing-page.png`
                }
              }
            })}
          </script>
        </Helmet>
        
        <Navbar />
        <main>
          {children}
        </main>
        <Footer />
        
        {/* Floating WhatsApp Button */}
        <a 
          href="https://wa.me/5521992393713" 
          target="_blank" 
          rel="noopener noreferrer"
          className="fixed bottom-6 right-6 z-50 bg-[#25D366] text-white p-4 rounded-full shadow-lg hover:scale-110 transition-transform duration-200 flex items-center justify-center"
          aria-label="Contact on WhatsApp"
        >
          <svg viewBox="0 0 24 24" className="w-6 h-6 fill-current">
            <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z"/>
          </svg>
        </a>
      </div>
  );
}
