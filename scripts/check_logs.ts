
import { storage } from "../server/storage";

async function main() {
  console.log("Fetching recent automation runs...");
  try {
    const runs = await storage.getAutomationRuns(10);
    console.log(`Found ${runs.length} runs.`);
    
    for (const run of runs) {
      console.log("---------------------------------------------------");
      console.log(`ID: ${run.id}`);
      console.log(`Status: ${run.status}`);
      console.log(`Started: ${run.startedAt}`);
      console.log(`Completed: ${run.completedAt}`);
      if (run.reason) {
        console.log(`REASON: ${run.reason}`);
      }
      if (run.generationSnapshot) {
        try {
          const snapshot = typeof run.generationSnapshot === 'string' 
            ? JSON.parse(run.generationSnapshot) 
            : run.generationSnapshot;
          if (snapshot) {
            console.log("IMAGE SNAPSHOT:");
            if (snapshot.unsplashResult) {
              console.log("  Provider:", snapshot.unsplashResult.provider || "unknown");
              console.log("  URL:", snapshot.unsplashResult.url || snapshot.unsplashResult.imageUrl || "n/a");
              if (snapshot.unsplashResult.reasons) console.log("  Reasons:", JSON.stringify(snapshot.unsplashResult.reasons));
            }
            if (snapshot.imageBrief) {
              console.log("  Brief:", JSON.stringify(snapshot.imageBrief));
            }
            if (snapshot.imageSearchTerms) {
              console.log("  Search Terms:", JSON.stringify(snapshot.imageSearchTerms));
            }
          }
        } catch (e) {
          console.log("IMAGE SNAPSHOT: <unparseable>");
        }
      }
      if (run.logs) {
        console.log("LOGS:");
        // logs might be a JSON array or string
        try {
            const logs = typeof run.logs === 'string' ? JSON.parse(run.logs) : run.logs;
            if (Array.isArray(logs)) {
                logs.forEach(log => console.log(`  [${log.timestamp}] ${log.level}: ${log.message}`));
            } else {
                console.log(run.logs);
            }
        } catch (e) {
            console.log(run.logs);
        }
      }
      if (run.postId) {
        try {
          const post = await storage.getBlogPost(run.postId);
          if (post) {
            console.log("POST SNAPSHOT:");
            console.log("  Post ID:", post.id);
            console.log("  Title:", post.title);
            console.log("  CoverImage:", post.coverImage || "<empty>");
          }
        } catch (e) {
          console.log("POST SNAPSHOT: <error>");
        }
      }
    }
  } catch (err) {
    console.error("Error fetching runs:", err);
  }
}

main().catch(console.error);
