// Choosing which trades to send for review. Nothing is sent from here.
(function (App) {
  'use strict';

  const { find, create } = App.dom;

  let renderRows = null;
  let trades = [];
  let reviewedIds = new Set();
  let imageSizes = new Map();
  /** Ids of the ticked trades, in the order they were selected. */
  let selectedIds = new Set();

  /** Builds one row with a checkbox. */
  function createSelectionRow(trade) {
    const { format, metrics } = App;
    const profit = metrics.profitPercent(trade);
    const label = `${trade.ticker} ${trade.direction}, ${format.date(trade.entryDate)}`;
    const checkbox = create('input', { type: 'checkbox', class: 'checkbox', 'aria-label': label });
    checkbox.checked = selectedIds.has(trade.id);
    return create('tr', { 'data-trade-id': trade.id },
      create('td', { class: 'column-select' }, checkbox),
      create('td', {}, create('div', { class: 'ticker-cell' }, App.logo.createLogo(trade.ticker), create('strong', {}, trade.ticker))),
      create('td', {}, format.direction(trade.direction)),
      create('td', { class: 'column-entryDate' }, format.date(trade.entryDate)),
      create('td', { class: `numeric ${format.profitClass(profit)}` }, metrics.isOpen(trade) ? 'Open' : format.percent(profit)),
      create('td', { class: 'column-reviewed muted' }, reviewedIds.has(trade.id) ? 'Reviewed' : 'Not yet'));
  }

  /** Returns the ticked trades in the order they were selected. */
  function selectedTrades() {
    const byId = new Map(trades.map((trade) => [trade.id, trade]));
    return [...selectedIds].map((id) => byId.get(id));
  }

  /** Returns the ticked trades split into requests. */
  function createBatches() {
    return App.batching.createBatches(selectedTrades(), imageSizes);
  }

  /** Shows how much is selected, what it takes and who receives it. */
  function showSummary() {
    const { format } = App;
    const { provider, apiKey, model } = App.aiSettings.current();
    const requests = App.batching.countRequests(createBatches());
    const count = selectedIds.size;
    find('#review-count').textContent = count
      ? `${format.count(count, 'trade')} selected, ${format.count(requests, 'request')}`
      : 'No trades selected';
    find('#review-recipient').textContent = `The selected trades and their charts go to ${provider.company} (${model}).`;
    find('#review-no-key').hidden = Boolean(apiKey);
    find('#review-start').disabled = !count || !apiKey;
    find('#review-start').textContent = count ? `Send ${format.count(count, 'trade')}` : 'Send trades';
  }

  /** Makes the visible checkboxes match the selection. */
  function showSelection() {
    document.querySelectorAll('#review-body [data-trade-id]').forEach((row) => {
      find('.checkbox', row).checked = selectedIds.has(Number(row.dataset.tradeId));
    });
    showSummary();
  }

  /** Applies a quick pick, which the user can then adjust by hand. */
  function onQuickPick(event) {
    const button = event.target.closest('[data-pick]');
    if (!button) return;
    const context = { today: App.dates.today(), reviewedIds };
    selectedIds = new Set(App.filters.pickTradeIds(trades, button.dataset.pick, context));
    showSelection();
  }

  /** Ticks or unticks the clicked row. */
  function onRowClick(event) {
    const row = event.target.closest('[data-trade-id]');
    if (!row) return;
    const id = Number(row.dataset.tradeId);
    if (!selectedIds.delete(id)) selectedIds.add(id);
    showSelection();
  }

  /** Reloads trades and image sizes, dropping deleted trades from the selection. */
  async function refresh() {
    trades = App.trades.listAll();
    reviewedIds = App.reviews.reviewedTradeIds();
    const existingIds = new Set(trades.map((trade) => trade.id));
    selectedIds = new Set([...selectedIds].filter((id) => existingIds.has(id)));
    find('#review-empty').hidden = trades.length > 0;
    find('#review-picker').hidden = trades.length === 0;
    renderRows(trades);
    showSummary();
    imageSizes = await App.images.sizes();
    showSummary();
  }

  /** Connects the selection. `onStart(batches)` runs when the user presses the send button. */
  function setUp({ onStart }) {
    renderRows = App.tradesTable.createRowRenderer(find('#review-body'), find('#review-more'), createSelectionRow);
    find('#review-picks').addEventListener('click', onQuickPick);
    find('#review-body').addEventListener('click', onRowClick);
    find('#review-start').addEventListener('click', () => onStart(createBatches()));
    find('#review-open-settings').addEventListener('click', () => App.navigation.showView('settings'));
    document.addEventListener('notebook:view-shown', (event) => {
      if (event.detail === 'review') refresh();
    });
  }

  App.reviewSelection = { setUp, refresh };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
