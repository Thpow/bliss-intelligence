CREATE TABLE IF NOT EXISTS schema_migrations (
  version TEXT PRIMARY KEY,
  applied_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE centers (
  id TEXT PRIMARY KEY,
  name TEXT NOT NULL CHECK(length(trim(name)) > 0),
  source TEXT NOT NULL CHECK(length(trim(source)) > 0),
  source_ref TEXT NOT NULL CHECK(length(trim(source_ref)) > 0),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE accounts (
  id TEXT PRIMARY KEY,
  center_id TEXT NOT NULL REFERENCES centers(id),
  mode TEXT NOT NULL CHECK(mode IN ('paper','live')),
  source TEXT NOT NULL CHECK(length(trim(source)) > 0),
  source_ref TEXT NOT NULL CHECK(length(trim(source_ref)) > 0),
  broker TEXT NOT NULL CHECK(length(trim(broker)) > 0),
  name TEXT NOT NULL CHECK(length(trim(name)) > 0),
  currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency GLOB '[A-Z][A-Z][A-Z]'),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  UNIQUE(center_id, mode, broker, name)
);

CREATE TABLE orders (
  id TEXT PRIMARY KEY,
  center_id TEXT NOT NULL REFERENCES centers(id),
  mode TEXT NOT NULL CHECK(mode IN ('paper','live')),
  source TEXT NOT NULL CHECK(length(trim(source)) > 0),
  source_ref TEXT NOT NULL CHECK(length(trim(source_ref)) > 0),
  account_id TEXT REFERENCES accounts(id),
  broker TEXT NOT NULL,
  symbol TEXT NOT NULL,
  side TEXT NOT NULL CHECK(side IN ('buy','sell')),
  quantity REAL NOT NULL CHECK(quantity > 0),
  order_type TEXT NOT NULL CHECK(order_type IN ('market','limit')),
  limit_price REAL CHECK(limit_price IS NULL OR limit_price > 0),
  status TEXT NOT NULL CHECK(status IN ('staged','queued','unconfirmed','confirmed','partially_filled','filled','cancelled','rejected','failed')),
  theory_id TEXT,
  placed_at TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  raw_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE fills (
  id TEXT PRIMARY KEY,
  center_id TEXT NOT NULL REFERENCES centers(id),
  mode TEXT NOT NULL CHECK(mode IN ('paper','live')),
  source TEXT NOT NULL CHECK(length(trim(source)) > 0),
  source_ref TEXT NOT NULL CHECK(length(trim(source_ref)) > 0),
  order_id TEXT NOT NULL REFERENCES orders(id),
  price REAL NOT NULL CHECK(price > 0),
  quantity REAL NOT NULL CHECK(quantity > 0),
  fee REAL NOT NULL DEFAULT 0 CHECK(fee >= 0),
  filled_at TEXT NOT NULL,
  raw_json TEXT NOT NULL DEFAULT '{}'
);

CREATE TABLE positions (
  id TEXT PRIMARY KEY,
  center_id TEXT NOT NULL REFERENCES centers(id),
  mode TEXT NOT NULL CHECK(mode IN ('paper','live')),
  source TEXT NOT NULL CHECK(length(trim(source)) > 0),
  source_ref TEXT NOT NULL CHECK(length(trim(source_ref)) > 0),
  account_id TEXT REFERENCES accounts(id),
  symbol TEXT NOT NULL,
  quantity REAL NOT NULL,
  average_price REAL NOT NULL CHECK(average_price >= 0),
  updated_at TEXT NOT NULL,
  raw_json TEXT NOT NULL DEFAULT '{}',
  UNIQUE(center_id, mode, account_id, symbol)
);

CREATE TABLE cashflows (
  id TEXT PRIMARY KEY,
  center_id TEXT NOT NULL REFERENCES centers(id),
  mode TEXT NOT NULL CHECK(mode IN ('paper','live')),
  source TEXT NOT NULL CHECK(length(trim(source)) > 0),
  source_ref TEXT NOT NULL CHECK(length(trim(source_ref)) > 0),
  account_id TEXT REFERENCES accounts(id),
  amount REAL NOT NULL,
  currency TEXT NOT NULL DEFAULT 'USD' CHECK(currency GLOB '[A-Z][A-Z][A-Z]'),
  kind TEXT NOT NULL CHECK(kind IN ('deposit','withdrawal','fee','rebate','pnl','transfer')),
  occurred_at TEXT NOT NULL,
  raw_json TEXT NOT NULL DEFAULT '{}'
);

CREATE INDEX orders_center_mode_idx ON orders(center_id, mode, placed_at);
CREATE INDEX fills_order_idx ON fills(order_id);
CREATE INDEX positions_center_mode_idx ON positions(center_id, mode, symbol);
CREATE INDEX cashflows_center_mode_idx ON cashflows(center_id, mode, occurred_at);
