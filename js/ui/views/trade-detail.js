// The dialog with everything about one trade, plus Edit, Close trade and Delete.
(function (App) {
  'use strict';

  const { find, create } = App.dom;

  let trade = null;
  let releaseImage = () => {};

  /** Builds one label and value pair. */
  function createFact(label, value, className = '') {
    return create('div', { class: 'fact' }, create('dt', {}, label), create('dd', { class: className }, value));
  }

  /** Builds the list of numbers. */
  function createFacts() {
    const { format, metrics } = App;
    const profit = metrics.profitPercent(trade);
    const amount = metrics.profitAmount(trade);
    return [
      createFact('Status', format.outcome(metrics.outcome(trade))),
      createFact('Direction', format.direction(trade.direction)),
      createFact('Entry date', format.date(trade.entryDate)),
      createFact('Entry price', format.price(trade.entryPrice)),
      createFact('Stop loss', format.price(trade.stopLoss)),
      createFact('Take profit', format.price(trade.takeProfit)),
      createFact('Risk/reward', format.riskReward(metrics.riskReward(trade))),
      createFact('Quantity', format.quantity(trade.quantity)),
      createFact('Exit date', format.date(trade.exitDate)),
      createFact('Exit price', format.price(trade.exitPrice)),
      createFact('P/L %', metrics.isOpen(trade) ? 'Open' : format.percent(profit), format.profitClass(profit)),
      amount === null ? null : createFact('P/L $', format.dollars(amount), format.profitClass(amount)),
    ].filter(Boolean);
  }

  /** Builds one saved review with its date and model. */
  function createPastReview({ review, provider, model, createdAt }) {
    const source = App.providers[provider] ? App.providers[provider].label : provider;
    return create('article', { class: 'past-review' },
      create('p', { class: 'field-hint' }, `${App.format.dateTime(createdAt)}, ${source} (${model})`),
      App.reviewCard.createReviewBody(review));
  }

  /** Shows the saved AI reviews, newest first. */
  function showReviews() {
    const reviews = App.reviews.listForTrade(trade.id);
    find('#detail-reviews').hidden = reviews.length === 0;
    find('#detail-review-list').replaceChildren(...reviews.map(createPastReview));
  }

  /** Shows the chart image. */
  async function showChart() {
    const frame = find('#detail-chart');
    delete frame.dataset.zoomed;
    frame.setAttribute('aria-pressed', 'false');
    const shownTrade = trade;
    const release = await App.chartImage.showFullImage(frame, trade.imageId, `Chart for the ${trade.ticker} ${trade.direction} trade`);
    if (shownTrade === trade) releaseImage = release;
    else release();
  }

  /** Opens the detail of one trade. */
  function open(tradeId) {
    trade = App.trades.find(tradeId);
    if (!trade) return;
    find('#detail-title').textContent = trade.ticker;
    find('#detail-company').textContent = trade.companyName || '';
    find('#detail-logo').replaceChildren(App.logo.createLogo(trade.ticker));
    find('#detail-facts').replaceChildren(...createFacts());
    find('#detail-reason').textContent = trade.entryReason;
    find('#detail-close-trade').hidden = !App.metrics.isOpen(trade);
    showReviews();
    showChart();
    App.dialog.open(find('#detail-dialog'), {
      onClose: () => {
        trade = null;
        releaseImage();
        releaseImage = () => {};
      },
    });
  }

  /** Closes the detail and hands its trade to another dialog. */
  function continueWith(openNext) {
    const current = trade;
    find('#detail-dialog').close();
    openNext(current);
  }

  /** Puts a deleted trade back. */
  async function undoDelete(snapshot) {
    try {
      await App.trades.restore(snapshot);
      App.dom.announceDataChange();
    } catch (error) {
      App.toast.show(error.message);
    }
  }

  /** Deletes the image for good. A failure is harmless: the next startup removes unused images. */
  async function discardImages(snapshot) {
    try {
      await App.images.remove(snapshot.imageIds);
    } catch {
      App.toast.show('The deleted chart image is still stored. It will be removed the next time you open the app.');
    }
  }

  /** Deletes a trade and offers Undo. */
  async function deleteTrade(deletedTrade) {
    try {
      const snapshot = await App.trades.remove(deletedTrade.id);
      App.dom.announceDataChange();
      App.toast.show(`${deletedTrade.ticker} trade deleted`, {
        actionLabel: 'Undo',
        onAction: () => undoDelete(snapshot),
        onExpire: () => discardImages(snapshot),
      });
    } catch (error) {
      App.toast.show(error.message);
    }
  }

  /** Switches the chart between fitting the dialog and its actual size. */
  function toggleZoom() {
    const frame = find('#detail-chart');
    const isZoomed = frame.dataset.zoomed === 'true';
    frame.dataset.zoomed = String(!isZoomed);
    frame.setAttribute('aria-pressed', String(!isZoomed));
  }

  /** Connects the dialog. Call once at startup. */
  function setUp() {
    find('#detail-edit').addEventListener('click', () => continueWith(App.tradeForm.open));
    find('#detail-close-trade').addEventListener('click', () => continueWith(App.closeTrade.open));
    find('#detail-delete').addEventListener('click', () => continueWith(deleteTrade));
    find('#detail-chart').addEventListener('click', toggleZoom);
  }

  App.tradeDetail = { setUp, open };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
