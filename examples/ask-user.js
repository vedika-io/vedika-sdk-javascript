/**
 * Agent mode: stream an answer, and when the model asks a question, show the
 * options and send the pick back on the same conversation.
 *
 *   VEDIKA_API_KEY=vk_live_... node examples/ask-user.js
 */
const readline = require('node:readline/promises');
const { VedikaClient } = require('@vedika-io/sdk');

const client = new VedikaClient({ apiKey: process.env.VEDIKA_API_KEY });
const birthDetails = {
  datetime: '1990-06-15T14:30:00+05:30',
  latitude: 28.6139,
  longitude: 77.209,
  timezone: '+05:30',
};

async function main() {
  const controller = new AbortController();
  process.on('SIGINT', () => controller.abort());

  let stream = await client.streamQuestion(
    { question: 'Mere liye kya zyada important hai abhi?', birthDetails },
    { signal: controller.signal }
  );
  console.log('request id:', stream.requestId);

  for (;;) {
    const final = await stream.finalAnswer();
    console.log(final.answer);
    if (!final.askUser) return;

    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    const picks = [];
    for (const q of final.askUser.questions) {
      q.options.forEach((o, i) => console.log(`  ${i + 1}. ${o.label}${o.recommended ? ' (recommended)' : ''}`));
      const answer = (await rl.question(`${q.header}: `)).trim();
      const index = Number(answer) - 1;
      picks.push(q.options[index] ? q.options[index].label : answer); // a number picks an option; text is the user's own words
    }
    rl.close();
    stream = await client.replyToAskUser(picks, { birthDetails, conversationId: final.conversationId }, { signal: controller.signal });
  }
}

main().catch((error) => {
  console.error(error.requestId ? `${error.message} (request ${error.requestId})` : error);
  process.exit(1);
});
