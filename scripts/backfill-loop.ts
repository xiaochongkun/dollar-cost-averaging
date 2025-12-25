#!/usr/bin/env node

/**
 * Controlled Backfill Loop
 *
 * Backfills historical data in controlled batches to avoid long-running processes.
 * Each run processes N windows per ticker (default: 3).
 *
 * Usage:
 *   npm run backfill-loop          - Process 3 windows per ticker
 *   npm run backfill-loop 5        - Process 5 windows per ticker
 *   npm run backfill-loop all      - Process all until complete (use with caution)
 *
 * Safe for cron: Each execution is time-bounded and resumable.
 */

import { getAllAssets, getIngestState } from '../src/lib/db/queries';
import { backfillSingleAsset } from '../src/lib/ingest/backfill';

const SLEEP_BETWEEN_TICKERS_MS = 2000; // 2 seconds between tickers
const SLEEP_BETWEEN_WINDOWS_MS = 1500; // 1.5 seconds between windows

function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
  const args = process.argv.slice(2);
  const param = args[0];

  // Parse windows per ticker
  let windowsPerTicker = 3; // Default
  let unlimited = false;

  if (param === 'all') {
    unlimited = true;
    windowsPerTicker = 999; // Large number, will stop when completed
  } else if (param && !isNaN(parseInt(param))) {
    windowsPerTicker = parseInt(param);
  }

  console.log('='.repeat(80));
  console.log('CONTROLLED BACKFILL LOOP');
  console.log('='.repeat(80));
  console.log(`Mode: ${unlimited ? 'UNLIMITED (all until complete)' : `${windowsPerTicker} windows per ticker`}`);
  console.log(`Started at: ${new Date().toISOString()}`);
  console.log();

  const assets = getAllAssets();
  console.log(`Assets to process: ${assets.length}`);
  console.log();

  let totalRecords = 0;
  let totalWindows = 0;
  const tickerResults: Record<string, { windows: number; records: number; completed: boolean }> = {};

  for (const asset of assets) {
    const state = getIngestState(asset.ticker);

    // Check if already completed
    if (state?.status === 'ok' && !state.backfill_cursor) {
      console.log(`[${asset.ticker}] Already completed, skipping.`);
      tickerResults[asset.ticker] = { windows: 0, records: 0, completed: true };
      continue;
    }

    console.log(`[${asset.ticker}] Processing up to ${windowsPerTicker} windows...`);
    tickerResults[asset.ticker] = { windows: 0, records: 0, completed: false };

    // Process N windows for this ticker
    for (let i = 0; i < windowsPerTicker; i++) {
      const result = await backfillSingleAsset(asset.ticker);

      if (result.success) {
        tickerResults[asset.ticker].windows += 1;
        tickerResults[asset.ticker].records += result.recordsAdded;
        totalRecords += result.recordsAdded;
        totalWindows += 1;

        console.log(
          `  [${i + 1}/${windowsPerTicker}] ✓ ${result.recordsAdded} records, ` +
          `cursor: ${result.newCursor || 'COMPLETED'}`
        );

        if (result.completed) {
          tickerResults[asset.ticker].completed = true;
          console.log(`  [${asset.ticker}] ✓ Backfill COMPLETED!`);
          break;
        }

        // Sleep between windows
        if (i < windowsPerTicker - 1) {
          await sleep(SLEEP_BETWEEN_WINDOWS_MS);
        }
      } else {
        console.error(`  [${i + 1}/${windowsPerTicker}] ✗ Error: ${result.error}`);
        // Continue to next ticker on error
        break;
      }
    }

    // Sleep between tickers
    await sleep(SLEEP_BETWEEN_TICKERS_MS);
    console.log();
  }

  // Summary
  console.log('='.repeat(80));
  console.log('BACKFILL SUMMARY');
  console.log('='.repeat(80));
  console.log();

  console.log('Results by Ticker:');
  console.log('-'.repeat(80));
  for (const [ticker, result] of Object.entries(tickerResults)) {
    const status = result.completed ? '✓ DONE' : `→ ${result.windows} windows`;
    console.log(`${ticker.padEnd(12)} ${status.padEnd(15)} ${result.records} records`);
  }
  console.log('-'.repeat(80));
  console.log();

  const completedCount = Object.values(tickerResults).filter(r => r.completed).length;
  const incompleteCount = assets.length - completedCount;

  console.log(`Total windows processed: ${totalWindows}`);
  console.log(`Total records added: ${totalRecords}`);
  console.log(`Completed tickers: ${completedCount}/${assets.length}`);
  console.log(`Incomplete tickers: ${incompleteCount}/${assets.length}`);
  console.log();

  if (incompleteCount > 0) {
    console.log('⚠ Some tickers still need more backfilling.');
    console.log('Run this script again to continue, or use cron for automatic progress.');
  } else {
    console.log('✓ All tickers completed!');
  }

  console.log();
  console.log('='.repeat(80));
  console.log('Run "npm run check-db" to verify coverage.');
  console.log('='.repeat(80));

  process.exit(0);
}

main();
