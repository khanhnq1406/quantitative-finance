/**
 * BTC Dominance Simulator
 * Simulates various market regimes to test portfolio allocation
 */

import { Price } from "./main";
import { computeBTCDominanceSignal, BTCDomConfig } from "./btcDominanceImproved";
import {
  calculateLogReturns,
  mean,
  std,
  covarianceMatrix,
  sharpeRatio,
  softmax,
} from "./stats";

export type SimScenario = {
  name: string;
  btcDominanceBase: number; // Base BTC dominance %
  priceTrend: "bull" | "bear" | "sideways";
  volatility: "low" | "medium" | "high";
  description: string;
};

export type SimResult = {
  scenario: string;
  btcDominance: number;
  signal: number;
  regime: string;
  allocation: {
    BTC: number;
    ETH: number;
    SOL: number;
    USDT: number;
  };
};

// Historical-like scenarios based on actual crypto market cycles
const SCENARIOS: SimScenario[] = [
  {
    name: "BTC Peak (2021 Alt Season)",
    btcDominanceBase: 42,
    priceTrend: "bull",
    volatility: "high",
    description: "BTC dominance low, altcoins rallying hard",
  },
  {
    name: "BTC Dominance High (2019-2020)",
    btcDominanceBase: 65,
    priceTrend: "bull",
    volatility: "medium",
    description: "BTC leading, alts stagnant",
  },
  {
    name: "Bear Market (2022)",
    btcDominanceBase: 48,
    priceTrend: "bear",
    volatility: "high",
    description: "Everything crashing, BTC slightly outperforming",
  },
  {
    name: "Accumulation (2023)",
    btcDominanceBase: 52,
    priceTrend: "sideways",
    volatility: "low",
    description: "Market consolidating, balanced regime",
  },
  {
    name: "BTC Super Cycle",
    btcDominanceBase: 70,
    priceTrend: "bull",
    volatility: "high",
    description: "BTC extreme dominance (like 2017)",
  },
  {
    name: "Alt Super Cycle",
    btcDominanceBase: 38,
    priceTrend: "bull",
    volatility: "high",
    description: "Extreme alt season (like 2021 May)",
  },
];

/**
 * Generate synthetic price data for simulation
 */
function generateSyntheticPrices(
  basePrice: number,
  days: number,
  trend: "bull" | "bear" | "sideways",
  volatility: "low" | "medium" | "high"
): number[] {
  const volMultipliers = { low: 0.01, medium: 0.03, high: 0.06 };
  const trendDrifts = { bull: 0.002, bear: -0.001, sideways: 0 };

  const dailyVol = volMultipliers[volatility];
  const drift = trendDrifts[trend];

  const prices = [basePrice];
  let currentPrice = basePrice;

  for (let i = 1; i < days; i++) {
    // Geometric Brownian Motion
    const shock = (Math.random() - 0.5) * 2 * dailyVol; // Random shock
    const change = drift + shock;
    currentPrice = currentPrice * (1 + change);
    prices.push(Math.max(currentPrice, 1)); // Minimum $1
  }

  return prices;
}

/**
 * Generate synthetic BTC dominance prices
 */
function generateBTCDominancePrices(
  baseDominance: number,
  days: number
): Price[] {
  const prices: Price[] = [];
  const startDate = new Date();
  startDate.setDate(startDate.getDate() - days);

  // Add some noise and trend to dominance
  let currentDom = baseDominance;

  for (let i = 0; i < days; i++) {
    // Random walk with mean reversion
    const noise = (Math.random() - 0.5) * 2; // ±1% daily
    const meanReversion = (50 - currentDom) * 0.01; // Slight pull to 50%

    currentDom += noise + meanReversion;
    currentDom = Math.max(30, Math.min(80, currentDom)); // Clamp 30-80%

    const date = new Date(startDate);
    date.setDate(date.getDate() + i);

    prices.push({ date, close: currentDom });
  }

  return prices;
}

/**
 * Simulate allocation for a given scenario
 */
export function simulateScenario(
  scenario: SimScenario,
  config: BTCDomConfig,
  portfolioConfig: {
    softmaxTemperature: number;
    riskFreeRate: number;
    minBtcWeight: number;
  }
): SimResult {
  const days = 500; // 500 days of data
  const windowSize = 90; // 90 day window

  // Generate synthetic data
  const btcPrices = generateSyntheticPrices(50000, days, scenario.priceTrend, scenario.volatility);
  const ethPrices = generateSyntheticPrices(3000, days, scenario.priceTrend, scenario.volatility);
  const solPrices = generateSyntheticPrices(100, days, scenario.priceTrend, scenario.volatility);

  const btcDPrices = generateBTCDominancePrices(scenario.btcDominanceBase, days);

  // Calculate returns for last windowSize days
  const btcReturns = calculateLogReturns(btcPrices.slice(-windowSize - 1));
  const ethReturns = calculateLogReturns(ethPrices.slice(-windowSize - 1));
  const solReturns = calculateLogReturns(solPrices.slice(-windowSize - 1));

  // Calculate Sharpe ratios
  const rf = portfolioConfig.riskFreeRate;
  const btcSharpe = sharpeRatio(mean(btcReturns), std(btcReturns), rf);
  const ethSharpe = sharpeRatio(mean(ethReturns), std(ethReturns), rf);
  const solSharpe = sharpeRatio(mean(solReturns), std(solReturns), rf);

  // Correlation penalty (simplified)
  const ethBtcCorr = 0.7; // Assume 70% correlation
  const solBtcCorr = 0.5; // Assume 50% correlation

  const adjustedEthSharpe = ethSharpe * (1 - 0.5 * ethBtcCorr);
  const adjustedSolSharpe = solSharpe * (1 - 0.5 * solBtcCorr);

  // Softmax normalization
  const rawScores = [btcSharpe, adjustedEthSharpe, adjustedSolSharpe];
  const normalizedScores = softmax(rawScores, portfolioConfig.softmaxTemperature);

  // Calculate BTC dominance signal at the end
  const signalIndex = btcDPrices.length - 1;
  const domSignal = computeBTCDominanceSignal(btcDPrices, signalIndex, config);

  // Apply factors
  const adjustedScores = {
    BTC: normalizedScores[0] * domSignal.btcFactor,
    ETH: normalizedScores[1] * domSignal.altFactor,
    SOL: normalizedScores[2] * domSignal.altFactor,
  };

  // Renormalize
  const adjustedValues = Object.values(adjustedScores);
  const finalRiskWeights = softmax(adjustedValues, portfolioConfig.softmaxTemperature);

  let finalWeights = {
    BTC: finalRiskWeights[0],
    ETH: finalRiskWeights[1],
    SOL: finalRiskWeights[2],
  };

  // Enforce min BTC weight
  if (finalWeights.BTC < portfolioConfig.minBtcWeight) {
    const btcDeficit = portfolioConfig.minBtcWeight - finalWeights.BTC;
    finalWeights.BTC = portfolioConfig.minBtcWeight;

    const otherTotal = finalWeights.ETH + finalWeights.SOL;
    if (otherTotal > 0) {
      finalWeights.ETH *= (1 - portfolioConfig.minBtcWeight) / otherTotal;
      finalWeights.SOL *= (1 - portfolioConfig.minBtcWeight) / otherTotal;
    }
  }

  // Apply cash weight
  const risk = 1 - domSignal.cashWeight;

  const allocation = {
    BTC: finalWeights.BTC * risk,
    ETH: finalWeights.ETH * risk,
    SOL: finalWeights.SOL * risk,
    USDT: domSignal.cashWeight,
  };

  // Determine regime
  let regime = "";
  if (domSignal.signal > 1) regime = "Strong BTC";
  else if (domSignal.signal > 0.5) regime = "Moderate BTC";
  else if (domSignal.signal > -0.5) regime = "Balanced";
  else if (domSignal.signal > -1) regime = "Moderate Alt";
  else regime = "Strong Alt";

  return {
    scenario: scenario.name,
    btcDominance: btcDPrices[btcDPrices.length - 1].close,
    signal: domSignal.signal,
    regime,
    allocation,
  };
}

/**
 * Run all scenarios and print results
 */
export function runAllScenarios(
  config: BTCDomConfig,
  portfolioConfig: {
    softmaxTemperature: number;
    riskFreeRate: number;
    minBtcWeight: number;
  }
): SimResult[] {
  const results: SimResult[] = [];

  console.log("\n" + "=".repeat(80));
  console.log("🎮 MARKET REGIME SIMULATION");
  console.log("=".repeat(80));

  for (const scenario of SCENARIOS) {
    const result = simulateScenario(scenario, config, portfolioConfig);
    results.push(result);

    console.log(`\n📊 ${scenario.name}`);
    console.log(`   ${scenario.description}`);
    console.log(`   BTC Dominance: ${result.btcDominance.toFixed(1)}%`);
  }

  return results;
}

/**
 * Print simulation summary table
 */
export function printSimulationSummary(results: SimResult[]): void {
  console.log("\n" + "=".repeat(100));
  console.log("SIMULATION RESULTS - Portfolio Allocation by Market Regime");
  console.log("=".repeat(100));
  console.log();
  console.log(
    `${"Scenario".padEnd(30)} | ${"BTC.D".padStart(6)} | ${"Signal".padStart(7)} | ${"Regime".padEnd(15)} | ${"BTC".padStart(6)} | ${"ETH".padStart(6)} | ${"SOL".padStart(6)} | ${"Cash".padStart(6)}`
  );
  console.log("-".repeat(100));

  for (const r of results) {
    console.log(
      `${r.scenario.padEnd(30)} | ${r.btcDominance.toFixed(1).padStart(6)}% | ${r.signal.toFixed(2).padStart(7)} | ${r.regime.padEnd(15)} | ${(r.allocation.BTC * 100).toFixed(1).padStart(6)}% | ${(r.allocation.ETH * 100).toFixed(1).padStart(6)}% | ${(r.allocation.SOL * 100).toFixed(1).padStart(6)}% | ${(r.allocation.USDT * 100).toFixed(1).padStart(6)}%`
    );
  }

  console.log("-".repeat(100));

  // Analysis
  console.log("\n📈 KEY INSIGHTS:");
  console.log("-".repeat(100));

  const sortedByBtcDom = [...results].sort((a, b) => b.btcDominance - a.btcDominance);
  const highestBtcDom = sortedByBtcDom[0];
  const lowestBtcDom = sortedByBtcDom[sortedByBtcDom.length - 1];

  console.log(`\n1. BTC Dominance Range: ${lowestBtcDom.btcDominance.toFixed(1)}% - ${highestBtcDom.btcDominance.toFixed(1)}%`);
  console.log(`   - Highest BTC alloc: ${(Math.max(...results.map(r => r.allocation.BTC)) * 100).toFixed(1)}% at ${highestBtcDom.scenario}`);
  console.log(`   - Lowest BTC alloc:  ${(Math.min(...results.map(r => r.allocation.BTC)) * 100).toFixed(1)}% at ${lowestBtcDom.scenario}`);

  const avgBtc = results.reduce((sum, r) => sum + r.allocation.BTC, 0) / results.length;
  const avgEth = results.reduce((sum, r) => sum + r.allocation.ETH, 0) / results.length;
  const avgSol = results.reduce((sum, r) => sum + r.allocation.SOL, 0) / results.length;
  const avgCash = results.reduce((sum, r) => sum + r.allocation.USDT, 0) / results.length;

  console.log(`\n2. Average Allocation Across All Regimes:`);
  console.log(`   - BTC:  ${(avgBtc * 100).toFixed(1)}%`);
  console.log(`   - ETH:  ${(avgEth * 100).toFixed(1)}%`);
  console.log(`   - SOL:  ${(avgSol * 100).toFixed(1)}%`);
  console.log(`   - Cash: ${(avgCash * 100).toFixed(1)}%`);

  const strongBtc = results.filter(r => r.regime.includes("BTC"));
  const strongAlt = results.filter(r => r.regime.includes("Alt"));

  if (strongBtc.length > 0) {
    const avgStrongBtc = strongBtc.reduce((sum, r) => sum + r.allocation.BTC, 0) / strongBtc.length;
    console.log(`\n3. Strong BTC Regimes: BTC = ${(avgStrongBtc * 100).toFixed(1)}% average`);
  }

  if (strongAlt.length > 0) {
    const avgStrongAlt = strongAlt.reduce((sum, r) => sum + r.allocation.BTC, 0) / strongAlt.length;
    console.log(`   Strong Alt Regimes: BTC = ${(avgStrongAlt * 100).toFixed(1)}% average`);
  }

  console.log("\n" + "=".repeat(100));
}
