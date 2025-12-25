#!/usr/bin/env tsx
/**
 * Cron-friendly daily update script
 * Fetches recent 10 days of data with retry logic
 * Usage: npm run cron:daily >> /tmp/dca-daily.log 2>&1
 */

import { dailyUpdate } from './daily-update';

const MAX_RETRIES = 3;
const RETRY_DELAYS = [2000, 5000, 10000]; // Exponential backoff: 2s, 5s, 10s

async function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

async function runWithRetry() {
  const startTime = Date.now();
  console.log(`[${new Date().toISOString()}] Starting daily update`);

  for (let attempt = 1; attempt <= MAX_RETRIES; attempt++) {
    try {
      console.log(`[${new Date().toISOString()}] Attempt ${attempt}/${MAX_RETRIES}`);

      await dailyUpdate();

      const duration = ((Date.now() - startTime) / 1000).toFixed(1);
      console.log(`[${new Date().toISOString()}] ✓ Daily update completed successfully in ${duration}s`);
      return;
    } catch (error) {
      const duration = ((Date.now() - startTime) / 1000).toFixed(1);
      console.error(`[${new Date().toISOString()}] ✗ Attempt ${attempt} failed after ${duration}s:`, error instanceof Error ? error.message : error);

      if (attempt < MAX_RETRIES) {
        const delay = RETRY_DELAYS[attempt - 1];
        console.log(`[${new Date().toISOString()}] Retrying in ${delay}ms...`);
        await sleep(delay);
      } else {
        console.error(`[${new Date().toISOString()}] ✗ All ${MAX_RETRIES} attempts failed`);
        process.exit(1);
      }
    }
  }
}

runWithRetry();
