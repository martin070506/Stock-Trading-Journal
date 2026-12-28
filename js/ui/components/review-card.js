// Shows one AI review, its loading skeleton, or the reason it is missing.
(function (App) {
  'use strict';

  const { create } = App.dom;

  const VERDICT_LABELS = { good: 'Good decision', mixed: 'Mixed decision', poor: 'Poor decision' };

  /** Builds a titled paragraph. */
  function createTextSection(title, text) {
    return create('section', {}, create('h4', {}, title), create('p', {}, text));
  }

  /** Builds a titled list, or null when it is empty. */
  function createListSection(title, items) {
    if (!items.length) return null;
    return create('section', {}, create('h4', {}, title), create('ul', { class: 'review-list' }, items.map((item) => create('li', {}, item))));
  }

  /** Builds the content of a review. All model text is inserted as plain text. */
  function createReviewBody(review) {
    return create('div', { class: 'review-body' },
      create('p', { class: 'review-headline' }, review.headline),
      create('span', { class: 'badge' }, VERDICT_LABELS[review.verdict]),
      create('div', { class: 'review-columns' },
        createListSection('Strengths', review.strengths),
        createListSection('Weaknesses', review.weaknesses),
        createTextSection('Chart check', review.chart_check),
        createTextSection('What to improve', review.improvement)));
  }

  /** Builds the card heading from our own data, never from the model's answer. */
  function createHeading(trade) {
    const text = `${App.format.direction(trade.direction)}, ${App.format.date(trade.entryDate)}`;
    return create('header', { class: 'review-heading' },
      App.logo.createLogo(trade.ticker),
      create('h3', {}, trade.ticker),
      create('span', { class: 'muted' }, text));
  }

  /** Builds a card for a trade with any content below its heading. */
  function createCard(trade, content) {
    return create('article', { class: 'panel review-card', 'data-review-trade': trade.id }, createHeading(trade), content);
  }

  /** A finished review. */
  function createReviewCard(trade, review) {
    return createCard(trade, createReviewBody(review));
  }

  /** A card whose review is on its way. */
  function createLoadingCard(trade) {
    return createCard(trade, create('div', { class: 'review-body' }, App.skeleton.lines(4)));
  }

  /** A card without a review, with the reason. */
  function createMissingCard(trade, reason) {
    return createCard(trade, create('p', { class: 'muted' }, reason));
  }

  App.reviewCard = { createReviewBody, createReviewCard, createLoadingCard, createMissingCard };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
