// Turns what the user typed into a trade and explains, in plain words, what is wrong with it.
(function (App) {
  'use strict';

  const PLAIN_NUMBER = /^(\d+\.?\d*|\.\d+)$/;
  const GROUPED_NUMBER = /^\d{1,3}(,\d{3})+(\.\d*)?$/;
  const TICKER = /^[A-Z0-9][A-Z0-9.\-$/:^=]{0,14}$/;

  /** Parses a positive number such as "182.50" or "1,250". Returns null if it is not one. */
  function parsePositiveNumber(text) {
    const trimmed = text.trim();
    if (!PLAIN_NUMBER.test(trimmed) && !GROUPED_NUMBER.test(trimmed)) return null;
    const value = Number(trimmed.replaceAll(',', ''));
    return Number.isFinite(value) && value > 0 ? value : null;
  }

  /** Parsers per field kind. Each returns { value } or { error }. */
  const PARSERS = {
    ticker(text) {
      const value = text.trim().toUpperCase();
      return TICKER.test(value) ? { value } : { error: 'Use the ticker symbol only, such as AAPL or BRK.B.' };
    },
    direction(text) {
      return ['long', 'short'].includes(text) ? { value: text } : { error: 'Choose long or short.' };
    },
    date(text) {
      return App.dates.parseLocalDate(text) ? { value: text } : { error: 'Enter a real date.' };
    },
    number(text) {
      const value = parsePositiveNumber(text);
      return value === null ? { error: 'Enter a number above zero, such as 182.50.' } : { value };
    },
    text(text) {
      return { value: text.trim() };
    },
    image(image) {
      return { value: image };
    },
  };

  /** Says whether the user left a field empty. */
  function isBlank(input) {
    return input === null || input === undefined || (typeof input === 'string' && input.trim() === '');
  }

  /** Parses one field, giving either a value (null when left empty) or an error. */
  function readField(field, input, mode) {
    if (!isBlank(input)) return PARSERS[field.kind](input);
    return App.fields.isRequired(field, mode) ? { error: field.missingMessage } : { value: null };
  }

  /** Returns a message if the stop loss is not on the losing side of the entry. */
  function stopLossProblem({ direction, entryPrice, stopLoss }) {
    if (direction === 'long' && stopLoss >= entryPrice) {
      return 'For a long, the stop loss must be below your entry price.';
    }
    if (direction === 'short' && stopLoss <= entryPrice) {
      return 'For a short, the stop loss must be above your entry price.';
    }
    return null;
  }

  /** Returns a message if the take profit is not on the winning side of the entry. */
  function takeProfitProblem({ direction, entryPrice, takeProfit }) {
    if (direction === 'long' && takeProfit <= entryPrice) {
      return 'For a long, the take profit must be above your entry price.';
    }
    if (direction === 'short' && takeProfit >= entryPrice) {
      return 'For a short, the take profit must be below your entry price.';
    }
    return null;
  }

  /** Checks how prices relate. When editing, a moved stop is a warning, because stops can lock in profit. */
  function checkPrices(trade, mode, errors, warnings) {
    if (!trade.direction || !trade.entryPrice) return;
    const stopProblem = trade.stopLoss && stopLossProblem(trade);
    if (stopProblem && mode === 'create') errors.stopLoss = stopProblem;
    if (stopProblem && mode === 'edit') {
      warnings.stopLoss = 'This stop loss is not on the losing side of your entry. That is fine if you moved it to protect the trade.';
    }
    const targetProblem = trade.takeProfit && takeProfitProblem(trade);
    if (targetProblem) errors.takeProfit = targetProblem;
  }

  /** Checks that the exit is complete and does not come before the entry. */
  function checkExit(trade, errors) {
    if (trade.exitDate && trade.entryDate && trade.exitDate < trade.entryDate) {
      errors.exitDate = 'The exit date cannot be before the entry date.';
    }
    if (errors.exitDate || errors.exitPrice) return;
    if (trade.exitDate && !trade.exitPrice) errors.exitPrice = 'Enter your exit price, or clear the exit date too.';
    if (trade.exitPrice && !trade.exitDate) errors.exitDate = 'Enter the exit date, or clear the exit price too.';
  }

  /**
   * Validates form input. `input` maps field names to text (and `image` to an image object).
   * `mode` is 'create', 'edit' or 'close'. Closing expects the saved trade's values as well.
   * Returns { trade, errors, warnings }, where the last two map field names to messages.
   */
  function validateTrade(input, mode) {
    const trade = {};
    const errors = {};
    const warnings = {};
    App.fields.FIELDS.forEach((field) => {
      const result = readField(field, input[field.name], mode);
      trade[field.name] = result.error ? null : result.value;
      if (result.error) errors[field.name] = result.error;
    });
    if (mode !== 'close') checkPrices(trade, mode, errors, warnings);
    checkExit(trade, errors);
    return { trade, errors, warnings };
  }

  App.validation = { parsePositiveNumber, validateTrade };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
