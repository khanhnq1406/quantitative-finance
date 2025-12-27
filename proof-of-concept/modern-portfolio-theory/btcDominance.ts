import { Price } from "./main";

export type BTCDomSignal = {
  date: Date;
  signal: number;
  btcFactor: number;
  altFactor: number;
  cashWeight: number;
};

/* ================== UTILS ================== */

function mean(arr: number[]) {
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function std(arr: number[]) {
  const m = mean(arr);
  return Math.sqrt(mean(arr.map((x) => (x - m) ** 2)));
}

function ema(values: number[], period: number): number[] {
  const k = 2 / (period + 1);
  const result: number[] = [];
  let prev = values[0];

  for (const v of values) {
    const next = v * k + prev * (1 - k);
    result.push(next);
    prev = next;
  }
  return result;
}

function clip(x: number, min: number, max: number) {
  return Math.max(min, Math.min(max, x));
}

/* ================== CORE ================== */

export function computeBTCDominanceSignal(
  data: Price[],
  index: number,
  opts?: {
    zWindow?: number;
    emaShort?: number;
    emaLong?: number;
    alpha?: number;
    beta?: number;
  }
): BTCDomSignal {
  const {
    zWindow = 180,
    emaShort = 30,
    emaLong = 90,
    alpha = 0.7,
    beta = 0.3,
  } = opts || {};

  if (index < Math.max(zWindow, emaLong)) {
    return {
      date: data[index].date,
      signal: 0,
      btcFactor: 1,
      altFactor: 1,
      cashWeight: 0.1,
    };
  }

  /* ----- Z-score ----- */
  const window = data.slice(index - zWindow, index).map((d) => d.close);
  const z = (data[index].close - mean(window)) / (std(window) || 1e-8);

  /* ----- Momentum ----- */
  const values = data.slice(0, index + 1).map((d) => d.close);
  const emaS = ema(values, emaShort);
  const emaL = ema(values, emaLong);
  const momentum = emaS[emaS.length - 1] - emaL[emaL.length - 1];

  /* ----- Hybrid Signal ----- */
  const signal = alpha * z + beta * momentum;

  /* ----- Mapping ----- */
  const btcFactor = Math.exp(signal);
  const altFactor = Math.exp(-signal);

  const cashWeight = clip(0.1 + 0.05 * signal, 0.05, 0.3);

  return {
    date: data[index].date,
    signal,
    btcFactor,
    altFactor,
    cashWeight,
  };
}
