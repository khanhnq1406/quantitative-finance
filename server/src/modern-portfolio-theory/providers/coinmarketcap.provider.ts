import { Injectable, Optional } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Price } from '../mpt.type';
import { BtcDominanceProvider } from './mpt.provider.interface';

/**
 * CoinMarketCap API configuration
 * Requires API key from https://coinmarketcap.com/api/
 */
const COINMARKETCAP_CONFIG = {
  baseUrl: 'https://pro-api.coinmarketcap.com',
};

/**
 * CoinMarketCap API implementation for Bitcoin Dominance
 * Provides true historical BTC dominance data (not just current value)
 *
 * API Documentation:
 * - Global metrics historical: https://coinmarketcap.com/api/documentation/v1/#operation/getV1GlobalmetricsQuotesHistorical
 *
 * Rate limits (Free tier):
 * - 10,000 credits/month
 * - This endpoint costs ~10 credits per call
 */
@Injectable()
export class CoinMarketCapBtcDominanceProvider implements BtcDominanceProvider {
  private readonly baseUrl = COINMARKETCAP_CONFIG.baseUrl;

  constructor(@Optional() private configService?: ConfigService) {
    const apiKey = this.getApiKey();
    if (!apiKey) {
      console.warn(
        `[${this.getProviderName()}] API key not found. Set COINMARKETCAP_API_KEY environment variable.`,
      );
    }
  }

  /**
   * Get API key from ConfigService (if available) or process.env
   * This allows the provider to work both in NestJS DI context and standalone
   */
  private getApiKey(): string {
    if (this.configService) {
      return this.configService.get<string>('COINMARKETCAP_API_KEY') || '';
    }
    // Fallback to process.env when used outside NestJS DI
    return process.env.COINMARKETCAP_API_KEY || '';
  }

  private get apiKey(): string {
    return this.getApiKey();
  }

  getProviderName(): string {
    return 'CoinMarketCap';
  }

  /**
   * Fetch historical Bitcoin dominance data
   * Uses /v1/global-metrics/quotes/historical endpoint
   *
   * @param startDate - Start date for historical data
   * @param endDate - End date for historical data
   * @returns Array of dominance data points
   */
  async fetchHistoricalDominance(
    startDate: Date,
    endDate: Date,
  ): Promise<Price[]> {
    if (!this.apiKey) {
      throw new Error(
        'CoinMarketCap API key not configured. Set COINMARKETCAP_API_KEY environment variable.',
      );
    }

    try {
      // CoinMarketCap API expects timestamps in seconds
      const timeStart = Math.floor(startDate.getTime() / 1000);
      const timeEnd = Math.floor(endDate.getTime() / 1000);

      // Use '1d' interval for daily data
      const interval = '1d';

      const url = `${this.baseUrl}/v1/global-metrics/quotes/historical`;
      const params = new URLSearchParams({
        time_start: timeStart.toString(),
        time_end: timeEnd.toString(),
        interval,
        convert: 'USD', // Get BTC dominance in USD market
      });

      console.log(
        `[${this.getProviderName()}] Fetching historical dominance from ${startDate.toISOString()} to ${endDate.toISOString()}`,
      );

      const response = await fetch(`${url}?${params.toString()}`, {
        method: 'GET',
        headers: {
          'X-CMC_PRO_API_KEY': this.apiKey,
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `CoinMarketCap API error (${response.status}): ${errorText}`,
        );
      }

      const data = (await response.json()) as {
        data?: {
          quotes: Array<{
            timestamp: string;
            btc_dominance: number;
            quote: {
              USD: {
                total_market_cap: number;
                bitcoin_dominance: number;
              };
            };
          }>;
        };
        status?: {
          error_message?: string;
        };
      };

      // Check for API errors
      if (data.status?.error_message) {
        throw new Error(
          `CoinMarketCap API error: ${data.status.error_message}`,
        );
      }

      if (!data.data?.quotes) {
        throw new Error('Invalid response format from CoinMarketCap API');
      }

      // Transform response to Price[] format
      const result: Price[] = data.data.quotes
        .map((quote) => {
          // CoinMarketCap returns dominance in different fields
          // Try to get from btc_dominance field first, then from quote.USD.bitcoin_dominance
          const dominance =
            quote.btc_dominance ?? quote.quote?.USD?.bitcoin_dominance ?? 0;

          return {
            date: new Date(quote.timestamp),
            close: dominance,
          };
        })
        .filter((p) => p.close > 0); // Filter out invalid data

      console.log(
        `[${this.getProviderName()}] Fetched ${result.length} historical data points`,
      );

      return result;
    } catch (error) {
      console.error(
        `[${this.getProviderName()}] Failed to fetch historical dominance:`,
        error,
      );
      throw error;
    }
  }

  /**
   * Fetch latest Bitcoin dominance percentage
   * Uses /v1/global-metrics/quotes/latest endpoint
   *
   * @returns Current dominance percentage (0-100)
   */
  async fetchLatestDominance(): Promise<number> {
    if (!this.apiKey) {
      // Return fallback value if no API key
      console.warn(
        `[${this.getProviderName()}] No API key, returning fallback dominance`,
      );
      return 52;
    }

    try {
      const url = `${this.baseUrl}/v1/global-metrics/quotes/latest`;

      const response = await fetch(url, {
        method: 'GET',
        headers: {
          'X-CMC_PRO_API_KEY': this.apiKey,
          Accept: 'application/json',
        },
      });

      if (!response.ok) {
        const errorText = await response.text();
        throw new Error(
          `CoinMarketCap API error (${response.status}): ${errorText}`,
        );
      }

      const data = (await response.json()) as {
        data?: {
          btc_dominance: number;
          quote: {
            USD: {
              bitcoin_dominance: number;
            };
          };
        };
        status?: {
          error_message?: string;
        };
      };

      // Check for API errors
      if (data.status?.error_message) {
        throw new Error(
          `CoinMarketCap API error: ${data.status.error_message}`,
        );
      }

      // Get dominance from response (different fields in different API versions)
      const btcDominance =
        data.data?.btc_dominance ??
        data.data?.quote?.USD?.bitcoin_dominance ??
        0;

      console.log(
        `[${this.getProviderName()}] Current BTC dominance: ${btcDominance.toFixed(2)}%`,
      );

      return btcDominance;
    } catch (error) {
      console.error(
        `[${this.getProviderName()}] Failed to fetch latest dominance:`,
        error,
      );
      // Return fallback value
      return 52;
    }
  }
}
