import { createHmac, randomUUID } from "node:crypto";

export interface CoinoneApiError {
  result: "error";
  error_code?: string;
  error_msg?: string;
}

export interface CoinoneApiSuccess {
  result: "success";
  error_code: string;
}

export interface Balance {
  available: string;
  limit: string;
  average_price: string;
  currency: string;
}

export interface BalanceAllResponse extends CoinoneApiSuccess {
  balances: Balance[];
}

export interface PlaceOrderResponse extends CoinoneApiSuccess {
  order_id: string;
}

interface TickerBookItem {
  price: string;
}

interface PublicTicker {
  last?: string;
  best_asks?: TickerBookItem[];
  best_bids?: TickerBookItem[];
}

interface TickerResponse {
  result: string;
  tickers?: PublicTicker[];
}

type PrivateResponse = Record<string, unknown> & { result?: string; error_code?: string; error_msg?: string };

export class CoinoneClient {
  private readonly baseUrl = "https://api.coinone.co.kr";

  constructor(
    private readonly accessToken: string,
    private readonly secretKey: string
  ) {}

  async getAllBalances(): Promise<BalanceAllResponse> {
    const payload = { access_token: this.accessToken };
    const response = await this.requestPrivate("/v2.1/account/balance/all", payload);
    return this.assertSuccess<BalanceAllResponse>(response);
  }

  async getCurrentPrice(quoteCurrency: string, targetCurrency: string): Promise<number> {
    const path = `/public/v2/ticker_new/${quoteCurrency}/${targetCurrency}`;
    const response = await this.requestPublic<TickerResponse>(path);
    const ticker = response?.tickers?.[0];

    const priceRaw = ticker?.last ?? ticker?.best_asks?.[0]?.price ?? ticker?.best_bids?.[0]?.price;
    const price = Number(priceRaw);
    if (!priceRaw || !Number.isFinite(price) || price <= 0) {
      throw new Error(`현재가 조회 실패: ${targetCurrency} (${JSON.stringify(response)})`);
    }

    return price;
  }

  async placeMarketBuyOrder(input: {
    quoteCurrency: string;
    targetCurrency: string;
    amount: number;
    limitPrice?: number;
    userOrderId?: string;
  }): Promise<PlaceOrderResponse> {
    const payload: Record<string, unknown> = {
      access_token: this.accessToken,
      side: "BUY",
      quote_currency: input.quoteCurrency,
      target_currency: input.targetCurrency,
      type: "MARKET",
      amount: this.normalizeAmount(input.amount)
    };

    if (input.limitPrice && Number.isFinite(input.limitPrice)) {
      payload.limit_price = this.normalizeAmount(input.limitPrice);
    }
    if (input.userOrderId) {
      payload.user_order_id = input.userOrderId;
    }

    const response = await this.requestPrivate("/v2.1/order", payload);
    return this.assertSuccess<PlaceOrderResponse>(response);
  }

  private normalizeAmount(value: number): string {
    return value.toFixed(4).replace(/\.?0+$/, "");
  }

  private async requestPublic<T>(path: string): Promise<T> {
    const response = await fetch(`${this.baseUrl}${path}`, {
      method: "GET",
      headers: {
        accept: "application/json"
      }
    });

    const json = await this.safeJson(response);
    if (!response.ok) {
      throw new Error(`Public API 실패(${response.status}): ${JSON.stringify(json)}`);
    }
    return json as T;
  }

  private async requestPrivate(path: string, payload: Record<string, unknown>): Promise<PrivateResponse> {
    const payloadWithNonce = { ...payload, nonce: randomUUID() };
    const payloadString = JSON.stringify(payloadWithNonce);
    const encodedPayload = Buffer.from(payloadString, "utf-8").toString("base64");
    const signature = createHmac("sha512", Buffer.from(this.secretKey, "utf-8"))
      .update(encodedPayload)
      .digest("hex");

    const response = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-COINONE-PAYLOAD": encodedPayload,
        "X-COINONE-SIGNATURE": signature
      },
      body: payloadString
    });

    const json = await this.safeJson(response);
    if (!response.ok) {
      throw new Error(`Private API 실패(${response.status}): ${JSON.stringify(json)}`);
    }
    return json as PrivateResponse;
  }

  private async safeJson(response: Response): Promise<unknown> {
    const text = await response.text();
    try {
      return JSON.parse(text);
    } catch {
      return { raw: text };
    }
  }

  private assertSuccess<T extends CoinoneApiSuccess>(response: PrivateResponse): T {
    if (response.result !== "success" || response.error_code !== "0") {
      const errorCode = String(response.error_code ?? "unknown");
      const errorMsg = String(response.error_msg ?? "API error");
      throw new Error(`Coinone API 에러 [${errorCode}]: ${errorMsg}`);
    }
    return response as T;
  }
}
