import { VNRegimeConfig } from './mpt.type';

export const VIETNAM_START = new Date('2015-01-01');
export const VIETNAM_END = new Date();

export const VIETNAM_ROLLING_DAYS = 365 * 3; // 3 years for Vietnam market

// Risk-free rate for Vietnam: ~6% annual (Vietnam government bond rate)
export const VIETNAM_RISK_FREE_DAILY = Math.log(1 + 0.06) / 365;

// VN-Index symbol for market regime detection
export const VN_INDEX_SYMBOL = '0P0000HY8X.VN';

// Vietnam stock market configuration
export const VIETNAM_PORTFOLIO_CONFIG = {
  // Rolling window for statistics
  rollingWindow: VIETNAM_ROLLING_DAYS,

  // VN-Index regime signal config
  vnIndexRegime: {
    zWindow: 90, // 3 months z-score window
    emaShort: 20, // ~1 month short EMA
    emaLong: 60, // ~3 months long EMA
    alpha: 0.6, // Weight on z-score (mean-reversion)
    beta: 0.4, // Weight on momentum (trend)
    maxBlueChipFactor: 2.0, // Max 2x weight for blue-chip stocks
    minMidCapFactor: 0.5, // Min 50% weight for mid-caps
    signalScaling: 'bounded' as const,
  },

  // Softmax temperature for score normalization
  softmaxTemperature: 1.0, // Standard softmax for balanced allocation

  // Risk-free rate (daily) - Vietnam government bond rate
  riskFreeRate: VIETNAM_RISK_FREE_DAILY,

  // Minimum blue-chip allocation (optional floor)
  minBlueChipWeight: 0.4, // Force blue-chip >= 40%
};

export const VIETNAM_DEFAULT_CONFIG: Required<VNRegimeConfig> = {
  zWindow: 90,
  emaShort: 20,
  emaLong: 60,
  alpha: 0.6,
  beta: 0.4,
  maxBlueChipFactor: 2.0,
  minMidCapFactor: 0.5,
  signalScaling: 'bounded',
};

// Popular Vietnam stocks by sector
export const VIETNAM_STOCKS = {
  // Banking (Blue-chip)
  VCB: 'VCB.VN', // Vietcombank
  BID: 'BID.VN', // BIDV
  TCB: 'TCB.VN', // Techcombank
  MBB: 'MBB.VN', // Military Bank

  // Real Estate
  VHM: 'VHM.VN', // Vin Homes
  VIC: 'VIC.VN', // Vingroup
  NVL: 'NVL.VN', // No Va Land

  // Retail/Consumer
  MWG: 'MWG.VN', // Mobile World Group
  FRT: 'FRT.VN', // FPT Retail

  // Technology
  FPT: 'FPT.VN', // FPT Corporation

  // Utilities
  POW: 'POW.VN', // Petrovietnam Power
  GAS: 'GAS.VN', // Petrovietnam Gas

  // Materials
  HPG: 'HPG.VN', // Hoa Phat Group
};
