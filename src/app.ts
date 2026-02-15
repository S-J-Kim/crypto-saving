import { randomUUID } from "node:crypto";
import { AppConfig } from "./config";
import { Balance, ExchangeGateway } from "./exchange-gateway";
import { MessageLogger } from "./logger";
import { buildExecutionReport, OrderAttemptResult } from "./report";

export class DcaApplication {
  constructor(
    private readonly config: AppConfig,
    private readonly gateway: ExchangeGateway,
    private readonly logger: MessageLogger,
    private readonly modeLabel: "real" | "mock"
  ) {}

  async run(): Promise<void> {
    const trackedTickers = Object.keys(this.config.buy_targets).map((ticker) => ticker.toUpperCase());

    this.logger.info(`시작: 대상 ${trackedTickers.join(", ")} / 모드: ${this.modeLabel}`);

    if (!this.config.runtime.is_active) {
      const report = buildExecutionReport({
        quoteCurrency: this.config.runtime.quote_currency,
        orderResults: [],
        balances: [],
        currentPrices: {},
        trackedTickers,
        minorVersion: this.config.runtime.minor_version ?? "v2.1.0",
        isActive: false
      });
      await this.logger.notify(report);
      return;
    }

    const orderResults: OrderAttemptResult[] = [];
    const quote = this.config.runtime.quote_currency.toUpperCase();

    for (const [rawTicker, amount] of Object.entries(this.config.buy_targets)) {
      const ticker = rawTicker.toUpperCase();
      const beforeBalances = (await this.gateway.getAllBalances()).balances;
      const beforeQuote = getAvailable(beforeBalances, quote);
      const beforeTicker = getAvailable(beforeBalances, ticker);

      if (amount <= 0) {
        orderResults.push({
          ticker,
          requestedAmount: amount,
          success: false,
          errorMessage: "요청 금액이 0 이하라서 건너뜀"
        });
        continue;
      }

      if (beforeQuote < amount) {
        orderResults.push({
          ticker,
          requestedAmount: amount,
          success: false,
          errorMessage: `가용 ${quote} 부족`
        });
        continue;
      }

      try {
        const order = await this.gateway.placeMarketBuyOrder({
          quoteCurrency: quote,
          targetCurrency: ticker,
          amount,
          userOrderId: `dca-${ticker.toLowerCase()}-${randomUUID()}`
        });

        const afterBalances = (await this.gateway.getAllBalances()).balances;
        const afterQuote = getAvailable(afterBalances, quote);
        const afterTicker = getAvailable(afterBalances, ticker);
        const filledQty = Math.max(0, afterTicker - beforeTicker);
        const filledAmount = Math.max(0, beforeQuote - afterQuote);

        orderResults.push({
          ticker,
          requestedAmount: amount,
          success: true,
          orderId: order.order_id,
          filledQty,
          filledAmount
        });
        this.logger.info(`주문 성공: ${ticker}, order_id=${order.order_id}, 체결수량=${filledQty}, 체결금액=${filledAmount}`);
      } catch (error) {
        const mapped = mapApiError(error);
        orderResults.push({
          ticker,
          requestedAmount: amount,
          success: false,
          errorMessage: mapped
        });
        this.logger.error(`주문 실패: ${ticker}, ${mapped}`);
      }
    }

    const updatedBalances = await this.gateway.getAllBalances();
    const currentPrices: Record<string, number> = {};
    for (const ticker of trackedTickers) {
      try {
        currentPrices[ticker] = await this.gateway.getCurrentPrice(quote, ticker);
      } catch (error) {
        this.logger.error(`현재가 조회 실패: ${ticker}, ${String(error)}`);
      }
    }

    const report = buildExecutionReport({
      quoteCurrency: quote,
      orderResults,
      balances: updatedBalances.balances,
      currentPrices,
      trackedTickers,
      minorVersion: this.config.runtime.minor_version ?? "v2.1.0",
      isActive: true
    });
    await this.logger.notify(report);
  }
}

function getAvailable(balances: Balance[], currency: string): number {
  const found = balances.find((balance) => balance.currency.toUpperCase() === currency.toUpperCase());
  const value = Number(found?.available ?? "0");
  return Number.isFinite(value) ? value : 0;
}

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
