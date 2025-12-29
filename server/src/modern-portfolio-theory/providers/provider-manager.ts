import { Price } from '../mpt.type';
import {
  PriceDataProvider,
  BtcDominanceProvider,
} from './mpt.provider.interface';
import {
  YahooFinanceProvider,
  YahooBtcDominanceProvider,
} from './yahoo.provider';
import { CoinGeckoBtcDominanceProvider } from './coingecko.provider';
import { CoinMarketCapBtcDominanceProvider } from './coinmarketcap.provider';

/**
 * Configuration for data provider selection
 */
export interface ProviderConfig {
  /**
   * Primary provider for price data
   */
  priceProvider: 'yahoo' | 'coingecko';

  /**
   * Primary provider for BTC dominance data
   */
  btcDominanceProvider: 'yahoo' | 'coingecko' | 'coinmarketcap';

  /**
   * Enable fallback to secondary providers if primary fails
   */
  enableFallback: boolean;
}

/**
 * Default provider configuration
 * Uses Yahoo for prices (reliable) and CoinMarketCap for BTC dominance (historical data)
 */
export const DEFAULT_PROVIDER_CONFIG: ProviderConfig = {
  priceProvider: 'yahoo',
  btcDominanceProvider: 'coinmarketcap', // CoinMarketCap has historical data
  enableFallback: true,
};

/**
 * Manager class for handling multiple data providers with fallback support
 * Provides a unified interface for fetching price and dominance data
 */
export class DataManager {
  private priceProvider: PriceDataProvider;
  private btcDominanceProvider: BtcDominanceProvider;
  private config: ProviderConfig;

  constructor(config: ProviderConfig = DEFAULT_PROVIDER_CONFIG) {
    this.config = config;
    this.priceProvider = this.createPriceProvider(config.priceProvider);
    this.btcDominanceProvider = this.createBtcDominanceProvider(
      config.btcDominanceProvider,
    );
  }

  /**
   * Create a price data provider instance
   */
  private createPriceProvider(provider: string): PriceDataProvider {
    switch (provider) {
      case 'yahoo':
        return new YahooFinanceProvider();
      case 'coingecko':
        // CoinGecko price provider is not a full PriceDataProvider implementation
        // but can be used if needed
        throw new Error(
          'CoinGecko price provider not yet implemented as PriceDataProvider',
        );
      default:
        return new YahooFinanceProvider();
    }
  }

  /**
   * Create a BTC dominance provider instance
   */
  private createBtcDominanceProvider(provider: string): BtcDominanceProvider {
    switch (provider) {
      case 'yahoo':
        return new YahooBtcDominanceProvider();
      case 'coingecko':
        return new CoinGeckoBtcDominanceProvider();
      case 'coinmarketcap':
        return new CoinMarketCapBtcDominanceProvider();
      default:
        return new CoinMarketCapBtcDominanceProvider();
    }
  }

  /**
   * Get fallback provider for BTC dominance
   * Fallback order: CoinMarketCap -> CoinGecko -> Yahoo
   */
  private getFallbackDominanceProvider(): BtcDominanceProvider {
    const primary = this.config.btcDominanceProvider;

    // If primary is not coinmarketcap, use it as fallback (best option)
    if (primary !== 'coinmarketcap') {
      return new CoinMarketCapBtcDominanceProvider();
    }

    // Primary is coinmarketcap, so try coingecko next
    return new CoinGeckoBtcDominanceProvider();

    // Note: Yahoo is least preferred due to outdated BTCD data,
    // but can still be used as last resort if needed
  }

  /**
   * Fetch historical prices with fallback support
   */
  async fetchHistoricalPrices(
    symbol: string,
    startDate: Date,
    endDate: Date,
  ): Promise<Price[]> {
    try {
      return await this.priceProvider.fetchHistoricalPrices(
        symbol,
        startDate,
        endDate,
      );
    } catch (error) {
      if (this.config.enableFallback) {
        console.warn(
          `[DataManager] Primary price provider failed for ${symbol}, trying fallback...`,
        );
        // Try fallback provider
        if (this.config.priceProvider !== 'yahoo') {
          return await new YahooFinanceProvider().fetchHistoricalPrices(
            symbol,
            startDate,
            endDate,
          );
        }
      }
      throw error;
    }
  }

  /**
   * Fetch latest price with fallback support
   */
  async fetchLatestPrice(symbol: string): Promise<number> {
    try {
      return await this.priceProvider.fetchLatestPrice(symbol);
    } catch (error) {
      if (this.config.enableFallback) {
        console.warn(
          `[DataManager] Primary price provider failed for ${symbol}, trying fallback...`,
        );
        return await new YahooFinanceProvider().fetchLatestPrice(symbol);
      }
      throw error;
    }
  }

  /**
   * Fetch historical BTC dominance with fallback support
   */
  async fetchHistoricalBtcDominance(
    startDate: Date,
    endDate: Date,
  ): Promise<Price[]> {
    try {
      const data = await this.btcDominanceProvider.fetchHistoricalDominance(
        startDate,
        endDate,
      );

      // Check if data is recent enough
      const latestDate = data[data.length - 1]?.date;
      const daysDiff = latestDate
        ? Math.floor(
            (Date.now() - latestDate.getTime()) / (1000 * 60 * 60 * 24),
          )
        : Infinity;

      if (daysDiff > 30 && this.config.enableFallback) {
        console.warn(
          `[DataManager] ${this.btcDominanceProvider.getProviderName()} data is ${daysDiff} days old, trying fallback...`,
        );

        // Try fallback provider
        const fallbackProvider = this.getFallbackDominanceProvider();

        const fallbackData = await fallbackProvider.fetchHistoricalDominance(
          startDate,
          endDate,
        );

        const fallbackLatestDate = fallbackData[fallbackData.length - 1]?.date;
        const fallbackDaysDiff = fallbackLatestDate
          ? Math.floor(
              (Date.now() - fallbackLatestDate.getTime()) /
                (1000 * 60 * 60 * 24),
            )
          : Infinity;

        if (fallbackDaysDiff < daysDiff) {
          console.log(
            `[DataManager] Using ${fallbackProvider.getProviderName()} (more recent)`,
          );
          return fallbackData;
        }
      }

      return data;
    } catch (error) {
      if (this.config.enableFallback) {
        console.warn(
          `[DataManager] Primary dominance provider failed, trying fallback...`,
        );
        const fallbackProvider = this.getFallbackDominanceProvider();
        return await fallbackProvider.fetchHistoricalDominance(
          startDate,
          endDate,
        );
      }
      throw error;
    }
  }

  /**
   * Fetch latest BTC dominance with fallback support
   */
  async fetchLatestBtcDominance(): Promise<number> {
    try {
      return await this.btcDominanceProvider.fetchLatestDominance();
    } catch (error) {
      if (this.config.enableFallback) {
        console.warn(
          `[DataManager] Primary dominance provider failed, trying fallback...`,
        );
        const fallbackProvider = this.getFallbackDominanceProvider();
        return await fallbackProvider.fetchLatestDominance();
      }
      throw error;
    }
  }

  /**
   * Get info about current providers
   */
  getProviderInfo(): {
    priceProvider: string;
    btcDominanceProvider: string;
  } {
    return {
      priceProvider: this.priceProvider.getProviderName(),
      btcDominanceProvider: this.btcDominanceProvider.getProviderName(),
    };
  }
}
