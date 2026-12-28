// Runs review batches one at a time: retries, asks again for missing trades, and summarises.
// It does not know which provider is active and does not touch storage or the screen.
(function (App) {
  'use strict';

  const RETRY_DELAYS_MS = [2000, 8000, 20000];
  /** Errors that would stop every following batch too, so the run ends there. */
  const STOPPING_CODES = new Set(['bad_key', 'no_credit', 'offline', 'rate_limited']);

  /** Waits, unless the run is cancelled first. */
  function waitFor(milliseconds, signal) {
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        clearTimeout(timer);
        reject(new DOMException('Cancelled', 'AbortError'));
      };
      const timer = setTimeout(() => {
        signal.removeEventListener('abort', onAbort);
        resolve();
      }, milliseconds);
      signal.addEventListener('abort', onAbort, { once: true });
    });
  }

  /** Runs a request, trying again up to 3 times after rate limits and server errors. */
  async function withRetries(request, signal, wait) {
    for (let attempt = 0; ; attempt += 1) {
      try {
        return await request();
      } catch (error) {
        if (!error.retryable || attempt === RETRY_DELAYS_MS.length) throw error;
        await wait(RETRY_DELAYS_MS[attempt], signal);
      }
    }
  }

  /** Encodes an image blob as { mimeType, data } with base64 data. */
  function encodeImage(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ mimeType: blob.type, data: reader.result.slice(reader.result.indexOf(',') + 1) });
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  }

  /** Sends one group of trades and checks the answer. */
  async function askForReviews(trades, { send, loadImage, signal, wait }) {
    const items = await Promise.all(trades.map(async (trade) => {
      const blob = await loadImage(trade.imageId);
      return { trade, image: blob ? await encodeImage(blob) : null };
    }));
    const request = {
      system: App.prompt.REVIEW_SYSTEM_PROMPT,
      parts: App.prompt.buildReviewParts(items),
      schema: App.prompt.REVIEW_SCHEMA,
      signal,
    };
    const answer = await withRetries(() => send(request), signal, wait);
    return App.responseCheck.checkReviews(answer, trades.map((trade) => trade.id));
  }

  /**
   * Reviews one batch and asks once more for trades the model skipped. Reviews are handed to
   * `onReviews` as soon as they arrive, so a failure of the second request does not lose them.
   * Resolves to the ids that are still missing.
   */
  async function reviewBatch(batch, options) {
    const first = await askForReviews(batch, options);
    await options.onReviews(first.reviews);
    if (!first.missingIds.length) return [];
    const missingTrades = batch.filter((trade) => first.missingIds.includes(trade.id));
    const second = await askForReviews(missingTrades, options);
    await options.onReviews(second.reviews);
    return second.missingIds;
  }

  /**
   * Reviews every batch in order. Options:
   * - batches: arrays of trades, from batching.createBatches
   * - send(request): calls the provider and resolves to parsed JSON
   * - loadImage(imageId): resolves to a blob, or undefined
   * - onProgress({ from, to, total }): runs before each batch, counting trades from 1
   * - onReviews(reviews): runs, and is awaited, whenever checked reviews arrive
   * - signal: cancels the run
   * Resolves to { isCancelled, error }, where error is the last problem or null.
   */
  async function runReviews({ wait = waitFor, ...options }) {
    const { batches, onProgress, signal } = options;
    const total = batches.reduce((sum, batch) => sum + batch.length, 0);
    let done = 0;
    let lastError = null;
    for (const batch of batches) {
      onProgress({ from: done + 1, to: done + batch.length, total });
      done += batch.length;
      try {
        const missingIds = await reviewBatch(batch, { ...options, wait });
        if (missingIds.length) lastError = new App.ReviewError('unknown', { detail: 'some trades were skipped' });
      } catch (error) {
        if (signal.aborted) return { isCancelled: true, error: null };
        lastError = error;
        if (STOPPING_CODES.has(error.code)) break;
      }
    }
    return { isCancelled: false, error: lastError };
  }

  /** Asks for patterns across [{ trade, review }]. Resolves to { overview, patterns, focus }. */
  async function summarizeReviews({ results, send, signal, wait = waitFor }) {
    const request = {
      system: App.prompt.SUMMARY_SYSTEM_PROMPT,
      parts: App.prompt.buildSummaryParts(results),
      schema: App.prompt.SUMMARY_SCHEMA,
      signal,
    };
    const summary = App.responseCheck.checkSummary(await withRetries(() => send(request), signal, wait));
    if (!summary) throw new App.ReviewError('unknown', { detail: 'empty summary' });
    return summary;
  }

  App.reviewService = { runReviews, summarizeReviews };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
