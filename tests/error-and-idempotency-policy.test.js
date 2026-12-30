const sdk = require('../dist');
const { VedikaClient } = sdk;

// Every billed route takes a caller retry key (`Idempotency-Key`), and a resend
// under the same key is charged once. So the client puts a key on every request
// except the Vastu scan operations, and a resend keeps it. These tests pin that,
// and the error rules: 402 typed and never retried, 429 judged by body `code`.

function lower(headers) {
  const out = {};
  for (const [k, v] of Object.entries(headers || {})) out[k.toLowerCase()] = v;
  return out;
}

function identityHeaders(config) {
  const h = lower(config.headers);
  return ['idempotency-key', 'x-idempotency-key', 'x-request-id'].filter((k) => h[k] !== undefined);
}

// Drive the real axios pipeline (interceptors included) through a custom adapter.
function installAdapter(client, respond) {
  const seen = [];
  client.client.defaults.adapter = async (config) => {
    // Snapshot: the retry path mutates and re-sends the same config object.
    seen.push({ method: config.method, url: config.url, baseURL: config.baseURL, params: config.params, data: config.data, headers: { ...config.headers } });
    const out = await respond(config, seen.length);
    if (out.status && out.status >= 400) {
      const err = new Error(`HTTP ${out.status}`);
      err.config = config;
      err.isAxiosError = true;
      err.response = { status: out.status, data: out.data === undefined ? {} : out.data, headers: out.headers || {}, config };
      throw err;
    }
    if (out.networkError) {
      const err = new Error('socket hang up');
      err.config = config;
      err.isAxiosError = true;
      err.request = {};
      throw err;
    }
    return { data: out.data === undefined ? { ok: true } : out.data, status: 200, statusText: 'OK', headers: {}, config };
  };
  return seen;
}

function newClient(options) {
  const client = new VedikaClient({ apiKey: 'vk_test_x', ...options });
  const sleeps = [];
  client.sleep = (ms) => { sleeps.push(ms); return Promise.resolve(); };
  return { client, sleeps };
}

describe('every request carries one retry key', () => {
  test.each([
    ['POST', '/v2/astrology/kundli'],
    ['POST', '/v2/astrology/dasha-periods'],
    ['POST', '/v2/western/synastry'],
    ['GET', '/v2/astrology/panchang'],
    ['GET', '/v2/astrology/muhurta-today'],
    ['GET', '/v2/calculators/flames/Asha/Ravi'],
    ['POST', '/v2/astrology/karana'],
    ['POST', '/v2/reports/prebuilt/generate'],
    ['POST', '/api/v1/astrology/query'],
    ['POST', '/api/v1/chart'],
    ['PUT', '/v2/astrology/kundli'],
    ['PATCH', '/v2/astrology/kundli'],
    ['DELETE', '/api/v1/conversations/abc'],
  ])('%s %s carries Idempotency-Key and no other identity header', async (method, path) => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: { ok: true } }));
    await client.request(method, path, method === 'POST' ? { body: {} } : {});
    expect(identityHeaders(seen[0])).toEqual(['idempotency-key']);
    expect(lower(seen[0].headers)['idempotency-key']).toBeTruthy();
  });

  test('named calculator methods send a new key for each call', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: { success: true, data: { ok: 1 } } }));
    await client.getKundli({ datetime: '1990-06-15T14:30:00+05:30', latitude: 28.6, longitude: 77.2 });
    await client.getKundli({ datetime: '1990-06-15T14:30:00+05:30', latitude: 28.6, longitude: 77.2 });
    await client.getPanchang({ date: '2026-10-06' });
    await client.checkCompatibility({ person1: {}, person2: {} });
    const keys = seen.map((c) => lower(c.headers)['idempotency-key']);
    expect(keys.every(Boolean)).toBe(true);
    expect(new Set(keys).size).toBe(4);
  });

  test('a key the caller put in the body is repeated in the header, not replaced', async () => {
    const { client } = newClient({ maxRetries: 1 });
    const seen = installAdapter(client, async (_c, n) => (n < 2 ? { status: 503 } : { data: { ok: true } }));
    await client.request('POST', '/v2/reports/prebuilt/generate', { body: { idempotencyKey: 'order-123' } });
    expect(seen.map((c) => lower(c.headers)['idempotency-key'])).toEqual(['order-123', 'order-123']);
  });

  test('a body key no header can carry gets no second key and is not resent', async () => {
    const { client } = newClient({ maxRetries: 3 });
    const seen = installAdapter(client, async () => ({ status: 503 }));
    await expect(client.request('POST', '/v2/astrology/kundli', { body: { idempotency_key: 'आदेश-१२३' } }))
      .rejects.toMatchObject({ name: 'ServerError' });
    expect(seen).toHaveLength(1);
    expect(identityHeaders(seen[0])).toEqual([]);
  });

  test.each(['Idempotency-Key', 'X-Idempotency-Key', 'X-Request-Id'])('a caller header %s is the only identity sent', async (name) => {
    const { client } = newClient();
    client.client.defaults.headers.common[name] = 'caller-key';
    const seen = installAdapter(client, async () => ({ data: { ok: true } }));
    await client.request('POST', '/v2/astrology/kundli', { body: {} });
    expect(identityHeaders(seen[0])).toEqual([name.toLowerCase()]);
    expect(lower(seen[0].headers)[name.toLowerCase()]).toBe('caller-key');
  });

  test('askQuestion keeps a stable key across a retried 503', async () => {
    const { client } = newClient({ maxRetries: 2 });
    const seen = installAdapter(client, async (_c, n) => (n < 3 ? { status: 503 } : { data: { answer: 'x' } }));
    await client.askQuestion({ question: 'q', birthDetails: { datetime: '1990-06-15T14:30:00+05:30', latitude: 1, longitude: 2 } });
    expect(seen).toHaveLength(3);
    const keys = seen.map((c) => lower(c.headers)['idempotency-key']);
    expect(keys[0]).toBeTruthy();
    expect(new Set(keys).size).toBe(1);
  });

  test('Vastu operations are keyed', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: { ok: true } }));
    await client.vastu('score/overall', { zone: 'north' });
    expect(lower(seen[0].headers)['idempotency-key']).toBeTruthy();
  });

  test('a caller key is sent as given', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: { ok: true } }));
    await client.post('/v2/astrology/karana', {}, { idempotencyKey: 'my-key-1' });
    expect(identityHeaders(seen[0])).toEqual(['idempotency-key']);
    expect(lower(seen[0].headers)['idempotency-key']).toBe('my-key-1');
  });
});

describe('a billed call is retried under one key', () => {
  test.each([
    ['a 502', { status: 502 }],
    ['a 503', { status: 503 }],
    ['a 504', { status: 504 }],
    ['a dropped connection', { networkError: true }],
  ])('a billed POST is resent after %s with the same key', async (_name, failure) => {
    const { client } = newClient({ maxRetries: 3 });
    const seen = installAdapter(client, async (_c, n) => (n < 2 ? failure : { data: { ok: true } }));
    await expect(client.getKundli({ latitude: 1, longitude: 2 })).resolves.toEqual({ ok: true });
    const keys = seen.map((c) => lower(c.headers)['idempotency-key']);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });

  test('a billed GET is resent after a 503 with the same key', async () => {
    const { client } = newClient({ maxRetries: 2 });
    const seen = installAdapter(client, async (_c, n) => (n < 2 ? { status: 503 } : { data: { ok: true } }));
    await expect(client.getPanchang({ date: '2026-10-06' })).resolves.toEqual({ ok: true });
    const keys = seen.map((c) => lower(c.headers)['idempotency-key']);
    expect(keys).toHaveLength(2);
    expect(keys[0]).toBeTruthy();
    expect(keys[1]).toBe(keys[0]);
  });
});

describe('402 insufficient balance', () => {
  const body = {
    success: false,
    error: 'Insufficient balance',
    message: 'Top up to continue',
    code: 'INSUFFICIENT_BALANCE_PRECHECK',
    wallet: { required: 0.05, available: 0.01, deficit: 0.04 },
    purchaseUrl: 'https://vedika.io/dashboard',
  };

  test('is typed with required, available, deficit and never retried', async () => {
    const { client, sleeps } = newClient({ maxRetries: 3 });
    const seen = installAdapter(client, async () => ({ status: 402, data: body }));
    const error = await client.askQuestion({ question: 'q', birthDetails: {} }).catch((e) => e);
    expect(error).toBeInstanceOf(sdk.InsufficientCreditsError);
    expect(error).toBeInstanceOf(sdk.VedikaAPIError);
    expect(error).toMatchObject({
      statusCode: 402,
      code: 'INSUFFICIENT_BALANCE_PRECHECK',
      required: 0.05,
      available: 0.01,
      deficit: 0.04,
      purchaseUrl: 'https://vedika.io/dashboard',
      message: 'Top up to continue',
    });
    expect(seen).toHaveLength(1);
    expect(sleeps).toEqual([]);
  });

  test('SUBSCRIPTION_EXPIRED stays its own class', async () => {
    const { client } = newClient();
    installAdapter(client, async () => ({ status: 402, data: { code: 'SUBSCRIPTION_EXPIRED', message: 'expired' } }));
    await expect(client.getPanchang()).rejects.toBeInstanceOf(sdk.SubscriptionExpiredError);
  });

  test('a voice 402 delivered as an arraybuffer is decoded', async () => {
    const { client } = newClient();
    const bytes = new TextEncoder().encode(JSON.stringify(body));
    installAdapter(client, async () => ({ status: 402, data: bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) }));
    const error = await client.askVoice({ audio: new Blob([new Uint8Array([1, 2, 3])]) }).catch((e) => e);
    expect(error).toBeInstanceOf(sdk.InsufficientCreditsError);
    expect(error.deficit).toBe(0.04);
  });
});

describe('401', () => {
  test('is typed with its code and not retried', async () => {
    const { client } = newClient({ maxRetries: 3 });
    const seen = installAdapter(client, async () => ({ status: 401, data: { code: 'INVALID_API_KEY', message: 'bad key' } }));
    await expect(client.getPanchang()).rejects.toMatchObject({ name: 'AuthenticationError', code: 'INVALID_API_KEY', message: 'bad key' });
    expect(seen).toHaveLength(1);
  });
});

describe('429 is read from the body code, not the headers', () => {
  test('DAILY_LIMIT_EXCEEDED is never retried, whatever the headers say', async () => {
    const { client, sleeps } = newClient({ maxRetries: 3 });
    const seen = installAdapter(client, async () => ({
      status: 429,
      headers: { 'x-ratelimit-remaining': '57', 'retry-after': '1' },
      data: { code: 'DAILY_LIMIT_EXCEEDED', message: 'daily', retryAfter: 3600, usage: { used: 100, limit: 100 }, upgradeUrl: 'https://vedika.io/pricing' },
    }));
    const error = await client.getPanchang({ date: '2026-10-06' }).catch((e) => e);
    expect(error).toBeInstanceOf(sdk.DailyLimitExceededError);
    expect(error).toBeInstanceOf(sdk.RateLimitError);
    expect(error).toMatchObject({ code: 'DAILY_LIMIT_EXCEEDED', retryAfter: 3600, upgradeUrl: 'https://vedika.io/pricing', usage: { used: 100, limit: 100 } });
    expect(seen).toHaveLength(1);
    expect(sleeps).toEqual([]);
  });

  test('RATE_LIMIT_EXCEEDED waits for body retryAfter, then succeeds', async () => {
    const { client, sleeps } = newClient({ maxRetries: 2 });
    const seen = installAdapter(client, async (_c, n) => (n === 1
      ? { status: 429, headers: { 'x-ratelimit-remaining': '0' }, data: { code: 'RATE_LIMIT_EXCEEDED', retryAfter: 2, limits: { perMinute: 30 } } }
      : { data: { ok: true } }));
    await expect(client.getPanchang()).resolves.toEqual({ ok: true });
    expect(seen).toHaveLength(2);
    expect(sleeps).toEqual([2000]);
  });

  test('a retryAfter beyond the cap is surfaced, not slept on', async () => {
    const { client, sleeps } = newClient({ maxRetries: 2 });
    const seen = installAdapter(client, async () => ({ status: 429, data: { code: 'RATE_LIMIT_EXCEEDED', retryAfter: 600 } }));
    const error = await client.getPanchang().catch((e) => e);
    expect(error).toBeInstanceOf(sdk.RateLimitError);
    expect(error).not.toBeInstanceOf(sdk.DailyLimitExceededError);
    expect(error.retryAfter).toBe(600);
    expect(seen).toHaveLength(1);
    expect(sleeps).toEqual([]);
  });

  test('a call with no usable header key retries a 429 only on RATE_LIMIT_EXCEEDED', async () => {
    const body = { idempotencyKey: 'आदेश-१२३' };
    const limited = newClient({ maxRetries: 1 });
    const seenLimited = installAdapter(limited.client, async (_c, n) => (n === 1 ? { status: 429, data: { code: 'RATE_LIMIT_EXCEEDED', retryAfter: 1 } } : { data: { ok: true } }));
    await expect(limited.client.request('POST', '/v2/astrology/kundli', { body })).resolves.toEqual({ ok: true });
    expect(seenLimited).toHaveLength(2);
    expect(identityHeaders(seenLimited[1])).toEqual([]);

    const unknown = newClient({ maxRetries: 3 });
    const seenUnknown = installAdapter(unknown.client, async () => ({ status: 429, data: { code: 'SOMETHING_NEW' } }));
    await expect(unknown.client.request('POST', '/v2/astrology/kundli', { body })).rejects.toBeInstanceOf(sdk.RateLimitError);
    expect(seenUnknown).toHaveLength(1);
  });

  test('PLAN_LIMIT_EXCEEDED is never retried', async () => {
    const { client } = newClient({ maxRetries: 3 });
    const seen = installAdapter(client, async () => ({ status: 429, data: { code: 'PLAN_LIMIT_EXCEEDED' } }));
    await expect(client.getPanchang()).rejects.toBeInstanceOf(sdk.RateLimitError);
    expect(seen).toHaveLength(1);
  });

  test('MONTHLY_SPEND_LIMIT_REACHED is never retried and surfaces its code', async () => {
    const { client, sleeps } = newClient({ maxRetries: 3 });
    const seen = installAdapter(client, async () => ({
      status: 429,
      headers: { 'x-ratelimit-remaining': '57', 'retry-after': '1' },
      data: { success: false, code: 'MONTHLY_SPEND_LIMIT_REACHED', message: 'Monthly spend limit reached', retryAfter: 1 },
    }));
    const error = await client.getPanchang({ date: '2026-10-06' }).catch((e) => e);
    expect(error).toBeInstanceOf(sdk.RateLimitError);
    expect(error).not.toBeInstanceOf(sdk.DailyLimitExceededError);
    expect(error).toMatchObject({ statusCode: 429, code: 'MONTHLY_SPEND_LIMIT_REACHED', message: 'Monthly spend limit reached' });
    expect(error.body).toMatchObject({ code: 'MONTHLY_SPEND_LIMIT_REACHED' });
    expect(seen).toHaveLength(1);
    expect(sleeps).toEqual([]);
  });
});

describe('422 is never retried', () => {
  test('a reused key is surfaced with its code', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ status: 422, data: { code: 'IDEMPOTENCY_KEY_REUSED', message: 'reused' } }));
    const error = await client.post('/v2/astrology/kundli', {}, { idempotencyKey: 'k' }).catch((e) => e);
    expect(error).toMatchObject({ name: 'ValidationError', code: 'IDEMPOTENCY_KEY_REUSED' });
    expect(seen).toHaveLength(1);
  });
});

describe('request(): the escape hatch cannot leave the API origin', () => {
  test.each([
    'https://evil.example/v2/astrology/kundli',
    '//evil.example/v2/astrology/kundli',
    'v2/astrology/kundli',
    '/v2/astrology/kundli\r\nX-Injected: 1',
    '/\\evil.example',
    '',
  ])('refuses %j before sending', async (path) => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: { ok: true } }));
    await expect(client.request('GET', path)).rejects.toBeInstanceOf(sdk.ValidationError);
    expect(seen).toHaveLength(0);
  });

  test('refuses an unknown method and a blank key', async () => {
    const { client } = newClient();
    installAdapter(client, async () => ({ data: {} }));
    await expect(client.request('TRACE', '/v2/x')).rejects.toBeInstanceOf(sdk.ValidationError);
    await expect(client.request('POST', '/v2/x', { idempotencyKey: '  ' })).rejects.toBeInstanceOf(sdk.ValidationError);
  });

  test('sends query and body to the API origin with Bearer auth and unwraps the envelope', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: { success: true, data: { value: 7 }, billing: { charged: 0.01 } } }));
    const result = await client.request('POST', '/v2/astrology/kundli', { body: { latitude: 1 }, query: { lang: 'hi' } });
    expect(result.value).toBe(7);
    expect(result.__envelope.billing).toEqual({ charged: 0.01 });
    expect(seen[0].url).toBe('/v2/astrology/kundli');
    expect(seen[0].baseURL).toBe('https://api.vedika.io');
    expect(seen[0].params).toEqual({ lang: 'hi' });
    expect(lower(seen[0].headers).authorization).toBe('Bearer vk_test_x');
  });
});

describe('OpenAPI 529, nested Error/ModelError shapes, and canonical wire payloads', () => {
  test('HTTP 529 ModelError is retried with the same key and throws ServerError with error.type code when exhausted', async () => {
    const { client, sleeps } = newClient({ maxRetries: 1 });
    const seen = installAdapter(client, async (_c, n) => (n === 1
      ? { status: 529, headers: { 'retry-after': '2' }, data: { type: 'error', error: { type: 'overloaded_error', message: 'The model is busy' } } }
      : { data: { ok: true } }));
    await expect(client.request('POST', '/v1/messages', { body: { model: 'pro-ultra' } })).resolves.toEqual({ ok: true });
    expect(seen).toHaveLength(2);
    expect(lower(seen[0].headers)['idempotency-key']).toBe(lower(seen[1].headers)['idempotency-key']);
    expect(sleeps).toEqual([2000]);

    const exhausted = newClient({ maxRetries: 0 });
    installAdapter(exhausted.client, async () => ({
      status: 529,
      data: { type: 'error', error: { type: 'overloaded_error', message: 'The model is busy' } },
    }));
    const err = await exhausted.client.request('POST', '/v1/messages', { body: {} }).catch((e) => e);
    expect(err).toBeInstanceOf(sdk.ServerError);
    expect(err).toMatchObject({ statusCode: 529, code: 'overloaded_error', message: 'The model is busy' });
  });

  test('nested Error and ChatCompletionError preserve code, message, and retryAfterSeconds', async () => {
    const { client } = newClient({ maxRetries: 2 });
    installAdapter(client, async () => ({
      status: 400,
      data: { success: false, error: { code: 'MISSING_DATETIME', message: 'datetime is required' } },
    }));
    const e400 = await client.post('/v2/astrology/birth-chart', {}).catch((e) => e);
    expect(e400).toMatchObject({ statusCode: 400, code: 'MISSING_DATETIME', message: 'HTTP 400: datetime is required' });

    const limited = newClient({ maxRetries: 3 });
    const seen429 = installAdapter(limited.client, async () => ({
      status: 429,
      data: { success: false, error: { code: 'DAILY_LIMIT_EXCEEDED', message: 'Daily cap reached' }, retryAfterSeconds: 45 },
    }));
    const e429 = await limited.client.getPanchang().catch((e) => e);
    expect(e429).toBeInstanceOf(sdk.DailyLimitExceededError);
    expect(e429).toMatchObject({ code: 'DAILY_LIMIT_EXCEEDED', message: 'Daily cap reached', retryAfter: 45 });
    expect(seen429).toHaveLength(1);
  });

  test('getNumerology and matrimony methods send OpenAPI required wire fields', async () => {
    const { client } = newClient();
    const seen = installAdapter(client, async () => ({ data: { success: true, data: {} } }));
    const birth = { datetime: '1990-06-15T14:30:00+05:30', latitude: 28.6139, longitude: 77.209, timezone: '+05:30' };
    await client.getNumerology({ name: 'Asha Rao', birthDate: '1990-06-15' });
    await client.matrimony.unifiedMatch(birth, birth);
    await client.matrimony.doshaCancellation(birth, birth);

    const parsed = seen.map((c) => (typeof c.data === 'string' ? JSON.parse(c.data) : c.data));
    expect(parsed[0]).toEqual({ name: 'Asha Rao', dateOfBirth: '1990-06-15' });
    expect(parsed[1]).toEqual({ male: birth, female: birth });
    expect(parsed[2]).toEqual({ male: birth, female: birth });
  });
});
