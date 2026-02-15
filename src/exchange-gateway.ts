export interface Balance {
  available: string;
  limit: string;
  average_price: string;
  currency: string;
}

export interface CoinoneApiSuccess {
  result: "success";
  error_code: string;
}

export interface BalanceAllResponse extends CoinoneApiSuccess {
  balances: Balance[];
}

export interface PlaceOrderResponse extends CoinoneApiSuccess {
  order_id: string;
}

export interface PlaceMarketBuyOrderInput {
  quoteCurrency: string;
  targetCurrency: string;
  amount: number;
  userOrderId?: string;
}

export interface ExchangeGateway {
  getAllBalances(): Promise<BalanceAllResponse>;
  getCurrentPrice(quoteCurrency: string, targetCurrency: string): Promise<number>;
  placeMarketBuyOrder(input: PlaceMarketBuyOrderInput): Promise<PlaceOrderResponse>;
}
