
import "dotenv/config";
import { parseJson } from "../server/blog/generator";

async function verifyJsonParsing() {
  console.log("--- Verifying JSON Parsing with <think> blocks ---");

  const deepSeekResponse = `
    <think>
    Here is my thought process:
    1. The user wants to fix the post.
    2. I need to return JSON.
    3. The meta title is too short.
    </think>
    \`\`\`json
    {
      "metaTitle": "New Optimized Title",
      "metaDescription": "New description"
    }
    \`\`\`
  `;

  const parsed = await parseJson(deepSeekResponse);
  console.log("Input:", deepSeekResponse);
  console.log("Parsed:", parsed);

  if (parsed && parsed.metaTitle === "New Optimized Title") {
      console.log("✅ JSON Parsing with <think> block SUCCESS");
  } else {
      console.error("❌ JSON Parsing FAILED");
  }
}

verifyJsonParsing();
