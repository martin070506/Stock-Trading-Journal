// Reads and writes the key/value settings table, including API keys.
(function (App) {
  'use strict';

  const API_KEY_PREFIX = 'api_key_';
  const CHANGES_KEY = 'changes_since_backup';
  const LAST_BACKUP_KEY = 'last_backup_at';

  const UPSERT = 'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value';

  /** Returns a setting as text, or null when it has never been set. */
  function get(key) {
    const rows = App.database.query('SELECT value FROM settings WHERE key = ?', [key]);
    return rows.length ? rows[0].value : null;
  }

  /** Saves one setting. */
  function set(key, value) {
    return App.database.write((db) => db.run(UPSERT, [key, String(value)]));
  }

  /** Deletes one setting. */
  function remove(key) {
    return App.database.write((db) => db.run('DELETE FROM settings WHERE key = ?', [key]));
  }

  /** Returns the setting name that holds a provider's API key. */
  function apiKeyName(providerId) {
    return API_KEY_PREFIX + providerId;
  }

  /** Copies every API key from the app's database into another connection, replacing its keys. */
  function copyApiKeysTo(connection) {
    removeApiKeysFrom(connection);
    App.database
      .query('SELECT key, value FROM settings')
      .filter((row) => row.key.startsWith(API_KEY_PREFIX))
      .forEach((row) => connection.run(UPSERT, [row.key, row.value]));
  }

  /** Deletes every API key from a connection. */
  function removeApiKeysFrom(connection) {
    connection.run('DELETE FROM settings WHERE substr(key, 1, ?) = ?', [API_KEY_PREFIX.length, API_KEY_PREFIX]);
  }

  /** Counts one change towards the backup reminder. Call it inside a write. */
  function countChange(db) {
    db.run(
      `INSERT INTO settings (key, value) VALUES (?, '1')
       ON CONFLICT(key) DO UPDATE SET value = CAST(value AS INTEGER) + 1`,
      [CHANGES_KEY],
    );
  }

  /** Records a finished backup in a connection and resets the change counter. */
  function markBackedUp(connection, timestamp) {
    connection.run(UPSERT, [LAST_BACKUP_KEY, timestamp]);
    connection.run(UPSERT, [CHANGES_KEY, '0']);
  }

  /** Returns { lastBackupAt, changes } for the reminder and the Settings view. */
  function backupStatus() {
    return { lastBackupAt: get(LAST_BACKUP_KEY), changes: Number(get(CHANGES_KEY) || 0) };
  }

  App.settings = {
    get, set, remove, apiKeyName, copyApiKeysTo, removeApiKeysFrom, countChange, markBackedUp, backupStatus,
  };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
