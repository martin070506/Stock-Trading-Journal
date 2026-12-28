// Owns the in-memory SQLite database and saves it to IndexedDB after every write.
(function (App) {
  'use strict';

  const FILE_KEY = 'main';

  let engine = null;
  let db = null;
  let savedBytes = null;
  let pendingWrite = Promise.resolve();

  /** Opens a SQLite connection from bytes, or an empty one when there are none. */
  function connect(bytes) {
    const connection = new engine.Database(bytes);
    connection.run('PRAGMA foreign_keys = ON');
    return connection;
  }

  /** Returns the database file as bytes. */
  function exportBytes() {
    const bytes = db.export();
    // export() reopens the connection, which resets its settings.
    db.run('PRAGMA foreign_keys = ON');
    return bytes;
  }

  /** Stores the current database file, plus related image operations, in one transaction. */
  async function persist(imageOperations) {
    const { STORES, commit } = App.indexedDb;
    const bytes = exportBytes();
    await commit([
      { type: 'put', store: STORES.database, key: FILE_KEY, value: bytes },
      ...imageOperations,
    ]);
    savedBytes = bytes;
  }

  /** Loads SQLite and the saved data, then applies any missing migrations. */
  async function open() {
    engine = await initSqlJs();
    await App.indexedDb.open();
    savedBytes = await App.indexedDb.get(App.indexedDb.STORES.database, FILE_KEY);
    db = connect(savedBytes);
    if (App.migrations.migrate(db)) await persist([]);
  }

  /** Runs a query on any connection and returns the rows as plain objects. */
  function queryOn(connection, sql, params = []) {
    const statement = connection.prepare(sql);
    try {
      statement.bind(params);
      const rows = [];
      while (statement.step()) rows.push(statement.getAsObject());
      return rows;
    } finally {
      statement.free();
    }
  }

  /** Runs a query on the app's database and returns the rows as plain objects. */
  function query(sql, params) {
    return queryOn(db, sql, params);
  }

  /** Runs `change` in a SQL transaction and undoes it if it throws. */
  function runInTransaction(change) {
    db.run('BEGIN');
    try {
      const result = change(db);
      db.run('COMMIT');
      return result;
    } catch (error) {
      db.run('ROLLBACK');
      throw error;
    }
  }

  /** Performs one write. If saving fails, memory goes back to what is on disk. */
  async function performWrite(change, imageOperations) {
    const result = runInTransaction(change);
    try {
      await persist(imageOperations);
    } catch (error) {
      db.close();
      db = connect(savedBytes);
      throw toFriendlyError(error);
    }
    return result;
  }

  /**
   * Changes the database and saves it. Resolves with what `change` returned, only once
   * the data is stored. Writes run one after another, so they cannot overlap.
   */
  function write(change, imageOperations = []) {
    const result = pendingWrite.then(() => performWrite(change, imageOperations));
    // The caller receives any error through `result`. The queue only needs to continue.
    pendingWrite = result.catch(() => undefined);
    return result;
  }

  /** Replaces the whole database file and applies the image operations with it. */
  function replaceWith(bytes, imageOperations) {
    const result = pendingWrite.then(async () => {
      const previous = db;
      db = connect(bytes);
      try {
        await persist(imageOperations);
      } catch (error) {
        db.close();
        db = previous;
        throw toFriendlyError(error);
      }
      previous.close();
    });
    pendingWrite = result.catch(() => undefined);
    return result;
  }

  /** Turns a browser storage error into a message the user can act on. */
  function toFriendlyError(error) {
    if (error.name === 'QuotaExceededError') {
      return new Error('Nothing was saved because the browser storage is full. Free some disk space, then try again.');
    }
    return new Error(`Nothing was saved because the browser could not store the data. ${error.message}`);
  }

  App.database = { open, query, queryOn, write, connect, exportBytes, replaceWith };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
