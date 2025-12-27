import { Price } from "./main";
import { mean, std, ema, clip, softmax } from "./stats";

export type BTCDomSignal = {
  date: Date;
  signal: number;
  btcFactor: number;
  altFactor: number;
  cashWeight: number;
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
  signalScaling?: "linear" | "bounded" | "exponential"; // Scaling method
};

const DEFAULT_CONFIG: Required<BTCDomConfig> = {
  zWindow: 180,
  emaShort: 30,
  emaLong: 90,
  alpha: 0.7,
  beta: 0.3,
  maxBtcFactor: 2.5, // Max 2.5x weight for BTC (was e^signal → unlimited)
  minAltFactor: 0.4, // Min 40% weight for Alts (was e^-signal → could be ~0)
  signalScaling: "bounded", // New bounded scaling
};

/**
 * Compute BTC Dominance Signal with IMPROVED scaling
 *
 * Changes from original:
 * 1. Bounded scaling instead of exponential (prevents extreme bets)
 * 2. Configurable parameters
 * 3. Better documentation of economic rationale
 */
export function computeBTCDominanceSignal(
  data: Price[],
  index: number,
  config?: BTCDomConfig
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
   * IMPROVED: Bounded scaling instead of exponential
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
    case "linear":
      // Simple linear scaling with bounds
      // signal ∈ [-2, 2] → btcFactor ∈ [min, max]
      const clampedSignal = clip(signal, -2, 2);
      const normalizedSignal = (clampedSignal + 2) / 4; // 0 to 1
      btcFactor =
        cfg.minAltFactor + normalizedSignal * (cfg.maxBtcFactor - cfg.minAltFactor);
      altFactor = cfg.maxBtcFactor - normalizedSignal * (cfg.maxBtcFactor - cfg.minAltFactor);
      break;

    case "bounded":
      // Sigmoid-like bounded scaling
      // Maps signal ∈ ℝ to factors ∈ [min, max]
      // Using tanh for smooth bounded mapping
      const t = Math.tanh(signal / 2); // t ∈ (-1, 1)
      // Map t to [minAlt, maxBtc]
      btcFactor =
        cfg.minAltFactor + ((t + 1) / 2) * (cfg.maxBtcFactor - cfg.minAltFactor);
      altFactor =
        cfg.maxBtcFactor - ((t + 1) / 2) * (cfg.maxBtcFactor - cfg.minAltFactor);
      break;

    case "exponential":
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
 * Validate signal configuration
 */
export function validateConfig(config: BTCDomConfig): void {
  if (config.alpha !== undefined && config.beta !== undefined) {
    const sum = config.alpha + config.beta;
    if (Math.abs(sum - 1.0) > 0.01) {
      console.warn(`Warning: alpha + beta = ${sum}, should equal 1.0`);
    }
  }

  if (config.maxBtcFactor !== undefined && config.minAltFactor !== undefined) {
    if (config.maxBtcFactor <= config.minAltFactor) {
      throw new Error("maxBtcFactor must be > minAltFactor");
    }
  }

  if (config.zWindow !== undefined && config.emaLong !== undefined) {
    if (config.emaLong > config.zWindow) {
      console.warn("Warning: emaLong > zWindow, consider increasing zWindow");
    }
  }
}

/**
 * Explain signal in plain language (for debugging/logs)
 */
export function explainSignal(signal: BTCDomSignal): string {
  const { signal: s, btcFactor, altFactor, cashWeight } = signal;

  let regime = "";
  if (s > 1) regime = "Strong BTC dominance (BTC bull, alt weakness)";
  else if (s > 0.5) regime = "Moderate BTC dominance";
  else if (s > -0.5) regime = "Balanced market";
  else if (s > -1) regime = "Moderate Alt season";
  else regime = "Strong Alt season";

  return `
Signal: ${s.toFixed(3)}
Regime: ${regime}
BTC Factor: ${btcFactor.toFixed(2)}x
Alt Factor: ${altFactor.toFixed(2)}x
Cash Weight: ${(cashWeight * 100).toFixed(1)}%
  `.trim();
}
