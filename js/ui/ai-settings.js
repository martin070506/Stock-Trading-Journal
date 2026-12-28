// The user's AI choices: provider, key and model.
(function (App) {
  'use strict';

  const PROVIDER_KEY = 'ai_provider';
  const DEFAULT_PROVIDER = 'claude';

  /** Returns the setting name that holds a provider's chosen model. */
  function modelKey(providerId) {
    return `ai_model_${providerId}`;
  }

  /** Returns { provider, apiKey, model } for one provider. apiKey is null when none is saved. */
  function forProvider(providerId) {
    const provider = App.providers[providerId];
    return {
      provider,
      apiKey: App.settings.get(App.settings.apiKeyName(providerId)),
      model: App.settings.get(modelKey(providerId)) || provider.defaultModel,
    };
  }

  /** Returns the settings of the provider in use. */
  function current() {
    const savedId = App.settings.get(PROVIDER_KEY);
    return forProvider(App.providers[savedId] ? savedId : DEFAULT_PROVIDER);
  }

  /** Saves which provider to use. */
  function setProvider(providerId) {
    return App.settings.set(PROVIDER_KEY, providerId);
  }

  /** Saves the model for one provider. */
  function setModel(providerId, model) {
    return App.settings.set(modelKey(providerId), model);
  }

  App.aiSettings = { current, setProvider, setModel };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
