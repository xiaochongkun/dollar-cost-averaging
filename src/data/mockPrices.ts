// Mock price data for different symbols
// Data covers 2 years from 2022-01-01 to 2023-12-31

export interface PriceData {
  date: string;
  close: number;
}

// Generate mock price data with realistic patterns
function generateMockPrices(
  startPrice: number,
  volatility: number,
  trend: number,
  days: number
): PriceData[] {
  const data: PriceData[] = [];
  const startDate = new Date('2022-01-01');
  let price = startPrice;

  for (let i = 0; i < days; i++) {
    const date = new Date(startDate);
    date.setDate(date.getDate() + i);

    // Random walk with trend
    const randomChange = (Math.random() - 0.5) * volatility;
    const trendChange = trend;
    price = price * (1 + randomChange + trendChange);

    data.push({
      date: date.toISOString().split('T')[0],
      close: Math.round(price * 100) / 100,
    });
  }

  return data;
}

// Mock data for different symbols (730 days = ~2 years)
export const mockPrices: Record<string, PriceData[]> = {
  BTC: generateMockPrices(40000, 0.03, 0.0002, 730), // High volatility, slight uptrend
  ETH: generateMockPrices(3000, 0.035, 0.00015, 730), // High volatility, slight uptrend
  SPY: generateMockPrices(450, 0.012, 0.0001, 730), // Low volatility, slight uptrend
  QQQ: generateMockPrices(370, 0.015, 0.00012, 730), // Medium volatility, slight uptrend
  GLD: generateMockPrices(180, 0.008, 0.00005, 730), // Very low volatility, minimal trend
  BND: generateMockPrices(82, 0.005, -0.00002, 730), // Very low volatility, slight downtrend
};

// Get price data for a symbol
export function getPriceData(symbol: string): PriceData[] {
  return mockPrices[symbol] || mockPrices.BTC;
}

// Get price for a specific date
export function getPriceAtDate(symbol: string, date: string): number | null {
  const data = getPriceData(symbol);
  const record = data.find(d => d.date === date);
  return record ? record.close : null;
}

// Get all available symbols
export const availableSymbols = ['BTC', 'ETH', 'SPY', 'QQQ', 'GLD', 'BND'];
