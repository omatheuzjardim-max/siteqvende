import React, { useEffect, useState } from "react";
import { Link } from "wouter";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CalendarDays, Clock, ArrowLeft, User, RefreshCcw, ChevronRight } from "lucide-react";
import { BlogPost } from "@shared/schema";

interface BlogPostPreviewProps {
  post: BlogPost;
  previewMode?: boolean;
  relatedPosts?: BlogPost[];
}

export function BlogPostPreview({ post, previewMode = false, relatedPosts = [] }: BlogPostPreviewProps) { 
  const [authors, setAuthors] = useState<Array<{ name: string; avatarUrl?: string }>>([]);
  useEffect(() => {
    (async () => {
      try {
        const res = await fetch("/api/blog/authors");
        if (res.ok) {
          const data = await res.json();
          if (Array.isArray(data)) setAuthors(data);
        }
      } catch {}
    })();
  }, []);
  const authorMatch = authors.find(a => a.name === post.author);
  const avatarUrl = authorMatch?.avatarUrl;

  return (
    <article className="bg-background pt-28 pb-16">
      <div className="container mx-auto px-4">
        <div className="max-w-3xl mx-auto mb-12">
          {!previewMode && (
            <Link href="/blog">
              <Button variant="ghost" className="pl-0 hover:bg-transparent hover:text-primary mb-12 group">
                <ArrowLeft className="mr-2 h-4 w-4 group-hover:-translate-x-1 transition-transform" />
                Voltar para o blog
              </Button>
            </Link>
          )}

          <div className="mb-6 flex items-center gap-2 text-sm text-muted-foreground overflow-x-auto whitespace-nowrap">
            <Link href="/" className="hover:text-primary transition-colors">Home</Link>
            <ChevronRight className="w-4 h-4" />
            <Link href="/blog" className="hover:text-primary transition-colors">Blog</Link>
            <ChevronRight className="w-4 h-4" />
            <Link href={`/blog/categoria/${post.category?.toLowerCase().replace(/\s+/g, '-')}`} className="hover:text-primary transition-colors">
              {post.category}
            </Link>
            <ChevronRight className="w-4 h-4" />
            <span className="text-foreground font-medium truncate max-w-[200px]">{post.title}</span>
          </div>

          <h1 className="text-4xl md:text-5xl font-display font-bold mb-4 text-foreground leading-tight">
            {post.title}
          </h1>

          <div className="flex flex-wrap items-center gap-4 mb-8">
            <Link href={`/blog/categoria/${post.category?.toLowerCase().replace(/\s+/g, '-')}`}>
              <Badge className="bg-primary/10 text-primary hover:bg-primary/20 cursor-pointer">
                {post.category}
              </Badge>
            </Link>
            <span className="text-sm text-muted-foreground flex items-center gap-1" title="Tempo de leitura">
              <Clock className="w-4 h-4" />
              {post.readingTime || "5 min"}
            </span>
            <span className="text-sm text-muted-foreground flex items-center gap-1" title="Data de publicação">
              <CalendarDays className="w-4 h-4" />
              {post.publishedAt ? new Date(post.publishedAt).toLocaleDateString('pt-BR') : "Rascunho"}
            </span>
            {post.updatedAt && (
              <span className="text-sm text-primary font-medium flex items-center gap-1 bg-primary/5 px-2 py-0.5 rounded" title="Última atualização">
                <RefreshCcw className="w-3 h-3" />
                Atualizado em: {new Date(post.updatedAt).toLocaleDateString('pt-BR')}
              </span>
            )}
          </div>

          {post.coverImage && (
            <div className="rounded-2xl overflow-hidden mb-12 shadow-lg aspect-video">
              <img 
                src={post.coverImage || undefined} 
                alt={(post as any).coverImageAlt || post.title} 
                className="w-full h-full object-cover hover:scale-105 transition-transform duration-700"
              />
            </div>
          )}

          <div className="flex items-center gap-3 pb-8 border-b border-border">
            <div className="w-12 h-12 rounded-full bg-secondary flex items-center justify-center overflow-hidden">
              {avatarUrl ? (
                <img src={avatarUrl} alt={post.author || "Autor"} className="w-full h-full object-cover" />
              ) : (
                <User className="w-6 h-6 text-muted-foreground" />
              )}
            </div>
            <div>
              <p className="font-medium text-foreground text-lg">{post.author || "Site & Lead"}</p>
              <p className="text-sm text-muted-foreground">{post.authorRole || "Especialistas em Vendas Online"}</p>
            </div>
          </div>
        </div>

        {Array.isArray(post.toc) && post.toc.length > 0 ? (
          <div className="max-w-3xl mx-auto mb-10 bg-secondary/10 p-6 rounded-xl border border-border/50">
             <h3 className="font-bold text-lg mb-4 text-foreground">Neste artigo:</h3>
             <ul className="space-y-2">
               {(post.toc as any[]).map((item) => (
                 <li key={item.id} style={{ marginLeft: (item.level - 2) * 20 }}>
                   <a 
                     href={`#${item.id}`} 
                     className="text-primary hover:text-primary/80 hover:underline transition-colors text-base"
                     onClick={(e) => {
                       e.preventDefault();
                       document.getElementById(item.id)?.scrollIntoView({ behavior: 'smooth' });
                     }}
                   >
                     {String(item.text ?? "")}
                   </a>
                 </li>
               ))}
             </ul>
          </div>
        ) : null}

        <div className="max-w-3xl mx-auto prose prose-lg mb-16 prose-headings:text-foreground prose-headings:font-bold prose-headings:scroll-mt-32 prose-p:text-foreground prose-li:text-foreground prose-strong:text-foreground prose-a:text-primary prose-a:no-underline hover:prose-a:underline prose-img:rounded-xl">
          <div dangerouslySetInnerHTML={{ __html: post.content || "" }} />
        </div>

        {Array.isArray(post.sourceRefs) && post.sourceRefs.length > 0 ? (
          <div className="max-w-3xl mx-auto mb-10 border-t border-border pt-6">
            <h4 className="font-semibold mb-2 text-sm text-muted-foreground uppercase tracking-wider">Fontes e Referências</h4>
            <ul className="space-y-1">
              {(post.sourceRefs as any[]).map((ref, i) => (
                <li key={i} className="text-sm">
                  <a 
                    href={ref.url} 
                    target="_blank" 
                    rel="nofollow noopener noreferrer" 
                    className="text-muted-foreground hover:text-primary hover:underline transition-colors flex items-center gap-2"
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-muted-foreground/50" />
                    {String(ref.title || ref.url || "")}
                  </a>
                </li>
              ))}
            </ul>
          </div>
        ) : null}

        <div className="max-w-3xl mx-auto bg-secondary/30 rounded-2xl p-8 mb-16 border border-border">
          <div className="flex flex-col md:flex-row gap-6 items-start">
            <div className="w-16 h-16 rounded-full bg-primary/10 flex items-center justify-center shrink-0 overflow-hidden">
              {avatarUrl ? (
                <img src={avatarUrl} alt={post.author || "Autor"} className="w-full h-full object-cover" />
              ) : (
                <User className="w-8 h-8 text-primary" />
              )}
            </div>
            <div>
              <h3 className="text-xl font-bold mb-2">Sobre {post.author || "o Autor"}</h3>
              <p className="text-muted-foreground mb-4">
                {post.authorBio || "Nossa equipe é formada por especialistas dedicados a transformar sites comuns em ferramentas poderosas de vendas."}
              </p>
              <div className="text-sm font-medium text-primary">
                {post.authorRole}
              </div>
            </div>
          </div>
        </div>

        {relatedPosts.length > 0 && (
          <div className="max-w-6xl mx-auto border-t border-border pt-16 mb-16">
            <div className="text-center mb-12">
              <h3 className="text-3xl font-bold mb-4">Artigos Relacionados</h3>
              <p className="text-muted-foreground">Continue aprendendo sobre {post.category}</p>
            </div>
            
            <div className="grid md:grid-cols-3 gap-8">
              {relatedPosts.map((related) => (
                <div key={related.slug} className="group bg-card border border-border/50 rounded-xl overflow-hidden hover:shadow-lg transition-all flex flex-col h-full">
                   <Link href={`/blog/${related.slug}`}>
                     <div className="aspect-video overflow-hidden cursor-pointer relative">
                       <img 
                         src={related.coverImage || undefined} 
                         alt={(related as any).coverImageAlt || related.title}
                         className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                       />
                       <div className="absolute inset-0 bg-black/50 opacity-0 group-hover:opacity-100 transition-opacity duration-300 flex items-center justify-center">
                          <span className="text-white font-medium px-4 py-2 border border-white/30 rounded-full backdrop-blur-sm">Ler artigo</span>
                       </div>
                     </div>
                   </Link>
                   <div className="p-4 flex-1 flex flex-col">
                      <div className="mb-2">
                        <span className="text-xs font-bold text-primary uppercase tracking-wider">{related.category}</span>
                      </div>
                      <Link href={`/blog/${related.slug}`}>
                        <h4 className="font-bold text-lg mb-2 group-hover:text-primary transition-colors line-clamp-2 cursor-pointer">
                          {related.title}
                        </h4>
                      </Link>
                      <p className="text-sm text-muted-foreground line-clamp-2 mb-4 flex-1">
                        {related.excerpt || related.metaDescription}
                      </p>
                      <Link href={`/blog/${related.slug}`} className="text-sm font-semibold text-primary flex items-center gap-1 mt-auto">
                        Ler mais <ChevronRight className="w-4 h-4" />
                      </Link>
                   </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </article>
  );
}
