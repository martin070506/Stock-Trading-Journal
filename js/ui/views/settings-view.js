// The AI part of Settings: provider, API key and model.
(function (App) {
  'use strict';

  const { find, create } = App.dom;

  const VISIBLE_KEY_CHARACTERS = 4;
  // HTTP headers only allow these characters, and real keys use nothing else.
  const KEY_PATTERN = /^[\x21-\x7e]+$/;

  /** Models loaded by "Test key" since the page opened, per provider id. */
  const loadedModels = {};
  /** Raised when the provider changes, so a slow key test cannot report on the wrong one. */
  let revision = 0;

  /** Hides a key except for its last characters. */
  function maskKey(key) {
    return '\u2022'.repeat(12) + (key.length > 12 ? key.slice(-VISIBLE_KEY_CHARACTERS) : '');
  }

  /** Shows a result or an error below the key. */
  function showMessage(text, isError = false) {
    const message = find('#ai-message');
    message.textContent = text;
    message.classList.toggle('message-error', isError);
  }

  /** Fills the model picker, always including the chosen and the default model. */
  function showModels({ provider, model }) {
    const models = [...(loadedModels[provider.id] || [])];
    [provider.defaultModel, model].forEach((id) => {
      if (!models.some((entry) => entry.id === id)) models.unshift({ id, label: id });
    });
    find('#ai-model').replaceChildren(...models.map(({ id, label }) => create('option', { value: id }, label)));
    find('#ai-model').value = model;
  }

  /** Shows the saved settings of the current provider. */
  function refresh() {
    const settings = App.aiSettings.current();
    const { provider, apiKey } = settings;
    find(`#ai-form [name="provider"][value="${provider.id}"]`).checked = true;
    find('#ai-key-label').textContent = `${provider.company} API key`;
    find('#ai-key-link').href = provider.keyUrl;
    find('#ai-key-link').textContent = `Get a key from ${provider.company}`;
    find('#ai-key-entry').hidden = Boolean(apiKey);
    find('#ai-key-saved').hidden = !apiKey;
    find('#ai-key-mask').textContent = apiKey ? maskKey(apiKey) : '';
    find('#ai-key-save').hidden = Boolean(apiKey);
    find('#ai-key-remove').hidden = !apiKey;
    showModels(settings);
  }

  /** Returns the typed key, or null after explaining what is wrong with it. */
  function readTypedKey() {
    const key = find('#ai-key').value.trim();
    if (KEY_PATTERN.test(key)) return key;
    showMessage(key ? 'This does not look like an API key. Copy it again without spaces.' : 'Paste your API key first.', true);
    find('#ai-key').focus();
    return null;
  }

  /** Runs a change to the settings and shows any storage error. Resolves to true on success. */
  async function change(action) {
    try {
      await action();
      refresh();
      return true;
    } catch (error) {
      showMessage(error.message, true);
      return false;
    }
  }

  /** Saves the typed key for the current provider. */
  async function saveKey(event) {
    event.preventDefault();
    const { provider, apiKey } = App.aiSettings.current();
    if (apiKey) return;
    const key = readTypedKey();
    if (!key) return;
    if (!(await change(() => App.settings.set(App.settings.apiKeyName(provider.id), key)))) return;
    find('#ai-key').value = '';
    showMessage('Key saved in this browser.');
  }

  /** Deletes the key of the current provider. */
  async function removeKey() {
    const { provider } = App.aiSettings.current();
    if (await change(() => App.settings.remove(App.settings.apiKeyName(provider.id)))) {
      showMessage('Key removed.');
      find('#ai-key').focus();
    }
  }

  /** Checks the key by loading the provider's models, which costs nothing. */
  async function testKey() {
    const { provider, apiKey } = App.aiSettings.current();
    const key = apiKey || readTypedKey();
    if (!key) return;
    const startedAt = revision;
    const button = find('#ai-key-test');
    button.disabled = true;
    showMessage(`Asking ${provider.company}`);
    try {
      loadedModels[provider.id] = await provider.listModels(key);
      if (startedAt !== revision) return;
      showModels(App.aiSettings.current());
      showMessage(`The key works. ${App.format.count(loadedModels[provider.id].length, 'model')} available.`);
    } catch (error) {
      if (startedAt === revision) showMessage(error.message, true);
    } finally {
      button.disabled = false;
    }
  }

  /** Switches to another provider. */
  function onProviderChange(event) {
    if (event.target.name !== 'provider') return;
    revision += 1;
    find('#ai-key').value = '';
    showMessage('');
    change(() => App.aiSettings.setProvider(event.target.value));
  }

  /** Connects the panel. Call once at startup. */
  function setUp() {
    const form = find('#ai-form');
    form.addEventListener('change', onProviderChange);
    form.addEventListener('submit', saveKey);
    find('#ai-key-test').addEventListener('click', testKey);
    find('#ai-key-remove').addEventListener('click', removeKey);
    find('#ai-model').addEventListener('change', (event) => {
      change(() => App.aiSettings.setModel(App.aiSettings.current().provider.id, event.target.value));
    });
    document.addEventListener('notebook:changed', refresh);
    refresh();
  }

  App.settingsView = { setUp };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
