// Exports the notebook to one .sqlite file, images included, and imports such a file.
(function (App) {
  'use strict';

  const SQLITE_HEADER = 'SQLite format 3\0';
  const IMAGE_TABLE = 'backup_images';
  const NOT_A_BACKUP = 'This file is not a Stock Notebook backup.';

  /** Columns a backup must have after migration. The queries fail when one is missing. */
  const REQUIRED_CONTENT = [
    `SELECT id, ticker, company_name, direction, entry_date, entry_price, stop_loss, take_profit,
            quantity, entry_reason, exit_date, exit_price, created_at, updated_at FROM trades LIMIT 1`,
    'SELECT id, trade_id, mime_type, width, height FROM trade_images LIMIT 1',
    'SELECT id, trade_id, provider, model, verdict, content, created_at FROM reviews LIMIT 1',
    'SELECT key, value FROM settings LIMIT 1',
    `SELECT id, mime_type, data FROM ${IMAGE_TABLE} LIMIT 1`,
  ];

  /** Copies every chart image into an extra table of the exported file. */
  async function addImages(copy) {
    copy.run(`CREATE TABLE ${IMAGE_TABLE} (id TEXT PRIMARY KEY, mime_type TEXT NOT NULL, data BLOB NOT NULL)`);
    const rows = App.database.queryOn(copy, 'SELECT id FROM trade_images');
    for (const { id } of rows) {
      const blob = await App.images.get(id);
      if (!blob) continue;
      const bytes = new Uint8Array(await blob.arrayBuffer());
      copy.run(`INSERT INTO ${IMAGE_TABLE} VALUES (?, ?, ?)`, [id, blob.type, bytes]);
    }
  }

  /** Resolves to the backup as a Blob, without API keys. */
  async function createBackup() {
    const copy = App.database.connect(App.database.exportBytes());
    try {
      App.settings.removeApiKeysFrom(copy);
      App.settings.markBackedUp(copy, new Date().toISOString());
      await addImages(copy);
      // Deleted text can stay in unused parts of a SQLite file. VACUUM rebuilds the file without it.
      copy.run('VACUUM');
      return new Blob([copy.export()], { type: 'application/vnd.sqlite3' });
    } finally {
      copy.close();
    }
  }

  /** Records that the backup was handed to the browser. */
  function recordBackup() {
    return App.database.write((db) => App.settings.markBackedUp(db, new Date().toISOString()));
  }

  /** Opens bytes as a backup, or throws when they are something else or damaged. */
  function openBackup(bytes) {
    const header = String.fromCharCode(...bytes.slice(0, SQLITE_HEADER.length));
    if (header !== SQLITE_HEADER) throw new Error(NOT_A_BACKUP);
    const copy = App.database.connect(bytes);
    try {
      checkBackup(copy);
      return copy;
    } catch (error) {
      copy.close();
      throw error;
    }
  }

  /** Checks a backup's contents and brings its schema up to date. */
  function checkBackup(copy) {
    let version = 0;
    try {
      const [{ integrity_check: integrity }] = App.database.queryOn(copy, 'PRAGMA integrity_check');
      if (integrity !== 'ok') throw new Error(integrity);
      version = App.migrations.readVersion(copy);
    } catch (error) {
      throw new Error('This backup file is damaged and cannot be read.', { cause: error });
    }
    if (version === 0) throw new Error(NOT_A_BACKUP);
    App.migrations.migrate(copy);
    // Our schema has no triggers or views, so their presence means the file was altered.
    const extras = App.database.queryOn(copy, "SELECT name FROM sqlite_master WHERE type IN ('trigger', 'view')");
    if (extras.length) throw new Error(NOT_A_BACKUP);
    try {
      REQUIRED_CONTENT.forEach((sql) => App.database.queryOn(copy, sql));
    } catch (error) {
      throw new Error(NOT_A_BACKUP, { cause: error });
    }
  }

  /**
   * Reads a backup file without changing anything yet.
   * Resolves to { tradeCount, restore, discard }; call exactly one of the two functions.
   */
  async function readBackup(file) {
    const copy = openBackup(new Uint8Array(await file.arrayBuffer()));
    const [{ count }] = App.database.queryOn(copy, 'SELECT COUNT(*) AS count FROM trades');
    return { tradeCount: count, restore: () => restore(copy), discard: () => copy.close() };
  }

  /** Replaces all current data with a backup, keeping the current API keys. */
  async function restore(copy) {
    try {
      const images = App.database.queryOn(copy, `SELECT id, mime_type, data FROM ${IMAGE_TABLE}`);
      copy.run(`DROP TABLE ${IMAGE_TABLE}`);
      App.settings.copyApiKeysTo(copy);
      copy.run('VACUUM');
      await App.database.replaceWith(copy.export(), [
        App.images.clearOperation(),
        ...images.map((row) => App.images.putOperation(row.id, new Blob([row.data], { type: row.mime_type }))),
      ]);
    } finally {
      copy.close();
    }
  }

  App.backup = { createBackup, recordBackup, readBackup };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
