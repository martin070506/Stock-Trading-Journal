// Placeholders shaped like the content they stand in for. Show them only while something loads.
(function (App) {
  'use strict';

  const { create } = App.dom;

  /** A block that fills its container, for logos, thumbnails and chart images. */
  function block(className = '') {
    return create('span', { class: `skeleton ${className}`.trim(), 'aria-hidden': 'true' });
  }

  /** Several lines of text. */
  function lines(count) {
    return Array.from({ length: count }, () => block('skeleton-line'));
  }

  App.skeleton = { block, lines };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
