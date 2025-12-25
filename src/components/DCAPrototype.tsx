'use client';

import React, { useState, useEffect } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  Scatter,
  ComposedChart,
} from 'recharts';
import { runDCA, DCAParams, DCAResult, DCASummary } from '../utils/dca';

// basePath for API requests
const BASE_PATH = '/dollar-cost-averaging';

interface Asset {
  ticker: string;
  display_symbol: string;
  name: string;
  asset_type: string;
  currency: string;
}

interface PriceData {
  date: string;
  adj_close: number;
}

interface MetricInfo {
  label: string;
  tooltip: string;
}

const metrics: Record<string, MetricInfo> = {
  totalInvested: {
    label: '总投入',
    tooltip: '定投期间累计投入的资金总额',
  },
  finalValue: {
    label: '期末资产价值',
    tooltip: '定投结束时持有资产的市场价值',
  },
  totalReturn: {
    label: '总盈亏',
    tooltip: '期末资产价值减去总投入金额，正值为盈利，负值为亏损',
  },
  returnRate: {
    label: '收益率',
    tooltip: '总盈亏除以总投入的百分比，未年化',
  },
  totalShares: {
    label: '累计持有份额',
    tooltip: '定投期间累计买入的标的份额总数',
  },
  finalPrice: {
    label: '期末价格',
    tooltip: '定投结束时标的的市场价格',
  },
  currentDrawdown: {
    label: '当前回撤（策略）',
    tooltip: '策略净值相对历史最高点的回撤幅度',
  },
  underlyingMaxDrawdown: {
    label: '标的最大回撤',
    tooltip: '标的价格在整个期间内的最大回撤幅度',
  },
  strategyMaxDrawdown: {
    label: '策略最大回撤',
    tooltip: '策略净值在整个期间内的最大回撤幅度',
  },
};

export default function DCAPrototype() {
  // Assets
  const [assets, setAssets] = useState<Asset[]>([]);
  const [loadingAssets, setLoadingAssets] = useState(true);

  // Form state
  const [symbol, setSymbol] = useState('BTC');
  const [startDate, setStartDate] = useState('2022-01-01');
  const [endDate, setEndDate] = useState('2023-12-31');
  const [period, setPeriod] = useState<'Monthly' | 'Weekly'>('Monthly');
  const [amount, setAmount] = useState(1000);

  // Result state
  const [results, setResults] = useState<DCAResult[] | null>(null);
  const [summary, setSummary] = useState<DCASummary | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [backfillInfo, setBackfillInfo] = useState<string | null>(null);

  // Legend visibility state
  const [legendState, setLegendState] = useState({
    value: true,
    invested: true,
    buyValue: true,
  });

  // Load assets on mount
  useEffect(() => {
    fetchAssets();
  }, []);

  const fetchAssets = async () => {
    try {
      const response = await fetch(`${BASE_PATH}/api/assets`);
      const data = await response.json();
      if (data.success) {
        setAssets(data.data);
        if (data.data.length > 0) {
          setSymbol(data.data[0].display_symbol);
        }
      }
    } catch (err) {
      console.error('Failed to load assets:', err);
    } finally {
      setLoadingAssets(false);
    }
  };

  const handleCalculate = async () => {
    try {
      setLoading(true);
      setError(null);
      setBackfillInfo(null);

      // Find the ticker for the selected symbol
      const asset = assets.find(a => a.display_symbol === symbol);
      if (!asset) {
        setError('Invalid asset selected');
        return;
      }

      // Fetch price data
      const response = await fetch(
        `${BASE_PATH}/api/prices?ticker=${asset.ticker}&start=${startDate}&end=${endDate}`
      );
      const data = await response.json();

      if (!data.success) {
        setError(data.error || 'Failed to fetch price data');
        return;
      }

      if (data.data.length === 0) {
        setError('No price data available for the selected date range');
        return;
      }

      // Check if backfilling
      if (data.meta.is_backfilling) {
        setBackfillInfo(
          `历史数据回填中，当前可用区间：${data.meta.available_start || 'N/A'} ~ ${data.meta.available_end || 'N/A'}`
        );
      }

      // Convert API data to DCA format
      const priceData = data.data.map((p: PriceData) => ({
        date: p.date,
        close: p.adj_close, // Use adj_close as close for DCA calculation
      }));

      const params: DCAParams = {
        symbol,
        startDate,
        endDate,
        period,
        amount,
      };

      const { results: dcaResults, summary: dcaSummary } = runDCA(priceData, params);
      setResults(dcaResults);
      setSummary(dcaSummary);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An error occurred');
      setResults(null);
      setSummary(null);
    } finally {
      setLoading(false);
    }
  };

  const handleLegendClick = (key: keyof typeof legendState) => {
    setLegendState(prev => ({
      ...prev,
      [key]: !prev[key],
    }));
  };

  // Custom legend component
  const CustomLegend = () => (
    <div className="flex justify-center gap-6 mb-4">
      <button
        onClick={() => handleLegendClick('value')}
        className={`flex items-center gap-2 cursor-pointer transition-opacity ${
          legendState.value ? 'opacity-100' : 'opacity-40'
        }`}
      >
        <div className="w-8 h-0.5 bg-blue-500"></div>
        <span className="text-sm">策略净值</span>
      </button>
      <button
        onClick={() => handleLegendClick('invested')}
        className={`flex items-center gap-2 cursor-pointer transition-opacity ${
          legendState.invested ? 'opacity-100' : 'opacity-40'
        }`}
      >
        <div className="w-8 h-0.5 bg-gray-400 border-t-2 border-dashed"></div>
        <span className="text-sm">累计投入金额</span>
      </button>
      <button
        onClick={() => handleLegendClick('buyValue')}
        className={`flex items-center gap-2 cursor-pointer transition-opacity ${
          legendState.buyValue ? 'opacity-100' : 'opacity-40'
        }`}
      >
        <div className="w-2 h-2 bg-green-500 rounded-full"></div>
        <span className="text-sm">买入点</span>
      </button>
    </div>
  );

  // Calculate total buy count
  const totalBuyCount = results ? results.filter(r => r.buy === 1).length : 0;

  // Custom tooltip
  const CustomTooltip = ({ active, payload }: any) => {
    if (active && payload && payload.length) {
      const data = payload[0].payload;
      return (
        <div className="bg-white p-3 border border-gray-300 rounded shadow-lg">
          <p className="font-semibold text-sm text-gray-700">{data.date}</p>
          <p className="text-blue-600 text-sm">策略净值: ${data.value.toFixed(2)}</p>
          <p className="text-gray-600 text-sm">累计投入金额: ${data.invested.toFixed(2)}</p>
          {data.buy === 1 && (
            <p className="text-green-600 font-semibold text-sm">
              本次为第 {data.buyCount} 次定投（共 {totalBuyCount} 次）
            </p>
          )}
        </div>
      );
    }
    return null;
  };

  // Format chart data - sample every N points for better performance
  const chartData = results
    ? results.filter((_, index) => index % 7 === 0 || index === results.length - 1)
    : [];

  // Buy points data
  const buyPoints = results
    ? results.filter(r => r.buy === 1 && legendState.buyValue)
    : [];

  return (
    <div className="min-h-screen bg-gray-50 p-6">
      <div className="max-w-6xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex items-center justify-between">
          <h1 className="text-xl font-bold text-gray-800">
            定投回测计算器
          </h1>
          <span className="text-xs text-gray-500">数据来源：Yahoo Finance (Adj Close)</span>
        </div>

        {/* Input Section - Grid Layout */}
        <div className="bg-white rounded-xl shadow-sm border border-gray-200 p-6">
          <div className="grid grid-cols-1 md:grid-cols-3 xl:grid-cols-6 gap-4 items-end">
            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                标的
              </label>
              <select
                value={symbol}
                onChange={e => setSymbol(e.target.value)}
                disabled={loadingAssets}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400 focus:border-gray-400 disabled:bg-gray-100 disabled:cursor-not-allowed"
              >
                {assets.map(asset => (
                  <option key={asset.ticker} value={asset.display_symbol}>
                    {asset.display_symbol} - {asset.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                开始日期
              </label>
              <input
                type="date"
                value={startDate}
                onChange={e => setStartDate(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400 focus:border-gray-400"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                结束日期
              </label>
              <input
                type="date"
                value={endDate}
                onChange={e => setEndDate(e.target.value)}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400 focus:border-gray-400"
              />
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                周期
              </label>
              <select
                value={period}
                onChange={e => setPeriod(e.target.value as 'Monthly' | 'Weekly')}
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400 focus:border-gray-400"
              >
                <option value="Monthly">月度</option>
                <option value="Weekly">周度</option>
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-gray-700 mb-1.5">
                定投金额 ($)
              </label>
              <input
                type="number"
                value={amount}
                onChange={e => setAmount(Number(e.target.value))}
                min="1"
                className="w-full border border-gray-300 rounded-lg px-3 py-2.5 text-sm focus:outline-none focus:ring-1 focus:ring-gray-400 focus:border-gray-400"
              />
            </div>

            <button
              onClick={handleCalculate}
              disabled={loading || loadingAssets}
              className="px-6 py-2.5 bg-white border border-gray-300 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-50 hover:border-gray-400 transition-colors disabled:bg-gray-100 disabled:text-gray-400 disabled:border-gray-200 disabled:cursor-not-allowed"
            >
              {loading ? '计算中...' : '开始计算'}
            </button>
          </div>
        </div>

        {/* Backfill Info */}
        {backfillInfo && (
          <div className="bg-blue-50 border border-blue-200 text-blue-700 px-4 py-3 rounded-lg text-sm">
            {backfillInfo}
          </div>
        )}

        {/* Error Message */}
        {error && (
          <div className="bg-red-100 border border-red-400 text-red-700 px-4 py-3 rounded mb-6">
            {error}
          </div>
        )}

        {/* Chart Section */}
        {results && summary && (
          <>
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-4">
              <h3 className="text-sm font-semibold text-gray-700 mb-4">
                {symbol} · 策略净值
              </h3>
              <CustomLegend />
              <ResponsiveContainer width="100%" height={400}>
                <ComposedChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis
                    dataKey="date"
                    tick={{ fontSize: 12 }}
                    angle={-45}
                    textAnchor="end"
                    height={80}
                  />
                  <YAxis
                    yAxisId="left"
                    label={{ value: '策略净值 ($)', angle: -90, position: 'insideLeft' }}
                  />
                  <YAxis
                    yAxisId="right"
                    orientation="right"
                    label={{ value: '累计投入 ($)', angle: 90, position: 'insideRight' }}
                  />
                  <Tooltip content={<CustomTooltip />} />
                  {legendState.value && (
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="value"
                      stroke="#3b82f6"
                      strokeWidth={2}
                      dot={false}
                      name="策略净值"
                    />
                  )}
                  {legendState.invested && (
                    <Line
                      yAxisId="right"
                      type="monotone"
                      dataKey="invested"
                      stroke="#9ca3af"
                      strokeWidth={2}
                      strokeDasharray="5 5"
                      dot={false}
                      name="累计投入"
                    />
                  )}
                  {legendState.buyValue && (
                    <Scatter
                      yAxisId="left"
                      data={buyPoints}
                      fill="#10b981"
                      shape="circle"
                      name="买入点"
                    />
                  )}
                </ComposedChart>
              </ResponsiveContainer>
            </div>

            {/* Summary Section */}
            <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6">
              <h2 className="text-lg font-semibold text-gray-800 mb-6">回测指标</h2>

              {/* First Row - Results */}
              <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-6">
                <MetricCard
                  label={metrics.totalInvested.label}
                  value={`$${summary.totalInvested.toFixed(0)}`}
                  tooltip={metrics.totalInvested.tooltip}
                />
                <MetricCard
                  label={metrics.finalValue.label}
                  value={`$${summary.finalValue.toFixed(0)}`}
                  tooltip={metrics.finalValue.tooltip}
                />
                <MetricCard
                  label={metrics.totalReturn.label}
                  value={`$${summary.totalReturn.toFixed(0)}`}
                  tooltip={metrics.totalReturn.tooltip}
                  isReturn
                  returnValue={summary.totalReturn}
                />
                <MetricCard
                  label={metrics.returnRate.label}
                  value={`${summary.returnRate.toFixed(2)}%`}
                  tooltip={metrics.returnRate.tooltip}
                  isReturn
                  returnValue={summary.returnRate}
                />
                <MetricCard
                  label={metrics.totalShares.label}
                  value={summary.totalShares.toFixed(6)}
                  tooltip={metrics.totalShares.tooltip}
                />
                <MetricCard
                  label={metrics.finalPrice.label}
                  value={`$${summary.finalPrice.toFixed(0)}`}
                  tooltip={metrics.finalPrice.tooltip}
                />
              </div>

              {/* Second Row - Risk Metrics */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <MetricCard
                  label={metrics.currentDrawdown.label}
                  value={`${summary.currentDrawdown.toFixed(2)}%`}
                  tooltip={metrics.currentDrawdown.tooltip}
                  isDrawdown
                />
                <MetricCard
                  label={metrics.underlyingMaxDrawdown.label}
                  value={`${summary.underlyingMaxDrawdown.toFixed(2)}%`}
                  tooltip={metrics.underlyingMaxDrawdown.tooltip}
                  isDrawdown
                />
                <MetricCard
                  label={metrics.strategyMaxDrawdown.label}
                  value={`${summary.strategyMaxDrawdown.toFixed(2)}%`}
                  tooltip={metrics.strategyMaxDrawdown.tooltip}
                  isDrawdown
                />
              </div>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

// MetricCard component
function MetricCard({
  label,
  value,
  tooltip,
  isReturn = false,
  returnValue,
  isDrawdown = false,
}: {
  label: string;
  value: string;
  tooltip: string;
  isReturn?: boolean;
  returnValue?: number;
  isDrawdown?: boolean;
}) {
  const getColor = () => {
    if (isReturn && returnValue !== undefined) {
      return returnValue >= 0 ? 'text-green-600' : 'text-red-600';
    }
    if (isDrawdown) {
      return 'text-red-600';
    }
    return 'text-gray-900';
  };

  return (
    <div className="border border-gray-200 rounded-xl p-4 hover:shadow-md transition-shadow">
      <div className="flex items-center gap-1 mb-2">
        <span className="text-sm font-medium text-gray-600">{label}</span>
        <div className="group relative">
          <span className="text-gray-400 cursor-help text-xs">ⓘ</span>
          <div className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block w-48 bg-gray-800 text-white text-xs rounded-lg p-2 z-10 shadow-lg">
            {tooltip}
            <div className="absolute top-full left-1/2 -translate-x-1/2 -mt-1 border-4 border-transparent border-t-gray-800"></div>
          </div>
        </div>
      </div>
      <div className={`text-xl font-bold ${getColor()}`}>{value}</div>
    </div>
  );
}
