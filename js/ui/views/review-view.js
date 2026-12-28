// Runs a review and shows it as one continuous list of cards, one per selected trade.
(function (App) {
  'use strict';

  const { find, create } = App.dom;

  /**
   * The review on screen, or null while choosing trades. Holds the trades in the order they
   * were selected, the reviews so far, and the provider settings used from start to finish.
   */
  let session = null;

  /** Returns the card on screen for one trade. */
  function cardFor(tradeId) {
    return find(`#review-cards [data-review-trade="${tradeId}"]`);
  }

  /** Returns the trades that have no review yet. */
  function remainingTrades() {
    return session.trades.filter((trade) => !session.reviews.has(trade.id));
  }

  /** Shows a progress line, and an error line when something went wrong. */
  function showStatus(text, errorText = '') {
    find('#review-status').textContent = text;
    find('#review-error').textContent = errorText;
  }

  /** Shows either the trade selection or the results. */
  function showStage(stage) {
    find('#review-selection').hidden = stage !== 'selection';
    find('#review-results').hidden = stage !== 'results';
  }

  /** Shows the buttons that make sense while running or afterwards. */
  function showActions({ isRunning, retryLabel = null }) {
    find('#review-cancel').hidden = !isRunning;
    find('#review-new').hidden = isRunning;
    find('#review-retry').hidden = isRunning || !retryLabel;
    if (retryLabel) find('#review-retry').textContent = retryLabel;
  }

  /** Shows new reviews at once, then saves them. */
  async function receiveReviews(reviews) {
    if (!reviews.length) return;
    reviews.forEach((review) => {
      session.reviews.set(review.trade_id, review);
      const card = cardFor(review.trade_id);
      const trade = session.trades.find((candidate) => candidate.id === review.trade_id);
      card.replaceWith(App.reviewCard.createReviewCard(trade, review));
    });
    try {
      await App.reviews.saveAll(reviews, { provider: session.provider.id, model: session.model });
      App.dom.announceDataChange();
    } catch (error) {
      // The user already paid for these reviews, so keep them on screen and carry on.
      session.saveError = `Some reviews are shown below but could not be saved. ${error.message}`;
    }
  }

  /** Calls the provider chosen when this review started. */
  function send(request) {
    const { provider, apiKey, model } = session;
    return provider.sendReview({ ...request, apiKey, model });
  }

  /** Builds the summary card. */
  function createSummaryCard({ overview, patterns, focus }) {
    return create('article', { class: 'panel review-card' },
      create('h3', {}, 'Patterns across these trades'),
      create('p', { class: 'review-headline' }, overview),
      patterns.length ? create('ul', { class: 'review-list' }, patterns.map((pattern) => create('li', {}, pattern))) : null,
      focus ? create('p', {}, create('strong', {}, 'Work on next: '), focus) : null,
      create('p', { class: 'field-hint' }, 'This summary is not saved. Each review below is saved with its trade.'));
  }

  /** Asks for the final summary once every trade has a review. Resolves to an error or null. */
  async function addSummary() {
    showStatus('Summarising patterns');
    const container = find('#review-summary');
    container.replaceChildren(create('div', { class: 'panel review-card' }, App.skeleton.lines(4)));
    try {
      const results = session.trades.map((trade) => ({ trade, review: session.reviews.get(trade.id) }));
      const summary = await App.reviewService.summarizeReviews({ results, send, signal: session.controller.signal });
      container.replaceChildren(createSummaryCard(summary));
      session.needsSummary = false;
      return null;
    } catch (error) {
      container.replaceChildren();
      return error;
    }
  }

  /** Shows the final state: complete, cancelled, or failed with a way to continue. */
  function finish({ isCancelled, error }) {
    const missing = remainingTrades();
    const done = session.trades.length - missing.length;
    const reason = isCancelled ? 'Cancelled before this trade was reviewed.' : 'This trade could not be reviewed.';
    missing.forEach((trade) => cardFor(trade.id).replaceWith(App.reviewCard.createMissingCard(trade, reason)));
    const status = `${isCancelled ? 'Cancelled. ' : ''}${done} of ${App.format.count(session.trades.length, 'trade')} reviewed.`;
    showStatus(status, [error && error.message, session.saveError].filter(Boolean).join(' '));
    let retryLabel = null;
    if (missing.length) retryLabel = isCancelled ? 'Review the rest' : 'Retry failed';
    else if (session.needsSummary) retryLabel = 'Retry summary';
    showActions({ isRunning: false, retryLabel });
  }

  /** Sends batches, then the summary if one is due. Used for the first run and for retries. */
  async function run(batches) {
    session.controller = new AbortController();
    session.saveError = '';
    showActions({ isRunning: true });
    showStatus('');
    batches.flat().forEach((trade) => cardFor(trade.id).replaceWith(App.reviewCard.createLoadingCard(trade)));
    const { signal } = session.controller;
    const result = await App.reviewService.runReviews({
      batches,
      send,
      signal,
      loadImage: App.images.get,
      onProgress: ({ from, to, total }) => showStatus(from === to ? `Reviewing ${from} of ${total}` : `Reviewing ${from}\u2013${to} of ${total}`),
      onReviews: receiveReviews,
    });
    if (session.needsSummary && !signal.aborted && !remainingTrades().length) {
      result.error = await addSummary();
      result.isCancelled = signal.aborted;
      if (signal.aborted) result.error = null;
    }
    finish(result);
  }

  /** Starts a new review. */
  function start(batches) {
    const trades = batches.flat();
    session = { ...App.aiSettings.current(), trades, reviews: new Map(), needsSummary: batches.length > 1 };
    find('#review-summary').replaceChildren();
    find('#review-cards').replaceChildren(...trades.map(App.reviewCard.createLoadingCard));
    showStage('results');
    window.scrollTo(0, 0);
    find('#review-cancel').focus();
    run(batches);
  }

  /** Sends the trades that have no review yet, with the key and model chosen now. */
  async function retry() {
    Object.assign(session, App.aiSettings.current());
    if (!session.apiKey) {
      showStatus('', 'Add an API key in Settings first.');
      return;
    }
    run(App.batching.createBatches(remainingTrades(), await App.images.sizes()));
  }

  /** Goes back to choosing trades. */
  function startOver() {
    session = null;
    showStage('selection');
    App.reviewSelection.refresh();
  }

  /** Connects the view. Call once at startup. */
  function setUp() {
    App.reviewSelection.setUp({ onStart: start });
    find('#review-cancel').addEventListener('click', () => session.controller.abort());
    find('#review-retry').addEventListener('click', retry);
    find('#review-new').addEventListener('click', startOver);
  }

  App.reviewView = { setUp };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
