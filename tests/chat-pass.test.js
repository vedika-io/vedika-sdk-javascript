const http = require('http');
const { VedikaClient } = require('../dist');
const { chatPassBody } = require('../dist/chat-pass');

const PASS = { pass: 'vct1.sealed', expiresAt: '2026-12-29T10:00:00Z', conversationId: 'c-1' };

/** A local server that records every request and answers with `status` and `body`. */
async function serve(status, body) {
  const requests = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      requests.push({ method: req.method, url: req.url, body: JSON.parse(Buffer.concat(chunks).toString()) });
      res.writeHead(status, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(body));
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const client = new VedikaClient({ apiKey: 'vk_test_local', baseUrl: `http://127.0.0.1:${server.address().port}`, maxRetries: 0 });
  return { requests, client, close: () => new Promise(resolve => server.close(resolve)) };
}

describe('createChatPass', () => {
  test('posts the set fields to the pass route and returns the pass', async () => {
    const s = await serve(200, PASS);
    try {
      expect(await s.client.createChatPass({ origin: 'https://example.com', language: 'hi', maxQuestions: 5, previousPass: undefined })).toEqual(PASS);
    } finally { await s.close(); }
    expect(s.requests).toEqual([{ method: 'POST', url: '/api/v1/chat/pass', body: { origin: 'https://example.com', language: 'hi', maxQuestions: 5 } }]);
    expect(chatPassBody({ origin: 'https://example.com' })).toEqual({ origin: 'https://example.com' });
  });

  test('gives the refusal code of the route', async () => {
    const s = await serve(400, { success: false, error: { code: 'INVALID_ORIGIN', message: 'no path' } });
    let error;
    try {
      await s.client.createChatPass({ origin: 'https://example.com/x' });
    } catch (e) { error = e; } finally { await s.close(); }
    expect(error.code).toBe('INVALID_ORIGIN');
  });
});
