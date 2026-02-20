
import "dotenv/config";
import { storage } from "../server/storage";
import { db } from "../server/db";
import { reviewAndFixPost, generateBlogPost } from "../server/blog/generator";
import { validateSeo } from "../server/blog/seoGate";
import { BlogPost } from "../shared/schema";

async function verifyBackend() {
  console.log("--- Verifying Backend Connections & Flow ---");

  // 1. Check DB Connection
  try {
    console.log("1. Checking Database Connection...");
    const posts = await storage.listBlogPosts({ limit: 1 });
    console.log(`✅ Database connected. Found ${posts.length} posts.`);
  } catch (error) {
    console.error("❌ Database connection failed:", error);
    process.exit(1);
  }

  // 2. Check Serper Key
  console.log("\n2. Checking Serper API Key...");
  if (!process.env.SERPER_API_KEY) {
    console.error("❌ SERPER_API_KEY is missing in .env");
  } else {
    console.log("✅ SERPER_API_KEY is present.");
  }

  // 2.1 Check AI Config
  console.log("\n2.1 Checking AI Config...");
  const aiConfig = await storage.getSystemSetting("ai_config");
  console.log("   AI Config:", JSON.stringify(aiConfig, null, 2));


  // 3. Create a Test Post (with intentional errors)
  console.log("\n3. Creating Test Post for Review...");
  const testPostData = {
    title: "Test Post for AI Review " + Date.now(),
    slug: "test-post-review-" + Date.now(),
    content: `
      <h1>Test Post</h1>
      <p>This is a test post with missing H2s and short content.</p>
    `, // Missing H2s, short content
    metaTitle: "Test", // Too short
    metaDescription: "Test", // Too short
    excerpt: "Test excerpt",
    category: "tecnologia",
    author: "Tester",
    status: "review",
    createdAt: new Date(),
    updatedAt: new Date(),
    publishedAt: null,
    toc: [],
    internalLinks: [],
    readingTime: "1 min",
    seoParams: {
        validationErrors: [
            "Conteúdo muito curto (mínimo 1000 caracteres)",
            "Post deve ter pelo menos 4 seções H2",
            "Meta Title deve ter entre 40 e 60 caracteres"
        ]
    }
  };

  // Mocking the DB insert for the test script to avoid polluting DB? 
  // No, the user asked to verify backend connection, so I should use real DB but delete it after.
  
  let createdPost: BlogPost;
  try {
    // We need to cast because insert types are slightly different
    createdPost = await storage.createBlogPost(testPostData as any);
    console.log(`✅ Test Post created (ID: ${createdPost.id}). Status: ${createdPost.status}`);
  } catch (error) {
    console.error("❌ Failed to create test post:", error);
    process.exit(1);
  }

  // 4. Run Review on Test Post
  console.log("\n4. Running reviewAndFixPost (Real AI Call)...");
  console.log("   This might take a while (up to 50s)...");
  
  const startTime = Date.now();
  try {
    const errors = (createdPost.seoParams as any).validationErrors || [];
    const result = await reviewAndFixPost(createdPost, errors);
    
    const duration = (Date.now() - startTime) / 1000;
    console.log(`⏱️ Review finished in ${duration}s`);

    if (result.updates) {
        console.log("✅ AI returned updates:");
        console.log("   - Content updated?", !!result.updates.content);
        console.log("   - Meta Title updated?", !!result.updates.metaTitle);
        console.log("   - Meta Description updated?", !!result.updates.metaDescription);
        
        if (result.updates.metaTitle) console.log(`   - New Title: ${result.updates.metaTitle}`);
    } else {
        console.log("⚠️ AI returned NO updates (or failed silently). Error:", result.error);
    }

  } catch (error) {
    console.error("❌ reviewAndFixPost threw an error:", error);
  }

  // 5. Cleanup
  console.log("\n5. Cleaning up Test Post...");
  try {
    await storage.deleteBlogPost(createdPost.id);
    console.log("✅ Test Post deleted.");
  } catch (error) {
    console.error("❌ Failed to delete test post:", error);
  }

  console.log("\n--- Verification Complete ---");
  process.exit(0);
}

verifyBackend();
