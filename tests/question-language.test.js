const http = require('http');
const { VedikaClient } = require('../dist');

// A kit sends `language` only when the developer chose one. A default of "en" made a
// Hindi, Hinglish or Tamil question come back in English. These tests read the bodies
// a real HTTP server receives.

const birthDetails = { datetime: '1990-06-15T14:30:00+05:30', latitude: 28.6139, longitude: 77.209, timezone: '+05:30' };
const report = { method: 'audit', defects: [{ room: 'toilet', zone: 'NE' }] };

const QUESTIONS = [
  ['English', 'When will I get married?'],
  ['Hinglish', 'mri shadi kb hogi btaiye'],
  ['Hindi', 'मेरी शादी कब होगी?'],
  ['Tamil', 'என் திருமணம் எப்போது?'],
];

// Every way a question leaves the client.
const CALLS = {
  ask: (client, extra) => client.askQuestion({ birthDetails, ...extra }),
  stream: async (client, extra) => {
    for await (const event of await client.streamQuestion({ birthDetails, ...extra })) void event;
  },
  'token count': (client, extra) => client.countTokens({ birthDetails, ...extra }),
  'Vastu report question': (client, extra) => client.askVastuReport({ report, ...extra }),
};

async function bodiesFrom(clientOptions, run) {
  const bodies = [];
  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      bodies.push(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      if (req.url.endsWith('/stream')) {
        res.writeHead(200, { 'Content-Type': 'text/event-stream' });
        res.end('event: completed\ndata: {"success":true}\n\n');
        return;
      }
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ success: true, response: 'ok', answer: 'ok', inputTokens: 1 }));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    await run(new VedikaClient({ apiKey: 'vk_test_local', baseUrl: `http://127.0.0.1:${server.address().port}`, ...clientOptions }));
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
  return bodies;
}

describe.each(Object.entries(CALLS))('language on the %s', (_name, call) => {
  test.each(QUESTIONS)('is not sent for a %s question when none was set', async (_label, question) => {
    const [body] = await bodiesFrom({}, (client) => call(client, { question }));
    expect(body.question).toBe(question);
    expect(body).not.toHaveProperty('language');
  });

  test('is sent when set on the client, and the call wins over the client', async () => {
    const question = 'mri shadi kb hogi btaiye';
    const bodies = await bodiesFrom({ language: 'hi' }, async (client) => {
      await call(client, { question });
      await call(client, { question, language: 'ta' });
      await call(client, { question, language: 'en' });
    });
    expect(bodies.map((body) => body.language)).toEqual(['hi', 'ta', 'en']);
  });

  test('is sent when set on the call only, and an explicit "en" is still sent', async () => {
    const question = 'मेरी शादी कब होगी?';
    const bodies = await bodiesFrom({}, async (client) => {
      await call(client, { question, language: 'en' });
      await call(client, { question, language: 'hi' });
    });
    expect(bodies.map((body) => body.language)).toEqual(['en', 'hi']);
  });

  test('is sent when the client chose "en"', async () => {
    const [body] = await bodiesFrom({ language: 'en' }, (client) => call(client, { question: 'என் திருமணம் எப்போது?' }));
    expect(body.language).toBe('en');
  });
});
