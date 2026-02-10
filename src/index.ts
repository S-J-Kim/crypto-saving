import "dotenv/config";
import { randomUUID } from "node:crypto";
import { CoinoneClient } from "./coinone-client";
import { loadConfig } from "./config";
import { DualLogger } from "./logger";
import { buildExecutionReport, OrderAttemptResult } from "./report";

function mapApiError(error: unknown): string {
  const message = error instanceof Error ? error.message : String(error);
  if (message.includes("[103]")) return "잔고 부족(103)";
  if (message.includes("[108]")) return "지원하지 않는 종목 심볼(108)";
  if (message.includes("[109]")) return "지원하지 않는 거래쌍(109)";
  if (message.includes("[120]")) return "payload 누락(120)";
  if (message.includes("[121]")) return "signature 누락(121)";
  if (message.includes("[122]")) return "nonce 누락(122)";
  if (message.includes("[123]")) return "signature 불일치(123)";
  if (message.includes("[132]")) return "nonce 중복(132)";
  if (message.includes("[133]")) return "nonce 형식 오류(133)";
  if (message.includes("[165]")) return "시장가 매수 amount 누락(165)";
  if (message.includes("[405]")) return "거래소 서버 오류(405)";
  return message;
}

async function run(): Promise<void> {
  const config = loadConfig();
  const logger = new DualLogger(config.discord.webhook_url, config.runtime.log_to_stdout ?? true);
  const client = new CoinoneClient(config.exchange.access_token, config.exchange.secret_key);

  logger.info(`시작: 대상 ${Object.keys(config.buy_targets).join(", ")}`);

  if (!config.runtime.is_active) {
    const report = buildExecutionReport({
      quoteCurrency: config.runtime.quote_currency,
      orderResults: [],
      balances: [],
      currentPrices: {},
      trackedTickers: Object.keys(config.buy_targets),
      isActive: false
    });
    await logger.notify(report);
    return;
  }

  const orderResults: OrderAttemptResult[] = [];
  const quote = config.runtime.quote_currency.toUpperCase();
  const initialBalances = await client.getAllBalances();
  const quoteBalance = initialBalances.balances.find((b) => b.currency.toUpperCase() === quote);
  let availableQuoteAmount = Number(quoteBalance?.available ?? "0");

  for (const [ticker, amount] of Object.entries(config.buy_targets)) {
    if (amount <= 0) {
      orderResults.push({
        ticker,
        requestedAmount: amount,
        success: false,
        errorMessage: "요청 금액이 0 이하라서 건너뜀"
      });
      continue;
    }

    if (availableQuoteAmount < amount) {
      orderResults.push({
        ticker,
        requestedAmount: amount,
        success: false,
        errorMessage: `가용 ${quote} 부족`
      });
      continue;
    }

    try {
      const order = await client.placeMarketBuyOrder({
        quoteCurrency: quote,
        targetCurrency: ticker,
        amount,
        userOrderId: `dca-${ticker.toLowerCase()}-${randomUUID()}`
      });

      orderResults.push({
        ticker,
        requestedAmount: amount,
        success: true,
        orderId: order.order_id
      });
      availableQuoteAmount -= amount;
      logger.info(`주문 성공: ${ticker}, order_id=${order.order_id}`);
    } catch (error) {
      const mapped = mapApiError(error);
      orderResults.push({
        ticker,
        requestedAmount: amount,
        success: false,
        errorMessage: mapped
      });
      logger.error(`주문 실패: ${ticker}, ${mapped}`);
    }
  }

  const updatedBalances = await client.getAllBalances();
  const currentPrices: Record<string, number> = {};

  for (const ticker of Object.keys(config.buy_targets)) {
    try {
      currentPrices[ticker] = await client.getCurrentPrice(quote, ticker);
    } catch (error) {
      logger.error(`현재가 조회 실패: ${ticker}, ${String(error)}`);
    }
  }

  const report = buildExecutionReport({
    quoteCurrency: quote,
    orderResults,
    balances: updatedBalances.balances,
    currentPrices,
    trackedTickers: Object.keys(config.buy_targets),
    isActive: true
  });
  await logger.notify(report);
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
