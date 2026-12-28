// Splits trades into requests that stay under every provider's limits.
(function (App) {
  'use strict';

  const MAX_TRADES = 8;
  const MAX_IMAGE_BYTES = 12 * 1024 * 1024;

  /** Returns the size of a file once it is encoded as base64. */
  function base64Size(bytes) {
    return Math.ceil(bytes / 3) * 4;
  }

  /**
   * Groups trades in order, at most 8 per batch and 12 MB of base64 images.
   * `imageSizes` maps image ids to bytes. A trade that is too large by itself gets its own batch.
   */
  function createBatches(trades, imageSizes) {
    const batches = [];
    let current = [];
    let currentSize = 0;
    trades.forEach((trade) => {
      const size = base64Size(imageSizes.get(trade.imageId) || 0);
      const isFull = current.length === MAX_TRADES || currentSize + size > MAX_IMAGE_BYTES;
      if (current.length && isFull) {
        batches.push(current);
        current = [];
        currentSize = 0;
      }
      current.push(trade);
      currentSize += size;
    });
    if (current.length) batches.push(current);
    return batches;
  }

  /** Returns how many requests a run needs: one per batch, plus a summary if there are several. */
  function countRequests(batches) {
    return batches.length > 1 ? batches.length + 1 : batches.length;
  }

  App.batching = { createBatches, countRequests };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
