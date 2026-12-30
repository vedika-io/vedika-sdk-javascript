const { Readable } = require("node:stream");
const { VedikaClient, parseStreamEvent } = require("../dist");

const birthDetails = { datetime: "2000-01-01T00:00:00Z", latitude: 0, longitude: 0 };
const tools = [{
  name: "order_status",
  description: "Where an order is.",
  inputSchema: { type: "object", additionalProperties: false, properties: { order: { type: "string" } } },
}];
const calls = {
  stopReason: "tool_use",
  toolTurnId: "turn_1",
  toolUses: [
    { id: "call_1", name: "order_status", input: { order: "A-7" } },
    { id: "call_2", name: "left_click", toolsetName: "computer", input: {} },
  ],
};
const chart = { type: "natal", title: "Birth chart", alt: "Saturn in house 10", mimeType: "image/svg+xml", dataUrl: "data:image/svg+xml;base64,PHN2Zy8+" };

const frame = (event, data) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

function client(reply) {
  const made = new VedikaClient({ apiKey: "vk_test_local" });
  const post = jest.spyOn(made.client, "post").mockImplementation(async () => ({ data: reply(), headers: {} }));
  return { made, post };
}

test.each([
  ["Where is my order?", "One moment."],
  ["mera order kha h, btaiye", "Ek minute, dekhte h."],
  ["मेरा ऑर्डर कहाँ है?", "एक क्षण।"],
])("a stream gives the calls and the charts, and the results go out: %s", async (question, words) => {
  const body = frame("chart", chart) + frame("tool_use", calls) + frame("completed", { response: words });
  const { made, post } = client(() => Readable.from([Buffer.from(body)]));
  const first = await (await made.streamQuestion({ question, birthDetails, speed: "pro-ultra", tools })).finalAnswer();
  expect(post.mock.calls[0][1].tools).toEqual(tools);
  expect(first).toMatchObject({ answer: words, toolCalls: calls, charts: [chart] });

  const toolResults = [{ toolUseId: "call_1", content: { state: "भेजा" } }];
  await made.streamQuestion({ question, birthDetails, speed: "pro-ultra", toolTurnId: "turn_1", toolResults });
  expect(post.mock.calls[1][1]).toMatchObject({ question, toolTurnId: "turn_1", toolResults });
  expect(post.mock.calls[1][1]).not.toHaveProperty("tools");
});

test("askQuestion sends the tools and a plain question sends none of the fields", async () => {
  const { made, post } = client(() => ({ response: "ok", ...calls }));
  const answer = await made.askQuestion({ question: "q", birthDetails, speed: "pro-ultra", tools });
  expect(post.mock.calls[0][1].tools).toEqual(tools);
  expect(answer.toolUses[0].name).toBe("order_status");
  expect(answer.toolUses[1].toolsetName).toBe("computer");
  await made.askQuestion({ question: "q", birthDetails });
  for (const field of ["tools", "toolTurnId", "toolResults"]) expect(post.mock.calls[1][1]).not.toHaveProperty(field);
});

test("a typed tool, toolChoice, a PDF by link and the caller's retry key go out on ask and stream", async () => {
  const typed = { type: "computer_20250124", name: "computer", display_width_px: 1024, display_height_px: 768 };
  const file = { type: "document", title: "report", source: { type: "url", url: "https://example.com/report.pdf" } };
  const toolset = { type: "computer_toolset_20260801" };
  const query = { question: "q", birthDetails, speed: "pro-ultra", tools: [typed, toolset], toolChoice: { type: "any" }, model: "pro-ultra", thinking: { type: "disabled" }, attachments: [file] };
  const want = { tools: [typed, toolset], toolChoice: { type: "any" }, model: "pro-ultra", thinking: { type: "disabled" }, attachments: [file] };
  const { made, post } = client(() => ({ response: "ok" }));
  await made.askQuestion(query, { idempotencyKey: "caller-key-0000001" });
  post.mockImplementation(async () => ({ data: Readable.from([Buffer.from(frame("completed", { response: "ok" }))]), headers: {} }));
  await (await made.streamQuestion(query, { idempotencyKey: "caller-key-0000001" })).finalAnswer();
  expect(post).toHaveBeenCalledTimes(2);
  for (const [, body, config] of post.mock.calls) {
    expect(body).toMatchObject(want);
    expect(body.tools[1]).not.toHaveProperty("name");
    expect(config.headers).toEqual({ "Idempotency-Key": "caller-key-0000001" });
  }
});

test("a malformed tool_use frame is unknown, never thrown", () => {
  expect(parseStreamEvent({ event: "tool_use", data: '{"toolUses":"no"}' }).type).toBe("unknown");
  expect(parseStreamEvent({ event: "tool_use", data: "null" }).type).toBe("unknown");
});
