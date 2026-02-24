import React from "react";
import { useLocation, useRoute } from "wouter";
import { Helmet } from "react-helmet-async";
import { useQuery } from "@tanstack/react-query";
import { BaseLayout } from "@/layouts/BaseLayout";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { CalendarDays, Clock, ArrowLeft, User, ChevronRight, RefreshCcw, Loader2 } from "lucide-react";
import { CTA } from "@/components/CTA";
import NotFound from "@/pages/not-found";
import { BlogPost as BlogPostType } from "@shared/schema";

import { BlogPostPreview } from "@/components/blog/BlogPostPreview";

export default function BlogPost() {
  const [match, params] = useRoute("/blog/:slug");
  const [, setLocation] = useLocation();
  const slug = match ? params.slug : "";

  const { data, isLoading } = useQuery<
    | { kind: "post"; post: BlogPostType & { relatedPostsData?: BlogPostType[] } }
    | { kind: "redirect"; redirectTo: string; statusCode: 301; message?: string }
    | { kind: "gone"; statusCode: 410; message?: string }
    | { kind: "not-found"; statusCode: 404; message?: string }
  >({ 
    queryKey: [`/api/blog/posts/${slug}`],
    enabled: !!slug,
    queryFn: async () => {
      const res = await fetch(`/api/blog/posts/${slug}`);
      if (res.ok) {
        return { kind: "post", post: await res.json() } as const;
      }
      let body: any = null;
      try { body = await res.json(); } catch { body = null; }
      if (res.status === 301 && body?.redirectTo) {
        return { kind: "redirect", redirectTo: body.redirectTo, statusCode: 301, message: body?.message } as const;
      }
      if (res.status === 410) {
        return { kind: "gone", statusCode: 410, message: body?.message } as const;
      }
      if (res.status === 404) {
        return { kind: "not-found", statusCode: 404, message: body?.message } as const;
      }
      throw new Error(body?.message || "Erro ao carregar post");
    }
  });

  React.useEffect(() => {
    if (data?.kind === "redirect" && data.redirectTo) {
      setLocation(data.redirectTo);
    }
  }, [data, setLocation]);

  if (isLoading) {
    return (
      <BaseLayout>
        <div className="flex justify-center py-40">
          <Loader2 className="h-10 w-10 animate-spin text-primary" />
        </div>
      </BaseLayout>
    );
  }

  if (!data) {
    return <NotFound />;
  }

  if (data.kind === "gone") {
    return (
      <NotFound
        statusCode={410}
        title="Artigo removido"
        description={data.message || "Este artigo foi removido permanentemente."}
      />
    );
  }

  if (data.kind === "not-found") {
    return (
      <NotFound
        statusCode={404}
        title="Artigo não encontrado"
        description="Esse conteúdo não existe ou não está publicado no momento."
      />
    );
  }

  if (data.kind === "redirect") {
    return (
      <NotFound
        statusCode={404}
        title="Redirecionando..."
        description="Estamos te levando para o conteúdo atualizado."
      />
    );
  }

  const post = data.post;

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "headline": post.title,
    "description": post.metaDescription || post.excerpt,
    "image": post.coverImage || "https://siteqvende.com.br/logo-criacao-site-e-landing-page.png",
    "author": {
      "@type": "Organization",
      "name": post.author,
      "url": "https://siteqvende.com.br"
    },
    "publisher": {
      "@type": "Organization",
      "name": "Site & Lead",
      "logo": {
        "@type": "ImageObject",
        "url": "https://siteqvende.com.br/logo-criacao-site-e-landing-page.png"
      }
    },
    "datePublished": post.publishedAt,
    "dateModified": post.updatedAt,
    "mainEntityOfPage": {
      "@type": "WebPage",
      "@id": `${window.location.origin}/blog/${post.slug}`
    }
  };

  return (
    <BaseLayout>
      <Helmet>
        <title>{post.metaTitle || post.title} | Blog Site & Lead</title>
        <meta name="description" content={post.metaDescription || post.excerpt} />
        {(() => {
          const baseUrl = (import.meta.env.VITE_PUBLIC_BASE_URL as string) || window.location.origin;
          const canonical = post.canonicalPath || `${baseUrl}/blog/${post.slug}`;
          const image = post.coverImage || `${baseUrl}/logo-criacao-site-e-landing-page.png`;
          const title = post.metaTitle || post.title;
          const desc = post.metaDescription || post.excerpt;
          return (
            <>
              <link rel="canonical" href={canonical} />
              <meta property="og:type" content="article" />
              <meta property="og:url" content={canonical} />
              <meta property="og:title" content={`${title} | Blog Site & Lead`} />
              <meta property="og:description" content={desc} />
              <meta property="og:image" content={image} />
              <meta name="twitter:card" content="summary_large_image" />
              <meta name="twitter:url" content={canonical} />
              <meta name="twitter:title" content={`${title} | Blog Site & Lead`} />
              <meta name="twitter:description" content={desc} />
              <meta name="twitter:image" content={image} />
            </>
          );
        })()}
        <script type="application/ld+json">
          {JSON.stringify(jsonLd)}
        </script>
      </Helmet>

      <BlogPostPreview post={post} relatedPosts={post.relatedPostsData} />
      
      <div className="container mx-auto px-4 pb-16">
        <CTA />
      </div>
    </BaseLayout>
  );
}
