import { Allocation, AssetName, ASSETS } from "./mainImproved";
import YahooFinance from "yahoo-finance2";

const yahoo = new YahooFinance({
  suppressNotices: ["ripHistorical"],
});

/**
 * Asset type includes all crypto assets plus USDT
 */
export type Asset = AssetName | "USDT";

/**
 * Helper to check if an asset is USDT (cash)
 */
function isUSDT(asset: Asset): asset is "USDT" {
  return asset === "USDT";
}

type Prices = Record<Asset, number>;
type Holdings = Record<Asset, number>;
type TargetWeights = Record<Asset, number>;

async function fetchLatestPrice(symbol: string): Promise<number> {
  const res = await yahoo.quote(symbol);
  if (!res.regularMarketPrice) {
    throw new Error(`No price for ${symbol}`);
  }
  return res.regularMarketPrice;
}

async function calculatePortfolioValue(holdings: Holdings) {
  // Build prices object dynamically
  const prices: Prices = {
    USDT: 1,
  } as Prices;

  for (const asset of ASSETS) {
    const assetName = asset.replace("-USD", "") as AssetName;
    prices[assetName] = await fetchLatestPrice(asset);
  }

  // Build values object dynamically
  const values = {} as Record<Asset, number>;
  for (const asset of ASSETS) {
    const assetName = asset.replace("-USD", "") as AssetName;
    values[assetName] = (holdings[assetName] || 0) * prices[assetName];
  }
  values.USDT = holdings.USDT;

  // Calculate total
  const total = Object.values(values).reduce((sum, v) => sum + v, 0);

  return { prices, values, total };
}

export async function calculateDCAAllocation(
  date: Date,
  holdings: Holdings,
  targetWeights: TargetWeights,
  monthlyDCA: number
): Promise<Allocation> {
  // Build assets list dynamically
  const assets: Asset[] = [...ASSETS.map((a: typeof ASSETS[number]) => a.replace("-USD", "") as AssetName), "USDT"];

  const {
    prices,
    values: currentValues,
    total: totalCurrentValue,
  } = await calculatePortfolioValue(holdings);

  const targetTotalValue = totalCurrentValue + monthlyDCA;

  // Build target values dynamically
  const targetValues: Record<Asset, number> = {} as Record<Asset, number>;
  for (const asset of assets) {
    targetValues[asset] = (targetWeights[asset] || 0) * targetTotalValue;
  }

  // Build gaps dynamically
  const gaps: Record<Asset, number> = {} as Record<Asset, number>;
  for (const asset of assets) {
    gaps[asset] = Math.max(0, targetValues[asset] - (currentValues[asset] || 0));
  }

  const totalGap = assets.reduce((sum, a) => sum + gaps[a], 0);

  const allocation: Allocation = {
    date,
    USDT: 0,
  } as Allocation;

  // Initialize all asset weights to 0
  for (const asset of ASSETS) {
    const assetName = asset.replace("-USD", "") as AssetName;
    allocation[assetName] = 0;
  }

  if (totalGap === 0) {
    allocation.USDT = monthlyDCA;
    return allocation;
  }

  for (const asset of assets) {
    allocation[asset] = (gaps[asset] / totalGap) * monthlyDCA;
  }

  return allocation;
}
