'use client';

import { DcaAllocationResponse, VietnamAllocationResponse } from '@/types/mpt';
import {
  PieChart,
  Pie,
  Cell,
  ResponsiveContainer,
  Legend,
  Tooltip,
} from 'recharts';

interface AllocationResultProps {
  result: DcaAllocationResponse | VietnamAllocationResponse;
  type: 'crypto' | 'vietnam';
}

const CRYPTO_COLORS = ['#3b82f6', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#ec4899', '#6366f1'];
const VIETNAM_COLORS = ['#1e40af', '#22c55e', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

const CASH_COLOR = '#94a3b8';

export function AllocationResult({ result, type }: AllocationResultProps) {
  const cashKey = type === 'crypto' ? 'USDT' : 'VND';
  const currencySymbol = type === 'crypto' ? '$' : '₫';

  // Extract allocation data
  const allocationEntries = Object.entries(result).filter(
    ([key]) => key !== 'date' && key !== cashKey
  );

  const cashAmount = (result as any)[cashKey] as number;

  // Prepare chart data
  const chartData = [
    ...allocationEntries.map(([symbol, amount], index) => ({
      name: symbol,
      value: amount as number,
      color: type === 'crypto' ? CRYPTO_COLORS[index % CRYPTO_COLORS.length] : VIETNAM_COLORS[index % VIETNAM_COLORS.length],
    })),
    { name: cashKey, value: cashAmount, color: CASH_COLOR },
  ].filter((item) => item.value > 0);

  // Calculate total
  const totalAmount = chartData.reduce((sum, item) => sum + item.value, 0);

  // Format currency
  const formatCurrency = (value: number) => {
    if (type === 'crypto') {
      return new Intl.NumberFormat('en-US', {
        style: 'currency',
        currency: 'USD',
        minimumFractionDigits: 2,
        maximumFractionDigits: 2,
      }).format(value);
    } else {
      return new Intl.NumberFormat('vi-VN', {
        style: 'currency',
        currency: 'VND',
        minimumFractionDigits: 0,
        maximumFractionDigits: 0,
      }).format(value);
    }
  };

  // Format percentage
  const formatPercentage = (value: number) => {
    return totalAmount > 0 ? ((value / totalAmount) * 100).toFixed(1) : '0.0';
  };

  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-white p-3 rounded-lg shadow-lg border border-slate-200">
          <p className="font-semibold text-slate-900">{data.name}</p>
          <p className="text-sm text-slate-600">
            {formatCurrency(data.value)}
          </p>
          <p className="text-sm text-slate-500">
            {formatPercentage(data.value)}%
          </p>
        </div>
      );
    }
    return null;
  };

  return (
    <div className="animate-fade-in">
      {/* Summary Card */}
      <div className="metric-card mb-4">
        <p className="metric-label">Total Monthly Investment</p>
        <p className="metric-value">{formatCurrency(totalAmount)}</p>
        <p className="text-xs text-slate-500 mt-2">
          As of {new Date(result.date).toLocaleDateString('en-US', {
            year: 'numeric',
            month: 'long',
            day: 'numeric',
          })}
        </p>
      </div>

      {/* Allocation Chart */}
      <div className="card mb-4">
        <div className="card-header">
          <h3 className="card-title">Allocation Breakdown</h3>
        </div>
        <div className="h-64">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                labelLine={false}
                label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                outerRadius={80}
                fill="#8884d8"
                dataKey="value"
              >
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Pie>
              <Tooltip content={<CustomTooltip />} />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Detailed Breakdown Table */}
      <div className="card">
        <div className="card-header">
          <h3 className="card-title">Investment Details</h3>
        </div>
        <table className="table">
          <thead>
            <tr>
              <th>Asset</th>
              <th className="text-right">Amount</th>
              <th className="text-right">Allocation</th>
            </tr>
          </thead>
          <tbody>
            {chartData.map((item) => (
              <tr key={item.name}>
                <td>
                  <div className="flex items-center gap-2">
                    <span
                      className="w-3 h-3 rounded-full"
                      style={{ backgroundColor: item.color }}
                    />
                    <span className="font-medium">{item.name}</span>
                  </div>
                </td>
                <td className="text-right font-mono">
                  {formatCurrency(item.value)}
                </td>
                <td className="text-right">
                  <span className="badge badge-primary">
                    {formatPercentage(item.value)}%
                  </span>
                </td>
              </tr>
            ))}
            <tr className="bg-slate-50 font-semibold">
              <td>Total</td>
              <td className="text-right font-mono">
                {formatCurrency(totalAmount)}
              </td>
              <td className="text-right">
                <span className="badge badge-success">100%</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Recommendation Card */}
      <div className="card bg-blue-50 border-blue-200 mt-4">
        <div className="flex items-start gap-3">
          <svg
            className="w-6 h-6 text-blue-600 flex-shrink-0 mt-0.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z"
            />
          </svg>
          <div>
            <h4 className="font-semibold text-blue-900 mb-1">
              Recommended Action
            </h4>
            <p className="text-sm text-blue-700">
              This allocation is based on Modern Portfolio Theory optimization with
              regime detection. Consider rebalancing monthly to maintain optimal
              risk-adjusted returns.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
