import "dotenv/config";
import { storage } from "../server/storage";
import { searchSerperImage } from "../server/lib/serper";

async function run() {
  console.log("Fixing cover image for latest SUCCESS run...");
  const runs = await storage.getAutomationRuns(10);
  const success = runs.find(r => r.status === "SUCCESS" && !!r.postId);
  if (!success) {
    console.error("No SUCCESS run with postId found.");
    return;
  }
  const postId = success.postId!;
  const post = await storage.getBlogPost(postId);
  if (!post) {
    console.error("Post not found:", postId);
    return;
  }
  let brief: any = undefined;
  try {
    const snapshot = typeof success.generationSnapshot === "string" 
      ? JSON.parse(success.generationSnapshot) 
      : success.generationSnapshot;
    brief = snapshot?.imageBrief;
  } catch (e) {
    console.warn("Could not parse generationSnapshot.");
  }
  
  const tags = post.category ? [post.category] : [];
  const serper = await searchSerperImage(brief || (post.title || "site"), tags);
  if (!serper || !serper.url) {
    console.error("Serper did not return an image URL. Please check SERPER_API_KEY.");
    return;
  }
  
  const updated = await storage.updateBlogPost(postId, { coverImage: serper.url });
  console.log("Updated post", postId, "coverImage:", updated?.coverImage);
}

run().catch(e => {
  console.error("Error:", e);
  process.exit(1);
});
