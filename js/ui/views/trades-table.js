// Builds the rows of the trades table and adds them in chunks, so long lists stay smooth.
(function (App) {
  'use strict';

  const { create } = App.dom;

  const CHUNK_SIZE = 25;

  /** Builds the logo, ticker and company cell. The button makes the row reachable by keyboard. */
  function createTickerContent(trade) {
    return create('div', { class: 'ticker-cell' },
      App.logo.createLogo(trade.ticker),
      create('div', { class: 'ticker-text' },
        create('button', { type: 'button', class: 'ticker-button', 'aria-label': `Open ${trade.ticker} trade details` }, trade.ticker),
        create('span', { class: 'ticker-company' }, trade.companyName || '')));
  }

  /** Builds the direction with an arrow and a word. */
  function createDirectionContent(trade) {
    return create('span', { class: 'direction' },
      App.dom.icon(trade.direction === 'long' ? 'arrow-up' : 'arrow-down'),
      App.format.direction(trade.direction));
  }

  /** Builds the profit in percent, with dollars below it when a quantity is known. */
  function createProfitContent(trade) {
    const percent = App.metrics.profitPercent(trade);
    if (percent === null) return create('span', { class: 'muted' }, 'Open');
    const amount = App.metrics.profitAmount(trade);
    return create('span', { class: `profit ${App.format.profitClass(percent)}` },
      App.format.percent(percent),
      amount === null ? null : create('span', { class: 'profit-amount' }, App.format.dollars(amount)));
  }

  /** Builds the status badge. */
  function createStatusContent(trade) {
    const outcome = App.metrics.outcome(trade);
    return create('span', { class: `badge badge-${outcome}` }, App.format.outcome(outcome));
  }

  /** Every column, in order. `key` is also used for sorting and for hiding columns in CSS. */
  const COLUMNS = [
    { key: 'ticker', content: createTickerContent },
    { key: 'direction', content: createDirectionContent },
    { key: 'entryDate', content: (trade) => App.format.date(trade.entryDate) },
    { key: 'entryPrice', numeric: true, content: (trade) => App.format.price(trade.entryPrice) },
    { key: 'stopLoss', numeric: true, content: (trade) => App.format.price(trade.stopLoss) },
    { key: 'takeProfit', numeric: true, content: (trade) => App.format.price(trade.takeProfit) },
    { key: 'exitPrice', numeric: true, content: (trade) => App.format.price(trade.exitPrice) },
    { key: 'profit', numeric: true, content: createProfitContent },
    { key: 'riskReward', numeric: true, content: (trade) => App.format.riskReward(App.metrics.riskReward(trade)) },
    { key: 'status', content: createStatusContent },
    { key: 'chart', content: (trade) => App.chartImage.createThumbnail(trade.imageId) },
  ];

  /** Builds one row. */
  function createRow(trade) {
    return create('tr', { 'data-trade-id': trade.id },
      COLUMNS.map((column) => create('td', { class: `column-${column.key}${column.numeric ? ' numeric' : ''}` }, column.content(trade))));
  }

  /**
   * Manages a table body whose rows come from `buildRow(trade)`. The returned `render(trades)` shows the first rows at once and
   * adds more whenever `sentinel`, an element below the table, comes near the visible area.
   */
  function createRowRenderer(body, sentinel, buildRow) {
    let trades = [];
    let shown = 0;

    /** Adds the next rows. */
    function appendChunk() {
      const next = trades.slice(shown, shown + CHUNK_SIZE);
      body.append(...next.map(buildRow));
      shown += next.length;
      sentinel.hidden = shown >= trades.length;
    }

    const observer = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting || sentinel.hidden) return;
      appendChunk();
      // Observing again reports the new position, in case the sentinel is still in view.
      observer.unobserve(sentinel);
      observer.observe(sentinel);
    }, { rootMargin: '800px' });
    observer.observe(sentinel);

    return function render(newTrades) {
      trades = newTrades;
      shown = 0;
      body.replaceChildren();
      appendChunk();
    };
  }

  App.tradesTable = { createRow, createRowRenderer };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
