const { Readable } = require("node:stream");
const sdk = require("../dist");

const { VedikaClient, InvalidInputError, encodeQuestionFile } = sdk;
const birthDetails = { datetime: "2000-01-01T00:00:00Z", latitude: 0, longitude: 0 };
const pdf = new TextEncoder().encode("%PDF-1.7");
const sentPdf = { type: "document", title: "reading.pdf", source: { type: "base64", media_type: "application/pdf", data: "JVBERi0xLjc=" } };
const card = { tool: "vedika_dasha", data: { current: "Saturn" } };
const file = { format: "excel", title: "Dasha", columns: ["Lord", "Years"], rows: [["शनि", 19], ["Mercury", 12.5]] };
const delta = { id: "call_1", name: "order_status", partialJson: '{"ord' };
const ask = { call_id: "c1", questions: [{ id: "1", header: "Topic", question: "Which one?", multi_select: false, options: [{ label: "Career" }, { label: "Marriage" }] }] };
const frame = (event, data) => `event: ${event}\ndata: ${JSON.stringify(data)}\n\n`;

function client(reply) {
  const made = new VedikaClient({ apiKey: "vk_test_local" });
  const post = jest.spyOn(made.client, "post").mockImplementation(async () => ({ data: reply(), headers: {} }));
  return { made, post };
}

describe.each([
  ["What does this reading say?"],
  ["is reading me kya likha h, btaiye"],
  ["इस रीडिंग में क्या लिखा है?"],
  ["இந்த அறிக்கை என்ன சொல்கிறது?"],
])("%s", (question) => {
  test("files, show and the end user's id go out on every route", async () => {
    const { made, post } = client(() => ({ response: "ok", inputTokens: 1 }));
    const query = {
      question,
      birthDetails,
      speed: "pro-ultra",
      attachments: [{ data: pdf, mediaType: "application/pdf", title: "reading.pdf" }, { data: question, mediaType: "text/plain" }],
      show: ["chart", "card", "file"],
      memoryUserId: "user_42",
    };
    const want = {
      question,
      attachments: [sentPdf, { type: "document", source: { type: "text", media_type: "text/plain", data: question } }],
      show: ["chart", "card", "file"],
      memoryUserId: "user_42",
    };
    await made.askQuestion(query);
    await made.countTokens(query);
    post.mockImplementation(async () => ({ data: Readable.from([Buffer.from(frame("completed", { response: "ok" }))]), headers: {} }));
    await (await made.streamQuestion(query)).finalAnswer();
    expect(post).toHaveBeenCalledTimes(3);
    for (const [, body] of post.mock.calls) expect(body).toMatchObject(want);
  });

  test("a stream gives the cards and says when the answer was limited", async () => {
    const body = frame("card", card) + frame("file", file) + frame("tool_use_delta", delta) + frame("answer_limited", { reason: "time" }) + frame("completed", { response: question });
    const { made } = client(() => Readable.from([Buffer.from(body)]));
    const seen = [];
    const answer = await (await made.streamQuestion({ question, birthDetails, speed: "pro-ultra", show: ["card", "file"] })).finalAnswer((event) => seen.push([event.type, event.data]));
    expect(answer).toMatchObject({ answer: question, cards: [card], files: [file], answerLimited: { reason: "time" } });
    expect(seen).toContainEqual(["tool_use_delta", delta]);
  });
});

test("askQuestion gives the cards, the limit and the model's question", async () => {
  const { made } = client(() => ({ response: "ok", cards: [card], files: [file], answerLimited: { reason: "length" }, askUser: ask }));
  expect(await made.askQuestion({ question: "q", birthDetails, speed: "pro-ultra" })).toMatchObject({
    answer: "ok", cards: [card], files: [file], answerLimited: { reason: "length" }, askUser: ask,
  });
});

test("a plain question sends none of the fields", async () => {
  const { made, post } = client(() => ({ response: "ok" }));
  await made.askQuestion({ question: "q", birthDetails });
  for (const field of ["attachments", "show", "memoryUserId"]) expect(post.mock.calls[0][1]).not.toHaveProperty(field);
});

test("a text file that is not UTF-8 is refused, not sent with letters lost", () => {
  expect(() => encodeQuestionFile({ data: new Uint8Array([0xff]), mediaType: "text/plain" })).toThrow("A text file must be UTF-8");
});

test("a file is base64 for a PDF and plain text for a text file", () => {
  expect(encodeQuestionFile({ data: "data:application/pdf;base64,JVBERi0xLjc=", mediaType: "application/pdf", title: "reading.pdf" })).toEqual(sentPdf);
  expect(encodeQuestionFile({ data: new TextEncoder().encode("शनि").buffer, mediaType: "text/csv" }).source).toEqual({ type: "text", media_type: "text/csv", data: "शनि" });
  expect(encodeQuestionFile(sentPdf)).toBe(sentPdf);
  // test-change-ok: the limit moved to the model API's own
  expect(sdk.AttachmentInputErrorCode.ATTACHMENT_INPUT_UNREADABLE).toBe("ATTACHMENT_INPUT_UNREADABLE");
});

test.each([
  ["no contents", [{ mediaType: "application/pdf" }]],
  ["no kind", [{ data: pdf }]],
  ["an empty file", [{ data: "", mediaType: "text/plain" }]],
  // test-change-ok: the limit moved to the model API's own
])("%s is refused before sending", async (_name, attachments) => {
  const { made, post } = client(() => ({ response: "ok" }));
  await expect(made.askQuestion({ question: "q", birthDetails, speed: "pro-ultra", attachments })).rejects.toThrow(InvalidInputError);
  expect(post).not.toHaveBeenCalled();
});

test("what is saved for an end user can be read, replaced and deleted", async () => {
  const made = new VedikaClient({ apiKey: "vk_test_local" });
  const saved = { memoryUserId: "a:b@c", text: "हिंदी में", updatedAt: "2026-12-22T10:00:00+00:00" };
  const request = jest.spyOn(made.client, "request").mockResolvedValue({ data: saved });
  expect(await made.getMemory("a:b@c")).toEqual(saved);
  await made.replaceMemory("a:b@c", "हिंदी में");
  await made.deleteMemory("a:b@c");
  await made.getConversation("conv_1");
  expect(request.mock.calls.map(([sent]) => [sent.method, sent.url, sent.data])).toEqual([
    ["GET", "/api/v1/memory/a:b@c", undefined],
    ["PUT", "/api/v1/memory/a:b@c", { text: "हिंदी में" }],
    ["DELETE", "/api/v1/memory/a:b@c", undefined],
    ["GET", "/api/v1/conversations/conv_1", undefined],
  ]);
  await expect(made.getMemory("a/b")).rejects.toThrow("memoryUserId");
});
