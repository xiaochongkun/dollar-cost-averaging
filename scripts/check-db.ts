#!/usr/bin/env node

/**
 * Database coverage checker
 *
 * Usage: npm run check-db
 */

import Database from 'better-sqlite3';
import path from 'path';

const DB_PATH = path.join(process.cwd(), 'data', 'prices.sqlite');

function main() {
  const db = new Database(DB_PATH, { readonly: true });

  console.log('='.repeat(80));
  console.log('DATABASE COVERAGE REPORT');
  console.log('='.repeat(80));
  console.log();

  // Get all assets
  const assets = db.prepare('SELECT ticker, display_symbol, name FROM assets ORDER BY ticker').all() as any[];

  console.log(`Total assets: ${assets.length}`);
  console.log();

  // Check coverage for each ticker
  console.log('Coverage by Ticker:');
  console.log('-'.repeat(80));
  console.log('Ticker'.padEnd(12), 'Records'.padEnd(10), 'Start Date'.padEnd(12), 'End Date'.padEnd(12), '2025 Coverage');
  console.log('-'.repeat(80));

  const today = new Date().toISOString().split('T')[0];
  const target2025Start = '2025-01-01';

  for (const asset of assets) {
    const stats = db.prepare(`
      SELECT
        COUNT(*) as count,
        MIN(date) as min_date,
        MAX(date) as max_date
      FROM price_daily
      WHERE ticker = ?
    `).get(asset.ticker) as any;

    const count2025 = db.prepare(`
      SELECT COUNT(*) as count
      FROM price_daily
      WHERE ticker = ? AND date >= ? AND date <= ?
    `).get(asset.ticker, target2025Start, today) as any;

    const countStr = stats.count.toString().padEnd(10);
    const startStr = (stats.min_date || 'N/A').padEnd(12);
    const endStr = (stats.max_date || 'N/A').padEnd(12);
    const coverage2025 = count2025.count > 0
      ? `✓ ${count2025.count} records`
      : '✗ NO DATA';

    console.log(
      asset.ticker.padEnd(12),
      countStr,
      startStr,
      endStr,
      coverage2025
    );
  }

  console.log('-'.repeat(80));
  console.log();

  // Summary for 2025
  console.log('2025 Coverage Summary:');
  console.log('-'.repeat(80));
  const missingTickers = [];
  const completeTickers = [];

  for (const asset of assets) {
    const count2025 = db.prepare(`
      SELECT COUNT(*) as count
      FROM price_daily
      WHERE ticker = ? AND date >= ? AND date <= ?
    `).get(asset.ticker, target2025Start, today) as any;

    if (count2025.count === 0) {
      missingTickers.push(asset.ticker);
    } else {
      completeTickers.push(`${asset.ticker} (${count2025.count} records)`);
    }
  }

  if (completeTickers.length > 0) {
    console.log(`✓ Has 2025 data: ${completeTickers.join(', ')}`);
  }
  if (missingTickers.length > 0) {
    console.log(`✗ Missing 2025 data: ${missingTickers.join(', ')}`);
  }

  console.log();
  console.log(`Target range: ${target2025Start} -> ${today}`);
  console.log('='.repeat(80));

  db.close();
}

main();
