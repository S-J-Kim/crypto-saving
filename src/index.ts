import "dotenv/config";
import { loadConfig } from "./config";
import { RealAppConfiguration } from "./container";
import { DualLogger } from "./logger";

async function run(): Promise<void> {
  const config = loadConfig();
  const { app } = new RealAppConfiguration(config).appContainer();
  await app.run();
}

run().catch(async (error) => {
  const fallbackLogger = new DualLogger(process.env.DISCORD_WEBHOOK_URL ?? "", true);
  const message = `[FATAL] 실행 실패: ${error instanceof Error ? error.message : String(error)}`;
  fallbackLogger.error(message);
  if (process.env.DISCORD_WEBHOOK_URL) {
    try {
      await fallbackLogger.notify(message);
    } catch {
      // no-op
    }
  }
  process.exitCode = 1;
});
