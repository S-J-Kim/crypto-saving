import "dotenv/config";
import { DiscordWebhookLogger, StdoutLogger } from "./logger";

async function run(): Promise<void> {
  const stdout = new StdoutLogger(true);
  const webhookUrl = process.env.DISCORD_WEBHOOK_URL ?? process.env.DISCORD_WEBHOOK_TEST_URL ?? "";

  if (!webhookUrl) {
    throw new Error("DISCORD_WEBHOOK_URL 또는 DISCORD_WEBHOOK_TEST_URL 환경변수를 설정해주세요.");
  }

  const argMessage = process.argv.slice(2).join(" ").trim();
  const message = argMessage.length > 0
    ? argMessage
    : `[Discord Test] webhook 연결 테스트 (${new Date().toISOString()})`;

  stdout.info("Discord 단독 테스트를 시작합니다.");
  const logger = new DiscordWebhookLogger(webhookUrl);
  await logger.notify(message);
  stdout.info("Discord 웹훅 전송이 성공했습니다.");
}

run().catch((error) => {
  const stdout = new StdoutLogger(true);
  stdout.error(`Discord 단독 테스트 실패: ${error instanceof Error ? error.message : String(error)}`);
  process.exitCode = 1;
});
