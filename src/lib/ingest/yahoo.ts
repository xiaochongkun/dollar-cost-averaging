import { format, addDays, parseISO } from 'date-fns';

interface YahooQuote {
  date: Date;
  open: number;
  high: number;
  low: number;
  close: number;
  adjClose: number;
  volume: number;
}

interface FetchResult {
  success: boolean;
  data?: YahooQuote[];
  error?: string;
}

const SLEEP_MS = 1500; // 1.5 seconds between requests
const MAX_RETRIES = 5;
const RETRY_DELAYS = [2000, 5000, 15000, 60000, 120000]; // Exponential backoff

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

export async function fetchYahooFinance(
  ticker: string,
  startDate: string, // YYYY-MM-DD
  endDate: string    // YYYY-MM-DD
): Promise<FetchResult> {
  const start = parseISO(startDate);
  const end = parseISO(endDate);

  // Convert to Unix timestamps
  const period1 = Math.floor(start.getTime() / 1000);
  const period2 = Math.floor(end.getTime() / 1000);

  // Try v8 chart API first (more reliable)
  const url = `https://query2.finance.yahoo.com/v8/finance/chart/${ticker}?period1=${period1}&period2=${period2}&interval=1d&includeAdjustedClose=true`;

  let lastError = '';

  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    try {
      // Sleep before request (except first attempt)
      if (attempt > 0) {
        const delay = RETRY_DELAYS[Math.min(attempt - 1, RETRY_DELAYS.length - 1)];
        console.log(`[Yahoo] Retry ${attempt}/${MAX_RETRIES} for ${ticker}, waiting ${delay}ms...`);
        await sleep(delay);
      } else {
        await sleep(SLEEP_MS);
      }

      console.log(`[Yahoo] Fetching ${ticker} from ${startDate} to ${endDate}...`);

      const response = await fetch(url, {
        headers: {
          'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/webp,*/*;q=0.8',
          'Accept-Language': 'en-US,en;q=0.9',
          'Accept-Encoding': 'gzip, deflate, br',
          'Connection': 'keep-alive',
          'Upgrade-Insecure-Requests': '1',
        },
      });

      if (response.status === 429) {
        lastError = 'Rate limited (429)';
        console.warn(`[Yahoo] Rate limited for ${ticker}`);
        continue; // Retry with backoff
      }

      if (response.status >= 500) {
        lastError = `Server error (${response.status})`;
        console.warn(`[Yahoo] Server error ${response.status} for ${ticker}`);
        continue; // Retry with backoff
      }

      if (!response.ok) {
        lastError = `HTTP ${response.status}: ${response.statusText}`;
        console.error(`[Yahoo] Failed to fetch ${ticker}: ${lastError}`);
        return { success: false, error: lastError };
      }

      const data = await response.json();

      if (!data.chart || !data.chart.result || data.chart.result.length === 0) {
        lastError = 'No data in response';
        console.warn(`[Yahoo] No data for ${ticker}`);
        return { success: false, error: lastError };
      }

      const result = data.chart.result[0];
      const timestamps = result.timestamp;
      const quote = result.indicators.quote[0];
      const adjclose = result.indicators.adjclose?.[0]?.adjclose;

      if (!timestamps || !quote || !adjclose) {
        lastError = 'Incomplete data structure';
        console.error(`[Yahoo] Incomplete data for ${ticker}`);
        return { success: false, error: lastError };
      }

      const quotes: YahooQuote[] = [];

      for (let i = 0; i < timestamps.length; i++) {
        const timestamp = timestamps[i];
        const adjCloseValue = adjclose[i];
        const closeValue = quote.close[i];

        // Skip null values
        if (adjCloseValue == null || closeValue == null) continue;

        quotes.push({
          date: new Date(timestamp * 1000),
          open: quote.open[i] || 0,
          high: quote.high[i] || 0,
          low: quote.low[i] || 0,
          close: closeValue,
          adjClose: adjCloseValue,
          volume: quote.volume[i] || 0,
        });
      }

      console.log(`[Yahoo] Successfully fetched ${quotes.length} records for ${ticker}`);
      return { success: true, data: quotes };

    } catch (error: any) {
      lastError = error.message || 'Unknown error';
      console.error(`[Yahoo] Exception for ${ticker}:`, error);
      if (attempt === MAX_RETRIES) break;
    }
  }

  console.error(`[Yahoo] All retries exhausted for ${ticker}: ${lastError}`);
  return { success: false, error: lastError };
}

export function formatDateForDb(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}
