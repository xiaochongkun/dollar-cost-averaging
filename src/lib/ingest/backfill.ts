import { addDays, parseISO, format, isBefore, isAfter } from 'date-fns';
import { fetchYahooFinance, formatDateForDb } from './yahoo';
import { getAllAssets, getIngestState, updateIngestState, upsertPrices } from '../db/queries';

const BACKFILL_WINDOW_DAYS = 60; // Fetch 60 days at a time

export interface BackfillResult {
  ticker: string;
  success: boolean;
  recordsAdded: number;
  newCursor?: string;
  completed: boolean;
  error?: string;
}

export async function backfillSingleAsset(ticker: string): Promise<BackfillResult> {
  try {
    const state = getIngestState(ticker);
    if (!state) {
      return {
        ticker,
        success: false,
        recordsAdded: 0,
        completed: false,
        error: 'Asset not found in ingest_state',
      };
    }

    // Determine start and end for this window
    const startDate = state.backfill_cursor || state.backfill_from;
    const start = parseISO(startDate);
    const end = addDays(start, BACKFILL_WINDOW_DAYS);
    const today = new Date();

    const actualEnd = isAfter(end, today) ? today : end;
    const endDateStr = format(actualEnd, 'yyyy-MM-dd');

    console.log(`[Backfill] ${ticker}: ${startDate} -> ${endDateStr}`);

    // Update status to backfilling
    updateIngestState(ticker, { status: 'backfilling', last_error: null });

    // Fetch data from Yahoo Finance
    const result = await fetchYahooFinance(ticker, startDate, endDateStr);

    if (!result.success || !result.data || result.data.length === 0) {
      updateIngestState(ticker, {
        status: 'error',
        last_error: result.error || 'No data returned',
      });
      return {
        ticker,
        success: false,
        recordsAdded: 0,
        completed: false,
        error: result.error || 'No data returned',
      };
    }

    // Insert into database
    const priceRecords = result.data.map((quote) => ({
      ticker,
      date: formatDateForDb(quote.date),
      adj_close: quote.adjClose,
      close: quote.close,
      volume: quote.volume,
      source: 'yahoo' as const,
    }));

    upsertPrices(priceRecords);

    // Check if backfill is complete
    const completed = !isBefore(actualEnd, today);
    const newCursor = completed ? null : format(addDays(actualEnd, 1), 'yyyy-MM-dd');

    updateIngestState(ticker, {
      backfill_cursor: newCursor,
      status: completed ? 'ok' : 'idle',
      last_error: null,
    });

    console.log(
      `[Backfill] ${ticker}: Added ${priceRecords.length} records, ` +
      `completed=${completed}, newCursor=${newCursor}`
    );

    return {
      ticker,
      success: true,
      recordsAdded: priceRecords.length,
      newCursor: newCursor || undefined,
      completed,
    };
  } catch (error: any) {
    const errorMsg = error.message || 'Unknown error';
    console.error(`[Backfill] ${ticker}: Exception:`, error);

    updateIngestState(ticker, {
      status: 'error',
      last_error: errorMsg,
    });

    return {
      ticker,
      success: false,
      recordsAdded: 0,
      completed: false,
      error: errorMsg,
    };
  }
}

export async function backfillAllAssets(): Promise<BackfillResult[]> {
  const assets = getAllAssets();
  const results: BackfillResult[] = [];

  console.log(`[Backfill] Starting backfill for ${assets.length} assets...`);

  // Serial execution to respect rate limits
  for (const asset of assets) {
    const state = getIngestState(asset.ticker);

    // Skip if already completed
    if (state?.status === 'ok' && !state.backfill_cursor) {
      console.log(`[Backfill] ${asset.ticker}: Already completed, skipping`);
      continue;
    }

    const result = await backfillSingleAsset(asset.ticker);
    results.push(result);
  }

  console.log(`[Backfill] Completed. Results:`, results);
  return results;
}

export async function dailyUpdate(ticker: string): Promise<BackfillResult> {
  try {
    const today = format(new Date(), 'yyyy-MM-dd');
    const tenDaysAgo = format(addDays(new Date(), -10), 'yyyy-MM-dd');

    console.log(`[DailyUpdate] ${ticker}: ${tenDaysAgo} -> ${today}`);

    const result = await fetchYahooFinance(ticker, tenDaysAgo, today);

    if (!result.success || !result.data || result.data.length === 0) {
      updateIngestState(ticker, {
        last_error: result.error || 'No data returned',
      });
      return {
        ticker,
        success: false,
        recordsAdded: 0,
        completed: false,
        error: result.error || 'No data returned',
      };
    }

    const priceRecords = result.data.map((quote) => ({
      ticker,
      date: formatDateForDb(quote.date),
      adj_close: quote.adjClose,
      close: quote.close,
      volume: quote.volume,
      source: 'yahoo' as const,
    }));

    upsertPrices(priceRecords);

    updateIngestState(ticker, {
      last_daily_update: today,
      last_error: null,
    });

    console.log(`[DailyUpdate] ${ticker}: Updated ${priceRecords.length} records`);

    return {
      ticker,
      success: true,
      recordsAdded: priceRecords.length,
      completed: true,
    };
  } catch (error: any) {
    const errorMsg = error.message || 'Unknown error';
    console.error(`[DailyUpdate] ${ticker}: Exception:`, error);

    updateIngestState(ticker, {
      last_error: errorMsg,
    });

    return {
      ticker,
      success: false,
      recordsAdded: 0,
      completed: false,
      error: errorMsg,
    };
  }
}

export async function dailyUpdateAll(): Promise<BackfillResult[]> {
  const assets = getAllAssets();
  const results: BackfillResult[] = [];

  console.log(`[DailyUpdate] Starting daily update for ${assets.length} assets...`);

  // Serial execution to respect rate limits
  for (const asset of assets) {
    const result = await dailyUpdate(asset.ticker);
    results.push(result);
  }

  console.log(`[DailyUpdate] Completed. Results:`, results);
  return results;
}
