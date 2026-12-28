// Filtering, sorting and summarising lists of trades.
(function (App) {
  'use strict';

  const RECENT_DAYS = 30;

  /** The filter state that shows every trade. Dates are YYYY-MM-DD, empty strings mean "any". */
  const NO_FILTERS = Object.freeze({
    recentOnly: false, outcome: '', direction: '', from: '', to: '', search: '',
  });

  /** Says whether any filter is active. */
  function hasFilters(filters) {
    return Object.keys(NO_FILTERS).some((key) => filters[key] !== NO_FILTERS[key]);
  }

  /** Says whether a trade was entered in the last 30 days. */
  function isRecent(trade, today) {
    return trade.entryDate >= App.dates.addDays(today, -RECENT_DAYS);
  }

  /** Says whether the ticker or company name contains the search text. */
  function matchesSearch(trade, search) {
    const text = search.trim().toLowerCase();
    return trade.ticker.toLowerCase().includes(text) || (trade.companyName || '').toLowerCase().includes(text);
  }

  /** Returns the trades that match every active filter. Dates compare as text because they are ISO dates. */
  function filterTrades(trades, filters, today) {
    return trades.filter((trade) => (!filters.recentOnly || isRecent(trade, today))
      && (!filters.outcome || App.metrics.outcome(trade) === filters.outcome)
      && (!filters.direction || trade.direction === filters.direction)
      && (!filters.from || trade.entryDate >= filters.from)
      && (!filters.to || trade.entryDate <= filters.to)
      && matchesSearch(trade, filters.search));
  }

  /** Sort values that are not plain properties of a trade. */
  const SORT_VALUES = {
    profit: (trade) => App.metrics.profitPercent(trade),
    riskReward: (trade) => App.metrics.riskReward(trade),
    status: (trade) => App.metrics.outcome(trade),
  };

  /** Compares two values of the same type. */
  function compareValues(a, b) {
    if (a === b) return 0;
    return a < b ? -1 : 1;
  }

  /** Returns a sorted copy. Missing values always come last, and equal ones show the newest first. */
  function sortTrades(trades, { key, descending }) {
    const valueOf = SORT_VALUES[key] || ((trade) => trade[key]);
    return trades
      .map((trade) => ({ trade, value: valueOf(trade) }))
      .sort((a, b) => {
        if (a.value === null || b.value === null) {
          return (a.value === null) - (b.value === null) || b.trade.id - a.trade.id;
        }
        const order = compareValues(a.value, b.value);
        return (descending ? -order : order) || b.trade.id - a.trade.id;
      })
      .map((item) => item.trade);
  }

  /** Summarises trades. Win rate and average use closed trades only and are null when there are none. */
  function summarize(trades) {
    const closed = trades.filter((trade) => !App.metrics.isOpen(trade));
    const winners = closed.filter((trade) => App.metrics.outcome(trade) === 'winner');
    const totalPercent = closed.reduce((sum, trade) => sum + App.metrics.profitPercent(trade), 0);
    return {
      count: trades.length,
      closedCount: closed.length,
      winRate: closed.length ? (winners.length / closed.length) * 100 : null,
      averagePercent: closed.length ? totalPercent / closed.length : null,
    };
  }

  /** The quick picks of the review selection. Each says whether a trade should be ticked. */
  const QUICK_PICKS = {
    all: () => true,
    losers: (trade) => App.metrics.outcome(trade) === 'loser',
    winners: (trade) => App.metrics.outcome(trade) === 'winner',
    open: (trade) => App.metrics.isOpen(trade),
    recent: (trade, { today }) => isRecent(trade, today),
    unreviewed: (trade, { reviewedIds }) => !reviewedIds.has(trade.id),
    none: () => false,
  };

  /** Returns the ids of the trades a quick pick selects. */
  function pickTradeIds(trades, pick, context) {
    return trades.filter((trade) => QUICK_PICKS[pick](trade, context)).map((trade) => trade.id);
  }

  App.filters = { NO_FILTERS, hasFilters, filterTrades, sortTrades, summarize, pickTradeIds };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
