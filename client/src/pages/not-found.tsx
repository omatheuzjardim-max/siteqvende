import { Helmet } from "react-helmet-async";
import { Link } from "wouter";
import { BaseLayout } from "@/layouts/BaseLayout";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { SearchX, Home, BookOpen, LineChart } from "lucide-react";

type NotFoundProps = {
  title?: string;
  description?: string;
  statusCode?: 404 | 410;
};

export default function NotFound({
  title,
  description,
  statusCode = 404,
}: NotFoundProps) {
  const finalTitle =
    title || (statusCode === 410 ? "Conteúdo removido" : "Página não encontrada");
  const finalDescription =
    description ||
    (statusCode === 410
      ? "Este conteúdo foi removido permanentemente e não está mais disponível."
      : "O endereço pode estar incorreto, ter sido movido ou não existir mais.");

  return (
    <BaseLayout>
      <Helmet>
        <title>{`${statusCode} | Página não encontrada | Site & Lead`}</title>
        <meta name="robots" content="noindex, nofollow" />
        <meta name="googlebot" content="noindex, nofollow" />
      </Helmet>

      <section className="pt-32 pb-20 bg-background min-h-[70vh]">
        <div className="container mx-auto px-4">
          <div className="max-w-3xl mx-auto">
            <Card className="border-border/60 bg-card/70 backdrop-blur">
              <CardContent className="p-8 md:p-10">
                <div className="flex items-start gap-4">
                  <div className="rounded-xl border border-red-200 bg-red-50 p-3">
                    <SearchX className="h-7 w-7 text-red-600" />
                  </div>
                  <div className="flex-1">
                    <div className="mb-3 inline-flex items-center rounded-full border px-3 py-1 text-xs font-semibold text-slate-700 bg-slate-50">
                      Erro {statusCode}
                    </div>
                    <h1 className="text-2xl md:text-4xl font-display font-bold text-foreground leading-tight">
                      {finalTitle}
                    </h1>
                    <p className="mt-3 text-muted-foreground text-base md:text-lg">
                      {finalDescription}
                    </p>
                  </div>
                </div>

                <div className="mt-8 grid gap-3 sm:grid-cols-3">
                  <Link href="/">
                    <Button className="w-full">
                      <Home className="mr-2 h-4 w-4" />
                      Ir para Home
                    </Button>
                  </Link>
                  <Link href="/blog">
                    <Button variant="outline" className="w-full">
                      <BookOpen className="mr-2 h-4 w-4" />
                      Ver Blog
                    </Button>
                  </Link>
                  <Link href="/avaliar">
                    <Button variant="outline" className="w-full">
                      <LineChart className="mr-2 h-4 w-4" />
                      Avaliar Site
                    </Button>
                  </Link>
                </div>

                <div className="mt-6 rounded-lg border bg-slate-50 p-4 text-sm text-slate-600">
                  Se você chegou aqui por um link antigo, o conteúdo pode ter sido removido, movido ou consolidado.
                  Em casos de conteúdo substituído, podemos configurar redirecionamento 301 para a nova URL.
                </div>
              </CardContent>
            </Card>
          </div>
        </div>
      </section>
    </BaseLayout>
  );
}
