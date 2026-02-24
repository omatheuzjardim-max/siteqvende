import React, { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import AdminLayout from "@/layouts/AdminLayout";
import { BlogPost } from "@shared/schema";
import { Link, useLocation } from "wouter";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { Plus, Search, Edit, FileText, Bot, AlertTriangle, Eye, Trash2, Wand2 } from "lucide-react";
import { formatDateToBrazilShort } from "@/lib/dateUtils";
import { useToast } from "@/hooks/use-toast";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { apiRequest } from "@/lib/queryClient";

type PostQualityLite = {
  scores?: {
    final?: number;
    seo?: number;
    readability?: number;
  };
};

function extractPostQualityScore(post: BlogPost): number | null {
  let seo: any = (post as any).seoParams;
  if (typeof seo === "string") {
    try { seo = JSON.parse(seo); } catch { seo = null; }
  }
  const q = (seo && typeof seo === "object" ? (seo.postQuality as PostQualityLite | undefined) : undefined);
  const score = q?.scores?.final;
  return Number.isFinite(score) ? Math.max(0, Math.min(100, Number(score))) : null;
}

function scoreVisual(score: number | null) {
  if (score == null) {
    return {
      badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
      label: "Sem nota",
    };
  }
  if (score >= 80) return { badgeClass: "bg-green-50 text-green-700 border-green-200", label: "Bom" };
  if (score >= 60) return { badgeClass: "bg-amber-50 text-amber-700 border-amber-200", label: "Ajustar" };
  return { badgeClass: "bg-red-50 text-red-700 border-red-200", label: "Crítico" };
}

export default function BlogList() {
  const [, setLocation] = useLocation();
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedReviewPost, setSelectedReviewPost] = useState<BlogPost | null>(null);
  const [postToDelete, setPostToDelete] = useState<BlogPost | null>(null);
  const { toast } = useToast();
  const queryClient = useQueryClient();
  
  const { data: posts, isLoading } = useQuery<BlogPost[]>({
    queryKey: ["/api/admin/blog/posts", { query: searchTerm }],
    queryFn: async () => {
      const params = new URLSearchParams();
      if (searchTerm) params.append("query", searchTerm);
      const res = await fetch(`/api/admin/blog/posts?${params.toString()}`);
      if (!res.ok) throw new Error("Failed to fetch posts");
      return res.json();
    }
  });

  const filteredPosts = posts?.filter(post => 
    post.title.toLowerCase().includes(searchTerm.toLowerCase()) ||
    post.slug.toLowerCase().includes(searchTerm.toLowerCase())
  ) || [];

  const qualityStats = React.useMemo(() => {
    const scores = filteredPosts
      .map((p) => extractPostQualityScore(p))
      .filter((v): v is number => v !== null);
    const avg = scores.length ? Math.round(scores.reduce((a, b) => a + b, 0) / scores.length) : null;
    return { avg, scoredCount: scores.length, totalCount: filteredPosts.length };
  }, [filteredPosts]);

  const deleteMutation = useMutation({
    mutationFn: async (id: number) => {
      await apiRequest("DELETE", `/api/admin/blog/posts/${id}`);
    },
    onSuccess: (_, deletedId) => {
      toast({
        title: "Post excluído",
        description: "O post foi removido com sucesso.",
      });
      
      // Atualiza a lista visualmente de imediato (Optimistic Update no Cache)
      queryClient.setQueryData<BlogPost[]>(
        ["/api/admin/blog/posts", { query: searchTerm }],
        (oldData) => oldData ? oldData.filter(post => post.id !== deletedId) : []
      );

      // Garante a sincronização com o servidor
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/posts"] });
      setPostToDelete(null);
    },
    onError: (error) => {
      toast({
        title: "Erro ao excluir",
        description: "Não foi possível excluir o post.",
        variant: "destructive",
      });
    },
  });

  const fixPostMutation = useMutation({
    mutationFn: async (id: number) => {
      const res = await apiRequest("POST", `/api/admin/blog/posts/${id}/fix`);
      return res.json();
    },
    onSuccess: (data) => {
      toast({
        title: data.ok ? (data.status === 'draft' ? "Revisão Concluída" : "Revisão Parcial") : "Erro",
        description: data.message,
        variant: (data.ok && data.status === 'draft') ? "default" : "destructive", // Show warning color if still review
      });
      
      queryClient.invalidateQueries({ queryKey: ["/api/admin/blog/posts"] });

      if (data.ok) {
        if (data.status === 'draft') {
            setSelectedReviewPost(null); // Close if fixed
        } else if (data.post) {
            setSelectedReviewPost(data.post); // Update modal with new errors if still broken
        }
      }
    },
    onError: (error) => {
      toast({
        title: "Erro na Revisão",
        description: error.message || "Não foi possível realizar a revisão automática.",
        variant: "destructive",
      });
    }
  });

  const getReviewErrors = (post: BlogPost) => {
     let seo = post.seoParams as any;
     // Robust parsing
     if (typeof seo === 'string') {
        try { seo = JSON.parse(seo); } catch (e) { seo = {}; }
     }
     // Double parsing safety (sometimes it's double stringified)
     if (typeof seo === 'string') {
        try { seo = JSON.parse(seo); } catch (e) { seo = {}; }
     }
     
     return Array.isArray(seo?.validationErrors) ? seo.validationErrors : [];
  };

  return (
    <AdminLayout>
      {/* Review Details Modal */}
      <Dialog open={!!postToDelete} onOpenChange={(open) => !open && setPostToDelete(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Excluir Post</DialogTitle>
            <DialogDescription>
              Tem certeza que deseja excluir o post "{postToDelete?.title}"? Esta ação não pode ser desfeita.
            </DialogDescription>
          </DialogHeader>
          <div className="flex justify-end gap-2 mt-4">
            <Button variant="outline" onClick={() => setPostToDelete(null)}>Cancelar</Button>
            <Button 
              variant="destructive" 
              onClick={() => postToDelete && deleteMutation.mutate(postToDelete.id)}
              disabled={deleteMutation.isPending}
            >
              {deleteMutation.isPending ? "Excluindo..." : "Excluir"}
            </Button>
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!selectedReviewPost} onOpenChange={(open) => !open && setSelectedReviewPost(null)}>
        <DialogContent className="max-w-md">
           <DialogHeader>
             <DialogTitle className="flex items-center gap-2 text-amber-700">
               <AlertTriangle className="h-5 w-5" />
               {selectedReviewPost && getReviewErrors(selectedReviewPost).length > 0 ? "Retido pelo SEO Gate" : "Post em Revisão"}
             </DialogTitle>
             <DialogDescription>
               {selectedReviewPost && getReviewErrors(selectedReviewPost).length > 0 
                 ? "Este post foi gerado mas retido por não atender aos critérios de qualidade abaixo:"
                 : "Este post está em revisão. Verifique os detalhes abaixo."
               }
             </DialogDescription>
           </DialogHeader>
           
           {selectedReviewPost && (
             <div className="space-y-4">
               <div className="p-3 bg-slate-50 border rounded-md">
                  <h4 className="font-semibold text-sm mb-1 text-slate-700">Motivos da Retenção:</h4>
                  {getReviewErrors(selectedReviewPost).length > 0 ? (
                    <ul className="list-disc pl-5 text-sm text-red-600 space-y-1">
                      {getReviewErrors(selectedReviewPost).map((err: string, i: number) => (
                        <li key={i}>{err}</li>
                      ))}
                    </ul>
                  ) : (
                    <p className="text-sm text-slate-500 italic">
                      Nenhum erro específico de validação foi registrado nos metadados.
                      <br/>
                      <span className="text-xs text-slate-400">Pode ter sido marcado manualmente como revisão ou o log de erro foi perdido.</span>
                    </p>
                  )}
               </div>
               
               <div className="flex justify-end gap-2">
                 <Button variant="outline" onClick={() => setSelectedReviewPost(null)}>Fechar</Button>
                 
                 <Button 
                   variant="secondary" 
                   className="bg-purple-50 text-purple-700 hover:bg-purple-100 border-purple-200 border"
                   onClick={() => selectedReviewPost && fixPostMutation.mutate(selectedReviewPost.id)}
                   disabled={fixPostMutation.isPending}
                 >
                   {fixPostMutation.isPending ? (
                      <>
                        <div className="animate-spin rounded-full h-3 w-3 border-b-2 border-purple-700 mr-2"></div>
                        Revisando...
                      </>
                   ) : (
                      <>
                        <Wand2 className="w-4 h-4 mr-2" />
                        Revisar com IA
                      </>
                   )}
                 </Button>

                 <Button onClick={() => setLocation(`/admin/blog/${selectedReviewPost.id}`)}>
                   <Edit className="w-4 h-4 mr-2" />
                   Manual
                 </Button>
               </div>
             </div>
           )}
        </DialogContent>
      </Dialog>

      <div className="mb-8 flex flex-col md:flex-row md:items-center justify-between gap-4">

        <div>
          <h1 className="text-3xl font-bold text-slate-900">Blog Posts</h1>
          <p className="text-slate-500 mt-2">Gerencie seus artigos e conteúdos.</p>
        </div>
        <div className="flex gap-2">
          <Button onClick={() => setLocation("/admin/blog/generator")} variant="outline" className="bg-white">
            <Bot className="mr-2 h-4 w-4" />
            Gerar com IA
          </Button>
          <Button onClick={() => setLocation("/admin/blog/new")}>
            <Plus className="mr-2 h-4 w-4" />
            Novo Post
          </Button>
        </div>
      </div>

      <Card className="mb-6 border-slate-200 shadow-sm">
        <CardContent className="p-4">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="relative max-w-md w-full">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-slate-400" />
              <Input
                placeholder="Buscar posts por título..."
                className="pl-9 bg-slate-50 border-slate-200"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
              />
            </div>
            <div className="flex items-center gap-3 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2">
              <div className="text-xs text-slate-500 leading-tight">
                <div className="font-medium text-slate-700">Qualidade média do blog</div>
                <div>{qualityStats.scoredCount}/{qualityStats.totalCount} posts com nota</div>
              </div>
              <Badge variant="outline" className={`text-sm font-bold px-3 py-1 ${scoreVisual(qualityStats.avg).badgeClass}`}>
                {qualityStats.avg ?? "--"}/100
              </Badge>
            </div>
          </div>
        </CardContent>
      </Card>

      <Card className="border-slate-200 shadow-sm">
        <CardContent className="p-0">
          <Table>
            <TableHeader>
                <TableRow className="bg-slate-50/50 hover:bg-slate-50/50">
                  <TableHead className="pl-6 font-semibold text-slate-700">Título</TableHead>
                  <TableHead className="font-semibold text-slate-700">Nota</TableHead>
                  <TableHead className="font-semibold text-slate-700">Status</TableHead>
                  <TableHead className="font-semibold text-slate-700">Categoria</TableHead>
                  <TableHead className="font-semibold text-slate-700">Data</TableHead>
                  <TableHead className="w-[100px] pr-6 font-semibold text-slate-700">Ações</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {isLoading ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-8 text-slate-500">
                    <div className="flex justify-center items-center gap-2">
                      <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-blue-600"></div>
                      Carregando...
                    </div>
                  </TableCell>
                </TableRow>
              ) : filteredPosts.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={6} className="text-center py-12 text-muted-foreground">
                    <div className="flex flex-col items-center gap-2">
                      <FileText className="h-8 w-8 text-slate-300" />
                      <p>Nenhum post encontrado.</p>
                    </div>
                  </TableCell>
                </TableRow>
              ) : (
                filteredPosts.map((post) => (
                  (() => {
                    const postScore = extractPostQualityScore(post);
                    const sv = scoreVisual(postScore);
                    return (
                  <TableRow key={post.id} className="hover:bg-slate-50/50">
                    <TableCell className="font-medium pl-6">
                      <div className="flex flex-col">
                        <span className="text-slate-900">{post.title}</span>
                        <span className="text-xs text-slate-400">/{post.slug}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      <div className="flex flex-col gap-1">
                        <Badge variant="outline" className={`w-fit font-bold ${sv.badgeClass}`}>
                          {postScore ?? "--"}/100
                        </Badge>
                        <span className="text-[11px] text-slate-500">{sv.label}</span>
                      </div>
                    </TableCell>
                    <TableCell>
                      {post.status === 'review' ? (
                        <div className="flex items-center gap-2">
                          <Badge variant="outline" className="bg-amber-50 text-amber-700 border-amber-200">
                            Revisão
                          </Badge>
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-6 w-6 p-0 text-amber-600 hover:text-amber-800 hover:bg-amber-100 rounded-full"
                            onClick={() => setSelectedReviewPost(post)}
                            title="Ver motivo"
                          >
                             <AlertTriangle className="h-4 w-4" />
                          </Button>
                        </div>
                      ) : (
                        <Badge variant="outline" className={
                          post.status === 'published' ? 'bg-green-50 text-green-700 border-green-200' : 
                          'bg-slate-100 text-slate-600 border-slate-200'
                        }>
                          {post.status === 'published' ? 'Publicado' : 'Rascunho'}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell>
                      <Badge variant="secondary" className="font-normal text-slate-600 bg-slate-100">
                        {post.category}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-slate-500 text-sm">
                      {formatDateToBrazilShort(post.publishedAt)}
                    </TableCell>
                    <TableCell className="pr-6">
                      <div className="flex items-center gap-1">
                        <Button variant="ghost" size="sm" onClick={() => setLocation(`/admin/blog/${post.id}`)} className="text-slate-400 hover:text-blue-600">
                          <Edit className="h-4 w-4" />
                        </Button>
                        <Button variant="ghost" size="sm" onClick={() => setPostToDelete(post)} className="text-slate-400 hover:text-red-600">
                          <Trash2 className="h-4 w-4" />
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
                    );
                  })()
                ))
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>
    </AdminLayout>
  );
}
