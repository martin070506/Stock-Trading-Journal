// Chart image blobs in IndexedDB, keyed by image id.
(function (App) {
  'use strict';

  const store = App.indexedDb.STORES.images;

  /** Resolves to the image blob, or undefined if it is missing. */
  function get(id) {
    return App.indexedDb.get(store, id);
  }

  /** Describes storing a blob. Pass the result to database.write so both are saved together. */
  function putOperation(id, blob) {
    return { type: 'put', store, key: id, value: blob };
  }

  /** Describes deleting a blob. */
  function deleteOperation(id) {
    return { type: 'delete', store, key: id };
  }

  /** Describes deleting every blob. */
  function clearOperation() {
    return { type: 'clear', store };
  }

  /** Deletes blobs. */
  async function remove(ids) {
    if (ids.length) await App.indexedDb.commit(ids.map(deleteOperation));
  }

  /** Resolves to a Map from image id to size in bytes. */
  async function sizes() {
    const result = new Map();
    await App.indexedDb.forEach(store, (id, blob) => result.set(id, blob.size));
    return result;
  }

  /**
   * Deletes blobs that no trade refers to. They are left behind when the app is closed
   * while a deletion can still be undone. Only call this at startup.
   */
  async function removeUnused() {
    const used = new Set(App.database.query('SELECT id FROM trade_images').map((row) => row.id));
    const stored = [...(await sizes()).keys()];
    await remove(stored.filter((id) => !used.has(id)));
  }

  App.images = { get, putOperation, deleteOperation, clearOperation, remove, sizes, removeUnused };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
