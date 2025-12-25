#!/usr/bin/env tsx
/**
 * Cron-friendly slow backfill script
 * Processes 1-2 windows per ticker, serially
 * Safe for hourly cron execution, prevents SQLite corruption
 * Usage: npm run cron:backfill >> /tmp/dca-backfill.log 2>&1
 */

import Database from 'better-sqlite3';
import { backfillSingleWindow } from '../src/lib/ingest/backfill';

const DB_PATH = './data/prices.sqlite';
const WINDOWS_PER_TICKER = 1; // Process 1 window per ticker per run
const SLEEP_BETWEEN_TICKERS = 2000; // 2s delay between tickers

interface IngestState {
  ticker: string;
  status: string;
  backfill_cursor: string | null;
}

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function main() {
  const startTime = Date.now();
  console.log(`[${new Date().toISOString()}] Starting slow backfill (${WINDOWS_PER_TICKER} window per ticker)`);

  const db = new Database(DB_PATH);

  try {
    // Get all tickers with pending backfill
    const states = db
      .prepare<unknown[], IngestState>(
        'SELECT ticker, status, backfill_cursor FROM ingest_state WHERE backfill_cursor IS NOT NULL ORDER BY ticker'
      )
      .all();

    if (states.length === 0) {
      console.log(`[${new Date().toISOString()}] ✓ No tickers need backfill, all done!`);
      db.close();
      return;
    }

    console.log(`[${new Date().toISOString()}] Found ${states.length} tickers with pending backfill`);

    let successCount = 0;
    let failCount = 0;

    // Process tickers serially (NEVER parallel to avoid SQLite corruption)
    for (const state of states) {
      try {
        console.log(`[${new Date().toISOString()}] Processing ${state.ticker} (cursor: ${state.backfill_cursor})`);

        // Process only 1 window for this ticker
        for (let i = 0; i < WINDOWS_PER_TICKER; i++) {
          const processed = await backfillSingleWindow(state.ticker);
          if (!processed) {
            console.log(`[${new Date().toISOString()}] ${state.ticker}: backfill complete`);
            break;
          }
          console.log(`[${new Date().toISOString()}] ${state.ticker}: window ${i + 1} processed`);
        }

        successCount++;
        console.log(`[${new Date().toISOString()}] ✓ ${state.ticker} completed`);

        // Sleep between tickers to be gentle on Yahoo Finance API
        if (state !== states[states.length - 1]) {
          await sleep(SLEEP_BETWEEN_TICKERS);
        }
      } catch (error) {
        failCount++;
        console.error(
          `[${new Date().toISOString()}] ✗ ${state.ticker} failed:`,
          error instanceof Error ? error.message : error
        );
        // Continue with next ticker instead of aborting
      }
    }

    const duration = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(
      `[${new Date().toISOString()}] Backfill completed in ${duration}s: ` +
        `${successCount} succeeded, ${failCount} failed`
    );
  } catch (error) {
    console.error(`[${new Date().toISOString()}] ✗ Fatal error:`, error instanceof Error ? error.message : error);
    db.close();
    process.exit(1);
  }

  db.close();
}

main();
