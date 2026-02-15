import "dotenv/config";
import { loadConfig } from "./config";
import { DualLogger } from "./logger";
import { MockAppConfiguration } from "./container";

async function run(): Promise<void> {
  const config = loadConfig();
  const { app } = new MockAppConfiguration(config).appContainer();
  await app.run();
}

run().catch(async (error) => {
  const fallbackLogger = new DualLogger("", true);
  const message = `[FATAL] 실행 실패: ${error instanceof Error ? error.message : String(error)}`;
  fallbackLogger.error(message);
  process.exitCode = 1;
});
