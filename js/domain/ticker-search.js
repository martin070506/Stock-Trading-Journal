// Finds tickers by symbol or company name.
(function (App) {
  'use strict';

  /** Match quality, best first. Lower ranks are listed first. */
  const RANK = { exact: 0, prefix: 1, nameStart: 2, nameWord: 3, nameAnywhere: 4 };

  /** Turns the generated "symbol|name|exchange" lines into objects with a lower-case name for searching. */
  function parseTickerData(data) {
    return data.split('\n').map((line) => {
      const [symbol, name, exchange] = line.split('|');
      return { symbol, name, exchange, searchName: name.toLowerCase() };
    });
  }

  /** Returns how well an entry matches, or null when it does not. */
  function rankMatch(entry, symbolQuery, nameQuery) {
    if (entry.symbol === symbolQuery) return RANK.exact;
    if (entry.symbol.startsWith(symbolQuery)) return RANK.prefix;
    const position = entry.searchName.indexOf(nameQuery);
    if (position === -1) return null;
    if (position === 0) return RANK.nameStart;
    return entry.searchName.includes(` ${nameQuery}`) ? RANK.nameWord : RANK.nameAnywhere;
  }

  /** Orders matches of equal rank: the shortest ticker first, or the shortest name for name matches. */
  function closeness({ entry, rank }) {
    return rank >= RANK.nameStart ? entry.name.length : entry.symbol.length;
  }

  /** Returns the best matches: exact ticker, then ticker prefix, then company name. */
  function searchTickers(entries, text, limit) {
    const query = text.trim();
    if (!query) return [];
    const symbolQuery = query.toUpperCase();
    const nameQuery = query.toLowerCase();
    return entries
      .map((entry) => ({ entry, rank: rankMatch(entry, symbolQuery, nameQuery) }))
      .filter((match) => match.rank !== null)
      .sort((a, b) => a.rank - b.rank
        || closeness(a) - closeness(b)
        || (a.entry.symbol < b.entry.symbol ? -1 : 1))
      .slice(0, limit)
      .map((match) => match.entry);
  }

  /** Returns the entry with exactly this symbol, or undefined. */
  function findTicker(entries, symbol) {
    return entries.find((entry) => entry.symbol === symbol);
  }

  App.tickerSearch = { parseTickerData, searchTickers, findTicker };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
