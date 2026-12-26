// A caller value never changes which path is called, and a loopback call never
// goes through an environment proxy.
const http = require('http');
const { VedikaClient, ValidationError } = require('../dist');

/** A loopback server that keeps every request line it gets. */
async function recorder() {
  const seen = [];
  const server = http.createServer((req, res) => {
    const call = { method: req.method, url: req.url, body: '' };
    seen.push(call);
    req.on('data', (part) => { call.body += part; });
    req.on('end', () => {
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, data: {} }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  return {
    seen,
    url: `http://127.0.0.1:${server.address().port}`,
    close: () => { server.closeAllConnections(); server.close(); },
  };
}

const PROXY_VARS = ['HTTP_PROXY', 'http_proxy', 'NO_PROXY', 'no_proxy', 'ALL_PROXY', 'all_proxy'];
let saved;
let origin;
let client;

beforeEach(async () => {
  saved = PROXY_VARS.map((name) => [name, process.env[name]]);
  for (const name of PROXY_VARS) delete process.env[name];
  origin = await recorder();
  client = new VedikaClient({ apiKey: 'vk_test_x', baseUrl: origin.url, maxRetries: 0 });
});

afterEach(() => {
  origin.close();
  for (const [name, value] of saved) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
});

const BIRTH = { datetime: '1990-06-15T14:30:00+05:30', latitude: 28.6, longitude: 77.2 };

// Every method that puts a single value into the path.
const SINGLE = {
  deleteConversation: (c, v) => c.deleteConversation(v),
  extendConversation: (c, v) => c.extendConversation(v),
  compactConversation: (c, v) => c.compactConversation(v),
  horoscopeSign: (c, v) => c.getHoroscope(v),
  horoscopePeriod: (c, v) => c.getHoroscope('aries', { period: v }),
  westernHoroscopeSign: (c, v) => c.getHoroscope(v, { system: 'western' }),
  prediction: (c, v) => c.getPrediction(v),
  westernRelationship: (c, v) => c.getWesternRelationship(v, BIRTH, BIRTH),
  mandala: (c, v) => c.vastuMandalaProject(v, {}),
  room: (c, v) => c.vastuRoom(v, {}),
  placement: (c, v) => c.vastuPlacement(v, {}),
  audit: (c, v) => c.vastuAudit(v, {}),
  score: (c, v) => c.vastuScore(v, {}),
  tarot: (c, v) => c.tarot.draw(v),
  crystals: (c, v) => c.crystals.byZodiac(v),
  dailyHoroscope: (c, v) => c.daily.horoscope(v),
};

// Methods whose value names an operation and may hold several segments.
const ROUTES = {
  birthChart: (c, v) => c.getBirthChartV2(v, BIRTH),
  dasha: (c, v) => c.getDashaV2(v, BIRTH),
  doshas: (c, v) => c.getDoshasV2(v, BIRTH),
  compatibility: (c, v) => c.getCompatibilityV2(v, BIRTH, BIRTH),
  muhurta: (c, v) => c.getMuhurtaV2(v),
  divisional: (c, v) => c.getDivisionalChart(v, BIRTH),
  ashtakavarga: (c, v) => c.getAshtakavarga(v, BIRTH),
  strength: (c, v) => c.getStrength(v, BIRTH),
  numerology: (c, v) => c.getNumerologyV2(v, {}),
  vastu: (c, v) => c.vastu(v, {}),
  vastuOperation: (c, v) => c.vastuOperation(v, {}),
  vastuReference: (c, v) => c.vastuReference(v),
};

const cases = (table, values) => Object.keys(table).flatMap((name) => values.map((value) => [name, value]));

// An empty horoscope period means the default ('daily'), so it is not a bad value.
test.each(cases(SINGLE, ['..', '.', '', 'a\\b', '../memory/x', 'a/b'])
  .filter(([name, value]) => !(name === 'horoscopePeriod' && value === '')))(
  '%s refuses %j before sending', async (name, value) => {
    await expect(SINGLE[name](client, value)).rejects.toBeInstanceOf(ValidationError);
    expect(origin.seen).toHaveLength(0);
  });

test.each(cases(ROUTES, ['..', '.', 'a\\b', '../memory/x', 'a/../b', 'a//b']))(
  '%s refuses the operation name %j before sending', async (name, value) => {
    await expect(ROUTES[name](client, value)).rejects.toBeInstanceOf(ValidationError);
    expect(origin.seen).toHaveLength(0);
  });

test.each([
  ['conversation id', (c) => c.deleteConversation('conv_1-a.b~c:d@e'), '/api/v1/conversations/conv_1-a.b~c:d@e'],
  ['horoscope period', (c) => c.getHoroscope('aries', { period: 'weekly' }), '/v2/astrology/horoscope/aries/weekly'],
  ['tarot spread', (c) => c.tarot.draw('celtic-cross'), '/v2/tarot/draw/celtic-cross'],
  ['nested numerology', (c) => c.getNumerologyV2('chaldean/life-path', {}), '/v2/astrology/numerology/chaldean/life-path'],
  ['nested dosha', (c) => c.getDoshasV2('dosha/grahan', BIRTH), '/v2/astrology/dosha/grahan'],
  ['vastu reference', (c) => c.vastuReference('/reference/directions/8'), '/v2/astrology/vastu/reference/directions/8'],
  ['vastu operation', (c) => c.vastu('score/overall', {}), '/v2/astrology/vastu/score/overall'],
])('a valid %s gives the same URL as before', async (_name, call, path) => {
  await call(client);
  expect(origin.seen.map((r) => r.url.split('?')[0])).toEqual([path]);
});

test.each([['a?x=1', 'a%3Fx=1'], ['a#b', 'a%23b'], ['%2e%2e', '%252e%252e']])(
  'URL syntax in %j stays inside its segment', async (value, encoded) => {
    await client.deleteConversation(value);
    expect(origin.seen.map((r) => r.url)).toEqual([`/api/v1/conversations/${encoded}`]);
  });

// The API refuses an extension with no JSON body (400 INVALID_JSON).
test.each([[undefined, 24], [72, 72]])('a chat is kept for %p hours more', async (hours, sent) => {
  await client.extendConversation('conv_1', hours);
  expect(origin.seen).toHaveLength(1);
  expect(origin.seen[0]).toMatchObject({ method: 'POST', url: '/api/v1/conversations/conv_1/extend' });
  expect(JSON.parse(origin.seen[0].body)).toEqual({ hours: sent });
});

test('a chat is made smaller on its own address', async () => {
  await client.compactConversation('conv_1');
  expect(origin.seen).toMatchObject([{ method: 'POST', url: '/api/v1/conversations/conv_1/compact' }]);
});

test('a loopback call ignores an environment proxy', async () => {
  const proxy = await recorder();
  try {
    process.env.HTTP_PROXY = proxy.url;
    process.env.http_proxy = proxy.url;
    await client.getPanchang();
    expect(proxy.seen).toHaveLength(0);
    expect(origin.seen).toHaveLength(1);
  } finally {
    proxy.close();
  }
});

test('the official origin still uses the environment proxy', () => {
  expect(new VedikaClient({ apiKey: 'vk_test_x' }).client.defaults.proxy).toBeUndefined();
});
