// Opens native <dialog> elements and provides a reusable confirmation dialog.
(function (App) {
  'use strict';

  const { find } = App.dom;

  /**
   * Opens a modal dialog. The browser keeps focus inside it and returns focus afterwards.
   * `mayClose` can return (or resolve to) false to keep the dialog open, for example when
   * there is unsaved input. It is asked for Escape and for [data-close-dialog] buttons.
   */
  function open(dialog, { mayClose = () => true, onClose = () => {} } = {}) {
    const listeners = new AbortController();
    const { signal } = listeners;

    /** Closes the dialog if `mayClose` agrees. */
    async function requestClose() {
      if (await mayClose()) dialog.close();
    }

    dialog.addEventListener('keydown', (event) => {
      if (event.key !== 'Escape' || event.defaultPrevented) return;
      // The browser's own Escape handling cannot always be stopped later, so stop it here.
      event.preventDefault();
      requestClose();
    }, { signal });
    dialog.addEventListener('click', (event) => {
      if (event.target.closest('[data-close-dialog]')) requestClose();
    }, { signal });
    dialog.addEventListener('close', () => {
      listeners.abort();
      onClose();
    }, { signal });

    dialog.showModal();
    dialog.scrollTop = 0;
  }

  /** Asks a yes/no question. Resolves to true only when the user confirms. */
  function confirm({ title, text, confirmLabel, destructive = false }) {
    const dialog = find('#confirm-dialog');
    const button = find('#confirm-accept');
    find('#confirm-title').textContent = title;
    find('#confirm-text').textContent = text;
    button.textContent = confirmLabel;
    button.classList.toggle('button-destructive', destructive);
    button.classList.toggle('button-primary', !destructive);
    return new Promise((resolve) => {
      let accepted = false;
      const accept = () => {
        accepted = true;
        dialog.close();
      };
      button.addEventListener('click', accept);
      open(dialog, {
        onClose: () => {
          button.removeEventListener('click', accept);
          resolve(accepted);
        },
      });
    });
  }

  App.dialog = { open, confirm };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
