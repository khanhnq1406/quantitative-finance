/**
 * Backtest Module for Adaptive DCA Strategy
 * Analyzes portfolio allocation across different BTC Dominance regimes
 */

import { Price } from "./main";
import { Allocation } from "./mainImproved";
import { computeBTCDominanceSignal, BTCDomConfig } from "./btcDominanceImproved";
import { mean, std } from "./stats";

export type BacktestResult = {
  date: Date;
  btcDominance: number;
  signal: number;
  regime: string;
  allocation: Allocation;
};

export type RegimeStats = {
  regime: string;
  count: number;
  avgBtcPct: number;
  avgEthPct: number;
  avgSolPct: number;
  avgUsdtPct: number;
  avgSignal: number;
  avgBtcDominance: number;
};

/**
 * Run backtest on historical allocations
 */
export function analyzeBacktest(
  allocations: Allocation[],
  btcDPrices: Price[],
  btcDIndexMap: Map<number, number>,
  validDates: number[],
  config: BTCDomConfig
): BacktestResult[] {
  const results: BacktestResult[] = [];

  for (let i = 0; i < allocations.length; i++) {
    const alloc = allocations[i];
    const date = alloc.date.getTime();

    const btcDIndex = btcDIndexMap.get(date);
    if (btcDIndex === undefined) continue;

    const signal = computeBTCDominanceSignal(btcDPrices, btcDIndex, config);
    const btcDomPrice = btcDPrices[btcDIndex].close;

    let regime = "";
    if (signal.signal > 1) regime = "Strong BTC";
    else if (signal.signal > 0.5) regime = "Moderate BTC";
    else if (signal.signal > -0.5) regime = "Balanced";
    else if (signal.signal > -1) regime = "Moderate Alt";
    else regime = "Strong Alt";

    results.push({
      date: alloc.date,
      btcDominance: btcDomPrice,
      signal: signal.signal,
      regime,
      allocation: alloc,
    });
  }

  return results;
}

/**
 * Group results by regime and calculate statistics
 */
export function calculateRegimeStats(results: BacktestResult[]): RegimeStats[] {
  const regimeGroups = new Map<string, BacktestResult[]>();

  // Group by regime
  for (const r of results) {
    if (!regimeGroups.has(r.regime)) {
      regimeGroups.set(r.regime, []);
    }
    regimeGroups.get(r.regime)!.push(r);
  }

  const stats: RegimeStats[] = [];

  for (const [regime, group] of regimeGroups.entries()) {
    const btcPcts = group.map((r) => r.allocation.BTC * 100);
    const ethPcts = group.map((r) => r.allocation.ETH * 100);
    const solPcts = group.map((r) => r.allocation.SOL * 100);
    const usdtPcts = group.map((r) => r.allocation.USDT * 100);
    const signals = group.map((r) => r.signal);
    const btcDoms = group.map((r) => r.btcDominance);

    stats.push({
      regime,
      count: group.length,
      avgBtcPct: mean(btcPcts),
      avgEthPct: mean(ethPcts),
      avgSolPct: mean(solPcts),
      avgUsdtPct: mean(usdtPcts),
      avgSignal: mean(signals),
      avgBtcDominance: mean(btcDoms),
    });
  }

  // Sort by signal (descending)
  stats.sort((a, b) => b.avgSignal - a.avgSignal);

  return stats;
}

/**
 * Find extreme cases (highest/lowest BTC allocation)
 */
export function findExtremes(results: BacktestResult[]): {
  highestBtc: BacktestResult;
  lowestBtc: BacktestResult;
  highestCash: BacktestResult;
  lowestCash: BacktestResult;
} {
  const sortedByBtc = [...results].sort((a, b) => b.allocation.BTC - a.allocation.BTC);
  const sortedByCash = [...results].sort((a, b) => b.allocation.USDT - a.allocation.USDT);

  return {
    highestBtc: sortedByBtc[0],
    lowestBtc: sortedByBtc[sortedByBtc.length - 1],
    highestCash: sortedByCash[0],
    lowestCash: sortedByCash[sortedByCash.length - 1],
  };
}

/**
 * Print backtest summary
 */
export function printBacktestSummary(
  stats: RegimeStats[],
  extremes: ReturnType<typeof findExtremes>
): void {
  console.log("\n" + "=".repeat(70));
  console.log("📊 BACKTEST SUMMARY - Allocation by BTC Dominance Regime");
  console.log("=".repeat(70));
  console.log();
  console.log(
    `${"Regime".padEnd(15)} | ${"Days".padStart(5)} | ${"BTC Dominance".padStart(12)} | ${"Signal".padStart(7)} | ${"BTC".padStart(6)} | ${"ETH".padStart(6)} | ${"SOL".padStart(6)} | ${"Cash".padStart(6)}`
  );
  console.log("-".repeat(70));

  for (const s of stats) {
    console.log(
      `${s.regime.padEnd(15)} | ${(s.count.toString()).padStart(5)} | ${s.avgBtcDominance.toFixed(1).padStart(12)}% | ${s.avgSignal.toFixed(2).padStart(7)} | ${s.avgBtcPct.toFixed(1).padStart(6)}% | ${s.avgEthPct.toFixed(1).padStart(6)}% | ${s.avgSolPct.toFixed(1).padStart(6)}% | ${s.avgUsdtPct.toFixed(1).padStart(6)}%`
    );
  }

  console.log("-".repeat(70));
  console.log("\n" + "=".repeat(70));
  console.log("🔍 EXTREME CASES");
  console.log("=".repeat(70));

  console.log(
    `\n📈 Highest BTC Allocation: ${(extremes.highestBtc.allocation.BTC * 100).toFixed(1)}%`
  );
  console.log(`   Date: ${extremes.highestBtc.date.toISOString().split("T")[0]}`);
  console.log(`   BTC Dominance: ${extremes.highestBtc.btcDominance.toFixed(1)}%`);
  console.log(`   Signal: ${extremes.highestBtc.signal.toFixed(2)}`);
  console.log(`   Regime: ${extremes.highestBtc.regime}`);

  console.log(
    `\n📉 Lowest BTC Allocation: ${(extremes.lowestBtc.allocation.BTC * 100).toFixed(1)}%`
  );
  console.log(`   Date: ${extremes.lowestBtc.date.toISOString().split("T")[0]}`);
  console.log(`   BTC Dominance: ${extremes.lowestBtc.btcDominance.toFixed(1)}%`);
  console.log(`   Signal: ${extremes.lowestBtc.signal.toFixed(2)}`);
  console.log(`   Regime: ${extremes.lowestBtc.regime}`);

  console.log(
    `\n💰 Highest Cash Allocation: ${(extremes.highestCash.allocation.USDT * 100).toFixed(1)}%`
  );
  console.log(`   Date: ${extremes.highestCash.date.toISOString().split("T")[0]}`);
  console.log(`   BTC Dominance: ${extremes.highestCash.btcDominance.toFixed(1)}%`);
  console.log(`   Signal: ${extremes.highestCash.signal.toFixed(2)}`);
  console.log(`   Regime: ${extremes.highestCash.regime}`);

  console.log("\n" + "=".repeat(70));
}

/**
 * Export backtest results to CSV
 */
export function exportToCsv(results: BacktestResult[], filename: string): void {
  const headers = [
    "Date",
    "BTC_Dominance",
    "Signal",
    "Regime",
    "BTC_Pct",
    "ETH_Pct",
    "SOL_Pct",
    "USDT_Pct",
  ];

  const rows = results.map((r) => [
    r.date.toISOString().split("T")[0],
    r.btcDominance.toFixed(2),
    r.signal.toFixed(4),
    r.regime,
    (r.allocation.BTC * 100).toFixed(2),
    (r.allocation.ETH * 100).toFixed(2),
    (r.allocation.SOL * 100).toFixed(2),
    (r.allocation.USDT * 100).toFixed(2),
  ]);

  const csvContent = [
    headers.join(","),
    ...rows.map((row) => row.join(",")),
  ].join("\n");

  require("fs").writeFileSync(filename, csvContent);
  console.log(`\n📁 Exported ${results.length} records to ${filename}`);
}
