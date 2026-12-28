// Short messages at the bottom of the screen, with an optional action such as Undo.
(function (App) {
  'use strict';

  const { find, create } = App.dom;

  const MESSAGE_MS = 4000;
  const ACTION_MS = 10000;

  /**
   * Shows a message. `onAction` runs if the user presses the action button; `onExpire` runs
   * if they do not. The timer pauses while the pointer or keyboard focus is on the toast.
   */
  function show(message, { actionLabel, onAction, onExpire = () => {} } = {}) {
    const toast = create('div', { class: 'toast' }, create('span', {}, message));
    const duration = actionLabel ? ACTION_MS : MESSAGE_MS;
    let timer = null;

    /** Removes the toast after its time is up. */
    function startTimer() {
      clearTimeout(timer);
      timer = setTimeout(() => {
        toast.remove();
        onExpire();
      }, duration);
    }

    if (actionLabel) {
      const button = create('button', { type: 'button', class: 'link-button' }, actionLabel);
      button.addEventListener('click', () => {
        clearTimeout(timer);
        toast.remove();
        onAction();
      });
      toast.append(button);
    }
    ['pointerenter', 'focusin'].forEach((type) => toast.addEventListener(type, () => clearTimeout(timer)));
    ['pointerleave', 'focusout'].forEach((type) => toast.addEventListener(type, startTimer));
    find('#toast-region').append(toast);
    startTimer();
  }

  App.toast = { show };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
