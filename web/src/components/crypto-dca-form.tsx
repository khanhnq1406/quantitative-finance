'use client';

import { useForm, useFieldArray } from 'react-hook-form';
import { CryptoDcaFormData } from '@/types/mpt';

interface CryptoDcaFormProps {
  onSubmit: (data: CryptoDcaFormData) => void;
  isLoading: boolean;
}

const CRYPTO_SUGGESTIONS = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'ADA', 'AVAX', 'DOT'];

export function CryptoDcaForm({ onSubmit, isLoading }: CryptoDcaFormProps) {
  const {
    register,
    control,
    watch,
    handleSubmit,
    formState: { errors },
  } = useForm<CryptoDcaFormData>({
    defaultValues: {
      assets: [
        { symbol: 'BTC', amount: 0 },
        { symbol: 'ETH', amount: 0 },
      ],
      monthlyDca: 1000,
      useBtcDominance: true,
      cashWeight: undefined,
      currentBtcDominance: undefined,
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'assets',
  });

  const useBtcDominance = watch('useBtcDominance');

  const onFormSubmit = (data: CryptoDcaFormData) => {
    const processedData = {
      ...data,
      cashWeight: data.cashWeight ? parseFloat(data.cashWeight.toString()) : undefined,
      currentBtcDominance: data.currentBtcDominance ? parseFloat(data.currentBtcDominance.toString()) : undefined,
    };
    onSubmit(processedData);
  };

  return (
    <form onSubmit={handleSubmit(onFormSubmit)} className="card">
      <div className="card-header">
        <h3 className="card-title">Portfolio Configuration</h3>
        <p className="card-subtitle">Enter your crypto assets and DCA settings</p>
      </div>

      {/* Assets Section */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <label className="input-label">Assets</label>
          <button
            type="button"
            onClick={() => append({ symbol: '', amount: 0 })}
            className="text-sm text-blue-600 hover:text-blue-700 font-medium"
          >
            + Add Asset
          </button>
        </div>

        <div className="space-y-2">
          {fields.map((field, index) => (
            <div key={field.id} className="flex gap-2">
              <div className="flex-1">
                <input
                  {...register(`assets.${index}.symbol`, {
                    required: 'Symbol is required',
                    validate: (value) => value.trim().length > 0 || 'Symbol is required',
                  })}
                  list="crypto-suggestions"
                  placeholder="Symbol (e.g., BTC)"
                  className="input"
                  onChange={(e) => {
                    e.target.value = e.target.value.toUpperCase();
                  }}
                />
              </div>
              <div className="w-32">
                <input
                  {...register(`assets.${index}.amount`, {
                    valueAsNumber: true,
                    min: { value: 0, message: 'Amount must be positive' },
                  })}
                  type="number"
                  placeholder="Amount"
                  className="input"
                  min="0"
                  step="any"
                />
              </div>
              {fields.length > 1 && (
                <button
                  type="button"
                  onClick={() => remove(index)}
                  className="p-2 text-red-500 hover:text-red-700 hover:bg-red-50 rounded-lg transition-colors"
                >
                  <svg className="w-5 h-5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          ))}
        </div>

        <datalist id="crypto-suggestions">
          {CRYPTO_SUGGESTIONS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>

      {/* Monthly DCA Amount */}
      <div className="input-group">
        <label className="input-label">Monthly DCA Amount (USD)</label>
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 font-medium">
            $
          </span>
          <input
            {...register('monthlyDca', {
              valueAsNumber: true,
              required: 'Monthly DCA amount is required',
              min: { value: 0, message: 'Amount must be positive' },
            })}
            type="number"
            className="input pl-8"
            placeholder="1000"
          />
        </div>
        {errors.monthlyDca && (
          <p className="text-red-600 text-xs mt-1">{errors.monthlyDca.message}</p>
        )}
      </div>

      {/* BTC Dominance Settings */}
      <div className="border-t border-slate-200 pt-4 mt-4">
        <h4 className="text-sm font-semibold text-slate-700 mb-3">Regime Detection Settings</h4>

        <div className="flex items-center gap-3 mb-4">
          <input
            {...register('useBtcDominance')}
            type="checkbox"
            id="useBtcDominance"
            className="w-4 h-4 text-blue-600 border-slate-300 rounded focus:ring-blue-500"
          />
          <label htmlFor="useBtcDominance" className="text-sm text-slate-700 cursor-pointer">
            Use BTC Dominance Signal
          </label>
        </div>

        {!useBtcDominance && (
          <div className="bg-slate-50 rounded-lg p-4 space-y-3">
            <div>
              <label className="input-label">Current BTC Dominance (%)</label>
              <input
                {...register('currentBtcDominance', {
                  valueAsNumber: true,
                  min: { value: 0, message: 'Must be between 0-100' },
                  max: { value: 100, message: 'Must be between 0-100' },
                })}
                type="number"
                className="input"
                placeholder="e.g., 54.5"
                min="0"
                max="100"
                step="0.1"
              />
              <p className="text-xs text-slate-500 mt-1">
                Optional: Uses historical data if not provided
              </p>
            </div>

            <div>
              <label className="input-label">Cash Weight (0-1)</label>
              <input
                {...register('cashWeight', {
                  valueAsNumber: true,
                  min: { value: 0, message: 'Must be between 0-1' },
                  max: { value: 1, message: 'Must be between 0-1' },
                })}
                type="number"
                className="input"
                placeholder="e.g., 0.1 for 10%"
                min="0"
                max="1"
                step="0.01"
              />
              <p className="text-xs text-slate-500 mt-1">
                Optional: Overrides regime-based cash allocation
              </p>
            </div>
          </div>
        )}
      </div>

      {/* Submit Button */}
      <button
        type="submit"
        disabled={isLoading}
        className="btn btn-primary w-full mt-6"
      >
        {isLoading ? (
          <span className="flex items-center justify-center gap-2">
            <span className="spinner"></span>
            Calculating...
          </span>
        ) : (
          'Calculate Allocation'
        )}
      </button>
    </form>
  );
}
