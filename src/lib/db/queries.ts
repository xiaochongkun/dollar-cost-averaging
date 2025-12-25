import { getDb } from './connection';

export interface Asset {
  ticker: string;
  display_symbol: string;
  name: string;
  asset_type: 'crypto' | 'etf';
  currency: string;
  created_at: string;
}

export interface PriceRecord {
  ticker: string;
  date: string;
  adj_close: number;
  close?: number;
  volume?: number;
  source: string;
  updated_at: string;
}

export interface IngestState {
  ticker: string;
  backfill_from: string;
  backfill_cursor: string | null;
  last_daily_update: string | null;
  status: 'idle' | 'backfilling' | 'ok' | 'error';
  last_error: string | null;
  updated_at: string;
}

export function getAllAssets(): Asset[] {
  const db = getDb();
  const stmt = db.prepare('SELECT * FROM assets ORDER BY ticker');
  return stmt.all() as Asset[];
}

export function getAssetByTicker(ticker: string): Asset | undefined {
  const db = getDb();
  const stmt = db.prepare('SELECT * FROM assets WHERE ticker = ?');
  return stmt.get(ticker) as Asset | undefined;
}

export function getPrices(ticker: string, startDate: string, endDate: string): PriceRecord[] {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT * FROM price_daily
    WHERE ticker = ? AND date >= ? AND date <= ?
    ORDER BY date ASC
  `);
  return stmt.all(ticker, startDate, endDate) as PriceRecord[];
}

export function getAvailableDateRange(ticker: string): { min: string | null; max: string | null } {
  const db = getDb();
  const stmt = db.prepare(`
    SELECT MIN(date) as min, MAX(date) as max
    FROM price_daily
    WHERE ticker = ?
  `);
  return stmt.get(ticker) as { min: string | null; max: string | null };
}

export function upsertPrices(prices: Omit<PriceRecord, 'updated_at'>[]): void {
  const db = getDb();
  const stmt = db.prepare(`
    INSERT INTO price_daily (ticker, date, adj_close, close, volume, source, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(ticker, date) DO UPDATE SET
      adj_close = excluded.adj_close,
      close = excluded.close,
      volume = excluded.volume,
      source = excluded.source,
      updated_at = datetime('now')
  `);

  const insertMany = db.transaction((prices: Omit<PriceRecord, 'updated_at'>[]) => {
    for (const price of prices) {
      stmt.run(price.ticker, price.date, price.adj_close, price.close, price.volume, price.source);
    }
  });

  insertMany(prices);
}

export function getIngestState(ticker: string): IngestState | undefined {
  const db = getDb();
  const stmt = db.prepare('SELECT * FROM ingest_state WHERE ticker = ?');
  return stmt.get(ticker) as IngestState | undefined;
}

export function updateIngestState(
  ticker: string,
  updates: Partial<Omit<IngestState, 'ticker' | 'backfill_from' | 'created_at'>>
): void {
  const db = getDb();

  const fields: string[] = [];
  const values: any[] = [];

  if (updates.backfill_cursor !== undefined) {
    fields.push('backfill_cursor = ?');
    values.push(updates.backfill_cursor);
  }
  if (updates.last_daily_update !== undefined) {
    fields.push('last_daily_update = ?');
    values.push(updates.last_daily_update);
  }
  if (updates.status !== undefined) {
    fields.push('status = ?');
    values.push(updates.status);
  }
  if (updates.last_error !== undefined) {
    fields.push('last_error = ?');
    values.push(updates.last_error);
  }

  fields.push("updated_at = datetime('now')");
  values.push(ticker);

  const sql = `UPDATE ingest_state SET ${fields.join(', ')} WHERE ticker = ?`;
  const stmt = db.prepare(sql);
  stmt.run(...values);
}
