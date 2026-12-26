/**
 * Your own tools on a Pro Ultra question, and what a turn can give beside its
 * words: charts, drawings, cards and files. All of it needs `speed: 'pro-ultra'`.
 */

/** A tool your app runs. The model may call it while it answers. */
export interface AnswerTool {
  /** 1 to 128 letters, digits, `_` or `-`. Leave it out for a toolset of the model API. */
  name?: string;
  /**
   * Leave it out for your own tool. For a tool of the model API that your app
   * runs, its type: one that starts with `bash_`, `text_editor_`, `computer_`,
   * `browser_`, `memory_` or `wait_`, such as `computer_toolset_20260801`.
   */
  type?: string;
  /** What the tool does and when to call it. */
  description?: string;
  /** JSON Schema of the input, any schema the model API takes. */
  inputSchema?: Record<string, unknown>;
  /** Any other key the model API takes on a tool, such as `strict` or `display_width_px`. Sent as written. */
  [key: string]: any;
}

/** One call the model made to one of your tools. `input` is what the model wrote: check it before you use it. */
export interface AnswerToolUse {
  id: string;
  name: string;
  input: Record<string, unknown>;
  /** The toolset the call belongs to, such as `computer`; absent for every other tool. */
  toolsetName?: string;
}

/** What your tool returned for one call. */
export interface AnswerToolResult {
  /** The `id` of the call. */
  toolUseId: string;
  /** Text, content blocks, or any JSON value. */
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

/**
 * What your app can show beside an answer: `chart` (a drawn birth, transit or
 * dasha chart), `art` (a drawn planet or sign), `card` (the result of one
 * calculation), `file` (a sheet or a document, made only when the person asks for one),
 * `questions` (up to three next questions to tap, as `followUps`, in the answer's language).
 */
export type AnswerShow = 'chart' | 'art' | 'card' | 'file' | 'questions';

/** The result of one calculation, to draw as a card beside the answer. */
export interface AnswerCard {
  /** The calculation, such as `birth_chart`. */
  tool: string;
  data: Record<string, any>;
}

/**
 * The content of a file the person asked for. It is not a finished .xlsx or
 * .docx: your app builds the file and offers the download. The API stores nothing.
 */
export type AnswerFile =
  | { format: 'excel'; title: string; columns: string[]; rows: Array<Array<string | number>> }
  | { format: 'word'; title: string; /** Markdown. */ text: string };

/**
 * A piece of one tool call's input as it is written. The pieces of one `id` join
 * to that input as JSON text; the first piece is empty. Run calls only from
 * `tool_use`, which carries each call whole.
 */
export interface AnswerToolUseDelta {
  id: string;
  name: string;
  partialJson: string;
  /** Only on a client toolset's action. */
  toolsetName?: string;
}

/** The answer was written at a limit, so it may be less complete. */
export interface AnswerLimited {
  reason: 'steps' | 'time' | 'budget' | 'length' | 'step_failed';
}

/** A picture the turn drew: a chart, or a planet or sign (`art`). */
export interface AnswerChart {
  type: 'natal' | 'transit' | 'dasha' | 'art';
  title: string;
  /** What the picture shows, in words. */
  alt: string;
  mimeType: string;
  /** The picture as a data URL: use it as an image source. */
  dataUrl: string;
  style?: string;
  division?: number;
}

/** The fields of a question for your own tools and for what your app can show. */
export interface AnswerToolFields {
  /**
   * What your app can show beside the answer. The model makes one only when you
   * name it here and it helps the answer. Leave it out and the answer is words
   * only. Needs `speed: 'pro-ultra'`.
   */
  show?: AnswerShow[];
  /** Tools of your own. Needs `speed: 'pro-ultra'`. */
  tools?: AnswerTool[];
  /** Which tool the model may or must call, in the model API's own shape, such as `{ type: 'auto' }`. */
  toolChoice?: Record<string, unknown>;
  /** Goes on with a turn that stopped on your tools: send the same question again with it. */
  toolTurnId?: string;
  /** One result for each call of that turn. */
  toolResults?: AnswerToolResult[];
}

/** What an answer can hold beside its words. */
export interface AnswerToolExtras extends Partial<AnswerToolCalls> {
  /** The pictures this turn drew, when the question set `show`. */
  charts?: AnswerChart[];
  /** The cards this turn chose to show, when the question set `show`. */
  cards?: AnswerCard[];
  /** The files this turn made, when `show` held `file`. */
  files?: AnswerFile[];
  /** Set when the answer was written at a limit. */
  answerLimited?: AnswerLimited;
}

/** The fields that are set, as wire fields. The API checks them. */
export function answerToolFields(query: AnswerToolFields): AnswerToolFields {
  return {
    ...(query.show?.length && { show: query.show }),
    ...(query.tools?.length && { tools: query.tools }),
    ...(query.toolTurnId && { toolTurnId: query.toolTurnId }),
    ...(query.toolResults && { toolResults: query.toolResults }),
  };
}
