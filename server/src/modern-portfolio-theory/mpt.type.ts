export type Price = { date: Date; close: number };

/**
 * Dynamic Allocation type for portfolio weights.
 * Can include any asset as a key with numeric weight values.
 * The date field represents when this allocation was calculated.
 */
export type Allocation = {
  date: Date;
  [asset: string]: number | Date;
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

/**
 * Configuration for VN-Index Regime Signal (Vietnam market)
 */
export type VNRegimeConfig = {
  zWindow?: number; // Window for z-score calculation (days)
  emaShort?: number; // Short EMA period
  emaLong?: number; // Long EMA period
  alpha?: number; // Weight for z-score in hybrid signal
  beta?: number; // Weight for momentum in hybrid signal
  maxBlueChipFactor?: number; // Maximum blue-chip weight multiplier
  minMidCapFactor?: number; // Minimum mid-cap weight multiplier
  signalScaling?: 'linear' | 'bounded' | 'exponential'; // Scaling method
};

/**
 * VN-Index Regime Signal for Vietnam stock market
 */
export type VNIndexSignal = {
  date: Date;
  signal: number;
  blueChipFactor: number;
  midCapFactor: number;
  cashWeight: number;
};
