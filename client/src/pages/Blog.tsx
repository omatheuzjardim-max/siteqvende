import React from "react";
import { Link } from "wouter";
import { Helmet } from "react-helmet-async";
import { useQuery } from "@tanstack/react-query";
import { BaseLayout } from "@/layouts/BaseLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { CalendarDays, Clock, ArrowRight, Loader2 } from "lucide-react";
import { BlogPost } from "@shared/schema";

export default function Blog() {
  const { data: posts, isLoading, isError } = useQuery<BlogPost[]>({ 
    queryKey: ["/api/blog/posts"],
    queryFn: async () => {
      const res = await fetch("/api/blog/posts");
      if (!res.ok) {
        throw new Error("Erro ao carregar posts do blog");
      }
      return res.json();
    },
    staleTime: 0, 
    refetchOnWindowFocus: true
  });

  const categories = React.useMemo(() => {
    if (!posts) return [];
    return Array.from(new Set(posts.map(post => post.category)));
  }, [posts]);

  return (
    <BaseLayout>
      <Helmet>
        <title>Blog - Dicas de Vendas e Estratégia Digital | Site & Lead</title>
        <meta 
          name="description" 
          content="Artigos e dicas sobre como transformar seu site em uma máquina de vendas. Aprenda sobre conversão, tráfego pago e estratégia digital." 
        />
        <link rel="canonical" href={`${(import.meta.env.VITE_PUBLIC_BASE_URL as string) || window.location.origin}/blog`} />
      </Helmet>

      <div className="bg-background pt-32 pb-16">
        <div className="container mx-auto px-4">
          <div className="text-center mb-16">
            <h1 className="text-4xl md:text-6xl font-display font-bold mb-6 text-foreground">
              Blog & Insights
            </h1>
            <p className="text-xl text-muted-foreground max-w-2xl mx-auto">
              Conteúdos práticos para ajudar você a escalar seu negócio com estratégias digitais que funcionam.
            </p>
          </div>

          {/* Categories */}
          <div className="flex flex-wrap justify-center gap-2 mb-12">
            <Link href="/blog">
              <Button variant="secondary" className="rounded-full">
                Todos
              </Button>
            </Link>
            {categories.map((cat) => (
              <Link key={cat} href={`/blog/categoria/${cat.toLowerCase().replace(/\s+/g, '-')}`}>
                <Button variant="ghost" className="rounded-full hover:bg-secondary/50">
                  {cat}
                </Button>
              </Link>
            ))}
          </div>

          {/* Loading State */}
          {isLoading && (
            <div className="flex justify-center py-20">
              <Loader2 className="h-10 w-10 animate-spin text-primary" />
            </div>
          )}

          {/* Error State */}
          {isError && !isLoading && (
            <div className="text-center py-20 text-red-600">
              <p className="text-lg">Erro ao carregar os artigos do blog.</p>
              <p className="text-sm text-muted-foreground mt-2">
                Tente atualizar a página ou verifique se o servidor está online.
              </p>
            </div>
          )}

          {/* Posts Grid */}
          {!isLoading && !isError && posts && (
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {posts.map((post) => (
              <Card key={post.slug} className="flex flex-col h-full hover:shadow-lg transition-shadow border-border/50 bg-card/50 backdrop-blur-sm overflow-hidden group">
                <Link href={`/blog/${post.slug}`}>
                  <div className="relative aspect-video overflow-hidden cursor-pointer">
                    {post.coverImage && (
                    <img 
                      src={post.coverImage} 
                      alt={(post as any).coverImageAlt || post.title}
                      className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                    />
                    )}
                    {/* Dark Overlay */}
                    <div className="absolute inset-0 bg-black/60 group-hover:bg-black/70 transition-colors duration-300" />
                    
                    {/* Top Left: Category */}
                    <div className="absolute top-4 left-4">
                      <span className="px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-medium text-white border border-white/20">
                        {post.category}
                      </span>
                    </div>

                    {/* Top Right: Reading Time */}
                    {post.readingTime && (
                    <div className="absolute top-4 right-4 flex items-center gap-1.5 text-xs font-medium text-white/90">
                      <Clock className="w-3.5 h-3.5" />
                      {post.readingTime}
                    </div>
                    )}

                    {/* Bottom Left: Date */}
                    {post.publishedAt && (
                    <div className="absolute bottom-4 left-4 flex items-center gap-1.5 text-xs font-medium text-white/90">
                      <CalendarDays className="w-3.5 h-3.5" />
                      {new Date(post.publishedAt).toLocaleDateString('pt-BR')}
                    </div>
                    )}

                    {/* Bottom Right: CTA */}
                    <div className="absolute bottom-4 right-4 flex items-center gap-1 text-xs font-bold text-white group-hover:translate-x-1 transition-transform">
                      Ler artigo completo
                      <ArrowRight className="w-3.5 h-3.5" />
                    </div>
                  </div>
                </Link>
                <CardHeader className="pb-2">
                  <Link href={`/blog/${post.slug}`}>
                    <CardTitle className="text-xl md:text-2xl font-bold cursor-pointer hover:text-primary transition-colors line-clamp-2">
                      {post.title}
                    </CardTitle>
                  </Link>
                </CardHeader>
                <CardContent className="pb-6">
                  <CardDescription className="text-base line-clamp-3">
                    {post.excerpt || (post.content ? post.content.substring(0, 150) + "..." : "")}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
          )}

          {!isLoading && !isError && posts && posts.length === 0 && (
            <div className="text-center py-20 text-muted-foreground">
              <p className="text-xl">Nenhum post encontrado no momento.</p>
            </div>
          )}
        </div>
      </div>
    </BaseLayout>
  );
}
