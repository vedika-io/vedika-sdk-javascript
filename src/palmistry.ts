/**
 * Palm reading: request and response types, error codes and the helpers that
 * prepare a photo and decode a PDF report. The calls themselves are on
 * `client.palmistry`.
 */

import { InvalidInputError, VedikaAPIError } from './exceptions';

/** What a call was charged. The fields the API sends; others may follow. */
export interface PalmBilling {
  charged?: number;
  currency?: string;
  balanceBefore?: number;
  balanceAfter?: number;
  category?: string;
  endpoint?: string;
  [field: string]: unknown;
}

/**
 * The response as the API sent it, before the SDK unwrapped `data`. Each palm result carries it
 * on a non-enumerable `__envelope` property (so `JSON.stringify` and `console.log` skip it):
 * read the charge from `result.__envelope?.billing`.
 */
export interface PalmEnvelope {
  success?: boolean;
  data?: unknown;
  billing?: PalmBilling;
  meta?: Record<string, unknown>;
  [field: string]: unknown;
}

/** Fields every palm call result carries. */
export interface PalmResult {
  /** The original response wrapper, with `billing` and `meta`. Not enumerable. */
  __envelope?: PalmEnvelope;
}

/** The hand a photo shows. */
export type PalmHand = 'left' | 'right';

/**
 * A palm photo. Pass one of:
 * - a `Buffer` or `Uint8Array` / `ArrayBuffer` holding the image file;
 * - a string: the path of an image file (Node only), or a `data:image/...;base64,` URI;
 * - `{ base64 }`: a base64 string you already have (a data URI is fine too).
 *
 * JPEG, PNG, WebP and GIF are accepted, up to 5 MB per photo.
 */
export type PalmImage = Uint8Array | ArrayBuffer | string | { base64: string };

/** One photo of a two-hand reading. */
export interface PalmHandPhoto {
  image: PalmImage;
  hand: PalmHand;
}

/**
 * Request for `client.palmistry.read`. Send `image` (one photo) or `images`
 * (one or two photos), never both. Two photos must name both hands.
 */
export interface PalmReadRequest {
  /** One photo of one palm. */
  image?: PalmImage;
  /** Which hand `image` shows. */
  hand?: PalmHand;
  /** One or two photos, each with its hand. Two photos read both hands together. */
  images?: PalmHandPhoto[];
  /** Which hand the person writes with (default `right`). Used with two photos. */
  dominantHand?: PalmHand;
  /** Reading language: any palm language code, for example `en`, `hi`, `ta` or `hinglish`. Default `en`. */
  language?: PalmLanguage | string;
  /** Also trace the lines on the photo and return the picture. One photo only. */
  overlay?: boolean;
  /** `deep` is a closer, longer reading at its own price. It can take up to 110 seconds. Default `standard`. */
  depth?: 'standard' | 'deep';
  /** What the person wants to know, 3 to 500 characters. With `depth: 'deep'` the reading answers it in `answer`. */
  question?: string;
  /** The birth details of the person who asks. The `question` is then answered from the palm and their birth chart. */
  birthDetails?: PalmBirthDetails;
}

/** Birth details for a chart beside the palm. */
export interface PalmBirthDetails {
  /** Birth date and time with the birth time, for example `1990-05-15T10:30:00`. */
  datetime: string;
  latitude: number;
  longitude: number;
  /** UTC offset such as `+05:30`, or an IANA zone. */
  timezone?: string;
}

/** Options every palm call accepts. */
export interface PalmCallOptions {
  /**
   * Timeout in milliseconds for this call. Palm calls can run for minutes, so
   * the default is 180000 (or your client `timeout`, if that is longer).
   */
  timeout?: number;
  /**
   * A caller-retained retry key. When you leave it out, the client creates one
   * per call and reuses it on every automatic retry, so a lost response never
   * charges twice. Pass your own to retry from a new process.
   */
  idempotencyKey?: string;
}

/** A line, mount or finger the reading looked at. */
export interface PalmFeature {
  key: string;
  name: string;
  meaning?: string;
  interpretation?: string;
  location?: string;
  planet?: string;
  aspect?: string;
  aspects?: string[];
  confidence?: number;
  observed?: Record<string, unknown>;
  [field: string]: unknown;
}

/** The written reading. */
export interface PalmReadingText {
  overview: string;
  handType?: string;
  lines?: Array<{ line: string; seen?: string; means?: string; guidance?: string }>;
  mounts?: string;
  fingersAndThumb?: string;
  love?: string;
  careerAndMoney?: string;
  health?: string;
  timing?: string;
  strengths?: string[];
  cautions?: string[];
  takeaways?: string[];
  [field: string]: unknown;
}

/** Your photo with the measured lines drawn on it (`overlay: true`). No extra cost. */
export interface PalmOverlay {
  /** Base64 of the picture. */
  data: string;
  mediaType: string;
  width: number;
  height: number;
  lines: string[];
  /** Always empty: every line in the picture was measured. */
  dashed?: string[];
  /** Lines the reading speaks of that could not be measured, each with the reason (in the request language). */
  notDrawn?: Array<{ line: string; reason: string }>;
  /** Fixed (0.2). */
  minConfidence?: number;
  /** Fixed (0.6). */
  solidConfidence?: number;
  /** Always true: the picture is a guide, and a line can sit a little off the crease. */
  approximate?: boolean;
  /** Short note saying so, in the request language. */
  note?: string;
}

/**
 * One palm reading. Keep `readingId`: it is how you ask about, compare,
 * download or delete this reading later. Readings are kept for 30 days.
 */
export interface PalmReading extends PalmResult {
  /** `palm_` followed by 26 characters. Absent only on a two-hand reading's inner `hands`. */
  readingId: string;
  hand: PalmHand | string;
  handDetected?: string;
  observedHand?: string;
  requestedHand?: string;
  handNote?: string | null;
  handRole?: { role: string; dominantHand?: string; meaning?: string };
  handShape?: { name: string; element?: string; personality?: string; characteristics?: string[] };
  imageQuality?: string;
  language?: string;
  summary?: string;
  reading: PalmReadingText;
  lines: PalmFeature[];
  mounts: PalmFeature[];
  fingers: PalmFeature[];
  minorLines?: PalmFeature[];
  marks?: Array<Record<string, unknown>>;
  /** Tips for a better photo, when this one was only just usable. */
  retakeTips?: string[];
  linePaths?: Record<string, { confidence: number; drawn: boolean; style?: 'solid' | 'dashed' | null; reason?: string | null; traced: boolean; points: number[][] }>;
  /** Present when you sent `overlay: true`. */
  overlay?: PalmOverlay;
  overlayNote?: string;
  /** Which reading this is, and which one was charged. */
  depth?: 'standard' | 'deep';
  /** The answer to the `question` you sent. `null` when no answer could be written. */
  answer?: string | null;
  /** What `answer` rests on. */
  basedOn?: Array<{ key: string; name: string; kind: string; visible: boolean }>;
  /** The birth chart `answer` used, when you sent `birthDetails`. */
  chart?: PalmWithChart['chart'];
  /** The running periods of that chart. */
  timing?: PalmWithChart['timing'];
  /** Two-hand reading: each hand's own reading. */
  hands?: { left?: PalmReading; right?: PalmReading };
  /** Two-hand reading: how the two hands differ. */
  comparison?: Record<string, unknown>;
  disclaimer: string;
  [field: string]: unknown;
}

/** A message of an earlier question and answer. */
export interface PalmHistoryMessage {
  role: 'user' | 'assistant';
  content: string;
}

/** Languages every palm route writes in: `en`, the 29 other /v2 languages and `hinglish`. */
export type PalmLanguage = 'en' | 'hi' | 'hinglish' | 'bn' | 'te' | 'ta' | 'gu' | 'kn' | 'ml' | 'mr' | 'pa' | 'od' | 'as' | 'ne' | 'si' | 'ur' | 'sa' | 'fa' | 'es' | 'fr' | 'de' | 'pt' | 'ru' | 'ja' | 'ko' | 'zh' | 'ar' | 'th' | 'vi' | 'id' | 'ms';

/** Languages the follow-up question route answers in: the same codes, plus the spellings `hi-Latn` (Hinglish) and `or` (Odia). */
export type PalmAskLanguage = PalmLanguage | 'hi-Latn' | 'or';

/** Request for `client.palmistry.ask`. */
export interface PalmAskRequest {
  readingId: string;
  /** 3 to 500 characters. */
  question: string;
  /** Any palm language code (`hinglish` is Hindi in Roman letters; `hi-Latn` is the same). Detected from the question when omitted. */
  language?: PalmAskLanguage | string;
  /** Earlier turns of this conversation, oldest first. All of them are read; at most 50. */
  history?: PalmHistoryMessage[];
}

/** Answer to a follow-up question. */
export interface PalmAnswer extends PalmResult {
  readingId: string;
  /** `answered`, `not_shown` (the palm does not show it) or `safety` (a refused question). */
  status: string;
  answer: string;
  language: string;
  basedOn: Array<{ key: string; kind: string; name: string; visible: boolean }>;
  followUps: string[];
  historyTurnsUsed: number;
  safetyNote: string | null;
  disclaimer: string;
  [field: string]: unknown;
}

/** Request for `client.palmistry.compatibility`. */
export interface PalmCompatibilityRequest {
  readingIdA: string;
  readingIdB: string;
  /** `en` or `hi`. */
  language?: string;
  /** Optional first names used in the text (up to 30 characters). */
  nameA?: string;
  nameB?: string;
}

/** Palm compatibility of two stored readings. */
export interface PalmCompatibility extends PalmResult {
  language: string;
  overall: { band: string; points: number; maxPoints: number; summary: string; themesAssessed: number; basis?: string };
  themes: Array<Record<string, unknown>>;
  sharedStrengths: Array<{ theme: string; relation: string; text: string }>;
  frictionPoints: Array<{ theme: string | null; kind: string; text: string }>;
  practicalAdvice: Array<{ theme: string; text: string }>;
  caveats: string[];
  readings: { a: PalmCompatibilityReading; b: PalmCompatibilityReading };
  disclaimer: string;
  [field: string]: unknown;
}

export interface PalmCompatibilityReading {
  readingId: string;
  hand: string;
  handRole: string;
  label: string;
}

/** Request for `client.palmistry.withChart`. */
export interface PalmWithChartRequest {
  readingId: string;
  /** Birth date and time with the birth time, for example `1990-05-15T10:30:00`. */
  datetime: string;
  latitude: number;
  longitude: number;
  /** UTC offset such as `+05:30`, or an IANA zone. */
  timezone?: string;
  /** `en` or `hi`. */
  language?: string;
}

/** A palm reading set beside the birth chart. */
export interface PalmWithChart extends PalmResult {
  readingId: string;
  hand: string;
  language: string;
  synthesis: { alignment: string; agree: number; partlyAgree: number; differ: number; summary: string };
  themes: Array<Record<string, unknown>>;
  chart: { ascendant: { sign: string; lord: string }; ayanamsa: string; houseSystem: string };
  timing: Record<string, unknown>;
  caveats: string[];
  disclaimer: string;
  [field: string]: unknown;
}

/** White-label settings for the PDF report. */
export interface PalmReportBranding {
  name?: string;
  logoBase64?: string;
  logoUrl?: string;
  /** A hex colour such as `#6d28d9`. */
  accentColor?: string;
}

/** Request for `client.palmistry.reportPdf`. */
export interface PalmReportPdfRequest {
  readingId: string;
  /** Report language: any palm language code, for example `en`, `hi`, `ta` or `hinglish`. Default `en`. */
  language?: PalmLanguage | string;
  /** Name printed on the report (up to 120 characters). */
  name?: string;
  branding?: PalmReportBranding;
  /** Add the birth chart to the report. */
  includeChart?: { datetime: string; latitude: number; longitude: number; timezone?: string };
}

/** The report as the API returns it. `pdfBase64` holds the file. */
export interface PalmReportPdf extends PalmResult {
  readingId: string;
  contentType: string;
  delivery: string;
  pdfBase64: string;
  pdfBytes: number;
  pageCount: number;
  hand: string;
  language: string;
  includesChart: boolean;
  reportType?: string;
  whiteLabel?: boolean;
  [field: string]: unknown;
}

/** Result of `client.palmistry.deleteReading`. */
export interface PalmDeleteResult extends PalmResult {
  readingId: string;
  deleted: boolean;
}

/**
 * `code` values the palm routes send. Compare `error.code` with them.
 *
 * - 422 `PALM_NOT_DETECTED`, `PALM_IMAGE_UNCLEAR`: a photo that is not a palm or
 *   cannot be read (a `ValidationError`; not charged). See {@link palmRetakeTips}.
 * - 400 `INVALID_LANG_PARAM`, `INVALID_INPUT`: a value the API refuses (not charged).
 * - 400 `PROMPT_INJECTION_BLOCKED`: no palm route sends this any more; it stays so that code
 *   which compares with it still builds.
 * - 400 `READING_ID_REQUIRED`, `NAME_INVALID`, `BRANDING_INVALID`, `BRANDING_LOGO_INVALID`,
 *   `BRANDING_LOGO_UNSUPPORTED`, `BRANDING_ACCENT_INVALID`, `INVALID_BIRTH_DETAILS`: a value
 *   the PDF report refuses (not charged).
 * - 403 `SANDBOX_KEY_SCOPE`: a sandbox key (`vk_sandbox_`) on a live palm route. The typed
 *   methods call the live routes and need a live key; see the sandbox note in the README.
 *   `LIVE_KEY_REQUIRED` is the same refusal from inside a palm route; a sandbox key
 *   normally gets `SANDBOX_KEY_SCOPE` first.
 * - 404 `PALM_READING_NOT_FOUND`: the id is unknown, expired (30 days) or another account's.
 * - 413 `PAYLOAD_TOO_LARGE`: the request is bigger than the route accepts.
 * - 422 `PALM_READING_INCOMPLETE`, `READING_INCOMPLETE`, `PALM_COMPARISON_NOT_POSSIBLE`,
 *   `CHART_UNAVAILABLE`: a stored reading that is too thin to use, two readings with too
 *   little in common, or a birth chart that cannot be computed (not charged).
 * - 503 `PALM_READING_UNAVAILABLE`, `PALM_ASK_UNAVAILABLE`, `ANSWER_CHECK_UNAVAILABLE`:
 *   temporarily unavailable; nothing was charged, so try again later.
 */
export const PalmErrorCode = {
  PALM_NOT_DETECTED: 'PALM_NOT_DETECTED',
  PALM_IMAGE_UNCLEAR: 'PALM_IMAGE_UNCLEAR',
  PALM_READING_NOT_FOUND: 'PALM_READING_NOT_FOUND',
  PALM_READING_INCOMPLETE: 'PALM_READING_INCOMPLETE',
  READING_INCOMPLETE: 'READING_INCOMPLETE',
  PALM_COMPARISON_NOT_POSSIBLE: 'PALM_COMPARISON_NOT_POSSIBLE',
  INVALID_LANG_PARAM: 'INVALID_LANG_PARAM',
  INVALID_INPUT: 'INVALID_INPUT',
  PROMPT_INJECTION_BLOCKED: 'PROMPT_INJECTION_BLOCKED',
  PAYLOAD_TOO_LARGE: 'PAYLOAD_TOO_LARGE',
  SANDBOX_KEY_SCOPE: 'SANDBOX_KEY_SCOPE',
  LIVE_KEY_REQUIRED: 'LIVE_KEY_REQUIRED',
  PALM_READING_UNAVAILABLE: 'PALM_READING_UNAVAILABLE',
  PALM_ASK_UNAVAILABLE: 'PALM_ASK_UNAVAILABLE',
  ANSWER_CHECK_UNAVAILABLE: 'ANSWER_CHECK_UNAVAILABLE',
  CHART_UNAVAILABLE: 'CHART_UNAVAILABLE',
  READING_ID_REQUIRED: 'READING_ID_REQUIRED',
  NAME_INVALID: 'NAME_INVALID',
  BRANDING_INVALID: 'BRANDING_INVALID',
  BRANDING_LOGO_INVALID: 'BRANDING_LOGO_INVALID',
  BRANDING_LOGO_UNSUPPORTED: 'BRANDING_LOGO_UNSUPPORTED',
  BRANDING_ACCENT_INVALID: 'BRANDING_ACCENT_INVALID',
  INVALID_BIRTH_DETAILS: 'INVALID_BIRTH_DETAILS',
  /** @deprecated Use `INVALID_BIRTH_DETAILS`. This name never matched what the API sends; it now holds the real code. */
  BIRTH_DETAILS_INVALID: 'INVALID_BIRTH_DETAILS',
} as const;
export type PalmErrorCode = (typeof PalmErrorCode)[keyof typeof PalmErrorCode];

/** Default timeout of a palm call, in milliseconds. */
export const PALM_DEFAULT_TIMEOUT_MS = 180_000;

/** Tips for a better photo from a 422 `PALM_NOT_DETECTED` / `PALM_IMAGE_UNCLEAR` error. */
export function palmRetakeTips(error: unknown): string[] {
  const tips = (error as VedikaAPIError | undefined)?.body?.data?.retakeTips;
  return Array.isArray(tips) ? tips.filter((t): t is string => typeof t === 'string') : [];
}

const READING_ID_START = 'palm_';

/** Refuse an id that is not a palm readingId, before any request is sent. */
export function assertPalmReadingId(value: unknown, field = 'readingId'): string {
  if (typeof value !== 'string' || !value.trim().startsWith(READING_ID_START)) {
    throw new InvalidInputError(`${field} must be the palm_... id returned by palmistry.read`);
  }
  return value.trim();
}

/** @internal */
export function toBase64(bytes: Uint8Array): string {
  const g: any = globalThis as any;
  if (g.Buffer && typeof g.Buffer.from === 'function') {
    return g.Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength).toString('base64');
  }
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return g.btoa(binary);
}

/** Shortest string taken for a base64 photo instead of a file path. */
const BASE64_PHOTO_MIN_LENGTH = 512;
const BASE64_PHOTO_PATTERN = /^[A-Za-z0-9+/_\-\r\n]+={0,2}$/;

function looksLikeBase64Photo(text: string): boolean {
  const trimmed = text.trim();
  return trimmed.length >= BASE64_PHOTO_MIN_LENGTH && BASE64_PHOTO_PATTERN.test(trimmed);
}

/** The error text for a photo path that cannot be read. It never repeats a long string, which may be the photo. */
function unreadablePhotoMessage(text: string): string {
  const hint = 'If this is base64, pass { base64: ... }.';
  if (text.length > 120) return `Cannot read the photo file (${text.length} characters). ${hint}`;
  return `Cannot read the photo file: ${text.slice(0, 40)}${text.length > 40 ? '...' : ''} (${text.length} characters). ${hint}`;
}

/**
 * The base64 text the API expects for a photo. Accepts the shapes of
 * {@link PalmImage}; a file path is read in Node.
 */
export function encodePalmImage(image: PalmImage): string {
  if (image instanceof ArrayBuffer) image = new Uint8Array(image);
  if (image instanceof Uint8Array) {
    if (image.length === 0) throw new InvalidInputError('The photo is empty');
    return toBase64(image);
  }
  if (typeof image === 'string') {
    if (image.startsWith('data:')) return image;
    if (!image.trim()) throw new InvalidInputError('The photo path is empty');
    // A long string of base64 characters is a photo, not a path.
    if (looksLikeBase64Photo(image)) return image.trim();
    let fs: any;
    try {
      // Loaded on use so the package still works where `fs` does not exist.
      fs = require('fs');
    } catch {
      throw new InvalidInputError('A file path works in Node only; pass the image bytes or { base64 } instead');
    }
    let bytes: Uint8Array;
    try {
      bytes = fs.readFileSync(image);
    } catch {
      throw new InvalidInputError(unreadablePhotoMessage(image));
    }
    if (bytes.length === 0) throw new InvalidInputError('The photo file is empty');
    return toBase64(bytes);
  }
  if (image && typeof image === 'object' && typeof (image as { base64?: unknown }).base64 === 'string') {
    const text = (image as { base64: string }).base64.trim();
    if (!text) throw new InvalidInputError('The base64 photo is empty');
    return text;
  }
  throw new InvalidInputError('image must be bytes, a file path, a data: URI or { base64 }');
}

/** The JSON body of an `ai-reading` call, built from a {@link PalmReadRequest}. */
export function buildPalmReadBody(request: PalmReadRequest): Record<string, unknown> {
  if (!request || typeof request !== 'object') throw new InvalidInputError('A request object is required');
  const hasOne = request.image !== undefined && request.image !== null;
  const hasMany = request.images !== undefined && request.images !== null;
  if (hasOne === hasMany) {
    throw new InvalidInputError('Send either image (one photo) or images (one or two photos), not both and not neither');
  }
  const body: Record<string, unknown> = {};
  if (hasOne) {
    body.image = encodePalmImage(request.image as PalmImage);
    if (request.hand !== undefined) body.hand = request.hand;
  } else {
    const list = request.images as PalmHandPhoto[];
    if (!Array.isArray(list) || list.length < 1 || list.length > 2) {
      throw new InvalidInputError('images must hold one or two photos');
    }
    body.images = list.map((entry) => ({ image: encodePalmImage(entry.image), hand: entry.hand }));
  }
  if (request.dominantHand !== undefined) body.dominantHand = request.dominantHand;
  if (request.language !== undefined) body.language = request.language;
  if (request.overlay !== undefined) body.overlay = request.overlay;
  if (request.depth !== undefined) body.depth = request.depth;
  if (request.question !== undefined) body.question = request.question;
  if (request.birthDetails !== undefined) body.birthDetails = request.birthDetails;
  return body;
}

/**
 * The PDF file inside a report response. In Node the result is a `Buffer`,
 * which is a `Uint8Array`.
 */
export function decodePalmPdf(report: Pick<PalmReportPdf, 'pdfBase64'>): Uint8Array {
  const text = report && report.pdfBase64;
  if (typeof text !== 'string' || !text) {
    throw new VedikaAPIError('The report response carried no PDF');
  }
  const g: any = globalThis as any;
  let bytes: Uint8Array;
  if (g.Buffer && typeof g.Buffer.from === 'function') {
    bytes = g.Buffer.from(text, 'base64');
  } else {
    const binary = g.atob(text);
    bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  }
  if (bytes.length < 5 || String.fromCharCode(bytes[0]!, bytes[1]!, bytes[2]!, bytes[3]!) !== '%PDF') {
    throw new VedikaAPIError('The report response did not hold a PDF');
  }
  return bytes;
}
