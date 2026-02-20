
import { runAutomationLogic } from "./server/blog/scheduler";
import { storage } from "./server/storage";

async function triggerManualRun() {
  console.log("Starting Manual Automation Trigger...");
  try {
    // Run automation with manual override = true
    // This simulates clicking "Executar Agora"
    const result = await runAutomationLogic(false, true);
    
    console.log("---------------------------------------------------");
    console.log("MANUAL RUN RESULT:");
    console.log(JSON.stringify(result, null, 2));
    console.log("---------------------------------------------------");

    // Also fetch the record from DB to verify persistence
    if (result.runId) {
        const dbRun = await storage.getAutomationRun(result.runId);
        console.log("DB RECORD VERIFICATION:");
        console.log(JSON.stringify(dbRun, null, 2));
    }

  } catch (error) {
    console.error("Manual Trigger Failed:", error);
  }
}

triggerManualRun().catch(console.error);
