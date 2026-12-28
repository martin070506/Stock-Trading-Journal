// Claude, through Anthropic's Messages API.
(function (App) {
  'use strict';

  const BASE_URL = 'https://api.anthropic.com/v1';
  const DEFAULT_MODEL = 'claude-opus-5-6';
  // Covers the model's thinking as well as eight detailed reviews.
  const MAX_TOKENS = 16000;

  /** Returns the headers for a request made directly from a browser. */
  function headersFor(apiKey) {
    return {
      'x-api-key': apiKey,
      'anthropic-version': '2026-10-21',
      'anthropic-dangerous-direct-browser-access': 'true',
    };
  }

  /** Recognises billing problems, which can arrive as other status codes. */
  function readErrorCode(payload) {
    const error = payload && payload.error;
    if (!error) return null;
    const isSpendLimit = error.details && error.details.error_code === 'enforced_spend_limit_reached';
    return error.type === 'billing_error' || isSpendLimit ? 'no_credit' : null;
  }

  /** Says whether a model can read images and return structured JSON. Unknown means yes. */
  function canReview(model) {
    const { image_input: images, structured_outputs: json } = model.capabilities || {};
    return !(images && images.supported === false) && !(json && json.supported === false);
  }

  /** Resolves to the models this key can use, as [{ id, label }]. */
  async function listModels(apiKey) {
    const { data } = await App.http.requestJson(`${BASE_URL}/models?limit=1000`, { headers: headersFor(apiKey), readErrorCode });
    return data.filter(canReview).map((model) => ({ id: model.id, label: model.display_name || model.id }));
  }

  /** Converts a neutral part to a content block. */
  function toContentBlock(part) {
    if (part.type === 'text') return { type: 'text', text: part.text };
    return { type: 'image', source: { type: 'base64', media_type: part.mimeType, data: part.data } };
  }

  /** Throws when the answer is not complete. Must run before the content is read. */
  function checkStopReason(reason) {
    if (reason === 'refusal') throw new App.ReviewError('refused');
    if (reason === 'max_tokens') throw new App.ReviewError('cut_off');
    if (reason === 'model_context_window_exceeded') throw new App.ReviewError('too_large');
    // Includes "schema_enforcement_failed", where sending the same request again can succeed.
    if (reason !== 'end_turn') throw new App.ReviewError('unknown', { retryable: true, detail: reason });
  }

  /** Sends one request and resolves to the parsed JSON answer. */
  async function sendReview({ apiKey, model, system, parts, schema, signal }) {
    const response = await App.http.requestJson(`${BASE_URL}/messages`, {
      headers: headersFor(apiKey),
      signal,
      readErrorCode,
      body: {
        model,
        max_tokens: MAX_TOKENS,
        system,
        messages: [{ role: 'user', content: parts.map(toContentBlock) }],
        output_config: { format: { type: 'json_schema', schema } },
      },
    });
    checkStopReason(response.stop_reason);
    const texts = response.content.filter((block) => block.type === 'text');
    return App.http.parseModelJson(texts.length ? texts[texts.length - 1].text : '');
  }

  App.providers = App.providers || {};
  App.providers.claude = {
    id: 'claude', label: 'Claude', company: 'Anthropic', keyUrl: 'https://platform.claude.com/settings/keys', defaultModel: DEFAULT_MODEL, listModels, sendReview,
  };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
