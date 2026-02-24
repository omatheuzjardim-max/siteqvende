import React, { useState, useEffect } from "react";
import { useRoute, useLocation } from "wouter";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import AdminLayout from "@/layouts/AdminLayout";
import { BlogPost } from "@shared/schema";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { useToast } from "@/hooks/use-toast";
import { BlogPostPreview } from "@/components/blog/BlogPostPreview";
import { Loader2, Save, ArrowLeft, CheckCircle, AlertTriangle, Globe, Image as ImageIcon } from "lucide-react";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { BLOG_CATEGORIES } from "@shared/constants";

export default function BlogEdit() {
  const [match, params] = useRoute("/admin/blog/:id");
  const [, setLocation] = useLocation();
  const { toast } = useToast();
  const queryClient = useQueryClient();
  const isNew = params?.id === "new";
  const id = params?.id && !isNew ? parseInt(params.id) : null;

  const [formData, setFormData] = useState<Partial<BlogPost>>({
    title: "",
    slug: "",
    category: BLOG_CATEGORIES[0]?.id || "Geral",
    content: "",
    excerpt: "",
    metaTitle: "",
    metaDescription: "",
    coverImage: "",
    author: "",
    authorRole: "",
    status: "draft",
    internalLinks: []
  });

  const [internalLinksInput, setInternalLinksInput] = useState("");
  const [seoValidation, setSeoValidation] = useState<{
    errors: string[];
    warnings: string[];
  } | null>(null);

  const toCategorySelectValue = (value: string | null | undefined) => {
    const raw = String(value || "").trim();
    if (!raw) return BLOG_CATEGORIES[0]?.id || "conversao";
    const byId = BLOG_CATEGORIES.find((c) => c.id === raw);
    if (byId) return byId.id;
    const byLabel = BLOG_CATEGORIES.find((c) => c.label.toLowerCase() === raw.toLowerCase());
    return byLabel?.id || (BLOG_CATEGORIES[0]?.id || "conversao");
  };

  // Fetch post data if editing
  const { data: post, isLoading: isLoadingPost } = useQuery<BlogPost>({
    queryKey: [`/api/admin/blog/posts/${id}`],
    enabled: !!id,
  });

  useEffect(() => {
    if (post) {
      setFormData({
        ...post,
        // Ensure fields are not null
        metaTitle: post.metaTitle || "",
        metaDescription: post.metaDescription || "",
        excerpt: post.excerpt || "",
        coverImage: post.coverImage || "",
        category: post.category || BLOG_CATEGORIES[0]?.id || "conversao",
        internalLinks: Array.isArray(post.internalLinks)
          ? post.internalLinks
          : (typeof post.internalLinks === "string"
              ? (() => {
                  try { const parsed = JSON.parse(post.internalLinks as any); return Array.isArray(parsed) ? parsed : []; }
                  catch { return []; }
                })()
              : [])
      });
      // Convert internalLinks array to string for input
      const linksArray = Array.isArray(post.internalLinks)
        ? (post.internalLinks as string[])
        : (typeof post.internalLinks === "string"
            ? (() => {
                try { const parsed = JSON.parse(post.internalLinks as any); return Array.isArray(parsed) ? parsed : []; }
                catch { return []; }
              })()
            : []);
      setInternalLinksInput(linksArray.join(", "));
      
      // Load validation errors if present in seoParams
      let seo = post.seoParams as any;

      // Safety check: if seoParams comes as a string, parse it
      if (typeof seo === 'string') {
        try {
            seo = JSON.parse(seo);
        } catch (e) {
            console.error("Failed to parse seoParams", e);
            seo = {};
        }
      }

      if (seo?.validationErrors && Array.isArray(seo.validationErrors) && seo.validationErrors.length > 0) {
        setSeoValidation({
          errors: seo.validationErrors,
          warnings: []
        });
      } else if (post.status === 'review') {
         // Fallback if status is review but no explicit errors found
         setSeoValidation({
            errors: ["O post foi marcado para revisão, mas nenhum erro específico foi registrado nos metadados."],
            warnings: []
         });
      }
    }
  }, [post]);

  // Handle Input Change
  const handleChange = (field: keyof BlogPost, value: any) => {
    setFormData(prev => ({ ...prev, [field]: value }));
  };

  // Auto-generate slug from title if new or slug is empty
  useEffect(() => {
    if ((isNew || !formData.slug) && formData.title) {
      const slug = formData.title
        .toLowerCase()
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");
      handleChange("slug", slug);
    }
  }, [formData.title, isNew]);

  // Mutation for Saving
  const saveMutation = useMutation({
    mutationFn: async (data: Partial<BlogPost>) => {
      // Parse internal links
      const internalLinks = internalLinksInput
        .split(",")
        .map(s => s.trim())
        .filter(s => s.length > 0);
      
      const payload = {
        ...data,
        internalLinks: internalLinks
      };

      const url = isNew 
        ? "/api/admin/blog/posts" 
        : `/api/admin/blog/posts/${id}`;
      
      const method = isNew ? "POST" : "PATCH";
      
      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json();
        throw new Error(err.message || "Failed to save post");
      }
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: "Sucesso",
        description: "Post salvo com sucesso.",
      });
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/posts"] });
      if (isNew) {
        setLocation(`/admin/blog/${data.id}`);
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Erro",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  // Mutation for Publishing (Validation)
  const publishMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/admin/blog/posts/${id}/publish`, {
        method: "POST"
      });
      
      const data = await res.json();
      
      if (!res.ok) {
        // If validation failed, data contains errors/warnings
        if (data.errors) {
          setSeoValidation({
            errors: data.errors,
            warnings: data.warnings || []
          });
          throw new Error("Validação SEO falhou.");
        }
        throw new Error(data.message || "Falha ao publicar");
      }
      return data;
    },
    onSuccess: (data) => {
      toast({
        title: "Publicado!",
        description: "Post publicado com sucesso.",
      });
      setSeoValidation(null);
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/posts"] });
      queryClient.invalidateQueries({ queryKey: [`/api/admin/blog/posts/${id}`] });
      
      if (data.warnings && data.warnings.length > 0) {
        setSeoValidation({ errors: [], warnings: data.warnings });
      }
    },
    onError: (error: Error) => {
      toast({
        title: "Erro na Publicação",
        description: error.message,
        variant: "destructive"
      });
    }
  });

  const fixImageMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/admin/blog/posts/${id}/fix-image`, { method: "POST" });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || "Falha ao corrigir imagem");
      return data;
    },
    onSuccess: (data) => {
      if (data?.post) {
        setFormData(prev => ({
          ...prev,
          coverImage: data.post.coverImage || prev.coverImage || "",
          seoParams: data.post.seoParams ?? prev.seoParams,
        }));
      }
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/posts"] });
      queryClient.invalidateQueries({ queryKey: [`/api/admin/blog/posts/${id}`] });
      toast({
        title: "Imagem processada",
        description: data?.message || "Imagem atualizada.",
      });
    },
    onError: (error: Error) => {
      toast({
        title: "Erro ao corrigir imagem",
        description: error.message,
        variant: "destructive",
      });
    }
  });

  if (isLoadingPost) {
    return (
      <AdminLayout>
        <div className="flex justify-center items-center h-full">
          <Loader2 className="h-8 w-8 animate-spin" />
        </div>
      </AdminLayout>
    );
  }

  return (
    <AdminLayout>
      <div className="flex flex-col h-[calc(100vh-100px)]">
        {/* Header */}
        <div className="flex justify-between items-start mb-8">
          <div className="flex flex-col gap-2">
            <Button variant="ghost" className="pl-0 w-fit hover:bg-transparent hover:text-blue-600" onClick={() => setLocation("/admin/blog")}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Voltar para lista
            </Button>
            <div>
              <h1 className="text-3xl font-bold text-slate-900">
                {isNew ? "Novo Post" : "Editar Post"}
              </h1>
              <p className="text-slate-500 mt-2 text-sm font-mono bg-slate-100 px-2 py-1 rounded w-fit">
                {formData.slug ? `/blog/${formData.slug}` : "Rascunho sem slug"}
              </p>
            </div>
          </div>
          <div className="flex gap-2 mt-8">
            {!isNew && (
              <Button
                variant="outline"
                onClick={() => fixImageMutation.mutate()}
                disabled={fixImageMutation.isPending}
                className="bg-white"
              >
                {fixImageMutation.isPending ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <ImageIcon className="mr-2 h-4 w-4" />}
                Corrigir Imagem (IA)
              </Button>
            )}
            <Button 
              variant="outline" 
              onClick={() => saveMutation.mutate(formData)}
              disabled={saveMutation.isPending}
              className="bg-white"
            >
              {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              <Save className="mr-2 h-4 w-4" />
              Salvar Rascunho
            </Button>
            
            {!isNew && (
              <Button 
                onClick={() => publishMutation.mutate()}
                disabled={publishMutation.isPending}
                className={formData.status === 'published' ? "bg-green-600 hover:bg-green-700" : ""}
              >
                {publishMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {formData.status === 'published' ? (
                  <>
                    <CheckCircle className="mr-2 h-4 w-4" /> Publicado
                  </>
                ) : (
                  <>
                    <Globe className="mr-2 h-4 w-4" /> Publicar
                  </>
                )}
              </Button>
            )}
          </div>
        </div>

        {/* Validation Feedback */}
        {seoValidation && (
          <div className="mb-6 space-y-2">
            {seoValidation.errors.length > 0 && (
              <Alert variant="destructive">
                <AlertTriangle className="h-4 w-4" />
                <AlertTitle>Erros de Validação (Impedem publicação)</AlertTitle>
                <AlertDescription>
                  <ul className="list-disc pl-5">
                    {seoValidation.errors.map((err, i) => (
                      <li key={i}>{err}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
            {seoValidation.warnings.length > 0 && (
              <Alert className="border-yellow-500 text-yellow-700 bg-yellow-50">
                <AlertTriangle className="h-4 w-4 text-yellow-600" />
                <AlertTitle className="text-yellow-800">Avisos de Melhoria</AlertTitle>
                <AlertDescription>
                  <ul className="list-disc pl-5">
                    {seoValidation.warnings.map((warn, i) => (
                      <li key={i}>{warn}</li>
                    ))}
                  </ul>
                </AlertDescription>
              </Alert>
            )}
          </div>
        )}

        {/* Main Content */}
        <Tabs defaultValue="edit" className="flex-1 flex flex-col">
          <TabsList className="bg-white border p-1 h-auto grid grid-cols-2 w-[300px] mb-4">
            <TabsTrigger 
              value="edit"
              className="data-[state=active]:bg-blue-50 data-[state=active]:text-blue-700"
            >
              Edição
            </TabsTrigger>
            <TabsTrigger 
              value="preview"
              className="data-[state=active]:bg-purple-50 data-[state=active]:text-purple-700"
            >
              Preview
            </TabsTrigger>
          </TabsList>
          
          <TabsContent value="edit" className="flex-1 overflow-auto py-4">
            <div className="grid grid-cols-3 gap-6">
              <div className="col-span-2 space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Conteúdo Principal</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Título (H1)</Label>
                      <Input 
                        value={formData.title ?? ""} 
                        onChange={(e) => handleChange("title", e.target.value)}
                        placeholder="Título do artigo..."
                      />
                    </div>
                    
                    <div className="space-y-2">
                      <Label>Conteúdo (HTML)</Label>
                      <Textarea 
                        className="min-h-[500px] font-mono text-sm"
                        value={formData.content ?? ""}
                        onChange={(e) => handleChange("content", e.target.value)}
                        placeholder="<p>Escreva seu conteúdo aqui...</p>"
                      />
                      <p className="text-xs text-muted-foreground">
                        Dica: Use tags HTML (h2, h3, p, ul, li) para estruturar o conteúdo.
                      </p>
                    </div>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle>SEO e Metadados</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Meta Title</Label>
                      <div className="flex gap-2">
                        <Input 
                          value={formData.metaTitle ?? ""} 
                          onChange={(e) => handleChange("metaTitle", e.target.value)}
                          maxLength={60}
                        />
                        <Badge variant={(formData.metaTitle ?? "").length > 60 ? "destructive" : "secondary"}>
                          {(formData.metaTitle ?? "").length}/60
                        </Badge>
                      </div>
                    </div>

                    <div className="space-y-2">
                      <Label>Meta Description</Label>
                      <Textarea 
                        value={formData.metaDescription ?? ""} 
                        onChange={(e) => handleChange("metaDescription", e.target.value)}
                        rows={3}
                      />
                      <div className="flex justify-end">
                         <Badge variant={
                           (((formData.metaDescription ?? "").length < 140) || ((formData.metaDescription ?? "").length > 165)) 
                           ? "outline" 
                           : "default"
                         }>
                          {(formData.metaDescription ?? "").length} chars (ideal: 140-165)
                        </Badge>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </div>

              <div className="col-span-1 space-y-6">
                <Card>
                  <CardHeader>
                    <CardTitle>Configurações</CardTitle>
                  </CardHeader>
                  <CardContent className="space-y-4">
                    <div className="space-y-2">
                      <Label>Status</Label>
                      <Select 
                        value={formData.status ?? undefined} 
                        onValueChange={(val) => handleChange("status", val)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          <SelectItem value="draft">Rascunho</SelectItem>
                          <SelectItem value="review">Em Revisão</SelectItem>
                          <SelectItem value="published">Publicado</SelectItem>
                          <SelectItem value="scheduled">Agendado</SelectItem>
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label>Categoria</Label>
                      <Select 
                        value={toCategorySelectValue(formData.category as any)} 
                        onValueChange={(val) => handleChange("category", val)}
                      >
                        <SelectTrigger>
                          <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                          {BLOG_CATEGORIES.map((cat) => (
                            <SelectItem key={cat.id} value={cat.id}>
                              {cat.label}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                    </div>

                    <div className="space-y-2">
                      <Label>Slug</Label>
                      <Input 
                        value={formData.slug ?? ""} 
                        onChange={(e) => handleChange("slug", e.target.value)}
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Imagem de Capa (URL)</Label>
                      <Input 
                        value={formData.coverImage ?? ""} 
                        onChange={(e) => handleChange("coverImage", e.target.value)}
                        placeholder="https://..."
                      />
                      {formData.coverImage && (
                        <div className="aspect-video rounded overflow-hidden mt-2 border">
                          <img src={formData.coverImage || undefined} className="w-full h-full object-cover" />
                        </div>
                      )}
                    </div>
                    
                    <div className="space-y-2">
                      <Label>Links Internos (Slugs, sep. vírgula)</Label>
                      <Textarea 
                        value={internalLinksInput} 
                        onChange={(e) => setInternalLinksInput(e.target.value)}
                        placeholder="ex: como-vender-mais, seo-para-iniciantes"
                      />
                    </div>

                    <div className="space-y-2">
                      <Label>Autor</Label>
                      <Input 
                        value={formData.author ?? ""} 
                        onChange={(e) => handleChange("author", e.target.value)}
                      />
                    </div>
                  </CardContent>
                </Card>
              </div>
            </div>
          </TabsContent>
          
          <TabsContent value="preview" className="flex-1 overflow-auto bg-gray-50 border rounded-lg">
             {/* We wrap preview in a container that mimics the site layout width */}
             <div className="w-full h-full bg-white min-h-[800px]">
                <BlogPostPreview post={formData as BlogPost} previewMode={true} />
             </div>
          </TabsContent>
        </Tabs>
      </div>
    </AdminLayout>
  );
}
