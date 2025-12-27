/**
 * IMPROVED Adaptive DCA Portfolio Allocation
 *
 * Key improvements from original:
 * 1. Log returns instead of arithmetic returns
 * 2. Covariance matrix for proper portfolio optimization
 * 3. Bounded BTC/Alt factors (prevents extreme concentrations)
 * 4. Proper Sharpe ratio with risk-free rate
 * 5. Softmax normalization (no arbitrary shifts)
 * 6. Better economic rationale documentation
 */

import YahooFinance from "yahoo-finance2";
import { calculateDCAAllocation, Asset } from "./dca";
import {
  analyzeBacktest,
  calculateRegimeStats,
  findExtremes,
  printBacktestSummary,
  exportToCsv,
} from "./backtest";
import { runAllScenarios, printSimulationSummary } from "./simulator";
import {
  computeBTCDominanceSignal,
  validateConfig,
  explainSignal,
  type BTCDomConfig,
} from "./btcDominanceImproved";
import {
  calculateLogReturns,
  mean,
  std,
  covarianceMatrix,
  portfolioReturn,
  portfolioStd,
  sharpeRatio,
  softmax,
  ema,
} from "./stats";

const yahoo = new YahooFinance({
  suppressNotices: ["ripHistorical"],
});

/**
 * Asset Configuration
 * To add a new asset, simply add it to ASSETS array.
 * BTC-USD must be first as it's the base asset for dominance calculations.
 */
export const ASSETS = ["BTC-USD", "ETH-USD", "SOL-USD"] as const;

// Extract asset names (e.g., "BTC" from "BTC-USD") for type-safe access
type AssetSymbol = (typeof ASSETS)[number];
export type AssetName = AssetSymbol extends `${infer Name}-USD` ? Name : never;

/**
 * Helper to get asset name from symbol (e.g., "BTC-USD" -> "BTC")
 */
function getAssetName(symbol: AssetSymbol): AssetName {
  return symbol.replace("-USD", "") as AssetName;
}

/**
 * Helper to get all asset names
 */
const ASSET_NAMES = ASSETS.map(getAssetName) as [AssetName, ...AssetName[]];

/**
 * Helper to check if an asset is BTC (the base asset)
 */
function isBTC(asset: AssetSymbol): boolean {
  return asset === "BTC-USD";
}

const START = new Date("2001-01-01");
const END = new Date();

const ROLLING_DAYS = 365 * 5;

// Risk-free rate: ~3.5% annual → ~0.0096% daily
// Use T-bill rate as proxy
const RISK_FREE_DAILY = Math.log(1 + 0.035) / 365;

export type Price = { date: Date; close: number };

/**
 * Dynamic Allocation type that automatically includes all assets from ASSETS
 * plus USDT for cash allocation.
 *
 * When adding a new asset to ASSETS, it will automatically appear in Allocation.
 */
export type Allocation = {
  date: Date;
  USDT: number;
} & {
  [K in AssetName]: number;
};

// Portfolio configuration with economic rationale
const PORTFOLIO_CONFIG = {
  // Rolling window for statistics
  rollingWindow: ROLLING_DAYS,

  // BTC Dominance signal config
  btcDominance: {
    zWindow: 180, // 6 months z-score window
    emaShort: 30, // 1 month short EMA
    emaLong: 90, // 3 months long EMA
    alpha: 0.7, // Weight on z-score (mean-reversion)
    beta: 0.3, // Weight on momentum (trend)
    maxBtcFactor: 5.0, // Max 5x weight for BTC
    minAltFactor: 0.3, // Min 30% weight for Alts
    signalScaling: "bounded" as const, // Use bounded scaling
  },

  // Softmax temperature for score normalization
  // Higher = more uniform, Lower = more extreme
  // 1.0 is standard softmax
  softmaxTemperature: 0.8, // Lower = more aggressive allocation (favor high scores)

  // Risk-free rate (daily)
  riskFreeRate: RISK_FREE_DAILY,

  // Minimum BTC allocation (optional floor)
  minBtcWeight: 0.5, // Force BTC >= 50%
};

// Validate config
validateConfig(PORTFOLIO_CONFIG.btcDominance);

async function fetchPrices(symbol: string): Promise<Price[]> {
  console.log(`Downloading ${symbol}...`);
  const res = await yahoo.chart(symbol, {
    period1: START,
    period2: END,
    interval: "1d",
  });

  return (res.quotes || [])
    .filter((q) => q.close !== null && q.close > 0)
    .map((q) => ({ date: q.date, close: q.close! }));
}

/**
 * IMPROVED: Mean-Variance Score using Covariance
 *
 * Instead of treating each asset independently, we consider:
 * 1. Expected returns
 * 2. Individual variances
 * 3. Correlations between assets
 *
 * For computational efficiency, we use a simplified approach:
 * - Calculate individual Sharpe ratios
 * - Adjust for correlation with BTC (benchmark)
 */
function calculateMeanVarianceScores(
  returnsMap: Record<AssetSymbol, number[]>,
  config: typeof PORTFOLIO_CONFIG
): Record<AssetSymbol, number> {
  const scores: Partial<Record<AssetSymbol, number>> = {};

  // Calculate Sharpe ratio for each asset
  for (const asset of ASSETS) {
    const returns = returnsMap[asset];
    const expectedReturn = mean(returns);
    const volatility = std(returns);
    const sharpe = sharpeRatio(expectedReturn, volatility, config.riskFreeRate);

    scores[asset] = sharpe;
  }

  // Adjustment for correlation (optional enhancement)
  // Penalize assets highly correlated with BTC (less diversification benefit)
  const btcAsset = ASSETS[0]; // First asset is base (BTC)
  const btcReturns = returnsMap[btcAsset];

  for (const asset of ASSETS) {
    if (isBTC(asset)) continue;

    const assetReturns = returnsMap[asset];

    // Calculate correlation with base asset
    const btcMean = mean(btcReturns);
    const assetMean = mean(assetReturns);

    let covariance = 0;
    let btcVar = 0;
    let assetVar = 0;

    const n = Math.min(btcReturns.length, assetReturns.length);
    for (let i = 0; i < n; i++) {
      const btcDev = btcReturns[i] - btcMean;
      const assetDev = assetReturns[i] - assetMean;
      covariance += btcDev * assetDev;
      btcVar += btcDev * btcDev;
      assetVar += assetDev * assetDev;
    }

    covariance /= n - 1;
    btcVar /= n - 1;
    assetVar /= n - 1;

    const correlation = covariance / (Math.sqrt(btcVar * assetVar) || 1e-8);

    // Penalize high correlation: reduce score by correlation factor
    // If correlation = 1, score is reduced by 50%
    // If correlation = 0, score is unchanged
    scores[asset] = scores[asset]! * (1 - 0.5 * Math.abs(correlation));
  }

  return scores as Record<AssetSymbol, number>;
}

async function main() {
  console.log("=".repeat(60));
  console.log("IMPROVED Adaptive DCA Portfolio Allocation");
  console.log("=".repeat(60));
  console.log("\nDownloading price data...");

  const prices: Record<string, Price[]> = {};
  for (const a of ASSETS) {
    prices[a] = await fetchPrices(a);
  }

  // ===== BUILD PRICE MAPS =====
  const priceMap: Record<AssetSymbol, Map<number, number>> = {} as Record<
    AssetSymbol,
    Map<number, number>
  >;
  for (const a of ASSETS) {
    priceMap[a] = new Map(prices[a].map((p) => [p.date.getTime(), p.close]));
  }

  // ===== COMMON DATES =====
  // Find dates that exist across all assets
  const baseAsset = ASSETS[0];
  let commonDates = prices[baseAsset].map((p) => p.date.getTime());

  // Filter to include only dates present in all assets
  for (const asset of ASSETS) {
    commonDates = commonDates.filter((d) => priceMap[asset].has(d));
  }

  commonDates.sort((a, b) => a - b);

  console.log(`\nCommon dates across all assets: ${commonDates.length}`);

  // ===== FETCH BTC DOMINANCE DATA =====
  const btcD = await fetchPrices("BTCD-USD");

  // Map BTCD dates to their index in btcD array
  const btcDIndexMap = new Map<number, number>();
  for (let idx = 0; idx < btcD.length; idx++) {
    btcDIndexMap.set(btcD[idx].date.getTime(), idx);
  }

  const validDates = commonDates.filter((d) => btcDIndexMap.has(d));

  console.log(`Valid dates with BTCD data: ${validDates.length}`);

  // Calculate rolling window based on:
  // 1. Config window
  // 2. Available data
  // 3. BTC dominance zWindow requirement
  const maxRequiredWindow = Math.max(
    PORTFOLIO_CONFIG.rollingWindow,
    PORTFOLIO_CONFIG.btcDominance.zWindow
  );

  const actualRollingDays = Math.min(
    maxRequiredWindow,
    Math.floor(validDates.length * 0.5),
    validDates.length - 1
  );

  if (validDates.length <= actualRollingDays) {
    throw new Error(
      `Not enough data: have ${validDates.length}, need ${
        actualRollingDays + 1
      }`
    );
  }

  console.log(`Using rolling window: ${actualRollingDays} days`);

  // ===== ROLLING OPTIMIZATION =====
  const allocations: Allocation[] = [];

  console.log("\nCalculating rolling allocations...");

  // Skip indices where btcD doesn't have enough history for zWindow/emaLong
  const minBtcDIndex = Math.max(
    PORTFOLIO_CONFIG.btcDominance.zWindow,
    PORTFOLIO_CONFIG.btcDominance.emaLong
  );

  for (let i = actualRollingDays; i < validDates.length; i++) {
    const currentDate = validDates[i];
    const btcDIndex = btcDIndexMap.get(currentDate)!;

    // Skip if not enough BTCD history for signal calculation
    if (btcDIndex < minBtcDIndex) {
      continue;
    }
    const windowDates = validDates.slice(i - actualRollingDays + 1, i + 1);

    // ===== CALCULATE LOG RETURNS (IMPROVED) =====
    // Initialize returns map dynamically based on ASSETS
    const returnsMap: Record<AssetSymbol, number[]> = {} as Record<
      AssetSymbol,
      number[]
    >;

    for (const a of ASSETS) {
      const windowPrices: number[] = [];
      for (const d of windowDates) {
        windowPrices.push(priceMap[a].get(d)!);
      }
      // Use log returns instead of arithmetic
      returnsMap[a] = calculateLogReturns(windowPrices);
    }

    // ===== MEAN-VARIANCE SCORES (IMPROVED) =====
    const scores = calculateMeanVarianceScores(returnsMap, PORTFOLIO_CONFIG);

    // ===== SOFTMAX NORMALIZATION (IMPROVED) =====
    // No arbitrary shifts - use proper softmax
    const scoreValues = ASSETS.map((a) => scores[a]);
    const normalizedScores = softmax(
      scoreValues,
      PORTFOLIO_CONFIG.softmaxTemperature
    );

    const normalizedScoresMap: Record<AssetSymbol, number> = {} as Record<
      AssetSymbol,
      number
    >;
    ASSETS.forEach((a, idx) => {
      normalizedScoresMap[a] = normalizedScores[idx];
    });

    // ===== BTC DOMINANCE SIGNAL (IMPROVED) =====
    // Already have currentDate and btcDIndex from above
    const domSignal = computeBTCDominanceSignal(
      btcD,
      btcDIndex,
      PORTFOLIO_CONFIG.btcDominance
    );

    // Apply factors dynamically
    // First asset (BTC) gets btcFactor, others get altFactor
    const adjustedScores: Record<AssetSymbol, number> = {} as Record<
      AssetSymbol,
      number
    >;
    ASSETS.forEach((a, idx) => {
      const factor = idx === 0 ? domSignal.btcFactor : domSignal.altFactor;
      adjustedScores[a] = normalizedScoresMap[a] * factor;
    });

    // Renormalize after applying factors
    const adjustedValues = ASSETS.map((a) => adjustedScores[a]);
    const finalRiskWeights = softmax(
      adjustedValues,
      PORTFOLIO_CONFIG.softmaxTemperature
    );

    const finalWeights: Record<AssetSymbol, number> = {} as Record<
      AssetSymbol,
      number
    >;
    ASSETS.forEach((a, idx) => {
      finalWeights[a] = finalRiskWeights[idx];
    });

    // ===== ENFORCE MIN BTC WEIGHT (Optional) =====
    // If base asset weight is below minimum, redistribute from other assets
    const minBtcWeight = PORTFOLIO_CONFIG.minBtcWeight ?? 0;
    const baseAsset = ASSETS[0];

    if (finalWeights[baseAsset] < minBtcWeight) {
      const btcDeficit = minBtcWeight - finalWeights[baseAsset];
      finalWeights[baseAsset] = minBtcWeight;

      // Reduce other assets proportionally
      let otherTotal = 0;
      for (const asset of ASSETS) {
        if (!isBTC(asset)) {
          otherTotal += finalWeights[asset];
        }
      }

      if (otherTotal > 0) {
        for (const asset of ASSETS) {
          if (!isBTC(asset)) {
            finalWeights[asset] *= (1 - minBtcWeight) / otherTotal;
          }
        }
      }
    }

    // ===== APPLY CASH WEIGHT =====
    const usdtWeight = domSignal.cashWeight;
    const risk = 1 - usdtWeight;

    // Build allocation object dynamically
    const allocation: Allocation = {
      date: new Date(validDates[i]),
      USDT: usdtWeight,
    } as Allocation;

    ASSETS.forEach((asset) => {
      allocation[getAssetName(asset)] = finalWeights[asset] * risk;
    });

    allocations.push(allocation);

    // Validation - sum all weights
    let totalWeight = usdtWeight;
    for (const asset of ASSETS) {
      totalWeight += finalWeights[asset] * risk;
    }

    if (Math.abs(totalWeight - 1.0) > 0.001) {
      console.warn(
        `Warning at ${new Date(validDates[i]).toISOString().split("T")[0]}: ` +
          `Weights sum to ${totalWeight.toFixed(6)}, expected 1.0`
      );
    }

    // Log progress every 30 days
    if (i % 30 === 0) {
      const progress =
        ((i - actualRollingDays) / (validDates.length - actualRollingDays)) *
        100;
      process.stdout.write(`\rProgress: ${progress.toFixed(1)}%`);
    }
  }

  console.log("\rProgress: 100.0%");

  // ===== LATEST ALLOCATION =====
  const latest = allocations[allocations.length - 1];

  console.log("\n" + "=".repeat(60));
  console.log("📊 IMPROVED Adaptive DCA Allocation (Latest)");
  console.log("=".repeat(60));
  console.log(`Date: ${latest.date.toISOString().split("T")[0]}`);
  console.log("-".repeat(60));

  // Display all assets dynamically
  for (const asset of ASSETS) {
    const assetName = getAssetName(asset);
    const allocation = latest[assetName];
    console.log(`${assetName.padEnd(6)}  ${(allocation * 100).toFixed(2)}%`);
  }
  console.log(`USDT    ${(latest.USDT * 100).toFixed(2)}%`);
  console.log("-".repeat(60));

  // Calculate total dynamically
  let total = latest.USDT;
  for (const asset of ASSETS) {
    total += latest[getAssetName(asset)];
  }
  console.log(`Total:   ${(total * 100).toFixed(2)}%`);

  // ===== EXPLAIN SIGNAL =====
  const currentDate = validDates[validDates.length - 1];
  const btcDIndex = btcDIndexMap.get(currentDate)!;
  const signal = computeBTCDominanceSignal(
    btcD,
    btcDIndex,
    PORTFOLIO_CONFIG.btcDominance
  );

  console.log("\n" + "=".repeat(60));
  console.log("📈 BTC Dominance Signal Analysis");
  console.log("=".repeat(60));
  console.log(explainSignal(signal));

  // ===== DCA ACTION =====
  // Build current holdings dynamically - update these values with your actual holdings
  const currentAsset: Record<Asset, number> = {
    BTC: 1,
    USDT: 179.2,
  } as Record<Asset, number>;

  const monthlyDCA = 150;

  console.log("\n" + "=".repeat(60));
  console.log("Current Holdings");
  console.log("=".repeat(60));

  // Display holdings dynamically
  for (const asset of ASSETS) {
    const assetName = getAssetName(asset);
    const holdings = currentAsset[assetName] || 0;
    console.log(`${assetName.padEnd(6)}  ${holdings.toFixed(8)} coins`);
  }
  console.log(`USDT    $${currentAsset.USDT.toFixed(2)}`);

  console.log("\n" + "=".repeat(60));
  console.log(`DCA Action ($${monthlyDCA}/month)`);
  console.log("=".repeat(60));

  const dcaAction = await calculateDCAAllocation(
    latest.date,
    currentAsset,
    latest,
    monthlyDCA
  );

  // Display DCA action dynamically
  for (const asset of ASSETS) {
    const assetName = getAssetName(asset);
    console.log(`${assetName}: $${dcaAction[assetName].toFixed(2)}`);
  }
  console.log(`USDT: $${dcaAction.USDT.toFixed(2)}`);

  console.log("\n" + "=".repeat(60));
  console.log("Configuration");
  console.log("=".repeat(60));
  console.log(`Rolling Window:      ${actualRollingDays} days`);
  console.log(
    `Risk-Free Rate:      ${(PORTFOLIO_CONFIG.riskFreeRate * 365 * 100).toFixed(
      2
    )}% annual`
  );
  console.log(`Softmax Temperature: ${PORTFOLIO_CONFIG.softmaxTemperature}`);
  console.log(
    `Max BTC Factor:      ${PORTFOLIO_CONFIG.btcDominance.maxBtcFactor}x`
  );
  console.log(
    `Min Alt Factor:      ${PORTFOLIO_CONFIG.btcDominance.minAltFactor}x`
  );
  console.log(
    `Min BTC Weight:      ${(PORTFOLIO_CONFIG.minBtcWeight * 100).toFixed(1)}%`
  );
  console.log("=".repeat(60));

  // // ===== BACKTEST ANALYSIS =====
  // console.log("\n" + "=".repeat(60));
  // console.log("📈 RUNNING BACKTEST ANALYSIS");
  // console.log("=".repeat(60));

  // const backtestResults = analyzeBacktest(
  //   allocations,
  //   btcD,
  //   btcDIndexMap,
  //   validDates,
  //   PORTFOLIO_CONFIG.btcDominance
  // );

  // const regimeStats = calculateRegimeStats(backtestResults);
  // const extremes = findExtremes(backtestResults);

  // printBacktestSummary(regimeStats, extremes);

  // // Export to CSV
  // exportToCsv(backtestResults, "backtest_results.csv");

  // // ===== MARKET REGIME SIMULATION =====
  // console.log("\n" + "=".repeat(60));
  // console.log("🎮 SIMULATING HISTORICAL MARKET REGIMES");
  // console.log("=".repeat(60));

  // const simResults = runAllScenarios(PORTFOLIO_CONFIG.btcDominance, {
  //   softmaxTemperature: PORTFOLIO_CONFIG.softmaxTemperature,
  //   riskFreeRate: PORTFOLIO_CONFIG.riskFreeRate,
  //   minBtcWeight: PORTFOLIO_CONFIG.minBtcWeight,
  // });

  // printSimulationSummary(simResults);
}

main().catch(console.error);
