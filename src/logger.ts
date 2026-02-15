export interface MessageLogger {
  info(message: string): void;
  error(message: string): void;
  notify(message: string): Promise<void>;
}

export class StdoutLogger {
  constructor(private readonly enabled: boolean) {}

  info(message: string): void {
    if (!this.enabled) {
      return;
    }
    const timestamp = new Date().toISOString();
    console.log(`[${timestamp}] ${message}`);
  }

  error(message: string): void {
    if (!this.enabled) {
      return;
    }
    const timestamp = new Date().toISOString();
    console.error(`[${timestamp}] ${message}`);
  }
}

export class StdoutOnlyMessageLogger implements MessageLogger {
  private readonly stdoutLogger: StdoutLogger;

  constructor(enabled: boolean) {
    this.stdoutLogger = new StdoutLogger(enabled);
  }

  info(message: string): void {
    this.stdoutLogger.info(message);
  }

  error(message: string): void {
    this.stdoutLogger.error(message);
  }

  async notify(message: string): Promise<void> {
    this.stdoutLogger.info(message);
  }
}

export class DiscordWebhookLogger {
  constructor(private readonly webhookUrl: string) {}

  async notify(message: string): Promise<void> {
    if (!this.webhookUrl) {
      throw new Error("DISCORD_WEBHOOK_URL(또는 discord.webhook_url)이 비어 있습니다.");
    }
    await this.sendToDiscord(message);
  }

  private async sendToDiscord(message: string): Promise<void> {
    const chunks = splitDiscordMessage(message, 1800);
    for (const chunk of chunks) {
      const response = await fetch(this.webhookUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify({ content: chunk })
      });

      if (!response.ok) {
        const body = await response.text();
        throw new Error(`Discord 전송 실패(${response.status}): ${body}`);
      }
    }
  }
}

export class DualLogger implements MessageLogger {
  private readonly stdoutLogger: StdoutLogger;
  private readonly discordLogger: DiscordWebhookLogger | null;

  constructor(webhookUrl: string, logToStdout: boolean) {
    this.stdoutLogger = new StdoutLogger(logToStdout);
    this.discordLogger = webhookUrl ? new DiscordWebhookLogger(webhookUrl) : null;
  }

  info(message: string): void {
    this.stdoutLogger.info(message);
  }

  error(message: string): void {
    this.stdoutLogger.error(message);
  }

  async notify(message: string): Promise<void> {
    this.info(message);
    if (!this.discordLogger) {
      return;
    }
    try {
      await this.discordLogger.notify(message);
    } catch (error) {
      this.error(`Discord 전송 실패: ${error instanceof Error ? error.message : String(error)}`);
    }
  }
}

function splitDiscordMessage(message: string, chunkSize: number): string[] {
  if (message.length <= chunkSize) {
    return [message];
  }

  const chunks: string[] = [];
  let start = 0;
  while (start < message.length) {
    chunks.push(message.slice(start, start + chunkSize));
    start += chunkSize;
  }
  return chunks;
}
