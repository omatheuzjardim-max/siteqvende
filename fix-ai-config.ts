
import { storage } from "./server/storage";

async function updateConfig() {
  const config = await storage.getSystemSetting("ai_config");
  
  if (!config) {
      console.log("No config found to update.");
      return;
  }

  // 1. Primary: Keep existing (openai/gpt-4o-mini is good, check key if failing)
  // Assuming Primary is OK, but maybe check if key is valid. The user didn't complain about Primary, only fallbacks.
  // Actually, in the log provided by user earlier: "AI provider failed (openrouter at index 1): NotFoundError..."
  // Wait, index 0 is Primary. Did index 0 fail? 
  // The log showed: 
  // "AI provider failed (openrouter at index 1): NotFoundError"
  // "AI provider failed (openrouter at index 2): RateLimitError"
  // It DID NOT show index 0 failure in the snippet provided. 
  // However, the snippet starts with "[Editor Chefe] Validations failed... Switching to provider index 1".
  // This means Primary (index 0) SUCCEEDED in generation but failed VALIDATION (or returned bad content).
  // Ah, wait. The user snippet shows:
  // "AI provider failed (openrouter at index 1)..."
  // "AI provider failed (openrouter at index 2)..."
  // "[Editor Chefe] Next provider unavailable. Falling back to Primary for fixes."
  // So Primary (0) is working technically, but maybe producing content that needs fixing?
  // Let's keep Primary as is for now.

  // 2. Fix Fallback 1 (was tngtech/deepseek-r1t-chimera:free -> 404)
  // Replace with a stable free model.
  config.fallback1.model = "google/gemini-2.0-flash-exp:free"; 
  // Using same key as Primary? No, each has its own key in the config shown.
  // I should probably use the Primary key for all if the user has a paid key there?
  // But the keys look different. I'll keep the keys as is, just change the model.
  // Wait, if the key for fallback1 is specific to a free account, maybe it's fine.
  
  // 3. Fix Fallback 2 (was qwen/qwen3-coder:free -> 429)
  // Replace with another stable free model.
  config.fallback2.model = "meta-llama/llama-3.3-70b-instruct:free";

  await storage.setSystemSetting("ai_config", config);
  console.log("Updated AI Config:", JSON.stringify(config, null, 2));
}

updateConfig().catch(console.error);
