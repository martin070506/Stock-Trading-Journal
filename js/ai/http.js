// JSON requests for the AI providers, with failures mapped to the shared error codes.
(function (App) {
  'use strict';

  const CODES_BY_STATUS = { 401: 'bad_key', 402: 'no_credit', 403: 'bad_key', 413: 'too_large', 429: 'rate_limited' };

  /** Returns the shared error for a failed response. A provider's own code takes priority. */
  function toReviewError(status, providerCode) {
    const code = providerCode || CODES_BY_STATUS[status] || 'unknown';
    const isServerError = code === 'unknown' && status >= 500;
    return new App.ReviewError(code, {
      retryable: code === 'rate_limited' || isServerError,
      detail: code === 'unknown' ? `HTTP ${status}` : '',
    });
  }

  /** Runs one network step. A connection failure becomes "offline"; cancelling stays an AbortError. */
  async function guardConnection(step) {
    try {
      return await step();
    } catch (error) {
      if (error.name === 'AbortError') throw error;
      throw new App.ReviewError('offline');
    }
  }

  /** Parses JSON text, or returns null when it is malformed. */
  function parseJson(text) {
    try {
      return JSON.parse(text);
    } catch {
      return null;
    }
  }

  /**
   * Sends a request and resolves to the parsed JSON body. A `body` makes it a POST.
   * `readErrorCode(body, status)` may return a shared code for provider-specific errors.
   */
  async function requestJson(url, { headers, body, signal, readErrorCode }) {
    const response = await guardConnection(() => fetch(url, {
      method: body ? 'POST' : 'GET',
      headers: body ? { ...headers, 'content-type': 'application/json' } : headers,
      body: body ? JSON.stringify(body) : undefined,
      signal,
    }));
    const payload = parseJson(await guardConnection(() => response.text()));
    if (!response.ok) throw toReviewError(response.status, readErrorCode(payload, response.status));
    if (!payload) throw new App.ReviewError('unknown', { retryable: true, detail: 'unreadable response' });
    return payload;
  }

  /** Parses the JSON a model wrote. Malformed output is worth another try. */
  function parseModelJson(text) {
    const result = parseJson(text);
    if (!result) throw new App.ReviewError('unknown', { retryable: true, detail: 'malformed answer' });
    return result;
  }

  App.http = { requestJson, parseModelJson };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
