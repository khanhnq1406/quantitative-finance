'use client';

import { useState } from 'react';
import { CryptoDcaForm } from '@/components/crypto-dca-form';
import { AllocationResult } from '@/components/allocation-result';
import { apiClient } from '@/lib/api-client';
import { CryptoDcaFormData, DcaAllocationResponse } from '@/types/mpt';

export default function CryptoPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [result, setResult] = useState<DcaAllocationResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (data: CryptoDcaFormData) => {
    setIsLoading(true);
    setError(null);
    setResult(null);

    try {
      // Convert form data to API request format
      const assets = data.assets.map((a) => a.symbol);
      const currentAssets: Record<string, number> = {};
      data.assets.forEach((a) => {
        if (a.amount > 0) {
          currentAssets[a.symbol] = a.amount;
        }
      });

      const request = {
        assets,
        currentAssets,
        monthlyDca: data.monthlyDca,
        useBtcDominance: data.useBtcDominance,
        cashWeight: data.cashWeight,
        currentBtcDominance: data.currentBtcDominance,
      };

      const response = await apiClient.getCryptoDcaAllocation(request);
      setResult(response);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="animate-fade-in">
      <div className="mb-6">
        <h2 className="text-2xl font-bold text-slate-900">
          Crypto DCA Calculator
        </h2>
        <p className="text-slate-600 mt-1">
          Optimize your crypto portfolio using Modern Portfolio Theory with
          BTC Dominance regime detection
        </p>
      </div>

      <div className="grid lg:grid-cols-2 gap-6">
        {/* Input Form */}
        <div>
          <CryptoDcaForm
            onSubmit={handleSubmit}
            isLoading={isLoading}
          />
        </div>

        {/* Results */}
        <div>
          {error && (
            <div className="card bg-red-50 border-red-200 mb-4">
              <div className="flex items-center gap-2 text-red-700">
                <svg
                  className="w-5 h-5"
                  fill="currentColor"
                  viewBox="0 0 20 20"
                >
                  <path
                    fillRule="evenodd"
                    d="M10 18a8 8 0 100-16 8 8 0 000 16zM8.707 7.293a1 1 0 00-1.414 1.414L8.586 10l-1.293 1.293a1 1 0 101.414 1.414L10 11.414l1.293 1.293a1 1 0 001.414-1.414L11.414 10l1.293-1.293a1 1 0 00-1.414-1.414L10 8.586 8.707 7.293z"
                    clipRule="evenodd"
                  />
                </svg>
                <span className="font-medium">Error</span>
              </div>
              <p className="text-red-600 mt-2 text-sm">{error}</p>
            </div>
          )}

          {result && <AllocationResult result={result} type="crypto" />}

          {!result && !error && !isLoading && (
            <div className="card flex items-center justify-center min-h-[400px]">
              <div className="text-center">
                <div className="w-16 h-16 bg-slate-100 rounded-full flex items-center justify-center mx-auto mb-4">
                  <svg
                    className="w-8 h-8 text-slate-400"
                    fill="none"
                    stroke="currentColor"
                    viewBox="0 0 24 24"
                  >
                    <path
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      strokeWidth={2}
                      d="M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z"
                    />
                  </svg>
                </div>
                <p className="text-slate-500">
                  Enter your portfolio details to see allocation results
                </p>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
