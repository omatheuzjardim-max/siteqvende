
import { storage } from "./server/storage";

async function checkConfig() {
  const config = await storage.getSystemSetting("ai_config");
  console.log("Current AI Config:", JSON.stringify(config, null, 2));
}

checkConfig().catch(console.error);
