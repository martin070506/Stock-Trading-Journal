// Turns numbers, dates and trade values into the text shown on screen.
(function (App) {
  'use strict';

  const LOCALE = 'en-US';
  const MINUS = '\u2212';
  const EMPTY = '\u2013';

  const priceFormat = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 6 });
  const twoDecimals = new Intl.NumberFormat(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const quantityFormat = new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 6 });
  const dateFormat = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium' });
  const dateTimeFormat = new Intl.DateTimeFormat(LOCALE, { dateStyle: 'medium', timeStyle: 'short' });

  const OUTCOME_LABELS = { open: 'Open', winner: 'Winner', loser: 'Loser', breakeven: 'Breakeven' };

  /**
   * Formats a value to two decimals with an explicit sign, so profit and loss never depend on
   * colour alone. A value that rounds to zero gets no sign.
   */
  function signed(value, prefix, suffix) {
    const text = `${prefix}${twoDecimals.format(Math.abs(value))}${suffix}`;
    if (Math.abs(value) < 0.005) return text;
    return (value > 0 ? '+' : MINUS) + text;
  }

  /** Formats a price, or a dash when there is none. */
  function price(value) {
    return value === null ? EMPTY : priceFormat.format(value);
  }

  /** Formats a share count, or a dash when there is none. */
  function quantity(value) {
    return value === null ? EMPTY : quantityFormat.format(value);
  }

  /** Formats a signed percentage such as "+12.40%". */
  function percent(value) {
    return value === null ? EMPTY : signed(value, '', '%');
  }

  /** Formats a signed dollar amount such as "+$1,240.00". */
  function dollars(value) {
    return value === null ? EMPTY : signed(value, '$', '');
  }

  /** Formats risk/reward as "1 : 2.5". */
  function riskReward(value) {
    return value === null ? EMPTY : `1 : ${Number(value.toFixed(2))}`;
  }

  /** Formats a YYYY-MM-DD date, or a dash when there is none. */
  function date(isoDate) {
    return isoDate ? dateFormat.format(App.dates.parseLocalDate(isoDate)) : EMPTY;
  }

  /** Formats a full timestamp in local time. */
  function dateTime(timestamp) {
    return dateTimeFormat.format(new Date(timestamp));
  }

  /** Returns "Long" or "Short". */
  function direction(value) {
    return value === 'long' ? 'Long' : 'Short';
  }

  /** Returns the word for a trade outcome. */
  function outcome(value) {
    return OUTCOME_LABELS[value];
  }

  /** Returns the CSS class for a profit or loss value. */
  function profitClass(value) {
    if (value > 0) return 'positive';
    return value < 0 ? 'negative' : '';
  }

  /** Returns a count with its noun, such as "1 trade" or "3 trades". */
  function count(number, singular, plural = `${singular}s`) {
    return `${quantityFormat.format(number)} ${number === 1 ? singular : plural}`;
  }

  App.format = {
    price, quantity, percent, dollars, riskReward, date, dateTime, direction, outcome, profitClass, count,
  };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
