
import { storage } from "../server/storage";
import { generateBlogPost, reviewAndFixPost } from "../server/blog/generator";
import { validateSeo } from "../server/blog/seoGate";
import { db } from "../server/db";
import { sql } from "drizzle-orm";

async function main() {
  console.log("🚀 Starting Full Flow Simulation...");

  // 0. Ensure Clean State (Optional: Delete test post if exists)
  // We'll just create a new one with a unique slug
  const uniqueId = Date.now();
  const slug = `simulation-test-${uniqueId}`;

  console.log(`\n📦 Step 1: Simulating Post Creation (Manual/Mocked AI)`);
  
  // We simulate what /api/admin/blog/generate does, but with a MOCKED AI result 
  // to isolate the "Backend Connection" check from "AI Provider" instability.
  // We WANT to verify that IF the AI returns X, the Backend saves X correctly.
  
  const mockGeneratedContent = {
    title: "Simulated AI Post " + uniqueId,
    slug: slug,
    content: `
      <h1>Simulated AI Post</h1>
      <p>Intro...</p>
      <h2>Section 1</h2>
      <p>Content...</p>
      <div class="cta-box">CTA</div>
    `, // Intentionally SHORT to trigger "Content too short" error? 
       // No, let's make it ALMOST valid but with one specific error to test Review.
       // Error: Meta Title too short (Simulated)
    metaTitle: "Too Short", 
    metaDescription: "A description that is long enough to be valid.",
    imageBrief: {
        style: "photo",
        subject: "test subject",
        mustHave: ["test"],
        searchTerms: ["test search"]
    },
    relatedSlugs: []
  };

  // Create the post in DB (mimicking routes.ts logic)
  const validation1 = validateSeo({
      ...mockGeneratedContent,
      contentJson: {},
      internalLinks: []
  } as any);

  console.log(`   Validation Result (Creation): isValid=${validation1.isValid}`);
  console.log(`   Errors: ${validation1.errors.join(", ")}`);

  const createdPost = await storage.createBlogPost({
    ...mockGeneratedContent,
    category: "Simulation",
    excerpt: "Simulated excerpt",
    author: "Simulator",
    status: validation1.isValid ? "draft" : "review",
    contentJson: {},
    toc: [],
    internalLinks: [],
    readingTime: "1 min",
    seoParams: {
        validationErrors: validation1.errors,
        imageBrief: mockGeneratedContent.imageBrief
    }
  });

  console.log(`✅ Post Created in DB. ID: ${createdPost.id}, Status: ${createdPost.status}`);
  
  // Verify ImageBrief saved
  const savedSeo = createdPost.seoParams as any;
  if (savedSeo?.imageBrief?.subject === "test subject") {
      console.log(`✅ ImageBrief saved correctly.`);
  } else {
      console.error(`❌ ImageBrief NOT saved correctly!`, savedSeo);
  }

  // ---------------------------------------------------------
  
  console.log(`\n🔧 Step 2: Simulating "Revisar com IA" (Review & Fix)`);
  
  if (createdPost.status !== 'review') {
      console.log("⚠️ Post wasn't in review mode. Forcing 'review' status for test.");
      await storage.updateBlogPost(createdPost.id, { status: 'review' });
  }

  // Now we call the REAL reviewAndFixPost function but we might hit the AI timeout.
  // To verify the "Flow" and "Backend Connection" without waiting 3 minutes, 
  // we will MOCK the AI call inside reviewAndFixPost OR we just assume it works 
  // and test the DB update logic manually if we can't call real AI.
  
  // However, the user wants to find errors in the AI flow too.
  // Let's TRY to call it. If it fails, we catch it.
  
  try {
      console.log("   Calling reviewAndFixPost (Real AI)...");
      const errors = (createdPost.seoParams as any).validationErrors || ["Meta Title muito curto"];
      
      // We are passing the post object. 
      // NOTE: reviewAndFixPost calls `callAI` internally.
      
      const fixResult = await reviewAndFixPost(createdPost, errors);
      
      if (fixResult.error) {
          console.error(`❌ Review failed with error: ${fixResult.error}`);
      } else if (fixResult.updates) {
          console.log(`✅ Review returned updates!`);
          console.log(`   Updates:`, fixResult.updates);
          
          // Simulate the Route Handler logic
          const updatedContent = fixResult.updates.content || createdPost.content;
          
          const newValidation = validateSeo({
            ...createdPost,
            ...fixResult.updates,
            content: updatedContent
          });
          
          console.log(`   New Validation: isValid=${newValidation.isValid}`);
          
          const updatedPost = await storage.updateBlogPost(createdPost.id, {
              ...fixResult.updates,
              status: newValidation.isValid ? "draft" : "review",
              seoParams: {
                  ...savedSeo,
                  validationErrors: newValidation.errors
              }
          });
          
          console.log(`✅ DB Updated. New Status: ${updatedPost.status}`);
          console.log(`   New Meta Title: ${updatedPost.metaTitle}`);
      } else {
          console.log("⚠️ No updates returned (AI thought it was fine?)");
      }

  } catch (e) {
      console.error("❌ Exception during Review step:", e);
  }

  console.log("\n🏁 Simulation Complete.");
  process.exit(0);
}

main().catch(console.error);
