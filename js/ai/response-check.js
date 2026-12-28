// Checks what a model returned before anything is saved or shown.
(function (App) {
  'use strict';

  /** Returns trimmed text, or an empty string for anything that is not text. */
  function cleanText(value) {
    return typeof value === 'string' ? value.trim() : '';
  }

  /** Returns the non-empty texts of a list, or an empty list for anything else. */
  function cleanList(value) {
    return Array.isArray(value) ? value.map(cleanText).filter(Boolean) : [];
  }

  /** Returns a clean review, or null when an essential part is missing. */
  function cleanReview(entry) {
    if (!entry || typeof entry !== 'object') return null;
    const review = {
      trade_id: Number(entry.trade_id),
      verdict: entry.verdict,
      headline: cleanText(entry.headline),
      strengths: cleanList(entry.strengths),
      weaknesses: cleanList(entry.weaknesses),
      chart_check: cleanText(entry.chart_check),
      improvement: cleanText(entry.improvement),
    };
    const isComplete = App.prompt.VERDICTS.includes(review.verdict) && review.headline && review.chart_check && review.improvement;
    return isComplete ? review : null;
  }

  /**
   * Checks a batch answer. Unknown ids, repeated ids and incomplete entries are left out.
   * Returns { reviews, missingIds }, both in the order of `expectedIds`.
   */
  function checkReviews(answer, expectedIds) {
    const entries = answer && Array.isArray(answer.reviews) ? answer.reviews : [];
    const byId = new Map();
    entries.map(cleanReview).filter(Boolean).forEach((review) => {
      if (!byId.has(review.trade_id)) byId.set(review.trade_id, review);
    });
    return {
      reviews: expectedIds.filter((id) => byId.has(id)).map((id) => byId.get(id)),
      missingIds: expectedIds.filter((id) => !byId.has(id)),
    };
  }

  /** Returns a clean summary, or null when it says nothing. */
  function checkSummary(answer) {
    const { overview, patterns, focus } = answer || {};
    const summary = { overview: cleanText(overview), patterns: cleanList(patterns), focus: cleanText(focus) };
    return summary.overview ? summary : null;
  }

  App.responseCheck = { checkReviews, checkSummary };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
