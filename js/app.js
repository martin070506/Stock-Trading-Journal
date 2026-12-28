// Startup and view switching. Loaded last.
(function (App) {
  'use strict';

  const { find } = App.dom;

  const LOCK_NAME = 'stock-notebook';
  // A reloading page may hold its lock for a moment, so wait briefly before giving up.
  const LOCK_WAIT_MS = 1500;

  /** Takes the single-tab lock and keeps it until the page closes. Resolves to false if taken. */
  function acquireTabLock() {
    return new Promise((resolve, reject) => {
      const holdForever = () => {
        resolve(true);
        return new Promise(() => {});
      };
      navigator.locks
        .request(LOCK_NAME, { signal: AbortSignal.timeout(LOCK_WAIT_MS) }, holdForever)
        .catch((error) => (['TimeoutError', 'AbortError'].includes(error.name) ? resolve(false) : reject(error)));
    });
  }

  /** Replaces the app with a full-page message. */
  function showBlockingMessage(title, text) {
    find('#app').hidden = true;
    find('#blocking-title').textContent = title;
    find('#blocking-text').textContent = text;
    find('#blocking-message').hidden = false;
  }

  /** Shows one view, hides the others and marks its navigation button. */
  function showView(name) {
    document.querySelectorAll('[data-view]').forEach((view) => {
      view.hidden = view.dataset.view !== name;
    });
    document.querySelectorAll('[data-show-view]').forEach((button) => {
      if (button.dataset.showView === name) button.setAttribute('aria-current', 'page');
      else button.removeAttribute('aria-current');
    });
    window.scrollTo(0, 0);
    document.dispatchEvent(new CustomEvent('notebook:view-shown', { detail: name }));
  }

  /** Connects the navigation buttons. */
  function setUpNavigation() {
    find('.app-nav').addEventListener('click', (event) => {
      const button = event.target.closest('[data-show-view]');
      if (button) showView(button.dataset.showView);
    });
  }

  /** Opens the saved data and starts every view. */
  async function start() {
    if (!(await acquireTabLock())) {
      showBlockingMessage(
        'Stock Notebook is already open in another tab',
        'Two open tabs could overwrite each other. Use the other tab, or close it and reload this one.',
      );
      return;
    }
    await App.database.open();
    await App.images.removeUnused();
    setUpNavigation();
    App.tradeForm.setUp();
    App.closeTrade.setUp();
    App.tradeDetail.setUp();
    App.tradesView.setUp();
    App.reviewView.setUp();
    App.settingsView.setUp();
    App.backupPanel.setUp();
    showView('trades');
    document.body.dataset.ready = 'true';
  }

  App.navigation = { showView };

  start().catch((error) => {
    showBlockingMessage(
      'Your notebook could not be opened',
      `${error.message} Your saved data has not been changed. Reload the page to try again.`,
    );
  });
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
