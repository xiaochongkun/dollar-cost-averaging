#!/usr/bin/env node

/**
 * Database repair script
 * Attempts to recover data from a corrupt database
 */

import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DB_PATH = path.join(process.cwd(), 'data', 'prices.sqlite');
const BACKUP_PATH = path.join(process.cwd(), 'data', 'prices.sqlite.backup');
const RECOVERED_PATH = path.join(process.cwd(), 'data', 'prices.sqlite.recovered');

async function main() {
  console.log('='.repeat(80));
  console.log('DATABASE REPAIR');
  console.log('='.repeat(80));
  console.log();

  // Delete the corrupt database
  if (fs.existsSync(DB_PATH)) {
    console.log('Removing corrupt database...');
    fs.unlinkSync(DB_PATH);
  }

  // Import connection which will recreate the database
  console.log('Creating new database with schema...');
  const { getDb } = await import('../src/lib/db/connection');
  const newDb = getDb();
  console.log('✓ New database created');
  console.log();

  // Try to recover data from backup
  if (fs.existsSync(BACKUP_PATH)) {
    console.log('Attempting to recover data from backup...');

    try {
      // Open backup in read-only mode with recovery flags
      const backupDb = new Database(BACKUP_PATH, {
        readonly: true,
        fileMustExist: true,
      });

      // Try to recover assets
      try {
        const assets = backupDb.prepare('SELECT * FROM assets').all();
        console.log(`Recovering ${assets.length} assets...`);

        const insertAsset = newDb.prepare(`
          INSERT OR REPLACE INTO assets (ticker, display_symbol, name, asset_type, currency, created_at)
          VALUES (?, ?, ?, ?, ?, ?)
        `);

        for (const asset of assets as any[]) {
          insertAsset.run(
            asset.ticker,
            asset.display_symbol,
            asset.name,
            asset.asset_type,
            asset.currency,
            asset.created_at
          );
        }
        console.log(`✓ Recovered ${assets.length} assets`);
      } catch (error: any) {
        console.error('✗ Failed to recover assets:', error.message);
      }

      // Try to recover price_daily
      try {
        const prices = backupDb.prepare('SELECT * FROM price_daily ORDER BY ticker, date').all();
        console.log(`Recovering ${prices.length} price records...`);

        const insertPrice = newDb.prepare(`
          INSERT OR REPLACE INTO price_daily (ticker, date, adj_close, close, volume, source, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `);

        const transaction = newDb.transaction((prices: any[]) => {
          for (const price of prices) {
            insertPrice.run(
              price.ticker,
              price.date,
              price.adj_close,
              price.close,
              price.volume,
              price.source,
              price.updated_at
            );
          }
        });

        transaction(prices);
        console.log(`✓ Recovered ${prices.length} price records`);
      } catch (error: any) {
        console.error('✗ Failed to recover prices:', error.message);
      }

      // Try to recover ingest_state
      try {
        const states = backupDb.prepare('SELECT * FROM ingest_state').all();
        console.log(`Recovering ${states.length} ingest states...`);

        const insertState = newDb.prepare(`
          INSERT OR REPLACE INTO ingest_state (ticker, backfill_from, backfill_cursor, last_daily_update, status, last_error, updated_at)
          VALUES (?, ?, ?, ?, ?, ?, ?)
        `);

        for (const state of states as any[]) {
          insertState.run(
            state.ticker,
            state.backfill_from,
            state.backfill_cursor,
            state.last_daily_update,
            state.status,
            state.last_error,
            state.updated_at
          );
        }
        console.log(`✓ Recovered ${states.length} ingest states`);
      } catch (error: any) {
        console.error('✗ Failed to recover ingest states:', error.message);
      }

      backupDb.close();
    } catch (error: any) {
      console.error('Failed to open backup:', error.message);
      console.log('Starting fresh...');
    }
  }

  newDb.close();

  console.log();
  console.log('='.repeat(80));
  console.log('REPAIR COMPLETE');
  console.log('='.repeat(80));
  console.log();
  console.log('Run "npm run check-db" to verify the repaired database.');
}

main().catch(console.error);
