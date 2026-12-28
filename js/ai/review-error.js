// The shared error codes of all AI providers, with a plain message for each.
(function (App) {
  'use strict';

  const MESSAGES = {
    bad_key: 'The provider did not accept your API key. Check it in Settings, or create a new one.',
    rate_limited: 'The provider is limiting how fast you can send requests. Wait a few minutes, then try again.',
    no_credit: 'Your account with the provider has no credit left or has reached its spending limit. Add credit on their website, then try again.',
    too_large: 'The request was too large for this model. Try fewer trades, or pick another model in Settings.',
    refused: 'The model declined to review these trades. Try again, or pick another model in Settings.',
    cut_off: 'The answer was cut off before it was complete. Try again, or pick another model in Settings.',
    offline: 'The provider could not be reached. Check your internet connection, then try again.',
    unknown: 'The provider could not complete the request. Try again, or pick another model in Settings.',
  };

  /**
   * An AI request that failed. `retryable` marks temporary problems worth another automatic try.
   * `detail` is a short technical hint such as "HTTP 404" and must never contain a key.
   */
  class ReviewError extends Error {
    constructor(code, { retryable = false, detail = '' } = {}) {
      super(MESSAGES[code] + (detail ? ` (${detail})` : ''));
      this.name = 'ReviewError';
      this.code = code;
      this.retryable = retryable;
    }
  }

  App.ReviewError = ReviewError;
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
