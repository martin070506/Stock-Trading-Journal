// Shows stored chart images: small lazy thumbnails for tables and the full image for details.
(function (App) {
  'use strict';

  const { create } = App.dom;

  // Twice the size shown on screen, so thumbnails stay sharp on high-density displays.
  const THUMB_WIDTH = 144;
  const THUMB_HEIGHT = 88;
  // Enough for several screens of rows without holding thousands of bitmaps in memory.
  const CACHE_LIMIT = 300;

  /** Recently drawn thumbnails, oldest first. */
  const cache = new Map();

  /** Remembers a drawn thumbnail and forgets the oldest ones. */
  function remember(imageId, canvas) {
    cache.set(imageId, canvas);
    if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  }

  /** Draws an image so that it covers the thumbnail, cropping what does not fit. */
  function drawCover(bitmap) {
    const canvas = create('canvas', { width: THUMB_WIDTH, height: THUMB_HEIGHT, class: 'thumb-image' });
    const scale = Math.max(THUMB_WIDTH / bitmap.width, THUMB_HEIGHT / bitmap.height);
    const width = bitmap.width * scale;
    const height = bitmap.height * scale;
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(bitmap, (THUMB_WIDTH - width) / 2, (THUMB_HEIGHT - height) / 2, width, height);
    return canvas;
  }

  /** Loads and draws one thumbnail into its frame. */
  async function loadThumbnail(frame) {
    const { imageId } = frame.dataset;
    try {
      const bitmap = await createImageBitmap(await App.images.get(imageId));
      const canvas = drawCover(bitmap);
      bitmap.close();
      remember(imageId, canvas);
      frame.replaceChildren(canvas);
    } catch {
      frame.replaceChildren(App.dom.icon('image'));
      frame.title = 'The chart image is missing';
    }
  }

  const observer = new IntersectionObserver((entries) => {
    entries.filter((entry) => entry.isIntersecting).forEach((entry) => {
      observer.unobserve(entry.target);
      loadThumbnail(entry.target);
    });
  }, { rootMargin: '200px' });

  /** Returns a decorative thumbnail that loads once it is near the visible area. */
  function createThumbnail(imageId) {
    const frame = create('span', { class: 'thumb', 'aria-hidden': 'true', 'data-image-id': imageId });
    if (cache.has(imageId)) {
      frame.append(cache.get(imageId));
      return frame;
    }
    frame.append(App.skeleton.block());
    observer.observe(frame);
    return frame;
  }

  /**
   * Fills a container with a full-size image. Resolves to a function that frees its memory,
   * which the caller runs when the image is no longer shown.
   */
  async function showFullImage(container, imageId, description) {
    container.replaceChildren(App.skeleton.block('chart-placeholder'));
    const blob = imageId && await App.images.get(imageId);
    if (!blob) {
      container.replaceChildren(create('p', { class: 'muted' }, 'The chart image is missing.'));
      return () => {};
    }
    const url = URL.createObjectURL(blob);
    container.replaceChildren(create('img', { src: url, alt: description, class: 'chart-image' }));
    return () => URL.revokeObjectURL(url);
  }

  App.chartImage = { createThumbnail, showFullImage };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
