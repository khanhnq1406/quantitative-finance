export class VietnamDcaAllocationRequest {
  /**
   * List of Vietnam stock symbols (e.g., ["VCB", "VHM", "MWG", "FPT"])
   * Can be short format or full Yahoo format (e.g., "VCB.VN")
   */
  assets: string[];
  /**
   * Current holdings in each asset (units/shares)
   * e.g., { "VCB": 100, "VHM": 50 }
   */
  currentAssets: Record<string, number>;
  /**
   * Monthly DCA amount in VND
   */
  monthlyDca: number;
  /**
   * Whether to use VN-Index regime signal for allocation adjustment
   * @default true
   */
  useVnIndexRegime?: boolean;
  /**
   * Fixed cash weight (0-1). Overrides regime-based cash allocation if set.
   * @example 0.1 = 10% cash, 0.2 = 20% cash
   * @default undefined (use regime-based)
   */
  cashWeight?: number;
  /**
   * Current VN-Index value (optional).
   * Used when useVnIndexRegime is false but you want to factor in current market level.
   * If not provided, VN-Index historical data will be fetched.
   */
  currentVnIndex?: number;
}

export class VietnamAllocationResponse {
  date: Date;
  /**
   * Cash allocation in VND (amount to keep as VND)
   */
  VND: number;
  /**
   * Allocation per stock (VND amount to invest)
   * Keys are stock symbols in short format (e.g., "VCB", "VHM")
   */
  [key: string]: number | Date;
}
