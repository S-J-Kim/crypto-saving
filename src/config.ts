import { readFileSync } from "node:fs";

export interface AppConfig {
  exchange: {
    access_token: string;
    secret_key: string;
  };
  discord: {
    webhook_url: string;
  };
  runtime: {
    is_active: boolean;
    quote_currency: string;
    order_type?: "MARKET";
    limit_price_multiplier?: number;
    log_to_stdout?: boolean;
    minor_version?: string;
  };
  buy_targets: Record<string, number>;
}

function assertCondition(condition: unknown, message: string): asserts condition {
  if (!condition) {
    throw new Error(message);
  }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function validateBuyTargets(targets: unknown): Record<string, number> {
  assertCondition(isObject(targets), "buy_targets는 객체여야 합니다.");
  const normalized: Record<string, number> = {};

  for (const [rawTicker, rawAmount] of Object.entries(targets)) {
    const ticker = rawTicker.trim().toUpperCase();
    assertCondition(/^[A-Z0-9]{2,10}$/.test(ticker), `유효하지 않은 티커 형식: ${rawTicker}`);

    const amount = Number(rawAmount);
    assertCondition(Number.isFinite(amount), `유효하지 않은 매수 금액: ${rawTicker}`);
    assertCondition(amount > 0, `매수 금액은 0보다 커야 합니다: ${rawTicker}`);
    normalized[ticker] = amount;
  }

  assertCondition(Object.keys(normalized).length > 0, "buy_targets는 최소 1개 이상의 티커를 가져야 합니다.");
  return normalized;
}

export function loadConfigFromEnv(envName = "APP_CONFIG_JSON"): AppConfig {
  const raw = process.env[envName];
  assertCondition(raw && raw.trim().length > 0, `${envName} 환경변수가 비어 있습니다.`);

  return parseAndValidateConfig(raw, `${envName} JSON 파싱 실패`);
}

export function loadConfig(): AppConfig {
  const rawFromEnv = process.env.APP_CONFIG_JSON;
  if (rawFromEnv && rawFromEnv.trim().length > 0) {
    return parseAndValidateConfig(rawFromEnv, "APP_CONFIG_JSON JSON 파싱 실패");
  }

  try {
    const rawFromFile = readFileSync(".env.json", "utf-8");
    return parseAndValidateConfig(rawFromFile, ".env.json JSON 파싱 실패");
  } catch (error) {
    throw new Error(
      `설정 로드 실패: APP_CONFIG_JSON 환경변수 또는 .env.json 파일이 필요합니다. (${(error as Error).message})`
    );
  }
}

function parseAndValidateConfig(raw: string, parseErrorPrefix: string): AppConfig {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch (error) {
    throw new Error(`${parseErrorPrefix}: ${(error as Error).message}`);
  }

  assertCondition(isObject(parsed), "설정 JSON은 객체여야 합니다.");

  const exchange = parsed.exchange;
  assertCondition(isObject(exchange), "exchange는 객체여야 합니다.");
  assertCondition(typeof exchange.access_token === "string" && exchange.access_token.length > 0, "exchange.access_token은 필수 문자열입니다.");
  assertCondition(typeof exchange.secret_key === "string" && exchange.secret_key.length > 0, "exchange.secret_key는 필수 문자열입니다.");

  const discord = parsed.discord;
  assertCondition(isObject(discord), "discord는 객체여야 합니다.");
  assertCondition(typeof discord.webhook_url === "string" && discord.webhook_url.length > 0, "discord.webhook_url은 필수 문자열입니다.");

  const runtime = parsed.runtime;
  assertCondition(isObject(runtime), "runtime은 객체여야 합니다.");
  assertCondition(typeof runtime.is_active === "boolean", "runtime.is_active는 boolean이어야 합니다.");
  assertCondition(typeof runtime.quote_currency === "string" && runtime.quote_currency.length > 0, "runtime.quote_currency는 필수 문자열입니다.");

  if (runtime.order_type !== undefined) {
    assertCondition(runtime.order_type === "MARKET", "runtime.order_type은 MARKET만 지원합니다.");
  }
  if (runtime.limit_price_multiplier !== undefined) {
    assertCondition(typeof runtime.limit_price_multiplier === "number" && runtime.limit_price_multiplier >= 1, "runtime.limit_price_multiplier는 1 이상의 숫자여야 합니다.");
  }
  if (runtime.log_to_stdout !== undefined) {
    assertCondition(typeof runtime.log_to_stdout === "boolean", "runtime.log_to_stdout은 boolean이어야 합니다.");
  }
  if (runtime.minor_version !== undefined) {
    assertCondition(typeof runtime.minor_version === "string" && runtime.minor_version.trim().length > 0, "runtime.minor_version은 비어있지 않은 문자열이어야 합니다.");
  }

  const buyTargets = validateBuyTargets(parsed.buy_targets);

  return {
    exchange: {
      access_token: exchange.access_token,
      secret_key: exchange.secret_key
    },
    discord: {
      webhook_url: discord.webhook_url
    },
    runtime: {
      is_active: runtime.is_active,
      quote_currency: runtime.quote_currency.toUpperCase(),
      order_type: "MARKET",
      limit_price_multiplier: runtime.limit_price_multiplier,
      log_to_stdout: runtime.log_to_stdout ?? true,
      minor_version: runtime.minor_version ?? "v2.1.0"
    },
    buy_targets: buyTargets
  };
}
