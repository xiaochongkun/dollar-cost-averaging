#!/usr/bin/env tsx
/**
 * Database summary script
 * Outputs quick statistics about price data coverage
 * Usage: npm run db:summary
 */

import Database from 'better-sqlite3';

const DB_PATH = './data/prices.sqlite';

interface PriceSummary {
  ticker: string;
  count: number;
  min_date: string | null;
  max_date: string | null;
}

interface IngestState {
  ticker: string;
  status: string;
  backfill_cursor: string | null;
  last_daily_update: string | null;
}

function main() {
  const db = new Database(DB_PATH, { readonly: true });

  console.log('\n=== Dollar-Cost Averaging Database Summary ===\n');

  // Price data summary
  console.log('📊 Price Data Coverage:');
  console.log('─'.repeat(80));

  const priceSummary = db
    .prepare<unknown[], PriceSummary>(
      `
    SELECT
      ticker,
      COUNT(*) as count,
      MIN(date) as min_date,
      MAX(date) as max_date
    FROM price_daily
    GROUP BY ticker
    ORDER BY ticker
  `
    )
    .all();

  if (priceSummary.length === 0) {
    console.log('⚠️  No price data found in database');
  } else {
    console.table(
      priceSummary.map(row => ({
        Ticker: row.ticker,
        Records: row.count.toLocaleString(),
        'Start Date': row.min_date || 'N/A',
        'End Date': row.max_date || 'N/A',
      }))
    );
  }

  // Ingest state summary
  console.log('\n📈 Ingest State:');
  console.log('─'.repeat(80));

  const ingestState = db
    .prepare<unknown[], IngestState>(
      `
    SELECT
      ticker,
      status,
      backfill_cursor,
      last_daily_update
    FROM ingest_state
    ORDER BY ticker
  `
    )
    .all();

  if (ingestState.length === 0) {
    console.log('⚠️  No ingest state found');
  } else {
    console.table(
      ingestState.map(row => ({
        Ticker: row.ticker,
        Status: row.status,
        'Backfill Cursor': row.backfill_cursor || '✓ Complete',
        'Last Daily Update': row.last_daily_update || 'N/A',
      }))
    );
  }

  // Overall stats
  console.log('\n📋 Overall Statistics:');
  console.log('─'.repeat(80));

  const totalRecords = priceSummary.reduce((sum, row) => sum + row.count, 0);
  const completedBackfills = ingestState.filter(row => row.backfill_cursor === null).length;
  const pendingBackfills = ingestState.filter(row => row.backfill_cursor !== null).length;

  console.log(`Total Records: ${totalRecords.toLocaleString()}`);
  console.log(`Total Tickers: ${priceSummary.length}`);
  console.log(`Completed Backfills: ${completedBackfills}/${ingestState.length}`);
  console.log(`Pending Backfills: ${pendingBackfills}/${ingestState.length}`);

  if (pendingBackfills > 0) {
    console.log('\n⚠️  Historical backfill in progress. Run `npm run cron:backfill` to continue.');
  } else {
    console.log('\n✅ All historical data backfilled!');
  }

  console.log('\n' + '='.repeat(80) + '\n');

  db.close();
}

main();
