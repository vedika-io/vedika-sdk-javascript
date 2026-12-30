const http = require("node:http");
const sdk = require("../dist");

const { VedikaClient, VedikaAPIError } = sdk;
const birthDetails = { datetime: "2000-01-01T00:00:00Z", latitude: 0, longitude: 0 };
const container = { skills: [{ type: "custom", skill_id: "pdf", version: "latest" }], id: "cont_1" };
const bytes = Buffer.from([0x25, 0x50, 0x00, 0xff, 0xfe, 0x20]);

let server;
let baseUrl;
let seen;
beforeAll((done) => {
  server = http.createServer((req, res) => {
    const parts = [];
    req.on("data", (part) => parts.push(part));
    req.on("end", () => {
      const sent = parts.length ? JSON.parse(Buffer.concat(parts)) : undefined;
      seen.push({ url: req.url, key: req.headers.authorization, sent });
      if (req.url.includes("missing")) {
        res.writeHead(404, { "content-type": "application/json" });
        res.end('{"error":"No such file","code":"NOT_FOUND"}');
      } else if (req.method === "GET") {
        res.writeHead(200, { "content-type": "application/pdf" });
        res.end(bytes);
      } else if (req.url.endsWith("/stream")) {
        res.writeHead(200, { "content-type": "text/event-stream" });
        res.end('event: completed\ndata: {"response":"ok"}\n\n');
      } else {
        res.writeHead(200, { "content-type": "application/json" });
        res.end('{"response":"ok"}');
      }
    });
  });
  server.listen(0, "127.0.0.1", () => {
    baseUrl = `http://127.0.0.1:${server.address().port}`;
    done();
  });
});
afterAll((done) => {
  server.close(done);
});
beforeEach(() => {
  seen = [];
});

const make = () => new VedikaClient({ apiKey: "vk_test_local", baseUrl });

test.each([
  "Make my chart a PDF",
  "meri kundli ka pdf bna do, btaiye",
  "मेरी कुंडली की PDF बना दीजिए",
  "என் ஜாதகத்தை PDF ஆக்குங்கள்",
])("the container is sent as written: %s", async (question) => {
  for (const sent of [container, "cont_abc123"]) {
    seen = [];
    await make().askQuestion({ question, birthDetails, container: sent });
    await (await make().streamQuestion({ question, birthDetails, container: sent })).finalAnswer();
    expect(seen.map((request) => request.sent.container)).toEqual([sent, sent]);
  }
});

test("a file comes back byte for byte", async () => {
  const file = await make().downloadFile("file_a b?");
  expect(Buffer.from(file)).toEqual(bytes);
  expect(seen).toEqual([{ url: "/v1/files/file_a%20b%3F/content", key: "Bearer vk_test_local", sent: undefined }]);
});

test("a missing file raises the kit's error", async () => {
  const error = await make().downloadFile("missing").catch((e) => e);
  expect(error).toBeInstanceOf(VedikaAPIError);
  expect(error.statusCode).toBe(404);
});

test("the types of a file and of a chat pass are the ones the API sends", () => {
  const result = require("node:child_process").spawnSync(
    process.execPath,
    [require.resolve("typescript/bin/tsc"), "--strict", "--noEmit", "--skipLibCheck", "--target", "ES2020", "--module", "commonjs", "--moduleResolution", "node", require("node:path").join(__dirname, "type-fixtures/answer-files.ts")],
    { encoding: "utf8" },
  );
  expect(result.stdout + result.stderr).toBe("");
  expect(result.status).toBe(0);
}, 60000);
