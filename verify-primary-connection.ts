
import { storage } from "./server/storage";
import { validateConnection } from "./server/blog/generator";

async function testPrimaryConnection() {
  console.log("Testing Primary AI Connection...");
  const config = await storage.getSystemSetting("ai_config");
  
  if (!config || !config.primary) {
      console.error("No AI Config found!");
      return;
  }

  console.log(`Primary Provider: ${config.primary.provider}`);
  console.log(`Primary Model: ${config.primary.model}`);
  
  try {
    const result = await validateConnection(config.primary);
    if (result.ok) {
        console.log("✅ Connection SUCCESS!");
        console.log("Response:", result.response);
    } else {
        console.error("❌ Connection FAILED:", result.message);
    }
  } catch (err) {
      console.error("❌ Exception during test:", err);
  }
}

testPrimaryConnection().catch(console.error);
