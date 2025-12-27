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
  const returns: number[] = [];
  for (let i = 1; i < prices.length; i++) {
    returns.push(Math.log(prices[i] / prices[i - 1]));
  }
  return returns;
}

/**
 * Sample mean (unbiased estimator)
 * μ = (1/n) * Σ x_i
 */
export function mean(arr: number[]): number {
  if (arr.length === 0) return 0;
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

  let sum = 0;
  for (let i = 0; i < n; i++) {
    sum += (x[i] - meanX) * (y[i] - meanY);
  }
  return sum / (n - 1);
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
export function covarianceMatrix(returnsMap: Record<string, number[]>): number[][] {
  const assets = Object.keys(returnsMap);
  const n = assets.length;
  const matrix: number[][] = Array(n)
    .fill(0)
    .map(() => Array(n).fill(0));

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
export function correlationMatrix(returnsMap: Record<string, number[]>): number[][] {
  const assets = Object.keys(returnsMap);
  const n = assets.length;
  const matrix: number[][] = Array(n)
    .fill(0)
    .map(() => Array(n).fill(0));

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
export function portfolioVariance(weights: number[], covMatrix: number[][]): number {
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
export function portfolioReturn(weights: number[], expectedReturns: number[]): number {
  let ret = 0;
  for (let i = 0; i < weights.length; i++) {
    ret += weights[i] * expectedReturns[i];
  }
  return ret;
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
  riskFreeRate: number = 0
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
  riskFreeRate: number = 0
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
    return Array(n).fill(equal);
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
  if (values.length === 0) return [];

  const alpha = 2 / (period + 1);
  const result: number[] = [];
  let prev = values[0];

  for (const v of values) {
    const next = alpha * v + (1 - alpha) * prev;
    result.push(next);
    prev = next;
  }

  return result;
}

/**
 * Clip value to range
 */
export function clip(x: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, x));
}
