// Thin promise wrapper around the one IndexedDB database the app uses.
// It holds the SQLite file in one store and the chart images in another.
(function (App) {
  'use strict';

  const DATABASE_NAME = 'stock-notebook';
  const DATABASE_VERSION = 1;
  const STORES = { database: 'database', images: 'images' };

  let connection = null;

  /** Opens the IndexedDB database, creating its stores on first use. */
  function open() {
    return new Promise((resolve, reject) => {
      const request = indexedDB.open(DATABASE_NAME, DATABASE_VERSION);
      request.onupgradeneeded = () => {
        Object.values(STORES).forEach((name) => request.result.createObjectStore(name));
      };
      request.onsuccess = () => {
        connection = request.result;
        resolve();
      };
      request.onerror = () => reject(request.error);
    });
  }

  /** Reads one value. Resolves to undefined when the key does not exist. */
  function get(storeName, key) {
    return new Promise((resolve, reject) => {
      const request = connection.transaction(storeName).objectStore(storeName).get(key);
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => reject(request.error);
    });
  }

  /** Calls `visit(key, value)` for every entry in a store, one at a time. */
  function forEach(storeName, visit) {
    return new Promise((resolve, reject) => {
      const request = connection.transaction(storeName).objectStore(storeName).openCursor();
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) {
          resolve();
          return;
        }
        visit(cursor.key, cursor.value);
        cursor.continue();
      };
    });
  }

  /** Adds one operation to a running transaction. */
  function applyOperation(transaction, operation) {
    const store = transaction.objectStore(operation.store);
    if (operation.type === 'put') store.put(operation.value, operation.key);
    if (operation.type === 'delete') store.delete(operation.key);
    if (operation.type === 'clear') store.clear();
  }

  /**
   * Applies operations in one transaction, so either all of them are stored or none.
   * Resolves only once the browser reports the transaction complete.
   * Each operation is { type: 'put' | 'delete' | 'clear', store, key, value }.
   */
  function commit(operations) {
    return new Promise((resolve, reject) => {
      const names = [...new Set(operations.map((operation) => operation.store))];
      const transaction = connection.transaction(names, 'readwrite', { durability: 'strict' });
      transaction.oncomplete = () => resolve();
      transaction.onabort = () => reject(transaction.error || new Error('The save was interrupted.'));
      operations.forEach((operation) => applyOperation(transaction, operation));
    });
  }

  App.indexedDb = { STORES, open, get, forEach, commit };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
