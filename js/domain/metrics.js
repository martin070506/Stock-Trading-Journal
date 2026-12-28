// Everything calculated from a trade. None of these results are stored.
(function (App) {
  'use strict';

  /** A trade is open while it has no exit price. */
  function isOpen(trade) {
    return trade.exitPrice === null || trade.exitPrice === undefined;
  }

  /** Returns how far the price moved in the trade's favour, per share. Null while open. */
  function favourableMove(trade) {
    if (isOpen(trade)) return null;
    return trade.direction === 'long' ? trade.exitPrice - trade.entryPrice : trade.entryPrice - trade.exitPrice;
  }

  /** Returns profit or loss in percent. Positive means the trade made money. Null while open. */
  function profitPercent(trade) {
    return isOpen(trade) ? null : (favourableMove(trade) / trade.entryPrice) * 100;
  }

  /** Returns profit or loss in dollars. Null while open or when no quantity was entered. */
  function profitAmount(trade) {
    return isOpen(trade) || !trade.quantity ? null : favourableMove(trade) * trade.quantity;
  }

  /** Returns reward divided by risk. Null without a take profit, or when the stop equals the entry. */
  function riskReward(trade) {
    const risk = Math.abs(trade.entryPrice - trade.stopLoss);
    if (!trade.takeProfit || risk === 0) return null;
    return Math.abs(trade.takeProfit - trade.entryPrice) / risk;
  }

  /** Returns 'open', 'winner', 'loser' or 'breakeven'. */
  function outcome(trade) {
    if (isOpen(trade)) return 'open';
    const move = favourableMove(trade);
    if (move > 0) return 'winner';
    return move < 0 ? 'loser' : 'breakeven';
  }

  App.metrics = { isOpen, profitPercent, profitAmount, riskReward, outcome };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
