import { Price } from '../mpt.type';

/**
 * Abstract interface for price data providers
 * Allows easy switching between different data sources (Yahoo, CoinGecko, Binance, etc.)
 */
export interface PriceDataProvider {
  /**
   * Fetch historical price data for a symbol
   * @param symbol - Asset symbol (e.g., "BTC-USD", "BTC")
   * @param startDate - Start date for historical data
   * @param endDate - End date for historical data
   * @returns Array of price data points
   */
  fetchHistoricalPrices(
    symbol: string,
    startDate: Date,
    endDate: Date,
  ): Promise<Price[]>;

  /**
   * Fetch latest/current price for a symbol
   * @param symbol - Asset symbol
   * @returns Current price
   */
  fetchLatestPrice(symbol: string): Promise<number>;

  /**
   * Check if the provider supports the given symbol
   * @param symbol - Asset symbol to check
   */
  supportsSymbol(symbol: string): boolean;

  /**
   * Get provider name for logging/debugging
   */
  getProviderName(): string;
}

/**
 * Abstract interface for Bitcoin Dominance data providers
 */
export interface BtcDominanceProvider {
  /**
   * Fetch historical Bitcoin dominance data
   * @param startDate - Start date for historical data
   * @param endDate - End date for historical data
   * @returns Array of dominance data points (as Price format)
   */
  fetchHistoricalDominance(startDate: Date, endDate: Date): Promise<Price[]>;

  /**
   * Fetch latest Bitcoin dominance percentage
   * @returns Current dominance percentage (0-100)
   */
  fetchLatestDominance(): Promise<number>;

  /**
   * Get provider name for logging/debugging
   */
  getProviderName(): string;
}
