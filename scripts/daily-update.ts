#!/usr/bin/env node

/**
 * Daily update script to fetch recent price data from Yahoo Finance
 *
 * Usage:
 *   npm run daily-update
 *
 * This script fetches the last 10 days of data for all assets.
 * Intended to be run daily via cron.
 */

import { dailyUpdateAll } from '../src/lib/ingest/backfill';

async function main() {
  console.log('='.repeat(60));
  console.log('DCA Daily Update Script');
  console.log('='.repeat(60));
  console.log(`Run at: ${new Date().toISOString()}`);
  console.log();

  try {
    const results = await dailyUpdateAll();

    console.log();
    console.log('='.repeat(60));
    console.log('Daily Update Summary');
    console.log('='.repeat(60));

    for (const result of results) {
      const status = result.success ? '✓' : '✗';
      console.log(`${status} ${result.ticker}: ${result.recordsAdded} records`);
      if (result.error) {
        console.log(`  → Error: ${result.error}`);
      }
    }

    console.log();
    const totalRecords = results.reduce((sum, r) => sum + r.recordsAdded, 0);
    const succeeded = results.filter(r => r.success).length;
    const failed = results.filter(r => !r.success).length;

    console.log(`Total: ${succeeded} succeeded, ${failed} failed, ${totalRecords} records updated`);
    console.log();

    process.exit(failed > 0 ? 1 : 0);
  } catch (error) {
    console.error('Fatal error:', error);
    process.exit(1);
  }
}

main();
