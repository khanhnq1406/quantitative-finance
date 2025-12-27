# Adaptive Portfolio Optimization with Modern Portfolio Theory and Market Regime Detection

## A Quantitative Study on Cryptocurrency Asset Allocation

---

## Abstract

This study presents an **adaptive portfolio optimization framework** for cryptocurrency assets that integrates **Modern Portfolio Theory (MPT)** with **dynamic market regime detection** through Bitcoin Dominance analysis. The methodology employs **rolling-window mean-variance optimization**, **log-return statistical measures**, and **regime-based allocation signals** to dynamically adjust portfolio weights among Bitcoin (BTC), Ethereum (ETH), Solana (SOL), and USDT (cash).

### Key Contributions

1. **Log-return based statistics** for superior time-additivity and statistical properties
2. **Sharpe ratio optimization** with risk-free rate adjustment
3. **Correlation-adjusted scoring** to penalize assets with high correlation to BTC
4. **BTC Dominance hybrid signal** combining mean-reversion (z-score) and momentum (EMA crossover)
5. **Bounded scaling** preventing extreme concentrations through sigmoid-like transformation
6. **Dynamic cash allocation** for contrarian risk management

---

## Table of Contents

1. [Mathematical Foundation](#mathematical-foundation)
2. [Statistical Measures](#statistical-measures)
3. [Portfolio Theory Implementation](#portfolio-theory-implementation)
4. [Market Regime Detection](#market-regime-detection)
5. [Allocation Algorithm](#allocation-algorithm)
6. [Configuration Parameters](#configuration-parameters)
7. [Backtesting Framework](#backtesting-framework)
8. [References](#references)

---

## Mathematical Foundation

### 1. Log Returns

The fundamental building block of our statistical analysis is the **logarithmic return**, defined as:

$$r_t = \ln\left(\frac{P_t}{P_{t-1}}\right)$$

where:

- $r_t$ is the log return at time $t$
- $P_t$ is the price at time $t$
- $P_{t-1}$ is the price at time $t-1$

**Advantages over arithmetic returns:**

- **Time-additivity**: $\sum_{t=1}^{T} r_t = \ln(P_T/P_0)$
- **Symmetry**: A $+10\%$ return followed by $-10\%$ yields a net loss, accurately reflected
- **Better statistical properties**: Log returns are closer to normal distribution

### 2. Sample Mean (Expected Return)

The unbiased estimator for the expected return:

$$\mu = \frac{1}{n}\sum_{i=1}^{n} x_i$$

### 3. Sample Variance

The unbiased sample variance:

$$\sigma^2 = \frac{1}{n-1}\sum_{i=1}^{n}(x_i - \mu)^2$$

### 4. Standard Deviation (Volatility)

$$\sigma = \sqrt{\sigma^2}$$

---

## Statistical Measures

### Covariance

The covariance between two asset return series:

$$\text{Cov}(X,Y) = \frac{1}{n-1}\sum_{i=1}^{n}(x_i - \mu_x)(y_i - \mu_y)$$

### Correlation Coefficient

$$\rho_{XY} = \frac{\text{Cov}(X,Y)}{\sigma_x \sigma_y}$$

where $\rho \in [-1, 1]$ measures the linear relationship between assets.

### Covariance Matrix

For $n$ assets, the covariance matrix $\boldsymbol{\Sigma}$ is:

$$
\boldsymbol{\Sigma} = \begin{bmatrix}
\sigma_1^2 & \sigma_{12} & \cdots & \sigma_{1n} \\
\sigma_{21} & \sigma_2^2 & \cdots & \sigma_{2n} \\
\vdots & \vdots & \ddots & \vdots \\
\sigma_{n1} & \sigma_{n2} & \cdots & \sigma_n^2
\end{bmatrix}
$$

where $\sigma_{ij} = \text{Cov}(r_i, r_j)$.

---

## Portfolio Theory Implementation

### Portfolio Expected Return

For a portfolio with weights $\mathbf{w} = [w_1, w_2, \ldots, w_n]^T$ and expected returns $\boldsymbol{\mu} = [\mu_1, \mu_2, \ldots, \mu_n]^T$:

$$E[r_p] = \sum_{i=1}^{n} w_i \mu_i = \mathbf{w}^T\boldsymbol{\mu}$$

### Portfolio Variance

$$\sigma_p^2 = \sum_{i=1}^{n}\sum_{j=1}^{n} w_i w_j \sigma_{ij} = \mathbf{w}^T\boldsymbol{\Sigma}\mathbf{w}$$

### Portfolio Standard Deviation

$$\sigma_p = \sqrt{\sigma_p^2}$$

### Sharpe Ratio

The **Sharpe Ratio** measures risk-adjusted return:

$$S = \frac{E[r_p] - r_f}{\sigma_p}$$

where:

- $E[r_p]$ is the expected portfolio return
- $r_f$ is the risk-free rate
- $\sigma_p$ is the portfolio standard deviation

**Implementation:**

For individual asset scoring, we compute:

$$S_i = \frac{\mu_i - r_f}{\sigma_i}$$

### Correlation Adjustment

To penalize assets highly correlated with Bitcoin (reducing diversification benefits):

$$S_i^{\text{adjusted}} = S_i \cdot \left(1 - \frac{1}{2}|\rho_{i,\text{BTC}}|\right)$$

where $\rho_{i,\text{BTC}}$ is the correlation with Bitcoin.

---

## Market Regime Detection

### Bitcoin Dominance Signal

The system employs a **hybrid signal** combining two components:

#### 1. Z-Score (Mean-Reversion Component)

$$z_t = \frac{D_t - \mu_{D,w}}{\sigma_{D,w}}$$

where:

- $D_t$ is the BTC Dominance at time $t$
- $\mu_{D,w}$ is the rolling mean over window $w$
- $\sigma_{D,w}$ is the rolling standard deviation over window $w$

**Interpretation:**

- $z > 0$: BTC dominance higher than historical average → BTC regime
- $z < 0$: BTC dominance lower than historical average → Alt season

#### 2. Momentum Component (EMA Crossover)

$$M_t = \text{EMA}_S(D_t) - \text{EMA}_L(D_t)$$

where:

- $\text{EMA}_S$ is the short-period Exponential Moving Average
- $\text{EMA}_L$ is the long-period Exponential Moving Average

**EMA Calculation:**

$$\text{EMA}_t = \alpha D_t + (1-\alpha)\text{EMA}_{t-1}$$

where $\alpha = \frac{2}{\text{period} + 1}$.

#### 3. Hybrid Signal

The combined signal:

$$S_t = \alpha \cdot z_t + \beta \cdot M_t$$

where:

- $\alpha \in [0, 1]$ is the weight on the mean-reversion component
- $\beta = 1 - \alpha$ is the weight on the momentum component
- $\alpha + \beta = 1$ (normalization constraint)

### Signal Scaling (Bounded)

To prevent extreme allocations, we use **sigmoid-like bounded scaling**:

$$t = \tanh\left(\frac{S_t}{2}\right), \quad t \in (-1, 1)$$

**BTC Factor:**

$$f_{\text{BTC}} = f_{\min} + \frac{t + 1}{2}(f_{\max} - f_{\min})$$

**Alt Factor:**

$$f_{\text{Alt}} = f_{\max} - \frac{t + 1}{2}(f_{\max} - f_{\min})$$

where:

- $f_{\max}$ is the maximum BTC factor (default: 5.0)
- $f_{\min}$ is the minimum Alt factor (default: 0.3)

### Dynamic Cash Weight

$$w_{\text{cash}} = \text{clip}\left(0.1 + 0.05|S_t|, 0.05, 0.30\right)$$

This creates a **contrarian positioning** strategy:

- High positive signal → Increase cash (take profit on BTC)
- High negative signal → Increase cash (take profit on Alts)
- Signal near zero → Lower cash (fully invested)

---

## Allocation Algorithm

### Step 1: Calculate Risk-Adjusted Scores

For each asset $i$:

1. Compute log returns over rolling window
2. Calculate Sharpe ratio: $S_i = (\mu_i - r_f) / \sigma_i$
3. Apply correlation adjustment

### Step 2: Softmax Normalization

Convert scores to weights using **softmax with temperature control**:

$$w_i = \frac{\exp(S_i / \tau)}{\sum_{j=1}^{n} \exp(S_j / \tau)}$$

where $\tau$ is the temperature parameter:

- $\tau < 1$: More aggressive allocation (favor high scores)
- $\tau = 1$: Standard softmax
- $\tau > 1$: More uniform allocation

### Step 3: Apply Regime Factors

$$w_i^{\text{adjusted}} = w_i \cdot f_i$$

where:

- $f_i = f_{\text{BTC}}$ for Bitcoin
- $f_i = f_{\text{Alt}}$ for all other assets

### Step 4: Renormalize

$$w_i^{\text{final}} = \frac{w_i^{\text{adjusted}}}{\sum_{j=1}^{n} w_j^{\text{adjusted}}}$$

### Step 5: Apply Cash Allocation

$$w_i^{\text{portfolio}} = w_i^{\text{final}} \cdot (1 - w_{\text{cash}})$$

$$w_{\text{cash}}^{\text{portfolio}} = w_{\text{cash}}$$

### Step 6: Enforce Minimum BTC Weight (Optional)

If $w_{\text{BTC}}^{\text{final}} < w_{\min}$:

$$w_{\text{BTC}}^{\text{constrained}} = w_{\min}$$

Redistribute from other assets proportionally.

---

## Configuration Parameters

| Parameter           | Symbol     | Default Value                | Description                     |
| ------------------- | ---------- | ---------------------------- | ------------------------------- |
| Rolling Window      | $w$        | 1825 days (5 years)          | Statistical calculation window  |
| Z-Score Window      | $w_z$      | 180 days                     | BTC Dominance z-score window    |
| EMA Short           | $P_S$      | 30 days                      | Short EMA period                |
| EMA Long            | $P_L$      | 90 days                      | Long EMA period                 |
| Alpha               | $\alpha$   | 0.7                          | Weight on z-score               |
| Beta                | $\beta$    | 0.3                          | Weight on momentum              |
| Max BTC Factor      | $f_{\max}$ | 5.0                          | Maximum BTC weight multiplier   |
| Min Alt Factor      | $f_{\min}$ | 0.3                          | Minimum Alt weight multiplier   |
| Softmax Temperature | $\tau$     | 0.8                          | Score normalization temperature |
| Risk-Free Rate      | $r_f$      | 0.0096% daily (~3.5% annual) | T-bill rate proxy               |
| Min BTC Weight      | $w_{\min}$ | 50%                          | Minimum BTC allocation          |

---

## Backtesting Framework

### Regime Classification

| Signal Range           | Regime       | Characteristics               |
| ---------------------- | ------------ | ----------------------------- |
| $S > 1$                | Strong BTC   | BTC bull market, alt weakness |
| $0.5 < S \leq 1$       | Moderate BTC | BTC dominance                 |
| $-0.5 \leq S \leq 0.5$ | Balanced     | Market equilibrium            |
| $-1 \leq S < -0.5$     | Moderate Alt | Rotation to altcoins          |
| $S < -1$               | Strong Alt   | Alt season                    |

### Performance Metrics

1. **Average Allocation by Regime**: Track BTC, ETH, SOL, USDT weights in each market regime
2. **Extreme Cases**: Identify highest/lowest BTC and cash allocations
3. **Signal Distribution**: Analyze signal statistics across market periods

### Export Data

Backtest results are exported with the following fields:

- Date
- BTC Dominance (%)
- Signal Value
- Regime Classification
- Asset Allocations (BTC%, ETH%, SOL%, USDT%)

---

## Implementation Notes

### Numerical Stability

1. **Softmax**: Subtract maximum value before exponentiation to prevent overflow
2. **Correlation**: Clip to $[-1, 1]$ to handle numerical errors
3. **Division**: Add epsilon term ($\epsilon = 10^{-8}$) to prevent division by zero

### Asset Universality

The implementation uses **dynamic typing** to automatically include new assets:

```typescript
const ASSETS = ["BTC-USD", "ETH-USD", "SOL-USD"] as const;
```

Adding a new asset only requires adding it to this array.

---

## Economic Rationale

### Why Log Returns?

1. **Additivity over time**: Multi-period returns sum correctly
2. **Symmetry**: Gains and losses are treated symmetrically
3. **Normality**: Closer to normal distribution assumption in many models

### Why Hybrid Signal?

1. **Z-score (Mean-Reversion)**: Captures when BTC dominance is at extremes
2. **Momentum**: Confirms the direction of regime change
3. **Combination**: Reduces false signals by requiring both components to agree

### Why Bounded Scaling?

1. **Prevents extreme bets**: Original exponential scaling could produce $>700\%$ allocations
2. **Risk management**: Ensures reasonable diversification
3. **Smooth transitions**: Sigmoid provides continuous, differentiable mapping

### Why Dynamic Cash?

1. **Contrarian positioning**: Take profits when market is euphoric
2. **Risk reduction**: Increase dry powder during extreme regimes
3. **Opportunity preservation**: Cash available for deployment during corrections

---

## Future Research Directions

1. **Multi-factor models**: Incorporate additional market indicators (fear/greed, funding rates)
2. **Machine learning**: Train regime classification model on historical data
3. **Transaction costs**: Incorporate trading friction and slippage
4. **Tax optimization**: Account for tax implications of rebalancing
5. **Stress testing**: Evaluate performance during black swan events

---

## References

1. Markowitz, H. (1952). "Portfolio Selection". _Journal of Finance_, 7(1), 77-91.
2. Sharpe, W. F. (1966). "Mutual Fund Performance". _Journal of Business_, 39(1), 119-138.
3. Tsay, R. S. (2010). _Analysis of Financial Time Series_. Wiley.
4. Cont, R. (2001). "Empirical properties of asset returns: stylized facts and statistical issues". _Quantitative Finance_, 1(2), 223-236.

---

## License

MIT License - See LICENSE file for details

---

_Last Updated: December 2024_
