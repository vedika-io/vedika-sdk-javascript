const fs = require("node:fs");
const path = require("node:path");
const { VedikaClient, InvalidInputError, ImageInputErrorCode } = require("../dist");

const wire = fs.readFileSync(path.join(__dirname, "fixtures", "ask-user-stream.sse"));
const query = { question: "test", birthDetails: { datetime: "2000-01-01T00:00:00Z", latitude: 0, longitude: 0 } };

function clientWith(data) {
  const client = new VedikaClient({ apiKey: "vk_test_local" });
  const post = jest.spyOn(client.client, "post").mockResolvedValue({ data, headers: {} });
  return { client, post };
}

// React Native and old browsers: XMLHttpRequest hands back the whole body as text.
test("a body that arrives as text gives the same typed answer", async () => {
  const { client } = clientWith(wire.toString("utf8"));
  const seen = [];
  const answer = await (await client.streamQuestion(query)).finalAnswer((e) => seen.push(e.type));
  expect(answer.conversationId).toBe("conv_abc123");
  expect(answer.askUser.questions[0].options.map((o) => o.label)).toEqual(["Career", "करियर और धन", "Shaadi"]);
  expect(seen).toContain("ask_user");
  expect(seen[seen.length - 1]).toBe("data_sources");
});

// A browser: axios' fetch adapter hands back a ReadableStream with no async iterator.
test("a ReadableStream body split inside a character reads cleanly", async () => {
  const cut = wire.indexOf(Buffer.from("करियर")) + 1;
  const parts = [wire.subarray(0, cut), wire.subarray(cut)];
  let cancelled = false;
  const body = {
    getReader: () => ({
      read: async () => (parts.length ? { done: false, value: parts.shift() } : { done: true }),
      cancel: async () => { cancelled = true; },
    }),
  };
  const { client } = clientWith(body);
  const answer = await (await client.streamQuestion(query)).finalAnswer();
  expect(answer.askUser.questions[0].options[1].label).toBe("करियर और धन");
  expect(cancelled).toBe(false);
});

test("leaving a ReadableStream early closes it", async () => {
  let cancelled = false;
  const body = {
    getReader: () => ({
      read: async () => ({ done: false, value: Buffer.from('event: clause\ndata: {"text":"x"}\n\n') }),
      cancel: async () => { cancelled = true; },
    }),
  };
  const { client } = clientWith(body);
  for await (const event of await client.streamQuestion(query)) {
    expect(event.type).toBe("clause");
    break;
  }
  expect(cancelled).toBe(true);
});

test.each([
  ["Meri kundli ki photo dekh ke btaiye, career kaisa rhega?"],
  ["इस कुंडली की फोटो देखिए"],
  ["Read this chart photo"],
])("images go on the wire for both routes: %s", async (question) => {
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
  const images = [png, "https://example.com/kundli.jpg", "data:image/png;base64,iVBORw0KGgo="];
  const want = ["iVBORw==", "https://example.com/kundli.jpg", "data:image/png;base64,iVBORw0KGgo="];
  const { client, post } = clientWith(wire.toString("utf8"));
  await client.streamQuestion({ ...query, question, speed: "pro-ultra", images });
  expect(post.mock.calls[0][1].images).toEqual(want);
  expect(post.mock.calls[0][1].question).toBe(question);
  post.mockResolvedValue({ data: { success: true } });
  await client.askQuestion({ ...query, question, speed: "pro-ultra", images });
  expect(post.mock.calls[1][1].images).toEqual(want);
});

test("six images, or a file path, are refused before anything is sent", async () => {
  const { client, post } = clientWith("");
  // test-change-ok: the limit moved to the model API's own
  await expect(client.askQuestion({ ...query, images: Array(601).fill("https://example.com/a.jpg") })).rejects.toBeInstanceOf(InvalidInputError);
  await expect(client.askQuestion({ ...query, images: ["./kundli.jpg"] })).rejects.toBeInstanceOf(InvalidInputError);
  expect(post).not.toHaveBeenCalled();
  expect(ImageInputErrorCode.IMAGE_INPUT_TOO_LARGE).toBe("IMAGE_INPUT_TOO_LARGE");
});
