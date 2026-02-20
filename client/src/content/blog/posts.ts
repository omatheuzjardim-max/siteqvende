export interface BlogPost {
  slug: string;
  title: string;
  description: string;
  content: string; // HTML content
  category: string;
  author: string;
  publishedAt: string; // ISO date
  updatedAt: string; // ISO date
  coverImage: string;
  readingTime?: string;
  keywords?: string[];
  authorBio?: string;
  authorRole?: string;
}

export const blogPosts: BlogPost[] = [
  {
    slug: "como-parar-de-perder-dinheiro-com-site-lento",
    title: "Como parar de perder dinheiro com um site lento",
    description: "Um guia completo sobre performance e conversão para negócios locais. Descubra como cada segundo a mais no carregamento impacta seu bolso.",
    category: "Performance",
    author: "Equipe Site & Lead",
    authorRole: "Especialistas em Performance Web",
    authorBio: "Nossa equipe técnica é formada por engenheiros de software e especialistas em CRO (Otimização de Conversão) com foco em transformar sites lentos em máquinas de vendas.",
    publishedAt: "2025-05-15",
    updatedAt: "2025-06-10",
    readingTime: "5 min",
    coverImage: "https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&q=80&w=800",
    keywords: ["site lento", "performance", "conversão", "google pagespeed", "seo local"],
    content: `
      <div id="toc" class="bg-secondary/20 p-6 rounded-lg mb-8 border border-secondary">
        <p class="font-bold text-lg mb-4">Neste artigo:</p>
        <ul class="space-y-2 list-none m-0 p-0">
          <li><a href="#velocidade-importa" class="text-primary hover:underline">1. A velocidade importa mais do que você imagina</a></li>
          <li><a href="#impacto-vendas" class="text-primary hover:underline">2. O impacto direto nas vendas</a></li>
          <li><a href="#diagnostico" class="text-primary hover:underline">3. Como diagnosticar o problema?</a></li>
          <li><a href="#solucao" class="text-primary hover:underline">4. A solução definitiva</a></li>
        </ul>
      </div>

      <h2 id="velocidade-importa">A velocidade importa mais do que você imagina</h2>
      <p>Você sabia que 53% dos usuários mobile abandonam um site se ele levar mais de 3 segundos para carregar? Se o seu site demora para abrir, você não está apenas perdendo visitantes, está perdendo <strong>dinheiro</strong>.</p>

      <h2 id="impacto-vendas">O impacto direto nas vendas</h2>
      <p>Para negócios locais, a primeira impressão é digital. Quando alguém busca por "advogado trabalhista" ou "dentista no centro", essa pessoa tem urgência. Um site lento passa a mensagem de amadorismo e desorganização.</p>
      <p>Além disso, o Google penaliza sites lentos. Se o seu concorrente tem um site rápido e o seu é lento, ele aparecerá na frente nas buscas, roubando seus potenciais clientes antes mesmo de você ter a chance de mostrar seu serviço.</p>

      <div class="my-8 p-6 bg-red-50 dark:bg-red-900/10 border-l-4 border-red-500 rounded-r-lg">
        <h4 class="text-red-700 dark:text-red-400 font-bold m-0 mb-2">🚫 Erro Comum</h4>
        <p class="m-0 text-sm">Achar que a internet do seu escritório é a mesma do seu cliente. Teste sempre seu site no 3G/4G para sentir a dor real do usuário.</p>
      </div>

      <h2 id="diagnostico">Como diagnosticar o problema?</h2>
      <p>Existem ferramentas gratuitas como o Google PageSpeed Insights que mostram exatamente o quão rápido (ou lento) seu site é. Mas atenção: a nota técnica não é tudo. A experiência real do usuário é o que conta.</p>
      
      <p><strong>Pontos de atenção:</strong></p>
      <ul>
        <li>Imagens muito pesadas sem otimização</li>
        <li>Servidores de hospedagem baratos e compartilhados</li>
        <li>Excesso de scripts e plugins desnecessários</li>
        <li>Falta de cache configurado</li>
      </ul>

      <div class="my-8 p-6 bg-green-50 dark:bg-green-900/10 border-l-4 border-green-500 rounded-r-lg">
        <h4 class="text-green-700 dark:text-green-400 font-bold m-0 mb-2">✅ Quando usar Cache</h4>
        <p class="m-0 text-sm">Sempre! O cache armazena cópias do seu site para entregar mais rápido. É obrigatório para qualquer site profissional.</p>
      </div>

      <h2 id="solucao">A solução</h2>
      <p>Não basta ter um site bonito. Ele precisa ser uma máquina de vendas eficiente. Isso significa código limpo, imagens otimizadas e uma infraestrutura robusta.</p>
      <p>Se você quer saber exatamente onde seu site está falhando, <a href="/avaliar">nossa ferramenta de diagnóstico gratuito</a> pode apontar os erros técnicos que estão drenando seu orçamento de marketing.</p>
    `
  },
  {
    slug: "landing-page-vs-site-institucional",
    title: "Landing Page vs Site Institucional: Qual o melhor para o seu negócio?",
    description: "Entenda a diferença entre ter um cartão de visitas digital e uma máquina de vendas focada em conversão.",
    category: "Estratégia",
    author: "Equipe Site & Lead",
    authorRole: "Estrategistas Digitais",
    authorBio: "Especialistas em funis de vendas e arquitetura de informação, focados em maximizar o ROI de campanhas de tráfego pago.",
    publishedAt: "2025-05-20",
    updatedAt: "2025-06-15",
    readingTime: "4 min",
    coverImage: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&q=80&w=800",
    keywords: ["landing page", "site institucional", "vendas online", "marketing digital"],
    content: `
      <div id="toc" class="bg-secondary/20 p-6 rounded-lg mb-8 border border-secondary">
        <p class="font-bold text-lg mb-4">Neste artigo:</p>
        <ul class="space-y-2 list-none m-0 p-0">
          <li><a href="#dilema" class="text-primary hover:underline">1. O dilema da presença digital</a></li>
          <li><a href="#institucional" class="text-primary hover:underline">2. O Site Institucional</a></li>
          <li><a href="#landing-page" class="text-primary hover:underline">3. A Landing Page</a></li>
          <li><a href="#comparativo" class="text-primary hover:underline">4. Qual escolher?</a></li>
          <li><a href="#hibrido" class="text-primary hover:underline">5. O modelo híbrido</a></li>
        </ul>
      </div>

      <h2 id="dilema">O dilema da presença digital</h2>
      <p>Muitos empresários investem caro em um site "institucional" cheio de menus, "quem somos", "missão e valores", mas se frustram quando o telefone não toca. Por que isso acontece?</p>
      <p>A resposta está no <strong>foco</strong>.</p>

      <h2 id="institucional">O Site Institucional</h2>
      <p>Funciona como um escritório virtual ou um portfólio. É ótimo para quem já conhece sua marca e quer saber mais detalhes profundos. Porém, para tráfego frio (pessoas que vieram de anúncios), ele oferece muitas distrações. O visitante clica no menu, lê sobre a história da empresa, vai para o blog e... esquece de pedir um orçamento.</p>

      <h2 id="landing-page">A Landing Page (Página de Aterrissagem)</h2>
      <p>É uma página única, focada em <strong>uma única ação</strong>: converter. Não tem menu de navegação, não tem links externos (exceto WhatsApp ou formulário). Tudo nela — texto, design, prova social — é construído para levar o visitante a clicar no botão de compra ou contato.</p>

      <h2 id="comparativo">Qual escolher?</h2>
      
      <div class="grid md:grid-cols-2 gap-4 my-8">
        <div class="p-6 bg-blue-50 dark:bg-blue-900/10 border-l-4 border-blue-500 rounded-r-lg">
          <h4 class="text-blue-700 dark:text-blue-400 font-bold m-0 mb-2">🏢 Site Institucional</h4>
          <p class="m-0 text-sm">Use se sua marca já é muito grande, você precisa organizar muito conteúdo ou tem múltiplos serviços distintos que precisam de explicações longas.</p>
        </div>
        <div class="p-6 bg-amber-50 dark:bg-amber-900/10 border-l-4 border-amber-500 rounded-r-lg">
          <h4 class="text-amber-700 dark:text-amber-400 font-bold m-0 mb-2">🚀 Landing Page</h4>
          <p class="m-0 text-sm">Use se você faz anúncios (Google Ads/Meta Ads) e quer retorno rápido. Para campanhas de vendas, a Landing Page é obrigatória.</p>
        </div>
      </div>

      <h2 id="hibrido">O modelo híbrido</h2>
      <p>A estratégia que mais usamos na Site & Lead é o modelo híbrido: um site one-page que funciona como uma Landing Page de alta conversão, mas que passa a autoridade de um site completo. Assim você tem o melhor dos dois mundos: autoridade de marca e foco em vendas.</p>
      
      <p>Quer saber qual modelo é o ideal para o seu momento atual? <a href="/avaliar">Faça nossa avaliação gratuita</a> e descubra onde você está perdendo oportunidades.</p>
    `
  },
  {
    slug: "seo-local-para-pequenos-negocios",
    title: "SEO Local: Como ser encontrado por clientes na sua cidade",
    description: "Guia prático para aparecer no Google Maps e nas buscas locais sem gastar fortunas com anúncios.",
    category: "SEO",
    author: "Equipe Site & Lead",
    authorRole: "Consultores de SEO Local",
    authorBio: "Ajudamos negócios locais a dominarem a primeira página do Google em suas regiões através de técnicas avançadas de SEO e otimização de perfil.",
    publishedAt: "2025-06-01",
    updatedAt: "2025-06-20",
    readingTime: "6 min",
    coverImage: "https://images.unsplash.com/photo-1572021335469-31706a17aaef?auto=format&fit=crop&q=80&w=800",
    keywords: ["seo local", "google meu negócio", "google maps", "tráfego orgânico"],
    content: `
      <div id="toc" class="bg-secondary/20 p-6 rounded-lg mb-8 border border-secondary">
        <p class="font-bold text-lg mb-4">Neste artigo:</p>
        <ul class="space-y-2 list-none m-0 p-0">
          <li><a href="#existe-google" class="text-primary hover:underline">1. Você existe no Google?</a></li>
          <li><a href="#gmn" class="text-primary hover:underline">2. O poder do Google Meu Negócio</a></li>
          <li><a href="#checklist" class="text-primary hover:underline">3. Checklist Básico</a></li>
          <li><a href="#papel-site" class="text-primary hover:underline">4. O papel do seu site</a></li>
          <li><a href="#conteudo-local" class="text-primary hover:underline">5. Conteúdo Local</a></li>
        </ul>
      </div>

      <h2 id="existe-google">Você existe no Google?</h2>
      <p>Quando alguém procura pelo seu serviço na sua cidade, você aparece? Se a resposta for "não" ou "só na segunda página", você é invisível para a maioria dos seus clientes potenciais.</p>

      <h2 id="gmn">O poder do Google Meu Negócio</h2>
      <p>O primeiro passo para o SEO Local não é nem no seu site, é no seu Perfil da Empresa no Google (antigo Google Meu Negócio). Ele é responsável por colocar sua empresa no mapa.</p>

      <h2 id="checklist">Checklist básico</h2>
      <div class="p-6 bg-card border border-border rounded-lg shadow-sm my-6">
        <ul class="space-y-3 list-none m-0 p-0">
          <li class="flex items-start gap-2"><span class="text-green-500">✓</span> Preencha todos os dados (endereço, telefone, horário).</li>
          <li class="flex items-start gap-2"><span class="text-green-500">✓</span> Adicione fotos reais e de alta qualidade do local e serviços.</li>
          <li class="flex items-start gap-2"><span class="text-green-500">✓</span> Peça avaliações para seus clientes (e responda a todas elas!).</li>
          <li class="flex items-start gap-2"><span class="text-green-500">✓</span> Mantenha as informações atualizadas.</li>
        </ul>
      </div>

      <h2 id="papel-site">O papel do seu site no SEO Local</h2>
      <p>O Google cruza as informações do seu perfil com o seu site. Se o seu site não tem o nome da sua cidade, o seu endereço correto e palavras-chave relacionadas à sua região, você perde relevância.</p>

      <div class="my-8 p-6 bg-yellow-50 dark:bg-yellow-900/10 border-l-4 border-yellow-500 rounded-r-lg">
        <h4 class="text-yellow-700 dark:text-yellow-400 font-bold m-0 mb-2">💡 Dica de Ouro</h4>
        <p class="m-0 text-sm">Tenha uma estrutura de dados (Schema.org) configurada no seu site informando ao Google que você é um "LocalBusiness". Isso ajuda o robô de busca a entender exatamente onde você atua e o que faz.</p>
      </div>

      <h2 id="conteudo-local">Conteúdo local</h2>
      <p>Não fale apenas sobre "serviços de advocacia". Fale sobre "advogado trabalhista em [Sua Cidade]". Crie conteúdos que respondam às dúvidas específicas do seu público local.</p>
      <p>Investir em SEO Local é plantar uma árvore: demora um pouco para crescer, mas depois dá frutos (clientes) de graça por anos.</p>
      
      <p>Quer verificar se o seu site está configurado corretamente para o SEO Local? <a href="/avaliar">Rode nosso diagnóstico agora mesmo</a>.</p>
    `
  },
  {
    slug: "core-web-vitals-guia-pratico",
    title: "Core Web Vitals: O guia prático para 2025",
    description: "Entenda as métricas que o Google usa para avaliar a experiência do usuário e como otimizá-las para não perder posições no ranking.",
    category: "Performance",
    author: "Equipe Site & Lead",
    authorRole: "Especialistas em Performance Web",
    authorBio: "Nossa equipe técnica é formada por engenheiros de software e especialistas em CRO com foco em transformar sites lentos em máquinas de vendas.",
    publishedAt: "2025-07-05",
    updatedAt: "2025-07-06",
    readingTime: "7 min",
    coverImage: "https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&q=80&w=800",
    keywords: ["core web vitals", "lcp", "cls", "inp", "seo técnico"],
    content: `
      <div id="toc" class="bg-secondary/20 p-6 rounded-lg mb-8 border border-secondary">
        <p class="font-bold text-lg mb-4">Neste artigo:</p>
        <ul class="space-y-2 list-none m-0 p-0">
          <li><a href="#o-que-sao" class="text-primary hover:underline">1. O que são Core Web Vitals?</a></li>
          <li><a href="#lcp" class="text-primary hover:underline">2. LCP (Largest Contentful Paint)</a></li>
          <li><a href="#inp" class="text-primary hover:underline">3. INP (Interaction to Next Paint)</a></li>
          <li><a href="#cls" class="text-primary hover:underline">4. CLS (Cumulative Layout Shift)</a></li>
          <li><a href="#otimizacao" class="text-primary hover:underline">5. Como otimizar?</a></li>
        </ul>
      </div>

      <h2 id="o-que-sao">O que são Core Web Vitals?</h2>
      <p>Core Web Vitals são um conjunto de métricas que o Google considera essenciais para a experiência do usuário na web. Elas medem velocidade de carregamento, interatividade e estabilidade visual.</p>

      <h2 id="lcp">LCP (Largest Contentful Paint)</h2>
      <p>Mede quanto tempo leva para o maior elemento de conteúdo visível (geralmente uma imagem ou título) aparecer na tela. O ideal é que seja <strong>menos de 2.5 segundos</strong>.</p>

      <h2 id="inp">INP (Interaction to Next Paint)</h2>
      <p>Substituiu o FID em 2024. Mede a rapidez com que a página responde a interações do usuário, como cliques e toques. Um bom INP é <strong>abaixo de 200ms</strong>.</p>

      <div class="my-8 p-6 bg-red-50 dark:bg-red-900/10 border-l-4 border-red-500 rounded-r-lg">
        <h4 class="text-red-700 dark:text-red-400 font-bold m-0 mb-2">🚫 Erro Comum</h4>
        <p class="m-0 text-sm">Carregar scripts pesados de terceiros (como chats ou analytics) antes do conteúdo principal. Isso destrói seu INP e LCP.</p>
      </div>

      <h2 id="cls">CLS (Cumulative Layout Shift)</h2>
      <p>Mede a estabilidade visual. Sabe quando você vai clicar em um botão e ele muda de lugar porque uma imagem carregou em cima? Isso é um CLS ruim. O ideal é <strong>menos de 0.1</strong>.</p>

      <h2 id="otimizacao">Como otimizar?</h2>
      <p>Para melhorar essas métricas, você precisa de um código limpo, imagens em formatos modernos (WebP) e um servidor rápido.</p>

      <div class="my-8 p-6 bg-green-50 dark:bg-green-900/10 border-l-4 border-green-500 rounded-r-lg">
        <h4 class="text-green-700 dark:text-green-400 font-bold m-0 mb-2">✅ Dica de Especialista</h4>
        <p class="m-0 text-sm">Use "lazy loading" para imagens abaixo da dobra, mas NUNCA para a imagem de destaque (LCP). A imagem principal deve carregar imediatamente.</p>
      </div>

      <p>Quer saber como está a saúde do seu site? <a href="/avaliar">Faça um teste de performance gratuito</a> agora mesmo.</p>
    `
  },
  {
    slug: "7-passos-oferta-irresistivel",
    title: "7 Passos para criar uma Oferta Irresistível",
    description: "Não adianta ter tráfego se sua oferta não converte. Aprenda a estruturar sua proposta de valor de forma magnética.",
    category: "Estratégia",
    author: "Equipe Site & Lead",
    authorRole: "Estrategistas Digitais",
    authorBio: "Especialistas em funis de vendas e arquitetura de informação, focados em maximizar o ROI de campanhas de tráfego pago.",
    publishedAt: "2025-07-10",
    updatedAt: "2025-07-12",
    readingTime: "8 min",
    coverImage: "https://images.unsplash.com/photo-1553729459-efe14ef6055d?auto=format&fit=crop&q=80&w=800",
    keywords: ["oferta irresistível", "copywriting", "vendas", "marketing", "conversão"],
    content: `
      <div id="toc" class="bg-secondary/20 p-6 rounded-lg mb-8 border border-secondary">
        <p class="font-bold text-lg mb-4">Neste artigo:</p>
        <ul class="space-y-2 list-none m-0 p-0">
          <li><a href="#promessa" class="text-primary hover:underline">1. A Grande Promessa</a></li>
          <li><a href="#publico" class="text-primary hover:underline">2. Conheça seu Público</a></li>
          <li><a href="#ancoragem" class="text-primary hover:underline">3. Ancoragem de Preço</a></li>
          <li><a href="#garantia" class="text-primary hover:underline">4. Inversão de Risco</a></li>
          <li><a href="#urgencia" class="text-primary hover:underline">5. Escassez e Urgência</a></li>
        </ul>
      </div>

      <h2 id="promessa">1. A Grande Promessa</h2>
      <p>Sua oferta precisa prometer um resultado claro e desejável. "Emagreça 5kg em 30 dias" é melhor do que "Programa de emagrecimento".</p>

      <h2 id="publico">2. Conheça seu Público</h2>
      <p>Você não vende carne para vegetariano. Entenda as dores e desejos profundos do seu cliente ideal.</p>

      <div class="my-8 p-6 bg-yellow-50 dark:bg-yellow-900/10 border-l-4 border-yellow-500 rounded-r-lg">
        <h4 class="text-yellow-700 dark:text-yellow-400 font-bold m-0 mb-2">💡 Insight</h4>
        <p class="m-0 text-sm">As pessoas compram com a emoção e justificam com a lógica. Fale primeiro com o coração.</p>
      </div>

      <h2 id="ancoragem">3. Ancoragem de Preço</h2>
      <p>Mostre o valor real do que está entregando antes de revelar o preço. Se o cliente acha que vale R$ 1.000 e você cobra R$ 200, é barato.</p>

      <h2 id="garantia">4. Inversão de Risco (Garantia)</h2>
      <p>Tire o peso das costas do cliente. "Se não gostar em 7 dias, devolvemos seu dinheiro". Isso aumenta drasticamente a conversão.</p>

      <h2 id="urgencia">5. Escassez e Urgência</h2>
      <p>Dê um motivo para ele comprar AGORA. "Vagas limitadas" ou "Desconto encerra hoje". Mas seja honesto!</p>

      <p>Precisa de ajuda para montar sua oferta? <a href="/avaliar">Agende uma consultoria estratégica</a>.</p>
    `
  },
  {
    slug: "backlinks-autoridade-google",
    title: "Backlinks: O segredo da autoridade no Google",
    description: "Descubra o que são backlinks, por que são vitais para o SEO e como consegui-los de forma ética e segura.",
    category: "SEO",
    author: "Equipe Site & Lead",
    authorRole: "Consultores de SEO",
    authorBio: "Ajudamos negócios locais a dominarem a primeira página do Google em suas regiões através de técnicas avançadas de SEO.",
    publishedAt: "2025-07-15",
    updatedAt: "2025-07-16",
    readingTime: "6 min",
    coverImage: "https://images.unsplash.com/photo-1562577309-4932fdd64cd1?auto=format&fit=crop&q=80&w=800",
    keywords: ["backlinks", "link building", "seo off-page", "autoridade de domínio"],
    content: `
      <div id="toc" class="bg-secondary/20 p-6 rounded-lg mb-8 border border-secondary">
        <p class="font-bold text-lg mb-4">Neste artigo:</p>
        <ul class="space-y-2 list-none m-0 p-0">
          <li><a href="#o-que-sao" class="text-primary hover:underline">1. O que são Backlinks?</a></li>
          <li><a href="#voto-confianca" class="text-primary hover:underline">2. O Voto de Confiança</a></li>
          <li><a href="#qualidade" class="text-primary hover:underline">3. Qualidade vs Quantidade</a></li>
          <li><a href="#como-conseguir" class="text-primary hover:underline">4. Como conseguir?</a></li>
        </ul>
      </div>

      <h2 id="o-que-sao">O que são Backlinks?</h2>
      <p>Backlinks são links de outros sites apontando para o seu. Para o Google, cada link é como um voto de confiança.</p>

      <h2 id="voto-confianca">O Voto de Confiança</h2>
      <p>Se o G1 ou a Forbes linkam para o seu site, o Google entende que você é uma autoridade. Se um site de spam linka, não vale nada (ou pode até atrapalhar).</p>

      <div class="my-8 p-6 bg-red-50 dark:bg-red-900/10 border-l-4 border-red-500 rounded-r-lg">
        <h4 class="text-red-700 dark:text-red-400 font-bold m-0 mb-2">🚫 Jamais Faça Isso</h4>
        <p class="m-0 text-sm">Nunca compre pacotes de "10.000 backlinks por R$ 50". Isso é Black Hat SEO e vai fazer seu site ser banido do Google.</p>
      </div>

      <h2 id="qualidade">Qualidade vs Quantidade</h2>
      <p>Um único link de um site relevante e com autoridade vale mais do que 1.000 links de sites irrelevantes. Foque em parceiros do seu nicho.</p>

      <h2 id="como-conseguir">Como conseguir?</h2>
      <p>A melhor forma é criar conteúdo incrível (como pesquisas, ferramentas gratuitas ou guias completos) que as pessoas queiram compartilhar naturalmente.</p>
      
      <p>Quer melhorar sua autoridade de domínio? <a href="/avaliar">Comece com um diagnóstico do seu perfil de links</a>.</p>
    `
  }
];

export function getPostBySlug(slug: string): BlogPost | undefined {
  return blogPosts.find((post) => post.slug === slug);
}

export function getPostsByCategory(categorySlug: string): BlogPost[] {
  // Simple slugify for category matching (assuming category slugs are kebab-case of category name)
  return blogPosts.filter(
    (post) => post.category.toLowerCase().replace(/\s+/g, '-') === categorySlug.toLowerCase()
  );
}

export function getAllPosts(): BlogPost[] {
  return blogPosts.sort((a, b) => new Date(b.publishedAt).getTime() - new Date(a.publishedAt).getTime());
}

export function getAllCategories(): string[] {
  return Array.from(new Set(blogPosts.map(post => post.category)));
}
