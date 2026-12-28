// A company logo with a skeleton while it loads and a neutral letter tile when there is none.
(function (App) {
  'use strict';

  const { create } = App.dom;

  /** Tickers whose logo failed, so the app does not ask again until the page reloads. */
  const unavailable = new Set();

  /** The only place that knows the logo provider. Change this to use another one. */
  function logoUrl(ticker) {
    return `https://api.elbstream.com/logos/symbol/${encodeURIComponent(ticker)}?format=png&size=64`;
  }

  /** Turns a logo tile into its fallback: the first letters of the ticker. */
  function showLetters(tile, ticker) {
    tile.replaceChildren(ticker.slice(0, 2));
  }

  /** Returns a decorative logo tile. The ticker itself is always written next to it. */
  function createLogo(ticker) {
    const tile = create('span', { class: 'logo', 'aria-hidden': 'true' });
    if (unavailable.has(ticker) || !navigator.onLine) {
      showLetters(tile, ticker);
      return tile;
    }
    const image = create('img', { alt: '', loading: 'lazy', class: 'logo-image' });
    const placeholder = App.skeleton.block('logo-placeholder');
    image.addEventListener('load', () => {
      placeholder.remove();
      tile.classList.add('logo-loaded');
    });
    image.addEventListener('error', () => {
      if (navigator.onLine) unavailable.add(ticker);
      showLetters(tile, ticker);
    });
    image.src = logoUrl(ticker);
    tile.append(placeholder, image);
    return tile;
  }

  App.logo = { createLogo };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
