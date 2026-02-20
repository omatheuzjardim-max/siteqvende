import React from "react";
import { BaseLayout } from "@/layouts/BaseLayout";
import { Hero } from "@/components/Hero";
import { Trust } from "@/components/Trust";
import { Deliverables } from "@/components/Deliverables";
import { Process } from "@/components/Process";
import { Authority } from "@/components/Authority";
import { Plans } from "@/components/Plans";
import { Testimonials } from "@/components/Testimonials";
import { CTA } from "@/components/CTA";
import { FAQ } from "@/components/FAQ";
import { Helmet } from "react-helmet-async";
import { useQuery } from "@tanstack/react-query";
import { BlogPost } from "@shared/schema";
import { Link } from "wouter";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { CalendarDays, Clock, ArrowRight } from "lucide-react";
import { Section } from "@/components/ui/section";

export default function Home() {
  const { data: latestPosts, isLoading: loadingPosts, isError: errorPosts } = useQuery<BlogPost[]>({
    queryKey: ["/api/blog/posts", { limit: 3 }],
    queryFn: async () => {
      const res = await fetch("/api/blog/posts?limit=3");
      if (!res.ok) throw new Error("Erro ao carregar posts do blog");
      return res.json();
    },
    staleTime: 60_000,
    refetchOnWindowFocus: false
  });

  return (
    <BaseLayout>
      <Helmet>
        <title>Siteqvende | Criação de Sites e Landing Pages de Alta Conversão</title>
        <meta name="description" content="Especialistas em criação de sites, landing pages e blogs otimizados para vendas. Tenha uma estrutura digital profissional que converte visitantes em clientes." />
        <link rel="canonical" href={window.location.origin} />
      </Helmet>
      <Hero />
      <Trust />
      <Section>
        <div className="text-center max-w-3xl mx-auto space-y-4 mb-12">
          <h2 className="text-3xl md:text-4xl font-display font-bold text-foreground">
            Conteúdo que ganha visibilidade real
          </h2>
          <p className="text-muted-foreground text-lg">
            Cards que simulam resultados de pesquisa para destacar impacto e prova social.
          </p>
        </div>
        <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {[
            {
              query: "content that ranks on google & chatgpt",
              title: "Content that ranks on Google & ChatGPT",
              subtitle: "Over 50k articles, 0.6 billion impressions & 13 million clicks."
            },
            {
              query: "seo autopilot content writer",
              title: "SEO Autopilot com conteúdo diário",
              subtitle: "Posts consistentes, ideias ilimitadas e tráfego orgânico crescente."
            },
            {
              query: "blog posts that get clicks",
              title: "Blog posts que geram tráfego real",
              subtitle: "Artigos com intenção de busca e performance comprovada."
            }
          ].map((card) => (
            <div key={card.query} className="bg-white border border-[#E5E7EB] rounded-2xl overflow-hidden shadow-lg transition-all duration-300 w-full">
              <div className="px-6 pb-4 pt-6 flex items-center gap-4">
                <div className="flex-grow relative">
                  <div className="absolute left-4 top-1/2 -translate-y-1/2">
                    <svg width="20" height="20" viewBox="0 0 20 20" fill="none">
                      <path d="M9 17A8 8 0 1 0 9 1a8 8 0 0 0 0 16zM18 18l-4-4" stroke="#5F6368" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"></path>
                    </svg>
                  </div>
                  <input
                    readOnly
                    className="w-full pl-12 pr-12 py-3 text-[14px] text-[#202124] bg-white border border-[#DFE1E5] rounded-full focus:outline-none focus:border-[#DFE1E5] cursor-default"
                    type="text"
                    value={card.query}
                  />
                  <button type="button" className="absolute right-4 top-1/2 -translate-y-1/2">
                    <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
                      <path d="M18 6L6 18M6 6l12 12" stroke="#5F6368" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"></path>
                    </svg>
                  </button>
                </div>
              </div>
              <div className="px-6 pb-2">
                <div className="flex items-center gap-6 border-b border-[#E5E7EB]">
                  <button type="button" className="text-[13px] font-medium text-[#1A73E8] pb-3 border-b-[3px] border-[#1A73E8] -mb-[3px]">All</button>
                  <button type="button" className="text-[13px] font-medium text-[#5F6368] pb-3">Images</button>
                  <button type="button" className="text-[13px] font-medium text-[#5F6368] pb-3">Videos</button>
                  <button type="button" className="text-[13px] font-medium text-[#5F6368] pb-3">Maps</button>
                  <button type="button" className="text-[13px] font-medium text-[#5F6368] pb-3">News</button>
                </div>
              </div>
              <div className="px-6 flex-grow">
                <div className="py-5 space-y-2">
                  <div className="flex items-center gap-3 justify-between mb-4">
                    <div className="flex items-center gap-2">
                      <div className="w-[28px] h-[28px] rounded-full overflow-hidden bg-white flex items-center justify-center flex-shrink-0">
                        <div className="w-5 h-5 rounded-full bg-blue-600" />
                      </div>
                      <div className="flex flex-col">
                        <span className="text-[14px] text-[#3c4043] leading-none mb-1">Siteqvende</span>
                        <span className="text-[12px] text-[#3c4043] leading-none">https://siteqvende.com</span>
                      </div>
                    </div>
                    <div className="relative rounded-full bg-gradient-to-r from-[#5E35B1] to-[#3B82F6] p-[1px]">
                      <div className="px-3 py-1 rounded-full bg-white flex items-center justify-center">
                        <div className="w-3 h-3 flex items-center justify-center mr-2">
                          <div className="w-3 h-3 rounded-full bg-[#4285F4]" />
                        </div>
                        <span className="text-[14px] font-semibold bg-gradient-to-r from-[#5E35B1] to-[#3B82F6] bg-clip-text text-transparent whitespace-nowrap">Top 1</span>
                      </div>
                    </div>
                  </div>
                  <h4 className="text-[20px] text-[#1558D6] leading-snug">{card.title}</h4>
                  <p className="text-[14px] text-[#545454]">{card.subtitle}</p>
                </div>
              </div>
            </div>
          ))}
        </div>
      </Section>
      <Deliverables />
      <Process />
      <Authority />
      <Plans />
      <Testimonials />

      {!loadingPosts && !errorPosts && latestPosts && latestPosts.length > 0 && (
        <section className="bg-background py-24 md:py-28 border-t border-border/50">
          <div className="container mx-auto px-4">
            <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-4 mb-10">
              <div>
                <h2 className="text-3xl md:text-4xl font-display font-bold text-foreground">
                  Últimas novidades
                </h2>
                <p className="text-muted-foreground text-lg">
                  Fique por dentro das informações mais valiosas para vender mais em seu site.
                </p>
              </div>
              <Link href="/blog" className="text-sm font-semibold text-primary inline-flex items-center gap-1 hover:underline">
                Ver todos os artigos
                <ArrowRight className="w-4 h-4" />
              </Link>
            </div>

            <div className="grid md:grid-cols-3 gap-6">
              {latestPosts.map((post) => (
                <Card
                  key={post.slug}
                  className="flex flex-col h-full hover:shadow-lg transition-shadow border-border/50 bg-card/50 backdrop-blur-sm overflow-hidden group"
                >
                  <Link href={`/blog/${post.slug}`}>
                    <div className="relative aspect-video overflow-hidden cursor-pointer">
                      {post.coverImage && (
                        <img
                          src={post.coverImage}
                          alt={post.title}
                          className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                        />
                      )}
                      <div className="absolute inset-0 bg-black/50 group-hover:bg-black/60 transition-colors duration-300" />

                      <div className="absolute top-4 left-4">
                        <span className="px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-medium text-white border border-white/20">
                          {post.category}
                        </span>
                      </div>

                      {post.publishedAt && (
                        <div className="absolute bottom-4 left-4 flex items-center gap-1.5 text-xs font-medium text-white/90">
                          <CalendarDays className="w-3.5 h-3.5" />
                          {new Date(post.publishedAt).toLocaleDateString("pt-BR")}
                        </div>
                      )}

                      {post.readingTime && (
                        <div className="absolute bottom-4 right-4 flex items-center gap-1.5 text-xs font-medium text-white/90">
                          <Clock className="w-3.5 h-3.5" />
                          {post.readingTime}
                        </div>
                      )}
                    </div>
                  </Link>
                  <CardHeader className="pb-2">
                    <Link href={`/blog/${post.slug}`}>
                      <CardTitle className="text-lg md:text-xl font-bold cursor-pointer hover:text-primary transition-colors line-clamp-2">
                        {post.title}
                      </CardTitle>
                    </Link>
                  </CardHeader>
                  <CardContent className="pb-6">
                    <CardDescription className="text-sm md:text-base line-clamp-3">
                      {post.excerpt || (post.metaDescription || "")}
                    </CardDescription>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>
      )}

      <FAQ />
      <CTA />
    </BaseLayout>
  );
}
