// Ticker field with suggestions, following the ARIA combobox pattern.
(function (App) {
  'use strict';

  const { create } = App.dom;

  const MAX_RESULTS = 8;

  let entries = null;

  /** Returns all known tickers, parsed the first time they are needed. */
  function allTickers() {
    if (!entries) entries = App.tickerSearch.parseTickerData(App.tickerData);
    return entries;
  }

  /** Returns the company name for a ticker, or null when it is not in the list. */
  function companyName(symbol) {
    const entry = App.tickerSearch.findTicker(allTickers(), symbol);
    return entry ? entry.name : null;
  }

  /** Builds one suggestion. */
  function createOption(entry, id) {
    return create('li', { id, role: 'option', class: 'suggestion', 'aria-selected': 'false', 'data-symbol': entry.symbol },
      App.logo.createLogo(entry.symbol),
      create('span', { class: 'suggestion-symbol' }, entry.symbol),
      create('span', { class: 'suggestion-name' }, entry.name),
      create('span', { class: 'suggestion-exchange' }, entry.exchange));
  }

  /** Builds the option that accepts a ticker the list does not contain. */
  function createCustomOption(symbol, id) {
    return create('li', { id, role: 'option', class: 'suggestion', 'aria-selected': 'false', 'data-symbol': symbol },
      create('span', { class: 'suggestion-custom' }, `Use \u2018${symbol}\u2019 anyway`));
  }

  /** Connects a text input to its listbox. `onSelect()` runs after a suggestion is chosen. */
  function attach(input, listbox, onSelect) {
    let activeIndex = -1;

    /** Hides the suggestions. */
    function close() {
      listbox.hidden = true;
      listbox.replaceChildren();
      activeIndex = -1;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
    }

    /** Shows suggestions for the current text. */
    function update() {
      const symbol = input.value.trim().toUpperCase();
      if (!symbol) {
        close();
        return;
      }
      const results = App.tickerSearch.searchTickers(allTickers(), symbol, MAX_RESULTS);
      const options = results.map((entry, index) => createOption(entry, `${listbox.id}-${index}`));
      const isKnown = results.some((entry) => entry.symbol === symbol);
      if (!isKnown) options.push(createCustomOption(symbol, `${listbox.id}-custom`));
      listbox.replaceChildren(...options);
      listbox.hidden = false;
      input.setAttribute('aria-expanded', 'true');
      // The best match is highlighted, so Enter always does what the user can see.
      activate(0);
    }

    /** Highlights an option, wrapping around at both ends. */
    function activate(index) {
      const options = [...listbox.children];
      activeIndex = (index + options.length) % options.length;
      options.forEach((option, position) => option.setAttribute('aria-selected', String(position === activeIndex)));
      input.setAttribute('aria-activedescendant', options[activeIndex].id);
      options[activeIndex].scrollIntoView({ block: 'nearest' });
    }

    /** Puts an option's ticker in the field. */
    function select(option) {
      input.value = option.dataset.symbol;
      close();
      onSelect();
    }

    /** Handles arrows, Enter and Escape. */
    function onKeyDown(event) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        if (listbox.hidden) update();
        else activate(activeIndex + (event.key === 'ArrowDown' ? 1 : -1));
        return;
      }
      if (listbox.hidden) return;
      if (event.key === 'Escape') {
        // Marks the key as used, so the surrounding dialog stays open.
        event.preventDefault();
        close();
      }
      if (event.key === 'Enter') {
        event.preventDefault();
        select(listbox.children[activeIndex]);
      }
    }

    input.addEventListener('input', update);
    input.addEventListener('keydown', onKeyDown);
    input.addEventListener('blur', close);
    // Keeps focus in the field, so the blur above does not close the list before the click.
    listbox.addEventListener('mousedown', (event) => event.preventDefault());
    listbox.addEventListener('click', (event) => {
      const option = event.target.closest('[role="option"]');
      if (option) select(option);
    });
  }

  App.autocomplete = { attach, companyName };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
