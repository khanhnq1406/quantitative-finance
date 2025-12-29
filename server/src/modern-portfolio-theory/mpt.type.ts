export type Price = { date: Date; close: number };

/**
 * Dynamic Allocation type that automatically includes all assets from ASSETS
 * plus USDT-USD for cash allocation.
 *
 * When adding a new asset to ASSETS, it will automatically appear in Allocation.
 */
export type Allocation = {
  date: Date;
  'USDT-USD': number;
} & {
  [K in string]: number;
};

/**
 * Configuration for BTC Dominance Signal
 */
export type BTCDomConfig = {
  zWindow?: number; // Window for z-score calculation (days)
  emaShort?: number; // Short EMA period
  emaLong?: number; // Long EMA period
  alpha?: number; // Weight for z-score in hybrid signal
  beta?: number; // Weight for momentum in hybrid signal
  maxBtcFactor?: number; // Maximum BTC weight multiplier (was unbounded!)
  minAltFactor?: number; // Minimum Alt weight multiplier
  signalScaling?: 'linear' | 'bounded' | 'exponential'; // Scaling method
};

export type BTCDomSignal = {
  date: Date;
  signal: number;
  btcFactor: number;
  altFactor: number;
  cashWeight: number;
};

/**
 * Crypto regime factors based on BTC dominance and market volatility
 * Provides granular factor hierarchy for different asset classes
 */
export type RegimeFactors = {
  date: Date;
  regimeSignal: number;

  btcFactor: number;
  ethFactor: number;
  solFactor: number;
  smallCapFactor: number;

  cashWeight: number;
};

export type Asset = string;
export type Prices = Record<Asset, number>;
export type Holdings = Record<Asset, number>;
export type TargetWeights = Record<Asset, number>;
