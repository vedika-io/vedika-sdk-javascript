// Every reading method fills its typed fields from the reply the API really sends.
// fixtures/reading-replies.json holds replies recorded from the live API on 25 December 2026
// for made-up births. Drawings are left out and long lists are cut.
const http = require('node:http');
const sdk = require('../dist');
const REPLIES = require('./fixtures/reading-replies.json');

const BIRTH = { datetime: '1990-06-15T10:30:00', latitude: 28.6139, longitude: 77.209, timezone: 'Asia/Kolkata' };
let server;
let client;
let reply;
let sent;

beforeAll(async () => {
  server = http.createServer((req, res) => {
    let body = '';
    req.on('data', (chunk) => { body += chunk; });
    req.on('end', () => {
      sent = body ? JSON.parse(body) : undefined;
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify(reply));
    });
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  client = new sdk.VedikaClient({
    apiKey: 'local-fixture-only', baseUrl: `http://127.0.0.1:${server.address().port}`, maxRetries: 0,
  });
});
afterAll(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

function answer(name, change = () => {}) {
  reply = structuredClone(REPLIES[name]);
  change(reply);
}

test('birth chart', async () => {
  answer('chart');
  const chart = await client.getBirthChart({ ...BIRTH, ayanamsa: 'raman' });
  expect(chart.ascendant).toBe('Leo');
  expect(chart.planets[0]).toMatchObject({ name: 'Sun', sign: 'Gemini', house: 11, nakshatra: 'Mrigashira', retrograde: false });
  expect(chart.planets[0].longitude).toBeCloseTo(60.1236, 3);
  expect(chart.planets.some((p) => p.retrograde)).toBe(true);
  expect(chart.houses).toHaveLength(12);
  expect(chart.houses[0]).toMatchObject({ number: 1, sign: 'Leo', lord: 'Sun' });
  expect(chart.ayanamsa).toBe('raman');
  // The API reads the ayanamsa inside the birth details.
  expect(sent.birthDetails.ayanamsa).toBe('raman');
  // The reply's own names stay.
  expect(chart.chartData).toEqual(REPLIES.chart.chartData);
});

test('a birth chart sends a timezone only when the caller gives one', async () => {
  answer('chart');
  await client.getBirthChart(BIRTH);
  expect(sent.birthDetails.timezone).toBe('Asia/Kolkata');
  const { timezone, ...birth } = BIRTH;
  await client.getBirthChart(birth);
  expect(sent.birthDetails).toEqual({ ...birth, ayanamsa: 'lahiri' });
});

test('dashas', async () => {
  answer('dashas');
  const dashas = await client.getDashas(BIRTH);
  expect(dashas.currentDasha).toBe('Saturn');
  expect(dashas.mahadashas[0]).toEqual({
    planet: 'Rahu', startDate: '1990-06-15', endDate: '1993-06-29', durationYears: 3.04, level: 'Mahadasha',
  });
  expect(dashas.antardashas[0]).toMatchObject({ planet: 'Saturn', level: 'Antardasha' });
  expect(dashas.maha_dasha).toEqual(REPLIES.dashas.data.maha_dasha);
});

test('compatibility', async () => {
  answer('compatibility');
  const match = await client.checkCompatibility({ person1: BIRTH, person2: BIRTH });
  expect(match).toMatchObject({
    totalScore: 33, compatibilityLevel: 'Compatible',
    varna: 1, vashya: 2, tara: 3, yoni: 1, grahaMaitri: 5, gana: 6, bhakoot: 7, nadi: 8,
  });
  expect(match.compatibility).toEqual(REPLIES.compatibility.compatibility);
});

test('rajayogas', async () => {
  answer('rajayogas');
  expect(await client.detectYogas(BIRTH)).toMatchObject({ yogas: [], totalCount: 0 });
  answer('rajayogas', (r) => { // the recorded chart forms none; these are the API's own fields
    r.data.rajayogas = [
      { name: 'AK-AmK Rajayoga', formed: true, description: 'Venus (AK) and Mars (AmK) in Kendra', strength: 'strong' },
      { name: 'AK-PK Rajayoga', formed: false, description: '', strength: 'moderate' },
    ];
  });
  const found = await client.detectYogas(BIRTH);
  expect(found.yogas.map((y) => [y.name, y.strength])).toEqual([['AK-AmK Rajayoga', 'Strong']]);
  expect(found).toMatchObject({ totalCount: 1, beneficialCount: 1, maleficCount: 0 });
});

test('doshas', async () => {
  answer('doshas');
  const doshas = await client.analyzeDoshas(BIRTH);
  expect(doshas.mangalDosha).toMatchObject({ present: true, cancelled: true, severity: 'Mild', remedies: ['No major remedies needed'] });
  expect(doshas.kaalSarpDosha.present).toBe(false);
  expect(doshas.pitraDosha.present).toBe(false);
  expect(doshas.pitraDosha.description).toBeTruthy();
  // Not checked by this call, so not reported as absent.
  expect(doshas.sadeSati.present).toBeNull();
});

test('muhurtha', async () => {
  answer('muhurta');
  const times = await client.getMuhurtha({
    date: '2026-12-26', location: { latitude: 28.6139, longitude: 77.209 }, eventType: 'marriage',
  });
  expect(times).toMatchObject({ date: '2026-12-26', eventType: 'marriage', bestTime: '2026-12-26T12:00:56+05:30' });
  expect(times.goodTimes.filter((t) => t.quality === 'Excellent')).toHaveLength(1);
  expect(times.badTimes.map((t) => t.reason)).toContain('Rahu Kaal');
  expect(times.badTimes.some((t) => /Shubh|Labh/.test(t.reason))).toBe(false);
  for (const windows of [times.goodTimes, times.badTimes]) {
    expect(windows.length).toBeGreaterThan(5);
    expect(windows.every((t) => t.startTime && t.endTime)).toBe(true);
    expect(windows.map((t) => t.startTime)).toEqual(windows.map((t) => t.startTime).sort());
  }
});

test('numerology', async () => {
  answer('numerology');
  expect(await client.getNumerology({ name: 'Asha Rao', birthDate: '1990-06-15' })).toMatchObject({
    lifePath: 4, expression: 9, soulUrge: 9, personality: 9, birthDay: 6, maturity: 4, luckyNumbers: [4, 13, 22, 31],
  });
});

test('Chinese readings', async () => {
  answer('zodiac_animal');
  expect(await client.chinese.zodiacAnimal(1990)).toMatchObject({ animal: 'Horse', yearElement: 'Metal' });
  answer('bazi');
  const bazi = await client.chinese.bazi(BIRTH);
  expect(bazi.yearPillar.stem.name).toBe('Geng');
  expect(bazi.dayMaster).toBe(REPLIES.bazi.data.chart.dayMaster.name);
  answer('kua');
  expect(await client.chinese.fengShui.kuaNumber(1990, 'female')).toMatchObject({
    kuaNumber: 8, auspiciousDirections: ['SW', 'NW', 'W', 'NE'], inauspiciousDirections: ['S', 'N', 'E', 'SE'],
    bestDirections: { success: 'SW', health: 'NW', relationships: 'W', personal: 'NE' },
  });
});

test('I Ching', async () => {
  answer('iching_cast');
  expect(await client.iching.cast()).toMatchObject({
    number: 38, chineseName: '睽', englishName: 'Opposition', upperTrigram: 'Li', lowerTrigram: 'Dui', lines: [7, 7, 8, 7, 8, 7],
  });
  answer('iching_daily');
  expect((await client.iching.daily()).englishName).toBe('The Gentle');
});

test('crystals come as the typed list, and `.crystals` still reads', async () => {
  answer('crystals');
  for (const found of [await client.crystals.byZodiac('aries'), await client.crystals.catalog()]) {
    expect(Array.isArray(found)).toBe(true);
    expect(found[0]).toMatchObject({ name: 'Ruby', chakra: 'heart, root' });
    expect(found[0].zodiacAffinity).toContain('aries');
    expect(found[0].properties).toContain('courage');
    expect(found.crystals[0].name).toBe('Ruby');
  }
});

test('Human Design', async () => {
  answer('body_graph');
  const graph = await client.humanDesign.chart(BIRTH);
  expect(graph.openCenters).toHaveLength(7);
  expect(graph.channels[0].name).toBe('The Prodigal');
  expect(graph.gates).toHaveLength(20);
});

test('matrimony', async () => {
  answer('unified_match');
  const match = await client.matrimony.unifiedMatch(BIRTH, BIRTH);
  expect(match).toMatchObject({ totalScore: 33, maxScore: 36, percentage: 91.7, verdict: 'excellent', overallScore: 92 });
  expect(match.kootas[0]).toMatchObject({ name: 'Varna', obtained: 1, max: 1 });
  expect(match.doshaAnalysis.mangalDosha).toMatchObject({ present: true, cancelled: true });
  answer('dosha_cancellation');
  const dosha = await client.matrimony.doshaCancellation(BIRTH, BIRTH);
  expect(dosha.doshaType).toBe('Mangal Dosha');
  expect(dosha.cancelled).toBe(true);
  expect(dosha[1].doshaName).toBe('Nadi Dosha'); // the list the API sends still reads
});

test('spiritual readings', async () => {
  answer('mantra');
  const mantra = await client.spiritual.mantra(BIRTH);
  expect(mantra.mantra).toMatch(/^Om /);
  expect(mantra.repetitions).toBe(7000);
  expect(mantra[0].bestDay).toBe('Sunday');
  answer('deity');
  expect(await client.spiritual.deity(BIRTH)).toMatchObject({ deity: 'Goddess Durga', associatedPlanet: 'Venus' });
  answer('past_life');
  expect((await client.spiritual.pastLife(BIRTH)).indicators.map((i) => i.house)).toEqual([6, 12]);
});

test('health and career', async () => {
  answer('health');
  expect((await client.health.analysis(BIRTH)).vulnerableAreas[0]).toMatchObject({ area: 'Knees & Bones', risk: 'moderate' });
  answer('career');
  const career = await client.career.analysis(BIRTH);
  expect(career.suitableFields).toEqual(expect.arrayContaining(['Arts', 'Spirituality']));
  expect(career.tenthHouse).toBe('Taurus');
});

test('voice details keep Hindi and Tamil letters', async () => {
  const meta = { transcript: 'मेरी शादी कब होगी?', response: 'திருமணம்', language: 'hi' };
  const voice = http.createServer((req, res) => {
    req.resume();
    res.writeHead(200, {
      'Content-Type': 'audio/wav', 'X-Vedika-Voice-Meta': Buffer.from(JSON.stringify(meta), 'utf8').toString('base64'),
    });
    res.end('RIFF');
  });
  await new Promise((resolve) => voice.listen(0, '127.0.0.1', resolve));
  try {
    const kit = new sdk.VedikaClient({ apiKey: 'local-fixture-only', baseUrl: `http://127.0.0.1:${voice.address().port}`, maxRetries: 0 });
    const result = await kit.askVoice({ audio: new Blob(['x']) });
    expect(result.meta).toEqual(meta);
  } finally {
    voice.closeAllConnections();
    await new Promise((resolve) => voice.close(resolve));
  }
});

test('tarot card of the day', async () => {
  answer('tarot-card-of-the-day');
  const card = await client.tarot.cardOfTheDay();
  const drawn = reply.data.cardOfTheDay;
  expect(card.name).toBe(drawn.card.name);
  expect(card.orientation).toBe(drawn.isReversed ? 'reversed' : 'upright');
  expect(card.meaning).toBe(drawn.meaning);
  expect(card.cardOfTheDay.card.name).toBe(drawn.card.name);
});

test('tarot draw', async () => {
  answer('tarot-draw');
  const reading = await client.tarot.draw('three-card');
  const drawn = reply.data.reading;
  expect(reading.spread).toBe('three-card');
  expect(reading.cards.map((c) => c.name)).toEqual(drawn.cards.map((c) => c.card.name));
  expect(reading.cards[0].meaning).toBe(drawn.cards[0].interpretation);
  expect(reading.interpretation).toBe(drawn.summary);
});
