#!/usr/bin/env node

/**
 * 2025 Data Ingestion Script
 *
 * Purpose: Quickly backfill data from 2025-01-01 to today for all assets
 * Strategy: Serial execution, one ticker at a time, with sleep between requests
 *
 * Usage: npm run ingest-2025
 */

import { format } from 'date-fns';
import { getAllAssets, upsertPrices, updateIngestState } from '../src/lib/db/queries';
import { fetchYahooFinance, formatDateForDb } from '../src/lib/ingest/yahoo';

const SLEEP_BETWEEN_TICKERS_MS = 2000; // 2 seconds between tickers

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

interface IngestResult {
  ticker: string;
  success: boolean;
  recordsAdded: number;
  startDate: string;
  endDate: string;
  error?: string;
}

async function ingestRange(
  ticker: string,
  startDate: string,
  endDate: string
): Promise<IngestResult> {
  console.log(`[${ticker}] Fetching data from ${startDate} to ${endDate}...`);

  try {
    const result = await fetchYahooFinance(ticker, startDate, endDate);

    if (!result.success || !result.data || result.data.length === 0) {
      const errorMsg = result.error || 'No data returned from Yahoo Finance';
      console.error(`[${ticker}] ✗ Failed: ${errorMsg}`);
      return {
        ticker,
        success: false,
        recordsAdded: 0,
        startDate,
        endDate,
        error: errorMsg,
      };
    }

    // Convert to price records
    const priceRecords = result.data.map((quote) => ({
      ticker,
      date: formatDateForDb(quote.date),
      adj_close: quote.adjClose,
      close: quote.close,
      volume: quote.volume,
      source: 'yahoo' as const,
    }));

    // Upsert to database
    upsertPrices(priceRecords);

    console.log(`[${ticker}] ✓ Success: ${priceRecords.length} records added`);

    return {
      ticker,
      success: true,
      recordsAdded: priceRecords.length,
      startDate,
      endDate,
    };
  } catch (error: any) {
    const errorMsg = error.message || 'Unknown error';
    console.error(`[${ticker}] ✗ Exception:`, error.message);
    return {
      ticker,
      success: false,
      recordsAdded: 0,
      startDate,
      endDate,
      error: errorMsg,
    };
  }
}

async function main() {
  const startDate = '2025-01-01';
  const endDate = format(new Date(), 'yyyy-MM-dd'); // Today

  console.log('='.repeat(80));
  console.log('2025 DATA INGESTION');
  console.log('='.repeat(80));
  console.log(`Target range: ${startDate} -> ${endDate}`);
  console.log(`Run at: ${new Date().toISOString()}`);
  console.log();

  // Get all assets
  const assets = getAllAssets();
  console.log(`Total assets to process: ${assets.length}`);
  console.log(`Tickers: ${assets.map(a => a.ticker).join(', ')}`);
  console.log();

  const results: IngestResult[] = [];

  // Process each ticker serially
  for (let i = 0; i < assets.length; i++) {
    const asset = assets[i];
    console.log(`[${i + 1}/${assets.length}] Processing ${asset.ticker} (${asset.display_symbol})...`);

    const result = await ingestRange(asset.ticker, startDate, endDate);
    results.push(result);

    // Sleep between tickers (except after the last one)
    if (i < assets.length - 1) {
      console.log(`Waiting ${SLEEP_BETWEEN_TICKERS_MS}ms before next ticker...`);
      await sleep(SLEEP_BETWEEN_TICKERS_MS);
      console.log();
    }
  }

  // Summary
  console.log();
  console.log('='.repeat(80));
  console.log('INGESTION SUMMARY');
  console.log('='.repeat(80));

  const succeeded = results.filter(r => r.success);
  const failed = results.filter(r => !r.success);
  const totalRecords = results.reduce((sum, r) => sum + r.recordsAdded, 0);

  console.log();
  console.log('Results by Ticker:');
  console.log('-'.repeat(80));
  for (const result of results) {
    const status = result.success ? '✓' : '✗';
    const recordsStr = result.recordsAdded > 0 ? `${result.recordsAdded} records` : 'no data';
    console.log(`${status} ${result.ticker.padEnd(12)} ${recordsStr}`);
    if (result.error) {
      console.log(`  Error: ${result.error}`);
    }
  }
  console.log('-'.repeat(80));
  console.log();

  console.log(`✓ Succeeded: ${succeeded.length}`);
  console.log(`✗ Failed: ${failed.length}`);
  console.log(`Total records added: ${totalRecords}`);
  console.log();

  if (failed.length > 0) {
    console.log('Failed tickers:', failed.map(r => r.ticker).join(', '));
    console.log('Note: Some tickers may not have data for 2025 yet or may require retry.');
    console.log();
  }

  console.log('='.repeat(80));
  console.log('Run "npm run check-db" to verify coverage.');
  console.log('='.repeat(80));

  process.exit(failed.length > 0 ? 1 : 0);
}

main();
