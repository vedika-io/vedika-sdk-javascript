/** Internal SSE framing; the public API continues to yield event data strings.
 * https://html.spec.whatwg.org/multipage/server-sent-events.html#event-stream-interpretation
 */
async function* eventLines(
  chunks: AsyncIterable<Uint8Array | string>,
): AsyncGenerator<string> {
  // Streaming decoding preserves code points split between network chunks,
  // strips one leading BOM, and replaces malformed UTF-8 per the SSE spec.
  // Made on first use: a runtime that hands back text (React Native) may have none.
  let decoder: InstanceType<typeof TextDecoder> | undefined;
  let parts: string[] = [];
  let afterCR = false;

  function* lines(text: string): Generator<string> {
    let start = 0;
    for (let i = 0; i < text.length; i++) {
      const char = text[i];
      if (afterCR) {
        afterCR = false;
        if (char === "\n") {
          start = i + 1;
          continue;
        }
      }
      if (char === "\r" || char === "\n") {
        parts.push(text.slice(start, i));
        const line = parts.join("");
        parts = [];
        start = i + 1;
        afterCR = char === "\r";
        yield line;
      }
    }
    if (start < text.length) parts.push(text.slice(start));
  }

  for await (const chunk of chunks) {
    if (typeof chunk === "string") {
      yield* lines(chunk.charCodeAt(0) === 0xfeff ? chunk.slice(1) : chunk);
    } else {
      decoder ??= new TextDecoder("utf-8");
      yield* lines(decoder.decode(chunk, { stream: true }));
    }
  }
  if (decoder) yield* lines(decoder.decode());
  // An unterminated line at EOF does not complete an event.
}

export async function* sseData(
  chunks: AsyncIterable<Uint8Array | string>,
): AsyncGenerator<string> {
  let data: string[] = [];
  for await (const line of eventLines(chunks)) {
    if (line === "") {
      if (data.length) {
        const value = data.join("\n");
        data = [];
        yield value;
      }
      continue;
    }
    const colon = line.indexOf(":");
    const field = colon < 0 ? line : line.slice(0, colon);
    if (field !== "data") continue;
    let value = colon < 0 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    data.push(value);
  }
  // Dispatch requires a blank line, including for the last event.
}

/** One complete server-sent event: its `event:` name (default `message`), `data` and `id`. */
export interface SseEvent {
  event: string;
  data: string;
  id?: string;
}

/**
 * Like {@link sseData} but keeps the `event:` name. The Vedika stream names
 * every frame (`started`, `clause`, `ask_user`, `completed`, ...), and a
 * reader that drops the name cannot tell an answer from a question.
 */
export async function* sseEvents(
  chunks: AsyncIterable<Uint8Array | string>,
): AsyncGenerator<SseEvent> {
  let data: string[] = [];
  let event = "";
  let id: string | undefined;
  for await (const line of eventLines(chunks)) {
    if (line === "") {
      if (data.length) {
        const out: SseEvent = { event: event || "message", data: data.join("\n") };
        if (id !== undefined) out.id = id;
        yield out;
      }
      data = [];
      event = "";
      id = undefined;
      continue;
    }
    const colon = line.indexOf(":");
    const field = colon < 0 ? line : line.slice(0, colon);
    let value = colon < 0 ? "" : line.slice(colon + 1);
    if (value.startsWith(" ")) value = value.slice(1);
    if (field === "data") data.push(value);
    else if (field === "event") event = value;
    else if (field === "id") id = value;
  }
  // Dispatch requires a blank line, including for the last event.
}
