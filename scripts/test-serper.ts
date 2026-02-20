
import "dotenv/config";
import { searchSerperImage, ImageBrief } from "../server/lib/serper";

async function testSerper() {
  console.log("Testing Serper Image Search...");

  const brief: ImageBrief = {
    subject: "analytics dashboard on laptop",
    mustHave: ["laptop", "charts"],
    mustAvoid: ["people selfie", "text"],
    searchTerms: ["analytics dashboard", "marketing data"],
    style: "photo",
    mood: "professional"
  };

  console.log("Brief:", JSON.stringify(brief, null, 2));

  const result = await searchSerperImage(brief);

  if (result) {
    console.log("Success!");
    console.log("URL:", result.url);
    console.log("Title:", result.title);
    console.log("Reasoning:", result.reasoning);
    console.log("Source:", result.sourcePage);
  } else {
    console.error("Failed to find image.");
  }
}

testSerper();
