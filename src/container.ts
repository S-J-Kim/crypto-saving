import { DcaApplication } from "./app";
import { CoinoneClient } from "./coinone-client";
import { AppConfig } from "./config";
import { DualLogger, MessageLogger, StdoutOnlyMessageLogger } from "./logger";
import { MockCoinoneGateway } from "./mock-coinone-gateway";

interface AppContainer {
  app: DcaApplication;
}

export class RealAppConfiguration {
  constructor(private readonly config: AppConfig) {}

  appContainer(): AppContainer {
    const logger = this.logger();
    return {
      app: new DcaApplication(this.config, this.gateway(), logger, "real")
    };
  }

  private gateway(): CoinoneClient {
    return new CoinoneClient(this.config.exchange.access_token, this.config.exchange.secret_key);
  }

  private logger(): MessageLogger {
    return new DualLogger(this.config.discord.webhook_url, this.config.runtime.log_to_stdout ?? true);
  }
}

export class MockAppConfiguration {
  constructor(private readonly config: AppConfig) {}

  appContainer(): AppContainer {
    const logger = this.logger();
    return {
      app: new DcaApplication(this.config, this.gateway(), logger, "mock")
    };
  }

  private gateway(): MockCoinoneGateway {
    return new MockCoinoneGateway();
  }

  private logger(): MessageLogger {
    return new StdoutOnlyMessageLogger(this.config.runtime.log_to_stdout ?? true);
  }
}
