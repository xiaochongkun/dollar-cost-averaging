#!/usr/bin/env node

/**
 * Backfill script to fetch historical price data from Yahoo Finance
 *
 * Usage:
 *   npm run backfill           - Backfill all assets (one window)
 *   npm run backfill <ticker>  - Backfill specific ticker (one window)
 *
 * This script fetches data in 60-day windows to respect rate limits.
 * Run it multiple times to gradually fill the entire historical range.
 */

import { backfillAllAssets, backfillSingleAsset } from '../src/lib/ingest/backfill';

async function main() {
  const args = process.argv.slice(2);
  const ticker = args[0];

  console.log('='.repeat(60));
  console.log('DCA Backfill Script');
  console.log('='.repeat(60));
  console.log();

  try {
    let results;

    if (ticker) {
      console.log(`Starting backfill for: ${ticker}`);
      console.log();
      const result = await backfillSingleAsset(ticker);
      results = [result];
    } else {
      console.log('Starting backfill for all assets');
      console.log();
      results = await backfillAllAssets();
    }

    console.log();
    console.log('='.repeat(60));
    console.log('Backfill Summary');
    console.log('='.repeat(60));

    for (const result of results) {
      const status = result.success ? '✓' : '✗';
      console.log(`${status} ${result.ticker}: ${result.recordsAdded} records`);
      if (result.completed) {
        console.log(`  → Backfill completed!`);
      } else if (result.newCursor) {
        console.log(`  → Next cursor: ${result.newCursor}`);
      }
      if (result.error) {
        console.log(`  → Error: ${result.error}`);
      }
    }

    console.log();
    const totalRecords = results.reduce((sum, r) => sum + r.recordsAdded, 0);
    const succeeded = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;

    console.log(`Total: ${succeeded} succeeded, ${failed} failed, ${totalRecords} records added`);
    console.log();

    const incomplete = results.filter(r => r.success && !r.completed);
    if (incomplete.length > 0) {
      console.log('Note: Some assets still need more backfilling. Run this script again to continue.');
      console.log();
    }

    process.exit(failed > 0 ? 1 : 0);
  } catch (error) {
    console.error('Fatal error:', error);
    process.exit(1);
  }
}

main();
