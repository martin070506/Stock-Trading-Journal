// The chart image field: choose a file, drag and drop, or paste from the clipboard.
(function (App) {
  'use strict';

  const { find } = App.dom;

  /** Returns the first file in a drag or clipboard payload, or null. */
  function firstFile(transfer) {
    return (transfer && transfer.files[0]) || null;
  }

  /** Says whether a paste should stay a text paste, such as cells copied from a spreadsheet. */
  function isTextPaste(event) {
    return event.target.matches('input, textarea') && event.clipboardData.types.includes('text/plain');
  }

  /**
   * Connects the image field inside `root`. `onChange()` runs when the image changes and
   * `onError(message)` when a file is rejected, in which case the previous image stays.
   */
  function createImageDrop(root, { onChange, onError }) {
    const input = find('input[type="file"]', root);
    const preview = find('.image-drop-preview', root);
    const prompt = find('.image-drop-prompt', root);
    const chooseLabel = find('.image-drop-choose-label', root);
    let image = null;
    let previewUrl = null;
    // Raised whenever the image is replaced, so a slow older file cannot overwrite a newer one.
    let revision = 0;

    /** Sets the current image, or null to clear it. Needs at least { blob }. */
    function setImage(newImage) {
      revision += 1;
      image = newImage;
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      previewUrl = image ? URL.createObjectURL(image.blob) : null;
      preview.hidden = !image;
      if (previewUrl) preview.src = previewUrl;
      else preview.removeAttribute('src');
      prompt.hidden = Boolean(image);
      chooseLabel.textContent = image ? 'Replace image' : 'Choose image';
      root.removeAttribute('aria-busy');
    }

    /** Prepares a new file and shows it. */
    async function accept(file) {
      if (!file) return;
      revision += 1;
      const startedAt = revision;
      root.setAttribute('aria-busy', 'true');
      try {
        const prepared = await App.imageProcessing.prepare(file);
        if (startedAt !== revision) return;
        setImage({ ...prepared, isNew: true });
        onChange();
      } catch (error) {
        if (startedAt === revision) onError(error.message);
      } finally {
        if (startedAt === revision) root.removeAttribute('aria-busy');
      }
    }

    find('.image-drop-choose', root).addEventListener('click', () => input.click());
    input.addEventListener('change', () => {
      accept(input.files[0]);
      // Allows choosing the same file again.
      input.value = '';
    });
    root.addEventListener('dragover', (event) => {
      event.preventDefault();
      root.dataset.dragging = 'true';
    });
    root.addEventListener('dragleave', (event) => {
      if (!root.contains(event.relatedTarget)) delete root.dataset.dragging;
    });
    root.addEventListener('drop', (event) => {
      event.preventDefault();
      delete root.dataset.dragging;
      accept(firstFile(event.dataTransfer));
    });
    document.addEventListener('paste', (event) => {
      const file = firstFile(event.clipboardData);
      if (!root.closest('dialog').open || !file || isTextPaste(event)) return;
      event.preventDefault();
      accept(file);
    });

    return { getImage: () => image, setImage };
  }

  App.imageDrop = { createImageDrop };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
