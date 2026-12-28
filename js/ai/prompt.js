// The prompts sent to the AI and the JSON schemas its answers must follow.
(function (App) {
  'use strict';

  const VERDICTS = ['good', 'mixed', 'poor'];

  const REVIEW_SYSTEM_PROMPT = `You are an experienced trading coach reviewing entries in a trader's private journal.
Judge the quality of each decision, not the result. A losing trade can be a good
decision and a winning trade can be a poor one.

For each trade you receive its details, the trader's own reason for entering, and a
screenshot of the chart. Assess:
1. Whether the chart supports the stated reason. Name the pattern or level you can
   actually see. If the chart contradicts the reason, or is unreadable, say so.
2. Whether the entry was well timed relative to that setup.
3. Whether the stop loss sits at a level that would prove the idea wrong.
4. Whether the target is realistic and the risk/reward worthwhile. If no target was
   set, comment on that.
5. The one change that would have improved this trade most.

Prices given as data are exact. Do not invent prices, indicators, news or events that
are not in the data or visible on the chart. For open trades, review the plan and do
not predict the outcome. Be direct, specific and respectful, in plain language. This
is feedback on past decisions, not financial advice.

Return exactly one review for every trade_id you were given.`;

  const SUMMARY_SYSTEM_PROMPT = `You are an experienced trading coach. You receive reviews of individual trades from one
trader's private journal. Describe the patterns across them: what the trader does well
repeatedly, which mistakes come back, and the one habit most worth working on next.

Judge decisions, not results. Use only what the reviews say, and name the tickers that
show each pattern. If the trades have little in common, say so. Be direct, specific and
respectful, in plain language. This is feedback on past decisions, not financial advice.`;

  /** Builds a strict object schema in which every property is required. */
  function objectSchema(properties) {
    return { type: 'object', properties, required: Object.keys(properties), additionalProperties: false };
  }

  const TEXT = { type: 'string' };
  const TEXT_LIST = { type: 'array', items: TEXT };

  const REVIEW_SCHEMA = objectSchema({
    reviews: {
      type: 'array',
      items: objectSchema({
        trade_id: { type: 'integer' },
        verdict: { type: 'string', enum: VERDICTS },
        headline: { ...TEXT, description: 'One sentence with the main judgement, naming the ticker and direction.' },
        strengths: { ...TEXT_LIST, description: 'Up to three short points.' },
        weaknesses: { ...TEXT_LIST, description: 'Up to three short points.' },
        chart_check: { ...TEXT, description: 'Whether the image supports the stated reason.' },
        improvement: { ...TEXT, description: 'One concrete change.' },
      }),
    },
  });

  const SUMMARY_SCHEMA = objectSchema({
    overview: { ...TEXT, description: 'Two or three sentences.' },
    patterns: { ...TEXT_LIST, description: 'Up to five short points about recurring strengths and mistakes.' },
    focus: { ...TEXT, description: 'The one habit to work on next.' },
  });

  /** Writes a number for the model, or a fallback when there is none. */
  function numberOr(value, fallback) {
    return value === null ? fallback : String(Number(value.toFixed(4)));
  }

  /** Describes one trade as text. */
  function describeTrade(trade) {
    const { metrics } = App;
    const isOpen = metrics.isOpen(trade);
    return [
      `trade_id: ${trade.id}`,
      `Ticker: ${trade.ticker}${trade.companyName ? ` (${trade.companyName})` : ''}`,
      `Direction: ${trade.direction}`,
      `Status: ${isOpen ? 'open' : 'closed'}`,
      `Entry: ${trade.entryPrice} on ${trade.entryDate}`,
      `Stop loss: ${trade.stopLoss}`,
      `Take profit: ${trade.takeProfit === null ? 'not set' : trade.takeProfit}`,
      `Risk/reward: ${numberOr(metrics.riskReward(trade), 'not available')}`,
      `Exit: ${isOpen ? 'still open' : `${trade.exitPrice} on ${trade.exitDate}`}`,
      `P/L: ${isOpen ? 'still open' : `${numberOr(metrics.profitPercent(trade))}%`}`,
      `Trader's reason for entering:\n${trade.entryReason}`,
    ].join('\n');
  }

  /**
   * Builds the user message for a batch: each trade's data directly before its own image.
   * `items` is [{ trade, image }], where image is { mimeType, data } or null if it is missing.
   */
  function buildReviewParts(items) {
    return items.flatMap(({ trade, image }) => {
      const label = image ? `Chart for trade_id ${trade.id}:` : `The chart for trade_id ${trade.id} is missing.`;
      const text = { type: 'text', text: `${describeTrade(trade)}\n\n${label}` };
      return image ? [text, { type: 'image', ...image }] : [text];
    });
  }

  /** Builds the text-only message for the final summary from [{ trade, review }]. */
  function buildSummaryParts(results) {
    const lines = results.map(({ trade, review }) => JSON.stringify({
      ticker: trade.ticker,
      direction: trade.direction,
      entry_date: trade.entryDate,
      outcome: App.metrics.outcome(trade),
      verdict: review.verdict,
      headline: review.headline,
      strengths: review.strengths,
      weaknesses: review.weaknesses,
      improvement: review.improvement,
    }));
    return [{ type: 'text', text: `Reviews of ${results.length} trades, one per line:\n${lines.join('\n')}` }];
  }

  App.prompt = {
    VERDICTS, REVIEW_SYSTEM_PROMPT, SUMMARY_SYSTEM_PROMPT, REVIEW_SCHEMA, SUMMARY_SCHEMA, buildReviewParts, buildSummaryParts,
  };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
