// Ordered schema migrations. The database's user_version counts how many have run.
// Never edit a migration that has shipped: add a new one at the end instead.
(function (App) {
  'use strict';

  const MIGRATIONS = [
    `
    CREATE TABLE trades (
      id           INTEGER PRIMARY KEY,
      ticker       TEXT NOT NULL,
      company_name TEXT,
      direction    TEXT NOT NULL CHECK (direction IN ('long', 'short')),
      entry_date   TEXT NOT NULL,            -- YYYY-MM-DD, the user's local date
      entry_price  REAL NOT NULL CHECK (entry_price > 0),
      stop_loss    REAL NOT NULL CHECK (stop_loss > 0),
      take_profit  REAL CHECK (take_profit > 0),
      quantity     REAL CHECK (quantity > 0),
      entry_reason TEXT NOT NULL,
      exit_date    TEXT,
      exit_price   REAL CHECK (exit_price > 0),
      created_at   TEXT NOT NULL,
      updated_at   TEXT NOT NULL,
      CHECK ((exit_date IS NULL) = (exit_price IS NULL))
    );

    CREATE TABLE trade_images (
      id         TEXT PRIMARY KEY,           -- same key as the IndexedDB blob
      trade_id   INTEGER NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
      mime_type  TEXT NOT NULL,
      width      INTEGER NOT NULL,
      height     INTEGER NOT NULL
    );

    CREATE TABLE reviews (
      id         INTEGER PRIMARY KEY,
      trade_id   INTEGER NOT NULL REFERENCES trades(id) ON DELETE CASCADE,
      provider   TEXT NOT NULL,
      model      TEXT NOT NULL,
      verdict    TEXT NOT NULL,
      content    TEXT NOT NULL,              -- the validated JSON for this trade
      created_at TEXT NOT NULL
    );

    CREATE TABLE settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
    `,
  ];

  /** Returns the schema version stored in a SQLite connection. 0 means empty. */
  function readVersion(db) {
    return db.exec('PRAGMA user_version')[0].values[0][0];
  }

  /**
   * Brings a connection up to the newest schema. Returns true if anything changed.
   * Throws when the data comes from a newer version of the app.
   */
  function migrate(db) {
    const version = readVersion(db);
    if (version > MIGRATIONS.length) {
      throw new Error('This data was saved by a newer version of Stock Notebook. Download the latest version to open it.');
    }
    for (let index = version; index < MIGRATIONS.length; index += 1) {
      // PRAGMA does not accept bound parameters. The value is our own loop counter.
      db.exec(`BEGIN; ${MIGRATIONS[index]} PRAGMA user_version = ${index + 1}; COMMIT;`);
    }
    return version < MIGRATIONS.length;
  }

  App.migrations = { migrate, readVersion };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
