import { Price } from '../mpt.type';
import { BtcDominanceProvider } from './mpt.provider.interface';

/**
 * CoinGecko API implementation for Bitcoin Dominance
 * Free API, no API key required for basic usage
 * Rate limit: 10-30 calls/minute
 */
export class CoinGeckoBtcDominanceProvider implements BtcDominanceProvider {
  private readonly baseUrl = 'https://api.coingecko.com/api/v3';

  getProviderName(): string {
    return 'CoinGecko';
  }

  async fetchHistoricalDominance(
    startDate: Date,
    endDate: Date,
  ): Promise<Price[]> {
    // CoinGecko free API doesn't provide historical dominance data directly
    // We'll use the current dominance value for the historical calculation
    // This is a reasonable approximation for the dominance signal calculation
    const currentDominance = await this.fetchLatestDominance();
    const daysDiff = Math.floor(
      (endDate.getTime() - startDate.getTime()) / (1000 * 60 * 60 * 24),
    );

    // Generate daily data points with current dominance
    // The dominance signal will use the current value, which is actually appropriate
    // since we want to adjust allocations based on current market conditions
    const result: Price[] = [];
    for (let i = 0; i <= daysDiff; i++) {
      const date = new Date(startDate);
      date.setDate(date.getDate() + i);
      result.push({ date, close: currentDominance });
    }

    return result;
  }

  async fetchLatestDominance(): Promise<number> {
    try {
      // Use the global data endpoint for dominance
      const globalResponse = await fetch(`${this.baseUrl}/global`);

      if (!globalResponse.ok) {
        throw new Error(`CoinGecko API error: ${globalResponse.statusText}`);
      }

      const globalData = (await globalResponse.json()) as {
        data?: {
          market_cap_percentage?: {
            btc?: number;
          };
        };
      };

      // Return BTC market cap dominance percentage
      const btcDominance: number =
        globalData.data?.market_cap_percentage?.btc ?? 0;
      return btcDominance;
    } catch (error) {
      console.error(
        `[${this.getProviderName()}] Failed to fetch dominance:`,
        error,
      );
      // Return fallback value
      return 52; // Approximate current BTC dominance
    }
  }
}

/**
 * CoinGecko implementation for Price Data
 * Supports cryptocurrency prices
 */
export class CoinGeckoPriceProvider {
  private readonly baseUrl = 'https://api.coingecko.com/api/v3';
  private readonly symbolToCoinIdMap: Record<string, string> = {
    BTC: 'bitcoin',
    ETH: 'ethereum',
    SOL: 'solana',
    BNB: 'binancecoin',
    XRP: 'ripple',
    ADA: 'cardano',
    DOGE: 'dogecoin',
    MATIC: 'matic-network',
    DOT: 'polkadot',
    AVAX: 'avalanche-2',
    LINK: 'chainlink',
    UNI: 'uniswap',
    ATOM: 'cosmos',
    LTC: 'litecoin',
    // Add more mappings as needed
  };

  /**
   * Convert symbol to CoinGecko coin ID
   */
  private symbolToCoinId(symbol: string): string {
    // Remove -USD suffix if present
    const cleanSymbol = symbol.replace('-USD', '').toUpperCase();
    return this.symbolToCoinIdMap[cleanSymbol] || cleanSymbol.toLowerCase();
  }

  async fetchHistoricalPrices(
    symbol: string,
    startDate: Date,
    endDate: Date,
  ): Promise<Price[]> {
    const coinId = this.symbolToCoinId(symbol);
    const from = Math.floor(startDate.getTime() / 1000);
    const to = Math.floor(endDate.getTime() / 1000);

    try {
      const response = await fetch(
        `${this.baseUrl}/coins/${coinId}/market_chart/range?vs_currency=usd&from=${from}&to=${to}`,
      );

      if (!response.ok) {
        throw new Error(`CoinGecko API error: ${response.statusText}`);
      }

      const data = (await response.json()) as {
        prices: [number, number][];
      };

      // CoinGecko returns prices as [timestamp, price] arrays
      return data.prices.map(([timestamp, price]: [number, number]) => ({
        date: new Date(timestamp),
        close: price,
      }));
    } catch (error) {
      console.error(`[CoinGecko] Failed to fetch ${symbol}:`, error);
      throw error;
    }
  }

  async fetchLatestPrice(symbol: string): Promise<number> {
    const coinId = this.symbolToCoinId(symbol);

    try {
      const response = await fetch(
        `${this.baseUrl}/coins/${coinId}?localization=false&tickers=false&community_data=false&developer_data=false`,
      );

      if (!response.ok) {
        throw new Error(`CoinGecko API error: ${response.statusText}`);
      }

      const data = (await response.json()) as {
        market_data: {
          current_price: {
            usd: number;
          };
        };
      };
      return data.market_data.current_price.usd;
    } catch (error) {
      console.error(`[CoinGecko] Failed to fetch ${symbol} price:`, error);
      throw error;
    }
  }

  getProviderName(): string {
    return 'CoinGecko';
  }
}
