
import { runAutomationLogic } from "./server/blog/scheduler";
import { storage } from "./server/storage";

async function runTest() {
  console.log("Starting Timeout Test...");
  try {
    // Run automation with manual override = true
    const result = await runAutomationLogic(false, true);
    console.log("---------------------------------------------------");
    console.log("FINAL RESULT JSON:");
    console.log(JSON.stringify(result, null, 2));
    console.log("---------------------------------------------------");
  } catch (error) {
    console.error("Test Failed:", error);
  }
}

runTest().catch(console.error);
