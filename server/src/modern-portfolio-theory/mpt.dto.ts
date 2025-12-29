export class DcaAllocationRequest {
  assets: string[];
  currentAssets: Record<string, number>;
  monthlyDca: number;
  /**
   * Whether to use BTC dominance signal for allocation adjustment
   * @default true
   */
  useBtcDominance?: boolean;
  /**
   * Fixed cash weight (0-1). Overrides BTCD-based cash allocation if set.
   * @example 0.1 = 10% cash, 0.2 = 20% cash
   * @default undefined (use BTCD-based or 0%)
   */
  cashWeight?: number;
  /**
   * Current BTC dominance percentage (0-100).
   * Used when useBtcDominance is false but you still want to factor in current market conditions.
   * If not provided and useBtcDominance is false, defaults to 52%.
   * @example 54.5 = 54.5% BTC dominance
   * @default undefined (uses fallback value of 52)
   */
  currentBtcDominance?: number;
}
