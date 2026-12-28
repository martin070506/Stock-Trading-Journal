// Prepares chart screenshots: decodes, shrinks and converts them before they are stored.
(function (App) {
  'use strict';

  const MAX_EDGE = 2000;
  const MIME_TYPE = 'image/webp';
  // High enough that small chart labels stay sharp.
  const QUALITY = 0.92;

  /** Encodes a canvas as a blob. */
  function toBlob(canvas) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((blob) => {
        if (blob) resolve(blob);
        else reject(new Error('This image could not be converted. Try a smaller screenshot.'));
      }, MIME_TYPE, QUALITY);
    });
  }

  /** Decodes a file, or throws a message the user can act on. */
  async function decode(file) {
    try {
      return await createImageBitmap(file);
    } catch (error) {
      throw new Error('This file is not an image the browser can read. Use a PNG, JPG or WebP screenshot.', { cause: error });
    }
  }

  /** Resolves to { id, blob, width, height }, at most 2000 px on the long edge. */
  async function prepare(file) {
    const bitmap = await decode(file);
    const scale = Math.min(1, MAX_EDGE / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close();
    return { id: crypto.randomUUID(), blob: await toBlob(canvas), width: canvas.width, height: canvas.height };
  }

  App.imageProcessing = { prepare };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
