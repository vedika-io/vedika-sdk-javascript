const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const sdk = require('../dist');
const {
  VedikaClient, VedikaAPIError, ValidationError, InvalidInputError, RateLimitError, DailyLimitExceededError, TimeoutError,
  PalmErrorCode, PALM_DEFAULT_TIMEOUT_MS, palmRetakeTips, encodePalmImage, decodePalmPdf,
} = sdk;

const fixture = (name) => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'palmistry', `${name}.json`), 'utf8'));
const PHOTO = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const PHOTO_B64 = PHOTO.toString('base64');
const ID = fixture('reading').data.readingId;
const ID_B = 'palm_01HZX3K7Q9V5N2M8R4T6W0YBEF';

const lower = (headers) => Object.fromEntries(Object.entries(headers || {}).map(([k, v]) => [k.toLowerCase(), v]));

// Drive the real axios pipeline (interceptors included) through a custom adapter.
function installAdapter(client, respond) {
  const seen = [];
  client.client.defaults.adapter = async (config) => {
    seen.push({
      method: config.method,
      url: config.url,
      timeout: config.timeout,
      headers: lower({ ...config.headers }),
      body: typeof config.data === 'string' ? JSON.parse(config.data) : config.data,
    });
    const out = await respond(config, seen.length);
    if (out.timeout) {
      const err = new Error('timeout of 1ms exceeded');
      err.code = 'ECONNABORTED';
      err.config = config;
      err.isAxiosError = true;
      err.request = {};
      throw err;
    }
    if (out.status && out.status >= 400) {
      const err = new Error(`HTTP ${out.status}`);
      err.config = config;
      err.isAxiosError = true;
      err.response = { status: out.status, data: out.data === undefined ? {} : out.data, headers: out.headers || {}, config };
      throw err;
    }
    return { data: out.data, status: 200, statusText: 'OK', headers: {}, config };
  };
  return seen;
}

function newClient(options) {
  const client = new VedikaClient({ apiKey: 'vk_test_x', ...options });
  const sleeps = [];
  client.sleep = (ms) => { sleeps.push(ms); return Promise.resolve(); };
  return { client, sleeps };
}

async function caught(promise) {
  try { await promise; } catch (error) { return error; }
  throw new Error('expected the call to throw');
}

describe('palmistry.read', () => {
  test('sends one photo as base64 and returns the unwrapped reading with its readingId', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture('reading') }));
    const reading = await client.palmistry.read({ image: PHOTO, hand: 'right', language: 'hi', overlay: true });
    expect(seen).toHaveLength(1);
    expect(seen[0].method).toBe('post');
    expect(seen[0].url).toBe('/v2/palmistry/ai-reading');
    expect(seen[0].body).toEqual({ image: PHOTO_B64, hand: 'right', language: 'hi', overlay: true });
    expect(reading.readingId).toBe(ID);
    expect(reading.readingId).toMatch(/^palm_[0-9A-Z]{26}$/);
    expect(reading.reading.overview).toEqual(expect.any(String));
    expect(Array.isArray(reading.lines)).toBe(true);
    expect(reading.__envelope.billing.charged).toBe(0.05);
  });

  test.each([
    'Should I change my job?', 'naukri badlu ya nhi, btaiye', 'क्या मुझे नौकरी बदलनी चाहिए?', 'வேலை மாற வேண்டுமா?',
  ])('a deep reading answers the question sent with the photo: %s', async (question) => {
    const { client } = newClient();
    const answered = fixture('reading');
    const basedOn = [{ key: 'line:head', name: 'Head Line', kind: 'line', visible: true }];
    Object.assign(answered.data, { depth: 'deep', answer: 'Your head line is long.', basedOn });
    const seen = installAdapter(client, async () => ({ data: answered }));
    const reading = await client.palmistry.read({ image: PHOTO, depth: 'deep', question });
    expect(seen[0].body).toEqual({ image: PHOTO_B64, depth: 'deep', question });
    expect(reading).toMatchObject({ depth: 'deep', answer: 'Your head line is long.', basedOn });
  });

  test('a question goes with the birth details, and the reading carries the chart', async () => {
    const { client } = newClient();
    const answered = fixture('reading');
    const chart = { ascendant: { sign: 'Leo', lord: 'Sun' }, ayanamsa: 'Lahiri', houseSystem: 'whole_sign' };
    const timing = { system: 'vimshottari', mahaDasha: null, antarDasha: null };
    Object.assign(answered.data, { depth: 'deep', answer: 'Your head line is long.', chart, timing });
    const seen = installAdapter(client, async () => ({ data: answered }));
    const birthDetails = { datetime: '1990-05-15T10:30:00', latitude: 28.6139, longitude: 77.209 };
    const question = 'Should I change my job?';
    const reading = await client.palmistry.read({ image: PHOTO, depth: 'deep', question, birthDetails });
    expect(seen[0].body).toEqual({ image: PHOTO_B64, depth: 'deep', question, birthDetails });
    expect(reading).toMatchObject({ chart, timing });
  });

  test('omits optional fields the caller left out', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture('reading') }));
    await client.palmistry.read({ image: PHOTO });
    expect(seen[0].body).toEqual({ image: PHOTO_B64 });
  });

  test('reads both hands from two photos', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture('reading-both-hands') }));
    const reading = await client.palmistry.read({
      images: [{ image: PHOTO, hand: 'left' }, { image: { base64: 'QUJD' }, hand: 'right' }],
      dominantHand: 'right',
    });
    expect(seen[0].body).toEqual({
      images: [{ image: PHOTO_B64, hand: 'left' }, { image: 'QUJD', hand: 'right' }],
      dominantHand: 'right',
    });
    expect(reading.hands.left).toBeDefined();
    expect(reading.comparison).toBeDefined();
  });

  test('returns the traced picture when overlay is on', async () => {
    const { client } = newClient();
    installAdapter(client, async () => ({ data: fixture('reading-overlay') }));
    const reading = await client.palmistry.read({ image: PHOTO, overlay: true });
    expect(reading.overlay.mediaType).toBe('image/jpeg');
    expect(reading.overlay.data).toEqual(expect.any(String));
  });

  test.each([
    ['neither image nor images', {}],
    ['both image and images', { image: PHOTO, images: [{ image: PHOTO, hand: 'left' }] }],
    ['three photos', { images: [1, 2, 3].map(() => ({ image: PHOTO, hand: 'left' })) }],
    ['an empty photo', { image: new Uint8Array(0) }],
    ['a number as the photo', { image: 42 }],
  ])('refuses %s before sending anything', async (_name, request) => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture('reading') }));
    const error = await caught(client.palmistry.read(request));
    expect(error).toBeInstanceOf(ValidationError);
    expect(seen).toHaveLength(0);
  });
});

describe('input mistakes are raised by the SDK, not by the server', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'palm-input-'));
  const mistakes = [
    ['an empty photo', () => encodePalmImage(new Uint8Array(0))],
    ['an empty path', () => encodePalmImage('')],
    ['a missing file', () => encodePalmImage(path.join(dir, 'missing.jpg'))],
    ['a number as the photo', () => encodePalmImage(42)],
  ];

  test.each(mistakes)('%s: code INVALID_INPUT, no status, marked as raised before sending', (_name, run) => {
    let error;
    try { run(); } catch (e) { error = e; }
    expect(error).toBeInstanceOf(InvalidInputError);
    expect(error).toBeInstanceOf(ValidationError); // old instanceof checks keep working
    expect(error).toBeInstanceOf(VedikaAPIError);
    expect(error.code).toBe('INVALID_INPUT');
    expect(error.code).toBe(PalmErrorCode.INVALID_INPUT);
    expect(error.statusCode).toBeUndefined();
    expect(error.raisedBeforeSend).toBe(true);
    expect(error.name).toBe('InvalidInputError');
  });

  test('a bad readingId through the client is the same error and sends nothing', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture('reading') }));
    const error = await caught(client.palmistry.deleteReading('conv_1'));
    expect(error).toBeInstanceOf(InvalidInputError);
    expect(error.code).toBe('INVALID_INPUT');
    expect(error.raisedBeforeSend).toBe(true);
    expect(seen).toHaveLength(0);
  });

  test('a real server 422 is still a plain ValidationError with its status and no marker', async () => {
    const { client } = newClient();
    installAdapter(client, async () => ({ status: 422, data: fixture('error-not-a-palm') }));
    const error = await caught(client.palmistry.read({ image: PHOTO }));
    expect(error).toBeInstanceOf(ValidationError);
    expect(error).not.toBeInstanceOf(InvalidInputError);
    expect(error.statusCode).toBe(422);
    expect(error.raisedBeforeSend).toBeUndefined();
  });
});

describe('PalmErrorCode', () => {
  test('the birth-details code is the one the API sends, and the old name is an alias', () => {
    expect(PalmErrorCode.INVALID_BIRTH_DETAILS).toBe('INVALID_BIRTH_DETAILS');
    expect(PalmErrorCode.BIRTH_DETAILS_INVALID).toBe(PalmErrorCode.INVALID_BIRTH_DETAILS);
  });
});

describe('photo encoding', () => {
  test('accepts bytes, an ArrayBuffer, a data URI, { base64 } and a file path', () => {
    const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'palm-')), 'palm.jpg');
    fs.writeFileSync(file, PHOTO);
    const arrayBuffer = PHOTO.buffer.slice(PHOTO.byteOffset, PHOTO.byteOffset + PHOTO.byteLength);
    expect(encodePalmImage(PHOTO)).toBe(PHOTO_B64);
    expect(encodePalmImage(new Uint8Array(PHOTO))).toBe(PHOTO_B64);
    expect(encodePalmImage(arrayBuffer)).toBe(PHOTO_B64);
    expect(encodePalmImage(`data:image/jpeg;base64,${PHOTO_B64}`)).toBe(`data:image/jpeg;base64,${PHOTO_B64}`);
    expect(encodePalmImage({ base64: ` ${PHOTO_B64} ` })).toBe(PHOTO_B64);
    expect(encodePalmImage(file)).toBe(PHOTO_B64);
  });

  test('a missing or empty file is a ValidationError', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'palm-'));
    const empty = path.join(dir, 'empty.jpg');
    fs.writeFileSync(empty, '');
    expect(() => encodePalmImage(path.join(dir, 'missing.jpg'))).toThrow(ValidationError);
    expect(() => encodePalmImage(empty)).toThrow(ValidationError);
    expect(() => encodePalmImage('')).toThrow(ValidationError);
    expect(() => encodePalmImage({ base64: '  ' })).toThrow(ValidationError);
  });

  test('a long base64 string passed as the photo is taken as the photo, not as a path', async () => {
    const big = Buffer.alloc(3000, 7).toString('base64');
    expect(encodePalmImage(big)).toBe(big);
    expect(encodePalmImage(` ${big}\n`)).toBe(big);
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture('reading') }));
    await client.palmistry.read({ image: big });
    expect(seen[0].body.image).toBe(big);
  });

  test('an unreadable path error never repeats a long string, which may be the photo', () => {
    const photoText = `not a path: ${'QUJDRA'.repeat(500)} tail`;
    let error;
    try { encodePalmImage(photoText); } catch (e) { error = e; }
    expect(error).toBeInstanceOf(ValidationError);
    expect(error.message.length).toBeLessThan(200);
    expect(error.message).not.toContain('QUJDRA');
    expect(error.message).toContain(`${photoText.length} characters`);
    expect(error.message).toContain('base64');
  });

  test('a short unreadable path is named but cut at 40 characters', () => {
    const shortPath = `/no/such/dir/${'x'.repeat(60)}.jpg`;
    let error;
    try { encodePalmImage(shortPath); } catch (e) { error = e; }
    expect(error).toBeInstanceOf(ValidationError);
    expect(error.message).toContain(shortPath.slice(0, 40));
    expect(error.message).not.toContain(shortPath);
  });
});

describe('PalmErrorCode', () => {
  test('names the codes callers meet on the palm routes', () => {
    for (const code of [
      'SANDBOX_KEY_SCOPE', 'LIVE_KEY_REQUIRED', 'PALM_ASK_UNAVAILABLE', 'ANSWER_CHECK_UNAVAILABLE', 'NAME_INVALID',
      'BRANDING_INVALID', 'CHART_UNAVAILABLE', 'PALM_READING_INCOMPLETE', 'PALM_COMPARISON_NOT_POSSIBLE',
    ]) {
      expect(PalmErrorCode[code]).toBe(code);
    }
  });
});

describe('palmistry.ask', () => {
  test('sends a Hinglish question with history', async () => {
    const { client } = newClient();
    const answer = { ...fixture('ask-answered') };
    answer.data = { ...answer.data, language: 'hinglish' };
    const seen = installAdapter(client, async () => ({ data: answer }));
    const history = [{ role: 'user', content: 'Meri life line kaisi hai?' }, { role: 'assistant', content: 'Saaf aur lambi hai.' }];
    const result = await client.palmistry.ask({ readingId: ID, question: 'Meri career line kaisi hai?', language: 'hinglish', history });
    expect(seen[0].url).toBe('/v2/palmistry/ask');
    expect(seen[0].body).toEqual({ readingId: ID, question: 'Meri career line kaisi hai?', language: 'hinglish', history });
    expect(result.status).toBe('answered');
    expect(result.language).toBe('hinglish');
    expect(result.basedOn[0]).toEqual(expect.objectContaining({ key: expect.any(String), visible: expect.any(Boolean) }));
  });

  test.each([
    ['hi-Latn', 'Meri career line kaisi hai?'],
    ['hi', 'मेरी करियर रेखा कैसी है?'],
    ['en', 'What does my heart line say?'],
    [undefined, 'meri heart line btaiye, nhi smjha'],
  ])('passes language %s and the question text through unchanged', async (language, question) => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture('ask-hindi') }));
    await client.palmistry.ask({ readingId: ID, question, language });
    expect(seen[0].body.question).toBe(question);
    expect(seen[0].body.language).toBe(language);
  });

  test('returns a question the palm cannot answer as a normal result', async () => {
    const { client } = newClient();
    installAdapter(client, async () => ({ data: fixture('ask-not-shown') }));
    const result = await client.palmistry.ask({ readingId: ID, question: 'When will I die?' });
    expect(result.status).toBe('not_shown');
  });

  test('refuses an id that is not a palm readingId', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: {} }));
    for (const readingId of [undefined, '', 'abc', 123]) {
      expect(await caught(client.palmistry.ask({ readingId, question: 'hello there' }))).toBeInstanceOf(ValidationError);
    }
    expect(seen).toHaveLength(0);
  });
});

describe('compatibility, withChart and reportPdf', () => {
  test('compatibility sends both ids and names', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture('compatibility') }));
    const result = await client.palmistry.compatibility({ readingIdA: ID, readingIdB: ID_B, language: 'hi', nameA: 'Asha', nameB: 'Ravi' });
    expect(seen[0].url).toBe('/v2/palmistry/compatibility');
    expect(seen[0].body).toEqual({ readingIdA: ID, readingIdB: ID_B, language: 'hi', nameA: 'Asha', nameB: 'Ravi' });
    expect(result.overall.maxPoints).toBe(6);
    expect(result.readings.a.readingId).toMatch(/^palm_/);
  });

  test('compatibility refuses a bad second id', async () => {
    const { client } = newClient();
    installAdapter(client, async () => ({ data: {} }));
    expect(await caught(client.palmistry.compatibility({ readingIdA: ID, readingIdB: 'x' }))).toBeInstanceOf(ValidationError);
  });

  test('withChart sends the birth details', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture('with-chart') }));
    const result = await client.palmistry.withChart({
      readingId: ID, datetime: '1990-05-15T10:30:00', latitude: 28.6139, longitude: 77.209, timezone: '+05:30', language: 'en',
    });
    expect(seen[0].url).toBe('/v2/palmistry/with-chart');
    expect(seen[0].body).toEqual({
      readingId: ID, datetime: '1990-05-15T10:30:00', latitude: 28.6139, longitude: 77.209, timezone: '+05:30', language: 'en',
    });
    expect(result.chart.ayanamsa).toBe('Lahiri');
    expect(result.synthesis.alignment).toEqual(expect.any(String));
  });

  test('reportPdf sends lang, name, branding and the chart', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture('report-pdf') }));
    const includeChart = { datetime: '1990-05-15T10:30:00', latitude: 28.6, longitude: 77.2, timezone: '+05:30' };
    const result = await client.palmistry.reportPdf({
      readingId: ID, language: 'hi', name: 'Asha', branding: { name: 'Acme', accentColor: '#6d28d9' }, includeChart,
    });
    expect(seen[0].url).toBe('/v2/palmistry/report-pdf');
    expect(seen[0].body).toEqual({
      readingId: ID, lang: 'hi', name: 'Asha', branding: { name: 'Acme', accentColor: '#6d28d9' }, includeChart,
    });
    expect(result.contentType).toBe('application/pdf');
    expect(result.pageCount).toBe(8);
  });

  test('reportPdfBytes decodes the PDF into bytes', async () => {
    const { client } = newClient();
    installAdapter(client, async () => ({ data: fixture('report-pdf') }));
    const bytes = await client.palmistry.reportPdfBytes({ readingId: ID });
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(Buffer.from(bytes).subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(bytes.length).toBe(fixture('report-pdf').data.pdfBytes);
  });

  test('decodePalmPdf refuses a missing or non-PDF body', () => {
    expect(() => decodePalmPdf({})).toThrow(VedikaAPIError);
    expect(() => decodePalmPdf({ pdfBase64: Buffer.from('not a pdf at all').toString('base64') })).toThrow(VedikaAPIError);
  });
});

describe('palmistry.deleteReading', () => {
  test('posts the id to delete-reading and returns the result', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: { success: true, data: { readingId: ID, deleted: true } } }));
    const result = await client.palmistry.deleteReading(ID);
    expect(seen[0].method).toBe('post');
    expect(seen[0].url).toBe('/v2/palmistry/delete-reading');
    expect(seen[0].body).toEqual({ readingId: ID });
    expect(result).toEqual({ readingId: ID, deleted: true });
  });

  test('is resent after a server error under one retry key', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ status: 503, data: { success: false } }));
    const error = await caught(client.palmistry.deleteReading(ID));
    expect(error.statusCode).toBe(503);
    expect(seen.length).toBeGreaterThan(1);
    expect(seen[0].headers['idempotency-key']).toBeTruthy();
    expect(new Set(seen.map((s) => s.headers['idempotency-key'])).size).toBe(1);
  });

  test('an unknown or expired id surfaces as a 404 with the palm code', async () => {
    const { client } = newClient();
    installAdapter(client, async () => ({ status: 404, data: fixture('error-reading-not-found') }));
    const error = await caught(client.palmistry.deleteReading(ID));
    expect(error).toBeInstanceOf(VedikaAPIError);
    expect(error.statusCode).toBe(404);
    expect(error.code).toBe(PalmErrorCode.PALM_READING_NOT_FOUND);
  });

  test('refuses an id that is not a palm readingId', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: {} }));
    expect(await caught(client.palmistry.deleteReading('conv_1'))).toBeInstanceOf(ValidationError);
    expect(seen).toHaveLength(0);
  });
});

describe('timeouts', () => {
  const calls = [
    ['read', (c) => c.palmistry.read({ image: PHOTO }), 'reading'],
    ['ask', (c) => c.palmistry.ask({ readingId: ID, question: 'hello there' }), 'ask-answered'],
    ['compatibility', (c) => c.palmistry.compatibility({ readingIdA: ID, readingIdB: ID_B }), 'compatibility'],
    ['withChart', (c) => c.palmistry.withChart({ readingId: ID, datetime: '1990-05-15T10:30:00', latitude: 1, longitude: 2 }), 'with-chart'],
    ['reportPdf', (c) => c.palmistry.reportPdf({ readingId: ID }), 'report-pdf'],
  ];

  test('the palm default is at least 90 seconds', () => {
    expect(PALM_DEFAULT_TIMEOUT_MS).toBeGreaterThanOrEqual(90_000);
  });

  test.each(calls)('%s uses at least 90 seconds by default', async (_name, call, fx) => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture(fx) }));
    await call(client);
    expect(seen[0].timeout).toBeGreaterThanOrEqual(90_000);
    expect(seen[0].timeout).toBe(PALM_DEFAULT_TIMEOUT_MS);
  });

  test('a longer client timeout is kept', async () => {
    const { client } = newClient({ timeout: 300_000 });
    const seen = installAdapter(client, async () => ({ data: fixture('reading') }));
    await client.palmistry.read({ image: PHOTO });
    expect(seen[0].timeout).toBe(300_000);
  });

  test('the caller can override it per call', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture('reading') }));
    await client.palmistry.read({ image: PHOTO }, { timeout: 5_000 });
    expect(seen[0].timeout).toBe(5_000);
  });

  test.each([0, -1, NaN, '5000'])('refuses the timeout %p', async (timeout) => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture('reading') }));
    expect(await caught(client.palmistry.read({ image: PHOTO }, { timeout }))).toBeInstanceOf(ValidationError);
    expect(seen).toHaveLength(0);
  });

  // A long answer that is not streamed may take up to 110 s.
  test('other methods wait two minutes by default', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: { success: true, data: { ok: 1 } } }));
    await client.getKundli({ datetime: '1990-06-15T14:30:00+05:30', latitude: 28.6, longitude: 77.2 });
    expect(seen[0].timeout).toBe(120_000);
  });

  test('a call that times out raises TimeoutError once its retries are spent', async () => {
    const { client } = newClient({ maxRetries: 1 });
    const seen = installAdapter(client, async () => ({ timeout: true }));
    const error = await caught(client.palmistry.read({ image: PHOTO }));
    expect(error).toBeInstanceOf(TimeoutError);
    expect(seen).toHaveLength(2);
    expect(seen[1].headers['idempotency-key']).toBe(seen[0].headers['idempotency-key']);
  });
});

describe('retry key and retries', () => {
  const paid = [
    ['read', (c, o) => c.palmistry.read({ image: PHOTO }, o), '/v2/palmistry/ai-reading', 'reading'],
    ['ask', (c, o) => c.palmistry.ask({ readingId: ID, question: 'hello there' }, o), '/v2/palmistry/ask', 'ask-answered'],
    ['compatibility', (c, o) => c.palmistry.compatibility({ readingIdA: ID, readingIdB: ID_B }, o), '/v2/palmistry/compatibility', 'compatibility'],
    ['withChart', (c, o) => c.palmistry.withChart({ readingId: ID, datetime: '1990-05-15T10:30:00', latitude: 1, longitude: 2 }, o), '/v2/palmistry/with-chart', 'with-chart'],
    ['reportPdf', (c, o) => c.palmistry.reportPdf({ readingId: ID }, o), '/v2/palmistry/report-pdf', 'report-pdf'],
  ];

  test.each(paid)('%s carries an Idempotency-Key and no other identity header', async (_name, call, url, fx) => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture(fx) }));
    await call(client);
    expect(seen[0].url).toBe(url);
    expect(seen[0].headers['idempotency-key']).toEqual(expect.any(String));
    expect(seen[0].headers['idempotency-key'].length).toBeGreaterThan(8);
    expect(seen[0].headers['x-request-id']).toBeUndefined();
    expect(seen[0].headers['x-idempotency-key']).toBeUndefined();
  });

  test.each(paid)('%s is retried after a 503 under the same key', async (_name, call, _url, fx) => {
    const { client, sleeps } = newClient();
    const seen = installAdapter(client, async (_c, n) => (n < 3 ? { status: 503, data: {} } : { data: fixture(fx) }));
    await call(client);
    expect(seen).toHaveLength(3);
    expect(new Set(seen.map((s) => s.headers['idempotency-key'])).size).toBe(1);
    expect(sleeps).toHaveLength(2);
  });

  test('a call gets a new key each time, and a caller key is used unchanged', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture('reading') }));
    await client.palmistry.read({ image: PHOTO });
    await client.palmistry.read({ image: PHOTO });
    await client.palmistry.read({ image: PHOTO }, { idempotencyKey: 'order-1234' });
    expect(seen[0].headers['idempotency-key']).not.toBe(seen[1].headers['idempotency-key']);
    expect(seen[2].headers['idempotency-key']).toBe('order-1234');
  });

  test('refuses a blank caller key', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: fixture('reading') }));
    expect(await caught(client.palmistry.read({ image: PHOTO }, { idempotencyKey: '  ' }))).toBeInstanceOf(ValidationError);
    expect(seen).toHaveLength(0);
  });

  test('an unreadable photo (422) is never retried', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ status: 422, data: fixture('error-not-a-palm') }));
    await caught(client.palmistry.read({ image: PHOTO }));
    expect(seen).toHaveLength(1);
  });

  test('a payment problem (402) is never retried', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ status: 402, data: { success: false, code: 'INSUFFICIENT_BALANCE' } }));
    await caught(client.palmistry.read({ image: PHOTO }));
    expect(seen).toHaveLength(1);
  });
});

describe('error mapping', () => {
  test('422 not a palm: ValidationError with the code and the retake tips', async () => {
    const { client } = newClient();
    installAdapter(client, async () => ({ status: 422, data: fixture('error-not-a-palm') }));
    const error = await caught(client.palmistry.read({ image: PHOTO }));
    expect(error).toBeInstanceOf(ValidationError);
    expect(error.statusCode).toBe(422);
    expect(error.code).toBe(PalmErrorCode.PALM_NOT_DETECTED);
    expect(error.message).toMatch(/not charged/);
    const tips = palmRetakeTips(error);
    expect(tips.length).toBeGreaterThan(0);
    expect(tips.every((tip) => typeof tip === 'string')).toBe(true);
  });

  test('422 unclear photo: ValidationError with PALM_IMAGE_UNCLEAR', async () => {
    const { client } = newClient();
    installAdapter(client, async () => ({ status: 422, data: fixture('error-unclear') }));
    const error = await caught(client.palmistry.read({ image: PHOTO }));
    expect(error).toBeInstanceOf(ValidationError);
    expect(error.code).toBe(PalmErrorCode.PALM_IMAGE_UNCLEAR);
    expect(palmRetakeTips(error).length).toBeGreaterThan(0);
  });

  test('palmRetakeTips is empty for any other error', () => {
    expect(palmRetakeTips(new ValidationError('x'))).toEqual([]);
    expect(palmRetakeTips(undefined)).toEqual([]);
  });

  test('400 INVALID_LANG_PARAM', async () => {
    const { client } = newClient();
    installAdapter(client, async () => ({ status: 400, data: fixture('error-bad-language') }));
    const error = await caught(client.palmistry.reportPdf({ readingId: ID, language: 'xx' }));
    expect(error).toBeInstanceOf(VedikaAPIError);
    expect(error.statusCode).toBe(400);
    expect(error.code).toBe(PalmErrorCode.INVALID_LANG_PARAM);
  });

  test('413 PAYLOAD_TOO_LARGE', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ status: 413, data: fixture('error-too-large') }));
    const error = await caught(client.palmistry.read({ image: PHOTO }));
    expect(error).toBeInstanceOf(VedikaAPIError);
    expect(error.statusCode).toBe(413);
    expect(error.code).toBe(PalmErrorCode.PAYLOAD_TOO_LARGE);
    expect(seen).toHaveLength(1);
  });

  test('404 PALM_READING_NOT_FOUND on a follow-up', async () => {
    const { client } = newClient();
    installAdapter(client, async () => ({ status: 404, data: fixture('error-reading-not-found') }));
    const error = await caught(client.palmistry.ask({ readingId: ID, question: 'hello there' }));
    expect(error.statusCode).toBe(404);
    expect(error.code).toBe(PalmErrorCode.PALM_READING_NOT_FOUND);
  });

  test('429 per-minute limit is retried and then raises RateLimitError', async () => {
    const { client, sleeps } = newClient({ maxRetries: 2 });
    const seen = installAdapter(client, async () => ({ status: 429, data: { success: false, code: 'RATE_LIMIT_EXCEEDED', retryAfter: 2 } }));
    const error = await caught(client.palmistry.read({ image: PHOTO }));
    expect(error).toBeInstanceOf(RateLimitError);
    expect(error.retryAfter).toBe(2);
    expect(seen).toHaveLength(3);
    expect(sleeps).toEqual([2000, 2000]);
  });

  test('429 daily limit raises DailyLimitExceededError at once', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ status: 429, data: { success: false, code: 'DAILY_LIMIT_EXCEEDED' } }));
    const error = await caught(client.palmistry.ask({ readingId: ID, question: 'hello there' }));
    expect(error).toBeInstanceOf(DailyLimitExceededError);
    expect(seen).toHaveLength(1);
  });
});

describe('palm docs', () => {
  const read = (...parts) => fs.readFileSync(path.join(__dirname, '..', ...parts), 'utf8');
  const palmSection = (text) => text.slice(text.indexOf('### 🖐️ Palm Reading'), text.indexOf('## 🌍 Multi-Language Support'));

  test('the README palm section says how to test free in the sandbox', () => {
    const section = palmSection(read('README.md'));
    expect(section).toContain('/sandbox/v2/palmistry/ai-reading');
    expect(section).toContain('SANDBOX_KEY_SCOPE');
  });

  test('the palm example has a sandbox run and no base-URL switch', () => {
    const example = read('examples', 'palmistry.js');
    expect(example).toContain('/sandbox/v2/palmistry/ai-reading');
    expect(example).not.toContain('VEDIKA_BASE_URL');
  });
});
