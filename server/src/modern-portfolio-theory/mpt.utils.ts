import YahooFinance from 'yahoo-finance2';
import {
  Allocation,
  Asset,
  BTCDomConfig,
  BTCDomSignal,
  Holdings,
  Price,
  Prices,
  RegimeFactors,
  VNIndexSignal,
  VNRegimeConfig,
} from './mpt.type';
import { DEFAULT_CONFIG, END, START } from './mpt.const';
import { DataManager } from './providers';

const yahoo = new YahooFinance({
  suppressNotices: ['ripHistorical'],
});

/**
 * Legacy fetchPrices using Yahoo Finance directly
 * @deprecated Use DataManager instead for better provider support
 */
export async function fetchPrices(
  symbol: string,
  start?: Date,
  end?: Date,
): Promise<Price[]> {
  console.log(`Downloading ${symbol}...`);
  const res = await yahoo.chart(symbol, {
    period1: start || START,
    period2: end || END,
    interval: '1d',
  });

  return (res.quotes || [])
    .filter((q) => q.close !== null && q.close > 0)
    .map((q) => ({ date: q.date, close: q.close! }));
}

/**
 * Create a DataManager instance with configurable providers
 *
 * Default configuration:
 * - Price data: Yahoo Finance (reliable, supports both stocks and crypto)
 * - BTC dominance: CoinMarketCap (historical data) with fallback to CoinGecko
 *
 * @param config - Provider configuration
 * @returns DataManager instance
 */
export function createDataManager(config?: {
  priceProvider?: 'yahoo' | 'coingecko';
  btcDominanceProvider?: 'yahoo' | 'coingecko' | 'coinmarketcap';
  enableFallback?: boolean;
}): DataManager {
  return new DataManager({
    priceProvider: config?.priceProvider || 'yahoo',
    btcDominanceProvider: config?.btcDominanceProvider || 'coinmarketcap',
    enableFallback: config?.enableFallback !== false,
  });
}

/**
 * Advanced Statistical Utilities for Portfolio Optimization
 * Implements proper financial mathematics with log returns and covariance
 */

export type LogReturn = number;
export type PriceSeries = number[];
export type ReturnMatrix = number[][];

/**
 * Calculate log returns: r_t = ln(P_t / P_{t-1})
 * Advantages over arithmetic returns:
 * - Additive over time: sum(r_t) = ln(P_T/P_0)
 * - Symmetric: +10% then -10% doesn't equal 0%
 * - Better statistical properties
 */
export function calculateLogReturns(prices: number[]): number[] {
  if (prices.length < 2) return [];
  return prices.slice(1).map((p, i) => Math.log(p / prices[i]));
}

/**
 * Sample mean (unbiased estimator)
 * μ = (1/n) * Σ x_i
 */
export function mean(arr: number[]): number {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

/**
 * Unbiased sample variance
 * σ² = Σ(x_i - μ)² / (n - 1)
 */
export function variance(arr: number[]): number {
  if (arr.length <= 1) return 0;
  const m = mean(arr);
  return arr.reduce((sum, x) => sum + (x - m) ** 2, 0) / (arr.length - 1);
}

/**
 * Sample standard deviation
 * σ = sqrt(σ²)
 */
export function std(arr: number[]): number {
  return Math.sqrt(variance(arr));
}

/**
 * Covariance between two series
 * Cov(X,Y) = Σ(x_i - μ_x)(y_i - μ_y) / (n - 1)
 */
export function covariance(x: number[], y: number[]): number {
  if (x.length !== y.length || x.length <= 1) return 0;
  const meanX = mean(x);
  const meanY = mean(y);
  const n = x.length;

  return (
    x.reduce((sum, xi, i) => sum + (xi - meanX) * (y[i] - meanY), 0) / (n - 1)
  );
}

/**
 * Correlation coefficient
 * ρ = Cov(X,Y) / (σ_x * σ_y)
 */
export function correlation(x: number[], y: number[]): number {
  const cov = covariance(x, y);
  const corr = cov / (std(x) * std(y) || 1e-8);
  // Clip to valid range [-1, 1] to handle numerical errors
  return Math.max(-1, Math.min(1, corr));
}

/**
 * Covariance matrix for multiple assets
 * Returns n×n matrix where Σ[i][j] = Cov(returns_i, returns_j)
 */
export function covarianceMatrix(
  returnsMap: Record<string, number[]>,
): number[][] {
  const assets = Object.keys(returnsMap);
  const n = assets.length;
  const matrix: number[][] = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => 0),
  );

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      matrix[i][j] = covariance(returnsMap[assets[i]], returnsMap[assets[j]]);
    }
  }

  return matrix;
}

/**
 * Correlation matrix
 * Returns n×n matrix where ρ[i][j] = Corr(returns_i, returns_j)
 */
export function correlationMatrix(
  returnsMap: Record<string, number[]>,
): number[][] {
  const assets = Object.keys(returnsMap);
  const n = assets.length;
  const matrix: number[][] = Array.from({ length: n }, () =>
    Array.from({ length: n }, () => 0),
  );

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      matrix[i][j] = correlation(returnsMap[assets[i]], returnsMap[assets[j]]);
    }
  }

  return matrix;
}

/**
 * Calculate portfolio variance given weights and covariance matrix
 * σ_p² = w' * Σ * w = Σ_i Σ_j w_i * w_j * σ_ij
 */
export function portfolioVariance(
  weights: number[],
  covMatrix: number[][],
): number {
  const n = weights.length;
  let variance = 0;

  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      variance += weights[i] * weights[j] * covMatrix[i][j];
    }
  }

  return variance;
}

/**
 * Calculate portfolio standard deviation
 */
export function portfolioStd(weights: number[], covMatrix: number[][]): number {
  return Math.sqrt(portfolioVariance(weights, covMatrix));
}

/**
 * Calculate portfolio expected return
 * E[r_p] = Σ w_i * E[r_i]
 */
export function portfolioReturn(
  weights: number[],
  expectedReturns: number[],
): number {
  return weights.reduce((sum, w, i) => sum + w * expectedReturns[i], 0);
}

/**
 * Sharpe Ratio (properly defined with risk-free rate)
 * S = (E[r] - r_f) / σ
 *
 * @param expectedReturn - Expected portfolio return
 * @param std - Portfolio standard deviation
 * @param riskFreeRate - Risk-free rate (same period as returns)
 */
export function sharpeRatio(
  expectedReturn: number,
  std: number,
  riskFreeRate: number = 0,
): number {
  if (std === 0) return 0;
  return (expectedReturn - riskFreeRate) / std;
}

/**
 * Inverse variance weights (simplified optimization)
 * w_i ∝ 1/σ_i²
 */
export function inverseVarianceWeights(variances: number[]): number[] {
  const invVars = variances.map((v) => (v > 0 ? 1 / v : 0));
  const sum = invVars.reduce((a, b) => a + b, 0);

  if (sum === 0) {
    // Equal weights if all variances are zero
    const equal = 1 / variances.length;
    return variances.map(() => equal);
  }

  return invVars.map((v) => v / sum);
}

/**
 * Maximum Sharpe Ratio weights (tangency portfolio)
 * Uses analytical solution for unconstrained optimization:
 * w* = Σ⁻¹ * (μ - r_f * 1)
 *
 * Note: This is a simplified version. For full implementation with
 * constraints (w_i >= 0, Σ w_i = 1), use quadratic programming.
 */
export function maxSharpeWeights(
  expectedReturns: number[],
  covMatrix: number[][],
  riskFreeRate: number = 0,
): number[] {
  const n = expectedReturns.length;

  // Excess returns: μ - r_f
  const excessReturns = expectedReturns.map((r) => r - riskFreeRate);

  // For simplified case, use return/risk ratio
  const ratios = excessReturns.map((r, i) => {
    const var_i = covMatrix[i][i];
    return var_i > 0 ? r / Math.sqrt(var_i) : 0;
  });

  // Normalize to sum to 1
  const sum = ratios.reduce((a, b) => a + Math.max(0, b), 0);

  if (sum === 0) {
    const equal = 1 / n;
    return Array.from({ length: n }, () => equal);
  }

  return ratios.map((r) => Math.max(0, r) / sum);
}

/**
 * Softmax normalization with temperature control
 * softmax(x_i) = exp(x_i / τ) / Σ exp(x_j / τ)
 *
 * @param values - Raw scores
 * @param temperature - Controls sharpness (higher = more uniform, lower = more extreme)
 */
export function softmax(values: number[], temperature: number = 1): number[] {
  // Subtract max for numerical stability
  const maxVal = Math.max(...values);
  const scaled = values.map((v) => (v - maxVal) / temperature);

  // Exponentiate
  const expValues = scaled.map((v) => Math.exp(v));

  // Normalize
  const sum = expValues.reduce((a, b) => a + b, 0);

  if (sum === 0 || !isFinite(sum)) {
    const equal = 1 / values.length;
    return values.map(() => equal);
  }

  return expValues.map((v) => v / sum);
}

/**
 * Z-score standardization
 * z = (x - μ) / σ
 */
export function zScore(x: number, mean: number, std: number): number {
  return std > 0 ? (x - mean) / std : 0;
}

/**
 * Exponential Moving Average
 * EMA_t = α * x_t + (1-α) * EMA_{t-1}
 * where α = 2 / (period + 1)
 */
export function ema(values: number[], period: number): number[] {
  if (!values.length) return [];

  const alpha = 2 / (period + 1);
  const result: number[] = [values[0]];

  for (let i = 1; i < values.length; i++) {
    result.push(alpha * values[i] + (1 - alpha) * result[i - 1]);
  }

  return result;
}

/**
 * Clip value to range
 */
export function clip(x: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, x));
}

/**
 * Linear interpolation between two values
 * lerp(a, b, t) = a + (b - a) * t
 */
export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Helper to check if an asset is BTC (the base asset)
 * Handles both short format ("BTC") and Yahoo format ("BTC-USD")
 */
export function isBTC(asset: string): boolean {
  return asset === 'BTC-USD' || asset === 'BTC';
}

/*
 * For computational efficiency, we use a simplified approach:
 * - Calculate individual Sharpe ratios
 * - Adjust for correlation with base asset (benchmark)
 */
export function calculateMeanVarianceScores(
  returnsMap: Record<string, number[]>,
  config: {
    rollingWindow: number;
    riskFreeRate: number;
    softmaxTemperature: number;
    [key: string]: any;
  },
  assets: string[],
): Record<string, number> {
  const scores: Partial<Record<string, number>> = {};

  // Calculate Sharpe ratio for each asset
  for (const asset of assets) {
    const returns = returnsMap[asset];
    const expectedReturn = mean(returns);
    const volatility = std(returns);
    const sharpe = sharpeRatio(expectedReturn, volatility, config.riskFreeRate);

    scores[asset] = sharpe;
  }

  // Adjustment for correlation (optional enhancement)
  // Penalize assets highly correlated with base asset (less diversification benefit)
  const baseAsset = assets[0];
  const baseReturns = returnsMap[baseAsset];

  for (const asset of assets) {
    // Skip correlation adjustment for crypto assets that have special handling
    if (isBTC(asset)) continue;

    const assetReturns = returnsMap[asset];

    // Calculate correlation with base asset
    const baseMean = mean(baseReturns);
    const assetMean = mean(assetReturns);

    let cov = 0;
    let baseVar = 0;
    let assetVar = 0;

    const n = Math.min(baseReturns.length, assetReturns.length);
    for (let i = 0; i < n; i++) {
      const baseDev = baseReturns[i] - baseMean;
      const assetDev = assetReturns[i] - assetMean;
      cov += baseDev * assetDev;
      baseVar += baseDev * baseDev;
      assetVar += assetDev * assetDev;
    }

    cov /= n - 1;
    baseVar /= n - 1;
    assetVar /= n - 1;

    const corr = cov / (Math.sqrt(baseVar * assetVar) || 1e-8);

    // Penalize high correlation: reduce score by correlation factor
    scores[asset] = scores[asset]! * (1 - 0.5 * Math.abs(corr));
  }

  return scores as Record<string, number>;
}

export function computeBTCDominanceSignal(
  data: Price[],
  index: number,
  config?: BTCDomConfig,
): BTCDomSignal {
  const cfg = { ...DEFAULT_CONFIG, ...config };

  const minIndex = Math.max(cfg.zWindow, cfg.emaLong);

  if (index < minIndex) {
    return {
      date: data[index].date,
      signal: 0,
      btcFactor: 1,
      altFactor: 1,
      cashWeight: 0.1,
    };
  }

  /* ================== Z-SCORE ==================
   * Measures how extreme current BTC dominance is relative to history
   * z > 0: BTC dominance higher than average → BTC strong, Alts weak
   * z < 0: BTC dominance lower than average → Alts season
   */
  const window = data.slice(index - cfg.zWindow, index).map((d) => d.close);
  const windowMean = mean(window);
  const windowStd = std(window);
  const z = (data[index].close - windowMean) / (windowStd || 1e-8);

  /* ================== MOMENTUM ==================
   * EMA crossover: short - long
   * Positive: BTC dominance increasing → BTC momentum
   * Negative: BTC dominance decreasing → Rotation to alts
   */
  const values = data.slice(0, index + 1).map((d) => d.close);
  const emaS = ema(values, cfg.emaShort);
  const emaL = ema(values, cfg.emaLong);
  const momentum = emaS[emaS.length - 1] - emaL[emaL.length - 1];

  /* ================== HYBRID SIGNAL ==================
   * Combines mean-reversion (z-score) and trend (momentum)
   * signal > 0: Favor BTC
   * signal < 0: Favor Alts
   *
   * Economic rationale:
   * - High z-score + positive momentum = BTC euphoria → overweight BTC
   * - Low z-score + negative momentum = Alt season → overweight Alts
   */
  const signal = cfg.alpha * z + cfg.beta * momentum;

  /* ================== FACTOR CALCULATION ==================
   *
   * Old (problematic):
   *   btcFactor = exp(signal) → could be > 7 (unrealistic)
   *   altFactor = exp(-signal) → could be < 0.1 (effectively zero)
   *
   * New (bounded):
   *   Signal ∈ [-2, 2] maps to reasonable multipliers
   *   Prevents extreme concentrations (94%+ in single asset)
   */

  let btcFactor: number;
  let altFactor: number;

  switch (cfg.signalScaling) {
    case 'linear': {
      // Simple linear scaling with bounds
      // signal ∈ [-2, 2] → btcFactor ∈ [min, max]
      const clampedSignal = clip(signal, -2, 2);
      const normalizedSignal = (clampedSignal + 2) / 4; // 0 to 1
      btcFactor =
        cfg.minAltFactor +
        normalizedSignal * (cfg.maxBtcFactor - cfg.minAltFactor);
      altFactor =
        cfg.maxBtcFactor -
        normalizedSignal * (cfg.maxBtcFactor - cfg.minAltFactor);
      break;
    }

    case 'bounded': {
      // Sigmoid-like bounded scaling
      // Maps signal ∈ ℝ to factors ∈ [min, max]
      // Using tanh for smooth bounded mapping
      const t = Math.tanh(signal / 2); // t ∈ (-1, 1)
      // Map t to [minAlt, maxBtc]
      btcFactor =
        cfg.minAltFactor +
        ((t + 1) / 2) * (cfg.maxBtcFactor - cfg.minAltFactor);
      altFactor =
        cfg.maxBtcFactor -
        ((t + 1) / 2) * (cfg.maxBtcFactor - cfg.minAltFactor);
      break;
    }

    case 'exponential':
      // Original method (NOT RECOMMENDED but kept for comparison)
      btcFactor = Math.exp(signal);
      altFactor = Math.exp(-signal);
      // Still apply bounds for safety
      btcFactor = clip(btcFactor, cfg.minAltFactor, cfg.maxBtcFactor);
      altFactor = clip(altFactor, cfg.minAltFactor, cfg.maxBtcFactor);
      break;

    default:
      btcFactor = 1;
      altFactor = 1;
  }

  /* ================== CASH WEIGHT ==================
   * Dynamic risk management based on market regime
   *
   * Economic rationale:
   * - High positive signal (BTC euphoria) → Increase cash (take profit)
   * - High negative signal (Alt euphoria) → Increase cash (take profit)
   * - Signal near 0 (balanced) → Lower cash (full invested)
   *
   * This creates a contrarian positioning: reduce risk when market is extreme
   */
  const cashWeight = clip(0.1 + 0.05 * Math.abs(signal), 0.05, 0.3);

  return {
    date: data[index].date,
    signal,
    btcFactor,
    altFactor,
    cashWeight,
  };
}

/**
 * Convert short symbol to Yahoo Finance format (e.g., "BTC" -> "BTC-USD")
 * If already in Yahoo format, return as-is
 */
export function toYahooSymbol(symbol: string): string {
  if (symbol.endsWith('-USD')) {
    return symbol;
  }
  return `${symbol}-USD`;
}

/**
 * Convert Yahoo Finance symbol to short format (e.g., "BTC-USD" -> "BTC")
 * If already short format, return as-is
 */
export function fromYahooSymbol(symbol: string): string {
  if (symbol.endsWith('-USD')) {
    return symbol.replace('-USD', '');
  }
  return symbol;
}

/**
 * Helper to get asset name from symbol (returns short format)
 */
export function getAssetName(symbol: string): string {
  return fromYahooSymbol(symbol);
}

async function fetchLatestPrice(symbol: string): Promise<number> {
  const res = await yahoo.quote(symbol);
  if (!res || res.regularMarketPrice == null) {
    throw new Error(`No price for ${symbol}`);
  }
  return res.regularMarketPrice as number;
}

async function calculatePortfolioValue(
  holdings: Holdings,
  assets: string[],
  cashAsset: string = 'USDT-USD',
) {
  // Build prices object dynamically
  const prices: Prices = {
    [cashAsset]: 1,
  } as Prices;

  for (const asset of assets) {
    if (asset !== cashAsset) {
      prices[asset] = await fetchLatestPrice(asset);
    }
  }

  // Build values object dynamically
  const values = {} as Record<Asset, number>;
  for (const asset of assets) {
    values[asset] = (holdings[asset] || 0) * prices[asset];
  }

  // Calculate total
  const total = Object.values(values).reduce((sum, v) => sum + v, 0);

  return { prices, values, total };
}

export async function calculateDCAAllocation(
  date: Date,
  holdings: Holdings,
  targetAllocation: Allocation,
  monthlyDCA: number,
  _assets: string[],
  cashAsset: string = 'USDT-USD',
): Promise<Allocation> {
  const assets: Asset[] = [..._assets, cashAsset];

  const { values: currentValues, total: totalCurrentValue } =
    await calculatePortfolioValue(holdings, assets, cashAsset);

  const targetTotalValue = totalCurrentValue + monthlyDCA;

  const targetValues: Record<Asset, number> = {} as Record<Asset, number>;
  for (const asset of assets) {
    const weight =
      typeof targetAllocation[asset] === 'number' ? targetAllocation[asset] : 0;
    targetValues[asset] = weight * targetTotalValue;
  }

  const gaps: Record<Asset, number> = {} as Record<Asset, number>;
  for (const asset of assets) {
    gaps[asset] = Math.max(
      0,
      targetValues[asset] - (currentValues[asset] || 0),
    );
  }

  const totalGap = assets.reduce((sum, a) => sum + gaps[a], 0);

  const allocation: Allocation = {
    date,
    [cashAsset]: 0,
  } as Allocation;

  for (const asset of assets) {
    allocation[asset] = 0;
  }

  if (totalGap === 0) {
    allocation[cashAsset] = monthlyDCA;
    return allocation;
  }

  for (const asset of assets) {
    allocation[asset] = (gaps[asset] / totalGap) * monthlyDCA;
  }

  return allocation;
}

/* ----------------- Crypto Regime Factors ----------------- */

/**
 * Compute crypto regime factors based on BTC dominance and market volatility.
 * Provides granular factor hierarchy for different asset classes (BTC, ETH, SOL, small cap).
 *
 * @param date - Current date
 * @param btcd - Current BTC dominance (%)
 * @param ema7Btcd - 7-day EMA of BTC dominance
 * @param ema30Btcd - 30-day EMA of BTC dominance
 * @param marketVolZ - Z-score of market volatility
 * @returns RegimeFactors containing individual factors and cash weight
 */
export function computeCryptoRegimeFactors({
  date,
  btcd,
  ema7Btcd,
  ema30Btcd,
  marketVolZ,
}: {
  date: Date;
  btcd: number; // current BTC dominance (%)
  ema7Btcd: number;
  ema30Btcd: number;
  marketVolZ: number; // z-score of market vol
}): RegimeFactors {
  /* 1️⃣ BTCD signals */
  const levelSignal = clip((btcd - 52.5) / 5, -2, 2);
  const trendSignal = clip((ema7Btcd - ema30Btcd) / 1.5, -1, 1);

  const regimeSignal = 0.7 * levelSignal + 0.3 * trendSignal;

  /* 2️⃣ smooth regime */
  const t = Math.tanh(regimeSignal / 2);

  /* 3️⃣ BTC / ALT master factor */
  const btcFactor = lerp(0.6, 1.8, (t + 1) / 2);
  const altMasterFactor = 2.4 - btcFactor;

  /* 4️⃣ Alt factor hierarchy */
  const ethFactor = lerp(1.0, altMasterFactor, 0.6);
  const solFactor = lerp(1.0, altMasterFactor, 0.8);
  const smallFactor = lerp(1.0, altMasterFactor, 1.0);

  /* 5️⃣ Cash allocation */
  const cashWeight = clip(
    0.05 + 0.04 * Math.abs(regimeSignal) + 0.06 * marketVolZ,
    0.05,
    0.35,
  );

  return {
    date,
    regimeSignal,
    btcFactor,
    ethFactor,
    solFactor,
    smallCapFactor: smallFactor,
    cashWeight,
  };
}

/**
 * Map asset to its corresponding regime factor
 */
export function getAssetRegimeFactor(
  asset: string,
  regimeFactors: RegimeFactors,
): number {
  const symbol = asset.toUpperCase().replace('-USD', '');

  if (symbol === 'BTC') {
    return regimeFactors.btcFactor;
  }
  if (symbol === 'ETH') {
    return regimeFactors.ethFactor;
  }
  if (symbol === 'SOL') {
    return regimeFactors.solFactor;
  }
  // For other assets, use small cap factor
  return regimeFactors.smallCapFactor;
}

/* ----------------- Vietnam Stock Market Regime Detection ----------------- */

/**
 * Compute VN-Index regime signal for Vietnam stock market allocation.
 * Similar to BTC dominance signal but adapted for Vietnam market characteristics.
 *
 * Economic rationale:
 * - High positive signal: VN-Index strong → favor blue-chip stocks (banks, large caps)
 * - Low negative signal: VN-Index weak/bearish → increase cash, defensive positioning
 *
 * @param data - VN-Index historical price data
 * @param index - Current index in the data array
 * @param config - Regime configuration
 * @returns VNIndexSignal with factors for allocation adjustment
 */
export function computeVNIndexSignal(
  data: Price[],
  index: number,
  config?: VNRegimeConfig,
): VNIndexSignal {
  const cfg = {
    zWindow: 90,
    emaShort: 20,
    emaLong: 60,
    alpha: 0.6,
    beta: 0.4,
    maxBlueChipFactor: 2.0,
    minMidCapFactor: 0.5,
    signalScaling: 'bounded' as const,
    ...config,
  };

  const minIndex = Math.max(cfg.zWindow, cfg.emaLong);

  if (index < minIndex) {
    return {
      date: data[index].date,
      signal: 0,
      blueChipFactor: 1,
      midCapFactor: 1,
      cashWeight: 0.1,
    };
  }

  /* ================== Z-SCORE ==================
   * Measures how extreme current VN-Index level is relative to history
   * z > 0: Market above average → bullish, favor blue-chips
   * z < 0: Market below average → bearish, defensive positioning
   */
  const window = data.slice(index - cfg.zWindow, index).map((d) => d.close);
  const windowMean = mean(window);
  const windowStd = std(window);
  const z = (data[index].close - windowMean) / (windowStd || 1e-8);

  /* ================== MOMENTUM ==================
   * EMA crossover: short - long
   * Positive: Market momentum upward → favor equities
   * Negative: Market momentum downward → increase cash
   */
  const values = data.slice(0, index + 1).map((d) => d.close);
  const emaS = ema(values, cfg.emaShort);
  const emaL = ema(values, cfg.emaLong);
  const momentum = emaS[emaS.length - 1] - emaL[emaL.length - 1];

  /* ================== HYBRID SIGNAL ==================
   * Combines mean-reversion (z-score) and trend (momentum)
   * signal > 0: Bullish regime → overweight blue-chips
   * signal < 0: Bearish regime → defensive
   */
  const signal = cfg.alpha * z + cfg.beta * momentum;

  /* ================== FACTOR CALCULATION ==================
   * Blue-chip factor: increases when signal is positive (bull market)
   * Mid-cap factor: increases when signal is negative (rotation to value)
   */
  let blueChipFactor: number;
  let midCapFactor: number;

  switch (cfg.signalScaling) {
    case 'linear': {
      const clampedSignal = clip(signal, -2, 2);
      const normalizedSignal = (clampedSignal + 2) / 4;
      blueChipFactor =
        cfg.minMidCapFactor +
        normalizedSignal * (cfg.maxBlueChipFactor - cfg.minMidCapFactor);
      midCapFactor =
        cfg.maxBlueChipFactor -
        normalizedSignal * (cfg.maxBlueChipFactor - cfg.minMidCapFactor);
      break;
    }

    case 'bounded': {
      const t = Math.tanh(signal / 2);
      blueChipFactor =
        cfg.minMidCapFactor +
        ((t + 1) / 2) * (cfg.maxBlueChipFactor - cfg.minMidCapFactor);
      midCapFactor =
        cfg.maxBlueChipFactor -
        ((t + 1) / 2) * (cfg.maxBlueChipFactor - cfg.minMidCapFactor);
      break;
    }

    case 'exponential':
      blueChipFactor = Math.exp(signal);
      midCapFactor = Math.exp(-signal);
      blueChipFactor = clip(
        blueChipFactor,
        cfg.minMidCapFactor,
        cfg.maxBlueChipFactor,
      );
      midCapFactor = clip(
        midCapFactor,
        cfg.minMidCapFactor,
        cfg.maxBlueChipFactor,
      );
      break;

    default:
      blueChipFactor = 1;
      midCapFactor = 1;
  }

  /* ================== CASH WEIGHT ==================
   * Dynamic risk management based on market regime
   * - High positive/negative signal (extreme) → Increase cash
   * - Signal near 0 (balanced) → Lower cash
   */
  const cashWeight = clip(0.05 + 0.06 * Math.abs(signal), 0.05, 0.25);

  return {
    date: data[index].date,
    signal,
    blueChipFactor,
    midCapFactor,
    cashWeight,
  };
}

/**
 * Helper to check if a Vietnam stock is considered blue-chip
 * Blue-chips: VCB, BID, TCB, MBB, VHM, VIC, MWG, FPT, GAS, HPG
 */
export function isBlueChipStock(symbol: string): boolean {
  const blueChips = [
    'VCB',
    'BID',
    'TCB',
    'MBB',
    'VHM',
    'VIC',
    'MWG',
    'FPT',
    'GAS',
    'HPG',
    'POW',
    'NVL',
  ];
  const normalized = symbol.toUpperCase().replace('.VN', '').replace('-VN', '');
  return blueChips.includes(normalized);
}

/**
 * Helper to convert Vietnam stock symbol to Yahoo Finance format
 * e.g., "VCB" -> "VCB.VN"
 */
export function toVietnamSymbol(symbol: string): string {
  if (symbol.endsWith('.VN')) {
    return symbol;
  }
  return `${symbol}.VN`;
}

/**
 * Helper to convert Yahoo Finance Vietnam symbol to short format
 * e.g., "VCB.VN" -> "VCB"
 */
export function fromVietnamSymbol(symbol: string): string {
  if (symbol.endsWith('.VN')) {
    return symbol.replace('.VN', '');
  }
  return symbol;
}
