/**
 * Agent mode: your own tools on a Pro Ultra question, and the charts a turn draws.
 *
 * Agent mode is a preview. Vedika switches it on per API key; on any other key
 * the API ignores the request fields below and never sends the answer fields.
 */

/** A tool your app runs. The model may call it while it answers. */
export interface AnswerTool {
  /** 1 to 64 letters, digits, `_` or `-`; not the name of a Vedika tool. */
  name: string;
  /** What the tool does and when to call it, up to 1,024 characters. */
  description: string;
  /** JSON Schema of the input: type `object`, every object with `additionalProperties: false`. */
  inputSchema: Record<string, unknown>;
}

/** One call the model made to one of your tools. `input` matches its `inputSchema`. */
export interface AnswerToolUse {
  id: string;
  name: string;
  input: Record<string, unknown>;
}

/** What your tool returned for one call. */
export interface AnswerToolResult {
  /** The `id` of the call. */
  toolUseId: string;
  /** Text, or any JSON value; up to 12,000 characters. */
  content: unknown;
  /** The tool failed; `content` says why. */
  isError?: boolean;
}

/** The calls a turn stopped on: run them and send the results back within the hour. */
export interface AnswerToolCalls {
  stopReason: 'tool_use';
  toolTurnId: string;
  toolUses: AnswerToolUse[];
}

/** A chart the turn drew. */
export interface AnswerChart {
  type: 'natal' | 'transit' | 'dasha';
  title: string;
  /** What the picture shows, in words. */
  alt: string;
  mimeType: string;
  /** The picture as a data URL: use it as an image source. */
  dataUrl: string;
  style?: string;
  division?: number;
}

/** The agent-mode fields of a question. */
export interface AnswerToolFields {
  /** Up to 16 tools of your own. Needs `speed: 'pro-ultra'`. */
  tools?: AnswerTool[];
  /** Goes on with a turn that stopped on your tools: send the same question again with it. */
  toolTurnId?: string;
  /** One result for each call of that turn. */
  toolResults?: AnswerToolResult[];
}

/** The agent-mode fields of an answer. */
export interface AnswerToolExtras extends Partial<AnswerToolCalls> {
  /** The charts this turn drew, at most three. */
  charts?: AnswerChart[];
}

/** The agent-mode fields that are set, as wire fields. The API checks them. */
export function answerToolFields(query: AnswerToolFields): AnswerToolFields {
  return {
    ...(query.tools?.length && { tools: query.tools }),
    ...(query.toolTurnId && { toolTurnId: query.toolTurnId }),
    ...(query.toolResults && { toolResults: query.toolResults }),
  };
}
