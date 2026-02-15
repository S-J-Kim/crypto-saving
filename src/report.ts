import { Balance } from "./exchange-gateway";

export interface OrderAttemptResult {
  ticker: string;
  requestedAmount: number;
  success: boolean;
  orderId?: string;
  errorMessage?: string;
  filledQty?: number;
  filledAmount?: number;
}

function toNumber(value: string): number {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
}

function formatKrw(value: number): string {
  return `${Math.round(value).toLocaleString("ko-KR")} KRW`;
}

function formatQty(value: number): string {
  return value.toLocaleString("en-US", { minimumFractionDigits: 0, maximumFractionDigits: 8 });
}

function formatPercent(value: number): string {
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)}%`;
}

interface PnlRow {
  ticker: string;
  quantity: string;
  avgPrice: string;
  currentPrice: string;
  valuation: string;
  pnl: string;
  pnlRate: string;
  note: string;
}

function getPnlRow(input: {
  balance: Balance;
  quoteCurrency: string;
  currentPrice: number | undefined;
}): PnlRow {
  const currency = input.balance.currency.toUpperCase();
  const available = toNumber(input.balance.available);
  const averagePrice = toNumber(input.balance.average_price);
  const quote = input.quoteCurrency.toUpperCase();

  if (currency === quote) {
    return {
      ticker: currency,
      quantity: formatKrw(available),
      avgPrice: "-",
      currentPrice: "-",
      valuation: formatKrw(available),
      pnl: "-",
      pnlRate: "-",
      note: "기준 통화"
    };
  }

  if (!input.currentPrice || input.currentPrice <= 0) {
    return {
      ticker: currency,
      quantity: `${formatQty(available)} ${currency}`,
      avgPrice: formatKrw(averagePrice),
      currentPrice: "조회 실패",
      valuation: "-",
      pnl: "-",
      pnlRate: "-",
      note: "현재가 조회 실패"
    };
  }

  const currentPrice = input.currentPrice;
  const valuation = available * currentPrice;
  const costBasis = available * averagePrice;

  let pnlText = "-";
  let pnlRateText = "-";
  if (averagePrice > 0 && costBasis > 0) {
    const pnl = valuation - costBasis;
    const pnlRate = (pnl / costBasis) * 100;
    pnlText = `${pnl >= 0 ? "+" : ""}${formatKrw(pnl)}`;
    pnlRateText = formatPercent(pnlRate);
  }

  return {
    ticker: currency,
    quantity: `${formatQty(available)} ${currency}`,
    avgPrice: formatKrw(averagePrice),
    currentPrice: formatKrw(currentPrice),
    valuation: formatKrw(valuation),
    pnl: pnlText,
    pnlRate: pnlRateText,
    note: averagePrice > 0 ? "" : "평단 0"
  };
}

function getPnlSignEmoji(value: string): string {
  if (value.startsWith("+")) {
    return "🟢";
  }
  if (value.startsWith("-")) {
    return "🔴";
  }
  return "⚪";
}

function renderPnlCards(rows: PnlRow[], quoteCurrency: string): string {
  const quote = quoteCurrency.toUpperCase();
  return rows.map((row) => {
    if (row.ticker === quote) {
      return [
        "💵 **KRW**",
        `- 잔액: ${row.quantity}`,
        "- 기준 통화: PnL 계산 제외"
      ].join("\n");
    }

    const pnlEmoji = getPnlSignEmoji(row.pnl);
    const note = row.note ? ` (${row.note})` : "";

    return [
      `🪙 **${row.ticker}**`,
      `- 보유량: ${row.quantity}`,
      `- 평단가: ${row.avgPrice}`,
      `- 현재가: ${row.currentPrice}`,
      `- 평가금액: ${row.valuation}`,
      `- 손익: ${pnlEmoji} ${row.pnl} / ${row.pnlRate}${note}`
    ].join("\n");
  }).join("\n\n");
}

export function buildExecutionReport(input: {
  quoteCurrency: string;
  orderResults: OrderAttemptResult[];
  balances: Balance[];
  currentPrices: Record<string, number>;
  trackedTickers: string[];
  minorVersion: string;
  isActive: boolean;
}): string {
  const lines: string[] = [];
  lines.push("📈 **Coinone DCA v2 실행 결과**");
  lines.push(`🕒 실행 시각: ${new Date().toLocaleString("ko-KR")}`);
  lines.push(`⚙️ 실행 상태: ${input.isActive ? "✅ 활성" : "⏸️ 비활성"}`);
  lines.push("");

  lines.push("🧾 **주문 결과**");
  if (input.orderResults.length === 0) {
    lines.push("- ℹ️ 실행된 주문 없음");
  } else {
    for (const result of input.orderResults) {
      if (result.success) {
        const filledQtyText = result.filledQty !== undefined ? `${formatQty(result.filledQty)} ${result.ticker}` : "-";
        const filledAmountText = result.filledAmount !== undefined ? formatKrw(result.filledAmount) : "-";
        lines.push(`- ✅ ${result.ticker} · 요청 ${formatKrw(result.requestedAmount)} · 체결 ${filledQtyText} / ${filledAmountText} · order_id=${result.orderId}`);
      } else {
        lines.push(`- ❌ ${result.ticker} · ${formatKrw(result.requestedAmount)} · 사유: ${result.errorMessage ?? "알 수 없음"}`);
      }
    }
  }

  lines.push("");
  lines.push("💼 **자산 및 PnL**");
  const quote = input.quoteCurrency.toUpperCase();
  const tracked = new Set(input.trackedTickers.map((ticker) => ticker.toUpperCase()));
  tracked.add(quote);

  const balancesByCurrency = new Map(input.balances.map((balance) => [balance.currency.toUpperCase(), balance]));
  const filteredCurrencies = [...tracked].sort((a, b) => a.localeCompare(b));
  const pnlRows: PnlRow[] = [];

  for (const currency of filteredCurrencies) {
    const balance = balancesByCurrency.get(currency) ?? {
      currency,
      available: "0",
      limit: "0",
      average_price: "0"
    };

    pnlRows.push(getPnlRow({
      balance,
      quoteCurrency: input.quoteCurrency,
      currentPrice: input.currentPrices[currency]
    }));
  }
  lines.push(renderPnlCards(pnlRows, input.quoteCurrency));
  lines.push("");
  lines.push(`version: ${input.minorVersion}`);

  return lines.join("\n");
}
