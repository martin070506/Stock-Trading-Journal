// Tests for js/ai with mocked answers. Nothing here contacts a provider.
(function (App) {
  'use strict';

  const { group } = App.tests;
  const { batching, prompt, responseCheck, reviewService, ReviewError } = App;

  const MEGABYTE = 1024 * 1024;

  /** Makes numbered trades. */
  function makeTrades(count) {
    return Array.from({ length: count }, (_, index) => ({
      id: index + 1, ticker: 'NVDA', companyName: 'NVIDIA', direction: index % 2 ? 'short' : 'long', entryDate: '2026-03-10', entryPrice: 100, stopLoss: index % 2 ? 105 : 95, takeProfit: null, quantity: null, entryReason: 'Bounce', exitDate: null, exitPrice: null, imageId: `image-${index + 1}`,
    }));
  }

  /** Makes a complete review. */
  function makeReview(id, changes = {}) {
    return { trade_id: id, verdict: 'good', headline: 'Good trade.', strengths: ['Clear level'], weaknesses: [], chart_check: 'Yes.', improvement: 'Set a target.', ...changes };
  }

  /** Reads the trade ids out of a request. */
  function idsIn(request) {
    return request.parts.filter((part) => part.type === 'text').map((part) => Number(/^trade_id: (\d+)/.exec(part.text)[1]));
  }

  /** Runs the service with a mocked provider and records what happens. */
  async function runMocked(trades, send, { signal = new AbortController().signal } = {}) {
    const log = { progress: [], reviewedIds: [], waits: [], requests: 0 };
    const result = await reviewService.runReviews({
      batches: batching.createBatches(trades, new Map()),
      send: (request) => {
        log.requests += 1;
        return send(request, log.requests);
      },
      loadImage: async () => new Blob(['x'], { type: 'image/webp' }),
      onProgress: ({ from, to, total }) => log.progress.push(`${from}-${to} of ${total}`),
      onReviews: async (reviews) => log.reviewedIds.push(...reviews.map((review) => review.trade_id)),
      wait: async (milliseconds) => log.waits.push(milliseconds),
      signal,
    });
    return { ...result, ...log };
  }

  /** Answers every trade in a request. */
  async function answerAll(request) {
    return { reviews: idsIn(request).map((id) => makeReview(id)) };
  }

  /** Runs a callback while fetch returns a fixed response, and resolves to { result, request, code }. */
  async function withMockedFetch(status, body, callback) {
    const originalFetch = globalThis.fetch;
    const outcome = {};
    globalThis.fetch = async (url, options) => {
      outcome.request = { url, headers: options.headers, body: options.body && JSON.parse(options.body) };
      if (status === 'offline') throw new TypeError('Failed to fetch');
      return new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
    };
    try {
      outcome.result = await callback();
    } catch (error) {
      Object.assign(outcome, { code: error.code, retryable: error.retryable, message: error.message });
    } finally {
      globalThis.fetch = originalFetch;
    }
    return outcome;
  }

  const REQUEST = {
    apiKey: 'test-key', model: 'test-model', system: 'System', schema: { type: 'object' }, parts: [{ type: 'text', text: 'Hi' }, { type: 'image', mimeType: 'image/webp', data: 'AAAA' }],
  };
  const { claude, openai, gemini } = App.providers;

  group('Batching', {
    'at most 8 trades per request': (assert) => {
      const batches = batching.createBatches(makeTrades(20), new Map());
      assert.equal(batches.map((batch) => batch.length), [8, 8, 4]);
      assert.equal(batching.countRequests(batches), 4);
    },
    'at most 12 MB of base64 per request': (assert) => {
      const sizes = new Map(makeTrades(4).map((trade) => [trade.imageId, 4 * MEGABYTE]));
      assert.equal(batching.createBatches(makeTrades(4), sizes).map((batch) => batch.length), [2, 2]);
    },
    'one oversized trade gets its own request': (assert) => {
      const sizes = new Map([['image-2', 20 * MEGABYTE]]);
      assert.equal(batching.createBatches(makeTrades(3), sizes).map((batch) => batch.length), [1, 1, 1]);
    },
    'a single batch needs no summary, and nothing needs no request': (assert) => {
      assert.equal(batching.countRequests(batching.createBatches(makeTrades(8), new Map())), 1);
      assert.equal(batching.countRequests([]), 0);
    },
  });

  group('Prompt', {
    'each trade comes directly before its own image': (assert) => {
      const items = makeTrades(2).map((trade) => ({ trade, image: { mimeType: 'image/webp', data: `data-${trade.id}` } }));
      const parts = prompt.buildReviewParts(items);
      assert.equal(parts.map((part) => part.type), ['text', 'image', 'text', 'image']);
      assert.ok(parts[2].text.startsWith('trade_id: 2') && parts[2].text.endsWith('Chart for trade_id 2:'));
      assert.equal(parts[3].data, 'data-2');
    },
    'computed values and missing optional fields': (assert) => {
      const [open] = makeTrades(1);
      const openText = prompt.buildReviewParts([{ trade: open, image: null }])[0].text;
      assert.ok(openText.includes('Take profit: not set') && openText.includes('P/L: still open') && openText.includes('is missing'));
      const closed = { ...open, exitPrice: 90, exitDate: '2026-03-12', takeProfit: 115 };
      const closedText = prompt.buildReviewParts([{ trade: closed, image: null }])[0].text;
      assert.ok(closedText.includes('P/L: -10%') && closedText.includes('Risk/reward: 3'));
    },
  });

  group('Checking AI answers', {
    'keeps the order of the trades and ignores unknown and repeated ids': (assert) => {
      const answer = { reviews: [makeReview(2), makeReview(99), makeReview(1), makeReview(2, { verdict: 'poor' })] };
      const { reviews, missingIds } = responseCheck.checkReviews(answer, [1, 2, 3]);
      assert.equal(reviews.map((review) => [review.trade_id, review.verdict]), [[1, 'good'], [2, 'good']]);
      assert.equal(missingIds, [3]);
    },
    'incomplete or invalid entries count as missing': (assert) => {
      const bad = [makeReview(1, { verdict: 'great' }), makeReview(2, { headline: ' ' }), makeReview(3, { improvement: 5 }), null, 'text'];
      assert.equal(responseCheck.checkReviews({ reviews: bad }, [1, 2, 3]).missingIds, [1, 2, 3]);
    },
    'malformed answers do not throw': (assert) => {
      [null, [], 'text', {}, { reviews: 'none' }].forEach((answer) => {
        assert.equal(responseCheck.checkReviews(answer, [1]).missingIds, [1]);
      });
      assert.equal(responseCheck.checkSummary({ patterns: 'x' }), null);
    },
    'odd lists are cleaned': (assert) => {
      const { reviews } = responseCheck.checkReviews({ reviews: [makeReview(1, { strengths: 'one', weaknesses: [' a ', 3, ''] })] }, [1]);
      assert.equal([reviews[0].strengths, reviews[0].weaknesses], [[], ['a']]);
    },
  });

  group('Running reviews', {
    '20 trades take 3 requests, in order': async (assert) => {
      const run = await runMocked(makeTrades(20), answerAll);
      assert.equal([run.requests, run.error, run.isCancelled], [3, null, false]);
      assert.equal(run.progress, ['1-8 of 20', '9-16 of 20', '17-20 of 20']);
      assert.equal(run.reviewedIds, makeTrades(20).map((trade) => trade.id));
    },
    'missing trades are asked for once more': async (assert) => {
      const run = await runMocked(makeTrades(3), async (request, number) => (number === 1 ? { reviews: [makeReview(1)] } : answerAll(request)));
      assert.equal([run.requests, run.reviewedIds, run.error], [2, [1, 2, 3], null]);
      const stubborn = await runMocked(makeTrades(3), async () => ({ reviews: [makeReview(1)] }));
      assert.equal([stubborn.requests, stubborn.error.code], [2, 'unknown']);
    },
    'temporary errors are retried up to 3 times with growing delays': async (assert) => {
      const run = await runMocked(makeTrades(1), async (request, number) => {
        if (number <= 3) throw new ReviewError('rate_limited', { retryable: true });
        return answerAll(request);
      });
      assert.equal([run.requests, run.error], [4, null]);
      assert.ok(run.waits[0] < run.waits[1] && run.waits[1] < run.waits[2]);
      const failing = await runMocked(makeTrades(1), async () => { throw new ReviewError('unknown', { retryable: true }); });
      assert.equal(failing.requests, 4);
    },
    'a bad key is not retried and stops the run': async (assert) => {
      const run = await runMocked(makeTrades(20), async () => { throw new ReviewError('bad_key'); });
      assert.equal([run.requests, run.waits.length, run.error.code], [1, 0, 'bad_key']);
    },
    'one failed batch does not lose the others': async (assert) => {
      const run = await runMocked(makeTrades(20), async (request, number) => {
        if (number === 2) throw new ReviewError('refused');
        return answerAll(request);
      });
      assert.equal([run.reviewedIds.length, run.error.code], [12, 'refused']);
    },
    'cancelling keeps finished batches': async (assert) => {
      const controller = new AbortController();
      const run = await runMocked(makeTrades(20), async (request, number) => {
        if (number === 1) return answerAll(request);
        controller.abort();
        throw new DOMException('Cancelled', 'AbortError');
      }, { signal: controller.signal });
      assert.equal([run.isCancelled, run.reviewedIds.length, run.requests], [true, 8, 2]);
    },
  });

  group('Providers', {
    'Claude: request and answer': async (assert) => {
      const body = { stop_reason: 'end_turn', content: [{ type: 'thinking', thinking: '' }, { type: 'text', text: '{"reviews":[]}' }] };
      const { request, result } = await withMockedFetch(200, body, () => claude.sendReview(REQUEST));
      assert.equal(result, { reviews: [] });
      assert.equal(request.headers['x-api-key'], 'test-key');
      assert.equal(request.body.output_config.format.type, 'json_schema');
      assert.equal(request.body.messages[0].content[1].source, { type: 'base64', media_type: 'image/webp', data: 'AAAA' });
      assert.equal(['temperature', 'thinking'].filter((name) => name in request.body), []);
    },
    'ChatGPT: request and answer': async (assert) => {
      const body = { status: 'completed', output: [{ type: 'reasoning' }, { type: 'message', content: [{ type: 'output_text', text: '{"reviews":[]}' }] }] };
      const { request, result } = await withMockedFetch(200, body, () => openai.sendReview(REQUEST));
      assert.equal(result, { reviews: [] });
      assert.equal([request.body.store, request.body.text.format.strict], [false, true]);
      assert.equal(request.body.input[0].content[1].image_url, 'data:image/webp;base64,AAAA');
    },
    'Gemini: request and answer, with the key outside the URL': async (assert) => {
      const body = { candidates: [{ finishReason: 'STOP', content: { parts: [{ text: 'thinking', thought: true }, { text: '{"reviews":[]}' }] } }] };
      const { request, result } = await withMockedFetch(200, body, () => gemini.sendReview(REQUEST));
      assert.equal(result, { reviews: [] });
      assert.equal([request.url.includes('test-key'), request.headers['x-goog-api-key']], [false, 'test-key']);
    },
    'refused and cut off answers': async (assert) => {
      const cases = [
        [claude, { stop_reason: 'refusal', content: [] }, 'refused'],
        [claude, { stop_reason: 'max_tokens', content: [] }, 'cut_off'],
        [claude, { stop_reason: 'schema_enforcement_failed', content: [] }, 'unknown'],
        [openai, { status: 'completed', output: [{ type: 'message', content: [{ type: 'refusal', refusal: 'No' }] }] }, 'refused'],
        [openai, { status: 'incomplete', incomplete_details: { reason: 'max_output_tokens' }, output: [] }, 'cut_off'],
        [gemini, { promptFeedback: { blockReason: 'SAFETY' } }, 'refused'],
        [gemini, { candidates: [{ finishReason: 'MAX_TOKENS' }] }, 'cut_off'],
      ];
      for (const [provider, body, code] of cases) {
        assert.equal((await withMockedFetch(200, body, () => provider.sendReview(REQUEST))).code, code);
      }
    },
    'errors map to shared codes': async (assert) => {
      const cases = [
        [claude, 401, { error: { type: 'authentication_error' } }, 'bad_key', false],
        [claude, 402, { error: { type: 'billing_error' } }, 'no_credit', false],
        [claude, 429, { error: { type: 'rate_limit_error' } }, 'rate_limited', true],
        [claude, 429, { error: { type: 'rate_limit_error', details: { error_code: 'enforced_spend_limit_reached' } } }, 'no_credit', false],
        [claude, 413, {}, 'too_large', false],
        [claude, 529, 'not json', 'unknown', true],
        [claude, 404, { error: { type: 'not_found_error' } }, 'unknown', false],
        [openai, 401, { error: { code: 'invalid_api_key', message: 'Incorrect API key provided: test-key' } }, 'bad_key', false],
        [openai, 429, { error: { code: 'insufficient_quota' } }, 'no_credit', false],
        [gemini, 400, { error: { status: 'INVALID_ARGUMENT', details: [{ reason: 'API_KEY_INVALID' }] } }, 'bad_key', false],
        [gemini, 'offline', null, 'offline', false],
      ];
      for (const [provider, status, body, code, retryable] of cases) {
        const outcome = await withMockedFetch(status, body, () => provider.sendReview(REQUEST));
        assert.equal([outcome.code, outcome.retryable], [code, retryable]);
        assert.ok(!outcome.message.includes('test-key'));
      }
    },
    'malformed JSON from a model is worth another try': async (assert) => {
      const outcome = await withMockedFetch(200, { stop_reason: 'end_turn', content: [{ type: 'text', text: '{"reviews": [' }] }, () => claude.sendReview(REQUEST));
      assert.equal([outcome.code, outcome.retryable], ['unknown', true]);
    },
    'model lists leave out models that cannot review charts': async (assert) => {
      const claudeModels = { data: [{ id: 'a', display_name: 'A', capabilities: { image_input: { supported: true } } }, { id: 'b', capabilities: { structured_outputs: { supported: false } } }] };
      assert.equal((await withMockedFetch(200, claudeModels, () => claude.listModels('k'))).result, [{ id: 'a', label: 'A' }]);
      const openaiModels = { data: ['gpt-6.3-astra', 'gpt-image-2.6-flare', 'gpt-realtime-2.1', 'whisper-1'].map((id) => ({ id, created: 1 })) };
      assert.equal((await withMockedFetch(200, openaiModels, () => openai.listModels('k'))).result.map((model) => model.id), ['gpt-6.3-astra']);
      const geminiModels = { models: [{ name: 'models/gemini-3.8-flash', displayName: 'Gemini 3.8 Flash', supportedGenerationMethods: ['generateContent'] }, { name: 'models/gemini-embedding-2', supportedGenerationMethods: ['embedContent'] }] };
      assert.equal((await withMockedFetch(200, geminiModels, () => gemini.listModels('k'))).result, [{ id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash' }]);
    },
  });
})((globalThis.StockNotebook = globalThis.StockNotebook || {}));
