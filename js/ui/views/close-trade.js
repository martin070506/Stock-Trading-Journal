// The small dialog that records the exit price and date of an open trade.
(function (App) {
  'use strict';

  const { find } = App.dom;

  let form = null;
  let trade = null;

  /** Validates the exit together with the values that are already saved. */
  function validate() {
    const input = Object.fromEntries(new FormData(form));
    // The saved values were checked when the trade was saved; validation expects them as text.
    const saved = Object.fromEntries(Object.entries(trade).map(([name, value]) => [name, value === null ? '' : String(value)]));
    return App.validation.validateTrade({ ...saved, ...input, image: trade.imageId }, 'close');
  }

  /** Validates and saves the exit. */
  async function save(event) {
    event.preventDefault();
    const result = validate();
    App.formFields.showMessages(form, result, new Set(['exitPrice', 'exitDate']));
    const { exitPrice: priceError, exitDate: dateError } = result.errors;
    if (priceError || dateError) {
      App.formFields.focusFirstError(form, result.errors);
      return;
    }
    const saveButton = find('#close-trade-save');
    saveButton.disabled = true;
    try {
      await App.trades.close(trade.id, result.trade.exitPrice, result.trade.exitDate);
      find('#close-trade-dialog').close();
      App.dom.announceDataChange();
      App.toast.show('Trade closed');
    } catch (error) {
      find('#close-trade-error').textContent = error.message;
    } finally {
      saveButton.disabled = false;
    }
  }

  /** Opens the dialog for one open trade. */
  function open(openTrade) {
    trade = openTrade;
    form.reset();
    form.elements.namedItem('exitDate').value = App.dates.today();
    find('#close-trade-title').textContent = `Close ${trade.ticker} ${trade.direction}`;
    find('#close-trade-error').textContent = '';
    App.formFields.showMessages(form, { errors: {}, warnings: {} }, new Set());
    App.dialog.open(find('#close-trade-dialog'));
    form.elements.namedItem('exitPrice').focus();
  }

  /** Connects the form. Call once at startup. */
  function setUp() {
    form = find('#close-trade-form');
    App.formFields.markRequired(form, 'close');
    form.addEventListener('submit', save);
  }

  App.closeTrade = { setUp, open };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
