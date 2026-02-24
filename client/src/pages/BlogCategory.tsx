import React from "react";
import { Link, useRoute } from "wouter";
import { Helmet } from "react-helmet-async";
import { useQuery } from "@tanstack/react-query";
import { BaseLayout } from "@/layouts/BaseLayout";
import { BlogPost } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { CalendarDays, Clock, ArrowRight, ArrowLeft, Loader2 } from "lucide-react";
import NotFound from "@/pages/not-found";

export default function BlogCategory() {
  const [match, params] = useRoute("/blog/categoria/:slug");
  const categorySlug = match ? params.slug : "";

  const { data: allPosts, isLoading } = useQuery<BlogPost[]>({ 
    queryKey: ["/api/blog/posts"] 
  });
  
  // Filter posts and find category name
  const { posts, categoryName } = React.useMemo(() => {
    if (!allPosts) return { posts: [], categoryName: "" };

    const filteredPosts = allPosts.filter(
      p => p.category.toLowerCase().replace(/\s+/g, '-') === categorySlug
    );

    const name = filteredPosts.length > 0 ? filteredPosts[0].category : "";
    
    return { posts: filteredPosts, categoryName: name };
  }, [allPosts, categorySlug]);

  if (isLoading) {
    return (
      <BaseLayout>
        <div className="flex justify-center py-40">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
        </div>
      </BaseLayout>
    );
  }

  if (!categoryName) {
     return <NotFound />;
  }

  return (
    <BaseLayout>
      <Helmet>
        <title>{categoryName} - Blog Site & Lead</title>
        <meta 
          name="description" 
          content={`Artigos sobre ${categoryName} para ajudar seu negócio a vender mais.`} 
        />
        <link rel="canonical" href={`${(import.meta.env.VITE_PUBLIC_BASE_URL as string) || window.location.origin}/blog/categoria/${categorySlug}`} />
      </Helmet>

      <div className="bg-background pt-32 pb-16">
        <div className="container mx-auto px-4">
          <div className="mb-12">
            <Link href="/blog">
              <Button variant="ghost" className="pl-0 hover:bg-transparent hover:text-primary mb-4 group">
                <ArrowLeft className="mr-2 h-4 w-4 group-hover:-translate-x-1 transition-transform" />
                Voltar para todos os posts
              </Button>
            </Link>
            <h1 className="text-4xl md:text-5xl font-display font-bold mb-4 text-foreground">
              {categoryName}
            </h1>
            <p className="text-xl text-muted-foreground">
              Explorando os melhores conteúdos sobre {categoryName.toLowerCase()}.
            </p>
          </div>

          {/* Posts Grid */}
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-8">
            {posts.map((post) => (
              <Card key={post.slug} className="flex flex-col h-full hover:shadow-lg transition-shadow border-border/50 bg-card/50 backdrop-blur-sm overflow-hidden group">
                <Link href={`/blog/${post.slug}`}>
                  <div className="relative aspect-video overflow-hidden cursor-pointer">
                    <img 
                      src={post.coverImage || undefined} 
                      alt={(post as any).coverImageAlt || post.title}
                      className="object-cover w-full h-full group-hover:scale-105 transition-transform duration-500"
                    />
                    {/* Dark Overlay */}
                    <div className="absolute inset-0 bg-black/60 group-hover:bg-black/70 transition-colors duration-300" />
                    
                    {/* Top Left: Category */}
                    <div className="absolute top-4 left-4">
                      <span className="px-3 py-1 rounded-full bg-white/10 backdrop-blur-md text-xs font-medium text-white border border-white/20">
                        {post.category}
                      </span>
                    </div>

                    {/* Top Right: Reading Time */}
                    <div className="absolute top-4 right-4 flex items-center gap-1.5 text-xs font-medium text-white/90">
                      <Clock className="w-3.5 h-3.5" />
                      {post.readingTime}
                    </div>

                    {/* Bottom Left: Date */}
                    <div className="absolute bottom-4 left-4 flex items-center gap-1.5 text-xs font-medium text-white/90">
                      <CalendarDays className="w-3.5 h-3.5" />
                      {(post.publishedAt ? new Date(post.publishedAt) : new Date()).toLocaleDateString('pt-BR')}
                    </div>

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
                    {post.excerpt || (post.metaDescription || "")}
                  </CardDescription>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
    </BaseLayout>
  );
}
