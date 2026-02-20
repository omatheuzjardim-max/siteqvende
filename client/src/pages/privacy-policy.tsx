import { Section } from "@/components/ui/section";
import { useEffect } from "react";
import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";

export default function PrivacyPolicy() {
  useEffect(() => {
    window.scrollTo(0, 0);
  }, []);

  return (
    <Section className="pt-32 pb-20 min-h-screen">
      <div className="max-w-4xl mx-auto px-4">
        <Link href="/" className="inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-primary transition-colors mb-6 cursor-pointer group">
          <ArrowLeft className="w-4 h-4 group-hover:-translate-x-1 transition-transform" />
          Voltar a home
        </Link>
        <h1 className="text-4xl md:text-5xl font-display font-bold mb-8">Política de Privacidade</h1>
        
        <div className="space-y-8 text-muted-foreground leading-relaxed">
          <p>
            Esta Política de Privacidade descreve de forma clara e objetiva como coletamos e utilizamos os dados no processo de diagnóstico digital e na oferta dos nossos serviços de estrutura digital e crescimento orgânico oferecidos pela ferramenta Site & Lead.
          </p>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">1. Dados coletados</h2>
            <p>
              Para gerar o diagnóstico do seu site, coletamos as seguintes informações:
            </p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Nome, e-mail e WhatsApp (caso você opte por informá-los);</li>
              <li>A URL do site que você deseja analisar;</li>
              <li>Informações públicas detectadas automaticamente no site analisado (como presença de botões de WhatsApp, tecnologias utilizadas, tags de marketing e estrutura da página).</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">2. Finalidade</h2>
            <p>Os dados são utilizados exclusivamente para:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Gerar e exibir o diagnóstico técnico e estratégico solicitado por você;</li>
              <li>Permitir contato posterior relacionado aos pontos levantados no diagnóstico e aos planos de estrutura digital, SEO e conteúdo oferecidos;</li>
              <li>Oferecer suporte ou consultoria para implementação das melhorias recomendadas, caso seja do seu interesse.</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">3. O que NÃO fazemos</h2>
            <p>Prezamos pela transparência e ética:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li><strong>Não vendemos</strong> seus dados para terceiros;</li>
              <li><strong>Não compartilhamos</strong> suas informações com outras empresas;</li>
              <li><strong>Não armazenamos</strong> conteúdo privado ou sensível do site analisado, apenas as métricas públicas necessárias para o relatório.</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">4. Base legal</h2>
            <p>
              O tratamento dos seus dados é realizado com base no seu <strong>consentimento</strong>, manifestado ao marcar a caixa de seleção ("checkbox") no momento da solicitação do diagnóstico.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">5. Contato</h2>
            <p>
              Caso deseje solicitar a exclusão dos seus dados ou tirar dúvidas, entre em contato através dos nossos canais oficiais de atendimento.
            </p>
          </section>

          <p className="text-sm pt-8 border-t border-border">
            Última atualização: {new Date().toLocaleDateString('pt-BR')}
          </p>
        </div>
      </div>
    </Section>
  );
}
