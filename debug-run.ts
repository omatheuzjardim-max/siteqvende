
import { runAutomationLogic } from "./server/blog/scheduler";
import { storage } from "./server/storage";

// Monkey patch log to ensure we see it
const originalLog = console.log;
const originalError = console.error;

console.log = (...args) => {
    originalLog("[STDOUT]", ...args);
};
console.error = (...args) => {
    originalError("[STDERR]", ...args);
};

async function debugRun() {
  console.log("Starting DEBUG RUN...");
  
  // 2. Run Automation
  try {
    const result = await runAutomationLogic(false, true); // manual=true, force=true
    console.log("Run Result:", JSON.stringify(result, null, 2));
    
    // Fetch latest run record for verification
    const runs = await storage.getAutomationRuns(1);
    if (runs && runs.length > 0) {
      console.log("Final Run Record:", JSON.stringify(runs[0], null, 2));
    }
  } catch (e) {
    console.error("FATAL ERROR IN RUN:", e);
  }
}

debugRun().catch(e => console.error("Script Error:", e));
