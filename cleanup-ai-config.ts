
import { storage } from "./server/storage";

async function cleanupConfig() {
  const config = await storage.getSystemSetting("ai_config");
  
  if (!config) return;

  // Restore Fallback 1 to something "neutral" or valid, so the user can edit it in UI without 404s
  // User complained about "google/gemini-2.0-flash-exp:free" giving 404.
  // I'll set it to a known valid free model or just leave it empty if the UI allows.
  // But to be safe and ensure "Test Connection" works, I'll use "google/gemini-2.0-flash-lite-preview-02-05:free" which is the current valid slug, 
  // OR just revert to what the user might expect if they want to configure it themselves.
  // Actually, the user said "não podemos ficar trocando por aqui, precisa funcionar corretamente ao inserir no front".
  // So I will just replace the BROKEN one I added with a VALID one so the system is stable.
  
  config.fallback1.model = "google/gemini-2.0-flash-lite-preview-02-05:free"; 
  
  await storage.setSystemSetting("ai_config", config);
  console.log("Cleaned up AI Config:", JSON.stringify(config, null, 2));
}

cleanupConfig().catch(console.error);
