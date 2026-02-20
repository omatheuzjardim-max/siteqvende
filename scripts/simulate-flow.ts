
import "dotenv/config";
import { searchSerperImage } from "../server/lib/serper";
import { searchUnsplashImage } from "../server/lib/unsplash";
import { validateSeo } from "../server/blog/seoGate";
// No schema imports needed in this simulation script

// Mock AI Response (Intentionally flawed for SEO to trigger review)
const mockAIResponse = {
  title: "Como usar Inteligência Artificial para SEO em 2025",
  slug: "como-usar-ia-seo-2025",
  content: `
    <h1>Como usar Inteligência Artificial para SEO em 2025</h1>
    <p>A inteligência artificial está mudando o jogo do SEO.</p>
    <h2>O que é IA no SEO?</h2>
    <p>É o uso de algoritmos...</p>
    <h2>Conclusão</h2>
    <p>O futuro é agora.</p>
  `, // Missing "Quando usar", "Erros comuns", etc.
  metaTitle: "IA para SEO 2025",
  metaDescription: "Aprenda a usar IA para SEO.",
  imageBrief: {
    style: "photo",
    subject: "futuristic data analytics dashboard with AI glowing nodes",
    mood: "tech, innovative, clean",
    mustHave: ["dashboard", "data"],
    mustAvoid: ["robot holding a sign", "cartoon"],
    searchTerms: ["AI analytics dashboard", "future technology data", "artificial intelligence business"]
  }
};

async function simulateFlow() {
  console.log("--- Simulating AI Blog Post Generation Flow (Manual Step-by-Step) ---");

  // Step 1: Content Generation (Mocked)
  console.log("\nStep 1: AI generates content (Mocked)...");
  console.log("Title:", mockAIResponse.title);
  console.log("Meta Title:", mockAIResponse.metaTitle);
  
  // Step 2: Validation
  console.log("\nStep 2: Validating SEO...");
  const validation = validateSeo({
    title: mockAIResponse.title,
    content: mockAIResponse.content,
    metaTitle: mockAIResponse.metaTitle,
    metaDescription: mockAIResponse.metaDescription
  });

  if (!validation.isValid) {
    console.log("❌ Validation Failed (Expected):");
    validation.errors.forEach(e => console.log(`  - ${e}`));
    
    // Step 3: Review Logic (Simulated)
    console.log("\nStep 3: Reviewing and Fixing Post (Simulating AI Fix)...");
    
    const contentErrors = validation.errors.filter(e => 
      e.includes("H2") || 
      e.includes("seção") || 
      e.includes("Conteúdo") || 
      e.includes("links") || 
      e.includes("CTA")
    );
    
    const isContentValid = contentErrors.length === 0;
    console.log(`[Review Logic] Content valid? ${isContentValid}. (Only Metadata fix needed: ${isContentValid})`);

    // Mock AI Fix Response
    const mockFixResponse = {
      htmlContent: `
        <h1>Como usar Inteligência Artificial para SEO em 2025</h1>
        <p>A inteligência artificial está mudando o jogo do SEO.</p>
        <h2>O que é IA no SEO?</h2>
        <p>É o uso de algoritmos...</p>
        <h2>Quando usar IA no SEO</h2>
        <ul><li>Para gerar ideias</li><li>Para otimizar meta tags</li></ul>
        <h2>Quando NÃO usar</h2>
        <ul><li>Para escrever conteúdo sensível sem revisão</li></ul>
        <h2>Erros comuns</h2>
        <p>Confiar cegamente na IA.</p>
        <h2>Conclusão</h2>
        <p>O futuro é agora.</p>
        <div class="cta-box">Fale conosco para implementar IA.</div>
      `,
      metaTitle: "Como usar IA para SEO em 2025: Guia Completo",
      metaDescription: "Descubra como a Inteligência Artificial pode revolucionar sua estratégia de SEO em 2025. Guia completo com dicas, ferramentas e erros comuns."
    };

    console.log("[Review Logic] Applying fixes...");
    const updatedPost = {
      ...mockAIResponse,
      content: mockFixResponse.htmlContent,
      metaTitle: mockFixResponse.metaTitle,
      metaDescription: mockFixResponse.metaDescription
    };

    // Re-validate
    const revalidation = validateSeo(updatedPost);
    if (revalidation.isValid) {
      console.log("✅ Post fixed and validated successfully!");
    } else {
      console.log("❌ Post still invalid after fix:");
      revalidation.errors.forEach(e => console.log(`  - ${e}`));
    }

  } else {
    console.log("✅ Validation Passed (Unexpected for this test).");
  }

  // Step 4: Image Generation
  console.log("\nStep 4: Processing Image Brief...");
  
  let coverImage = "";
  let imageResult = null;
  const imageBrief = mockAIResponse.imageBrief;

  // Logic copied from generator.ts
  if (imageBrief && imageBrief.searchTerms && imageBrief.searchTerms.length > 0) {
      console.log("Searching Serper with brief...");
      
      // 1. Try Serper
      const serperData = await searchSerperImage(imageBrief);
      
      if (serperData) {
          console.log("✅ Serper found an image!");
          coverImage = serperData.url;
          imageResult = { provider: "serper", ...serperData };
      } else {
          console.log("❌ Serper returned no safe image. Trying Unsplash...");
          
          // 2. Try Unsplash (Fallback)
          const query = imageBrief.searchTerms[0];
          const unsplashData = await searchUnsplashImage(query);
          
          if (unsplashData) {
             console.log("✅ Unsplash found an image!");
             coverImage = unsplashData.url;
             imageResult = { provider: "unsplash", ...unsplashData, query };
          } else {
             console.log("⚠️ No image found. Using Placeholder.");
             coverImage = "https://placehold.co/1200x630/e2e8f0/1e293b.png?text=Site%20%26%20Lead";
             imageResult = { provider: "placeholder", url: coverImage };
          }
      }
  }

  console.log("\n--- Final Result ---");
  console.log("Cover Image URL:", coverImage);
  if (imageResult) {
      console.log("Provider:", (imageResult as any).provider);
      if ((imageResult as any)?.reasoning) console.log("Reasoning:", (imageResult as any).reasoning);
      if ((imageResult as any)?.credit) console.log("Credit:", (imageResult as any).credit);
  }
}

simulateFlow();
