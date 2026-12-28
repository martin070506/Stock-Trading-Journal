// Tests for js/domain: metrics, validation, filters, dates and ticker search.
(function (App) {
  'use strict';

  const { group } = App.tests;
  const { metrics, validation, filters, dates, tickerSearch } = App;

  const LONG = { id: 1, ticker: 'AAA', companyName: 'Alpha', direction: 'long', entryDate: '2026-03-10', entryPrice: 100, stopLoss: 95, takeProfit: 115, quantity: 10, exitPrice: 110, exitDate: '2026-03-12' };
  const SHORT = { id: 2, ticker: 'BBB', companyName: null, direction: 'short', entryDate: '2026-01-05', entryPrice: 200, stopLoss: 210, takeProfit: 170, quantity: null, exitPrice: 220, exitDate: '2026-01-09' };
  const OPEN = { id: 3, ticker: 'CCC', companyName: 'Gamma', direction: 'long', entryDate: '2026-03-20', entryPrice: 50, stopLoss: 45, takeProfit: null, quantity: null, exitPrice: null, exitDate: null };
  const FLAT = { ...SHORT, id: 4, ticker: 'DDD', exitPrice: 200 };
  const ALL = [LONG, SHORT, OPEN, FLAT];
  const TODAY = '2026-03-25';

  const LONG_INPUT = { ticker: ' nvda ', direction: 'long', entryDate: '2026-03-10', entryPrice: '100', stopLoss: '95', takeProfit: '', quantity: '', entryReason: ' Bounce ', image: { id: 'x' } };
  const SHORT_INPUT = { ...LONG_INPUT, direction: 'short', stopLoss: '105' };

  /** Returns the ids of the trades that pass some filters. */
  function filteredIds(changes) {
    return filters.filterTrades(ALL, { ...filters.NO_FILTERS, ...changes }, TODAY).map((trade) => trade.id);
  }

  group('Metrics', {
    'long profit in percent and dollars': (assert) => {
      assert.close(metrics.profitPercent(LONG), 10);
      assert.close(metrics.profitAmount(LONG), 100);
    },
    'long loss': (assert) => assert.close(metrics.profitPercent({ ...LONG, exitPrice: 90 }), -10),
    'short loss when the price rises': (assert) => assert.close(metrics.profitPercent(SHORT), -10),
    'short profit when the price falls': (assert) => {
      assert.close(metrics.profitPercent({ ...SHORT, exitPrice: 150 }), 25);
      assert.close(metrics.profitAmount({ ...SHORT, exitPrice: 150, quantity: 4 }), 200);
    },
    'risk/reward for a long and a short': (assert) => {
      assert.close(metrics.riskReward(LONG), 3);
      assert.close(metrics.riskReward(SHORT), 3);
    },
    'no risk/reward without a take profit or without risk': (assert) => {
      assert.equal(metrics.riskReward(OPEN), null);
      assert.equal(metrics.riskReward({ ...LONG, stopLoss: 100 }), null);
    },
    'no dollar profit without a quantity': (assert) => assert.equal(metrics.profitAmount(SHORT), null),
    'open trades have no profit': (assert) => {
      assert.equal(metrics.profitPercent(OPEN), null);
      assert.equal(metrics.profitAmount({ ...OPEN, quantity: 5 }), null);
    },
    'outcomes, including breakeven': (assert) => {
      assert.equal(ALL.map(metrics.outcome), ['winner', 'loser', 'open', 'breakeven']);
    },
  });

  group('Validation', {
    'a minimal long and short are valid': (assert) => {
      assert.equal(validation.validateTrade(LONG_INPUT, 'create').errors, {});
      assert.equal(validation.validateTrade(SHORT_INPUT, 'create').errors, {});
    },
    'values are cleaned and optional fields become null': (assert) => {
      const { trade } = validation.validateTrade(LONG_INPUT, 'create');
      assert.equal([trade.ticker, trade.entryPrice, trade.takeProfit, trade.quantity, trade.entryReason], ['NVDA', 100, null, null, 'Bounce']);
    },
    'every required field is reported when empty': (assert) => {
      const { errors } = validation.validateTrade({}, 'create');
      assert.equal(Object.keys(errors), ['ticker', 'direction', 'entryDate', 'entryPrice', 'stopLoss', 'entryReason', 'image']);
    },
    'the stop loss must be on the losing side': (assert) => {
      assert.ok(validation.validateTrade({ ...LONG_INPUT, stopLoss: '105' }, 'create').errors.stopLoss);
      assert.equal(validation.validateTrade({ ...SHORT_INPUT, stopLoss: '95' }, 'create').errors.stopLoss, 'For a short, the stop loss must be above your entry price.');
      assert.ok(validation.validateTrade({ ...LONG_INPUT, stopLoss: '100' }, 'create').errors.stopLoss);
    },
    'the take profit must be on the winning side': (assert) => {
      assert.ok(validation.validateTrade({ ...LONG_INPUT, takeProfit: '99' }, 'create').errors.takeProfit);
      assert.ok(validation.validateTrade({ ...SHORT_INPUT, takeProfit: '101' }, 'edit').errors.takeProfit);
    },
    'a moved stop is only a warning when editing': (assert) => {
      const result = validation.validateTrade({ ...LONG_INPUT, stopLoss: '105' }, 'edit');
      assert.equal(result.errors, {});
      assert.ok(result.warnings.stopLoss);
    },
    'numbers: accepted and rejected forms': (assert) => {
      const accepted = ['182.50', '.5', '5.', '1,250.75', '1,000,000'].map(validation.parsePositiveNumber);
      assert.equal(accepted, [182.5, 0.5, 5, 1250.75, 1000000]);
      const rejected = ['0', '-5', 'abc', '12,5', '1e5', '1.2.3', ''].map(validation.parsePositiveNumber);
      assert.ok(rejected.every((value) => value === null));
    },
    'tickers: foreign symbols pass, sentences do not': (assert) => {
      assert.equal(validation.validateTrade({ ...LONG_INPUT, ticker: '7203.t' }, 'create').trade.ticker, '7203.T');
      assert.ok(validation.validateTrade({ ...LONG_INPUT, ticker: 'apple inc' }, 'create').errors.ticker);
    },
    'closing needs a price and a date, not before the entry': (assert) => {
      const missing = validation.validateTrade(LONG_INPUT, 'close').errors;
      assert.equal(Object.keys(missing), ['exitPrice', 'exitDate']);
      const early = validation.validateTrade({ ...LONG_INPUT, exitPrice: '110', exitDate: '2026-03-09' }, 'close').errors;
      assert.equal(Object.keys(early), ['exitDate']);
      assert.equal(validation.validateTrade({ ...LONG_INPUT, exitPrice: '110', exitDate: '2026-03-10' }, 'close').errors, {});
    },
    'an edited exit needs both values or neither': (assert) => {
      assert.ok(validation.validateTrade({ ...LONG_INPUT, exitDate: '2026-03-12' }, 'edit').errors.exitPrice);
      assert.ok(validation.validateTrade({ ...LONG_INPUT, exitPrice: '110' }, 'edit').errors.exitDate);
    },
  });

  group('Dates', {
    'dates are local, not UTC': (assert) => {
      const date = dates.parseLocalDate('2026-01-05');
      assert.equal([date.getFullYear(), date.getMonth(), date.getDate(), date.getHours()], [2026, 0, 5, 0]);
    },
    'impossible dates are rejected': (assert) => assert.equal(['2026-02-30', '2026-13-01', 'soon', ''].map(dates.parseLocalDate), [null, null, null, null]),
    'days are added across months': (assert) => assert.equal(dates.addDays('2026-03-15', -30), '2026-02-13'),
  });

  group('Filters', {
    'no filters show everything': (assert) => {
      assert.equal(filteredIds({}), [1, 2, 3, 4]);
      assert.equal(filters.hasFilters(filters.NO_FILTERS), false);
    },
    'last 30 days, including the first day': (assert) => {
      assert.equal(filteredIds({ recentOnly: true }), [1, 3]);
      const boundary = [{ ...LONG, entryDate: '2026-02-23' }, { ...LONG, entryDate: '2026-02-22' }];
      assert.equal(filters.filterTrades(boundary, { ...filters.NO_FILTERS, recentOnly: true }, TODAY).length, 1);
    },
    'open, winners and losers leave out breakeven': (assert) => {
      assert.equal([filteredIds({ outcome: 'open' }), filteredIds({ outcome: 'winner' }), filteredIds({ outcome: 'loser' })], [[3], [1], [2]]);
    },
    'filters combine': (assert) => assert.equal(filteredIds({ direction: 'long', recentOnly: true, outcome: 'open' }), [3]),
    'a date range includes both ends': (assert) => assert.equal(filteredIds({ from: '2026-01-05', to: '2026-03-10' }), [1, 2, 4]),
    'search finds tickers and company names': (assert) => {
      assert.equal(filteredIds({ search: 'bb' }), [2]);
      assert.equal(filteredIds({ search: 'gamma' }), [3]);
    },
    'missing values sort last in both directions': (assert) => {
      const order = (descending) => filters.sortTrades(ALL, { key: 'profit', descending }).map((trade) => trade.id);
      assert.equal(order(true), [1, 4, 2, 3]);
      assert.equal(order(false), [2, 4, 1, 3]);
    },
    'the summary counts closed trades only': (assert) => {
      const summary = filters.summarize(ALL);
      assert.equal([summary.count, summary.closedCount], [4, 3]);
      assert.close(summary.winRate, 100 / 3);
      assert.close(summary.averagePercent, 0);
      assert.equal(filters.summarize([OPEN]).winRate, null);
    },
    'quick picks for the review': (assert) => {
      const context = { today: TODAY, reviewedIds: new Set([1, 2]) };
      const picks = ['all', 'losers', 'winners', 'open', 'recent', 'unreviewed', 'none'];
      assert.equal(picks.map((pick) => filters.pickTradeIds(ALL, pick, context)), [[1, 2, 3, 4], [2], [1], [3], [1, 3], [3, 4], []]);
    },
  });

  group('Ticker search', {
    'exact ticker, then prefix, then company name': (assert) => {
      const entries = tickerSearch.parseTickerData('CAR|Avis Budget|Nasdaq\nCARR|Carrier Global|NYSE\nKMX|CarMax|NYSE\nXYZ|Used car shop|NYSE\nT|AT&T|NYSE');
      assert.equal(tickerSearch.searchTickers(entries, 'car', 8).map((entry) => entry.symbol), ['CAR', 'CARR', 'KMX', 'XYZ']);
      assert.equal(tickerSearch.searchTickers(entries, 'car', 2).length, 2);
      assert.equal(tickerSearch.searchTickers(entries, '  ', 8), []);
    },
    'the shipped list has stocks and ETFs': (assert) => {
      const entries = tickerSearch.parseTickerData(App.tickerData);
      assert.equal(['AAPL', 'SPY'].map((symbol) => Boolean(tickerSearch.findTicker(entries, symbol))), [true, true]);
      assert.equal(tickerSearch.searchTickers(entries, 'aapl', 8)[0].symbol, 'AAPL');
      assert.ok(tickerSearch.searchTickers(entries, 'micro', 8).some((entry) => entry.symbol === 'MSFT'));
    },
  });
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
