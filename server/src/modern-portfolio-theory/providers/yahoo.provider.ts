import YahooFinance from 'yahoo-finance2';
import { Price } from '../mpt.type';
import {
  PriceDataProvider,
  BtcDominanceProvider,
} from './mpt.provider.interface';

const yahoo = new YahooFinance({
  suppressNotices: ['ripHistorical'],
});

/**
 * Yahoo Finance implementation of PriceDataProvider
 * Uses yahoo-finance2 library for fetching stock/crypto prices
 */
export class YahooFinanceProvider implements PriceDataProvider {
  getProviderName(): string {
    return 'Yahoo Finance';
  }

  supportsSymbol(symbol: string): boolean {
    // Yahoo Finance supports most symbols with -USD suffix for USD pairs
    // Also supports standard stock tickers
    return symbol.length > 0;
  }

  async fetchHistoricalPrices(
    symbol: string,
    startDate: Date,
    endDate: Date,
  ): Promise<Price[]> {
    console.log(`[${this.getProviderName()}] Downloading ${symbol}...`);
    const res = await yahoo.chart(symbol, {
      period1: startDate,
      period2: endDate,
      interval: '1d',
    });

    return (res.quotes || [])
      .filter((q) => q.close !== null && q.close > 0)
      .map((q) => ({ date: q.date, close: q.close! }));
  }

  async fetchLatestPrice(symbol: string): Promise<number> {
    const res = await yahoo.quote(symbol);
    if (!res || res.regularMarketPrice == null) {
      throw new Error(`No price for ${symbol}`);
    }
    return res.regularMarketPrice as number;
  }
}

/**
 * Yahoo Finance implementation for Bitcoin Dominance
 * Note: Yahoo's BTCD-USD data may be outdated, consider using CoinGecko
 */
export class YahooBtcDominanceProvider implements BtcDominanceProvider {
  getProviderName(): string {
    return 'Yahoo Finance (BTCD-USD)';
  }

  async fetchHistoricalDominance(
    startDate: Date,
    endDate: Date,
  ): Promise<Price[]> {
    const yahoo = new YahooFinance({ suppressNotices: ['ripHistorical'] });
    const res = await yahoo.chart('BTCD-USD', {
      period1: startDate,
      period2: endDate,
      interval: '1d',
    });

    return (res.quotes || [])
      .filter((q) => q.close !== null && q.close > 0)
      .map((q) => ({ date: q.date, close: q.close! }));
  }

  async fetchLatestDominance(): Promise<number> {
    const yahoo = new YahooFinance();
    const res = await yahoo.quote('BTCD-USD');
    if (!res || res.regularMarketPrice == null) {
      throw new Error('No BTC dominance data available');
    }
    return res.regularMarketPrice as number;
  }
}
