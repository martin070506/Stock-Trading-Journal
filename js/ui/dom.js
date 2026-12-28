// Small helpers for building DOM nodes safely. Text always goes in as text, never as HTML.
(function (App) {
  'use strict';

  const SVG_NAMESPACE = 'http://www.w3.org/2000/svg';

  /** Finds one element by CSS selector. */
  function find(selector, root = document) {
    return root.querySelector(selector);
  }

  /**
   * Creates an element. Attributes that are null, undefined or false are skipped,
   * and children may be nodes, text, or null.
   */
  function create(tag, attributes = {}, ...children) {
    const element = document.createElement(tag);
    Object.entries(attributes).forEach(([name, value]) => {
      if (value === null || value === undefined || value === false) return;
      element.setAttribute(name, value === true ? '' : value);
    });
    element.append(...children.flat().filter((child) => child !== null && child !== undefined));
    return element;
  }

  /** Creates an icon that refers to a symbol in the sprite at the top of index.html. */
  function icon(name) {
    const svg = document.createElementNS(SVG_NAMESPACE, 'svg');
    svg.setAttribute('class', 'icon');
    svg.setAttribute('aria-hidden', 'true');
    const use = document.createElementNS(SVG_NAMESPACE, 'use');
    use.setAttribute('href', `#icon-${name}`);
    svg.append(use);
    return svg;
  }

  /** Tells every view that saved trades or reviews have changed. */
  function announceDataChange() {
    document.dispatchEvent(new CustomEvent('notebook:changed'));
  }

  App.dom = { find, create, icon, announceDataChange };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
