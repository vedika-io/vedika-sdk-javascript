#!/usr/bin/env node
/**
 * Palm Reading Example
 *
 * Reads a palm photo, asks a follow-up question in Hinglish, saves the PDF
 * report and then deletes the stored reading.
 *
 * Usage: node palmistry.js path/to/palm.jpg [left|right]
 *
 * Each paid call is charged once. The SDK sends a retry key for you, so a
 * request that is resent after a dropped connection is not charged twice.
 *
 * To try it free, set VEDIKA_SANDBOX_KEY (a vk_sandbox_ key) instead of
 * VEDIKA_API_KEY. The typed methods need a live key, so the sandbox run sends
 * the same bodies to /sandbox/v2/palmistry/* with client.request. It returns
 * sample readings and charges nothing.
 */

const fs = require('fs');
const { VedikaClient, ValidationError, VedikaAPIError, palmRetakeTips, encodePalmImage } = require('@vedika-io/sdk');

const apiKey = process.env.VEDIKA_API_KEY;
const sandboxKey = process.env.VEDIKA_SANDBOX_KEY;
const photo = process.argv[2];
const hand = process.argv[3] === 'left' ? 'left' : 'right';

if ((!apiKey && !sandboxKey) || !photo) {
  console.log('Set VEDIKA_API_KEY (or VEDIKA_SANDBOX_KEY to test free) and pass the path of a palm photo: node palmistry.js palm.jpg [left|right]');
  process.exit(1);
}

const client = new VedikaClient({ apiKey: apiKey || sandboxKey });

// Free test run: the sandbox routes return sample readings and charge nothing.
async function sandboxRun() {
  const read = await client.request('POST', '/sandbox/v2/palmistry/ai-reading', {
    body: { image: encodePalmImage(photo), hand },
  });
  const readingId = read.data.readingId;
  console.log('Sandbox reading id:', readingId);
  const answer = await client.request('POST', '/sandbox/v2/palmistry/ask', {
    body: { readingId, question: 'Meri career line kaisi hai?', language: 'hinglish' },
  });
  console.log('\nAnswer:', answer.data.answer);
  await client.request('POST', '/sandbox/v2/palmistry/delete-reading', { body: { readingId } });
}

async function main() {
  let readingId;
  try {
    // 1. Read the photo. Palm calls are slow, so the SDK waits up to 3 minutes by default.
    const reading = await client.palmistry.read({ image: photo, hand });
    readingId = reading.readingId;
    console.log('Reading id:', readingId, '(kept for 30 days)');
    console.log(reading.summary);

    // 2. Ask a follow-up in Hinglish. Use language 'hi' for Devanagari or 'en' for English.
    const answer = await client.palmistry.ask({
      readingId,
      question: 'Meri career line kaisi hai?',
      language: 'hinglish',
    });
    console.log('\nAnswer:', answer.answer);

    // 3. Save the PDF report.
    const pdf = await client.palmistry.reportPdfBytes({ readingId, name: 'Asha' });
    fs.writeFileSync('palm-report.pdf', pdf);
    console.log('\nSaved palm-report.pdf (' + pdf.length + ' bytes)');
  } catch (error) {
    if (error instanceof ValidationError) {
      // 422: the photo is not a palm or cannot be read. Nothing was charged.
      console.error('Photo not usable:', error.message);
      for (const tip of palmRetakeTips(error)) console.error(' -', tip);
    } else if (error instanceof VedikaAPIError) {
      console.error('Request failed:', error.statusCode, error.code, error.message);
    } else {
      throw error;
    }
  } finally {
    // 4. Delete the stored reading when you are done. It is free.
    if (readingId) {
      const result = await client.palmistry.deleteReading(readingId);
      console.log('Deleted:', result.deleted);
    }
  }
}

(apiKey ? main() : sandboxRun()).catch((error) => {
  console.error(error);
  process.exit(1);
});
