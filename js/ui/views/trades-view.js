// The home view: filters, summary, sorting and the trades table.
(function (App) {
  'use strict';

  const { find } = App.dom;

  // Text columns read best from A to Z; numbers and dates from highest or newest.
  const ASCENDING_FIRST = new Set(['ticker', 'direction', 'status']);

  let renderRows = null;
  let trades = [];
  let filters = { ...App.filters.NO_FILTERS };
  let sorting = { key: 'entryDate', descending: true };

  /** Returns the summary line for the trades on screen. */
  function describeSummary(visibleTrades) {
    const summary = App.filters.summarize(visibleTrades);
    const count = App.format.count(summary.count, 'trade');
    if (!summary.closedCount) return `${count}, none closed yet`;
    return `${count}, win rate ${Math.round(summary.winRate)}%, average P/L ${App.format.percent(summary.averagePercent)}`;
  }

  /** Makes the filter controls match the filter state. */
  function showFilterState() {
    const isActive = App.filters.hasFilters(filters);
    document.querySelectorAll('#trades-filters [data-filter]').forEach((chip) => {
      const { filter, value } = chip.dataset;
      const isPressed = filter === 'all' ? !isActive : String(filters[filter]) === value;
      chip.setAttribute('aria-pressed', String(isPressed));
    });
    find('#filter-from').value = filters.from;
    find('#filter-to').value = filters.to;
    // Rewriting the text while the user types would move the cursor.
    if (find('#filter-search').value !== filters.search) find('#filter-search').value = filters.search;
    find('#filters-clear').hidden = !isActive;
  }

  /** Marks the sorted column for sighted users and assistive technology. */
  function showSortState() {
    document.querySelectorAll('#trades-table [data-sort]').forEach((button) => {
      const header = button.closest('th');
      if (button.dataset.sort === sorting.key) {
        header.setAttribute('aria-sort', sorting.descending ? 'descending' : 'ascending');
      } else {
        header.removeAttribute('aria-sort');
      }
    });
  }

  /** Shows the trades that match the filters, or the right empty state. */
  function render() {
    const visible = App.filters.filterTrades(trades, filters, App.dates.today());
    const hasTrades = trades.length > 0;
    find('#trades-empty').hidden = hasTrades;
    find('#trades-toolbar').hidden = !hasTrades;
    find('#trades-no-match').hidden = !hasTrades || visible.length > 0;
    find('#trades-table').hidden = visible.length === 0;
    find('#trades-summary').textContent = visible.length ? describeSummary(visible) : '';
    showFilterState();
    showSortState();
    renderRows(App.filters.sortTrades(visible, sorting));
  }

  /** Reloads the trades from the database. */
  function refresh() {
    trades = App.trades.listAll();
    render();
  }

  /** Changes some filters and keeps the rest. */
  function setFilters(changes) {
    filters = { ...filters, ...changes };
    render();
  }

  /** Shows every trade again. */
  function clearFilters() {
    setFilters(App.filters.NO_FILTERS);
  }

  /** Handles the filter chips. Pressing an active chip turns it off. */
  function onChipClick(event) {
    const chip = event.target.closest('[data-filter]');
    if (!chip) return;
    const { filter, value } = chip.dataset;
    if (filter === 'all') {
      clearFilters();
      return;
    }
    const isPressed = chip.getAttribute('aria-pressed') === 'true';
    if (filter === 'recentOnly') {
      // "Last 30 days" and the custom range both limit the entry date, so one replaces the other.
      setFilters({ recentOnly: !isPressed, from: '', to: '' });
      return;
    }
    setFilters({ [filter]: isPressed ? '' : value });
  }

  /** Sorts by the clicked column, or reverses the order if it is already sorted. */
  function onSortClick(event) {
    const button = event.target.closest('[data-sort]');
    if (!button) return;
    const key = button.dataset.sort;
    const descending = key === sorting.key ? !sorting.descending : !ASCENDING_FIRST.has(key);
    sorting = { key, descending };
    render();
  }

  /** Opens the detail for the clicked row. */
  function onRowClick(event) {
    const row = event.target.closest('[data-trade-id]');
    if (row) App.tradeDetail.open(Number(row.dataset.tradeId));
  }

  /** Connects the view. Call once at startup, after the database is open. */
  function setUp() {
    renderRows = App.tradesTable.createRowRenderer(find('#trades-body'), find('#trades-more'), App.tradesTable.createRow);
    find('#trades-body').addEventListener('click', onRowClick);
    find('#trades-table thead').addEventListener('click', onSortClick);
    find('#trades-filters').addEventListener('click', onChipClick);
    find('#filter-from').addEventListener('change', (event) => setFilters({ from: event.target.value, recentOnly: false }));
    find('#filter-to').addEventListener('change', (event) => setFilters({ to: event.target.value, recentOnly: false }));
    find('#filter-search').addEventListener('input', (event) => setFilters({ search: event.target.value }));
    document.querySelectorAll('[data-clear-filters]').forEach((button) => button.addEventListener('click', clearFilters));
    document.querySelectorAll('[data-add-trade]').forEach((button) => {
      button.addEventListener('click', () => App.tradeForm.open());
    });
    document.addEventListener('notebook:changed', refresh);
    refresh();
    find('#trades-loading').hidden = true;
  }

  App.tradesView = { setUp };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
