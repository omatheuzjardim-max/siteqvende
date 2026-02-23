import { fetchWithSecurity } from "../lib/fetcher";
import * as cheerio from "cheerio";
import OpenAI from "openai";
import { storage } from "../storage";
import { BLOG_CATEGORIES, CONTENT_FOCUS_EXAMPLES, DEFAULT_AI_MODEL, DEFAULT_OPENROUTER_MODEL } from "@shared/constants";
import { validateSeo } from "./seoGate";
import { searchUnsplashImage } from '../lib/unsplash';
import { searchSerperImage } from '../lib/serper';
import { BlogPost } from "@shared/schema";
const SOURCE_IDEA_CACHE = new Map<string, { points: string[], expires: number }>();
const IDEAS_TTL_MS = 6 * 60 * 60 * 1000;

export interface GenerateParams {
  topic: string;
  category: string;
  targetTag?: string; // New: Specific tag focus
  ctaContext?: string; // New: Context for the CTA
  sources: string[];
  existingPosts?: string[]; // Slugs or Titles to avoid linking to self? No, this is for context.
}

export interface GeneratedPost {
  title: string;
  slug: string;
  content: string; // HTML
  contentJson: any; // Structured blocks
  metaTitle: string;
  metaDescription: string;
  coverImage?: string; // New
  sourceRefs: { url: string; title: string; accessDate: string }[];
  relatedSlugs?: string[];
  imageSearchTerms?: string[];
  imageBrief?: any; // New: Full image brief for audit
  unsplashResult?: any;
}

async function fetchSourceContent(url: string): Promise<{ url: string; title: string; text: string; html: string } | null> {
  try {
    const timeout = new Promise<never>((_, reject) => 
      setTimeout(() => reject(new Error("Timeout")), 10000)
    );
    
    const htmlPromise = fetchWithSecurity(url);
    const html = await Promise.race([htmlPromise, timeout]) as string;

    const $ = cheerio.load(html);
    $("script, style, nav, footer, header, .ads, .sidebar").remove();
    
    const title = $("title").text().trim() || url;
    const text = $("body").text().replace(/\s+/g, " ").substring(0, 5000); 
    
    return { url, title, text, html };
  } catch (error) {
    console.error(`Error fetching source ${url}:`, error);
    return null;
  }
}

// Dynamic tag variants (algorithmic, no hardcode) and source ideas extraction
function buildTagVariants(tag: string): string[] {
  const base = tag.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "");
  const tokens = base.split(/[\s\.\-_/]+/).filter(Boolean);
  const variants = new Set<string>();
  variants.add(base);
  variants.add(tokens.join(" "));
  variants.add(tokens.join("-"));
  variants.add(tokens.join(""));
  if (tokens.length > 1) {
    for (let i = 0; i < tokens.length; i++) {
      const t = tokens[i];
      variants.add(t);
    }
  }
  return Array.from(variants);
}

export async function getSourceIdeasForTag(tag: string, sources: string[]): Promise<string> {
  const snippets: string[] = [];
  const lowerTag = tag.toLowerCase();
  const synonyms = buildTagVariants(lowerTag);

  for (const url of sources) {
    if (!url || !url.trim()) continue;
    try {
      const data = await fetchSourceContent(url);
      if (!data || !data.text) continue;

      const title = (data.title || data.url).trim().replace(/\s+/g, " ");
      const cacheKey = `${lowerTag}|${url}`;
      const now = Date.now();
      let points: string[] | null = null;

      const cached = SOURCE_IDEA_CACHE.get(cacheKey);
      if (cached && cached.expires > now) {
        points = cached.points;
      }

      if (!points) {
        points = [];
        try {
          const $ = cheerio.load(data.html);
          $("script, style, nav, footer, header, .ads, .sidebar").remove();
          const headingSelectors = ["h1", "h2", "h3"];
          const textLower = ($("body").text() || "").toLowerCase();
          const docRelevant = synonyms.some(term => textLower.includes(term));
          $(headingSelectors.join(",")).each((_, el) => {
            const h = $(el).text().trim().replace(/\s+/g, " ");
            const para = $(el).nextAll("p").first().text().trim().replace(/\s+/g, " ");
            const candidate = `${h}${para ? " — " + para : ""}`;
            const candLower = candidate.toLowerCase();
            if (docRelevant || synonyms.some(term => candLower.includes(term))) {
              points!.push(`- ${title}: ${candidate.substring(0, 300)}...`);
            }
          });
        } catch {}

        if (points.length < 3) {
          const text = data.text.replace(/\s+/g, " ");
          const sentences = text.split(/(?<=[.!?])\\s+/).map(s => s.trim());
          for (const s of sentences) {
            const sLower = s.toLowerCase();
            if (synonyms.some(term => sLower.includes(term))) {
              points.push(`- ${title}: ${s.substring(0, 300)}...`);
              if (points.length >= 6) break;
            }
          }
        }

        SOURCE_IDEA_CACHE.set(cacheKey, { points, expires: now + IDEAS_TTL_MS });
      }

      for (const p of points.slice(0, 3)) {
        snippets.push(p);
      }
    } catch {
      continue;
    }
  }

  if (!snippets.length) return "";
  return snippets.slice(0, 6).join("\\n");
}

// ... AI Config & Helper Functions (reuse existing logic or simplify imports if separated) ...
// For brevity in this full rewrite, I'm including the helper logic inline or assuming it's same as before.
// I will keep the existing AI Config logic to ensure compatibility.

export interface AIProviderConfig {
  provider: "openai" | "openrouter";
  apiKey: string;
  model: string;
  validated?: boolean;
}

export interface AIConfig {
  primary: AIProviderConfig;
  fallback1: AIProviderConfig;
  fallback2: AIProviderConfig;
}

async function getAIConfig(): Promise<AIConfig | null> {
  const config = await storage.getSystemSetting("ai_config");
  if (config && (config as any).primary) {
    return config as AIConfig;
  }
  // Legacy Fallback
  let apiKey = process.env.OPENAI_API_KEY;
  if (!apiKey) {
    const setting = await storage.getSystemSetting("openai_api_key");
    if (setting) {
        if (typeof setting === "string" && setting.startsWith("sk-")) apiKey = setting;
        else if ((setting as any).key) apiKey = (setting as any).key;
    }
  }
  if (apiKey) {
    return {
      primary: { provider: "openai", apiKey, model: "gpt-4o" },
      fallback1: { provider: "openai", apiKey: "", model: "" },
      fallback2: { provider: "openai", apiKey: "", model: "" }
    };
  }
  return null;
}

export async function callAI(systemPrompt: string, userPrompt: string, configOverride?: AIConfig, startIndex = 0, allowFallback = true): Promise<{ content: string, providerIndex: number, error?: string }> {
  const config = configOverride || await getAIConfig();
  if (!config) {
    console.log("No AI Config found.");
    return { content: "", providerIndex: -1, error: "No AI Config found" };
  }
  const allProviders = [config.primary, config.fallback1, config.fallback2];

  let lastError: string | undefined;

  const endIndex = allowFallback ? allProviders.length : startIndex + 1;

  for (let i = startIndex; i < endIndex; i++) {
    const providerConfig = allProviders[i];
    if (!providerConfig || !providerConfig.apiKey) continue;

    try {
      const isOpenRouter = providerConfig.provider === "openrouter";
      const baseURL = isOpenRouter ? "https://openrouter.ai/api/v1" : undefined;
      const model = providerConfig.model || (isOpenRouter ? DEFAULT_OPENROUTER_MODEL : DEFAULT_AI_MODEL);

      const openai = new OpenAI({ apiKey: providerConfig.apiKey, baseURL });
      
      // Add timeout to prevent hanging indefinitely (180 seconds for reasoning models)
      const timeoutPromise = new Promise<any>((_, reject) => 
          setTimeout(() => reject(new Error("AI Request Timeout (180s)")), 180000)
      );

      const responsePromise = openai.chat.completions.create({
        model,
        messages: [{ role: "system", content: systemPrompt }, { role: "user", content: userPrompt }],
        temperature: 0.7,
      });

      const response = await Promise.race([responsePromise, timeoutPromise]);

      const content = response.choices[0]?.message?.content || "";
      if (content) return { content, providerIndex: i };
    } catch (error: any) {
      console.error(`AI provider failed (${providerConfig.provider} at index ${i}):`, error);
      lastError = error.message || String(error);
      
      // If allowFallback is false, stop immediately
      if (!allowFallback) break;
    }
  }
  return { content: "", providerIndex: -1, error: lastError };
}

export async function callOpenAI(systemPrompt: string, userPrompt: string, configOverride?: AIConfig): Promise<string> {
  const { content } = await callAI(systemPrompt, userPrompt, configOverride);
  return content;
}


export const SYSTEM_PROMPT_TEMPLATE = `
    Você é um Editor Chefe de um blog de Marketing e Tecnologia.
    Sua missão é criar um artigo PROFISSIONAL, denso e otimizado para SEO.
    
    ESTRUTURA OBRIGATÓRIA (HTML):
    1. <h1>Título Otimizado (SEO)</h1>
    2. Introdução (Gatilho + Promessa).
    3. <h2>O que é {{topic}}?</h2>
    4. <h2>Quando usar (Cenários Reais)</h2> - Use <ul>
    5. <h2>Quando NÃO usar (Contra-indicações)</h2> - Use <ul>
    6. <h2>Erros comuns (Armadilhas)</h2>
    7. <h2>Passo a Passo / Como aplicar</h2>
    8. <h2>Conclusão</h2>
    9. <div class="cta-box">...</div> (Use o contexto abaixo para criar um CTA persuasivo).
    
    CONTEXTO DO CTA (Venda este serviço):
    "{{ctaContext}}"
    
    TAG PRINCIPAL: {{targetTag}}
    
    REGRAS VISUAIS (IMAGE BRIEF):
    - Analise o título e o conteúdo para definir a melhor imagem de capa.
    - Crie um "brief" visual detalhado para o motor de busca.
    - O campo "imageBrief" deve conter:
      - "style": (photo, illustration, 3d, diagram)
      - "subject": O objeto principal da imagem (ex: "analytics dashboard on laptop", "team meeting in modern office")
      - "mood": (clean, professional, tech, corporate)
      - "mustHave": Lista de elementos obrigatórios (ex: ["laptop", "charts"])
      - "mustAvoid": Lista de elementos proibidos (ex: ["people selfie", "text", "messy"])
      - "searchTerms": 3 termos de busca em inglês (ex: ["analytics dashboard", "business meeting", "marketing strategy"])
    
    Retorne APENAS JSON:
    {
      "htmlContent": "...",
      "metaTitle": "...", 
      "metaDescription": "...",
      "slug": "...",
      "imageBrief": {
        "style": "...",
        "subject": "...",
        "mood": "...",
        "mustHave": ["..."],
        "mustAvoid": ["..."],
        "searchTerms": ["..."]
      },
      "relatedSlugs": []
    }
  `;

export async function generateBlogPost(params: GenerateParams): Promise<GeneratedPost> {
  console.log(`[Generator] Starting generation for: ${params.topic}`);

  const sourceContents = [];
  const sourceRefs = [];
  for (const url of params.sources) {
    if (!url.trim()) continue;
    const data = await fetchSourceContent(url);
    if (data) {
      sourceContents.push(data);
      try {
        const domain = new URL(data.url).hostname.replace(/^www\./, "");
        const t = (data.title || data.url).trim().replace(/\s+/g, " ");
        const short = t.length > 120 ? (t.substring(0, 117) + "...") : t;
        const cleanedTitle = `${domain} – ${short}`;
        sourceRefs.push({ url: data.url, title: cleanedTitle, accessDate: new Date().toISOString() });
      } catch {
        sourceRefs.push({ url: data.url, title: data.title || data.url, accessDate: new Date().toISOString() });
      }
    }
  }

  // 2. Construct Prompt (With CTA Context & Unsplash logic)
  const systemPrompt = SYSTEM_PROMPT_TEMPLATE
    .replace("{{topic}}", params.topic)
    .replace("{{ctaContext}}", params.ctaContext || "Nossos serviços de tecnologia e marketing.")
    .replace("{{targetTag}}", params.targetTag || params.category);

  const userPrompt = `
    Escreva sobre: ${params.topic}.
    
    FONTES DE PESQUISA (PRIORIDADE MÁXIMA):
    As informações abaixo devem ser a base principal do artigo. Use seu conhecimento geral apenas para conectar os pontos, formatar ou preencher lacunas óbvias. NÃO contradiga as fontes.
    
    ${sourceContents.map((s, i) => `[Fonte ${i+1}: ${s.title}]
    ${s.text.substring(0, 2500)}...
    `).join("\n\n")}
  `;

  // 3. First Pass Generation
  let generationResult = await callAI(systemPrompt, userPrompt);
  let result = parseJson(generationResult.content);
  
  if (!result) return mockFallback(params, generationResult.error || "Failed to parse AI response");

  // 4. "Editor Chefe" - Auto-Correction Loop (1 Pass)
  const validation = validateSeo({
    title: result.metaTitle,
    content: result.htmlContent,
    metaTitle: result.metaTitle,
    metaDescription: result.metaDescription
  });

  if (!validation.isValid) {
    console.log("[Editor Chefe] Validations failed. Requesting fixes:", validation.errors);
    
    // Determine Fallback Provider (Next in line)
    const currentProviderIndex = generationResult.providerIndex;
    const nextProviderIndex = currentProviderIndex + 1;
    
    console.log(`[Editor Chefe] Switching to provider index ${nextProviderIndex} for review (Current: ${currentProviderIndex})`);

    const fixPrompt = `
      O artigo gerado tem problemas de SEO/Estrutura. Corrija-os mantendo o conteúdo rico.
      
      JSON ATUAL GERADO (use como base e preserve os campos úteis, especialmente "imageBrief"):
      ${JSON.stringify(result)}
      
      ERROS A CORRIGIR:
      ${validation.errors.map(e => `- ${e}`).join("\n")}
      
      ${validation.warnings.map(w => `- ${w}`).join("\n")}
      
      Regras:
      - Preserve "imageBrief" e "relatedSlugs" se já estiverem coerentes.
      - Corrija apenas o necessário para passar na validação.
      - Retorne o JSON completo corrigido.
    `;
    
    // Try with next provider
    let fixedGeneration = await callAI(systemPrompt, fixPrompt, undefined, nextProviderIndex);
    
    // If next provider failed or wasn't available, fallback to primary (0)
    if (!fixedGeneration.content) {
        console.log("[Editor Chefe] Next provider unavailable. Falling back to Primary for fixes.");
        fixedGeneration = await callAI(systemPrompt, fixPrompt, undefined, 0);
    }

    const fixedResult = parseJson(fixedGeneration.content);
    if (fixedResult) {
      // SAFE MERGE: Only overwrite if fixedResult has valid content
      if (fixedResult.htmlContent && fixedResult.htmlContent.length > 50) {
          result = fixedResult; // Accept fixes
          console.log("[Editor Chefe] Fixes applied successfully.");
      } else {
          console.warn("[Editor Chefe] Fixed result had empty content. Discarding fixes to preserve original.");
          // We can at least try to apply metadata fixes if content failed
          if (fixedResult.metaTitle) result.metaTitle = fixedResult.metaTitle;
          if (fixedResult.metaDescription) result.metaDescription = fixedResult.metaDescription;
      }
    }
  }

  // 5. Image Generation (Serper -> Unsplash -> Fallback)
  let coverImage = "";
  let imageResult: any = null;
  
  // Extract brief or fallback to legacy search terms
  let imageBrief = result.imageBrief || (result.imageSearchTerms ? { searchTerms: result.imageSearchTerms } : null);

  // Deterministic Fallback if Brief is Weak/Missing
  if (!imageBrief || !imageBrief.subject || imageBrief.subject.length < 3) {
      console.log("[Generator] Image Brief weak or missing. Applying deterministic fallback based on title.");
      imageBrief = imageBrief || { searchTerms: [] };
      if (!Array.isArray(imageBrief.searchTerms)) imageBrief.searchTerms = [];
      if (!Array.isArray(imageBrief.mustHave)) imageBrief.mustHave = [];
      if (!Array.isArray(imageBrief.mustAvoid)) imageBrief.mustAvoid = [];
      
      const t = params.topic.toLowerCase();
      
      // Heuristics
      // Intent detection
      const isHowTo = t.includes("como") || t.includes("tutorial") || t.includes("passo a passo") || t.includes("guia");
      const isConcept = t.includes("o que é") || t.includes("conceito") || t.includes("arquitetura") || t.includes("significa");
      const isComparison = t.includes("vs") || t.includes("diferença") || t.includes("melhores");

      if (t.includes("ga4") || t.includes("analytics") || t.includes("tag manager") || t.includes("dados")) {
          imageBrief.subject = "analytics dashboard on laptop screen";
          imageBrief.style = isConcept ? "illustration" : "photo"; // Concept = Illustration, How-to = Photo
          imageBrief.searchTerms.unshift("analytics dashboard", "data visualization");
          imageBrief.mustHave = ["dashboard", "graph"];
          imageBrief.mustAvoid = ["people meeting", "handshake"];
      } else if (t.includes("wordpress") || t.includes("plugin") || t.includes("tema")) {
                imageBrief.subject = "wordpress admin dashboard on laptop";
                imageBrief.style = "photo";
                imageBrief.searchTerms.unshift("wordpress dashboard", "web development");
                imageBrief.mustHave = ["wordpress"];
            } else if (t.includes("landing page") || t.includes("pagina de vendas") || t.includes("página de vendas")) {
                imageBrief.subject = "high converting landing page wireframe on laptop";
                imageBrief.style = isConcept ? "illustration" : "photo";
                imageBrief.searchTerms.unshift("landing page conversion design", "website conversion optimization");
                imageBrief.mustHave = ["landing page", "cta"];
                imageBrief.mustAvoid = ["wordpress admin", "code editor"];
            } else if (t.includes("schema") || t.includes("structured data") || t.includes("rich snippet")) {
                imageBrief.subject = "structured data schema diagram on screen";
                imageBrief.style = "illustration"; 
                imageBrief.searchTerms.unshift("schema.org markup", "structured data graph", "seo technical");
                imageBrief.mustHave = ["diagram", "graph", "nodes"];
                imageBrief.mustAvoid = ["code", "laptop only", "random programming"];
            } else if (t.includes("seo") || t.includes("ranking") || t.includes("google") || t.includes("serp")) {
                imageBrief.subject = "google search results page on monitor";
                imageBrief.style = isComparison ? "illustration" : "photo"; 
                imageBrief.searchTerms.unshift("google search results", "seo analysis");
                imageBrief.mustHave = ["search results", "google"];
      } else if (t.includes("ads") || t.includes("campanha") || t.includes("tráfego")) {
          imageBrief.subject = "marketing campaign performance graph";
          imageBrief.style = "illustration";
          imageBrief.searchTerms.unshift("digital marketing growth", "ad performance chart");
          imageBrief.mustHave = ["chart", "growth"];
      } else {
          imageBrief.subject = "modern office desk with laptop and coffee";
          imageBrief.style = "photo";
          imageBrief.searchTerms.unshift("modern office workspace", "business laptop");
      }
      
      console.log(`[Generator] Fallback Brief Applied: ${JSON.stringify(imageBrief)}`);
  }

  // Ensure we always have at least one search term for Serper/Unsplash
  if (imageBrief) {
      if (!Array.isArray(imageBrief.searchTerms)) {
          imageBrief.searchTerms = [];
      }
      if (imageBrief.searchTerms.length === 0) {
          if (imageBrief.subject && imageBrief.subject.length > 0) {
              imageBrief.searchTerms.push(imageBrief.subject);
          }
          if (!imageBrief.searchTerms.length) {
              imageBrief.searchTerms.push(params.topic);
          } else {
              imageBrief.searchTerms.push(params.topic);
          }
      }
  }

  if (imageBrief && imageBrief.searchTerms && imageBrief.searchTerms.length > 0) {
      const query = imageBrief.searchTerms[0] || params.topic;
      const tags = params.targetTag ? [params.targetTag] : [];

      // 1. Try Serper (Brand Safe + Smart Scoring)
      const serperData = await searchSerperImage(imageBrief, tags);
      
      if (serperData) {
          coverImage = serperData.url;
          imageResult = { provider: "serper", ...serperData, query: imageBrief.searchTerms[0] };
      } 
      // 2. Try Unsplash (Fallback)
      else {
          console.log("Serper returned no safe image (or key missing). Trying Unsplash...");
          const unsplashData = await searchUnsplashImage(query, tags);
          
          if (unsplashData) {
             coverImage = unsplashData.url;
             imageResult = { provider: "unsplash", ...unsplashData, query };
          } else {
             // 3. Final Fallback (Placeholder)
             coverImage = "https://placehold.co/1200x630/e2e8f0/1e293b.png?text=Site%20%26%20Lead";
             imageResult = { provider: "placeholder", url: coverImage };
          }
      }
  }

  // 6. Final Assembly
  return {
    title: result.metaTitle || params.topic,
    slug: result.slug || params.topic.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
    content: result.htmlContent || "", // Ensure content is never undefined
    contentJson: {}, // Parsing HTML to blocks could be done here if needed
    metaTitle: result.metaTitle,
    metaDescription: result.metaDescription,
    coverImage: coverImage, 
    sourceRefs,
    relatedSlugs: result.relatedSlugs || [],
    imageSearchTerms: imageBrief?.searchTerms || [],
    imageBrief: imageBrief, // Return the brief
    unsplashResult: imageResult // Mapping to 'unsplashResult' key for compatibility, but content has provider info
  };
}

export async function reviewAndFixPost(post: BlogPost, validationErrors: string[]): Promise<{ updates: Partial<BlogPost> | null, error?: string }> {
  console.log(`[ReviewAndFix] Starting fix for post: ${post.title} (ID: ${post.id})`);
  console.log(`[ReviewAndFix] Errors to fix: ${JSON.stringify(validationErrors)}`);

  // Analyze errors to determine if we need to regenerate HTML
  // Errors that require HTML changes: "H2", "seção", "Conteúdo", "links internos", "CTA"
  const contentErrors = validationErrors.filter(e => 
    e.includes("H2") || 
    e.includes("seção") || 
    e.includes("Conteúdo") || 
    e.includes("links") || 
    e.includes("CTA")
  );
  
  const isContentValid = contentErrors.length === 0;
  console.log(`[ReviewAndFix] Content valid? ${isContentValid}. (Only Metadata fix needed: ${isContentValid})`);

  // Construct System Prompt (Reusing the template to ensure structure is maintained)
  const systemPrompt = SYSTEM_PROMPT_TEMPLATE
    .replace("{{topic}}", post.title)
    .replace("{{ctaContext}}", "Conteúdo otimizado para conversão.") // Generic if missing
    .replace("{{targetTag}}", post.category);

  // Construct Fix Prompt
  const userPrompt = `
    O artigo abaixo foi gerado mas falhou na validação de SEO/Qualidade.
    
    TÍTULO: ${post.title}
    
    ${!isContentValid ? `CONTEÚDO ATUAL (HTML):\n${post.content}` : "CONTEÚDO ATUAL (HTML): (Omitido pois não requer alterações)"}
    
    ERROS A CORRIGIR (PRIORIDADE TOTAL):
    ${validationErrors.map(e => `- ${e}`).join("\n")}
    
    INSTRUÇÕES:
    1. Analise os erros.
    2. Se o erro for apenas em Meta Title ou Meta Description, APENAS gere os novos valores.
    3. Se o erro exigir mudança no texto (ex: falta H2), reescreva APENAS se necessário.
    4. IMPORTANTE: Se o HTML (conteúdo) não precisar de alterações, NÃO O RETORNE no JSON (ou retorne null). Isso economiza tempo.
    5. SEJA EXTRETAMENTE CONCISO. Evite blocos <think> muito longos se possível.
    
    Retorne JSON com APENAS os campos alterados:
    {
      "htmlContent": "...", // OMITIR SE NÃO HOUVER MUDANÇA
      "metaTitle": "...",   // Retornar sempre se houver erro ou para garantir
      "metaDescription": "..." // Retornar sempre se houver erro ou para garantir
    }
  `;

  // Determine best model for the job
  // We will use the PRIMARY provider (Index 0) to ensure consistency and avoid rate-limited fallbacks causing delays.
  console.log("[ReviewAndFix] Using Primary Provider (Index 0).");
  const startTime = Date.now();
  
  // Force Primary (Index 0) initially, but allow fallback if it fails fast (like 429)
  // We passed 'false' before to avoid long timeouts, but for 429s we want to try others.
  let result = await callAI(systemPrompt, userPrompt, undefined, 0, true);
  
  console.log(`[ReviewAndFix] AI finished in ${(Date.now() - startTime) / 1000}s. Success: ${!!result.content}`);

  if (!result.content) {
      console.error("[ReviewAndFix] Failed to get response from AI provider.", result.error);
      
      // Customize error message for frontend
      let errorMsg = "IA não retornou resposta (Timeout ou Erro)";
      if (result.error?.includes("429") || result.error?.includes("Rate limit")) {
          errorMsg = "IA sobrecarregada (Rate Limit). Tente novamente em alguns instantes.";
      } else if (result.error?.includes("Timeout")) {
          errorMsg = "IA demorou muito para responder (Timeout). Tente um texto menor ou outro modelo.";
      }
      
      return { updates: null, error: errorMsg };
  }

  const fixedData = await parseJson(result.content);
  if (!fixedData) {
      console.error("[ReviewAndFix] Failed to parse JSON response:", result.content.substring(0, 100));
      return { updates: null, error: "Erro ao processar resposta da IA (JSON inválido)" };
  }

  console.log("[ReviewAndFix] Successfully parsed fixes:", Object.keys(fixedData));

  // Map to Partial<BlogPost>
  return {
    updates: {
      content: fixedData.htmlContent || undefined, // undefined means "do not update" in Partial
      metaTitle: fixedData.metaTitle || post.metaTitle,
      metaDescription: fixedData.metaDescription || post.metaDescription,
    },
    error: undefined
  };
}

export function parseJson(raw: string): any {
  let clean = raw.trim();
  console.log("DEBUG: parseJson called. Raw length:", raw.length);
  console.log("DEBUG: Raw start:", raw.substring(0, 100));
  
  try {
    // 1. Extract from Markdown code block (priority)
    const codeBlockMatch = clean.match(/```json([\s\S]*?)```/);
    if (codeBlockMatch) {
        clean = codeBlockMatch[1].trim();
    } else {
        // Fallback: simple removal
        clean = clean.replace(/```json\s*/g, "").replace(/```/g, "");
    }
    
    // 2. Remove <think>...</think> blocks (DeepSeek R1)
    clean = clean.replace(/<think>[\s\S]*?<\/think>/g, "").trim();
    
    // 3. Find first '{' and last '}'
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    
    if (start !== -1 && end !== -1) {
        clean = clean.substring(start, end + 1);
    }

    return JSON.parse(clean);
  } catch (e) {
    console.error("JSON Parse Error.");
    console.error("Error Details:", e);
    console.error("Cleaned Input:", clean); 
    console.error("Raw Input (first 200):", raw.substring(0, 200) + "...");
    return null;
  }
}

export async function suggestTopic(category: string, context: string = "", avoidTitles: string[] = []): Promise<string> {
  const categoryId = BLOG_CATEGORIES.find(c => c.label === category)?.id;
  const focusExamples = categoryId ? CONTENT_FOCUS_EXAMPLES[categoryId] : [];
  
  const systemPrompt = `
    Atue como Estrategista de Conteúdo.
    Sugira 1 Título de Artigo INÉDITO para a categoria: ${category}.
    
    Contexto Extra: ${context}
    
    EVITE REPETIR estes temas recentes:
    ${avoidTitles.slice(0, 30).map(t => `- ${t}`).join("\n")}
    
    Estilo desejado:
    ${focusExamples.map(e => `- ${e}`).join("\n")}
    
    Retorne APENAS o título.
  `;
  
  return (await callOpenAI(systemPrompt, "Sugira um título agora."))?.replace(/"/g, "").trim() || `Guia sobre ${category}`;
}

export async function validateConnection(providerConfig: AIProviderConfig): Promise<{ ok: boolean, message?: string, response?: string }> {
  try {
    // Create a temporary full config for the callAI function to satisfy the interface
    const tempConfig: AIConfig = {
      primary: providerConfig,
      fallback1: { provider: "openai", apiKey: "", model: "" },
      fallback2: { provider: "openai", apiKey: "", model: "" }
    };

    // Use callAI directly with allowFallback=false to test only the primary provider
    const { content, error } = await callAI("Are you there?", "Ping", tempConfig, 0, false);
    
    if (content) {
      return { ok: true, response: content };
    }
    return { ok: false, message: error || "No response content received" };
  } catch (error: any) {
    console.error("Connection validation failed:", error);
    return { ok: false, message: error.message || String(error) };
  }
}

function mockFallback(params: GenerateParams, errorMsg?: string): GeneratedPost {
    return {
        title: `MOCK: ${params.topic}`,
        slug: "mock-post",
        content: `<h1>Erro na Geração IA</h1>
        <p>A inteligência artificial não retornou conteúdo válido.</p>
        <p><strong>Detalhe do Erro:</strong> ${errorMsg || "Desconhecido"}</p>
        <p>Verifique a chave de API (Settings) ou o modelo selecionado.</p>
        <hr>
        <p>Este é um post de fallback para evitar que a automação trave completamente.</p>`,
        contentJson: [],
        metaTitle: "Erro na Geração - Verificar Logs",
        metaDescription: `Falha ao gerar conteúdo para ${params.topic}. Erro: ${errorMsg}`,
        sourceRefs: [],
        coverImage: "https://placehold.co/1200x630/e2e8f0/1e293b.png?text=Erro+na+Geração"
    };
}
