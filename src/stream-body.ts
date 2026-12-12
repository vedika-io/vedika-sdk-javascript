/**
 * Reading a streamed response outside Node.
 *
 * axios gives a Node stream in Node, a `ReadableStream` from its `fetch`
 * adapter in a browser, and the whole text from `XMLHttpRequest` (React
 * Native, and browsers too old to stream). All three are read the same way here.
 */
import { NetworkError } from './exceptions';

/** The chunks of a response body, whatever shape the runtime handed back. */
export async function* bodyChunks(body: any): AsyncGenerator<Uint8Array | string> {
  if (typeof body === 'string') {
    yield body;
    return;
  }
  if (body && typeof body[Symbol.asyncIterator] === 'function') {
    yield* body;
    return;
  }
  if (body && typeof body.getReader === 'function') {
    const reader = body.getReader();
    let done = false;
    try {
      while (!done) {
        const next = await reader.read();
        done = next.done === true;
        if (!done) yield next.value;
      }
    } finally {
      // Leaving early (a break, a thrown handler) must close the connection too.
      if (!done) await reader.cancel().catch(() => undefined);
    }
    return;
  }
  throw new NetworkError('This runtime returned no readable response body.');
}

/**
 * Browsers cannot stream through `XMLHttpRequest`, so ask axios for `fetch`
 * there. Node keeps its own transport, and a runtime whose `fetch` has no
 * response stream (React Native) keeps `XMLHttpRequest`.
 */
export function streamAdapter(): { adapter?: 'fetch' } {
  const g: any = globalThis as any;
  if (g.process?.versions?.node) return {};
  const streams = typeof g.ReadableStream === 'function' && typeof g.Response === 'function' && 'body' in g.Response.prototype;
  return streams ? { adapter: 'fetch' } : {};
}
