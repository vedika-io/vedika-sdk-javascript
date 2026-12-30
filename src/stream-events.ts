/**
 * Typed events for the Vedika answer stream (`POST /api/v1/astrology/query/stream`).
 *
 * The stream names every frame. `ask_user` is the model asking the person a
 * question: show it, then send the pick as the next question on the same
 * `conversationId` (there is no resume token). `tool_use` is the model calling
 * your own tools: run them and ask again with the results.
 */
import { SseEvent } from './sse';
import { NetworkError, VedikaAPIError } from './exceptions';
import { bodyChunks } from './stream-body';
import { AnswerCard, AnswerChart, AnswerFile, AnswerLimited, AnswerToolCalls, AnswerToolUseDelta } from './agent-tools';
import type { AnswerWebSearch } from './types';

/** One option of an `ask_user` question. */
export interface AskOption {
  /** Also the text to send back when picked. */
  label: string;
  description?: string;
  /** The model suggests this option. */
  recommended?: boolean;
  /** Up to 600 characters. */
  preview?: string;
}

/** One question of an ask: up to 4 options, none when the person types the answer. */
export interface AskQuestion {
  id: string;
  /** A very short title, a word or two. */
  header: string;
  question: string;
  multi_select?: boolean;
  options: AskOption[];
}

/** The model's question to the user: 1 to 4 questions. */
export interface AskUser {
  call_id: string;
  questions: AskQuestion[];
}

/** The `completed` event: the whole answer and the conversation it belongs to. */
export interface CompletedEvent {
  success?: boolean;
  /** The full answer text. Questions of an `ask_user` are appended as plain lines. */
  response: string;
  /** Pass this back on the next question to continue the conversation. */
  conversationId?: string | null;
  metadata?: Record<string, any>;
  followUps?: string[];
  [key: string]: any;
}

/** A piece of work behind the answer, as it starts and ends. */
export interface AnswerStep {
  /** What is being worked out, such as `birth_chart`. */
  tool: string;
  /** How many items the step covers. */
  count: number;
  status: 'started' | 'completed' | 'failed';
}

/** A frame of the answer stream. Unknown frames arrive as `unknown`, never as an error. */
export type StreamEvent = StreamFrame & {
  /**
   * What to print for this event, when there is something: the next piece of the answer with the
   * space or line break in front of it, or the whole answer when it came in one piece. Printing the
   * `text` of every event prints the answer.
   */
  text?: string;
};

type StreamFrame =
  | { type: 'started'; data: { status?: string; [key: string]: any } }
  | { type: 'step'; data: AnswerStep }
  | { type: 'stage_started'; data: { stage: string; data?: any; [key: string]: any } }
  | { type: 'stage_completed'; data: { stage: string; data?: any; [key: string]: any } }
  | { type: 'progress'; data: { status?: string; [key: string]: any } }
  /** Support text to show the reader at once and keep on screen, in `metadata.safety.supportCard`. */
  | { type: 'safety'; data: { metadata?: { safety?: { supportCard?: string; [key: string]: any } } } }
  /** With `thinkingSummary`: the reasoning so far. Each one replaces the one before; it is not part of the answer. */
  | { type: 'thinking_progress'; data: { text: string } }
  | { type: 'clause'; data: { text: string; /** The separator in front, sent when it is not one space. */ gap?: string } }
  /** With `thinkingSummary`: a short note on the reasoning. It is not part of the answer. */
  | { type: 'thinking_summary'; data: { text: string } }
  /** With `show`: a picture the turn drew. */
  | { type: 'chart'; data: AnswerChart }
  /** With `show`: the result of one calculation, to draw beside the answer. */
  | { type: 'card'; data: AnswerCard }
  | { type: 'file'; data: AnswerFile }
  /** The answer was written at a limit, so it may be less complete. */
  | { type: 'answer_limited'; data: AnswerLimited }
  | { type: 'ask_user'; data: AskUser }
  | { type: 'tool_use_delta'; data: AnswerToolUseDelta }
  | { type: 'tool_use'; data: AnswerToolCalls }
  | { type: 'completed'; data: CompletedEvent }
  | { type: 'billing_completed'; data: Record<string, any> }
  | { type: 'billing_error'; data: Record<string, any> }
  /** With `webSearch`: the pages the answer cites and what the searches cost. */
  | { type: 'web_search'; data: AnswerWebSearch }
  | { type: 'data_sources'; data: any }
  | { type: 'error'; data: Record<string, any> }
  | { type: 'unknown'; event: string; data: any };

/** Rate-limit headers of the response that opened the stream. */
export interface RateLimitInfo {
  limit?: number;
  remaining?: number;
  /** Seconds or epoch, exactly as the server sent it. */
  reset?: number;
  policy?: string;
}

/** What a finished stream amounts to. */
export interface FinalAnswer {
  /** The answer text (the `completed` response, or the clauses so far when there is no `completed`). */
  answer: string;
  conversationId?: string;
  /** Set when the model asked the user a question instead of finishing. */
  askUser?: AskUser;
  /** Set when the model called your tools instead of finishing. */
  toolCalls?: AnswerToolCalls;
  /** With `show`: the pictures the turn drew. */
  charts?: AnswerChart[];
  /** With `show`: the cards the turn chose to show. */
  cards?: AnswerCard[];
  /** The finished files the turn made, whatever `show` says. */
  files?: AnswerFile[];
  /** Set when the answer was written at a limit. */
  answerLimited?: AnswerLimited;
  /** With `webSearch`: the pages the answer cites and what the searches cost. */
  webSearch?: AnswerWebSearch;
  /** With `thinkingSummary`: a short note on how the model reasoned, when the turn had one. */
  thinkingSummary?: string;
  completed?: CompletedEvent;
  billing?: Record<string, any>;
  requestId?: string;
}

const KNOWN = new Set([
  'started', 'step', 'stage_started', 'stage_completed', 'progress', 'safety', 'thinking_progress',
  'clause', 'thinking_summary', 'chart', 'card', 'file', 'answer_limited', 'tool_use_delta', 'tool_use', 'ask_user',
  'completed', 'billing_completed', 'billing_error', 'web_search', 'data_sources', 'error',
]);

/** Turn one SSE frame into a typed event. A frame that is not JSON is `unknown` with the raw text. */
export function parseStreamEvent(frame: SseEvent): StreamEvent {
  let data: any = frame.data;
  try {
    data = JSON.parse(frame.data);
  } catch {
    return { type: 'unknown', event: frame.event, data: frame.data };
  }
  if (!KNOWN.has(frame.event)) return { type: 'unknown', event: frame.event, data };
  if (frame.event === 'ask_user' && !isAskUser(data)) {
    return { type: 'unknown', event: frame.event, data };
  }
  if (frame.event === 'tool_use' && !Array.isArray(data?.toolUses)) {
    return { type: 'unknown', event: frame.event, data };
  }
  return { type: frame.event, data } as StreamEvent;
}

function isAskUser(value: any): value is AskUser {
  return !!value && typeof value === 'object' && Array.isArray(value.questions) &&
    value.questions.every((q: any) => q && typeof q === 'object' && Array.isArray(q.options));
}

function numberHeader(headers: any, name: string): number | undefined {
  const raw = headers?.[name];
  const n = raw === undefined ? NaN : Number(raw);
  return Number.isFinite(n) ? n : undefined;
}

/** Pull the request id and rate-limit headers off an axios header bag. */
export function readResponseMeta(headers: any): { requestId?: string; rateLimit?: RateLimitInfo } {
  const requestId = typeof headers?.['x-request-id'] === 'string' ? headers['x-request-id'] : undefined;
  const rateLimit: RateLimitInfo = {};
  const limit = numberHeader(headers, 'x-ratelimit-limit');
  const remaining = numberHeader(headers, 'x-ratelimit-remaining');
  const reset = numberHeader(headers, 'x-ratelimit-reset');
  if (limit !== undefined) rateLimit.limit = limit;
  if (remaining !== undefined) rateLimit.remaining = remaining;
  if (reset !== undefined) rateLimit.reset = reset;
  if (typeof headers?.['x-ratelimit-policy'] === 'string') rateLimit.policy = headers['x-ratelimit-policy'];
  return {
    ...(requestId !== undefined && { requestId }),
    ...(Object.keys(rateLimit).length > 0 && { rateLimit }),
  };
}


/**
 * Pass the chunks of a response stream through. Any failure while reading
 * becomes a fresh typed error that holds no request, headers or body: the raw
 * transport error carries the API key (request headers) and the question and
 * birth details (request body), so it is never rethrown.
 */
export async function* guardChunks(body: unknown, signal?: AbortSignal): AsyncGenerator<Uint8Array | string> {
  try {
    yield* bodyChunks(body);
  } catch (error: any) {
    if (error instanceof VedikaAPIError) throw error;
    const cancelled = signal?.aborted === true || error?.code === 'ERR_CANCELED' || error?.name === 'CanceledError';
    throw new NetworkError(cancelled ? 'The request was cancelled.' : 'The connection dropped before the stream finished.');
  }
}

/**
 * An open answer stream: iterate it for typed events, or call
 * {@link QuestionStream.finalAnswer} to read it to the end.
 */
export class QuestionStream implements AsyncIterable<StreamEvent> {
  /** The server's `x-request-id` for this call; quote it to support. */
  readonly requestId?: string;
  /** The rate-limit headers of this call, when the server sent them. */
  readonly rateLimit?: RateLimitInfo;
  /** Known once the `completed` event has been read. */
  conversationId?: string;
  private readonly source: AsyncIterable<SseEvent>;
  private used = false;
  private clauses: string[] = [];
  private completed?: CompletedEvent;
  private ask?: AskUser;
  private calls?: AnswerToolCalls;
  private charts: AnswerChart[] = [];
  private cards: AnswerCard[] = [];
  private files: AnswerFile[] = [];
  private limited?: AnswerLimited;
  private webSearch?: AnswerWebSearch;
  private thinkingSummary?: string;
  private billing?: Record<string, any>;

  constructor(source: AsyncIterable<SseEvent>, meta: { requestId?: string; rateLimit?: RateLimitInfo } = {}) {
    this.source = source;
    if (meta.requestId !== undefined) this.requestId = meta.requestId;
    if (meta.rateLimit !== undefined) this.rateLimit = meta.rateLimit;
  }

  async *[Symbol.asyncIterator](): AsyncGenerator<StreamEvent> {
    if (this.used) throw new Error('A QuestionStream can be read once');
    this.used = true;
    for await (const frame of this.source) {
      const event = parseStreamEvent(frame);
      this.note(event);
      yield event;
    }
  }

  private note(event: StreamEvent): void {
    if (event.type === 'clause' && typeof event.data?.text === 'string') {
      // The API names the separator only when it is not one space.
      const gap = event.data.gap ?? (this.clauses.length > 0 ? ' ' : '');
      event.text = gap + event.data.text;
      this.clauses.push(event.text);
    } else if (event.type === 'ask_user') this.ask = event.data;
    else if (event.type === 'tool_use') this.calls = event.data;
    else if (event.type === 'chart') this.charts.push(event.data);
    else if (event.type === 'card') this.cards.push(event.data);
    else if (event.type === 'file') this.files.push(event.data);
    else if (event.type === 'answer_limited') this.limited = event.data;
    else if (event.type === 'web_search') this.webSearch = event.data;
    else if (event.type === 'thinking_summary') this.thinkingSummary = event.data?.text;
    else if (event.type === 'billing_completed') this.billing = event.data;
    else if (event.type === 'completed') {
      this.completed = event.data;
      // A short answer comes whole, with no clause before it.
      if (this.clauses.length === 0 && typeof event.data?.response === 'string') event.text = event.data.response;
      if (typeof event.data?.conversationId === 'string') this.conversationId = event.data.conversationId;
    }
  }

  private stamp(error: VedikaAPIError): void {
    if (this.requestId !== undefined) error.requestId = this.requestId;
    if (this.rateLimit !== undefined) error.rateLimit = this.rateLimit;
  }

  /**
   * Read the stream to the end and return the answer. Throws
   * {@link VedikaAPIError} when the server sent an `error` event, or a
   * `billing_error` event, which takes the answer back.
   *
   * @param onEvent - called with every event as it arrives, so a screen can
   * show the answer growing while this call checks how the stream ended
   */
  async finalAnswer(onEvent?: (event: StreamEvent) => void): Promise<FinalAnswer> {
    for await (const event of this) {
      onEvent?.(event);
      if (event.type === 'error' || event.type === 'billing_error') {
        const sent = event.data ?? {};
        const d: Record<string, any> = sent.error !== null && typeof sent.error === 'object' ? { ...sent, ...sent.error, error: undefined } : sent;
        const message = typeof d.message === 'string' ? d.message : typeof d.error === 'string' ? d.error : 'The stream ended with an error';
        // The server names the HTTP status it would have sent `statusCode`.
        const refused = event.type === 'billing_error' ? (d.code === 'INSUFFICIENT_BALANCE' ? 402 : 500) : undefined;
        const status = typeof d.statusCode === 'number' ? d.statusCode : typeof d.status === 'number' ? d.status : refused;
        const error = new VedikaAPIError(message, status, {
          ...(typeof d.code === 'string' && { code: d.code }),
          body: sent,
        });
        this.stamp(error);
        throw error;
      }
    }
    if (this.completed === undefined) {
      // A clean close with no `completed` is a cut stream, not an answer: the call may have been charged.
      const error = new NetworkError('The stream ended before the answer was complete.');
      this.stamp(error);
      (error as any).partialAnswer = this.clauses.join('');
      throw error;
    }
    return {
      answer: typeof this.completed?.response === 'string' ? this.completed.response : this.clauses.join(''),
      ...(this.conversationId !== undefined && { conversationId: this.conversationId }),
      ...(this.ask !== undefined && { askUser: this.ask }),
      ...(this.calls !== undefined && { toolCalls: this.calls }),
      ...(this.charts.length > 0 && { charts: this.charts }),
      ...(this.cards.length > 0 && { cards: this.cards }),
      ...(this.files.length > 0 && { files: this.files }),
      ...(this.limited !== undefined && { answerLimited: this.limited }),
      ...(this.webSearch !== undefined && { webSearch: this.webSearch }),
      ...(this.thinkingSummary !== undefined && { thinkingSummary: this.thinkingSummary }),
      ...(this.completed !== undefined && { completed: this.completed }),
      ...(this.billing !== undefined && { billing: this.billing }),
      ...(this.requestId !== undefined && { requestId: this.requestId }),
    };
  }
}

/** The text to send back as the next question for an ask: the picked labels, joined. */
export function askUserReplyText(picks: string | string[]): string {
  const list = Array.isArray(picks) ? picks : [picks];
  const labels = list.map((p) => p.trim()).filter(Boolean);
  if (labels.length === 0) throw new Error('Pick at least one option label');
  return labels.join(', ');
}
