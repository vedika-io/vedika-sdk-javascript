const fs = require("node:fs");
const http = require("node:http");
const util = require("node:util");
const path = require("node:path");
const { Readable } = require("node:stream");
const { VedikaClient, VedikaAPIError, NetworkError, QuestionStream, parseStreamEvent } = require("../dist");

// The same wire file the Python SDK tests read (a copy lives in sdks/python/tests/fixtures).
const FIXTURE = path.join(__dirname, "fixtures", "ask-user-stream.sse");
const wire = fs.readFileSync(FIXTURE);

const query = {
  question: "test",
  birthDetails: { datetime: "2000-01-01T00:00:00Z", latitude: 0, longitude: 0 },
};

const HEADERS = {
  "x-request-id": "req-123",
  "x-ratelimit-limit": "60",
  "x-ratelimit-remaining": "59",
  "x-ratelimit-reset": "30",
  "x-ratelimit-policy": "per-minute",
};

function clientWith(bytes, headers = HEADERS) {
  const client = new VedikaClient({ apiKey: "vk_test_local" });
  const post = jest.spyOn(client.client, "post").mockResolvedValue({
    data: Readable.from([bytes]),
    headers,
  });
  return { client, post };
}

test("the shared fixture streams as typed, named events in order", async () => {
  const { client } = clientWith(wire);
  const stream = await client.streamQuestion(query);
  expect(stream).toBeInstanceOf(QuestionStream);
  const types = [];
  const events = [];
  for await (const event of stream) {
    types.push(event.type);
    events.push(event);
  }
  expect(types).toEqual([
    "started", "stage_completed", "progress", "clause", "ask_user",
    "completed", "billing_completed", "data_sources",
  ]);
  const ask = events.find((e) => e.type === "ask_user");
  expect(ask.data.call_id).toBe("call_ask1");
  expect(ask.data.questions[0].options.map((o) => o.label)).toEqual(["Career", "करियर और धन", "Shaadi"]);
  expect(ask.data.questions[0].options[0].recommended).toBe(true);
  expect(stream.conversationId).toBe("conv_abc123");
});

test("every byte split of the fixture gives the same events", async () => {
  const run = async (parts) => {
    const client = new VedikaClient({ apiKey: "vk_test_local" });
    jest.spyOn(client.client, "post").mockResolvedValue({ data: Readable.from(parts), headers: {} });
    const out = [];
    for await (const e of await client.streamQuestion(query)) out.push(e.type);
    return out;
  };
  const whole = await run([wire]);
  for (const split of [1, 7, 100, wire.length - 1]) {
    expect(await run([wire.subarray(0, split), wire.subarray(split)])).toEqual(whole);
  }
});

test("finalAnswer returns the answer, the conversation id, the ask and the request headers", async () => {
  const { client } = clientWith(wire);
  const stream = await client.streamQuestion(query);
  expect(stream.requestId).toBe("req-123");
  expect(stream.rateLimit).toEqual({ limit: 60, remaining: 59, reset: 30, policy: "per-minute" });
  const final = await stream.finalAnswer();
  expect(final.conversationId).toBe("conv_abc123");
  expect(final.askUser.questions[0].header).toBe("Focus");
  expect(final.answer).toContain("Kaunsa area pehle dekhein?");
  expect(final.billing.chargedCents).toBe(6);
  expect(final.requestId).toBe("req-123");
});

test("a stream that ends without completed is a NetworkError, not a finished answer", async () => {
  const text = wire.toString("utf8").split("\n\n").filter((f) => !f.startsWith("event: completed")).join("\n\n") + "\n\n";
  const { client } = clientWith(Buffer.from(text));
  const error = await (await client.streamQuestion(query)).finalAnswer().catch((e) => e);
  expect(error).toBeInstanceOf(NetworkError);
  expect(error.message).toContain("before the answer was complete");
  expect(error.partialAnswer).toBe("Pehle ek sawaal. ");
  expect(error.requestId).toBe("req-123");
});

test("an error event makes finalAnswer throw a VedikaAPIError with its code", async () => {
  const frame = 'event: error\ndata: {"code":"BILLING_UNAVAILABLE","message":"Billing temporarily unavailable.","statusCode":503}\n\n';
  const { client } = clientWith(Buffer.from(frame));
  const stream = await client.streamQuestion(query);
  await expect(stream.finalAnswer()).rejects.toMatchObject({
    code: "BILLING_UNAVAILABLE", statusCode: 503, requestId: "req-123", rateLimit: { limit: 60, remaining: 59, reset: 30, policy: "per-minute" },
  });
  const again = clientWith(Buffer.from(frame));
  await expect((await again.client.streamQuestion(query)).finalAnswer()).rejects.toBeInstanceOf(VedikaAPIError);
});

test("an unknown or non-JSON frame is surfaced as unknown, never thrown", () => {
  expect(parseStreamEvent({ event: "future_thing", data: '{"a":1}' })).toEqual({ type: "unknown", event: "future_thing", data: { a: 1 } });
  expect(parseStreamEvent({ event: "clause", data: "not json" })).toMatchObject({ type: "unknown", data: "not json" });
  expect(parseStreamEvent({ event: "ask_user", data: '{"questions":"no"}' }).type).toBe("unknown");
});

test("conversationId and the abort signal reach the request", async () => {
  const { client, post } = clientWith(wire);
  const controller = new AbortController();
  await client.streamQuestion({ ...query, conversationId: "conv_1" }, { signal: controller.signal });
  const [url, body, config] = post.mock.calls[0];
  expect(url).toBe("/api/v1/astrology/query/stream");
  expect(body.conversationId).toBe("conv_1");
  expect(config.signal).toBe(controller.signal);
  expect(config.responseType).toBe("stream");
});

test("askQuestionStream still yields data strings and now takes conversationId and a signal", async () => {
  const { client, post } = clientWith(wire);
  const controller = new AbortController();
  const out = [];
  for await (const data of client.askQuestionStream({ ...query, conversationId: "c9" }, { signal: controller.signal })) out.push(data);
  expect(out.length).toBe(8);
  expect(JSON.parse(out[4]).call_id).toBe("call_ask1");
  expect(post.mock.calls[0][1].conversationId).toBe("c9");
  expect(post.mock.calls[0][2].signal).toBe(controller.signal);
});

test("replyToAskUser sends the picked label on the same conversation", async () => {
  const { client, post } = clientWith(wire);
  await client.replyToAskUser("करियर और धन", { birthDetails: query.birthDetails, conversationId: "conv_abc123" });
  expect(post.mock.calls[0][1]).toMatchObject({ question: "करियर और धन", conversationId: "conv_abc123" });
  await client.replyToAskUser(["Career", "Shaadi"], { birthDetails: query.birthDetails, conversationId: "conv_abc123" });
  expect(post.mock.calls[1][1].question).toBe("Career, Shaadi");
});

test("replyToAskUser refuses a missing conversation id or an empty pick before sending", async () => {
  const { client, post } = clientWith(wire);
  await expect(client.replyToAskUser("Career", { birthDetails: query.birthDetails })).rejects.toMatchObject({ code: "INVALID_INPUT" });
  await expect(client.replyToAskUser([" "], { birthDetails: query.birthDetails, conversationId: "c" })).rejects.toMatchObject({ code: "INVALID_INPUT" });
  expect(post).not.toHaveBeenCalled();
});

test("aborting really cancels the request over the real transport", async () => {
  let closedByClient;
  const closed = new Promise((resolve) => { closedByClient = resolve; });
  const server = http.createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      res.writeHead(200, { "Content-Type": "text/event-stream", "x-request-id": "req-live" });
      res.write('event: started\ndata: {"status":"processing"}\n\n');
      res.on("close", closedByClient);
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const client = new VedikaClient({ apiKey: "vk_test_local", baseUrl: `http://127.0.0.1:${server.address().port}` });
    const controller = new AbortController();
    const stream = await client.streamQuestion(query, { signal: controller.signal });
    expect(stream.requestId).toBe("req-live");
    const iterator = stream[Symbol.asyncIterator]();
    expect((await iterator.next()).value.type).toBe("started");
    controller.abort();
    const error = await iterator.next().catch((e) => e);
    // A cancel must not hand back the transport error: it holds the API key and the question.
    expect(error).toBeInstanceOf(NetworkError);
    expect(error.message).toBe("The request was cancelled.");
    const shown = util.inspect(error, { depth: 8, showHidden: true });
    expect(shown).not.toContain("vk_test_local");
    expect(shown).not.toContain("Authorization");
    await closed; // the server saw the connection close
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("aborting before the answer begins is a clean cancelled error with no key in it", async () => {
  const server = http.createServer((req) => { req.resume(); }); // never answers
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const client = new VedikaClient({ apiKey: "vk_test_local", baseUrl: `http://127.0.0.1:${server.address().port}`, maxRetries: 0 });
    const controller = new AbortController();
    const pending = client.streamQuestion({ ...query, question: "secret question text" }, { signal: controller.signal }).catch((e) => e);
    setTimeout(() => controller.abort(), 50);
    const error = await pending;
    expect(error).toBeInstanceOf(NetworkError);
    expect(error.message).toBe("The request was cancelled.");
    const shown = util.inspect(error, { depth: 8, showHidden: true });
    expect(shown).not.toContain("vk_test_local");
    expect(shown).not.toContain("secret question text");
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});

test("a failed call carries the request id and rate-limit headers on the error", async () => {
  const server = http.createServer((req, res) => {
    req.resume();
    req.on("end", () => {
      res.writeHead(400, {
        "Content-Type": "application/json",
        "x-request-id": "req-bad",
        "x-ratelimit-remaining": "7",
      });
      res.end(JSON.stringify({ code: "INVALID_REQUEST", message: "bad" }));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  try {
    const client = new VedikaClient({ apiKey: "vk_test_local", baseUrl: `http://127.0.0.1:${server.address().port}`, maxRetries: 0 });
    const error = await client.streamQuestion(query).catch((e) => e);
    expect(error).toBeInstanceOf(VedikaAPIError);
    expect(error.requestId).toBe("req-bad");
    expect(error.rateLimit).toEqual({ remaining: 7 });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
});

test("the JS and Python fixture copies are identical", () => {
  const python = fs.readFileSync(path.join(__dirname, "..", "..", "python", "tests", "fixtures", "ask-user-stream.sse"));
  expect(python.equals(wire)).toBe(true);
});

test.each([
  ["Your Moon is in Aquarius.", "It sits in your 6th house.", "Keep evenings for rest."],
  ["Aapka Moon Kumbh mein hai.", "Yeh 6th house mein baitha hai.", "Shaam ko aaram kijiye, btaiye kb free hain?"],
  ["आपका चंद्रमा कुंभ में है।", "यह छठे भाव में है।", "शाम को आराम कीजिए।"],
])("printing the text of every event prints the answer: %s", async (first, second, third) => {
  const frames = (...events) => Buffer.from(events.map(([name, data]) => `event: ${name}\ndata: ${JSON.stringify(data)}\n\n`).join(""));
  const answer = `${first} ${second}\n\n${third}`;
  const pieces = [["clause", { text: first }], ["clause", { text: second }], ["clause", { text: third, gap: "\n\n" }]];
  const done = ["completed", { success: true, response: answer }];
  // In pieces, and whole: a short answer has no clause event.
  for (const body of [frames(["started", {}], ...pieces, done), frames(["started", {}], done)]) {
    let printed = "";
    for await (const event of await clientWith(body).client.streamQuestion(query)) printed += event.text ?? "";
    expect(printed).toBe(answer);
  }
  const cut = await (await clientWith(frames(...pieces)).client.streamQuestion(query)).finalAnswer().catch((error) => error);
  expect(cut).toBeInstanceOf(NetworkError);
  expect(cut.partialAnswer).toBe(answer);
});

test.each([
  [{ success: false, error: "Billing failed: insufficient balance", code: "INSUFFICIENT_BALANCE" }, 402, "INSUFFICIENT_BALANCE"],
  [{ success: false, error: { message: "Billing failed: insufficient balance", code: "INSUFFICIENT_BALANCE" } }, 402, "INSUFFICIENT_BALANCE"],
  [{ success: false, error: "Billing failed after query completed" }, 500, undefined],
])("an answer that could not be paid for is taken back: %j", async (data, status, code) => {
  const body = `event: clause\ndata: {"text":"Your Moon is"}\n\nevent: billing_error\ndata: ${JSON.stringify(data)}\n\n`;
  const { client } = clientWith(Buffer.from(body));
  const error = await (await client.streamQuestion(query)).finalAnswer().catch((e) => e);
  expect(error).toBeInstanceOf(VedikaAPIError);
  expect([error.statusCode, error.code]).toEqual([status, code]);
  expect(error.message).toContain("Billing failed");
});
