
import "dotenv/config";
import { generateBlogPost } from "../server/blog/generator";

async function testGenerator() {
  console.log("Testing Blog Post Generator...");

  const params = {
    topic: "Como usar Inteligência Artificial para SEO em 2025",
    category: "SEO",
    targetTag: "AI SEO",
    ctaContext: "Consultoria de SEO com IA da Site & Lead",
    sources: [] // Let AI use general knowledge or I can provide a dummy source
  };

  try {
    const result = await generateBlogPost(params);
    
    console.log("Generation Complete!");
    console.log("Title:", result.title);
    console.log("Slug:", result.slug);
    console.log("Meta Title:", result.metaTitle);
    
    console.log("\n--- Image Brief ---");
    // We need to access imageBrief from the result if it's there. 
    // The interface GeneratedPost has imageSearchTerms, but the internal logic uses imageBrief.
    // Wait, GeneratedPost interface in generator.ts DOES NOT have imageBrief exposed in the return type yet?
    // Let's check the return type of generateBlogPost.
    // It returns GeneratedPost.
    // I modified generator.ts to return `imageSearchTerms: imageBrief?.searchTerms || []`.
    // But I didn't add `imageBrief` to the exported `GeneratedPost` interface.
    // So I might not see it in the result unless I cast it to any.
    
    if ((result as any).imageBrief) {
        console.log(JSON.stringify((result as any).imageBrief, null, 2));
    } else {
        console.log("No imageBrief found in result (might be hidden or not generated).");
    }

    console.log("\n--- Cover Image ---");
    console.log("URL:", result.coverImage);
    console.log("Unsplash/Serper Result:", JSON.stringify(result.unsplashResult, null, 2));

  } catch (error) {
    console.error("Generator Failed:", error);
  }
}

testGenerator();
