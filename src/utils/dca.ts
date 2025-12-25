import { parseDate, isLastTradingDayOfMonth, isWeeklyBuyDay } from './date';
import { PriceData } from '../data/mockPrices';

export interface DCAResult {
  date: string;
  price: number;
  value: number;
  invested: number;
  buy: number; // 0 or 1
  buyCount: number;
  buyValue: number | null; // value on buy days, null otherwise
}

export interface DCASummary {
  totalInvested: number;
  finalValue: number;
  totalReturn: number;
  returnRate: number;
  totalShares: number;
  finalPrice: number;
  currentDrawdown: number;
  underlyingMaxDrawdown: number;
  strategyMaxDrawdown: number;
}

export interface DCAParams {
  symbol: string;
  startDate: string;
  endDate: string;
  period: 'Monthly' | 'Weekly';
  amount: number;
}

// Run DCA strategy
export function runDCA(
  priceData: PriceData[],
  params: DCAParams
): { results: DCAResult[]; summary: DCASummary } {
  const { startDate, endDate, period, amount } = params;

  // Filter price data by date range
  const filteredData = priceData.filter(
    d => d.date >= startDate && d.date <= endDate
  );

  if (filteredData.length === 0) {
    throw new Error('No data available for selected date range');
  }

  let totalShares = 0;
  let totalInvested = 0;
  let buyCount = 0;
  const results: DCAResult[] = [];

  // Determine buy days
  filteredData.forEach((dataPoint, index) => {
    const date = parseDate(dataPoint.date);
    const nextDate = index < filteredData.length - 1
      ? parseDate(filteredData[index + 1].date)
      : null;

    let isBuyDay = false;
    if (period === 'Monthly') {
      isBuyDay = isLastTradingDayOfMonth(date, nextDate);
    } else {
      isBuyDay = isWeeklyBuyDay(date);
    }

    if (isBuyDay) {
      const shares = amount / dataPoint.close;
      totalShares += shares;
      totalInvested += amount;
      buyCount++;
    }

    const value = totalShares * dataPoint.close;

    results.push({
      date: dataPoint.date,
      price: dataPoint.close,
      value: value,
      invested: totalInvested,
      buy: isBuyDay ? 1 : 0,
      buyCount: buyCount,
      buyValue: isBuyDay ? value : null,
    });
  });

  // Calculate summary
  const finalValue = results[results.length - 1].value;
  const finalPrice = results[results.length - 1].price;
  const totalReturn = finalValue - totalInvested;
  const returnRate = totalInvested > 0 ? (totalReturn / totalInvested) * 100 : 0;

  // Calculate drawdowns
  const underlyingMaxDrawdown = calculateMaxDrawdown(
    filteredData.map(d => d.close)
  );
  const strategyMaxDrawdown = calculateMaxDrawdown(
    results.map(r => r.value)
  );
  const currentDrawdown = calculateCurrentDrawdown(
    results.map(r => r.value)
  );

  const summary: DCASummary = {
    totalInvested,
    finalValue,
    totalReturn,
    returnRate,
    totalShares,
    finalPrice,
    currentDrawdown,
    underlyingMaxDrawdown,
    strategyMaxDrawdown,
  };

  return { results, summary };
}

// Calculate maximum drawdown
export function calculateMaxDrawdown(values: number[]): number {
  if (values.length === 0) return 0;

  let maxDrawdown = 0;
  let peak = values[0];

  for (const value of values) {
    if (value > peak) {
      peak = value;
    }
    const drawdown = ((value - peak) / peak) * 100;
    if (drawdown < maxDrawdown) {
      maxDrawdown = drawdown;
    }
  }

  return maxDrawdown;
}

// Calculate current drawdown from peak
export function calculateCurrentDrawdown(values: number[]): number {
  if (values.length === 0) return 0;

  const currentValue = values[values.length - 1];
  const peak = Math.max(...values);

  return ((currentValue - peak) / peak) * 100;
}
