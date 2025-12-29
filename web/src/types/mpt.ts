/**
 * MPT (Modern Portfolio Theory) Types
 * Based on the backend API types
 */

export type Price = {
  date: Date;
  close: number;
};

export type Allocation = {
  date: Date;
  [asset: string]: number | Date;
};

export type BTCDomConfig = {
  zWindow?: number;
  emaShort?: number;
  emaLong?: number;
  alpha?: number;
  beta?: number;
  maxBtcFactor?: number;
  minAltFactor?: number;
  signalScaling?: 'linear' | 'bounded' | 'exponential';
};

export type BTCDomSignal = {
  date: Date;
  signal: number;
  btcFactor: number;
  altFactor: number;
  cashWeight: number;
};

export type RegimeFactors = {
  date: Date;
  regimeSignal: number;
  btcFactor: number;
  ethFactor: number;
  solFactor: number;
  smallCapFactor: number;
  cashWeight: number;
};

export type VNIndexSignal = {
  date: Date;
  signal: number;
  blueChipFactor: number;
  midCapFactor: number;
  cashWeight: number;
};

// API Request/Response Types
export interface DcaAllocationRequest {
  assets: string[];
  currentAssets: Record<string, number>;
  monthlyDca: number;
  useBtcDominance?: boolean;
  cashWeight?: number;
  currentBtcDominance?: number;
}

export interface DcaAllocationResponse {
  date: Date;
  USDT: number;
  [key: string]: number | Date;
}

export interface VietnamDcaAllocationRequest {
  assets: string[];
  currentAssets: Record<string, number>;
  monthlyDca: number;
  useVnIndexRegime?: boolean;
  cashWeight?: number;
  currentVnIndex?: number;
}

export interface VietnamAllocationResponse {
  date: Date;
  VND: number;
  [key: string]: number | Date;
}

// Form Types for UI
export interface AssetInput {
  symbol: string;
  amount: number;
}

export interface CryptoDcaFormData {
  assets: AssetInput[];
  monthlyDca: number;
  useBtcDominance: boolean;
  cashWeight?: number;
  currentBtcDominance?: number;
}

export interface VietnamDcaFormData {
  assets: AssetInput[];
  monthlyDca: number;
  useVnIndexRegime: boolean;
  cashWeight?: number;
  currentVnIndex?: number;
}
