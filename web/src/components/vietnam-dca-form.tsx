'use client';

import { useForm, useFieldArray } from 'react-hook-form';
import { VietnamDcaFormData } from '@/types/mpt';

interface VietnamDcaFormProps {
  onSubmit: (data: VietnamDcaFormData) => void;
  isLoading: boolean;
}

const VIETNAM_STOCK_SUGGESTIONS = [
  'VCB', // Vietcombank
  'VHM', // Vin Homes
  'MWG', // Mobile World Group
  'FPT', // FPT Corporation
  'HPG', // Hoa Phat Group
  'VIC', // Vingroup
  'MSN', // Masan Group
  'VNM', // Vietnam Dairy Products
  'SAB', // Sabeco
  'HDB', // Housing Development Bank
];

export function VietnamDcaForm({ onSubmit, isLoading }: VietnamDcaFormProps) {
  const {
    register,
    control,
    watch,
    handleSubmit,
    formState: { errors },
  } = useForm<VietnamDcaFormData>({
    defaultValues: {
      assets: [
        { symbol: 'VCB', amount: 0 },
        { symbol: 'VHM', amount: 0 },
        { symbol: 'MWG', amount: 0 },
      ],
      monthlyDca: 20000000, // 20M VND default
      useVnIndexRegime: true,
      cashWeight: undefined,
      currentVnIndex: undefined,
    },
  });

  const { fields, append, remove } = useFieldArray({
    control,
    name: 'assets',
  });

  const useVnIndexRegime = watch('useVnIndexRegime');

  const onFormSubmit = (data: VietnamDcaFormData) => {
    const processedData = {
      ...data,
      cashWeight: data.cashWeight ? parseFloat(data.cashWeight.toString()) : undefined,
      currentVnIndex: data.currentVnIndex ? parseFloat(data.currentVnIndex.toString()) : undefined,
    };
    onSubmit(processedData);
  };

  const formatCurrency = (value: number) => {
    return new Intl.NumberFormat('vi-VN').format(value);
  };

  return (
    <form onSubmit={handleSubmit(onFormSubmit)} className="card">
      <div className="card-header">
        <h3 className="card-title">Portfolio Configuration</h3>
        <p className="card-subtitle">Enter your Vietnam stock holdings and DCA settings</p>
      </div>

      {/* Assets Section */}
      <div className="mb-6">
        <div className="flex items-center justify-between mb-3">
          <label className="input-label">Stocks</label>
          <button
            type="button"
            onClick={() => append({ symbol: '', amount: 0 })}
            className="text-sm text-blue-600 hover:text-blue-700 font-medium"
          >
            + Add Stock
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
                  list="vietnam-suggestions"
                  placeholder="Symbol (e.g., VCB)"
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
                    min: { value: 0, message: 'Shares must be positive' },
                  })}
                  type="number"
                  placeholder="Shares"
                  className="input"
                  min="0"
                  step="1"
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

        <datalist id="vietnam-suggestions">
          {VIETNAM_STOCK_SUGGESTIONS.map((s) => (
            <option key={s} value={s} />
          ))}
        </datalist>
      </div>

      {/* Monthly DCA Amount */}
      <div className="input-group">
        <label className="input-label">Monthly DCA Amount (VND)</label>
        <div className="relative">
          <span className="absolute left-4 top-1/2 -translate-y-1/2 text-slate-500 font-medium">
            ₫
          </span>
          <input
            {...register('monthlyDca', {
              valueAsNumber: true,
              required: 'Monthly DCA amount is required',
              min: { value: 0, message: 'Amount must be positive' },
            })}
            type="number"
            className="input pl-8"
            placeholder="20000000"
          />
        </div>
        {errors.monthlyDca && (
          <p className="text-red-600 text-xs mt-1">{errors.monthlyDca.message}</p>
        )}
        <p className="text-xs text-slate-500 mt-1">
          Example: 20,000,000 VND = 20 million VND/month
        </p>
      </div>

      {/* VN-Index Regime Settings */}
      <div className="border-t border-slate-200 pt-4 mt-4">
        <h4 className="text-sm font-semibold text-slate-700 mb-3">Regime Detection Settings</h4>

        <div className="flex items-center gap-3 mb-4">
          <input
            {...register('useVnIndexRegime')}
            type="checkbox"
            id="useVnIndexRegime"
            className="w-4 h-4 text-blue-600 border-slate-300 rounded focus:ring-blue-500"
          />
          <label htmlFor="useVnIndexRegime" className="text-sm text-slate-700 cursor-pointer">
            Use VN-Index Regime Signal
          </label>
        </div>

        {!useVnIndexRegime && (
          <div className="bg-slate-50 rounded-lg p-4 space-y-3">
            <div>
              <label className="input-label">Current VN-Index Value</label>
              <input
                {...register('currentVnIndex', {
                  valueAsNumber: true,
                  min: { value: 0, message: 'Value must be positive' },
                })}
                type="number"
                className="input"
                placeholder="e.g., 1250"
                min="0"
                step="0.01"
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
