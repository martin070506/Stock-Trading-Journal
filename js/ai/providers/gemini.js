// Gemini, through Google's generateContent API. Google's newer Interactions API stores
// requests by default, so this app does not use it.
(function (App) {
  'use strict';

  const BASE_URL = 'https://generativelanguage.googleapis.com/v1beta';
  const DEFAULT_MODEL = 'gemini-3.8-flash';
  // These models also support generateContent but cannot review a chart.
  const OTHER_PURPOSES = /image|tts|audio|live|transcribe|embedding|robotics|decision|nano-banana/;
  const REFUSALS = new Set(['SAFETY', 'RECITATION', 'BLOCKLIST', 'PROHIBITED_CONTENT', 'SPII', 'LANGUAGE', 'IMAGE_SAFETY']);
  const CUT_OFFS = new Set(['MAX_TOKENS', 'CONTINUATION']);

  /** Returns the headers for a request. The key never goes in the URL. */
  function headersFor(apiKey) {
    return { 'x-goog-api-key': apiKey };
  }

  /** Recognises a bad key, which Google reports as a general 400 error, and missing billing. */
  function readErrorCode(payload) {
    const error = payload && payload.error;
    if (!error) return null;
    if ((error.details || []).some((detail) => detail.reason === 'API_KEY_INVALID')) return 'bad_key';
    return error.status === 'FAILED_PRECONDITION' ? 'no_credit' : null;
  }

  /** Resolves to the Gemini models this key can use, as [{ id, label }]. */
  async function listModels(apiKey) {
    const { models = [] } = await App.http.requestJson(`${BASE_URL}/models?pageSize=1000`, { headers: headersFor(apiKey), readErrorCode });
    return models
      .map((model) => ({ ...model, id: model.name.replace('models/', '') }))
      .filter((model) => model.id.startsWith('gemini-') && !OTHER_PURPOSES.test(model.id))
      .filter((model) => (model.supportedGenerationMethods || []).includes('generateContent'))
      .map((model) => ({ id: model.id, label: model.displayName || model.id }));
  }

  /** Converts a neutral part to a content part. */
  function toContentPart(part) {
    if (part.type === 'text') return { text: part.text };
    return { inlineData: { mimeType: part.mimeType, data: part.data } };
  }

  /** Returns the answer text, or throws when the answer is refused or incomplete. */
  function readAnswer(response) {
    const candidate = (response.candidates || [])[0];
    // Google returns no candidates when it blocks the request itself.
    if (!candidate) throw new App.ReviewError('refused');
    const reason = candidate.finishReason;
    if (REFUSALS.has(reason)) throw new App.ReviewError('refused');
    if (CUT_OFFS.has(reason)) throw new App.ReviewError('cut_off');
    if (reason !== 'STOP') throw new App.ReviewError('unknown', { retryable: true, detail: reason });
    const parts = (candidate.content && candidate.content.parts) || [];
    return parts.filter((part) => part.text && !part.thought).map((part) => part.text).join('');
  }

  /** Sends one request and resolves to the parsed JSON answer. */
  async function sendReview({ apiKey, model, system, parts, schema, signal }) {
    const response = await App.http.requestJson(`${BASE_URL}/models/${encodeURIComponent(model)}:generateContent`, {
      headers: headersFor(apiKey),
      signal,
      readErrorCode,
      body: {
        systemInstruction: { parts: [{ text: system }] },
        contents: [{ role: 'user', parts: parts.map(toContentPart) }],
        generationConfig: { responseMimeType: 'application/json', responseJsonSchema: schema },
      },
    });
    return App.http.parseModelJson(readAnswer(response));
  }

  App.providers = App.providers || {};
  App.providers.gemini = {
    id: 'gemini', label: 'Gemini', company: 'Google', keyUrl: 'https://aistudio.google.com/apikey', defaultModel: DEFAULT_MODEL, listModels, sendReview,
  };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
