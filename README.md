# Vedika JavaScript/Node.js SDK

Official JavaScript/Node.js SDK for the Vedika Astrology API - structured calculations and conversational readings for application developers.

[![npm version](https://badge.fury.io/js/@vedika-io/sdk.svg)](https://badge.fury.io/js/@vedika-io/sdk)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node Version](https://img.shields.io/node/v/@vedika-io/sdk.svg)](https://www.npmjs.com/package/@vedika-io/sdk)

## Supported versions

Node.js 22 and later (tested on Node.js 22 and 24). Node.js 20 and older are end-of-life and not supported from 4.0; stay on 3.x if you cannot upgrade yet.

## Capabilities

The SDK provides access to these Vedika capabilities:
- ✅ **AI-Powered Chatbot Queries** (conversational astrology questions)
- ✅ **Voice AI** (spoken answers in Indian languages and English; see `/api/v1/voice/pricing` for the current tiers and their languages)
- ✅ **Two models: Vedika Pro Ultra and Vedika Pro Ultra Max** (choose with `model`; response time depends on the request)
- ✅ **Multi-Turn Conversations** (maintain context via conversationId)
- ✅ **Traditional Vedic Coverage** (birth charts, dashas, yogas, doshas, compatibility)
- ✅ **Multi-Language Answers** (availability varies by operation and plan; see the current API reference)

Use structured calculations and conversational readings through the same authenticated API.

## 🚀 Quick Start

### Installation

```bash
npm install @vedika-io/sdk
# or
yarn add @vedika-io/sdk
```

### Basic Usage (Node.js)

```javascript
const { VedikaClient } = require('@vedika-io/sdk');

// Initialize client
const client = new VedikaClient({
  apiKey: process.env.VEDIKA_API_KEY
});

const birthDetails = {
  datetime: '1990-06-15T14:30:00+05:30',
  latitude: 28.6139,
  longitude: 77.2090,
  timezone: '+05:30'
};

async function main() {
  // Ask a conversational astrology question
  const response = await client.askQuestion({
    question: 'What are my career prospects for this year?',
    birthDetails,
    // language: 'hi',  // Leave it out and the answer comes in the question's own language.
    // model: 'pro-ultra-max',  // The stronger model. Leave it out for Vedika Pro Ultra.
  });

  console.log(response.answer);
  console.log(`Conversation ID: ${response.conversationId}`);  // Use for multi-turn
  console.log(response.followUpSuggestions);  // Suggested next questions
  // Cost and wallet balance for this call are in the response metadata.
  console.log(response.metadata?.cost, response.metadata?.wallet);

  // Continue conversation. Send the same birthDetails again; the response does
  // not echo them back.
  const followUp = await client.askQuestion({
    question: 'Tell me about my marriage prospects',
    birthDetails,
    conversationId: response.conversationId  // Maintains context
  });
  console.log(followUp.answer);
}

main();
```

### ES6 Modules

```javascript
// ask.mjs
import { VedikaClient } from '@vedika-io/sdk';

const client = new VedikaClient({ apiKey: process.env.VEDIKA_API_KEY });

const response = await client.askQuestion({
  question: 'When should I start my new business?',
  birthDetails: {
    datetime: '1990-06-15T14:30:00+05:30',
    latitude: 28.6139,
    longitude: 77.2090,
    timezone: '+05:30'
  }
});
console.log(response.answer);
```

### React Example

⚠️ **Never construct a `VedikaClient` with a live API key inside browser code.**
A `REACT_APP_*` / `NEXT_PUBLIC_*` / `VITE_*` env var is inlined into the JS
bundle at build time and shipped to every visitor — anyone can read it from
the network tab and spend your wallet. Call your own backend from the
component, and let the backend hold the real `VedikaClient` (see "Basic Usage
(Node.js)" above). If you only have a static/serverless frontend, put a thin
proxy endpoint in front of Vedika instead of embedding the key.

```jsx
// Client component — calls YOUR backend, never Vedika directly.
import { useState } from 'react';

function AstrologyChat() {
  const [answer, setAnswer] = useState('');

  const askQuestion = async (question) => {
    // /api/ask is a route on your own server that holds the real API key
    // and calls VedikaClient server-side (see the Node.js example above).
    const res = await fetch('/api/ask', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        question,
        birthDetails: {
          datetime: '1990-06-15T14:30:00+05:30',
          latitude: 28.6139,
          longitude: 77.2090,
          timezone: '+05:30'
        }
      })
    });
    const response = await res.json();
    setAnswer(response.answer);
  };

  return (
    <div>
      <button onClick={() => askQuestion('What are my career prospects?')}>
        Ask AI Astrologer
      </button>
      <p>{answer}</p>
    </div>
  );
}
```

## 📚 Features

### 🤖 AI Chatbot Queries

```javascript
// The birth details the examples below use
const birthInfo = {
  datetime: '1990-06-15T14:30:00+05:30',
  latitude: 28.6139,
  longitude: 77.2090,
  timezone: '+05:30'
};

// Conversational astrology with documented request fields
const response = await client.askQuestion({
  question: 'When should I start my new business?',
  birthDetails: birthInfo,
  language: 'hi'  // Ask in Hindi!
});
```

### 📊 Birth Chart Analysis

```javascript
// Generate complete birth chart
const chart = await client.getBirthChart({
  datetime: '1990-06-15T14:30:00+05:30',
  latitude: 28.6139,
  longitude: 77.2090,
  ayanamsa: 'lahiri'  // 16 ayanamsa systems supported
});

// V1 returns the complete wire envelope, including metadata.
console.log(chart.chartData.data.planets);
console.log(chart.chartData.data.houses);
console.log(chart.chartData.data.ascendant);
console.log(chart.metadata);
```

### 🔮 Dasha Periods

```javascript
// Get Vimshottari Dasha periods
const dashas = await client.getDashas(birthInfo);

dashas.mahadashas.forEach(dasha => {
  console.log(`${dasha.planet}: ${dasha.startDate} to ${dasha.endDate}`);
});
```

### 💑 Compatibility Analysis

```javascript
// Ashtakoota matching for marriage compatibility: person1 is scored as the groom, person2 as the bride
const groomBirthInfo = birthInfo;
const brideBirthInfo = { datetime: '1992-03-21T09:15:00+05:30', latitude: 19.076, longitude: 72.8777, timezone: '+05:30' };
const compatibility = await client.checkCompatibility({
  person1: groomBirthInfo,
  person2: brideBirthInfo
});

console.log(`Total score: ${compatibility.totalScore}/36`);
console.log(`Compatibility: ${compatibility.compatibilityLevel}`);
```

### 🌟 Yoga Detection

```javascript
// Jaimini rajayogas of a birth chart (the list is often empty)
const yogas = await client.detectYogas(birthInfo);

console.log(`Found ${yogas.yogas.length} yogas:`);
yogas.yogas.forEach(yoga => {
  console.log(`- ${yoga.name}: ${yoga.description}`);
});
```

### ⚠️ Dosha Analysis

```javascript
// Check for Kaal Sarp, Mangal and Pitra dosha (for Sade Sati: client.getSadeSati)
const doshas = await client.analyzeDoshas(birthInfo);

if (doshas.kaalSarpDosha.present) {
  console.log('Kaal Sarp Dosha detected');
  console.log(`Type: ${doshas.kaalSarpDosha.type}`);
  console.log(`Remedies: ${doshas.kaalSarpDosha.remedies}`);
}
```

### 🎯 Muhurtha (Auspicious Timing)

```javascript
// Find auspicious times for important events
const muhurtha = await client.getMuhurtha({
  date: '2025-11-01',
  location: { latitude: 28.6139, longitude: 77.2090 },
  eventType: 'wedding'
});

console.log(`Best time: ${muhurtha.bestTime}`);
muhurtha.goodTimes.forEach(time => {
  console.log(`${time.startTime} to ${time.endTime}: ${time.reason}`);
});
```

### 🔢 Numerology

```javascript
// 37 numerology calculations
const numerology = await client.getNumerology({
  name: 'John Doe',
  birthDate: '1990-06-15'
});

console.log(`Life Path Number: ${numerology.lifePath}`);
console.log(`Expression Number: ${numerology.expression}`);
console.log(`Soul Urge Number: ${numerology.soulUrge}`);
```

### 🃏 Tarot

```javascript
// Card of the day
const card = await client.tarot.cardOfTheDay();
console.log(`${card.name} (${card.orientation}): ${card.meaning}`);

// Draw a Celtic Cross spread
const reading = await client.tarot.draw('celtic-cross', 'What does my career hold?');
console.log(reading.interpretation);

// List available spreads
const spreads = await client.tarot.spreads();
```

### 🐉 Chinese Astrology

```javascript
// Chinese zodiac animal
const zodiac = await client.chinese.zodiacAnimal(1995);
console.log(`${zodiac.animal} (${zodiac.yearElement})`);
console.log(`Compatible: ${zodiac.compatible.join(', ')}`);

// BaZi (Four Pillars) chart
const bazi = await client.chinese.bazi(birthInfo);
console.log(`Day Master: ${bazi.dayMaster} (${bazi.dayMasterStrength})`);

// Feng Shui Kua number
const kua = await client.chinese.fengShui.kuaNumber(1990, 'male');
console.log(`Kua: ${kua.kuaNumber}, Group: ${kua.group}`);
```

### ☯️ I Ching

```javascript
// Cast a hexagram with a question
const hexagram = await client.iching.cast('Should I change careers?');
console.log(`${hexagram.englishName}: ${hexagram.interpretation}`);

// Daily hexagram
const daily = await client.iching.daily();
```

### 💎 Crystals

```javascript
// Crystals for your zodiac sign
const crystals = await client.crystals.byZodiac('aries');
crystals.forEach(c => console.log(`${c.name}: ${c.properties.join(', ')}`));

// Full catalog
const catalog = await client.crystals.catalog();
```

### 🔺 Human Design

```javascript
// Full body graph
const graph = await client.humanDesign.chart(birthInfo);
console.log(`Type: ${graph.type}, Strategy: ${graph.strategy}`);
console.log(`Authority: ${graph.authority}, Profile: ${graph.profile}`);

// Quick type lookup
const hdType = await client.humanDesign.type(birthInfo);
console.log(`${hdType.type}: ${hdType.description}`);
```

### 💍 Matrimony (Advanced Matching)

```javascript
// The groom comes first, then the bride: swapped, the match is read with the roles reversed.
// Unified match (Vedic + KP)
const match = await client.matrimony.unifiedMatch(male, female);
console.log(`Score: ${match.totalScore}/${match.maxScore} — ${match.verdict}`);

// Dosha cancellation check
const dosha = await client.matrimony.doshaCancellation(male, female);
console.log(`Cancelled: ${dosha.cancelled}`);
```

### 🙏 Spiritual Guidance

```javascript
// Personalized mantra
const mantra = await client.spiritual.mantra(birthInfo);
console.log(`${mantra.transliteration} — chant ${mantra.repetitions}x`);

// Recommended deity
const deity = await client.spiritual.deity(birthInfo);
console.log(`Worship ${deity.deity} on ${deity.auspiciousDay}`);

// Past life indicators
const pastLife = await client.spiritual.pastLife(birthInfo);
console.log(pastLife.interpretation);
```

### 📅 Daily Insights

```javascript
// Complete daily bundle
const bundle = await client.daily.bundle();
console.log(bundle.horoscope.prediction);
console.log(`Tithi: ${bundle.panchang.tithi.name}`);

// Daily horoscope for a sign
const horoscope = await client.daily.horoscope('aries');
```

### 🪐 Extended Dasha Systems

```javascript
// Ashtottari Dasha (108-year cycle)
const ashtottari = await client.dasha.ashtottari(birthInfo);

// Chara (Jaimini) Dasha
const chara = await client.dasha.chara(birthInfo);

// All dasha systems at once
const allDasha = await client.dasha.currentAll(birthInfo);
console.log(`Recommended system: ${allDasha.recommended}`);
```

### 🏥 Health & Career Astrology

```javascript
// Health analysis
const health = await client.health.analysis(birthInfo);
console.log(`Ayurvedic dosha: ${health.ayurvedicDosha}`);

// Career analysis
const career = await client.career.analysis(birthInfo);
console.log(`Best fields: ${career.suitableFields.join(', ')}`);
```

### 🏠 Vastu Shastra (149 operations)

Vastu takes a building: a plot polygon, room list, and compass zone. All 149 operations use `/v2/astrology/vastu/`. `vastuOperation()` and the typed named helpers return the full `{success, data, billing?, meta?}` response. Generic helpers such as `vastu()` and `vastuScore()` return the data payload.

```typescript
const rooms = [
  { name: 'Kitchen', roomType: 'kitchen', zone: 'SE' },
  { name: 'Pooja', roomType: 'pooja', zone: 'NE' },
];
const score = await client.vastuOperation('score/overall', { rooms });
console.log(score.data.score, score.data.scoring.version);

// A batch has 1–20 properties. Retain this key with this exact batch before
// sending; reuse it after a lost response or client restart. Use a new key
// for a different logical batch. Missing or blank keys fail before network.
const batchKey = 'property-import-001';
const batch = await client.vastuOperation('assessments/batch', {
  items: [{
    id: 'property-1',
    assessment: { inputSource: 'plan-derived', rooms: [{ roomType: 'kitchen', zone: 'SE' }] },
  }],
}, { idempotencyKey: batchKey });
for (const item of batch.data.results) {
  console.log(item.id, item.status, item.response);
}

// Keep geometry and scores while omitting SVG drawings.
const plan = await client.vastuOperation('plan/from-requirements', {
  plot: { width: 40, length: 60, facing: 'east' },
  requirements: {
    bedrooms: 2, toilets: 2, floors: 1,
    hasKitchen: true, hasLiving: true, hasDining: true, hasPooja: true,
    hasStudy: true, hasGuest: false, hasStore: false, hasStaircase: false,
  },
  includeSvg: false,
});
console.log(plan.data.rooms);

// HTML is a standalone artifact. Save its content using its filename,
// open it offline, or use the browser's Print to PDF.
const report = await client.vastuOperation('plan/report', {
  rooms: [{ name: 'Kitchen', zone: 'SE' }, { name: 'Pooja', zone: 'NE' }],
  format: 'html',
  brand: { reportTitle: 'Property Vastu Report', generatedFor: 'Buyer' },
});
console.log(report.data.artifact?.filename, report.data.artifact?.content);
```

Large jobs and report questions:

```typescript
// Queue 1–1,000 assessments. The key is mandatory: store it with this exact
// body and reuse it after a lost response to get the original job back
// (replayed: true) instead of paying twice. Each item is charged after it succeeds.
const submitted = await client.vastuJobSubmit(
  { operation: 'assessments', items: [{ id: 'p1', input: { inputSource: 'plan-derived', rooms } }] },
  { idempotencyKey: 'import-2026-10-01' },
);
const { jobId } = submitted.data;
console.log((await client.vastuJobStatus(jobId)).data.counts);
for await (const item of client.vastuJobResultItems(jobId)) console.log(item.id, item.status);
await client.vastuJobCancel(jobId); // stops the items that have not run

// Ask about a report PDF. The upload is paid; its key names this one file.
const upload = await client.uploadVastuReport({ data: pdfBytes, filename: 'plan.pdf' }, { idempotencyKey: 'plan-upload-001' });
const answer = await client.askVastuReport({
  question: 'What should I fix first?',
  reportRef: { type: 'upload', id: upload.uploadId },
});
```

`vastuJobResultItems` follows `nextCursor` even when a page has no results. If the server returns a cursor already seen during that iteration (including a cycle such as `a → b → a`), it throws `ValidationError` before requesting that cursor again. Results already yielded remain available to the caller.

The named helpers (`vastuListingAssessment`, `vastuScore`, `vastuAudit`, `vastuRoom`, `vastuPlacement` and the rest) take `{ idempotencyKey }` as their last argument. Pass a key you saved when a retry may come from a new call.

Each batch item uses the existing assessment price; there is no batch fee. Inspect every item status even when the batch succeeds. Scores are versioned conventions. Compare the same scoring version and equivalent room coverage. Detailed audits report missing input and do not certify physical survey completeness.

### 🖐️ Palm Reading

Read a palm photo, ask follow-up questions about the stored reading, compare two readings, set a reading beside the birth chart, download a PDF report and delete the reading. A photo is read once; every other call uses the `readingId` it returns, so the photo is never sent again. Readings are kept for 30 days.

```javascript
const reading = await client.palmistry.read({ image: './palm.jpg', hand: 'right' });
console.log(reading.readingId, reading.summary);

// Both hands: one photo each
await client.palmistry.read({
  images: [{ image: './left.jpg', hand: 'left' }, { image: './right.jpg', hand: 'right' }],
  dominantHand: 'right',
});

// Follow-up question in English ('en'), Hindi ('hi') or Hinglish ('hinglish' or 'hi-Latn')
const answer = await client.palmistry.ask({
  readingId: reading.readingId,
  question: 'Meri career line kaisi hai?',
  language: 'hinglish',
});

await client.palmistry.compatibility({ readingIdA, readingIdB, nameA: 'Asha', nameB: 'Ravi' });
await client.palmistry.withChart({ readingId, datetime: '1990-05-15T10:30:00', latitude: 28.6139, longitude: 77.209, timezone: '+05:30' });

const pdf = await client.palmistry.reportPdfBytes({ readingId, name: 'Asha' }); // a Buffer in Node
require('fs').writeFileSync('palm-report.pdf', pdf);

await client.palmistry.deleteReading(readingId); // free
```

- **Photos**: pass a `Buffer` or `Uint8Array`, an `ArrayBuffer`, a file path (Node), a `data:` URI or `{ base64 }`. JPEG, PNG, WebP and GIF up to 5 MB each for palm readings (a Pro Ultra question takes up to 600 photos, 10 MB each as base64, in a 25 MB request). The SDK does the base64 encoding.
- **Timeout**: palm calls are slow, so they wait up to 180 seconds by default (or your client `timeout`, if that is longer). Pass `{ timeout: ms }` as the last argument to change it for one call.
- **Retries**: every palm call carries a retry key (made for you, or pass `{ idempotencyKey }`), so a resend after a dropped connection or a 5xx is never charged twice.
- **Errors**: a photo that is not a palm, or too unclear, is a `ValidationError` (422, not charged) with code `PALM_NOT_DETECTED` or `PALM_IMAGE_UNCLEAR`; `palmRetakeTips(error)` gives tips for a better photo. A bad language is a 400 `INVALID_LANG_PARAM`, an oversized request a 413 `PAYLOAD_TOO_LARGE`, an unknown, expired or foreign id a 404 `PALM_READING_NOT_FOUND` (all `VedikaAPIError` with `statusCode` and `code`; the codes are in `PalmErrorCode`). A 429 is a `RateLimitError`.
- **Billing**: the charge is on the response envelope, `reading.__envelope.billing`.
- **Test free in the sandbox**: the typed methods call the live routes and need a live key; a `vk_sandbox_` key gets `403 SANDBOX_KEY_SCOPE` from them. To try palm without a charge, send the same bodies to the sandbox routes (`/sandbox/v2/palmistry/ai-reading`, `ask`, `compatibility`, `with-chart`, `report-pdf` and `delete-reading`) with `client.request`. They return sample readings and charge nothing:

```javascript
const { VedikaClient, encodePalmImage } = require('@vedika-io/sdk');

const sandbox = new VedikaClient({ apiKey: process.env.VEDIKA_SANDBOX_KEY }); // a vk_sandbox_ key
const sample = await sandbox.request('POST', '/sandbox/v2/palmistry/ai-reading', {
  body: { image: encodePalmImage('./palm.jpg') },
});
const answer = await sandbox.request('POST', '/sandbox/v2/palmistry/ask', {
  body: { readingId: sample.data.readingId, question: 'Meri career line kaisi hai?', language: 'hinglish' },
});
```

### Skills and files

`container` takes skills and goes with a question as you write it. A skill needs only its
`skill_id`, such as `pdf`. A file the answer made is in `files`; pass its `id` to
`downloadFile`, which returns the bytes. It is stored until you delete it.

```javascript
const fs = require('node:fs');
const path = require('node:path');

const answer = await client.askQuestion({
  question: 'Make my chart a PDF',
  birthDetails,
  container: { skills: [{ skill_id: 'pdf' }] },
});
// The answer writes each file's name, so save into a new folder and never over a file.
const folder = await fs.promises.mkdtemp('answer-files-');
for (const file of answer.files ?? []) {
  const bytes = await client.downloadFile(file.id);
  await fs.promises.writeFile(path.join(folder, path.basename(file.title)), bytes, { flag: 'wx' });
}
```

## 🌍 Multi-Language Support

Set the response language using the codes below. Availability varies by operation and plan; confirm your route in the [API reference](https://vedika.io/api-reference).

```javascript
// Ask in Hindi
const response = await client.askQuestion({
  question: 'मेरी कुंडली में कौन से योग हैं?',
  birthDetails: birthInfo,
  language: 'hi'
});

// Ask in Tamil
const response = await client.askQuestion({
  question: 'என் ஜாதகத்தில் என்ன யோகங்கள் உள்ளன?',
  birthDetails: birthInfo,
  language: 'ta'
});
```

**Language codes:**
- 🇮🇳 South Asian: Hindi (`hi`), Bengali (`bn`), Tamil (`ta`), Telugu (`te`), Marathi (`mr`),
  Gujarati (`gu`), Kannada (`kn`), Malayalam (`ml`), Punjabi (`pa`), Odia (`od`), Assamese (`as`),
  Urdu (`ur`), Nepali (`ne`), Sinhala (`si`)
- 🌍 Other: English (`en`), Spanish (`es`), French (`fr`), German (`de`), Italian (`it`),
  Portuguese (`pt`), Russian (`ru`), Arabic (`ar`), Persian (`fa`), Chinese (`zh`),
  Japanese (`ja`), Korean (`ko`), Vietnamese (`vi`), Indonesian (`id`), Malay (`ms`)

Leave it out and the answer comes in the question's own language.

Pass one of the codes above. An unrecognised code is not rejected, and the language of the
answer is then not guaranteed, so validate the code on your side.
Voice answers cover a smaller set than text; read `/api/v1/voice/pricing` for the current
per-tier voice languages.

## 🎨 Advanced Features

### Voice AI

`askVoice()` uploads recorded audio and returns audio or a text fallback. Check
the current API catalog for voice tier availability, languages, access and pricing.

New integrations should send the tier header; calls without it get the legacy price for now.

```javascript
// audioBlob is a recorded audio Blob, Buffer or ArrayBuffer.
const voice = await client.askVoice({
  audio: audioBlob,
  birthDetails: birthInfo,
  tier: 'vedika-voice-expressive',
  language: 'hi'
});

if (voice.kind === 'binary') {
  // voice.audio contains the audio response bytes.
} else {
  console.log(voice.json?.response);
}
```

### Chat box on your site

One script tag puts a chat with the AI agent on your page. It streams the answer and draws the
charts, cards and files, and the agent's own questions, on a phone too.

```html
<script src="https://api.vedika.io/api/embed/chat/widget.js"
        data-pass-url="/chat-pass" data-heading="Ask us" data-accent="#6d28d9"
        data-greeting="Namaste! What would you like to know?"></script>
```

`data-pass-url` is an address on your own server. The box posts `{ previousPass }` to it; your
server makes a pass with your API key and sends it back, so the key never reaches the page. Let
only your own signed-in or rate-limited visitors reach that address: every question asked with a
pass is billed to your key. A key with a daily cap, made for the chat box alone, keeps the cost
within what you choose.

Anyone can copy a pass out of a page, so one pass asks 20 questions at most unless you set
`maxQuestions` (1 to 200). When they are used, the box says so and takes a new pass when this one
runs out; words of your own go in `data-limit-text`.

```javascript
app.post('/chat-pass', async (req, res) => {
  res.json(await client.createChatPass({
    origin: 'https://example.com',   // the one site the pass works on
    language: 'hi',                  // optional, as are model, birthDetails and memoryUserId
    previousPass: req.body.previousPass,
  }));
});
```

A pass lasts 15 minutes unless `ttlSeconds` says otherwise (60 to 3600). The box asks for a new one
by itself and the chat goes on. Attributes: `data-heading`, `data-accent`, `data-greeting`,
`data-placeholder`, `data-send-label`, `data-error-text`, `data-busy-text` and
`data-credentials="include"` when your address is on another site. An app can also place
`<vedika-agent-chat>` itself and set `element.getPass = async (previousPass) => ({ pass, expiresAt })`.

### Live voice call links

`createVoiceCall()` makes a live voice call link. Call it from your backend with your API key and
pass the returned `url` and `token` to your web or mobile app, which joins the call's room with
them; the person in the room then talks to Vedika by voice until the link expires. Every option
is optional. Making a link is free, each spoken turn is billed like a voice question, and a key
may hold 3 live links at once (a fourth is refused with 429 `VOICE_CALL_LIMIT`).

```javascript
const link = await client.createVoiceCall({ language: 'hi', ttlSeconds: 600 });
// link.url, link.token, link.room, link.expiresAt, link.tier
// The token is a credential: do not log it.
```

A link can also name a saved `agent`, a `voice`, a speech `model` and a `speed` (0.7 to 1.2). Where the
model offers them it takes `stability` (0 to 1) and `volume` (0.5 to 2). `variables` fills the
`{{name}}` places of the agent, and `show: ['chart']` lets the AI draw a birth chart in the call.
[Every field](https://vedika.io/developers/voice/call-link.html#request).

`askVoice()` takes `persona` to pick the voice of a spoken answer.

### Models

Vedika Pro Ultra answers when you leave `model` out. Vedika Pro Ultra Max is the stronger model and costs more; `getModels()` has both prices. The controls below work on both. Response time depends on the question, the answer length and `effort`.

```javascript
// Vedika Pro Ultra: a short answer
const shortResp = await client.askQuestion({
  question: 'Quick career check?',
  birthDetails: birthInfo,
  detail: 'brief'
});

// Vedika Pro Ultra Max: the stronger model
const fullResp = await client.askQuestion({
  question: 'Full career analysis?',
  birthDetails: birthInfo,
  model: 'pro-ultra-max',
  detail: 'detailed'
});
```

Older code keeps working. `speed` chose between levels that are retired: `'standard'`, `'fast'` and `'eco'` are still accepted and answered by Vedika Pro Ultra, at its price. Leave it out in new code.

### Answer length, depth and other controls

`askQuestion`, `streamQuestion` and `askQuestionStream` send these optional
fields only when you set them. `askVastuReport` supports all the controls in
this table except `effort`.

| Field | Value |
| --- | --- |
| `model` | `'pro-ultra'` (left out means this) or `'pro-ultra-max'`, the stronger model, which costs more. |
| `detail` | Answer length. Choose `'brief'`, `'standard'` or `'detailed'`. It does not change how deeply it thinks: that is `effort`. |
| `effort` | How deeply it thinks: `'low'`, `'medium'`, `'high'`, `'xhigh'` or `'max'`. Left out, it is `'medium'`, whatever `detail` is. |
| `thinking` | `{ type: 'disabled' }` answers without thinking first; it goes with `effort` `'high'` or lower. Pro Ultra Max always thinks. |
| `maxTokens` | The most tokens the model may write, its thinking included: an integer from 1 to 128,000. Left out, the written answer has 8,192 and thinking has room of its own. A whole number outside the range is clamped to it. |
| `stop` | One string, or a list of as many as you need: none empty, 8,192 bytes together. |

`speed`, `version` and `seed` belong to the retired levels. Older code that sends them still gets an answer from Vedika Pro Ultra; leave them out in new code.

```javascript
const brief = await client.askQuestion({
  question: 'What are my career prospects this year?',
  birthDetails,
  detail: 'brief',    // a complete, shorter answer
  maxTokens: 4096,    // limit on thinking and answer together
  stop: ['END']       // one string, or as many as you need
});
```

The SDK passes your values through to the API, which checks them before
billing. Higher effort can increase response time and token usage. Tokens
are billed at the model's rates.

| Refusal | Code | Charged |
| --- | --- | --- |
| `seed` sent together with `speed: 'pro-ultra'` | 400 `CONTROL_UNSUPPORTED_FOR_TIER` | No |
| Unknown `effort` value | 400 `INVALID_EFFORT` | No |
| Unknown `model` value | 400 `INVALID_MODEL` | No |
| `thinking` off with `effort` `'xhigh'` or `'max'`, or off on Pro Ultra Max | 400 `INVALID_THINKING` | No |
| `detail` is not `brief`, `standard` or `detailed` | 400 `INVALID_DETAIL` | No |
| `stop` has an empty string, or more than 8,192 bytes together | 400 `INVALID_STOP` | No |
| A `stop` sequence matched before any answer text was written | 400 `STOP_MATCHED_BEFORE_ANSWER` (on a stream, an `error` event). Change or remove `stop`. | No |
| `version` sent together with `speed: 'pro-ultra'`, or a value other than `'2'` or `'2.5'` | 400 `VALIDATION_ERROR` | No |
| The model cannot serve right now | 503 `PRO_ULTRA_UNAVAILABLE`, raised as `ProUltraUnavailableError` | No |
| The whole output budget was used before any text was written | 400 `OUTPUT_BUDGET_EXHAUSTED`, raised as `OutputBudgetExhaustedError` | No |

`QuestionErrorCode` has the codes of the question routes. For `INVALID_EFFORT` and
`VALIDATION_ERROR`, compare `error.code` directly with the code string.

```javascript
const { ProUltraUnavailableError, OutputBudgetExhaustedError, QuestionErrorCode, VedikaAPIError } = require('@vedika-io/sdk');

try {
  const answer = await client.askQuestion({ question, birthDetails, maxTokens: 4096 });
  console.log(answer.answer);
} catch (error) {
  if (error instanceof ProUltraUnavailableError) {
    // 503, not charged.
    console.error(`Pro Ultra is unavailable; try again in ${error.retryAfter ?? 5}s`);
  } else if (error instanceof OutputBudgetExhaustedError) {
    // 400, not charged. Retry with a higher maxTokens, or detail: 'brief'.
    console.error(error.message);
  } else if (error instanceof VedikaAPIError && error.code === QuestionErrorCode.CONTROL_UNSUPPORTED_FOR_TIER) {
    console.error('Drop the setting it does not support:', error.message);
  } else {
    throw error;
  }
}
```

**A cut-off answer is a normal response.** When an answer reaches its output
limit, the response comes back with `metadata.finishReason` set to `'length'`
(or `'budgetExceeded'` when it was found to end mid-sentence),
`metadata.truncated: true`, `metadata.degraded: true` and
`metadata.degradedReason: 'budget_truncated'`. It is not charged. The text may
stop mid-sentence, so check `truncated` before showing it as final, then ask
again with a higher `maxTokens` or `detail: 'brief'`. Every answer, cut off
or not, carries `finishReason` and `truncated`, whatever you sent: a finished
answer reads `'complete'` and `truncated: false`. A `stop` match reads
`'stopSequence'`.

A stream reports a cut-off the same way, on the `metadata` of its `completed`
frame: `finishReason`, `truncated`, `degraded: true` and
`degradedReason: 'budget_truncated'`. A cut-off stream is not charged either; the
text it already delivered stays with you.

```javascript
const answer = await client.askQuestion({ question, birthDetails, maxTokens: 300 });
if (answer.metadata?.truncated) {
  console.warn(`Cut off (${answer.metadata.finishReason}); not charged. Retry with a higher maxTokens.`);
}
```

`maxTokens` covers thinking and the written answer together and goes up to
128,000, so leave room for both. Both are billed as output.
`metadata.usage` and `metadata.cost` report what was actually used. A question that spends all its
tokens on thinking, before any text is written, is never charged: it is
the 400 `OUTPUT_BUDGET_EXHAUSTED`.

### Search the web, and your own instructions

```javascript
const answer = await client.askQuestion({
  question: 'What time does the Kashi Vishwanath temple open today?',
  birthDetails,
  webSearch: true
});
console.log(answer.answer);
for (const page of answer.webSearch?.sources ?? []) console.log(page.title, page.url);
console.log(answer.webSearch?.searches, answer.webSearch?.priceUsd);
```

| Field | What it does |
| --- | --- |
| `webSearch` | `true` lets the answer search the web and read pages. The model decides on each turn whether a search helps, so `searches` can be 0. Each search costs USD 0.02, at most 5 for one answer. |
| `systemPrompt` | Your own instructions for the assistant (Enterprise). Leave it out to use the default saved on your key or account; send `''` to skip that default. |
| `promptSystem` | The answer style: `'vedic'`, `'kp'`, `'western'`, `'vastu'`, `'numerology'`, `'faith'` or `'general'`. Without it the style is picked from the question. `'vedic'`, `'western'`, `'kp'` and `'vastu'` also pick the chart system when `system` is not set, and it is kept with the chat. `'numerology'`, `'faith'` and `'general'` are accepted and change nothing. |
| `thinkingSummary` | Streams only. `true` adds a short note on how the model reasoned, though not on every turn. |

### Models, prices and token counts

Both calls are free.

```javascript
const { models, limits } = await client.getModels();
for (const model of models) {
  console.log(model.name, model.available, model.inputUsdPerMillion, model.outputUsdPerMillion);
}

const { inputTokens } = await client.countTokens({ question, conversationId });
```

`countTokens` takes the same fields as `askQuestion` and counts the question
with its instructions, photos and saved conversation. The birth chart joins only
when the answer is written, so the bill shows more tokens.

### Streaming Responses (Real-Time)

The iterator yields one string per complete Server-Sent Event (`data` payload),
not per network chunk. Multiline data is joined with newlines; an unfinished
event at connection end is discarded. Closing the iterator releases the
response. A stream is never automatically retried.

**React Native does not deliver piece by piece.** Its built-in `fetch` has no
response stream, so the SDK reads the stream with `XMLHttpRequest`: the events
arrive together, in order, once the whole answer is ready. Show a loading state
there, or call `askQuestion` if you do not need the events.

```javascript
// Stream responses for better UX
for await (const chunk of client.askQuestionStream({
  question: 'What are my career prospects?',
  birthDetails: birthInfo
})) {
  process.stdout.write(chunk);
}

// Events: 'started', 'progress', 'stage_completed', 'clause', 'chart', 'card', 'file', 'ask_user', 'tool_use_delta', 'tool_use', 'data_sources', 'billing_completed', 'billing_error', 'completed', 'error'
```

#### Typed events, the final answer and cancelling

`streamQuestion` opens the same stream and hands you named, parsed events. An
event the SDK does not know arrives as `type: 'unknown'`, never as an error.

```javascript
const controller = new AbortController();
const stream = await client.streamQuestion(
  { question: 'What are my career prospects?', birthDetails: birthInfo },
  { signal: controller.signal }   // abort() stops the request and closes the stream
);
console.log(stream.requestId, stream.rateLimit); // x-request-id and x-ratelimit-* of this call

for await (const event of stream) {
  process.stdout.write(event.text ?? '');                // the next piece of the answer
  if (event.type === 'ask_user') showCard(event.data);   // see below
  if (event.type === 'completed') console.log(event.data.conversationId);
}
```

Read it to the end in one call with `stream.finalAnswer()`, which returns
`{ answer, conversationId, askUser, billing, requestId }` and throws a
`VedikaAPIError` (with `code` and `requestId`) if the server sent an `error`
event. Pass `conversationId` in the query to continue a conversation; both
`askQuestionStream` and `streamQuestion` accept it and `signal`.

#### When the model asks you a question (`ask_user`)

The model may ask the person a question instead of guessing. The
`ask_user` event carries 1 to 4 questions, each with up to 4 options (a `label`,
and `recommended` on one the model suggests), or none when the person types the
answer. Show them, then send the pick as the next question on the same conversation; the
server keeps no pending state. A client that ignores the event still sees the
questions as plain lines at the end of `completed.response`.

```javascript
const first = await (await client.streamQuestion({ question, birthDetails })).finalAnswer();
if (first.askUser) {
  const pick = await showCardAndWait(first.askUser);        // a label from the options, or the user's own words
  const next = await client.replyToAskUser(pick, {
    birthDetails,
    conversationId: first.conversationId,
  });
  console.log((await next.finalAnswer()).answer);
}
```

Every new request gets a new answer. Only a repeat of the same
request with the same `Idempotency-Key` within 6 hours returns the same answer, free.

#### Files with a question

Send files, such as an old reading as a PDF, and the answer uses them. A file is
a PDF or plain text (`text/plain`, `text/csv`, `text/markdown` or
`application/json`). A PDF may have at most 600 pages and no password. Everything
sent must fit in what one question holds (1,000,000 tokens), and we add no limit
beyond the 25 MB request body. Send a larger PDF by https link: a block with
`source: {type: "url", url: ...}`. A refused file is not
charged; `AttachmentInputErrorCode` names the reasons.

```javascript
const reading = await client.askQuestion({
  question: 'What did this reading say about my career, and does my chart agree?',
  birthDetails,
  attachments: [{
    data: await fs.promises.readFile('reading-2024.pdf'),
    mediaType: 'application/pdf',
    title: 'reading-2024.pdf',
  }],
});
```

#### Charts, drawings and cards beside the answer

Name what your app can show in `show`: `chart` (a drawn birth, transit or dasha
chart), `art` (a drawn planet or sign) and `card` (the result of one
calculation). The model makes one only when you name it and it helps the answer.
Leave `show` out and the answer is words only. A finished file the model wrote with
code, such as a CSV, always comes in `files`, with its `id`.

```javascript
const shown = await client.askQuestion({
  question: 'Show me my birth chart and explain my Moon',
  birthDetails,
  show: ['chart', 'card'],
});
for (const chart of shown.charts ?? []) showImage(chart.dataUrl, chart.alt);  // an SVG data URL
for (const card of shown.cards ?? []) showCard(card.tool, card.data);         // the calculation's own result
```

On a stream they arrive as `chart`, `card` and `file` events before `completed`, and on
`finalAnswer()`. A `tool_use_delta` event shows a tool's input as it is written;
run calls only from `tool_use`.

#### Memory for each of your users

Send your own id for the end user as `memoryUserId`. With cross-chat memory on for
the key (dashboard, AI defaults), the next chat can use what was saved for that id.
You can read, correct and delete it:

```javascript
await client.askQuestion({ question, birthDetails, memoryUserId: 'user_42' });

const saved = await client.getMemory('user_42');               // { memoryUserId, text, updatedAt }
await client.replaceMemory('user_42', 'Prefers short answers in Hindi.');
await client.deleteMemory('user_42');                          // works with memory off too
```

#### Your own tools

Name your tools with a question: names are 1 to 128
letters, digits, `_` or `-`, and the input schema can be any schema the model API
takes. `toolChoice` says which tool the model may or must call. You can also send the model
API's own tools that your app runs, with a `type` that starts with `bash_`,
`text_editor_`, `computer_`, `browser_`, `memory_` or `wait_`, and with their own keys, which are sent as written.
The `computer_toolset_20260801` and `browser_toolset_20260801` toolsets take no `name`, and their calls carry `toolsetName`. When the answer needs a tool, the turn stops
and the call comes back; run it in your app and send the same question again
with the result. `input` is what the model wrote: check it before you use it. A turn waits
24 hours for its results, 7 days with an Enterprise key. A request that stops on your tools
costs its tokens and no platform fee; the request that brings the answer carries the fee.
Your tool's run is never charged.

`runTools` does that for you. Give each tool a `run` function: every call goes to
it, and the results go back with the same question until an answer asks for no
tool. **Each round is a request of its own and is paid for.**

```javascript
const answer = await client.runTools({
  question: 'Which of my saved dates suits a house move?',
  birthDetails,
  tools: [{
    name: 'saved_dates',
    description: 'The dates this person saved in the app.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
    run: async (input, call) => ({ dates: await loadSavedDates() }), // text, content blocks or an object
  }],
}, { maxIterations: 10 });
console.log(answer.answer);
```

A `run` that throws, and a call with no `run`, go back to the model as a failed
result (`isError`). `maxIterations` is the most requests to make; leave it out for
no limit. **With `toolChoice` of type `any` or `tool` you must set it**: every round is
made to call a tool again, so without a limit the loop does not end and each round is
paid. When the last one still asks for tools, the answer comes back with
`toolUses` and `toolTurnId`, and those calls are not run. An `idempotencyKey` is
the key of the first request; each later round has its own. An array that `run`
returns is read as content blocks, so put your own list inside an object. Once an
action of the computer or browser toolset fails, the later actions of that toolset
in the same turn are not run.

To run the calls yourself, or on a stream:

```javascript
const ask = {
  question: 'Which of my saved dates suits a house move?',
  birthDetails,
  tools: [{
    name: 'saved_dates',
    description: 'The dates this person saved in the app.',
    inputSchema: { type: 'object', additionalProperties: false, properties: {} },
  }],
};
let result = await (await client.streamQuestion(ask)).finalAnswer();
while (result.toolCalls) {
  const toolResults = await Promise.all(result.toolCalls.toolUses.map(async (call) => ({
    toolUseId: call.id,
    content: await runMyTool(call.name, call.input),   // text or JSON; { isError: true } when it failed
  })));
  const { tools, ...same } = ask;                      // the first request's tools stay in force
  const next = { ...same, toolTurnId: result.toolCalls.toolTurnId, toolResults };
  result = await (await client.streamQuestion(next)).finalAnswer();
}
console.log(result.answer);
```

`askQuestion` returns the same calls as `stopReason`, `toolTurnId` and `toolUses`
on the answer.

Every failed call now carries `error.requestId` and `error.rateLimit` (from the
`x-request-id` and `x-ratelimit-*` headers) when the server answered.

### Batch Processing

```javascript
// Process multiple queries efficiently
const queries = [
  { question: 'Career prospects?', birthDetails: birth1 },
  { question: 'Marriage timing?', birthDetails: birth2 },
  { question: 'Business success?', birthDetails: birth3 }
];

const results = await client.batchProcess(queries);
```

### Error Handling

```javascript
try {
  const response = await client.askQuestion({
    question: 'What are my career prospects?',
    birthDetails: birthInfo
  });
  console.log(response.answer);
} catch (error) {
  if (error.name === 'AuthenticationError') {
    console.error('Invalid API key');
  } else if (error.name === 'InsufficientCreditsError') {
    // 402: wallet.required / available / deficit are USD amounts from the API.
    console.error(`Short by $${error.deficit}. Top up at ${error.purchaseUrl}`);
  } else if (error.name === 'DailyLimitExceededError') {
    console.error(`Daily limit reached. Upgrade at ${error.upgradeUrl}`);
  } else if (error.name === 'RateLimitError') {
    console.error(`Rate limited, retry in ${error.retryAfter}s`);
  } else {
    console.error('API error:', error.code, error.message);
  }
}
```

Every `VedikaAPIError` carries `statusCode`, the API's machine-readable `code` (for example `INSUFFICIENT_BALANCE`) and the parsed error `body`.

### Retries and idempotency

`askQuestion`, `streamQuestion` and `askQuestionStream` take your own key as the second argument: `client.askQuestion(query, { idempotencyKey: 'order-123-question' })`. The same key with the same question within 6 hours returns the first answer, free.

The client retries only when a repeat cannot charge you twice, and it reads the API's JSON error `code`, never the rate-limit headers.

| Failure | Behaviour |
|---------|-----------|
| 402 `INSUFFICIENT_BALANCE` | Never retried. `InsufficientCreditsError` with `required`, `available`, `deficit`, `purchaseUrl`. |
| 401 | Never retried. `AuthenticationError`. |
| 429 `RATE_LIMIT_EXCEEDED` | Waits the body `retryAfter` (up to 30 s), then retries. A longer wait is raised as `RateLimitError` with `retryAfter`. |
| 429 `DAILY_LIMIT_EXCEEDED` | Never retried. `DailyLimitExceededError`: the allowance is gone until tomorrow. |
| 429 `MONTHLY_SPEND_LIMIT_REACHED` | Never retried. `RateLimitError` with `code` `MONTHLY_SPEND_LIMIT_REACHED`: the account's monthly spend limit is reached and clears only in the new month, or when the owner raises or removes it under Billing. |
| 400 (any code, including `CONTROL_UNSUPPORTED_FOR_TIER`, `STOP_MATCHED_BEFORE_ANSWER` and `OUTPUT_BUDGET_EXHAUSTED`) | Never retried, and the SDK never changes your settings to make a retry fit. The request was refused before billing; change it and send it again. |
| 502 / 503 / 504 or a dropped connection | Retried under the same idempotency key, so a billed call is charged once. |
| 503 `PRO_ULTRA_UNAVAILABLE` | Retried like any 503: `askQuestion` and `askVastuReport` carry a key, so they are sent again, always on Pro Ultra. After the last retry it is raised as `ProUltraUnavailableError` with `retryAfter`. `askQuestionStream` is never retried. |

Every billed route takes a retry key. The client makes one `Idempotency-Key` for each call and keeps it across its own retries; the Vastu scan operations are the exception, since they are identified by `scanId` or `requestId` in the body. A key you set yourself is never replaced. To make a call you resend from your own code count once, keep your own key and pass it each time: `client.post('/v2/reports/prebuilt/generate', body, { idempotencyKey: 'order-123' })`.

### Any other endpoint

`client.request(method, path, { body, query, idempotencyKey })` (and the `get` / `post` shortcuts) calls any operation in the [OpenAPI document](https://api.vedika.io/openapi.json) with this client's key, retry and error rules. The path must start with a single `/`; a full URL is refused, so the key cannot be sent to another host.

```javascript
const kundli = await client.request('POST', '/v2/astrology/kundli', {
  body: { datetime: '1990-06-15T14:30:00+05:30', latitude: 28.6139, longitude: 77.2090 },
});
```

## Upgrading from 3.x to 4.x

- **Node.js 22 or newer** (`engines.node` is `>=22.0.0`). Node 14 to 20 are end-of-life.
- **`axios` `^1.21.1`**: older 1.x releases carry published advisories; a fresh install picks it up.
- **`InvalidInputError`**: a mistake the SDK finds before sending (a missing photo, a bad argument) is now `InvalidInputError`, still a `ValidationError`, with code `INVALID_INPUT` and no `statusCode`. Check `error.code`, not a 422.
- **Streams**: 3.3.1 fixed `askQuestionStream` dropping or splitting events across network chunks. It still yields one string per event; new code should use `streamQuestion` for named, typed events.
- `PalmErrorCode.INVALID_BIRTH_DETAILS` is the code the server sends; `BIRTH_DETAILS_INVALID` stays as a deprecated alias.

## 💰 Pricing

You pay per query, and the price depends on the model and the request. Current prices and plans are on the pricing page: https://vedika.io/pricing

**Free sandbox:** Test with 65 mock endpoints at [vedika.io/sandbox](https://vedika.io/sandbox) — no signup required. Production starts at $12/month.

## 🔧 Configuration

### Environment Variables

```bash
# .env file (read it yourself and pass it as apiKey; the SDK does not read the environment)
VEDIKA_API_KEY=vk_live_...
```

### Client Options

```javascript
const client = new VedikaClient({
  apiKey: 'vk_live_...',
  baseUrl: 'https://api.vedika.io',  // Optional -- only this origin or loopback (see below)
  timeout: 120000, // Request timeout in milliseconds
  maxRetries: 3,  // Safe retries only (see Retries and idempotency)
  cacheEnabled: true,  // No effect; caching is automatic
  // language: 'hi',  // Default language for responses. Leave it out and the answer comes in the question's own language.
  allowInsecureHttp: false  // Legacy option; cannot enable custom origins or remote HTTP
});
```

`baseUrl` accepts `https://api.vedika.io` or loopback (`localhost`, `127.0.0.1`,
`::1`) for local development, with no path. Anything else throws immediately, because the client would otherwise send your
API key there. There is no opt-in that relaxes this: to route calls through your
own gateway, proxy them server-side and keep the key on the server.

> Upgrading from 3.0.6? That version was never published to npm. Its
> `allowInsecureHttp` option is gone — remote cleartext is not a supported way to
> send a live key.

### Structured JSON Output

Pass `responseFormat: 'json'` to receive a parsed section-by-section object alongside the markdown text:

```javascript
const res = await client.askQuestion({
  question: 'What is my marriage timing?',
  birthDetails: { /* ... */ },
  responseFormat: 'json'
});

// Access structured sections
console.log(res.structuredResponse?.title);     // "Marriage Timing"
console.log(res.structuredResponse?.sections);  // Array of section objects

// Each section has:
// { heading, level (1-6), paragraphs [], bullets [], numbered [] }
res.structuredResponse?.sections.forEach(section => {
  console.log(`## ${section.heading}`);
  section.paragraphs.forEach(p => console.log(p));
  section.bullets.forEach(b => console.log(`• ${b}`));
  section.numbered.forEach((n, i) => console.log(`${i+1}. ${n}`));
});

// Original markdown still available
console.log(res.answer);
```

Perfect for rendering sections independently without parsing markdown.

## 🧪 Testing

```bash
# Install dev dependencies
npm install --save-dev

# Run tests
npm test

# Run tests with coverage
npm run test:coverage

# Run specific test
npm test -- test/chatbot.test.js
```

## 📝 Examples

`examples/` is **not included in the published npm package** (the package
ships only `dist/`, this README and the license). Clone the repository or
browse it on GitHub to run these:
https://github.com/vedika-io/vedika-sdk-javascript/tree/main/examples

- `basic-chatbot.js` - Simple conversational astrology bot
- `birth-chart.js` - Complete birth chart generation
- `streaming.js` - Real-time streaming responses
- `ask-user.js` - Answer the model's question and continue the conversation
- `vastu.js` - Vastu mandala projection, room placement, and scoring
- `room-scan.js` - Upload a finished room scan and show the floor merge rule (a dry run unless you pass `--live`)
- `palmistry.js` - Read a palm photo, ask in Hinglish, save the PDF report and delete the reading

## 🐛 Troubleshooting

### "Invalid API Key"

Make sure you're using a valid API key from https://vedika.io/dashboard.html

Keys start with:
- `vk_live_` for production
- `vk_ent_` for enterprise accounts
- `vk_sandbox_` for sandbox keys

The API rejects any other prefix, including `vk_test_`, with a 401. To test without a key, use the free sandbox at `https://api.vedika.io/sandbox/...`.

### "Insufficient Credits"

Add credits to your account: https://vedika.io/dashboard.html. `error.required`, `error.available` and `error.deficit` give the USD amounts.

### "Request Timeout"

For complex queries, increase timeout:

```javascript
const client = new VedikaClient({
  apiKey: '...',
  timeout: 180000  // 3 minutes
});
```

### "Rate Limit Exceeded"

`RateLimitError` means too many requests in a minute: wait `error.retryAfter` seconds. `DailyLimitExceededError` means the plan's daily allowance is used up: upgrade or wait until tomorrow.

## 📊 Performance

Response time depends on the operation, request complexity, answer length and selected tier. Measure representative requests for your application and configure an appropriate timeout.
Availability commitments follow your [published plan and signed agreement](https://vedika.io/sla).

## 🔒 Security

- ✅ API keys encrypted in transit (HTTPS)
- ✅ **Credential-routing policy:** credentials may use only `https://api.vedika.io` on its default HTTPS port, or literal loopback HTTP (`localhost`, `127.x.x.x`, `::1`) for local development. Custom HTTPS origins and remote HTTP are rejected, even with the legacy insecure-HTTP flag. Redirects are never followed (a 3xx raises an error and no second request is sent), so keys and request bodies stay on the approved origin. Browser applications must keep the real key on their server and use their own app-session transport.

## 📜 License

MIT License - see [LICENSE](LICENSE) file

## 🌐 Links

- **Website:** https://vedika.io
- **Documentation:** https://vedika.io/docs.html
- **API Reference:** https://vedika.io/api-reference.html
- **Dashboard:** https://vedika.io/dashboard.html
- **Support:** support@vedika.io
- **GitHub:** https://github.com/vedika-io

## ⭐ Support

If you find this SDK helpful, please:
- ⭐ Star this repository
- 🐛 Report issues on GitHub
- 💬 Join our community discussions
- 📧 Contact support@vedika.io for help

---

## Choosing an integration

Use the SDK when your application needs structured chart data, conversational readings, or both. Available operations, response languages and usage limits depend on your plan and the selected route.

- Start with the [API reference](https://vedika.io/api-reference) for request and response contracts.
- Use the [keyless sandbox](https://vedika.io/sandbox) for fixed mock examples.
- Review [pricing](https://vedika.io/pricing) before sending authenticated production requests.

---

**Built with ❤️ by Vedika Intelligence**

**Astrology APIs with structured calculations and conversational readings.**

Get started: https://vedika.io
