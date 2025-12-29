import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { Allocation, Price } from './mpt.type';
import {
  calculateDCAAllocation,
  calculateLogReturns,
  calculateMeanVarianceScores,
  computeBTCDominanceSignal,
  fetchPrices,
  fromYahooSymbol,
  isBTC,
  softmax,
  toYahooSymbol,
} from './mpt.utils';
import { PORTFOLIO_CONFIG } from './mpt.const';

@Injectable()
export class MptService {
  getHello(): string {
    return 'Hello World!';
  }

  async getDcaAllocation(
    assets: string[],
    currentAssets: Record<string, number>,
    monthlyDca: number,
  ) {
    // Normalize asset symbols to Yahoo Finance format (e.g., "BTC" -> "BTC-USD")
    const normalizedAssets = assets.map(toYahooSymbol);
    const normalizedCurrentAssets: Record<string, number> = {};
    for (const [key, value] of Object.entries(currentAssets)) {
      const normalizedKey: string = toYahooSymbol(key);
      normalizedCurrentAssets[normalizedKey] = value;
    }

    const prices: Record<string, Price[]> = {};
    for (const a of normalizedAssets) {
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
    for (const a of normalizedAssets) {
      priceMap[a] = new Map(prices[a].map((p) => [p.date.getTime(), p.close]));
    }

    // ===== COMMON DATES =====
    const baseAsset = normalizedAssets[0];
    let commonDates = prices[baseAsset].map((p) => p.date.getTime());

    // Filter to include only dates present in all assets
    for (const asset of normalizedAssets) {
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

    // Check if BTCD data is recent enough (within 30 days)
    const latestDate = new Date(commonDates[commonDates.length - 1]);
    const latestBtcDDate = btcD[btcD.length - 1]?.date;
    const daysDiff = latestBtcDDate
      ? Math.floor(
          (latestDate.getTime() - latestBtcDDate.getTime()) /
            (1000 * 60 * 60 * 24),
        )
      : Infinity;

    if (daysDiff > 30) {
      console.warn(
        `Warning: BTC Dominance data is ${daysDiff} days old (from ${latestBtcDDate?.toISOString().split('T')[0]}). ` +
          `Using available data up to ${latestBtcDDate?.toISOString().split('T')[0]}. ` +
          `Consider updating the data source for more recent signals.`,
      );
    }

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

      for (const a of normalizedAssets) {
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
        normalizedAssets,
      );

      // ===== SOFTMAX NORMALIZATION =====
      const scoreValues = normalizedAssets.map((a) => scores[a]);
      const normalizedScores = softmax(
        scoreValues,
        PORTFOLIO_CONFIG.softmaxTemperature,
      );

      const normalizedScoresMap: Record<string, number> = {} as Record<
        string,
        number
      >;
      normalizedAssets.forEach((a, idx) => {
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
      normalizedAssets.forEach((a, idx) => {
        const factor = idx === 0 ? domSignal.btcFactor : domSignal.altFactor;
        adjustedScores[a] = normalizedScoresMap[a] * factor;
      });

      // Renormalize after applying factors
      const adjustedValues = normalizedAssets.map((a) => adjustedScores[a]);
      const finalRiskWeights = softmax(
        adjustedValues,
        PORTFOLIO_CONFIG.softmaxTemperature,
      );

      const finalWeights: Record<string, number> = {} as Record<string, number>;
      normalizedAssets.forEach((a, idx) => {
        finalWeights[a] = finalRiskWeights[idx];
      });

      // ===== ENFORCE MIN BTC WEIGHT (Optional) =====
      const minBtcWeight = PORTFOLIO_CONFIG.minBtcWeight ?? 0;

      if (finalWeights[baseAsset] < minBtcWeight) {
        finalWeights[baseAsset] = minBtcWeight;

        // Reduce other assets proportionally
        let otherTotal = 0;
        for (const asset of normalizedAssets) {
          if (!isBTC(asset)) {
            otherTotal += finalWeights[asset];
          }
        }

        if (otherTotal > 0) {
          for (const asset of normalizedAssets) {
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
        'USDT-USD': usdtWeight,
      } as Allocation;

      normalizedAssets.forEach((asset) => {
        allocation[asset] = finalWeights[asset] * risk;
      });

      allocations.push(allocation);

      // Validation - sum all weights
      let totalWeight = usdtWeight;
      for (const asset of normalizedAssets) {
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
    const dcaAction = await calculateDCAAllocation(
      latest.date,
      normalizedCurrentAssets,
      latest,
      monthlyDca,
      normalizedAssets,
    );

    // Convert response back to short format (e.g., "BTC-USD" -> "BTC")
    // Return current date instead of historical date for the response
    const result: Record<string, number | Date> = {
      date: latest.date,
      USDT: dcaAction['USDT-USD'] ?? 0,
    } as Record<string, number | Date>;

    for (const asset of normalizedAssets) {
      const shortSymbol: string = fromYahooSymbol(asset);
      result[shortSymbol] = dcaAction[asset] ?? 0;
    }

    return result;
  }
}
