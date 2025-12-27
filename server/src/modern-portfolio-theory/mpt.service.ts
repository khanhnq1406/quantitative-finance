import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Allocation, Price } from './mpt.type';
import {
  calculateDCAAllocation,
  calculateLogReturns,
  calculateMeanVarianceScores,
  computeBTCDominanceSignal,
  fetchPrices,
  getAssetName,
  isBTC,
  softmax,
} from './mpt.utils';
import { PORTFOLIO_CONFIG } from './mpt.const';

@Injectable()
export class MptService {
  getHello(): string {
    return 'Hello World!';
  }

  async getDcaAllocation(assets: string[]) {
    const prices: Record<string, Price[]> = {};
    for (const a of assets) {
      try {
        prices[a] = await fetchPrices(a);
      } catch (err) {
        console.log('err:', err);
        throw new HttpException(
          `Fetch ${a} prices failed`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
    }

    // ===== BUILD PRICE MAPS =====
    const priceMap: Record<string, Map<number, number>> = {} as Record<
      string,
      Map<number, number>
    >;
    for (const a of assets) {
      priceMap[a] = new Map(prices[a].map((p) => [p.date.getTime(), p.close]));
    }

    // ===== COMMON DATES =====
    const baseAsset = assets[0];
    let commonDates = prices[baseAsset].map((p) => p.date.getTime());

    // Filter to include only dates present in all assets
    for (const asset of assets) {
      commonDates = commonDates.filter((d) => priceMap[asset].has(d));
    }

    commonDates.sort((a, b) => a - b);

    // ===== FETCH BTC DOMINANCE DATA =====
    const btcD = await fetchPrices('BTCD-USD');

    // Map BTCD dates to their index in btcD array
    const btcDIndexMap = new Map<number, number>();
    for (let idx = 0; idx < btcD.length; idx++) {
      btcDIndexMap.set(btcD[idx].date.getTime(), idx);
    }

    const validDates = commonDates.filter((d) => btcDIndexMap.has(d));
    // Calculate rolling window based on:
    // 1. Config window
    // 2. Available data
    // 3. BTC dominance zWindow requirement
    const maxRequiredWindow = Math.max(
      PORTFOLIO_CONFIG.rollingWindow,
      PORTFOLIO_CONFIG.btcDominance.zWindow,
    );

    const actualRollingDays = Math.min(
      maxRequiredWindow,
      Math.floor(validDates.length * 0.5),
      validDates.length - 1,
    );

    if (validDates.length <= actualRollingDays) {
      throw new Error(
        `Not enough data: have ${validDates.length}, need ${
          actualRollingDays + 1
        }`,
      );
    }

    // ===== ROLLING OPTIMIZATION =====
    const allocations: Allocation[] = [];

    // Skip indices where btcD doesn't have enough history for zWindow/emaLong
    const minBtcDIndex = Math.max(
      PORTFOLIO_CONFIG.btcDominance.zWindow,
      PORTFOLIO_CONFIG.btcDominance.emaLong,
    );

    for (let i = actualRollingDays; i < validDates.length; i++) {
      const currentDate = validDates[i];
      const btcDIndex = btcDIndexMap.get(currentDate)!;

      // Skip if not enough BTCD history for signal calculation
      if (btcDIndex < minBtcDIndex) {
        continue;
      }
      const windowDates = validDates.slice(i - actualRollingDays + 1, i + 1);

      // ===== CALCULATE LOG RETURNS =====
      const returnsMap: Record<string, number[]> = {} as Record<
        string,
        number[]
      >;

      for (const a of assets) {
        const windowPrices: number[] = [];
        for (const d of windowDates) {
          windowPrices.push(priceMap[a].get(d)!);
        }
        returnsMap[a] = calculateLogReturns(windowPrices);
      }

      // ===== MEAN-VARIANCE SCORES =====
      const scores = calculateMeanVarianceScores(
        returnsMap,
        PORTFOLIO_CONFIG,
        assets,
      );

      // ===== SOFTMAX NORMALIZATION =====
      const scoreValues = assets.map((a) => scores[a]);
      const normalizedScores = softmax(
        scoreValues,
        PORTFOLIO_CONFIG.softmaxTemperature,
      );

      const normalizedScoresMap: Record<string, number> = {} as Record<
        string,
        number
      >;
      assets.forEach((a, idx) => {
        normalizedScoresMap[a] = normalizedScores[idx];
      });

      // ===== BTC DOMINANCE SIGNAL =====
      const domSignal = computeBTCDominanceSignal(
        btcD,
        btcDIndex,
        PORTFOLIO_CONFIG.btcDominance,
      );

      // Apply factors dynamically
      const adjustedScores: Record<string, number> = {} as Record<
        string,
        number
      >;
      assets.forEach((a, idx) => {
        const factor = idx === 0 ? domSignal.btcFactor : domSignal.altFactor;
        adjustedScores[a] = normalizedScoresMap[a] * factor;
      });

      // Renormalize after applying factors
      const adjustedValues = assets.map((a) => adjustedScores[a]);
      const finalRiskWeights = softmax(
        adjustedValues,
        PORTFOLIO_CONFIG.softmaxTemperature,
      );

      const finalWeights: Record<string, number> = {} as Record<string, number>;
      assets.forEach((a, idx) => {
        finalWeights[a] = finalRiskWeights[idx];
      });

      // ===== ENFORCE MIN BTC WEIGHT (Optional) =====
      const minBtcWeight = PORTFOLIO_CONFIG.minBtcWeight ?? 0;

      if (finalWeights[baseAsset] < minBtcWeight) {
        finalWeights[baseAsset] = minBtcWeight;

        // Reduce other assets proportionally
        let otherTotal = 0;
        for (const asset of assets) {
          if (!isBTC(asset)) {
            otherTotal += finalWeights[asset];
          }
        }

        if (otherTotal > 0) {
          for (const asset of assets) {
            if (!isBTC(asset)) {
              finalWeights[asset] *= (1 - minBtcWeight) / otherTotal;
            }
          }
        }
      }

      // ===== APPLY CASH WEIGHT =====
      const usdtWeight = domSignal.cashWeight;
      const risk = 1 - usdtWeight;

      // Build allocation object dynamically
      const allocation: Allocation = {
        date: new Date(validDates[i]),
        USDT: usdtWeight,
      } as Allocation;

      assets.forEach((asset) => {
        allocation[getAssetName(asset)] = finalWeights[asset] * risk;
      });

      allocations.push(allocation);

      // Validation - sum all weights
      let totalWeight = usdtWeight;
      for (const asset of assets) {
        totalWeight += finalWeights[asset] * risk;
      }

      if (Math.abs(totalWeight - 1.0) > 0.001) {
        console.warn(
          `Warning at ${new Date(validDates[i]).toISOString().split('T')[0]}: ` +
            `Weights sum to ${totalWeight.toFixed(6)}, expected 1.0`,
        );
      }
    }
    // ===== LATEST ALLOCATION =====
    const latest = allocations[allocations.length - 1];

    // ===== DCA ACTION =====
    const currentAsset: Record<string, number> = {
      BTC: 1,
      USDT: 179.2,
    } as Record<string, number>;

    const monthlyDCA = 150;

    const dcaAction = await calculateDCAAllocation(
      latest.date,
      currentAsset,
      latest,
      monthlyDCA,
      assets,
    );

    return dcaAction;
  }
}
