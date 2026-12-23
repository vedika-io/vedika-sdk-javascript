const http = require('node:http');
const { VedikaClient, parseStreamEvent } = require('../dist');

// Reads the bodies a real HTTP server receives, and answers with the shapes the API sends.

const birthDetails = { datetime: '1990-06-15T14:30:00+05:30', latitude: 28.6139, longitude: 77.209, timezone: '+05:30' };
const searched = {
  searches: 1, pagesRead: 2, priceUsd: 0.02, usageUncertain: false,
  sources: [{ url: 'https://example.org/darshan', title: 'Darshan timings' }],
};

async function withServer(replies, run) {
  const requests = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const body = Buffer.concat(chunks).toString('utf8');
      requests.push({ method: req.method, path: req.url, headers: req.headers, body: body && JSON.parse(body) });
      const reply = replies[Math.min(requests.length, replies.length) - 1];
      res.writeHead(reply.status ?? 200, { 'Content-Type': reply.text ? 'text/event-stream' : 'application/json' });
      res.end(reply.text ?? JSON.stringify(reply.json));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const client = new VedikaClient({ apiKey: 'vk_test_local', baseUrl: `http://127.0.0.1:${server.address().port}` });
    jest.spyOn(client, 'sleep').mockResolvedValue(undefined);
    await run(client, requests);
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

const questions = ['What time does the temple open today?', 'aaj mandir kb khulega btaiye', 'आज मंदिर कब खुलेगा?', 'இன்று கோவில் எப்போது திறக்கும்?'];

test.each(questions)('a question can search the web: %s', async (question) => {
  await withServer([{ json: { success: true, response: 'At 4.', webSearch: searched } }], async (client, requests) => {
    const answer = await client.askQuestion({ question, birthDetails, speed: 'pro-ultra', webSearch: true });
    expect(requests[0].body).toEqual({ question, birthDetails, language: 'en', speed: 'pro-ultra', webSearch: true });
    expect(answer.webSearch).toEqual(searched);
  });
});

test('your own instructions go out as written, and an empty one is still sent', async () => {
  await withServer([{ json: { success: true } }], async (client, requests) => {
    const responseSchema = { type: 'object', properties: { day: { type: 'string' } } };
    await client.askQuestion({
      question: 'q', birthDetails, systemPrompt: 'Answer in two lines.', promptSystem: 'kp', responseFormat: 'json_schema', responseSchema,
    });
    await client.askQuestion({ question: 'q', birthDetails, systemPrompt: '', webSearch: false });
    await client.askQuestion({ question: 'q', birthDetails });
    expect(requests[0].body).toEqual({
      question: 'q', birthDetails, language: 'en', systemPrompt: 'Answer in two lines.', promptSystem: 'kp',
      responseFormat: 'json_schema', responseSchema,
    });
    expect(requests[1].body).toEqual({ question: 'q', birthDetails, language: 'en', systemPrompt: '', webSearch: false });
    expect(requests[2].body).toEqual({ question: 'q', birthDetails, language: 'en' });
  });
});

const stream = [
  ['started', { status: 'processing' }],
  ['step', { tool: 'vedika_natal_chart', count: 1, status: 'completed' }],
  ['safety', { metadata: { safety: { category: 'user_crisis', source: 'current_user', imminent: false, supportCard: 'Help line' } } }],
  ['thinking_progress', { text: 'Looking' }],
  ['clause', { text: 'It opens' }],
  ['clause', { text: 'at 4.' }],
  ['thinking_summary', { text: 'I looked up the timings.' }],
  ['completed', { success: true, response: 'It opens at 4.', conversationId: 'conv_1' }],
  ['billing_completed', { charged: 0.03 }],
  ['web_search', searched],
  ['data_sources', { message: 'm', sources: [] }],
].map(([event, data]) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`).join('');

test('a stream sends every field of a question and names what the search found', async () => {
  await withServer([{ text: stream }], async (client, requests) => {
    const open = await client.streamQuestion({
      question: 'q', birthDetails, speed: 'pro-ultra', webSearch: true, thinkingSummary: true, system: 'kp',
      partnerBirthDetails: birthDetails, includeRemedies: false, category: 'career', systemPrompt: 'Be brief.', promptSystem: 'kp',
    });
    const types = [];
    let printed = '';
    const final = await open.finalAnswer((event) => { types.push(event.type); printed += event.text ?? ''; });
    expect(requests[0].path).toBe('/api/v1/astrology/query/stream');
    expect(requests[0].body).toEqual({
      question: 'q', birthDetails, language: 'en', speed: 'pro-ultra', webSearch: true, thinkingSummary: true, system: 'kp',
      partnerBirthDetails: birthDetails, includeRemedies: false, category: 'career', systemPrompt: 'Be brief.', promptSystem: 'kp',
    });
    expect(types).not.toContain('unknown');
    expect(printed).toBe('It opens at 4.');
    expect(final).toMatchObject({ answer: 'It opens at 4.', webSearch: searched, thinkingSummary: 'I looked up the timings.' });
  });
});

test('every event the API documents has its own type and unknown stays unknown', () => {
  for (const event of [
    'started', 'step', 'stage_started', 'stage_completed', 'progress', 'safety', 'thinking_progress', 'clause', 'thinking_summary',
    'chart', 'card', 'answer_limited', 'completed', 'billing_completed', 'billing_error', 'web_search', 'data_sources', 'error',
  ]) expect(parseStreamEvent({ event, data: '{}' }).type).toBe(event);
  expect(parseStreamEvent({ event: 'ask_user', data: JSON.stringify({ call_id: 'c1', questions: [{ id: 'q1', header: 'h', question: 'q', options: [{ label: 'a' }] }] }) }).type).toBe('ask_user');
  expect(parseStreamEvent({ event: 'tool_use', data: JSON.stringify({ stopReason: 'tool_use', toolTurnId: 't1', toolUses: [] }) }).type).toBe('tool_use');
  expect(parseStreamEvent({ event: 'future_event_v9', data: '{"ok":true}' }).type).toBe('unknown');
});

test('the models come back with prices and limits', async () => {
  const list = {
    models: [{ id: 'pro-ultra', name: 'Vedika Pro Ultra', speed: 'pro-ultra', available: true, inputUsdPerMillion: 0.4, supports: { effort: ['low'] } }],
    limits: { questionCharacters: 2000, systemPromptCharacters: 12000, images: 5 },
  };
  await withServer([{ json: { success: true, ...list } }], async (client, requests) => {
    expect(await client.getModels()).toMatchObject(list);
    expect(requests.map((r) => `${r.method} ${r.path}`)).toEqual(['GET /api/v1/models']);
  });
});

test('a count sends the question as askQuestion would, and is tried again because it is free', async () => {
  const replies = [
    { status: 503, json: { error: 'The count failed.', code: 'SERVICE_UNAVAILABLE' } },
    { json: { success: true, inputTokens: 812, savedChatMessages: 6 } },
  ];
  await withServer(replies, async (client, requests) => {
    const count = await client.countTokens({ question: 'मेरा करियर?', speed: 'pro-ultra', conversationId: 'conv_1', systemPrompt: 'Be brief.' });
    expect(count).toMatchObject({ inputTokens: 812, savedChatMessages: 6 });
    expect(requests.map((r) => r.path)).toEqual(['/api/v1/models/count-tokens', '/api/v1/models/count-tokens']);
    expect(requests[1].body).toEqual({
      question: 'मेरा करियर?', language: 'en', speed: 'pro-ultra', conversationId: 'conv_1', systemPrompt: 'Be brief.',
    });
  });
});

test('a speed that cannot be counted is an error, not a zero', async () => {
  const refused = { status: 400, json: { error: 'This speed has no token count.', code: 'CONTROL_UNSUPPORTED_FOR_TIER' } };
  await withServer([refused], async (client, requests) => {
    await expect(client.countTokens({ question: 'q', speed: 'eco' })).rejects.toMatchObject({ statusCode: 400, code: 'CONTROL_UNSUPPORTED_FOR_TIER' });
    expect(requests).toHaveLength(1);
  });
});
