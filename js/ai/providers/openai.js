// ChatGPT models, through OpenAI's Responses API.
(function (App) {
  'use strict';

  const BASE_URL = 'https://api.openai.com/v1';
  const DEFAULT_MODEL = 'gpt-6.3-astra';
  // The models endpoint lists everything OpenAI offers. These GPT models cannot review a chart.
  const OTHER_PURPOSES = /audio|realtime|image|transcribe|tts|live|search|instruct|codex|cyber|gpt-3|gpt-4(?!o|\.)/;

  /** Returns the headers for a request. */
  function headersFor(apiKey) {
    return { authorization: `Bearer ${apiKey}` };
  }

  /** Recognises errors that share a status code with something else. */
  function readErrorCode(payload) {
    const code = payload && payload.error && payload.error.code;
    if (code === 'insufficient_quota') return 'no_credit';
    return code === 'context_length_exceeded' ? 'too_large' : null;
  }

  /** Resolves to the GPT models this key can use, newest first, as [{ id, label }]. */
  async function listModels(apiKey) {
    const { data } = await App.http.requestJson(`${BASE_URL}/models`, { headers: headersFor(apiKey), readErrorCode });
    return data
      .filter((model) => model.id.startsWith('gpt-') && !OTHER_PURPOSES.test(model.id))
      .sort((a, b) => b.created - a.created)
      .map((model) => ({ id: model.id, label: model.id }));
  }

  /** Converts a neutral part to an input item. */
  function toInputPart(part) {
    if (part.type === 'text') return { type: 'input_text', text: part.text };
    return { type: 'input_image', image_url: `data:${part.mimeType};base64,${part.data}`, detail: 'high' };
  }

  /** Returns the answer text, or throws when the answer is refused or incomplete. */
  function readAnswer(response) {
    if (response.status === 'incomplete') {
      const { reason } = response.incomplete_details || {};
      throw new App.ReviewError(reason === 'content_filter' ? 'refused' : 'cut_off');
    }
    if (response.status !== 'completed') {
      throw new App.ReviewError('unknown', { retryable: true, detail: response.status });
    }
    const contents = response.output.filter((item) => item.type === 'message').flatMap((item) => item.content);
    if (contents.some((content) => content.type === 'refusal')) throw new App.ReviewError('refused');
    const texts = contents.filter((content) => content.type === 'output_text');
    return texts.length ? texts[texts.length - 1].text : '';
  }

  /** Sends one request and resolves to the parsed JSON answer. */
  async function sendReview({ apiKey, model, system, parts, schema, signal }) {
    const response = await App.http.requestJson(`${BASE_URL}/responses`, {
      headers: headersFor(apiKey),
      signal,
      readErrorCode,
      body: {
        model,
        instructions: system,
        input: [{ role: 'user', content: parts.map(toInputPart) }],
        text: { format: { type: 'json_schema', name: 'trade_review', strict: true, schema } },
        store: false,
      },
    });
    return App.http.parseModelJson(readAnswer(response));
  }

  App.providers = App.providers || {};
  App.providers.openai = {
    id: 'openai', label: 'ChatGPT', company: 'OpenAI', keyUrl: 'https://platform.openai.com/api-keys', defaultModel: DEFAULT_MODEL, listModels, sendReview,
  };
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
