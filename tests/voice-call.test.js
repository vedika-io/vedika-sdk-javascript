const http = require('http');
const fs = require('node:fs');
const path = require('node:path');
const { VedikaClient, VedikaAPIError } = require('../dist');
const { voiceCallBody } = require('../dist/voice-call');

const LINK = {
  url: 'wss://voice.example.invalid',
  token: 'header.payload.signature',
  room: 'vc-00000000-0000-4000-8000-000000000001',
  expiresAt: '2027-01-15T08:10:00Z',
  tier: 'vedika-voice-expressive',
};
const BIRTH = { datetime: '1990-05-15T10:30:00+05:30', latitude: 28.6139, longitude: 77.209 };

/** A local server that records every request and answers from `answer(req)`: [status, contentType, body]. */
async function serve(answer) {
  const requests = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', chunk => chunks.push(chunk));
    req.on('end', () => {
      requests.push({ method: req.method, url: req.url, headers: req.headers, raw: Buffer.concat(chunks) });
      const [status, contentType, body] = answer(req);
      res.writeHead(status, { 'Content-Type': contentType });
      res.end(body);
    });
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const client = () => new VedikaClient({ apiKey: 'vk_test_local', baseUrl: `http://127.0.0.1:${server.address().port}`, maxRetries: 0 });
  return { requests, client, close: () => new Promise(resolve => server.close(resolve)) };
}

const json = (status, body) => () => [status, 'application/json', JSON.stringify(body)];

async function refusedWith(status, body, options) {
  const s = await serve(json(status, body));
  let error;
  try {
    await s.client().createVoiceCall(options);
  } catch (e) { error = e; } finally { await s.close(); }
  return { error, requests: s.requests };
}

describe('createVoiceCall', () => {
  test('posts camelCase fields to the call route and returns the parsed link', async () => {
    const s = await serve(json(200, LINK));
    try {
      const link = await s.client().createVoiceCall({
        tier: 'vedika-voice-turbo', language: 'hi',
        conversationId: 'conv-1', birth: BIRTH, ttlSeconds: 600,
        agent: 'agent-1', voice: 'kabir', model: 'turbo-3', speed: 1.1,
        stability: 0.4, volume: 1.2, variables: { name: 'आशा' }, show: ['chart', 'card'],
      });
      expect(link).toEqual(LINK);
    } finally { await s.close(); }
    expect(s.requests).toHaveLength(1);
    expect(s.requests[0].method).toBe('POST');
    expect(s.requests[0].url).toBe('/api/v1/voice/call');
    expect(s.requests[0].headers['content-type']).toMatch(/^application\/json/);
    expect(JSON.parse(s.requests[0].raw.toString())).toEqual({
      tier: 'vedika-voice-turbo', language: 'hi',
      conversationId: 'conv-1', birth: BIRTH, ttlSeconds: 600,
      agent: 'agent-1', voice: 'kabir', model: 'turbo-3', speed: 1.1,
      stability: 0.4, volume: 1.2, variables: { name: 'आशा' }, show: ['chart', 'card'],
    });
  });

  test('leaves out every field that is not set', async () => {
    const s = await serve(json(200, LINK));
    try {
      const client = s.client();
      await client.createVoiceCall();
      await client.createVoiceCall({ language: 'hi', ttlSeconds: 60, tier: undefined });
    } finally { await s.close(); }
    expect(s.requests.map(r => JSON.parse(r.raw.toString()))).toEqual([{}, { language: 'hi', ttlSeconds: 60 }]);
    expect(voiceCallBody({ language: '', ttlSeconds: 0 })).toEqual({ language: '', ttlSeconds: 0 });
  });

  test('sends only the fields the call route accepts, whatever else the options carry', () => {
    // The route refuses unknown fields with 400.
    const body = voiceCallBody({ tier: 't', language: 'hi', conversationId: 'c', birth: BIRTH, ttlSeconds: 60, persona: 'x', extra: 1 });
    expect(Object.keys(body).sort()).toEqual(['birth', 'conversationId', 'language', 'tier', 'ttlSeconds']);
  });

  test('a key at its live-link limit gets the 429 and its code, and the request is not repeated', async () => {
    const { error, requests } = await refusedWith(429, { error: { code: 'VOICE_CALL_LIMIT', message: 'This key already has 3 live call links.' } });
    expect(error).toBeInstanceOf(VedikaAPIError);
    expect(error.statusCode).toBe(429);
    expect(error.code).toBe('VOICE_CALL_LIMIT');
    expect(requests).toHaveLength(1);
  });

  test('a bad ttl is the API refusal with its code', async () => {
    const { error } = await refusedWith(400, { error: { code: 'INVALID_TTL', message: 'ttlSeconds must be 60 to 3600.' } }, { ttlSeconds: 5 });
    expect(error).toBeInstanceOf(VedikaAPIError);
    expect(error.statusCode).toBe(400);
    expect(error.code).toBe('INVALID_TTL');
  });
});

describe('askVoice persona', () => {
  const audio = () => [200, 'audio/wav', Buffer.from('RIFF-test-audio')];

  test('sends x-vedika-voice-persona only when a persona is given', async () => {
    const s = await serve(audio);
    try {
      const client = s.client();
      const result = await client.askVoice({ audio: Buffer.from('audio-bytes'), persona: 'maitri' });
      expect(result.kind).toBe('binary');
      await client.askVoice({ audio: Buffer.from('audio-bytes') });
    } finally { await s.close(); }
    const [withPersona, without] = s.requests;
    expect(withPersona.url).toBe('/api/v1/voice');
    expect(withPersona.headers['x-vedika-voice-persona']).toBe('maitri');
    expect(withPersona.headers['content-type']).toMatch(/^multipart\/form-data; boundary=/);
    expect(without.headers['x-vedika-voice-persona']).toBeUndefined();
  });
});

describe('call link types and text', () => {
  test('the persona and call link types are part of the public types', () => {
    const dist = path.join(__dirname, '..', 'dist');
    const types = fs.readFileSync(path.join(dist, 'voice-call.d.ts'), 'utf8');
    expect(types).toMatch(/createVoiceCall\(options\?: VoiceCallOptions\): Promise<VoiceCallLink>/);
    expect(fs.readFileSync(path.join(dist, 'types.d.ts'), 'utf8')).toMatch(/interface VoiceQuery\s*{[^}]*persona\?: string/);
    expect(fs.readFileSync(path.join(dist, 'index.d.ts'), 'utf8')).toMatch(/VoiceCallOptions, VoiceCallLink/);
  });

  test('the call link source names no voice vendor', () => {
    // Built from pieces so this file does not carry the names either.
    const vendors = new RegExp(['Carte' + 'sia', 'Eleven' + 'Labs', 'Open' + 'AI', 'Live' + 'Kit'].join('|'), 'i');
    const source = fs.readFileSync(path.join(__dirname, '..', 'src', 'voice-call.ts'), 'utf8');
    expect(source).not.toMatch(vendors);
  });
});
