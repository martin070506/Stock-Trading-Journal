// The fields of a trade. The form, its required markers and the validation all read this list.
(function (App) {
  'use strict';

  /**
   * `required` is 'always', 'closing' (only in the Close trade dialog) or 'never'.
   * `missingMessage` is shown when a required field is empty.
   */
  const FIELDS = [
    { name: 'ticker', kind: 'ticker', required: 'always', missingMessage: 'Enter a ticker, such as AAPL.' },
    { name: 'direction', kind: 'direction', required: 'always', missingMessage: 'Choose long or short.' },
    { name: 'entryDate', kind: 'date', required: 'always', missingMessage: 'Enter the date you entered the trade.' },
    { name: 'entryPrice', kind: 'number', required: 'always', missingMessage: 'Enter your entry price.' },
    { name: 'stopLoss', kind: 'number', required: 'always', missingMessage: 'Enter your stop loss.' },
    { name: 'takeProfit', kind: 'number', required: 'never' },
    { name: 'quantity', kind: 'number', required: 'never' },
    { name: 'entryReason', kind: 'text', required: 'always', missingMessage: 'Write why you entered this trade.' },
    { name: 'image', kind: 'image', required: 'always', missingMessage: 'Add a screenshot of the chart.' },
    { name: 'exitPrice', kind: 'number', required: 'closing', missingMessage: 'Enter your exit price.' },
    { name: 'exitDate', kind: 'date', required: 'closing', missingMessage: 'Enter the date you closed the trade.' },
  ];

  /** Says whether a field must be filled in. `mode` is 'create', 'edit' or 'close'. */
  function isRequired(field, mode) {
    return field.required === 'always' || (field.required === 'closing' && mode === 'close');
  }

  App.fields = { FIELDS, isRequired };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
