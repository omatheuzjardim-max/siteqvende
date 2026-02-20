
import "dotenv/config";
import { generateBlogPost } from "../server/blog/generator";
import { storage } from "../server/storage";

async function verifyCreation() {
  console.log("--- Verifying Creation Flow with Serper ---");

  // 1. Check Serper Key
  if (!process.env.SERPER_API_KEY) {
    console.error("❌ SERPER_API_KEY is missing");
    process.exit(1);
  }

  // 2. Mock AI Config (to use a faster model if possible, or just rely on existing)
  // We'll trust the existing config.

  // 3. Run Generation
  console.log("Generating post about 'Marketing Digital para Iniciantes'...");
  
  try {
      // Mocking sources to avoid fetching
      const params = {
          topic: "Marketing Digital para Iniciantes",
          category: "marketing",
          targetTag: "marketing-digital",
          sources: ["https://example.com/marketing-101"], // Mock source
          ctaContext: "Consultoria de Marketing"
      };

      // We need to intercept the AI call to return a mock response with imageBrief
      // OR we just run it for real if we want to test the prompt.
      // Given the timeout issues, let's mock the AI response part by overwriting callAI temporarily?
      // No, let's try to run it for real but with a very simple topic.
      
      const result = await generateBlogPost(params);
      
      console.log("\n✅ Generation Complete!");
      console.log("Title:", result.title);
      console.log("Cover Image:", result.coverImage);
      console.log("Image Brief:", JSON.stringify(result.imageBrief, null, 2));
      console.log("Unsplash/Serper Result:", JSON.stringify(result.unsplashResult, null, 2));

      if (result.imageBrief) {
          console.log("✅ Image Brief present.");
      } else {
          console.error("❌ Image Brief MISSING.");
      }

      if (result.coverImage && result.coverImage.includes("google")) { // Serper usually returns google images or similar
          console.log("✅ Cover image seems to come from Serper (or fallback).");
      }

  } catch (error) {
      console.error("❌ Generation failed:", error);
  }
}

verifyCreation();
