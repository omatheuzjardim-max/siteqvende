import { Section } from "@/components/ui/section";
import { useEffect } from "react";
import { Link } from "wouter";
import { ArrowLeft } from "lucide-react";

export default function TermsOfService() {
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
        <h1 className="text-4xl md:text-5xl font-display font-bold mb-8">Termos de Serviço</h1>
        
        <div className="space-y-8 text-muted-foreground leading-relaxed">
          <p>
            Estes Termos de Serviço regulam o uso do site siteqvende e a contratação dos serviços de estrutura digital e crescimento orgânico oferecidos.
          </p>
          <p>
            Ao acessar este site ou contratar nossos serviços, você concorda com os termos descritos abaixo.
          </p>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">1. Sobre os serviços</h2>
            <p>
              A siteqvende oferece serviços de estrutura digital focados em crescimento orgânico, incluindo diagnóstico técnico do site, configuração e ajustes de SEO, organização de conteúdos em site e blog e produção recorrente de conteúdos, conforme o plano mensal (Base, Crescimento ou Autoridade) contratado.
            </p>
            <p>
              Os serviços são prestados conforme escopo definido na descrição do plano escolhido e nas informações fornecidas pelo cliente.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">2. Contratação e pagamento</h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>A contratação ocorre mediante confirmação do primeiro pagamento do plano mensal escolhido.</li>
              <li>Os pagamentos são recorrentes enquanto o plano estiver ativo.</li>
              <li>Os valores, formas de pagamento e condições são informados de forma clara antes da contratação.</li>
              <li>Os pagamentos são realizados por meio de provedores de pagamento seguros.</li>
              <li>Não há multa de fidelidade; no entanto, valores referentes a períodos já trabalhados não são reembolsados.</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">3. Prazos de implementação e entregas</h2>
            <p>Os prazos de implementação inicial e das entregas recorrentes começam a contar após:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Confirmação do pagamento</li>
              <li>Envio completo das informações solicitadas no diagnóstico e no briefing</li>
            </ul>
            <p>
              Atrasos no envio de informações pelo cliente podem impactar os prazos de implementação e de publicação de conteúdos.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">4. Responsabilidades do cliente</h2>
            <p>O cliente se compromete a:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Fornecer informações verdadeiras e completas</li>
              <li>Enviar textos, imagens ou dados solicitados dentro do prazo</li>
              <li>Aprovar etapas quando solicitado</li>
            </ul>
            <p>
              A siteqvende não se responsabiliza por problemas decorrentes de informações incorretas fornecidas pelo cliente.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">5. Resultados e expectativas</h2>
            <p>A siteqvende não garante:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>Aumento específico de vendas</li>
              <li>Posição no Google</li>
              <li>Resultados financeiros</li>
            </ul>
            <p>
              Os serviços fornecem estrutura técnica e estratégica, sendo os resultados dependentes de fatores externos como mercado, oferta, posicionamento, investimento em anúncios (quando houver) e atuação do cliente.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">6. Ajustes e revisões</h2>
            <ul className="list-disc pl-6 space-y-2">
              <li>As revisões estão limitadas ao número informado no plano contratado e ao escopo definido.</li>
              <li>Alterações fora do escopo poderão ser cobradas à parte.</li>
            </ul>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">7. Diagnóstico e consentimento</h2>
            <p>
              Para alguns serviços, especialmente a etapa de diagnóstico digital do site, coletamos dados de contato e informações técnicas públicas do seu site para gerar o relatório e identificar oportunidades de melhoria.
            </p>
            <p>
              O uso desses dados ocorre com base no seu consentimento, manifestado de forma explícita antes do envio do diagnóstico, conforme descrito na nossa Política de Privacidade.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">8. Propriedade intelectual</h2>
            <p>Durante a vigência do plano e enquanto os pagamentos estiverem em dia:</p>
            <ul className="list-disc pl-6 space-y-2">
              <li>O cliente tem direito de uso do site, dos conteúdos publicados e demais materiais produzidos no âmbito do serviço contratado;</li>
              <li>A siteqvende pode utilizar o projeto em portfólio, salvo solicitação contrária do cliente.</li>
            </ul>
            <p>
              Após o encerramento do plano, o cliente mantém o direito de uso do que já foi entregue, não havendo obrigação de continuidade na produção de novos conteúdos.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">9. Cancelamento</h2>
            <p>
              Os planos são mensais e não possuem fidelidade mínima. Você pode solicitar o cancelamento a qualquer momento, com efeito a partir do próximo ciclo de cobrança.
            </p>
            <p>
              Pagamentos já processados referentes ao período em andamento não são reembolsados, mas não haverá cobranças futuras após o cancelamento.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">10. Alterações nos termos</h2>
            <p>
              A siteqvende pode alterar estes Termos de Serviço a qualquer momento. As alterações passam a valer a partir da publicação nesta página.
            </p>
          </section>

          <section className="space-y-4">
            <h2 className="text-2xl font-bold text-foreground">11. Foro</h2>
            <p>
              Fica eleito o foro da comarca de Teresópolis – RJ para dirimir quaisquer questões relacionadas a estes termos, com renúncia a qualquer outro, por mais privilegiado que seja.
            </p>
          </section>

          <p className="text-sm pt-8 border-t border-border">
            Última atualização: 09/02/2026
          </p>
        </div>
      </div>
    </Section>
  );
}
