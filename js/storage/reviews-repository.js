// The only file with SQL for AI reviews.
(function (App) {
  'use strict';

  /** Saves checked reviews. A trade that was deleted during the run is skipped. */
  function saveAll(reviews, { provider, model }) {
    const now = new Date().toISOString();
    return App.database.write((db) => {
      reviews.forEach((review) => {
        db.run(
          `INSERT INTO reviews (trade_id, provider, model, verdict, content, created_at)
           SELECT id, ?, ?, ?, ?, ? FROM trades WHERE id = ?`,
          [provider, model, review.verdict, JSON.stringify(review), now, review.trade_id],
        );
      });
      App.settings.countChange(db);
    });
  }

  /** Returns the reviews of one trade, newest first, as [{ review, provider, model, createdAt }]. */
  function listForTrade(tradeId) {
    return App.database
      .query('SELECT provider, model, content, created_at FROM reviews WHERE trade_id = ? ORDER BY id DESC', [tradeId])
      .map((row) => ({
        review: JSON.parse(row.content), provider: row.provider, model: row.model, createdAt: row.created_at,
      }));
  }

  /** Returns the ids of all trades that have at least one review. */
  function reviewedTradeIds() {
    return new Set(App.database.query('SELECT DISTINCT trade_id FROM reviews').map((row) => row.trade_id));
  }

  App.reviews = { saveAll, listForTrade, reviewedTradeIds };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
