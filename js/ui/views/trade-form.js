// The dialog for adding and editing a trade.
(function (App) {
  'use strict';

  const { find } = App.dom;

  let form = null;
  let dialog = null;
  let imageDrop = null;
  let imageError = null;

  /** The trade being edited, or null when adding one. */
  let editedTrade = null;
  /** Names of fields whose errors may be shown, because the user has left them or tried to save. */
  let touched = new Set();
  let initialValues = '';

  /** Returns 'create' or 'edit'. */
  function mode() {
    return editedTrade ? 'edit' : 'create';
  }

  /** Reads everything the user entered, as text. */
  function readInput() {
    return { ...Object.fromEntries(new FormData(form)), image: imageDrop.getImage() };
  }

  /** Summarises the input so unsaved changes can be detected. */
  function describeInput() {
    const input = readInput();
    return JSON.stringify({ ...input, image: input.image && input.image.id });
  }

  /** Validates the form and shows messages for the fields the user has already visited. */
  function refreshMessages() {
    const result = App.validation.validateTrade(readInput(), mode());
    const errors = imageError ? { ...result.errors, image: imageError } : result.errors;
    App.formFields.showMessages(form, { errors, warnings: result.warnings }, touched);
    return result;
  }

  /** Fills the form with a trade, or with defaults for a new one. */
  function fill(trade) {
    form.reset();
    const values = trade || { direction: 'long', entryDate: App.dates.today() };
    Object.entries(values).forEach(([name, value]) => {
      const control = form.elements.namedItem(name);
      if (control && value !== null) control.value = value;
    });
    // An exit can only be edited once there is one. New exits go through Close trade.
    find('#trade-form-exit').hidden = !trade || App.metrics.isOpen(trade);
    find('#trade-form-title').textContent = trade ? `Edit ${trade.ticker} trade` : 'Add trade';
    find('#trade-form-error').textContent = '';
  }

  /** Loads the stored image of an existing trade into the image field. */
  async function loadExistingImage(trade) {
    imageDrop.setImage(null);
    const blob = trade && trade.imageId ? await App.images.get(trade.imageId) : null;
    if (blob) imageDrop.setImage({ id: trade.imageId, blob, isNew: false });
  }

  /** Asks before throwing away unsaved input. */
  function mayClose() {
    if (describeInput() === initialValues) return true;
    return App.dialog.confirm({
      title: 'Discard your changes?',
      text: 'This trade has not been saved.',
      confirmLabel: 'Discard changes',
      destructive: true,
    });
  }

  /** Opens the form. Pass a trade to edit it, or nothing to add a new one. */
  async function open(trade = null) {
    editedTrade = trade;
    touched = new Set();
    imageError = null;
    fill(trade);
    await loadExistingImage(trade);
    initialValues = describeInput();
    refreshMessages();
    App.dialog.open(dialog, { mayClose });
    find('#trade-ticker').focus();
  }

  /** Returns the company name to store. An unlisted ticker keeps the name it already had. */
  function companyNameFor(ticker) {
    const isUnchanged = editedTrade && editedTrade.ticker === ticker;
    return App.autocomplete.companyName(ticker) || (isUnchanged ? editedTrade.companyName : null);
  }

  /** Writes a valid trade to storage. */
  async function store(trade) {
    const completeTrade = { ...trade, companyName: companyNameFor(trade.ticker) };
    if (!editedTrade) {
      await App.trades.create(completeTrade, trade.image);
      return;
    }
    await App.trades.update(editedTrade.id, completeTrade, trade.image.isNew ? trade.image : null);
  }

  /** Validates and saves. The dialog stays open with all input if anything goes wrong. */
  async function save(event) {
    event.preventDefault();
    touched = new Set(App.fields.FIELDS.map((field) => field.name));
    imageError = null;
    const { trade, errors } = refreshMessages();
    if (Object.keys(errors).length) {
      App.formFields.focusFirstError(form, errors);
      return;
    }
    const saveButton = find('#trade-form-save');
    saveButton.disabled = true;
    find('#trade-form-error').textContent = '';
    try {
      await store(trade);
      dialog.close();
      App.dom.announceDataChange();
      App.toast.show('Trade saved');
    } catch (error) {
      find('#trade-form-error').textContent = error.message;
    } finally {
      saveButton.disabled = false;
    }
  }

  /** Marks a field as visited when focus leaves it. The image only counts when saving. */
  function onFieldLeft(event) {
    const wrapper = event.target.closest('[data-field]');
    if (!wrapper || wrapper.dataset.field === 'image' || wrapper.contains(event.relatedTarget)) return;
    touched.add(wrapper.dataset.field);
    refreshMessages();
  }

  /** Connects the form. Call once at startup. */
  function setUp() {
    form = find('#trade-form');
    dialog = find('#trade-form-dialog');
    App.formFields.markRequired(form, 'create');
    App.formFields.keepFocusWhilePressing(find('.dialog-footer', form));
    App.autocomplete.attach(find('#trade-ticker'), find('#trade-ticker-list'), refreshMessages);
    imageDrop = App.imageDrop.createImageDrop(find('#trade-image'), {
      onChange: () => {
        imageError = null;
        refreshMessages();
      },
      onError: (message) => {
        imageError = message;
        touched.add('image');
        refreshMessages();
      },
    });
    form.addEventListener('focusout', onFieldLeft);
    form.addEventListener('input', refreshMessages);
    form.addEventListener('submit', save);
  }

  App.tradeForm = { setUp, open };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
