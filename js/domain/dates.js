// Calendar dates as YYYY-MM-DD text in the user's local time zone.
(function (App) {
  'use strict';

  const ISO_DATE = /^(\d{4})-(\d{2})-(\d{2})$/;

  /**
   * Parses YYYY-MM-DD as local midnight, or returns null if it is not a real date.
   * `new Date('2026-01-05')` would be UTC and show the wrong day in some time zones.
   */
  function parseLocalDate(text) {
    const match = ISO_DATE.exec(text || '');
    if (!match) return null;
    const [year, month, day] = match.slice(1).map(Number);
    const date = new Date(year, month - 1, day);
    // Reject dates such as 31 February, which JavaScript would roll over into March.
    return date.getMonth() === month - 1 && date.getDate() === day ? date : null;
  }

  /** Formats a Date as YYYY-MM-DD in local time. */
  function toIsoDate(date) {
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${String(date.getFullYear()).padStart(4, '0')}-${month}-${day}`;
  }

  /** Returns today's local date as YYYY-MM-DD. */
  function today() {
    return toIsoDate(new Date());
  }

  /** Returns the date a number of days after (or before, if negative) an ISO date. */
  function addDays(isoDate, days) {
    const date = parseLocalDate(isoDate);
    date.setDate(date.getDate() + days);
    return toIsoDate(date);
  }

  App.dates = { parseLocalDate, toIsoDate, today, addDays };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
