import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DB_PATH = path.join(process.cwd(), 'data', 'prices.sqlite');

let db: Database.Database | null = null;

export function getDb(): Database.Database {
  if (!db) {
    // Ensure data directory exists
    const dataDir = path.dirname(DB_PATH);
    if (!fs.existsSync(dataDir)) {
      fs.mkdirSync(dataDir, { recursive: true });
    }

    db = new Database(DB_PATH);

    // Use DELETE mode instead of WAL to avoid SIGBUS issues
    db.pragma('journal_mode = DELETE');
    db.pragma('synchronous = NORMAL');
    db.pragma('foreign_keys = ON');
    db.pragma('temp_store = MEMORY');

    initializeSchema(db);
  }

  return db;
}

function initializeSchema(db: Database.Database) {
  // Create assets table
  db.exec(`
    CREATE TABLE IF NOT EXISTS assets (
      ticker TEXT PRIMARY KEY,
      display_symbol TEXT NOT NULL,
      name TEXT NOT NULL,
      asset_type TEXT NOT NULL CHECK(asset_type IN ('crypto', 'etf')),
      currency TEXT NOT NULL DEFAULT 'USD',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    )
  `);

  // Create price_daily table
  db.exec(`
    CREATE TABLE IF NOT EXISTS price_daily (
      ticker TEXT NOT NULL,
      date TEXT NOT NULL,
      adj_close REAL NOT NULL,
      close REAL,
      volume REAL,
      source TEXT NOT NULL DEFAULT 'yahoo',
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      PRIMARY KEY (ticker, date),
      FOREIGN KEY (ticker) REFERENCES assets(ticker) ON DELETE CASCADE
    )
  `);

  // Create ingest_state table
  db.exec(`
    CREATE TABLE IF NOT EXISTS ingest_state (
      ticker TEXT PRIMARY KEY,
      backfill_from TEXT NOT NULL DEFAULT '2015-01-01',
      backfill_cursor TEXT,
      last_daily_update TEXT,
      status TEXT NOT NULL DEFAULT 'idle' CHECK(status IN ('idle', 'backfilling', 'ok', 'error')),
      last_error TEXT,
      updated_at TEXT NOT NULL DEFAULT (datetime('now')),
      FOREIGN KEY (ticker) REFERENCES assets(ticker) ON DELETE CASCADE
    )
  `);

  // Create indices for performance
  db.exec(`
    CREATE INDEX IF NOT EXISTS idx_price_daily_ticker_date ON price_daily(ticker, date);
    CREATE INDEX IF NOT EXISTS idx_ingest_state_status ON ingest_state(status);
  `);

  // Insert initial assets if not exists
  const insertAsset = db.prepare(`
    INSERT OR IGNORE INTO assets (ticker, display_symbol, name, asset_type, currency)
    VALUES (?, ?, ?, ?, ?)
  `);

  const insertIngestState = db.prepare(`
    INSERT OR IGNORE INTO ingest_state (ticker, backfill_from, status)
    VALUES (?, '2015-01-01', 'idle')
  `);

  const assets = [
    { ticker: 'BTC-USD', display_symbol: 'BTC', name: 'Bitcoin', asset_type: 'crypto', currency: 'USD' },
    { ticker: 'ETH-USD', display_symbol: 'ETH', name: 'Ethereum', asset_type: 'crypto', currency: 'USD' },
    { ticker: 'SPY', display_symbol: 'SPY', name: 'SPDR S&P 500 ETF', asset_type: 'etf', currency: 'USD' },
    { ticker: 'QQQ', display_symbol: 'QQQ', name: 'Invesco QQQ Trust', asset_type: 'etf', currency: 'USD' },
    { ticker: 'GLD', display_symbol: 'GLD', name: 'SPDR Gold Trust', asset_type: 'etf', currency: 'USD' },
    { ticker: 'BND', display_symbol: 'BND', name: 'Vanguard Total Bond Market ETF', asset_type: 'etf', currency: 'USD' },
  ];

  const insertMany = db.transaction((assets: any[]) => {
    for (const asset of assets) {
      insertAsset.run(asset.ticker, asset.display_symbol, asset.name, asset.asset_type, asset.currency);
      insertIngestState.run(asset.ticker);
    }
  });

  insertMany(assets);
}

export function closeDb() {
  if (db) {
    db.close();
    db = null;
  }
}
