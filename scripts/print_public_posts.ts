import "dotenv/config";
import { storage } from "../server/storage";

async function run() {
  console.log("Listing published posts for public blog...");
  const posts = await storage.listBlogPosts({ status: "published", limit: 50 });
  console.log("Count:", posts.length);
  for (const p of posts) {
    console.log("-", p.id, p.slug, "category:", p.category, "cover:", p.coverImage ? "yes" : "no");
  }
}

run().catch(e => {
  console.error("Error:", e);
  process.exit(1);
});
