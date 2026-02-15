import { randomUUID } from "node:crypto";
import {
  Balance,
  BalanceAllResponse,
  ExchangeGateway,
  PlaceMarketBuyOrderInput,
  PlaceOrderResponse
} from "./exchange-gateway";

export class MockCoinoneGateway implements ExchangeGateway {
  private balances: Record<string, { available: number; averagePrice: number }> = {
    KRW: { available: 500_000, averagePrice: 0 },
    BTC: { available: 0.01, averagePrice: 95_000_000 },
    ETH: { available: 0.25, averagePrice: 3_200_000 }
  };

  private readonly prices: Record<string, number> = {
    BTC: 105_000_000,
    ETH: 3_100_000
  };

  async getAllBalances(): Promise<BalanceAllResponse> {
    const balances: Balance[] = Object.entries(this.balances).map(([currency, value]) => ({
      currency,
      available: this.numToString(value.available),
      limit: "0",
      average_price: this.numToString(value.averagePrice)
    }));

    return {
      result: "success",
      error_code: "0",
      balances
    };
  }

  async getCurrentPrice(quoteCurrency: string, targetCurrency: string): Promise<number> {
    if (quoteCurrency.toUpperCase() !== "KRW") {
      throw new Error(`Mock는 KRW 마켓만 지원합니다: ${quoteCurrency}`);
    }
    const price = this.prices[targetCurrency.toUpperCase()];
    if (!price) {
      throw new Error(`Mock 현재가 없음: ${targetCurrency}`);
    }
    return price;
  }

  async placeMarketBuyOrder(input: PlaceMarketBuyOrderInput): Promise<PlaceOrderResponse> {
    const quote = input.quoteCurrency.toUpperCase();
    const target = input.targetCurrency.toUpperCase();
    const amount = input.amount;
    if (quote !== "KRW") {
      throw new Error(`Mock는 KRW만 지원합니다: ${quote}`);
    }
    if (amount <= 0) {
      throw new Error("Coinone API 에러 [165]: amount must be positive");
    }

    const price = await this.getCurrentPrice(quote, target);
    const krw = this.balances.KRW ?? { available: 0, averagePrice: 0 };
    if (krw.available < amount) {
      throw new Error("Coinone API 에러 [103]: Lack of Balance");
    }

    const filledQty = amount / price;
    const prevAsset = this.balances[target] ?? { available: 0, averagePrice: 0 };
    const prevCost = prevAsset.available * prevAsset.averagePrice;
    const nextQty = prevAsset.available + filledQty;
    const nextAveragePrice = nextQty > 0 ? (prevCost + amount) / nextQty : 0;

    this.balances.KRW = { available: krw.available - amount, averagePrice: 0 };
    this.balances[target] = { available: nextQty, averagePrice: nextAveragePrice };

    return {
      result: "success",
      error_code: "0",
      order_id: `mock-${target.toLowerCase()}-${randomUUID()}`
    };
  }

  private numToString(value: number): string {
    return value.toFixed(12).replace(/\.?0+$/, "");
  }
}
