import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import {
  Allocation,
  BTCDomSignal,
  Price,
  RegimeFactors,
  VNIndexSignal,
} from './mpt.type';
import {
  calculateDCAAllocation,
  calculateLogReturns,
  calculateMeanVarianceScores,
  computeBTCDominanceSignal,
  computeCryptoRegimeFactors,
  computeVNIndexSignal,
  createDataManager,
  fetchPrices,
  fromYahooSymbol,
  fromVietnamSymbol,
  getAssetRegimeFactor,
  isBTC,
  isBlueChipStock,
  softmax,
  toYahooSymbol,
  toVietnamSymbol,
} from './mpt.utils';
import { PORTFOLIO_CONFIG, START, END } from './mpt.const';
import {
  VIETNAM_PORTFOLIO_CONFIG,
  VIETNAM_START,
  VIETNAM_END,
  VN_INDEX_SYMBOL,
} from './vietnam.const';

@Injectable()
export class MptService {
  getHello(): string {
    return 'Hello World!';
  }

  async getDcaAllocation(
    assets: string[],
    currentAssets: Record<string, number>,
    monthlyDca: number,
    useBtcDominance = true,
    cashWeight?: number,
    currentBtcDominance?: number,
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
    let btcD: Price[] = [];
    const btcDIndexMap = new Map<number, number>();
    let validDates = commonDates;

    if (useBtcDominance) {
      // Use DataManager with CoinMarketCap for historical BTC dominance data
      // CoinMarketCap provides true historical data (not just current value)
      const dataManager = createDataManager({
        priceProvider: 'yahoo',
        btcDominanceProvider: 'coinmarketcap', // CoinMarketCap has historical data
        enableFallback: true,
      });

      btcD = await dataManager.fetchHistoricalBtcDominance(START, END);

      // Log provider info for debugging
      const providerInfo = dataManager.getProviderInfo();
      console.log(
        `[MPT] Using ${providerInfo.btcDominanceProvider} for BTC dominance`,
      );

      // Map BTCD dates to their index in btcD array
      for (let idx = 0; idx < btcD.length; idx++) {
        btcDIndexMap.set(btcD[idx].date.getTime(), idx);
      }

      validDates = commonDates.filter((d) => btcDIndexMap.has(d));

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
    } else {
      console.log('[MPT] BTC dominance signal disabled, using neutral weights');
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
    const minBtcDIndex = useBtcDominance
      ? Math.max(
          PORTFOLIO_CONFIG.btcDominance.zWindow,
          PORTFOLIO_CONFIG.btcDominance.emaLong,
        )
      : 0;

    for (let i = actualRollingDays; i < validDates.length; i++) {
      const currentDate = validDates[i];
      const btcDIndex = useBtcDominance ? btcDIndexMap.get(currentDate)! : 0;

      // Skip if not enough BTCD history for signal calculation (only when using BTCD)
      if (useBtcDominance && btcDIndex < minBtcDIndex) {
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
      let domSignal: BTCDomSignal;
      let regimeFactors: RegimeFactors | undefined;
      if (useBtcDominance) {
        // Full historical BTCD signal computation
        domSignal = computeBTCDominanceSignal(
          btcD,
          btcDIndex,
          PORTFOLIO_CONFIG.btcDominance,
        );
      } else if (currentBtcDominance !== undefined) {
        // Use enhanced regime factors with current BTCD value
        regimeFactors = computeCryptoRegimeFactors({
          date: new Date(currentDate),
          btcd: currentBtcDominance,
          ema7Btcd: currentBtcDominance,
          ema30Btcd: currentBtcDominance,
          marketVolZ: 0,
        });

        console.log(
          `[MPT] Using current BTCD ${currentBtcDominance}% → regime signal ${regimeFactors.regimeSignal.toFixed(2)}, ` +
            `BTC ${regimeFactors.btcFactor.toFixed(2)}, ETH ${regimeFactors.ethFactor.toFixed(2)}, ` +
            `SOL ${regimeFactors.solFactor.toFixed(2)}, Small cap ${regimeFactors.smallCapFactor.toFixed(2)}, ` +
            `Cash ${regimeFactors.cashWeight.toFixed(2)}`,
        );

        // Create BTCDomSignal for backward compatibility with cash weight logic
        domSignal = {
          date: regimeFactors.date,
          signal: regimeFactors.regimeSignal,
          btcFactor: regimeFactors.btcFactor,
          altFactor: regimeFactors.smallCapFactor, // Use small cap as default alt
          cashWeight: regimeFactors.cashWeight,
        };
      } else {
        // Neutral signal when BTCD is disabled and no current value provided
        domSignal = {
          date: new Date(currentDate),
          signal: 0,
          btcFactor: 1,
          altFactor: 1,
          cashWeight: 0,
        };
      }

      // Apply factors dynamically (use granular regime factors when available)
      const adjustedScores: Record<string, number> = {} as Record<
        string,
        number
      >;
      normalizedAssets.forEach((a, idx) => {
        // Use granular regime factors if available, otherwise fall back to BTCDomSignal
        let factor: number;
        if (regimeFactors) {
          factor = getAssetRegimeFactor(a, regimeFactors);
        } else {
          factor = idx === 0 ? domSignal.btcFactor : domSignal.altFactor;
        }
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
      // Use provided cashWeight if set, otherwise use BTCD-based cash weight
      const usdtWeight =
        cashWeight !== undefined
          ? Math.max(0, Math.min(1, cashWeight)) // Clamp to [0, 1]
          : domSignal.cashWeight;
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

  /**
   * Calculate DCA allocation for Vietnam stock market
   * Uses VN-Index regime detection and mean-variance optimization
   *
   * @param assets - List of Vietnam stock symbols (e.g., ["VCB", "VHM", "MWG"])
   * @param currentAssets - Current holdings in shares/units
   * @param monthlyDca - Monthly DCA amount in VND
   * @param useVnIndexRegime - Whether to use VN-Index regime signal (default: true)
   * @param cashWeight - Optional fixed cash weight (0-1)
   * @param currentVnIndex - Optional current VN-Index value
   * @returns Allocation with VND cash and stock amounts
   */
  async getVietnamDcaAllocation(
    assets: string[],
    currentAssets: Record<string, number>,
    monthlyDca: number,
    useVnIndexRegime = true,
    cashWeight?: number,
    currentVnIndex?: number,
  ) {
    // Normalize asset symbols to Yahoo Finance format (e.g., "VCB" -> "VCB.VN")
    const normalizedAssets = assets.map(toVietnamSymbol);
    const normalizedCurrentAssets: Record<string, number> = {};
    for (const [key, value] of Object.entries(currentAssets)) {
      const normalizedKey: string = toVietnamSymbol(key);
      normalizedCurrentAssets[normalizedKey] = value;
    }

    // Fetch prices for all assets
    const prices: Record<string, Price[]> = {};
    for (const a of normalizedAssets) {
      try {
        prices[a] = await fetchPrices(a, VIETNAM_START, VIETNAM_END);
      } catch (err) {
        console.log('err:', err);
        throw new HttpException(
          `Fetch ${a} prices failed`,
          HttpStatus.INTERNAL_SERVER_ERROR,
        );
      }
    }

    // Build price maps
    const priceMap: Record<string, Map<number, number>> = {} as Record<
      string,
      Map<number, number>
    >;
    for (const a of normalizedAssets) {
      priceMap[a] = new Map(prices[a].map((p) => [p.date.getTime(), p.close]));
    }

    // Get common dates across all assets
    const baseAsset = normalizedAssets[0];
    let commonDates = prices[baseAsset].map((p) => p.date.getTime());

    for (const asset of normalizedAssets) {
      commonDates = commonDates.filter((d) => priceMap[asset].has(d));
    }

    commonDates.sort((a, b) => a - b);

    // Fetch VN-Index data for regime detection
    let vnIndex: Price[] = [];
    const vnIndexMap = new Map<number, number>();
    let validDates = commonDates;

    if (useVnIndexRegime) {
      try {
        vnIndex = await fetchPrices(
          VN_INDEX_SYMBOL,
          VIETNAM_START,
          VIETNAM_END,
        );
        for (let idx = 0; idx < vnIndex.length; idx++) {
          vnIndexMap.set(vnIndex[idx].date.getTime(), idx);
        }

        validDates = commonDates.filter((d) => vnIndexMap.has(d));

        const latestDate = new Date(commonDates[commonDates.length - 1]);
        const latestVnIndexDate = vnIndex[vnIndex.length - 1]?.date;
        const daysDiff = latestVnIndexDate
          ? Math.floor(
              (latestDate.getTime() - latestVnIndexDate.getTime()) /
                (1000 * 60 * 60 * 24),
            )
          : Infinity;

        if (daysDiff > 7) {
          console.warn(
            `Warning: VN-Index data is ${daysDiff} days old (from ${latestVnIndexDate?.toISOString().split('T')[0]}).`,
          );
        }
      } catch (err) {
        console.warn(
          'Failed to fetch VN-Index data, using neutral weights:',
          err,
        );
        useVnIndexRegime = false;
      }
    }

    // Calculate rolling window
    const maxRequiredWindow = Math.max(
      VIETNAM_PORTFOLIO_CONFIG.rollingWindow,
      VIETNAM_PORTFOLIO_CONFIG.vnIndexRegime.zWindow,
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

    // Rolling optimization
    const allocations: Allocation[] = [];

    const minVnIndexIndex = useVnIndexRegime
      ? Math.max(
          VIETNAM_PORTFOLIO_CONFIG.vnIndexRegime.zWindow,
          VIETNAM_PORTFOLIO_CONFIG.vnIndexRegime.emaLong,
        )
      : 0;

    for (let i = actualRollingDays; i < validDates.length; i++) {
      const currentDate = validDates[i];
      const vnIndexIndex = useVnIndexRegime ? vnIndexMap.get(currentDate)! : 0;

      if (useVnIndexRegime && vnIndexIndex < minVnIndexIndex) {
        continue;
      }

      const windowDates = validDates.slice(i - actualRollingDays + 1, i + 1);

      // Calculate log returns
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

      // Mean-variance scores
      const scores = calculateMeanVarianceScores(
        returnsMap,
        VIETNAM_PORTFOLIO_CONFIG,
        normalizedAssets,
      );

      // Softmax normalization
      const scoreValues = normalizedAssets.map((a) => scores[a]);
      const normalizedScores = softmax(
        scoreValues,
        VIETNAM_PORTFOLIO_CONFIG.softmaxTemperature,
      );

      const normalizedScoresMap: Record<string, number> = {} as Record<
        string,
        number
      >;
      normalizedAssets.forEach((a, idx) => {
        normalizedScoresMap[a] = normalizedScores[idx];
      });

      // VN-Index regime signal
      let vnSignal: VNIndexSignal;

      if (useVnIndexRegime) {
        vnSignal = computeVNIndexSignal(
          vnIndex,
          vnIndexIndex,
          VIETNAM_PORTFOLIO_CONFIG.vnIndexRegime,
        );
      } else if (currentVnIndex !== undefined) {
        // Use current VN-Index value for simple z-score calculation
        const windowSize = 90;
        const windowStart = Math.max(0, vnIndex.length - windowSize);
        const windowValues = vnIndex
          .slice(windowStart, vnIndex.length)
          .map((v) => v.close);
        const windowMean =
          windowValues.reduce((a, b) => a + b, 0) / windowValues.length;
        const windowStd =
          windowValues
            .map((v) => (v - windowMean) ** 2)
            .reduce((a, b) => a + b, 0) /
          (windowValues.length - 1);
        const z =
          (currentVnIndex - windowMean) / (Math.sqrt(windowStd) || 1e-8);

        vnSignal = {
          date: new Date(currentDate),
          signal: z,
          blueChipFactor: z > 0 ? 1.5 : 0.8,
          midCapFactor: z > 0 ? 0.8 : 1.2,
          cashWeight: 0.1 + 0.05 * Math.abs(z),
        };
      } else {
        // Neutral signal
        vnSignal = {
          date: new Date(currentDate),
          signal: 0,
          blueChipFactor: 1,
          midCapFactor: 1,
          cashWeight: 0.1,
        };
      }

      // Apply factors based on stock type
      const adjustedScores: Record<string, number> = {} as Record<
        string,
        number
      >;
      normalizedAssets.forEach((a) => {
        const factor = isBlueChipStock(a)
          ? vnSignal.blueChipFactor
          : vnSignal.midCapFactor;
        adjustedScores[a] = normalizedScoresMap[a] * factor;
      });

      // Renormalize after applying factors
      const adjustedValues = normalizedAssets.map((a) => adjustedScores[a]);
      const finalRiskWeights = softmax(
        adjustedValues,
        VIETNAM_PORTFOLIO_CONFIG.softmaxTemperature,
      );

      const finalWeights: Record<string, number> = {} as Record<string, number>;
      normalizedAssets.forEach((a, idx) => {
        finalWeights[a] = finalRiskWeights[idx];
      });

      // Enforce minimum blue-chip weight
      const minBlueChipWeight = VIETNAM_PORTFOLIO_CONFIG.minBlueChipWeight ?? 0;

      if (minBlueChipWeight > 0) {
        const blueChips = normalizedAssets.filter((a) => isBlueChipStock(a));
        if (blueChips.length > 0) {
          let totalBlueChipWeight = 0;
          for (const asset of blueChips) {
            totalBlueChipWeight += finalWeights[asset];
          }

          if (totalBlueChipWeight < minBlueChipWeight) {
            // Scale up blue-chip weights
            const scale = minBlueChipWeight / totalBlueChipWeight;
            for (const asset of blueChips) {
              finalWeights[asset] *= scale;
            }

            // Scale down non-blue-chip weights
            const totalOtherWeight = normalizedAssets
              .filter((a) => !isBlueChipStock(a))
              .reduce((sum, a) => sum + finalWeights[a], 0);

            if (totalOtherWeight > 0) {
              const otherScale = (1 - minBlueChipWeight) / totalOtherWeight;
              for (const asset of normalizedAssets) {
                if (!isBlueChipStock(asset)) {
                  finalWeights[asset] *= otherScale;
                }
              }
            }
          }
        }
      }

      // Apply cash weight
      const vndWeight =
        cashWeight !== undefined
          ? Math.max(0, Math.min(1, cashWeight))
          : vnSignal.cashWeight;
      const risk = 1 - vndWeight;

      // Build allocation object
      const allocation: Allocation = {
        date: new Date(validDates[i]),
        VND: vndWeight,
      } as Allocation;

      normalizedAssets.forEach((asset) => {
        allocation[asset] = finalWeights[asset] * risk;
      });

      allocations.push(allocation);

      // Validation
      let totalWeight = vndWeight;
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

    // Get latest allocation
    const latest = allocations[allocations.length - 1];

    // Calculate DCA action with VND as cash asset
    const dcaAction = await calculateDCAAllocation(
      latest.date,
      normalizedCurrentAssets,
      latest,
      monthlyDca,
      normalizedAssets,
      'VND',
    );

    // Convert response back to short format
    const result: Record<string, number | Date> = {
      date: latest.date,
      VND: dcaAction['VND'] ?? 0,
    } as Record<string, number | Date>;

    for (const asset of normalizedAssets) {
      const shortSymbol: string = fromVietnamSymbol(asset);
      result[shortSymbol] = dcaAction[asset] ?? 0;
    }

    return result;
  }
}
