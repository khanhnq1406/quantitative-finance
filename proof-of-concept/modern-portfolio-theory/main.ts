import YahooFinance from "yahoo-finance2";
import { Asset, calculateDCAAllocation } from "./dca";
import { computeBTCDominanceSignal } from "./btcDominance";

const yahoo = new YahooFinance({
  suppressNotices: ["ripHistorical"],
});

const ASSETS = ["BTC-USD", "ETH-USD", "SOL-USD"];
const START = new Date("2001-01-01");
const END = new Date();

const ROLLING_DAYS = 365 * 5;

export type Price = { date: Date; close: number };
export type Allocation = {
  date: Date;
  BTC: number;
  ETH: number;
  SOL: number;
  USDT: number;
};

async function fetchPrices(symbol: string): Promise<Price[]> {
  console.log("Downloading", symbol);
  const res = await yahoo.chart(symbol, {
    period1: START,
    period2: END,
    interval: "1d",
  });

  return (res.quotes || [])
    .filter((q) => q.close !== null)
    .map((q) => ({ date: q.date, close: q.close! }));
}

function mean(arr: number[]) {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function variance(arr: number[]) {
  // Use unbiased sample variance
  const m = mean(arr);
  const n = arr.length;
  if (n <= 1) return 0; // Can't compute unbiased variance with single data point
  return arr.reduce((sum, x) => sum + (x - m) ** 2, 0) / (n - 1);
}

function normalize(w: Record<string, number>) {
  // Use softmax-style normalization to preserve relative strength
  // even when some values are negative
  const values = Object.values(w);
  const minVal = Math.min(...values);

  // Shift all values to make them non-negative
  const shift = minVal < 0 ? -minVal + 0.01 : 0;

  // Calculate sum after shifting
  let s = 0;
  for (const k in w) {
    s += w[k] + shift;
  }

  // If sum is still invalid (all zeros), distribute equally
  if (s <= 0 || !isFinite(s)) {
    const equalWeight = 1 / Object.keys(w).length;
    for (const k in w) w[k] = equalWeight;
  } else {
    for (const k in w) w[k] = (w[k] + shift) / s;
  }
  return w;
}

async function main() {
  console.log("Downloading price data...");

  const prices: Record<string, Price[]> = {};
  for (const a of ASSETS) prices[a] = await fetchPrices(a);

  // ===== BUILD PRICE MAPS =====
  const priceMap: Record<string, Map<number, number>> = {};
  for (const a of ASSETS) {
    priceMap[a] = new Map(prices[a].map((p) => [p.date.getTime(), p.close]));
  }

  // ===== COMMON DATES =====
  const commonDates = prices["BTC-USD"]
    .map((p) => p.date.getTime())
    .filter((d) => priceMap["ETH-USD"].has(d) && priceMap["SOL-USD"].has(d))
    .sort((a, b) => a - b);

  if (commonDates.length < ROLLING_DAYS) {
    throw new Error("Not enough data for rolling window");
  }

  // ===== ROLLING OPTIMIZATION =====
  const allocations: Allocation[] = [];
  const btcD = await fetchPrices("BTCD-USD");
  const btcDomMap = new Map<number, number>();
  for (const p of btcD) {
    btcDomMap.set(p.date.getTime(), p.close);
  }

  // Intersect commonDates with BTCD dates
  const validDates = commonDates.filter((d) => btcDomMap.has(d));

  console.log(
    `Common dates: ${commonDates.length}, Valid dates with BTCD: ${validDates.length}`
  );

  if (validDates.length < ROLLING_DAYS) {
    console.log(
      `Warning: Not enough overlapping data (${validDates.length} < ${ROLLING_DAYS}). Using available data with adjusted window.`
    );
    // Use smaller window if we don't have enough data
    const adjustedWindow = Math.max(30, Math.floor(validDates.length * 0.5));
    console.log(`Using adjusted rolling window: ${adjustedWindow} days`);
  }

  const btcDIndexMap = new Map<number, number>();
  for (let idx = 0; idx < btcD.length; idx++) {
    btcDIndexMap.set(btcD[idx].date.getTime(), idx);
  }

  // Use adjusted window if not enough data
  const actualRollingDays = Math.min(
    ROLLING_DAYS,
    Math.floor(validDates.length * 0.5)
  );

  for (let i = actualRollingDays; i < validDates.length; i++) {
    const windowDates = validDates.slice(i - actualRollingDays + 1, i + 1);

    const windowReturns: Record<string, number[]> = {
      "BTC-USD": [],
      "ETH-USD": [],
      "SOL-USD": [],
    };

    for (let j = 1; j < windowDates.length; j++) {
      for (const a of ASSETS) {
        const p0 = priceMap[a].get(windowDates[j - 1])!;
        const p1 = priceMap[a].get(windowDates[j])!;
        windowReturns[a].push(p1 / p0 - 1);
      }
    }

    // Mean-Variance score
    const scores: Record<string, number> = {};

    for (const a of ASSETS) {
      scores[a] =
        mean(windowReturns[a]) / Math.sqrt(variance(windowReturns[a]));
    }

    normalize(scores);

    // BTC Dominance proxy
    // Find corresponding index in btcD for current date
    const currentDate = validDates[i];
    const btcDIndex = btcDIndexMap.get(currentDate)!;
    const domSignal = computeBTCDominanceSignal(btcD, btcDIndex);

    // scale weights
    scores["BTC-USD"] *= domSignal.btcFactor;
    scores["ETH-USD"] *= domSignal.altFactor;
    scores["SOL-USD"] *= domSignal.altFactor;

    normalize(scores);

    // Get cash (USDT) weight from signal
    const usdtWeight = domSignal.cashWeight;

    const risk = 1 - usdtWeight;

    allocations.push({
      date: new Date(validDates[i]),
      BTC: scores["BTC-USD"] * risk,
      ETH: scores["ETH-USD"] * risk,
      SOL: scores["SOL-USD"] * risk,
      USDT: usdtWeight,
    });

    // Validation: ensure weights sum to approximately 1
    const totalWeight =
      scores["BTC-USD"] * risk +
      scores["ETH-USD"] * risk +
      scores["SOL-USD"] * risk +
      usdtWeight;

    if (Math.abs(totalWeight - 1.0) > 0.001) {
      console.warn(
        `Warning at ${new Date(validDates[i]).toISOString()}: ` +
          `Weights sum to ${totalWeight.toFixed(6)}, expected 1.0`
      );
    }
  }

  const latest = allocations[allocations.length - 1];

  console.log("\n📊 Adaptive DCA Allocation (Latest %)");
  console.log({
    BTC: (latest.BTC * 100).toFixed(2),
    ETH: (latest.ETH * 100).toFixed(2),
    SOL: (latest.SOL * 100).toFixed(2),
    USDT: (latest.USDT * 100).toFixed(2),
  });

  const currentAsset = {
    BTC: 0.00254997,
    ETH: 0.2604319,
    SOL: 0,
    USDT: 179.2,
  };
  const monthlyDCA = 100;
  const dcaAction = await calculateDCAAllocation(
    latest.date,
    currentAsset,
    latest,
    monthlyDCA
  );

  const assets: Asset[] = ["BTC", "ETH", "SOL", "USDT"];

  console.log("DCA action");
  for (const asset of assets) {
    console.log(`${asset}: ${dcaAction[asset].toFixed(2)}`);
  }
}

main();
