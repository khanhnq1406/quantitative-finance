import { BTCDomConfig } from './mpt.type';

export const START = new Date('2001-01-01');
export const END = new Date();

export const ROLLING_DAYS = 365 * 5;

// Risk-free rate: ~3.5% annual → ~0.0096% daily
// Use T-bill rate as proxy
export const RISK_FREE_DAILY = Math.log(1 + 0.035) / 365;

// Portfolio configuration with economic rationale
export const PORTFOLIO_CONFIG = {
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
    signalScaling: 'bounded' as const, // Use bounded scaling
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

export const DEFAULT_CONFIG: Required<BTCDomConfig> = {
  zWindow: 180,
  emaShort: 30,
  emaLong: 90,
  alpha: 0.7,
  beta: 0.3,
  maxBtcFactor: 2.5, // Max 2.5x weight for BTC (was e^signal → unlimited)
  minAltFactor: 0.4, // Min 40% weight for Alts (was e^-signal → could be ~0)
  signalScaling: 'bounded', // New bounded scaling
};
