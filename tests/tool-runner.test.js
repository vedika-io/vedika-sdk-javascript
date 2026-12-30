// `runTools` against a local server: it runs the app's functions and sends their
// results back until an answer asks for no tool.
const http = require("node:http");
const { VedikaClient } = require("../dist");

const birthDetails = { datetime: "2000-01-01T00:00:00Z", latitude: 0, longitude: 0 };
const call = (id, name, input = {}, toolsetName) => ({ id, name, input, ...(toolsetName && { toolsetName }) });
const stopped = (toolTurnId, ...toolUses) => ({ response: "", stopReason: "tool_use", toolTurnId, toolUses });

let server;
let requests;
let replies;
let client;

beforeEach(async () => {
  requests = [];
  server = http.createServer((req, res) => {
    let raw = "";
    req.setEncoding("utf8");
    req.on("data", (chunk) => { raw += chunk; });
    req.on("end", () => {
      requests.push({ body: JSON.parse(raw), key: req.headers["idempotency-key"] });
      res.setHeader("Content-Type", "application/json");
      res.end(JSON.stringify(replies[Math.min(requests.length, replies.length) - 1]));
    });
  });
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  client = new VedikaClient({ apiKey: "vk_test_local", baseUrl: `http://127.0.0.1:${server.address().port}`, maxRetries: 0 });
});

afterEach(async () => {
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
});

test.each([
  ["Where is my order?", undefined],
  ["mera order kha h, btaiye", "caller-key-0000001"],
  ["मेरा ऑर्डर कहाँ है?", undefined],
  ["என் ஆர்டர் எங்கே?", "caller-key-0000002"],
])("runs the functions and sends their results with the same question: %s", async (question, idempotencyKey) => {
  replies = [
    stopped("turn_first",
      call("call_1", "order_status", { order: "A-7" }),
      call("call_2", "refund"),
      call("call_3", "no_such_tool"),
      call("call_4", "left_click", {}, "computer")),
    { response: "Sent.", conversationId: "c1" },
  ];
  const orderStatus = jest.fn(async (input) => ({ state: "भेजा", order: input.order }));
  const click = jest.fn(() => "clicked");
  const tools = [
    { name: "order_status", description: "Where an order is.", inputSchema: { type: "object" }, run: orderStatus },
    { name: "refund", inputSchema: { type: "object" }, run: () => { throw new Error("refunds are closed"); } },
    { type: "computer_toolset_20260801", run: click },
  ];

  const answer = await client.runTools({ question, birthDetails, model: "pro-ultra", tools }, { idempotencyKey });

  expect(answer.answer).toBe("Sent.");
  expect(orderStatus).toHaveBeenCalledTimes(1);
  expect(orderStatus.mock.calls[0][0]).toEqual({ order: "A-7" });
  expect(click.mock.calls[0][1].name).toBe("left_click");
  expect(requests).toHaveLength(2);
  const [first, second] = requests;
  expect(first.body).toMatchObject({ question, birthDetails, model: "pro-ultra" });
  expect(first.body.tools[0]).not.toHaveProperty("run");
  expect(first.body).not.toHaveProperty("toolTurnId");
  expect(second.body).toEqual({
    ...first.body,
    toolTurnId: "turn_first",
    toolResults: [
      { toolUseId: "call_1", content: { state: "भेजा", order: "A-7" } },
      { toolUseId: "call_2", content: "Error: refunds are closed", isError: true },
      { toolUseId: "call_3", content: "Error: Tool 'no_such_tool' not found", isError: true },
      { toolUseId: "call_4", content: "clicked" },
    ],
  });
  if (idempotencyKey) expect(first.key).toBe(idempotencyKey);
  expect(first.key).toBeTruthy();
  expect(second.key).toBeTruthy();
  expect(second.key).not.toBe(first.key);
});

test("maxIterations stops the loop and hands back the calls, not run", async () => {
  replies = [stopped("turn_1", call("call_1", "again")), stopped("turn_2", call("call_1", "again"))];
  const run = jest.fn(() => "once more");
  const tools = [{ name: "again", inputSchema: { type: "object" }, run }];

  const answer = await client.runTools({ question: "q", birthDetails, tools }, { maxIterations: 2 });

  expect(requests).toHaveLength(2);
  expect(run).toHaveBeenCalledTimes(1);
  expect(answer.toolTurnId).toBe("turn_2");
  expect(answer.toolUses).toHaveLength(1);
});

test("with no maxIterations the loop goes on until an answer asks for no tool", async () => {
  replies = [...Array.from({ length: 12 }, (_, i) => stopped(`turn_${i}`, call("call_1", "again"))), { response: "done" }];
  const run = jest.fn(() => "once more");

  const answer = await client.runTools({ question: "q", birthDetails, tools: [{ name: "again", run }] });

  expect(answer.answer).toBe("done");
  expect(run).toHaveBeenCalledTimes(12);
  expect(new Set(requests.map((request) => request.key)).size).toBe(13);
});

test("a toolset stops at its first failed action", async () => {
  replies = [
    stopped("turn_first",
      call("call_1", "left_click", {}, "computer"),
      call("call_2", "type", {}, "computer"),
      call("call_3", "navigate", {}, "browser"),
      call("call_4", "note")),
    { response: "done" },
  ];
  const run = jest.fn((input, made) => {
    if (made.name === "left_click") throw new Error("no such button");
    return "ok";
  });
  const tools = [
    { type: "computer_toolset_20260801", run },
    { type: "browser_toolset_20260801", run },
    { name: "note", run },
  ];

  await client.runTools({ question: "q", birthDetails, tools });

  expect(run.mock.calls.map(([, made]) => made.name)).toEqual(["left_click", "navigate", "note"]);
  expect(requests[1].body.toolResults).toEqual([
    { toolUseId: "call_1", content: "Error: no such button", isError: true },
    { toolUseId: "call_2", content: "Not executed: an earlier computer action in this turn failed.", isError: true },
    { toolUseId: "call_3", content: "ok" },
    { toolUseId: "call_4", content: "ok" },
  ]);
});
