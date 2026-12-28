// The only file with SQL for trades and the rows that describe their chart images.
(function (App) {
  'use strict';

  const SELECT_TRADES = `
    SELECT trades.*, trade_images.id AS image_id
    FROM trades LEFT JOIN trade_images ON trade_images.trade_id = trades.id
  `;

  /** Converts a database row to the trade object used everywhere else. */
  function toTrade(row) {
    return {
      id: row.id,
      ticker: row.ticker,
      companyName: row.company_name,
      direction: row.direction,
      entryDate: row.entry_date,
      entryPrice: row.entry_price,
      stopLoss: row.stop_loss,
      takeProfit: row.take_profit,
      quantity: row.quantity,
      entryReason: row.entry_reason,
      exitDate: row.exit_date,
      exitPrice: row.exit_price,
      imageId: row.image_id,
    };
  }

  /** Returns every trade, newest entry first. */
  function listAll() {
    return App.database.query(`${SELECT_TRADES} ORDER BY entry_date DESC, trades.id DESC`).map(toTrade);
  }

  /** Returns one trade, or null when it no longer exists. */
  function find(id) {
    const rows = App.database.query(`${SELECT_TRADES} WHERE trades.id = ?`, [id]);
    return rows.length ? toTrade(rows[0]) : null;
  }

  /** Returns the id of the row inserted last. */
  function lastInsertId(db) {
    return db.exec('SELECT last_insert_rowid()')[0].values[0][0];
  }

  /** Inserts a row. Column names come from this file or the database itself, never from user input. */
  function insertRow(db, table, row) {
    const columns = Object.keys(row);
    const placeholders = columns.map(() => '?').join(', ');
    db.run(`INSERT INTO ${table} (${columns.join(', ')}) VALUES (${placeholders})`, Object.values(row));
    return lastInsertId(db);
  }

  /** Links an image to a trade. */
  function insertImage(db, tradeId, image) {
    insertRow(db, 'trade_images', {
      id: image.id, trade_id: tradeId, mime_type: image.blob.type, width: image.width, height: image.height,
    });
  }

  /** Converts a trade object to its editable columns. */
  function toColumns(trade) {
    return {
      ticker: trade.ticker,
      company_name: trade.companyName,
      direction: trade.direction,
      entry_date: trade.entryDate,
      entry_price: trade.entryPrice,
      stop_loss: trade.stopLoss,
      take_profit: trade.takeProfit,
      quantity: trade.quantity,
      entry_reason: trade.entryReason,
      exit_date: trade.exitDate,
      exit_price: trade.exitPrice,
    };
  }

  /** Saves a new trade with its image, { id, blob, width, height }. Resolves to the trade id. */
  function create(trade, image) {
    const now = new Date().toISOString();
    return App.database.write((db) => {
      const id = insertRow(db, 'trades', { ...toColumns(trade), created_at: now, updated_at: now });
      insertImage(db, id, image);
      App.settings.countChange(db);
      return id;
    }, [App.images.putOperation(image.id, image.blob)]);
  }

  /** Sets columns on one trade. */
  function updateColumns(db, id, columns) {
    const values = { ...columns, updated_at: new Date().toISOString() };
    const assignments = Object.keys(values).map((column) => `${column} = ?`).join(', ');
    db.run(`UPDATE trades SET ${assignments} WHERE id = ?`, [...Object.values(values), id]);
    App.settings.countChange(db);
  }

  /** Saves an edited trade. Pass `newImage` only when the chart image was replaced. */
  function update(id, trade, newImage = null) {
    const oldImageIds = newImage ? imageIds(id) : [];
    return App.database.write((db) => {
      updateColumns(db, id, toColumns(trade));
      if (!newImage) return;
      db.run('DELETE FROM trade_images WHERE trade_id = ?', [id]);
      insertImage(db, id, newImage);
    }, newImage
      ? [...oldImageIds.map(App.images.deleteOperation), App.images.putOperation(newImage.id, newImage.blob)]
      : []);
  }

  /** Records the exit of an open trade. */
  function close(id, exitPrice, exitDate) {
    return App.database.write((db) => updateColumns(db, id, { exit_price: exitPrice, exit_date: exitDate }));
  }

  /** Returns the image ids that belong to a trade. */
  function imageIds(tradeId) {
    return App.database.query('SELECT id FROM trade_images WHERE trade_id = ?', [tradeId]).map((row) => row.id);
  }

  /**
   * Deletes a trade and resolves to a snapshot for `restore`. The image blob stays,
   * so call images.remove(snapshot.imageIds) once undo is no longer possible.
   */
  async function remove(id) {
    const rowsOf = (sql) => App.database.query(sql, [id]);
    const snapshot = {
      trade: rowsOf('SELECT * FROM trades WHERE id = ?')[0],
      images: rowsOf('SELECT * FROM trade_images WHERE trade_id = ?'),
      reviews: rowsOf('SELECT * FROM reviews WHERE trade_id = ? ORDER BY id'),
      imageIds: imageIds(id),
    };
    await App.database.write((db) => {
      db.run('DELETE FROM trades WHERE id = ?', [id]);
      App.settings.countChange(db);
    });
    return snapshot;
  }

  /** Puts a deleted trade back, including its image and reviews. */
  function restore(snapshot) {
    return App.database.write((db) => {
      // SQLite may have given the old id to a trade added since. In that case take a new one.
      const idIsTaken = find(snapshot.trade.id) !== null;
      const tradeId = insertRow(db, 'trades', { ...snapshot.trade, id: idIsTaken ? null : snapshot.trade.id });
      snapshot.images.forEach((row) => insertRow(db, 'trade_images', { ...row, trade_id: tradeId }));
      snapshot.reviews.forEach((row) => insertRow(db, 'reviews', { ...row, id: null, trade_id: tradeId }));
      App.settings.countChange(db);
    });
  }

  App.trades = { listAll, find, create, update, close, remove, restore };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
