/**
 * Vedika API Type Definitions
 * TypeScript type definitions for the Vedika Astrology API.
 */

import type { AnswerToolExtras, AnswerToolFields } from './agent-tools';
import type { QuestionFile, QuestionFileBlock } from './question-files';
import type { QuestionImage } from './question-images';
import type { AskUser } from './stream-events';

/**
 * Birth details for astrological calculations
 */
export interface BirthDetails {
  /** Birth datetime in ISO 8601 format (e.g., "1990-06-15T14:30:00+05:30") */
  datetime: string;
  /** Birth location latitude (-90 to 90) */
  latitude: number;
  /** Birth location longitude (-180 to 180) */
  longitude: number;
  /** UTC offset timezone (e.g., "+05:30", "-04:00"). Must be UTC offset format, NOT IANA names. */
  timezone?: string;
}

/**
 * A single citation referencing a classical source in the AI response.
 *
 * Added to model forthcoming public-surface
 * citation field. Currently only surfaced on enterprise responses; all
 * fields are optional on free/standard tiers.
 */
export interface Citation {
  /** Short ID of the cited passage */
  id?: string;
  /** Classical topic/rule reference (e.g. "Marriage — 7th house lord") */
  topic?: string;
  /** Source text (e.g. "BPHS", "Saravali", "Phaladeepika") */
  source?: string;
  /** Chapter and verse reference (e.g. "BPHS 7.1-7.5") */
  reference?: string;
  /** The cited passage text, if provided */
  text?: string;
}

/**
 * Response from AI chatbot query
 */
export interface QuestionResponse extends AnswerToolExtras {
  /** Detailed astrological answer */
  answer: string;
  /** Prediction confidence score (0.0 to 1.0) */
  confidence: number;
  /** Credits consumed for this query */
  creditsUsed: number;
  /** Time taken to process (seconds) */
  processingTime: number;
  /** Response language */
  language: string;
  /** Astrological factors considered */
  sources?: string[];
  /**
   * Citations to classical sources used by the response. Optional — only
   * returned when the server-side citation-gate is enabled. Empty or
   * missing on non-enterprise tiers.
   */
  citations?: Citation[];
  /** Structured response (present only when responseFormat='json') */
  structuredResponse?: StructuredResponse;
  /** Present when the question was answered from a Vastu report. */
  vastuContext?: VastuReportContext;
  /** What the web search found and cost. Present when the question set `webSearch: true`. */
  webSearch?: AnswerWebSearch;
  /** Set when the model asked the person a question instead of finishing. Send the pick as the next question. */
  askUser?: AskUser;
  /**
   * Delivery and completion details of this answer: how it ended
   * (`finishReason`, `truncated`) and whether it is a reduced answer
   * (`degraded`, `degradedReason`). Check it after every question on a tier
   * where you set `maxTokens`.
   */
  metadata?: QuestionResponseMetadata;
}

/** The web pages behind an answer, and what the searches cost. */
export interface AnswerWebSearch {
  /** Searches that ran, 0 to 5. A failed search is not counted or charged. */
  searches: number;
  pagesRead: number;
  /** Price of the searches in US dollars, already part of the charge for the answer. */
  priceUsd: number;
  /** `true` when the final number of searches could not be confirmed. */
  usageUncertain: boolean;
  /** The pages the answer cites: show them with the answer. */
  sources: Array<{ url: string; title: string }>;
  /** Every page the searches returned. `pageAge` says when it was last updated, when the search knows. */
  results?: Array<{ url: string; title: string; pageAge?: string }>;
}

/** Prices in US dollars for a million tokens. A price the API does not give is absent. */
export interface ModelPrices {
  inputUsdPerMillion?: number;
  cachedInputUsdPerMillion?: number;
  /** Absent when it costs the same as fresh input. */
  cacheWriteUsdPerMillion?: number;
  outputUsdPerMillion?: number;
}

/** One model: what it costs and which settings it takes. */
export interface ModelInfo extends ModelPrices {
  id: string;
  name: string;
  /** The `speed` that picks it. */
  speed: string;
  /** `false` while it cannot answer. */
  available: boolean;
  /** `'retired'` when it is no longer offered. */
  status?: string;
  /** The prices of a whole call whose prompt is longer than `aboveTokens`. */
  longPrompt?: ModelPrices & { aboveTokens: number };
  /** The most one answer can have. */
  maxOutputTokens?: number;
  /** The limit when you leave `maxTokens` out. */
  defaultOutputTokens?: number;
  supports: {
    streaming: boolean;
    images: boolean;
    webSearch: boolean;
    /** The `effort` values it takes; empty when it takes none. */
    effort: string[];
    stop: boolean;
    seed: boolean;
  };
}

/** Every model, and the limits that hold for all of them. */
export interface ModelList {
  models: ModelInfo[];
  limits: { questionCharacters: number; systemPromptCharacters: number; images: number };
}

/** The size of a question before it is asked. */
export interface TokenCount {
  inputTokens: number;
  /** Messages of the saved conversation it would be sent with. */
  savedChatMessages: number;
}

/**
 * Ask about a Vastu report you already hold. Pass the body returned by
 * plan/analyze, plan/report, plan/generate, audit or score endpoints (up to
 * 64 KB; drop `svg`). Or pass the home itself: its `plan`, or the `propertyId`
 * of a home you saved. Birth details are not needed.
 */
export interface VastuReportQuestion extends Omit<QuestionGenerationControls, 'effort' | 'thinking'> {
  question: string;
  /** The Vastu response to discuss. Omit on a follow-up that passes `conversationId`. */
  report?: Record<string, unknown>;
  /**
   * An uploaded report PDF, from `uploadVastuReport` (POST /api/v1/vastu/chat/uploads).
   * Send exactly one of `report`, `reportRef`, `plan` or `propertyId`; a follow-up may send none.
   */
  reportRef?: { type: 'upload'; id: string };
  /** The home itself, as the `plan` a Vastu call returned. It is checked before the answer. */
  plan?: Record<string, unknown>;
  /** A home you saved with `properties/create`, with its plan in `data.plan`. */
  propertyId?: string;
  /** Continue a conversation; its saved report is reused when nothing of the above is sent. */
  conversationId?: string;
  language?: string;
}

/** How the server used the report. The report is caller-supplied and never verified. */
export interface VastuReportContext {
  digestSha256: string;
  reportKind: string;
  /** Row ids the answer may cite, such as `D1` or `R2`. */
  itemIds: string[];
  itemsUsed: number;
  itemsTotal: number;
  /** True when lower-severity rows were left out to fit the size limit. */
  truncated: boolean;
  /** Row ids the answer cites; citations of unknown rows are removed. */
  citedItems: string[];
  reusedFromConversation: boolean;
  verified: false;
}

/**
 * Voice response envelope (JSON fallback).
 *
 * Types the JSON body returned by
 * `/api/v1/voice` when TTS fails (binary audio unavailable).
 * The primary voice response is binary audio (`audio/wav`, or `audio/mpeg`; read the
 * Content-Type) with metadata in the
 * `X-Vedika-Voice-Meta` base64-JSON header — see `VoiceMetaHeader`.
 */
export interface VoiceResponse {
  success: boolean;
  /** Base64 audio, null when TTS failed and text fallback is used */
  audio: string | null;
  /** AI-generated text answer */
  response: string;
  /** Detected/output language (ISO 639-1 code) */
  language?: string;
  /** Voice tier served (public label) */
  tier?: string;
  /** Billing block (customer-facing only) */
  billing?: {
    costUsd: number;
    currency: 'USD';
  };
  /** End-to-end processing duration in ms */
  durationMs?: number;
  /** Speech-to-text processing duration in seconds */
  sttDurationSec?: number;
  /** Text-to-speech synthesis duration in seconds (null when TTS failed) */
  ttsDurationSec?: number | null;
  /** Conversation ID for multi-turn voice threading */
  conversationId?: string;
}

/**
 * Metadata carried in the `X-Vedika-Voice-Meta` header (base64-decoded JSON)
 * for binary audio voice responses. Parallel to VoiceResponse — same
 * fields, minus audio/response body since those are the binary payload.
 *
 */
export interface VoiceMetaHeader {
  language?: string;
  tier?: string;
  billing?: {
    costUsd: number;
    currency: 'USD';
  };
  durationMs?: number;
  sttDurationSec?: number;
  ttsDurationSec?: number | null;
  conversationId?: string;
}

/**
 * Unified voice result returned by the SDK. Either binary audio with
 * parsed metadata, or JSON fallback with inline text.
 *
 */
export interface VoiceResult {
  /** 'binary' = audio body (audio/wav or audio/mpeg), 'json' = TTS-failed fallback */
  kind: 'binary' | 'json';
  /** Raw audio bytes (binary mode) */
  audio?: ArrayBuffer;
  /** Content-Type of the audio ('audio/wav' or 'audio/mpeg') */
  contentType?: string;
  /** Parsed header metadata (binary mode) */
  meta?: VoiceMetaHeader;
  /** JSON response body (fallback mode) */
  json?: VoiceResponse;
}

/** The two voice tiers on sale. Any other string is still accepted (see {@link VoiceQuery.tier}). */
export type VoiceTier = 'vedika-voice-turbo' | 'vedika-voice-expressive' | (string & {});

/**
 * Voice query parameters (multipart upload).
 */
export interface VoiceQuery {
  /** Audio file — supported: wav, mp3, mp4, m4a, webm, ogg (about 4.7 MB compressed, 18.8 MB WAV) */
  audio: Blob | Buffer | ArrayBuffer;
  /**
   * Voice tier identifier from the current API catalog.
   * New integrations should send the tier header; calls without it get the legacy price for now.
   */
  tier?: VoiceTier;
  /** Birth details for chart-bound questions */
  birthDetails?: BirthDetails;
  /** Partner birth details for synastry/compat voice queries */
  partnerBirthDetails?: BirthDetails;
  /** ISO 639-1 language hint (auto-detected when omitted) */
  language?: string;
  /** Inject today's panchang into the prompt */
  includeDailyContext?: boolean;
  /** Bypass chart-bound question gate for theory Q's */
  allow_general?: boolean;
  /** Existing conversation to continue */
  conversationId?: string;
  /** Voice persona id, sent as `x-vedika-voice-persona` (the tier's default voice when omitted) */
  persona?: string;
}

/**
 * Planet position in birth chart
 */
export interface Planet {
  name: string;
  longitude: number;
  latitude?: number;
  sign: string;
  house: number;
  nakshatra: string;
  retrograde?: boolean;
}

/**
 * House cusp in birth chart
 */
export interface House {
  number: number;
  sign: string;
  degree?: number;
  lord: string;
}

/**
 * Complete birth chart (Kundali/Horoscope)
 */
export interface BirthChart {
  /** Rising sign */
  ascendant: string;
  /** Planetary positions */
  planets: Planet[];
  /** House cusps */
  houses: House[];
  /** Ayanamsa system used */
  ayanamsa: string;
}

/**
 * Dasha (planetary period) information
 */
export interface Dasha {
  planet: string;
  startDate: string;
  endDate: string;
  durationYears: number;
  level: 'Mahadasha' | 'Antardasha' | 'Pratyantardasha';
}

/**
 * Vimshottari Dasha periods
 */
export interface DashaResponse {
  /** Major planetary periods (120 years) */
  mahadashas: Dasha[];
  /** Sub-periods within current Mahadasha */
  antardashas?: Dasha[];
  /** Sub-sub-periods within current Antardasha */
  pratyantardashas?: Dasha[];
  /** Currently active Mahadasha */
  currentDasha?: string;
}

/**
 * Marriage compatibility analysis (Ashtakoota)
 */
export interface CompatibilityResponse {
  /** Total compatibility score (0-36) */
  totalScore: number;
  /** Overall compatibility (Excellent/Good/Average/Poor) */
  compatibilityLevel: string;
  /** Varna koota score (1) */
  varna: number;
  /** Vashya koota score (2) */
  vashya: number;
  /** Tara koota score (3) */
  tara: number;
  /** Yoni koota score (4) */
  yoni: number;
  /** Graha Maitri koota score (5) */
  grahaMaitri: number;
  /** Gana koota score (6) */
  gana: number;
  /** Bhakoot koota score (7) */
  bhakoot: number;
  /** Nadi koota score (8) */
  nadi: number;
  /** Mangal dosha compatibility */
  mangalDoshaCheck?: string;
}

/**
 * Astrological Yoga (planetary combination)
 */
export interface Yoga {
  name: string;
  description: string;
  strength: string;
  effects?: string[];
}

/**
 * Jaimini rajayogas found in a chart. The list is often empty.
 */
export interface YogaResponse {
  /** List of detected yogas */
  yogas: Yoga[];
  /** Total number of yogas found */
  totalCount: number;
  /** Number of beneficial yogas */
  beneficialCount: number;
  /** Number of malefic yogas */
  maleficCount: number;
}

/**
 * Information about a specific dosha
 */
export interface DoshaInfo {
  present: boolean | null;
  type?: string;
  severity?: string;
  description?: string;
  remedies?: string[];
  /** True when the chart has the dosha and the classical exceptions cancel it. */
  cancelled?: boolean;
}

/**
 * Comprehensive dosha analysis
 */
export interface DoshaResponse {
  /** Kaal Sarp Dosha details */
  kaalSarpDosha: DoshaInfo;
  /** Mangal/Kuja Dosha details */
  mangalDosha: DoshaInfo;
  /** Sade Sati period details */
  sadeSati: DoshaInfo;
  /** Pitra Dosha details */
  pitraDosha: DoshaInfo;
}

/**
 * Auspicious or inauspicious time window
 */
export interface TimeWindow {
  startTime: string;
  endTime: string;
  quality: 'Excellent' | 'Good' | 'Average' | 'Avoid';
  reason?: string;
}

/**
 * Muhurtha (auspicious timing) analysis
 */
export interface MuhurthaResponse {
  /** Date analyzed */
  date: string;
  /** Auspicious time windows */
  goodTimes: TimeWindow[];
  /** Inauspicious time windows */
  badTimes: TimeWindow[];
  /** Most auspicious time */
  bestTime?: string;
  /** Type of event */
  eventType: string;
}

/**
 * Numerology analysis (37 calculations)
 */
export interface NumerologyResponse {
  /** Life path number (1-9, 11, 22, 33) */
  lifePath: number;
  /** Expression/Destiny number */
  expression: number;
  /** Soul urge/Heart's desire number */
  soulUrge: number;
  /** Personality number */
  personality: number;
  /** Birth day number */
  birthDay: number;
  /** Maturity number */
  maturity: number;
  /** Lucky numbers */
  luckyNumbers?: number[];
  /** Lucky colors */
  luckyColors?: string[];
  /** Lucky days of the week */
  luckyDays?: string[];
}

/**
 * Client configuration options
 */
export interface VedikaClientOptions {
  /** Your Vedika API key */
  apiKey: string;
  /**
   * API base URL (default: `https://api.vedika.io`).
   *
   * Must be exactly `https://api.vedika.io`, or loopback HTTP for local
   * development, with no path, query or credentials. Any other origin throws:
   * the client would otherwise send your API key there. To route calls through
   * your own gateway, proxy them server-side and keep the key on the server.
   */
  baseUrl?: string;
  /** Request timeout in milliseconds (default: 120000) */
  timeout?: number;
  /** Maximum number of retries for failed requests (default: 3) */
  maxRetries?: number;
  /** No effect; caching is automatic (default: true) */
  cacheEnabled?: boolean;
  /** Default language for responses. Leave it out and the answer comes in the question's own language. */
  language?: string;
  /** @deprecated Retained for source compatibility; cannot enable remote HTTP. */
  allowInsecureHttp?: boolean;
}

/**
 * Question query parameters
 */
export interface QuestionQuery {
  /** Your astrology question in natural language */
  question: string;
  /** Birth information */
  birthDetails: BirthDetails;
  /** Response language (optional) */
  language?: string;
}

/**
 * The levels `speed` used to choose between. They are retired: `'standard'`, `'fast'` and `'eco'` are still
 * accepted and answered by Vedika Pro Ultra. Choose with {@link QuestionGenerationControls.model} instead.
 */
export type QuestionSpeed = 'standard' | 'fast' | 'eco' | 'pro-ultra';

/**
 * Why an answer ended, from `metadata.finishReason`:
 * - `'complete'`: the answer finished.
 * - `'length'`: it reached the output limit (`maxTokens`) and may be cut off.
 * - `'budgetExceeded'`: it was found to end mid-sentence.
 * - `'stopSequence'`: it stopped at one of your `stop` sequences.
 * - `'filtered'`: the answer was filtered.
 * - `'cancelled'`: you stopped its run; the answer is the part already written.
 * - `'unknown'`: no completion signal came back; do not treat the answer as complete.
 */
export type QuestionFinishReason = 'complete' | 'length' | 'budgetExceeded' | 'stopSequence' | 'filtered' | 'cancelled' | 'unknown';

/**
 * Why an answer is reduced, from `metadata.degradedReason`:
 * - `'budget_truncated'`: the answer reached its output limit. It is **not
 *   charged**. Not set on every route: see {@link QuestionResponseMetadata}.
 * - The others are no longer sent. Kept so that older code still compiles.
 */
export type QuestionDegradedReason = 'budget_truncated' | 'upstream_unavailable' | 'upstream_timeout'
  | 'conversation_memory_unavailable';

/**
 * The `metadata` of an AI question response, and of the `completed` frame of
 * a stream. The fields below are the ones to branch on; others are
 * present too and are left untyped.
 *
 * An answer that reached its output limit carries `finishReason: 'length'`
 * (or `'budgetExceeded'`) and `truncated: true`. On a normal response it also
 * carries `degraded: true` and `degradedReason: 'budget_truncated'`, and is
 * not charged. It may be cut off, so check `truncated` before showing it as
 * final, and retry with a higher `maxTokens` or `detail: 'brief'`. A question
 * that used its whole output budget before writing any text
 * is a 400 `OUTPUT_BUDGET_EXHAUSTED`
 * instead.
 *
 * A stream reports the cut-off the same way, on the `metadata` of its `completed`
 * frame (`finishReason`, `truncated`, `degraded` and `degradedReason`), and a
 * cut-off stream is not charged either; the text it already delivered stays with you.
 */
/** Trusted USER context, never an inference from assistant text or a generic refusal. */
export interface UserCrisisSafety {
  category: 'user_crisis';
  source: 'current_user' | 'prior_user';
  imminent: boolean;
  /** Full localized support copy alongside a completed ordinary answer. Render as a nonblocking card. */
  supportCard?: string;
}

export interface QuestionResponseMetadata {
  /** Actual current/prior user crisis context; optional for old servers. */
  safety?: UserCrisisSafety;
  /** The `speed` value of the model that answered. The same for both models. */
  speed?: QuestionSpeed;
  /** The language the answer was written in. */
  language?: string;
  /**
   * How the answer ended. Set on every answer, whatever you sent, and on the
   * `completed` frame of a stream.
   */
  finishReason?: QuestionFinishReason;
  /** True when the answer reached its output limit or was found incomplete, `false` when it finished. Set with `finishReason`, on every answer. */
  truncated?: boolean;
  /** `true` only on a reduced answer; omitted on a normal one. */
  degraded?: boolean;
  /** Why the answer is reduced. Present exactly when `degraded` is. */
  degradedReason?: QuestionDegradedReason;
  [field: string]: unknown;
}

/** What is saved for one of your end users. */
export interface SavedMemory {
  memoryUserId: string;
  text: string;
  /** When it was last written, ISO 8601. */
  updatedAt: string;
}

/**
 * The model and the generation controls for an AI question. Each field is
 * sent only when you set it. The API checks every control before anything is
 * billed and refuses an unsupported combination with a coded 400 (for example
 * `INVALID_THINKING`), so the SDK passes the values through and does not
 * second-guess them. See `QuestionErrorCode`
 * for the codes.
 */
export interface QuestionGenerationControls extends AnswerToolFields {
  /**
   * The skills for this question, sent as you write them, such as
   * `{ skills: [{ skill_id: 'pdf' }] }`.
   * A file the answer made is in `files`; pass its `id` to `downloadFile`.
   */
  container?: string | Record<string, unknown>;
  /**
   * Up to 600 photos, 10 MB each as base64, to read with the question, such as a photo of a kundli
   * chart. Refusals carry an {@link ImageInputErrorCode} and are not charged.
   */
  images?: QuestionImage[];
  /**
   * Files to read with the question, such as an old reading as a PDF.
   * Each is `{ data, mediaType, title }`. Refusals
   * carry an {@link AttachmentInputErrorCode} and are not charged.
   */
  attachments?: Array<QuestionFile | QuestionFileBlock>;
  /**
   * @deprecated Leave it out and choose with `model`. It chose between levels that
   * are retired: `standard`, `fast` and `eco` are still accepted and answered by
   * Vedika Pro Ultra, at its price, and `pro-ultra` names it.
   */
  speed?: QuestionSpeed;
  /**
   * @deprecated Leave it out. `'2'` and `'2.5'` are retired and answered by Vedika
   * Pro Ultra. Sent together with `speed: 'pro-ultra'`, or with another value, it
   * returns 400 `VALIDATION_ERROR` before billing.
   */
  version?: '2' | '2.5';
  /**
   * Answer length: `'brief'`, `'standard'` or `'detailed'`. It shapes the
   * answer; `'standard'` is the same as leaving it out.
   */
  detail?: 'brief' | 'standard' | 'detailed';
  /**
   * How deeply it thinks: `'low'`, `'medium'`, `'high'`, `'xhigh'` or `'max'`.
   * Left out, it is `'medium'`, whatever `detail` is;
   * `detail` sets the answer length. Unknown values return 400
   * `INVALID_EFFORT` before billing. Higher effort can take longer and use more
   * tokens, at the model's rates.
   */
  effort?: 'low' | 'medium' | 'high' | 'xhigh' | 'max';
  /**
   * Which model of the AI Agent answers. Left out, it
   * is `'pro-ultra'`. `'pro-ultra-max'` is the stronger model and costs more.
   * Another value returns 400 `INVALID_MODEL` before billing.
   */
  model?: 'pro-ultra' | 'pro-ultra-max';
  /**
   * `{ type: 'disabled' }` answers without thinking
   * first. `{ type: 'adaptive' }` is the same as leaving it out. Thinking can be
   * off at `effort` `'high'` or lower; off with `'xhigh'` or `'max'`, or on
   * `'pro-ultra-max'`, returns 400 `INVALID_THINKING` before billing.
   */
  thinking?: { type: 'adaptive' | 'disabled' };
  /**
   * The most tokens the model may write, its thinking included: an integer from 1 to
   * 128,000. A whole number outside the range is clamped to it, not refused. Left out,
   * the written answer has 8,192 and thinking has room of its own. Thinking is billed as
   * output. An answer that reaches the limit is returned with
   * `metadata.finishReason: 'length'` and `metadata.truncated: true`. A
   * buffered answer cut off this way is not charged; see
   * {@link QuestionResponseMetadata} for a stream.
   */
  maxTokens?: number;
  /**
   * Stop sequence: one string, or a list of as many as you need. None may be
   * empty, and together they may have 8,192 bytes.
   */
  stop?: string | string[];
  /**
   * @deprecated Leave it out: it has no effect. Sent together with
   * `speed: 'pro-ultra'` it returns 400 `CONTROL_UNSUPPORTED_FOR_TIER`.
   */
  seed?: number;
}

/**
 * Birth chart query parameters
 */
export interface BirthChartQuery {
  /** Birth datetime in ISO 8601 format */
  datetime: string;
  /** Birth location latitude */
  latitude: number;
  /** Birth location longitude */
  longitude: number;
  /** Timezone of the birth time. Worked out from the coordinates when left out. */
  timezone?: string;
  /** Ayanamsa system (default: "lahiri") */
  ayanamsa?: string;
}

/**
 * Compatibility query parameters
 */
export interface CompatibilityQuery {
  /** The groom's birth details: person1 is scored as the man */
  person1: BirthDetails;
  /** The bride's birth details: person2 is scored as the woman */
  person2: BirthDetails;
}

/**
 * Muhurtha query parameters
 */
export interface MuhurthaQuery {
  /** Date in YYYY-MM-DD format */
  date: string;
  /** Location coordinates */
  location: {
    latitude: number;
    longitude: number;
  };
  /** Type of event (wedding, business, etc.) */
  eventType: string;
}

/**
 * Numerology query parameters
 */
export interface NumerologyQuery {
  /** Full name */
  name: string;
  /** Birth date in YYYY-MM-DD format */
  birthDate: string;
}

/**
 * Batch query item
 */
export interface BatchQueryItem {
  question: string;
  birthDetails: BirthDetails;
  language?: string;
}

/** V2 computation query (generic for all V2 endpoints) */
export interface V2Query {
  datetime: string;
  latitude: number;
  longitude: number;
  timezone?: string;
  ayanamsa?: string;
}

/** Prediction query */
export interface PredictionQuery {
  /** Zodiac sign */
  rashi?: string;
  /** Or derive from birth details */
  birthDetails?: BirthDetails;
}

/** Horoscope query options */
export interface HoroscopeQuery {
  /** daily, weekly, or monthly */
  period?: string;
  /** vedic or western */
  system?: string;
}

// ═══════════════════════════════════════════
// V2 Type-Safe String Unions
// ═══════════════════════════════════════════

/** Valid chart types for getBirthChartV2() */
export type ChartType = 'kundli' | 'birth-chart' | 'planet-positions' | 'house-cusps' | 'ascendant';

/** Valid dasha systems for getDashaV2() */
export type DashaSystem = 'vimshottari-dasha' | 'mahadasha' | 'antardasha' | 'pratyantardasha' | 'yogini-dasha' | 'ashtottari-dasha' | 'chara-dasha';

/** Valid dosha types for getDoshasV2() */
export type DoshaType = 'mangal-dosha' | 'kaal-sarp-dosha' | 'sade-sati' | 'pitru-dosha' | 'nadi-dosha' | 'all-doshas';

/** Valid matching types for getCompatibilityV2() */
export type MatchingType = 'guna-milan' | 'kundali-matching' | 'kundli-matching' | 'ashtakoot-match' | 'nakshatra-porutham';

/** Valid muhurta types for getMuhurtaV2() */
export type MuhurtaType = 'choghadiya' | 'hora' | 'rahu-kaal' | 'abhijit-muhurta' | 'brahma-muhurta' | 'durmuhurta' | 'gulika-kaal' | 'yamaghanta';

/** Valid divisional chart types for getDivisionalChart() */
export type DivisionalChartType = 'navamsa' | 'dashamsa' | 'saptamsa' | 'dwadashamsa' | 'shashtiamsa' | 'drekkana' | 'chaturthamsa' | 'shodasamsa' | 'vimsamsa' | 'chaturvimsamsa' | 'bhamsa' | 'trimsamsa' | 'khavedamsa' | 'akshavedamsa' | 'hora';

/** Valid prediction periods for getPrediction() */
export type PredictionPeriod = 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'yearly';

/** Valid strength types for getStrength() */
export type StrengthType = 'shadbala' | 'chandra-bala' | 'tara-bala';

/** Valid numerology types for getNumerologyV2() */
export type NumerologyType = 'complete' | 'life-path' | 'destiny' | 'personality' | 'soul-urge' | 'personal-year' | 'compatibility';

/** Valid Western relationship types for getWesternRelationship() */
export type WesternRelationshipType = 'synastry' | 'synastry-aspects' | 'composite' | 'composite-aspects';

// ═══════════════════════════════════════════
// Vastu (generated from the 82-route served OpenAPI contract)
// ═══════════════════════════════════════════
export type VastuJsonValue = string | number | boolean | null | VastuJsonValue[] | { [key: string]: VastuJsonValue };
export const VASTU_OPERATIONS = [
  "remediation/tasks/upsert",
  "remediation/tasks/list",
  "remediation/tasks/delete",
  "remediation/reassess",
  "merchant/catalog/upload",
  "merchant/catalog/get",
  "merchant/catalog/delete",
  "merchant/remedies",
  'portfolio/search',
  'portfolio/compare',
  'portfolio/analytics',
  'portfolio/usage',
  'portfolio/usage/export',
  'portfolio/budgets/set',
  'portfolio/budgets/get',
  "report/drawing-sheet",
  "properties/collaboration/get",
  "properties/collaboration/invite",
  "properties/collaboration/revoke",
  "properties/collaboration/members",
  "properties/collaboration/comment",
  "properties/collaboration/review",
  "properties/collaboration/update",
  "properties/activity/list",
  "properties/activity/export",

  "properties/create",
  "properties/update",
  "properties/get",
  "properties/list",
  "properties/delete",
  "properties/link-scan",
  "archive/tier",
  "archive/export",
  "archive/delete",
  "archive/summary",
  "feed/listings",
  "quote/calculate",

  "scans/timelapse",
  "plan/compare-versions",
  "receipt/verify",
  "rules/versions",
  "scans/delete",
  "scans/list",
  "scans/retrieve",
  "scans/save",
  "ar/deity-icons",
  "ar/capture-merge",
  "plot/from-survey",
  "ar/room-capture",
  "ar/attestation/challenge",
  "ar/yantra-meshes",
  "ar/zone-textures",
  "ar/anchor-recommendations",
  "ar/heatmap-raster",
  "ar/scan-quality",
  "ar/true-north-calibrate",
  "assessments",
  "assessments/batch",
  "audit/floor-plan",
  "audit/floor-plan-detailed",
  "audit/single-room",
  "compare/before-after-remedy",
  "compound/wall-analysis",
  "direction/auspicious-facing",
  "direction/correct",
  "direction/declination",
  "direction/sun-path",
  "direction/zone-from-bearing",
  "elements/balance-suggest",
  "elements/distribution",
  "entrance/obstruction-check",
  "entrance/pada",
  "entrance/recommend",
  "floor/level-analysis",
  "fusion/chart",
  "mandala/project/81-pada",
  "mandala/project/9-zone",
  "mandala/project/brahmasthan",
  "multi-storey/floor-rules",
  "placement/balcony",
  "placement/borewell",
  "placement/garden",
  "placement/generator-electrical",
  "placement/main-gate",
  "placement/overhead-tank",
  "placement/septic-tank",
  "placement/tree",
  "placement/well",
  "placement/window",
  "plan/analyze",
  "plan/from-requirements",
  "plan/generate",
  "plan/optimize",
  "plan/report",
  "plan/import-dxf",
  "plan/export-dxf",
  "plan/export-ifc",
  "plan/convert-units",
  "plan/import-ifc",
  "plan/import-image",
  "plan/import-pdf",
  "plan/instant-report",
  "plan/upload",
  "plot/extensions-cuts",
  "plot/orientation",
  "plot/ratio",
  "plot/road-orientation",
  "plot/shape",
  "plot/slope",
  "reference/colors-by-zone",
  "reference/defects/catalog",
  "reference/directions/16",
  "reference/directions/32",
  "reference/directions/8",
  "reference/gate-obstructions",
  "reference/mandala/45-devatas",
  "reference/mandala/64-pada",
  "reference/mandala/9-zone",
  "reference/materials-by-zone",
  "reference/remedies/catalog",
  "room/bedroom",
  "room/dining",
  "room/kitchen",
  "room/living",
  "room/pooja",
  "room/staircase",
  "room/store",
  "room/study",
  "room/toilet",
  "room/water-storage",
  "score/compliance-index",
  "score/overall",
  "score/zone-wise",
  "specialized/commercial",
  "specialized/educational",
  "specialized/factory",
  "specialized/hospital",
  "specialized/residential",
  "specialized/restaurant",
  "specialized/temple",
  "timing/bhumi-pujan",
  "timing/construction-start",
  "timing/grihapravesh",
  "timing/vastu-shanti",
  "jobs",
  "jobs/{id}",
  "jobs/{id}/results",
  "jobs/{id}/cancel",
] as const;
export type VastuOperation = (typeof VASTU_OPERATIONS)[number];
/** Job operations whose path carries a jobId. Use the typed `vastuJob*` methods, not `vastuOperation`. */
export type VastuJobIdOperation = 'jobs/{id}' | 'jobs/{id}/results' | 'jobs/{id}/cancel';
export interface VastuApiKeyAuth { apiKey: string }
/** Concrete operation envelopes retain required fields; legacy envelope types stay optional. */
export interface VastuResponseBilling extends VastuBilling { charged: number; currency: string; balanceAfter: number; endpoint: string; category: string }
export interface VastuResponseMeta extends VastuMeta { source?: string; engine: string; version: string }
export interface VastuErrorResponse { success?: false; error?: string; message?: string; code: string; status?: string }
export interface VastuResponse<Data> { success: true; data: Data; billing: VastuResponseBilling; meta: VastuResponseMeta }
/** Assessment can return valid insufficient-data results without billing. */
export interface VastuResponseWithOptionalBilling<Data> { success: true; data: Data; billing?: VastuResponseBilling; meta: VastuResponseMeta }
export interface VastuArHeatmapRasterRequestRoomsItem {
  headingErrorDeg?: number;
  positionErrorM?: number;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  roomType: string;
  zone: string;
}
export interface VastuArHeatmapRasterRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  rooms?: Array<VastuArHeatmapRasterRequestRoomsItem>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
}
export interface VastuArPlanToWorld {
  units: "metres";
  origin: Array<number>;
  xAxis: Array<number>;
  yAxis: Array<number>;
}
export interface VastuArAnchorRecommendationsRequest extends VastuUsageAttribution {
  plotPolygon: Array<Array<number>>;
  bearingDeg: number;
  planToWorld: VastuArPlanToWorld;
}
export interface VastuArZoneTexturesRequest extends VastuUsageAttribution {
  zone?: "NW" | "N" | "NE" | "W" | "CENTER" | "E" | "SW" | "S" | "SE";
}
export interface VastuArYantraMeshesRequest extends VastuUsageAttribution {
  model: "nine-zone-mandala";
  format?: "gltf" | "usdz";
}
export interface VastuArDeityIconsRequest extends VastuUsageAttribution {
  zone?: "NW" | "N" | "NE" | "W" | "CENTER" | "E" | "SW" | "S" | "SE";
}
export interface VastuRoomCaptureDevice {
  platform: "ios" | "android" | "web";
  method: "roomplan" | "arkit-raycast" | "arcore-hit" | "webxr-hit" | "manual-trace";
  depth: "lidar" | "arcore-depth" | "none";
}
export interface VastuRoomCaptureFrameNorth {
  units?: string;
  referenceFrame: "true" | "manual" | "magnetic";
  headingSource: string;
  declinationDeg?: number | null;
  declinationProvenance: "live" | "manual" | "native" | "fixture" | "unset";
  yawSamples: number;
  yawSpreadDeg?: number | null;
  compassConfidence: number;
}
export interface VastuRoomCaptureFrame {
  units: "metres";
  axes: "+X east,+Y true north";
  north: VastuRoomCaptureFrameNorth;
  planToWorld?: VastuArPlanToWorld | null;
}
export interface VastuRoomCaptureOutline {
  polygon: Array<Array<number>>;
  source: "traced";
}
export interface VastuRoomCaptureRoomsItemOpeningsItem {
  id?: string;
  headingErrorDeg?: number;
  positionErrorM?: number;
  kind: "door" | "window" | "opening";
  centerXY: Array<number>;
  widthM: number;
  heightM?: number | null;
  confidence: "low" | "medium" | "high";
}
export interface VastuRoomCaptureRoomsItem {
  id: string;
  label: string | null;
  labelSource: "user" | "roomplan-section" | "none";
  polygon: Array<Array<number>>;
  areaM2: number;
  heightM?: number | null;
  floorIndex: number;
  openings?: Array<VastuRoomCaptureRoomsItemOpeningsItem>;
}
export interface VastuRoomCaptureQuality {
  polygonClosure: boolean;
  closureGapM?: number | null;
  pointCloudDensity?: number | null;
  pointCloudDensityBasis: "feature-points" | "lidar-depth" | "none";
  coveragePercent?: number | null;
  scanDurationSec?: number | null;
  scannedAreaM2?: number | null;
  roomCount: number;
  expectedRoomCount?: number | null;
  roomsTagged: number;
  gpsConfidence?: number | null;
}
export interface VastuRoomCapture {
  schema: "vedika.roomCapture/1";
  captureId: string;
  capturedAtEpoch: number;
  device: VastuRoomCaptureDevice;
  frame: VastuRoomCaptureFrame;
  outline: VastuRoomCaptureOutline;
  rooms: Array<VastuRoomCaptureRoomsItem>;
  quality: VastuRoomCaptureQuality;
  attestation: "caller-reported";
}
/** Optional native-app device attestation proof; see `ar/attestation/challenge`. */
export interface VastuDeviceAttestation {
  platform: "ios" | "android";
  challenge: string;
  /** iOS: base64 App Attest key identifier. */
  keyId?: string;
  /** iOS first use: base64 attestation object. */
  attestationObject?: string;
  /** iOS later use: base64 assertion. */
  assertion?: string;
  /** Android: Play Integrity token. */
  integrityToken?: string;
}
export interface VastuArAttestationChallengeRequest extends VastuUsageAttribution {
  platform: "ios" | "android";
}
export interface VastuArCaptureMergeRequestLinksItemControlPointsItem {
  fromXY: Array<number>;
  toXY: Array<number>;
}

export interface VastuArCaptureMergeRequestLinksItemSharedDoorsItem {
  fromXY: Array<number>;
  toXY: Array<number>;
}

export interface VastuArCaptureMergeRequestFloorsItem {
  floorIndex: number;
  elevationM: number;
  originXY: Array<number>;
  bearingDeg: number;
}

export interface VastuArCaptureMergeRequestCapturesItem {
  id: string;
  floorIndex: number;
  payload: VastuRoomCapture;
}

export interface VastuArCaptureMergeRequestLinksItem {
  fromCaptureId: string;
  toCaptureId: string;
  controlPoints?: Array<VastuArCaptureMergeRequestLinksItemControlPointsItem>;
  sharedDoors?: Array<VastuArCaptureMergeRequestLinksItemSharedDoorsItem>;
}

export interface VastuPlotFromSurveyRequestControlPointsItem {
  units?: string;
  id: string;
  xy: Array<number>;
}

export interface VastuArCaptureMergeRequest extends VastuUsageAttribution {
  maxChargeUsd?: string;
  captures: Array<VastuArCaptureMergeRequestCapturesItem>;
  links: Array<VastuArCaptureMergeRequestLinksItem>;
  floors: Array<VastuArCaptureMergeRequestFloorsItem>;
  toleranceM: number;
}

export interface VastuPlotFromSurveyRequest extends VastuUsageAttribution {
  maxChargeUsd?: string;
  crs: string;
  units: string;
  boundary: Array<Array<number>>;
  controlPoints?: Array<VastuPlotFromSurveyRequestControlPointsItem>;
  origin?: Array<number>;
}

export interface VastuOptimizationConstraintsWetShaftsItem {
  id: string;
  polygon: Array<Array<number>>;
  roomIds?: Array<string>;
  maxDistanceM?: number;
}

export interface VastuOptimizationConstraintsPlumbingStacksItem {
  id: string;
  polygon: Array<Array<number>>;
  roomIds?: Array<string>;
  maxDistanceM?: number;
}

export interface VastuOptimizationConstraintsColumnsItem {
  id?: string;
  polygon: Array<Array<number>>;
}

export interface VastuOptimizationConstraintsLoadBearingWallsItem {
  id?: string;
  polygon: Array<Array<number>>;
}

export interface VastuOptimizationConstraints {
  lockedRooms?: Array<string>;
  wetShafts?: Array<VastuOptimizationConstraintsWetShaftsItem>;
  plumbingStacks?: Array<VastuOptimizationConstraintsPlumbingStacksItem>;
  loadBearingWalls?: Array<VastuOptimizationConstraintsLoadBearingWallsItem>;
  columns?: Array<VastuOptimizationConstraintsColumnsItem>;
  minSizes?: Record<string, VastuJsonValue>;
}

export interface VastuArRoomCaptureRequest extends VastuUsageAttribution {
  headingErrorDeg?: number;
  positionErrorM?: number;
  capture: VastuRoomCapture;
  zoneResolution?: 8 | 16 | 32;
  deviceAttestation?: VastuDeviceAttestation;
}
export interface VastuScanSnapshotRoomsItem {
  roomType: string;
  zone: string;
}
export interface VastuScanTelemetry {
  pointCloudDensity: number;
  polygonClosure: boolean;
  compassConfidence: number;
  gpsConfidence: number;
  roomsTagged: number;
  scanDurationSec: number;
  scannedAreaM2: number;
  roomCount?: number;
  expectedRoomCount?: number;
}
export interface VastuScanSnapshot {
  inputSource: "self-reported" | "plan-derived" | "device-reported";
  rooms?: Array<VastuScanSnapshotRoomsItem>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  telemetry?: VastuScanTelemetry;
  capture?: VastuRoomCapture;
}
export interface VastuScansSaveRequest extends VastuUsageAttribution {
  scanId: string;
  propertyId: string;
  title: string;
  retentionDays: number;
  snapshot: VastuScanSnapshot;
  /** Accepted only with `snapshot.capture`; verified before storage and billing, never stored. */
  deviceAttestation?: VastuDeviceAttestation;
}
export interface VastuScansRetrieveRequest extends VastuUsageAttribution {
  requestId: string;
  scanId: string;
}
export interface VastuScansListRequest extends VastuUsageAttribution {
  requestId: string;
  limit: number;
  cursor?: string | null;
}
export interface VastuScansDeleteRequest extends VastuUsageAttribution {
  scanId: string;
}
export interface VastuScansTimelapseRequest extends VastuUsageAttribution {
  requestId: string;
  scanIds: Array<string>;
}

export interface VastuArScanQualityRequest extends VastuUsageAttribution {
  "pointCloudDensity"?: number;
  "polygonClosure"?: boolean;
  "roomsTagged"?: number | boolean;
  "compassConfidence"?: number;
  "gpsConfidence"?: number;
  "scanDurationSec"?: number;
  "scannedAreaM2"?: number;
  "roomCount"?: number;
  "expectedRoomCount"?: number;
  "pointCloudDensityPerM2"?: number;
  "polygonClosed"?: boolean;
  "coveragePercent"?: number;
  "pointCloudDensityBasis"?: "feature-points" | "lidar-depth" | "none" | null;
  "deviceAttestation"?: VastuDeviceAttestation;
}
export interface VastuArTrueNorthCalibrateRequest extends VastuUsageAttribution {
  "lat": number;
  "lon": number;
  "datetime": string;
  "deviceHeadingAtSunDeg": number;
  "deviceHeadingAccuracyDeg"?: number;
  "headingSampleAgeMs"?: number;
}
/** Retain this key when retrying a logical call after restarting the client. */
export interface VastuCallOptions extends VastuUsageAttribution {
  idempotencyKey?: string;
}

export interface VastuAssessmentsRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  rulesVersion?: string;
  receipt?: boolean;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "inputSource": string;
  "rooms"?: Array<{ "roomType": string; "zone": string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "plotPolygon"?: Array<Array<number>>;
  "doorXY"?: Array<number>;
  "bearingDeg"?: number;
  "confidence"?: number;
  "pointCloudDensity"?: number;
  "polygonClosure"?: boolean;
  "roomsTagged"?: boolean;
  "compassConfidence"?: number;
  "gpsConfidence"?: number;
  "scanDurationSec"?: number;
  "scannedAreaM2"?: number;
}
/** One to twenty items. Item IDs must be unique; retain the caller key for retries. */
export interface VastuAssessmentsBatchRequest extends VastuUsageAttribution {
  items: Array<{ id: string; assessment: VastuAssessmentsRequest }>;
}


/** Lifecycle of an async Vastu job. */
export type VastuJobStatus = 'queued' | 'running' | 'completed' | 'partial' | 'failed' | 'cancelled';
/** One flat of a building: its plan by the name under `plans`, how it stands, and the other fields of the operation. */
export interface VastuJobsFlat {
  plan: string | VastuHomePlan;
  /** Mirrored first (left and right of the drawing changed over), then turned clockwise by 0 up to 360 degrees. */
  placed?: { mirrored?: boolean; turnedDeg?: number };
  inputSource?: string;
  [field: string]: unknown;
}
/**
 * Queue 1 to 1,000 assessment inputs (POST /v2/vastu/jobs). The call requires a
 * caller-retained `Idempotency-Key`: the same key and body return the same jobId.
 */
export interface VastuJobsRequest extends VastuUsageAttribution {
  operation: 'assessments' | 'plan-analyze' | 'plan-report';
  items: Array<{ id: string; input: VastuAssessmentsRequest | VastuPlanAnalyzeRequest | VastuPlanReportRequest | VastuJobsFlat }>;
  /** Plans that several items share, by a name you choose. An item sends that name as `input.plan`. */
  plans?: Record<string, VastuHomePlan>;
  /** An active webhook on this account that receives the final job event. */
  webhookId?: string;
}
export interface VastuJobResultItem {
  artifacts?: Array<{artifactId: string; jobId: string; itemId: string; contentType: string; filename: string; content: string}>;
  id: string;
  index: number;
  /** The HTTP status the single-item call would have returned. */
  status: number;
  code?: string | null;
  /** The exact single-item response envelope, including its billing block. */
  response: Record<string, unknown>;
}
/** The submit data with its sandbox preview typed as result items. */
export interface VastuJobSubmitResult extends Omit<VastuJobSubmitData, 'preview'> { preview?: VastuJobResultItem[] }
/** One page of results with the items typed. */
export interface VastuJobResultsPage extends Omit<VastuJobResultsData, 'results'> { results: VastuJobResultItem[] }
export interface VastuJobsResponse { success: true; data: VastuJobSubmitResult }
export interface VastuJobsIdResponse { success: true; data: VastuJobStatusData }
export interface VastuJobsIdResultsResponse { success: true; data: VastuJobResultsPage }
export interface VastuJobsIdCancelResponse { success: true; data: VastuJobStatusData }
/** Options for reading a page of job results. Cursor pagination only; there is no offset. */
export interface VastuJobResultsOptions {
  cursor?: string;
}

/** Response of POST /api/v1/vastu/chat/uploads. Pass `uploadId` as `reportRef.id`. */
/** A PDF to upload as a report (a Node `Buffer` is a `Uint8Array`). */
export interface VastuChatUploadFile {
  data: Uint8Array | ArrayBuffer;
  /** Defaults to `report.pdf`. */
  filename?: string;
}

export interface VastuAuditFloorPlanDetailedRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  merchantCatalogId?: string;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "plotPolygon"?: Array<Array<number>>;
  "bearingDeg"?: number;
}
export interface VastuAuditFloorPlanRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  merchantCatalogId?: string;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "text"?: string;
}
export interface VastuAuditSingleRoomRequest extends VastuUsageAttribution {
  merchantCatalogId?: string;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "roomType": string;
  "zone": string;
}
export interface VastuCompareBeforeAfterRemedyRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "text"?: string;
  "remedies": Array<{ "room"?: string; "name"?: string; "roomType"?: string; "toZone": string; "zone"?: string; }>;
}
export interface VastuCompoundWallAnalysisRequest extends VastuUsageAttribution {
  "walls"?: Array<Record<string, VastuJsonValue>> | Record<string, VastuJsonValue>;
}
export interface VastuDirectionAuspiciousFacingRequest extends VastuUsageAttribution {
  headingErrorDeg?: number;
  positionErrorM?: number;
  "purpose": string;
  "occupant"?: string;
}
export interface VastuDirectionCorrectRequest extends VastuUsageAttribution {
  headingErrorDeg?: number;
  positionErrorM?: number;
  "direction": string;
  "lat": number;
  "lon": number;
  "date"?: string;
}
export interface VastuDirectionDeclinationRequest extends VastuUsageAttribution {
  headingErrorDeg?: number;
  positionErrorM?: number;
  "lat": number;
  "lon": number;
  "date"?: string;
}
export interface VastuDirectionSunPathRequest extends VastuUsageAttribution {
  headingErrorDeg?: number;
  positionErrorM?: number;
  "lat": number;
  "lon": number;
  "date"?: string;
}
export interface VastuDirectionZoneFromBearingRequest extends VastuUsageAttribution {
  headingErrorDeg?: number;
  positionErrorM?: number;
  "bearingDeg": number;
}
export interface VastuElementsBalanceSuggestRequest extends VastuUsageAttribution {
  headingErrorDeg?: number;
  positionErrorM?: number;
  "distribution"?: Record<string, VastuJsonValue>;
  "deficient"?: Array<string>;
  "excess"?: Array<string>;
}
export interface VastuElementsDistributionRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
}
export interface VastuEntranceObstructionCheckRequest extends VastuUsageAttribution {
  headingErrorDeg?: number;
  positionErrorM?: number;
  "feature": string;
  "houseHeightMeters"?: number;
  "distanceMeters"?: number;
}
export interface VastuEntrancePadaRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "plotPolygon"?: Array<Array<number>>;
  "doorXY"?: Array<number>;
  "bearingDeg"?: number;
}
export interface VastuEntranceRecommendRequest extends VastuUsageAttribution {
  headingErrorDeg?: number;
  positionErrorM?: number;
  "facing": string;
}
export interface VastuFloorLevelAnalysisRequest extends VastuUsageAttribution {
  "levels"?: Array<Record<string, VastuJsonValue>> | Record<string, VastuJsonValue>;
}
export interface VastuFusionChartRequest extends VastuUsageAttribution {
  "datetime": string;
  "latitude": number;
  "longitude": number;
  "timezone"?: string;
  "facing"?: string;
}
export interface VastuMandalaProject81PadaRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "plotPolygon"?: Array<Array<number>>;
  "bearingDeg"?: number;
  "doorXY"?: Array<number>;
}
export interface VastuMandalaProject9ZoneRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "plotPolygon"?: Array<Array<number>>;
  "bearingDeg"?: number;
  "doorXY"?: Array<number>;
}
export interface VastuMandalaProjectBrahmasthanRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "plotPolygon"?: Array<Array<number>>;
  "bearingDeg"?: number;
  "doorXY"?: Array<number>;
}
export interface VastuMultiStoreyFloorRulesRequest extends VastuUsageAttribution {
  "floors": number;
}
export interface VastuPlacementBalconyRequest extends VastuUsageAttribution {
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuPlacementBorewellRequest extends VastuUsageAttribution {
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuPlacementGardenRequest extends VastuUsageAttribution {
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuPlacementGeneratorElectricalRequest extends VastuUsageAttribution {
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuPlacementMainGateRequest extends VastuUsageAttribution {
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "facing": string;
  "direction"?: string;
  "zone"?: string;
  "pada"?: number;
}
export interface VastuPlacementOverheadTankRequest extends VastuUsageAttribution {
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuPlacementSepticTankRequest extends VastuUsageAttribution {
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuPlacementTreeRequest extends VastuUsageAttribution {
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuPlacementWellRequest extends VastuUsageAttribution {
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuPlacementWindowRequest extends VastuUsageAttribution {
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuPlanAnalyzeRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  merchantCatalogId?: string;
  rulesVersion?: string;
  receipt?: boolean;
  units?: VastuPlanUnits;
  inputUnits?: VastuPlanUnits;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "fittings"?: { "bedHead"?: string; "cook"?: string; "toiletSeat"?: string; "prayer"?: string; "desk"?: string; }; "polygon"?: Array<Array<number>>; "holes"?: Array<Array<Array<number>>>; "multipolygons"?: Array<VastuPlanRegion>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "plot"?: Record<string, VastuJsonValue>;
  "zoneResolution"?: 8 | 16 | 32;
}
export interface VastuPlanFromRequirementsRequest extends VastuUsageAttribution {
  merchantCatalogId?: string;
  units?: VastuPlanUnits;
  inputUnits?: VastuPlanUnits;
  plotPolygon?: Array<[number, number] | { x: number; y: number }>;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "plot": { "width"?: number; "length"?: number; "facing"?: string; "polygon"?: Array<Array<number>>; "holes"?: Array<Array<Array<number>>>; "multipolygons"?: Array<VastuPlanRegion>; "setbacks"?: { "front"?: number; "rear"?: number; "left"?: number; "right"?: number; }; };
  "entrance"?: Record<string, VastuJsonValue>;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "holes"?: Array<Array<Array<number>>>; "multipolygons"?: Array<VastuPlanRegion>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "requirements"?: Record<string, VastuJsonValue>;
  "parking"?: Record<string, VastuJsonValue>;
  "staircase"?: Record<string, VastuJsonValue>;
  "lift"?: Record<string, VastuJsonValue>;
  "variants"?: number;
  "variantSvg"?: boolean;
  "includeSvg"?: boolean;
}
export interface VastuPlanGenerateRequest extends VastuUsageAttribution {
  merchantCatalogId?: string;
  units?: VastuPlanUnits;
  inputUnits?: VastuPlanUnits;
  plotPolygon?: Array<[number, number] | { x: number; y: number }>;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "plot": { "width"?: number; "length"?: number; "facing"?: string; "polygon"?: Array<Array<number>>; "holes"?: Array<Array<Array<number>>>; "multipolygons"?: Array<VastuPlanRegion>; "setbacks"?: { "front"?: number; "rear"?: number; "left"?: number; "right"?: number; }; };
  "entrance"?: Record<string, VastuJsonValue>;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "holes"?: Array<Array<Array<number>>>; "multipolygons"?: Array<VastuPlanRegion>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "requirements"?: Record<string, VastuJsonValue>;
  "parking"?: Record<string, VastuJsonValue>;
  "staircase"?: Record<string, VastuJsonValue>;
  "lift"?: Record<string, VastuJsonValue>;
  "variants"?: number;
  "variantSvg"?: boolean;
  "includeSvg"?: boolean;
}
export interface VastuPlanOptimizeRequest extends VastuUsageAttribution {
  merchantCatalogId?: string;
  units?: VastuPlanUnits;
  inputUnits?: VastuPlanUnits;
  plotPolygon?: Array<[number, number] | { x: number; y: number }>;
  lockedRooms?: Array<string>;
  wetShafts?: Array<Record<string, VastuJsonValue>>;
  plumbingStacks?: Array<Record<string, VastuJsonValue>>;
  loadBearingWalls?: Array<Record<string, VastuJsonValue>>;
  columns?: Array<Record<string, VastuJsonValue>>;
  minSizes?: Record<string, VastuJsonValue>;
  constraints?: VastuOptimizationConstraints;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms": Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "holes"?: Array<Array<Array<number>>>; "multipolygons"?: Array<VastuPlanRegion>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "plot"?: Record<string, VastuJsonValue>;
  "includeSvg"?: boolean;
}
export interface VastuPlanReportRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  "rooms"?: Array<{ "name"?: string; "room"?: string; "roomType"?: string; "label"?: string; "zone"?: string; "direction"?: string; "fittings"?: { "bedHead"?: string; "cook"?: string; "toiletSeat"?: string; "prayer"?: string; "desk"?: string; }; "x"?: number; "y"?: number; "w"?: number; "h"?: number; "width"?: number; "height"?: number; "polygon"?: Array<VastuJsonValue>; "outline"?: Array<VastuJsonValue>; "holes"?: Array<Array<Array<number>>>; "multipolygons"?: Array<VastuPlanRegion>; "area"?: number; "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  units?: VastuPlanUnits;
  inputUnits?: VastuPlanUnits;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "plot"?: Record<string, VastuJsonValue>;
  "format"?: "json" | "html" | "pdf";
  "brand"?: { "reportTitle"?: string; "generatedFor"?: string; };
  "reportTitle"?: string;
  "generatedFor"?: string;
  "tenantName"?: string;
  "composition"?: { "sections"?: Array<"summary" | "facing" | "plot-shape" | "compliance" | "rooms" | "zones" | "defects" | "remedies" | "elements" | "sources">; "intro"?: string | null; "outro"?: string | null; "ctaBlocks"?: Array<{ "label": string; "link": string; "phone"?: string | null; }>; };
  "merchantCatalogId"?: string;
}
export interface VastuPlanImportImageRequest extends VastuUsageAttribution {
  units?: VastuPlanUnits;
  inputUnits?: VastuPlanUnits;
  fileBase64: string;
  northBearingDeg?: number;
  scaleMetersPerUnit?: number;
  scaleInputUnitsPerUnit?: number;
}
export interface VastuPlanImportPdfRequest extends VastuPlanImportImageRequest { page: number; }
export type VastuPlanImportImageResponse = VastuResponse<VastuPlanImportData>;
export type VastuPlanImportPdfResponse = VastuResponse<VastuPlanImportData>;
/** A plan file and the Vastu report to make from it. */
export type VastuPlanInstantReportRequest = VastuUsageAttribution & {
  /** The body of the report call, without property: the plan file is the property. */
  report: { reportType: string; lang?: string; branding?: Record<string, VastuJsonValue>; [option: string]: VastuJsonValue | undefined };
  /** Which floor the report is about, when the file has more than one. */
  storey?: string | number;
} & (
  | { format: 'image'; plan: VastuPlanImportImageRequest }
  | { format: 'pdf'; plan: VastuPlanImportPdfRequest }
  | { format: 'dxf'; plan: VastuPlanImportDxfRequest }
  | { format: 'ifc'; plan: VastuPlanImportIfcRequest }
);
export type VastuPlanInstantReportResponse = VastuResponse<VastuPlanInstantReportData>;

export interface VastuPlanUploadRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  merchantCatalogId?: string;
  units?: VastuPlanUnits;
  inputUnits?: VastuPlanUnits;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "fittings"?: { "bedHead"?: string; "cook"?: string; "toiletSeat"?: string; "prayer"?: string; "desk"?: string; }; "polygon"?: Array<Array<number>>; "holes"?: Array<Array<Array<number>>>; "multipolygons"?: Array<VastuPlanRegion>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "layout"?: Record<string, VastuJsonValue>;
  "asciiGrid"?: string;
  "plot"?: Record<string, VastuJsonValue>;
}
export interface VastuPlotExtensionsCutsRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "plotPolygon"?: Array<Array<number>>;
  "length"?: number;
  "width"?: number;
}
export interface VastuPlotOrientationRequest extends VastuUsageAttribution {
  headingErrorDeg?: number;
  positionErrorM?: number;
  "facingBearingDeg"?: number;
  "bearingDeg"?: number;
}
export interface VastuPlotRatioRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "plotPolygon"?: Array<Array<number>>;
  "bearingDeg"?: number;
  "doorXY"?: Array<number>;
}
export interface VastuPlotRoadOrientationRequest extends VastuUsageAttribution {
  headingErrorDeg?: number;
  positionErrorM?: number;
  "roads"?: Array<string>;
  "roadSides"?: Array<string>;
  "veedhiShoola"?: string;
  "tPointFrom"?: string;
  "roadThrustFrom"?: string;
}
/** A home as plan/import-dxf, plan/import-image, plan/import-pdf, one storey of plan/import-ifc or plan/generate returned it. */
export type VastuHomePlan = Record<string, unknown>;
export interface VastuPlotShapeRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "plotPolygon"?: Array<Array<number>>;
  "bearingDeg"?: number;
  "doorXY"?: Array<number>;
}
export interface VastuPlotSlopeRequest extends VastuUsageAttribution {
  headingErrorDeg?: number;
  positionErrorM?: number;
  "slopeDirection"?: string;
  "lowSide"?: string;
  "lowCorner"?: string;
  "slopeBearingDeg"?: number;
}
export interface VastuRoomBedroomRequest extends VastuUsageAttribution {
  merchantCatalogId?: string;
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuRoomDiningRequest extends VastuUsageAttribution {
  merchantCatalogId?: string;
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuRoomKitchenRequest extends VastuUsageAttribution {
  merchantCatalogId?: string;
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuRoomLivingRequest extends VastuUsageAttribution {
  merchantCatalogId?: string;
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuRoomPoojaRequest extends VastuUsageAttribution {
  merchantCatalogId?: string;
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuRoomStaircaseRequest extends VastuUsageAttribution {
  merchantCatalogId?: string;
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuRoomStoreRequest extends VastuUsageAttribution {
  merchantCatalogId?: string;
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuRoomStudyRequest extends VastuUsageAttribution {
  merchantCatalogId?: string;
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuRoomToiletRequest extends VastuUsageAttribution {
  merchantCatalogId?: string;
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuRoomWaterStorageRequest extends VastuUsageAttribution {
  merchantCatalogId?: string;
  pointXY?: Array<number>;
  plotPolygon?: Array<Array<number>>;
  bearingDeg?: number;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "zone"?: string;
  "direction"?: string;
  "proposedZone"?: string;
  "proposedDirection"?: string;
  "placement"?: string;
  "latitude"?: number;
  "longitude"?: number;
}
export interface VastuScoreComplianceIndexRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  rulesVersion?: string;
  receipt?: boolean;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "plot"?: Record<string, VastuJsonValue>;
}
export interface VastuScoreOverallRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  rulesVersion?: string;
  receipt?: boolean;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "plot"?: Record<string, VastuJsonValue>;
}
export interface VastuScoreZoneWiseRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  rulesVersion?: string;
  receipt?: boolean;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "plot"?: Record<string, VastuJsonValue>;
}
export interface VastuSpecializedCommercialRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "facing"?: string;
  "buildingFacing"?: string;
  "lat"?: number;
  "lon"?: number;
}
export interface VastuSpecializedEducationalRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "facing"?: string;
  "buildingFacing"?: string;
  "lat"?: number;
  "lon"?: number;
}
export interface VastuSpecializedFactoryRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "facing"?: string;
  "buildingFacing"?: string;
  "lat"?: number;
  "lon"?: number;
}
export interface VastuSpecializedHospitalRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "facing"?: string;
  "buildingFacing"?: string;
  "lat"?: number;
  "lon"?: number;
}
export interface VastuSpecializedResidentialRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "facing"?: string;
  "buildingFacing"?: string;
  "lat"?: number;
  "lon"?: number;
}
export interface VastuSpecializedRestaurantRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "facing"?: string;
  "buildingFacing"?: string;
  "lat"?: number;
  "lon"?: number;
}
export interface VastuSpecializedTempleRequest extends VastuUsageAttribution {
  /** The home as an earlier call returned it. Send it instead of the fields that describe the home. */
  plan?: VastuHomePlan;
  headingErrorDeg?: number;
  positionErrorM?: number;
  "rooms"?: Array<{ "name": string; "roomType"?: string; "zone"?: string; "direction"?: string; "polygon"?: Array<Array<number>>; "area"?: number;  "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "facing"?: string;
  "buildingFacing"?: string;
  "lat"?: number;
  "lon"?: number;
}
export interface VastuTimingBhumiPujanRequest extends VastuUsageAttribution {
  "latitude": number;
  "longitude": number;
  "datetime"?: string;
  "date"?: string;
  "time"?: string;
  "timezone"?: string;
  "windowDays"?: number;
}
export interface VastuTimingConstructionStartRequest extends VastuUsageAttribution {
  "latitude": number;
  "longitude": number;
  "datetime"?: string;
  "date"?: string;
  "time"?: string;
  "timezone"?: string;
  "windowDays"?: number;
}
export interface VastuTimingGrihapraveshRequest extends VastuUsageAttribution {
  "latitude": number;
  "longitude": number;
  "datetime"?: string;
  "date"?: string;
  "time"?: string;
  "timezone"?: string;
  "windowDays"?: number;
}
export interface VastuTimingVastuShantiRequest extends VastuUsageAttribution {
  "latitude": number;
  "longitude": number;
  "datetime"?: string;
  "date"?: string;
  "time"?: string;
  "timezone"?: string;
  "windowDays"?: number;
}
// BEGIN GENERATED VASTU RESPONSE DATA
export interface VastuAssessmentBadgeEligibility {
  "inputSource": "seller-supplied" | "plan-derived" | "measured";
  "badge": "plan-derived" | "measured" | null;
  "eligible": boolean;
  "variant": "standard" | "low_confidence" | null;
  "confidence"?: number;
  "fullBadgeThreshold"?: number;
  "minimumConfidence"?: number;
  "reason": string;
}
export interface VastuArAnchorRecommendationsData {
  "anchors": Array<{ "id": string; "zone": "NW" | "N" | "NE" | "W" | "CENTER" | "E" | "SW" | "S" | "SE"; "deity": string; "deityClassification"?: "classical" | "convention"; "deitySource"?: string; "planPosition": Array<number>; "worldPosition": Array<number>; "normal": Array<number>; "insidePlot": true; }>;
  "omittedZones": Array<"NW" | "N" | "NE" | "W" | "CENTER" | "E" | "SW" | "S" | "SE">;
  "planToWorld": VastuJsonValue;
  "bearingDeg": number;
  "bearingAssumedNorth": false;
  "physicalRegistrationVerified": false;
  "physicalNorthVerified": false;
  "sources": Array<string>;
  "verified": false;
  "provenance": VastuJsonValue;
  "computed": true;
  "physicalCoverageVerified": false;
  "coordinateNote": string;
  "omissionNote": string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuArAttestationChallengeData {
  "challenge": string | null;
  "expiresAtEpoch": number | null;
  "ttlSeconds": 300 | null;
  "singleUse": true;
  "deviceAttestation": { "status": "challenge_issued" | "not_configured"; "platform": "ios" | "android"; };
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuArCaptureMergeData {
  "method": "capture-merge";
  "frame": Record<string, VastuJsonValue>;
  "rooms": Array<Record<string, VastuJsonValue>>;
  "outlines": Array<Record<string, VastuJsonValue>>;
  "registrations": Array<Record<string, VastuJsonValue>>;
  "pairResiduals": Array<{ "controlCount"?: number; "rmsResidualM": number; "maxResidualM": number; "fromCaptureId": string; "toCaptureId": string; }>;
  "unresolvedAlignmentErrors": Array<string>;
  "floorStack": Array<Record<string, VastuJsonValue>>;
  "toleranceM": number;
  "alignmentMethod": string;
  "pricing"?: { "computedPriceUsd": string; "settledChargeUsd": string; "settlement": string; };
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuArDeityIconsData {
  "icons": Array<{ "zone": "NW" | "N" | "NE" | "W" | "CENTER" | "E" | "SW" | "S" | "SE"; "deity": string; "deityClassification"?: "classical" | "convention"; "deitySource"?: string; "kind": "typographic-nameplate"; "png": VastuJsonValue; "svg": VastuJsonValue; "width": number; "height": number; }>;
  "verified": false;
  "provenance": VastuJsonValue;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuArHeatmapRasterData {
  "mask": number;
  "texture": VastuJsonValue;
  "maskBitOrder": Array<"NW" | "N" | "NE" | "W" | "CENTER" | "E" | "SW" | "S" | "SE">;
  "zones": Array<{ "zone": "NW" | "N" | "NE" | "W" | "CENTER" | "E" | "SW" | "S" | "SE"; "deity": string; "deityClassification"?: "classical" | "convention"; "deitySource"?: string; "disturbed": boolean; "observed": boolean; "roomCount": number; }>;
  "observedZones": Array<"NW" | "N" | "NE" | "W" | "CENTER" | "E" | "SW" | "S" | "SE">;
  "unobservedZones": Array<"NW" | "N" | "NE" | "W" | "CENTER" | "E" | "SW" | "S" | "SE">;
  "mandalaProjection": Record<string, VastuJsonValue> | null;
  "bearingAssumedNorth": boolean;
  "completeness": { "status": "partial" | "computed_from_supplied_input"; "computedComponents": Array<string>; "missingInputs": Array<string>; "projectedCellCount": number; "physicalCoverageVerified": false; "note": string; };
  "sources": Array<string>;
  "physicalCoverageVerified": false;
  "verified": false;
  "provenance": VastuJsonValue;
  "legend": { "disturbed": { "color": string; "meaning": string; }; "neutral": { "color": string; "meaning": string; }; "observed": string; };
  "computed": true;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuArRoomCaptureData {
  "method": "room-capture";
  "schema": "vedika.roomCapture/1";
  "capture": { "captureId": string; "capturedAtEpoch": number; "device": Record<string, VastuJsonValue>; "north": Record<string, VastuJsonValue>; "floorIndex": number; "outline": { "polygon": Array<Array<number>>; "source": "traced"; "width": number; "length": number; "areaM2": number; "geometry"?: { "polygon"?: VastuJsonValue; "holes"?: Array<VastuJsonValue>; "multipolygons"?: Array<VastuJsonValue>; }; }; "originShiftM": Array<number>; "misfitM"?: number; "roomCount": number; "openingCount": number; "units"?: "m"; "inputUnits"?: "m" | "ft" | "mm" | "in" | "metres"; };
  "rooms": Array<{ "id": string; "label": string | null; "roomType": string | null; "zone": "NW" | "N" | "NE" | "W" | "CENTER" | "E" | "SW" | "S" | "SE"; "zoneBasis": string; "areaM2": number; "centroid": Array<number>; "heightM": number | null; "openingCount": number; "polygon": Array<Array<number>>; "geometry"?: { "polygon"?: VastuJsonValue; "holes"?: Array<VastuJsonValue>; "multipolygons"?: Array<VastuJsonValue>; }; }>;
  "derivedRequests": { "planAnalyze": VastuJsonValue; "auditFloorPlanDetailed": VastuJsonValue; "scanQuality": VastuJsonValue; "anchorRecommendations": VastuJsonValue | null; };
  "planAnalysis": VastuJsonValue;
  "audit": VastuJsonValue;
  "scanQuality": VastuJsonValue;
  "anchorRecommendations": VastuJsonValue | null;
  "completeness": { "acceptForAudit": boolean; "labelledRooms": number; "unlabelledRooms": Array<string>; "missing": Array<string>; "warnings": Array<string>; };
  "sources": Array<string>;
  "verified": false;
  "captureVerification": "unverified-caller-input";
  "attestation": "caller-reported";
  "note": string;
  "deviceAttestation": VastuJsonValue;
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "auditStatus"?: { "status": "accepted" | "provisional"; "reasons": Array<string>; };
  "remedySteps"?: Array<VastuRemedySteps>;
}
export interface VastuArScanQualityData {
  "grade": "A" | "B" | "C" | "D" | "F" | null;
  "score": number | null;
  "missingData": Array<string>;
  "warnings": Array<string>;
  "reScanSuggestions": Array<string>;
  "dimensions": { "pointCloudDensity": { "score": number | null; "reason": string; "status": "reported" | "unknown"; "basis": "feature-points" | "lidar-depth" | "none" | "unreported"; }; "polygonClosure": { "score": number | null; "reason": string; "status": "reported" | "unknown"; }; "compassConfidence": { "score": number | null; "reason": string; "status": "reported" | "unknown"; }; "gpsConfidence": { "score": number | null; "reason": string; "status": "reported" | "unknown"; }; "roomsTagged": { "score": number | null; "reason": string; "status": "reported" | "unknown"; }; "coverage": { "score": number | null; "reason": string; "status": "reported" | "unknown"; "basis": "reported-percent" | "duration-area-proxy" | "unknown"; }; };
  "acceptForAudit": boolean;
  "sources": Array<string>;
  "verified": boolean;
  "roomsTaggedCount": number | null;
  "unreportedDimensions": Array<string>;
  "roomCount": number | null;
  "roomCoverage": { "expectedRoomCount": number | null; "percent": number | null; "status": "complete" | "partial" | "invalid" | "unknown"; "scope": "caller-declared-room-set"; };
  "scoreScope": "reported-scan-telemetry";
  "evidenceSource": "caller-reported";
  "sensorAttestation": false;
  "limitations": string;
  "deviceAttestation"?: VastuJsonValue;
  "deviceAttested"?: true;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "receipt"?: { "format": "JWS"; "token": string; "verifyUrl": string; "keyUrl": string; };
  "gradeStatus"?: "computed" | "accepted" | "provisional";
  "gradeReasons"?: Array<string>;
}
export interface VastuArTrueNorthData {
  "input": { "lat": number; "lon": number; "datetime": string; "deviceHeadingAtSunDeg": number; };
  "sunAzimuthTrueDeg": number;
  "solarElevationDeg": number;
  "offsetDeg": number;
  "headingCorrection": string;
  "reliable": boolean;
  "reason": string;
  "sources": Array<string>;
  "verified": boolean;
  "solarGeometryReliable": boolean;
  "headingQuality": { "accuracyDeg": number | null; "sampleAgeMs": number | null; "maxAccuracyDeg": 11.25; "maxSampleAgeMs": 4000; "reliable": boolean; "basis": string; };
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuArYantraMeshesData {
  "name": string;
  "format": "gltf" | "usdz";
  "asset": VastuJsonValue;
  "dimensionsMetres": Array<number>;
  "geometry": { "vertices": number; "triangles": number; "upAxis": string; "northAxis": string; "eastAxis": string; "units": "metres"; };
  "ritualDesign": false;
  "remedyEfficacyClaimed": false;
  "verified": false;
  "provenance": VastuJsonValue;
  "assetId": "nine-zone-mandala";
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuArZoneTexturesData {
  "png": VastuJsonValue;
  "svg": VastuJsonValue;
  "width": number;
  "height": number;
  "cells": Array<{ "contentInsetPixels": number; "devata": string; "gltfUvBoundsTopLeft": Array<number>; "maskBit": number; "pixelBoundsExclusive": Array<number>; "usdUvBoundsBottomLeft": Array<number>; "zone": "NW" | "N" | "NE" | "W" | "CENTER" | "E" | "SW" | "S" | "SE"; }>;
  "verified": false;
  "provenance": VastuJsonValue;
  "pixelBoundsConvention": string;
  "gltfUvOrigin": string;
  "usdUvOrigin": string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuArchiveDeleteData {
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "propertyId": string;
  "deleted": boolean;
  "exportDeleted": boolean;
  "linkedScanIds": Array<string>;
  "linkedAssessmentIds": Array<string>;
  "erasureStatus"?: "pending" | "completed";
  "erasureReceipt"?: { "schemaVersion": 1; "propertyId": string; "status": "completed"; "scope": "active-property-storage"; "completedAt": string; "removed": Array<{ "kind": string; "recordId"?: string; "artifactId"?: string; "artifactHash"?: string; "versionHash"?: string; "deleteMarker"?: boolean; "versionCount"?: number; "deleteMarkerCount"?: number; "versionsSha256"?: string; }>; "retained": Array<{ "kind": string; "purpose": string; }>; "backupRetentionDays": number; "backupPolicy": string; "hashAlgorithm": "SHA-256"; "receiptHash": string; "linkedScanIds"?: Array<string>; "linkedAssessmentIds"?: Array<string>; "deletedByAccountHash": string; "deletedAtEpoch": number; "revisionId"?: string; "receiptId"?: string; };
  "retryAfterEpoch"?: number;
  "revisionId"?: string;
  "replayed"?: boolean;
  "receiptId"?: string;
  "receiptStatus"?: "pending" | "completed";
  "readReceipt"?: string;
}
export interface VastuArchiveExportData {
  "propertyId": string;
  "downloadUrl": string;
  "expiresInSeconds": 3600;
  "expiresAtEpoch": number;
  "sizeBytes": number;
  "linkedScanIds": Array<string>;
  "linkedAssessmentIds": Array<string>;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuArchiveSummaryData {
  "propertyId": string;
  "archiveTier": { "months": number; "storedBytes": number; "priceCents": number; "setAtEpoch": number; "retainUntilEpoch": number; } | null;
  "linkedScanCount": number;
  "linkedAssessmentCount": number;
  "expiresAtEpoch": number;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuArchiveTierData {
  "propertyId": string;
  "ownerId"?: string;
  "ids"?: { "project": string; "building": string; "unit": string; "floor": string; "revision": string; };
  "title"?: string;
  "data"?: Record<string, VastuJsonValue>;
  "retentionDays"?: number;
  "expiresAtEpoch"?: number;
  "linkedScanIds"?: Array<string>;
  "linkedAssessmentIds"?: Array<string>;
  "archiveTier"?: { "months": number; "storedBytes": number; "priceCents": number; "setAtEpoch": number; "retainUntilEpoch": number; } | null;
  "externalId"?: string | null;
  "createdAtEpoch"?: number;
  "updatedAtEpoch"?: number;
  "contentHash"?: string;
  "months"?: number;
  "storedBytes"?: number;
  "meterCents"?: number;
  "actionCents"?: number;
  "totalCents"?: number;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuAssessmentBatchData {
  "results": Array<{ "id": string; "status": number; "response": { "success": boolean; "data"?: { "system": "vastu"; "method": "listing-assessment"; "status": "assessed" | "insufficient_data"; "score"?: number; "confidence": number; "badgeEligibility": { "inputSource": "seller-supplied" | "plan-derived" | "measured"; "badge": "plan-derived" | "measured" | null; "eligible": boolean; "variant": "standard" | "low_confidence" | null; "confidence"?: number; "fullBadgeThreshold"?: number; "minimumConfidence"?: number; "reason": string; }; "findings"?: Array<Record<string, VastuJsonValue>>; "maxScore"?: number; "grade"?: string | null; "gradeLabel"?: string | null; "scoreBreakdown"?: Record<string, VastuJsonValue> | null; "confidenceBasis": Record<string, VastuJsonValue>; "entrance"?: Record<string, VastuJsonValue> | null; "scanQuality"?: Record<string, VastuJsonValue> | null; "zoneReference"?: Record<string, VastuJsonValue> | null; "sources"?: Array<{ "source": string; "scope": string; "verified": boolean; "classification": "classical" | "convention" | "computed"; "tradition"?: string; }>; "verified"?: boolean; "tradition"?: string; "reason"?: string; "requiredConfidence"?: number; "missingData"?: Array<string>; "reScanSuggestions"?: Array<string>; "charged"?: boolean; "meta": Record<string, VastuJsonValue>; "listingId"?: VastuJsonValue; "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20"; "remedySteps"?: Array<VastuRemedySteps>; }; "error"?: string; "code"?: string; "billing"?: { "charged": number; "currency": string; "balanceBefore": number; "balanceAfter": number; "endpoint": string; "category": string; }; "meta"?: { "source"?: string; "engine": "vedika-intelligence"; "version": string; "dataSource"?: "vedika-ephemeris"; }; }; }>;
  "summary": { "total": number; "succeeded": number; "failed": number; };
  "billingBasis": string;
  "execution": "synchronous";
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuAssessmentData {
  "system": "vastu";
  "method": "listing-assessment";
  "status": "assessed" | "insufficient_data";
  "score"?: number;
  "confidence": number;
  "badgeEligibility": { "inputSource": "seller-supplied" | "plan-derived" | "measured"; "badge": "plan-derived" | "measured" | null; "eligible": boolean; "variant": "standard" | "low_confidence" | null; "confidence"?: number; "fullBadgeThreshold"?: number; "minimumConfidence"?: number; "reason": string; };
  "findings"?: Array<{ "code"?: string; "room"?: string | null; "zone"?: string | null; "severity"?: string | null; "detail"?: string | null; "recommendedZone"?: string | null; "remedy"?: string | null; "remedyType"?: string | null; "remedyClassification"?: string | null; "remedySource"?: string | null; "zoneReference"?: Record<string, VastuJsonValue> | null; "pada"?: Record<string, VastuJsonValue> | null; "missingData"?: Array<VastuJsonValue>; "reScanSuggestions"?: Array<VastuJsonValue>; "classification"?: string; "verified"?: boolean; "computed"?: boolean; "source"?: string; }>;
  "maxScore"?: number;
  "grade"?: string | null;
  "gradeLabel"?: string | null;
  "scoreBreakdown"?: Record<string, VastuJsonValue> | null;
  "confidenceBasis": Record<string, VastuJsonValue>;
  "entrance"?: Record<string, VastuJsonValue> | null;
  "scanQuality"?: Record<string, VastuJsonValue> | null;
  "zoneReference"?: Record<string, VastuJsonValue> | null;
  "sources"?: Array<{ "source": string; "scope": string; "verified": boolean; "classification": "classical" | "convention" | "computed"; "tradition"?: string; }>;
  "verified"?: boolean;
  "tradition"?: string;
  "reason"?: string;
  "requiredConfidence"?: number;
  "missingData"?: Array<string>;
  "reScanSuggestions"?: Array<string>;
  "charged"?: boolean;
  "meta": Record<string, VastuJsonValue>;
  "listingId"?: VastuJsonValue;
  "notAssessed"?: Array<{ "room": string; "zone": string; "reason": "no placement rule for this space type"; "graded": false; }>;
  "warnings"?: Array<Record<string, VastuJsonValue>>;
  "zoneCheck"?: Record<string, VastuJsonValue>;
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "receipt"?: { "format": "JWS"; "token": string; "verifyUrl": string; "keyUrl": string; };
  "remedySteps"?: Array<VastuRemedySteps>;
}
export interface VastuAuspiciousFacingData {
  "purpose": string;
  "bestFacing": Array<Record<string, VastuJsonValue>>;
  "bestZone": Array<Record<string, VastuJsonValue>>;
  "avoidFacing": Array<Record<string, VastuJsonValue>>;
  "verifiedPlacement": Record<string, VastuJsonValue> | null;
  "zoneComplianceCheck": Array<Record<string, VastuJsonValue>>;
  "verified": boolean;
  "input"?: Record<string, VastuJsonValue>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "rationale"?: string;
  "system"?: string;
  "tradition"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuBearingZoneData {
  "bearingDeg": number;
  "zone": string;
  "deity": string;
  "element": string;
  "prescribedRooms": Array<string>;
  "forbiddenRooms": Array<string>;
  "sources": Array<string>;
  "verified": boolean;
  "deityClassification"?: string;
  "deitySource"?: string;
  "elementClassification"?: string;
  "elementSource"?: string;
  "verseBackedRooms"?: Array<string>;
  "roomRulesClassification"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuBrahmasthanProjectionData {
  "centerPolygon": Array<Array<number>>;
  "bufferPolygon": Array<Array<number>>;
  "centroid": Array<number>;
  "area": number;
  "forbiddenActions": Array<string>;
  "classicalSource": string;
  "sources": Array<string>;
  "verified": boolean;
  "computed": boolean;
  "classification": string;
  "bearingAssumedNorth"?: boolean;
  "forbiddenActionsClassification"?: string;
  "forbiddenActionsSource"?: string;
  "classicalSourceScope"?: string;
  "centroidBasis"?: "plot-area-centroid";
  "centerPolygonCentre"?: Array<number>;
  "centreBasis"?: "bounding-box-centre";
  "centreOffset"?: number;
  "centreNote"?: string;
  "gridFrame"?: { "orientation"?: "north-aligned" | "plot-aligned"; "fittedTo"?: "plot-bounding-box"; "rotationDeg"?: number; "gridBoxArea"?: number; "plotAreaShareOfGridBox"?: number | null; "note"?: string; };
  "inPlotArea"?: number;
  "inPlotFraction"?: number;
  "shareOfPlotArea"?: number | null;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuCatalogReferenceData {
  "defectCount"?: number;
  "defects"?: Array<{ "labelKey"?: string; "labelParams"?: Record<string, VastuJsonValue>; "code"?: string; "label"?: string; "severity"?: string; "source"?: string; "classification"?: string; "verified"?: boolean; }>;
  "remedyCount"?: number;
  "remedies"?: Array<{ "remedyKey"?: string; "remedyParams"?: Record<string, VastuJsonValue>; "defectCode"?: string; "remedy"?: string; "classification"?: string; "source"?: string; }>;
  "featureCount"?: number;
  "features"?: Array<Record<string, VastuJsonValue>>;
  "rangeClassification"?: "classical";
  "rangeSource"?: string;
  "sources"?: Array<string>;
  "verified": boolean;
  "note"?: string;
  "meta"?: Record<string, VastuJsonValue>;
  "referenceVersion": string;
  "zoneRemedies"?: Array<{ "zone"?: string; "remedy"?: string; "remedyKey"?: string; "remedyParams"?: Record<string, VastuJsonValue>; "classification"?: string; "source"?: string; }>;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "remedySteps"?: Array<VastuRemedySteps>;
}
export interface VastuChatUploadData {
  "success": true;
  "uploadId": string;
  "pages": number;
  "charsExtracted": number;
  "expiresAt": string;
  "digestSha256": string;
  "pagesSkipped"?: number;
  "textTruncated"?: boolean;
  "replayed"?: boolean;
  "billing"?: { "chargedCents"?: number; "balanceAfterCents"?: number | null; "currency"?: "USD"; };
  "fileSha256": string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuCompareVersionsData {
  "inputHash": string;
  "operation": string;
  "fromVersion": string;
  "toVersion": string;
  "fromAssessment": Record<string, VastuJsonValue>;
  "toAssessment": Record<string, VastuJsonValue>;
  "changed": boolean;
  "changes": Array<{ "ruleId": string; "before": VastuJsonValue; "after": VastuJsonValue; "reason": string; "fromReason": Record<string, VastuJsonValue> | null; "toReason": Record<string, VastuJsonValue> | null; }>;
  "retainedVersions": 4;
  "scope": string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuComplianceIndexData {
  "score": number | null;
  "complianceIndex": string | null;
  "drivingDefects": Array<{ "room"?: string; "zone"?: string; "severity"?: string; "weight"?: number; "pointsLost"?: number; "issue"?: string; "recommendedZone"?: string | null; "remedy"?: string | null; "remedyType"?: string | null; "remedyClassification"?: string | null; "remedySource"?: string | null; "source"?: string; "verified"?: boolean; "computed"?: boolean; "classification"?: string; "ruleProvenance"?: Record<string, VastuJsonValue>; "tradition"?: string; }>;
  "sources": Array<Record<string, VastuJsonValue>>;
  "verified": boolean;
  "basis"?: string;
  "defectsSummary"?: Record<string, VastuJsonValue>;
  "indexLabel"?: string | null;
  "indexScale"?: Array<Record<string, VastuJsonValue>>;
  "indexScaleNote"?: string;
  "indexType"?: string;
  "input"?: Record<string, VastuJsonValue>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "system"?: string;
  "tradition"?: string;
  "verdict"?: string | null;
  "scoring": { "version": string; "unit": string; "formula": string; "basis": string; "comparisonBasis": string; "classification": string; "inputPlacementCount": number; "uniquePlacementCount": number; "duplicatePlacementCount": number; "verified": false; };
  "notAssessed"?: Array<{ "room": string; "zone": string; "reason": "no placement rule for this space type"; "graded": false; }>;
  "scoreNote"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "receipt"?: { "format": "JWS"; "token": string; "verifyUrl": string; "keyUrl": string; };
  "remedySteps"?: Array<VastuRemedySteps>;
}
export interface VastuDetailedFloorPlanAuditData {
  "score": number | null;
  "grade": string | null;
  "totalRooms": number;
  "prescribedCount": number;
  "defects": Array<{ "issueKey"?: string; "issueParams"?: { "roomType": string; "zone": string; "severity": string; }; "remedyKey"?: string | null; "remedyParams"?: Record<string, VastuJsonValue>; "room"?: string; "zone"?: string; "issue"?: string; "remedy"?: string; "severity"?: string; "classification"?: string; "recommendedZone"?: string | null; "source"?: string | null; "code"?: string | null; "remedyClassification"?: string | null; "remedySource"?: string | null; }>;
  "devataHeatmap": Array<{ "zone"?: string; "deity"?: string; "deityClassification"?: string; "deitySource"?: string; "devatas"?: Array<Record<string, VastuJsonValue>>; "disturbed"?: boolean; }>;
  "mandalaProjection": Record<string, VastuJsonValue> | null;
  "remediationOrder": Array<{ "actionKey"?: string | null; "actionParams"?: Record<string, VastuJsonValue>; "room"?: string; "zone"?: string; "action"?: string; "severity"?: string; "source"?: string | null; "code"?: string | null; "step"?: number; "classification"?: string; "remedyClassification"?: string | null; "remedySource"?: string | null; }>;
  "sources": Array<string>;
  "verified": boolean;
  "computed": boolean;
  "classification": string;
  "bearingAssumedNorth"?: boolean;
  "gradeScale"?: Record<string, VastuJsonValue>;
  "scoring": { "version": string; "unit": string; "formula": string; "basis": string; "comparisonBasis": string; "classification": string; "inputPlacementCount": number; "uniquePlacementCount": number; "duplicatePlacementCount": number; "verified": false; };
  "completeness": { "status": "partial" | "computed_from_supplied_input"; "computedComponents": Array<string>; "missingInputs": Array<string>; "projectedCellCount": number; "physicalCoverageVerified": false; "note": string; };
  "notAssessed"?: Array<{ "room": string; "zone": string; "reason": "no placement rule for this space type"; "graded": false; }>;
  "gradedAs"?: Array<{ "roomType": string; "zone": string; "gradedAs": "guest" | "study" | "bedroom"; "basis": "modern Vastu consultancy practice proxy"; }>;
  "scoreNote"?: string;
  "merchantCatalogId"?: string;
  "merchantCatalogRevision"?: number;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "receipt"?: { "format": "JWS"; "token": string; "verifyUrl": string; "keyUrl": string; };
  "gradeStatus"?: "computed" | "accepted" | "provisional";
  "gradeReasons"?: Array<string>;
  "remedySteps"?: Array<VastuRemedySteps>;
}
export interface VastuDirectionCorrectData {
  "input": Record<string, VastuJsonValue>;
  "magneticBearingDeg": number | null;
  "declinationDeg": number | null;
  "trueBearingDeg": number | null;
  "correctedZone": string;
  "sources": Array<string>;
  "verified": boolean;
  "correctedZoneIsMagnetic"?: boolean;
  "declinationCoverage"?: string;
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuDirectionDeclinationData {
  "lat": number;
  "lon": number;
  "date": string;
  "declinationDeg": number | null;
  "interpretation": string;
  "gridEpoch": string;
  "sources": Array<string>;
  "verified": boolean;
  "computed": boolean;
  "classification": string;
  "declinationCoverage"?: string;
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuDirections32ReferenceData {
  "system"?: string;
  "method"?: string;
  "padaCount": number;
  "padaWidthDeg"?: number;
  "auspiciousCount"?: number;
  "avoidCount"?: number;
  "classicalDoorScheme"?: Record<string, VastuJsonValue>;
  "padas": Array<Record<string, VastuJsonValue>>;
  "note"?: string;
  "verified": boolean;
  "tradition"?: string;
  "meta"?: Record<string, VastuJsonValue>;
  "referenceVersion": string;
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuDirectionsReferenceData {
  "directionCount": number;
  "directions": Array<{ "code"?: string; "sanskrit"?: string; "deity"?: string; "deityClassification"?: string; "deitySource"?: string; "element"?: string; "bearingStart"?: number; "bearingEnd"?: number; "verified"?: boolean; "tradition"?: string; "source"?: string; }>;
  "note"?: string;
  "sources"?: Array<string>;
  "verified": boolean;
  "system"?: string;
  "method"?: string;
  "sectorWidthDeg"?: number;
  "meta"?: Record<string, VastuJsonValue>;
  "tradition"?: string;
  "referenceVersion": string;
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuDrawingSheetData {
  "html": string;
  "svg": string;
  "paperSize": "A3" | "A2";
  "paperWidthMm": number;
  "paperHeightMm": number;
  "scaleDenominator": number;
  "metresToPaperMm": number;
  "planWidthMm": number;
  "planHeightMm": number;
  "trueNorthDeg": number;
  "fieldEvidenceCount": number;
  "contentType"?: string;
  "pdfBase64"?: string;
  "inputUnits": "m" | "ft" | "mm" | "in";
  "units": "m";
  "metresPerInputUnit": number;
}
export interface VastuElementBalanceData {
  "derivedFrom": string;
  "deficientElements": Array<string>;
  "excessElements": Array<string>;
  "remedies": Array<Record<string, VastuJsonValue>>;
  "balanced": boolean;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "summary"?: string;
  "system"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuElementDistributionData {
  "elementDistribution": Array<Record<string, VastuJsonValue>>;
  "idealModel": Record<string, VastuJsonValue>;
  "dominantElement": string;
  "deficientElements": Array<string>;
  "excessElements": Array<string>;
  "zoneBreakdown": Array<Record<string, VastuJsonValue>>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "system"?: string;
  "totalRooms"?: number;
  "weightingBasis"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuEntrancePadaData {
  "doorXY": Array<number>;
  "plotCentroid": Array<number>;
  "rawBearingDeg": number;
  "trueBearingDeg": number;
  "pada": { "index": number; "deity": string; "quadrant": string; "subIndex": number; "bearingStart": number; "bearingEnd": number; "auspiciousness": string; "source": string; "tradition"?: string; "deityRosterName"?: string | null; "deityNameClassification"?: "classical" | "convention"; "deityNameSource"?: string; "deityPlacementClassification"?: "classical" | "convention"; "deityPlacementSource"?: string; };
  "edgeRefined": boolean;
  "sources": Array<string>;
  "verified": boolean;
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuEntranceRecommendData {
  "facing": Record<string, VastuJsonValue>;
  "bestEntrancePada": Record<string, VastuJsonValue>;
  "bestEntranceIsUnfavourable"?: boolean;
  "bestEntranceNote"?: string | null;
  "recommendedPadas": Array<Record<string, VastuJsonValue>>;
  "avoidPadas": Array<Record<string, VastuJsonValue>>;
  "facingCaution"?: Record<string, VastuJsonValue> | null;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "poojaPrescribedHere"?: Record<string, VastuJsonValue> | null;
  "prescribedRoomsAtFacing"?: Array<string>;
  "system"?: string;
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuFeedListingsData {
  "accepted": number;
  "rejected": number;
  "skipped": number;
  "results": Array<Record<string, VastuJsonValue>>;
  "dryRun"?: boolean;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuFittingRow {
  "room": string | null;
  "item": "bedHead" | "cook" | "toiletSeat" | "prayer" | "desk";
  "direction": "N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW";
  "verdict": "good" | "fine" | "change";
  "goodDirections": Array<"N" | "NE" | "E" | "SE" | "S" | "SW" | "W" | "NW">;
  "reason": string;
  "source": string;
  "advice"?: string;
}
export interface VastuFloorPlanAuditData {
  "score": number | null;
  "grade": string | null;
  "totalRooms": number;
  "prescribedCount": number;
  "defects": Array<{ "issueKey"?: string; "issueParams"?: { "roomType": string; "zone": string; "severity": string; }; "remedyKey"?: string | null; "remedyParams"?: Record<string, VastuJsonValue>; "room"?: string; "zone"?: string; "issue"?: string; "remedy"?: string; "severity"?: string; "classification"?: string; "recommendedZone"?: string | null; "source"?: string | null; "code"?: string | null; "remedyClassification"?: string | null; "remedySource"?: string | null; }>;
  "sources": Array<string>;
  "verified": boolean;
  "computed": boolean;
  "classification": string;
  "gradeScale"?: Record<string, VastuJsonValue>;
  "scoring": { "version": string; "unit": string; "formula": string; "basis": string; "comparisonBasis": string; "classification": string; "inputPlacementCount": number; "uniquePlacementCount": number; "duplicatePlacementCount": number; "verified": false; };
  "textParse"?: { "version": string; "transliterations": string; "grammar": string; "coverage": string; "supportedLanguages": Array<string>; "roomVocabulary": Array<string>; "directionVocabulary": Array<string>; "unparsedClauses": Array<string>; "parsedClauseCount": number; };
  "notAssessed"?: Array<{ "room": string; "zone": string; "reason": "no placement rule for this space type"; "graded": false; }>;
  "gradedAs"?: Array<{ "roomType": string; "zone": string; "gradedAs": "guest" | "study" | "bedroom"; "basis": "modern Vastu consultancy practice proxy"; }>;
  "scoreNote"?: string;
  "merchantCatalogId"?: string;
  "merchantCatalogRevision"?: number;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "receipt"?: { "format": "JWS"; "token": string; "verifyUrl": string; "keyUrl": string; };
  "remedySteps"?: Array<VastuRemedySteps>;
}
export interface VastuFloorRulesData {
  "masterBedroomFloor": number;
  "floorRules": Array<Record<string, VastuJsonValue>>;
  "sources": Array<Record<string, VastuJsonValue>>;
  "verified": boolean;
  "input"?: Record<string, VastuJsonValue>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "principle"?: string;
  "system"?: string;
  "tradition"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuFusionChartData {
  "ascendant": Record<string, VastuJsonValue>;
  "grahaDirections": Array<Record<string, VastuJsonValue>>;
  "favourableDirections": Array<Record<string, VastuJsonValue>>;
  "cautionDirections": Array<{ "direction": string; "deity"?: string; "element"?: string; "ruledBy"?: string; "strengthPct"?: number; "rationale": string; "avoidUse"?: Array<string>; }>;
  "methodology": Record<string, VastuJsonValue>;
  "summary": string;
  "sources": Array<string>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "system"?: string;
  "tradition"?: string;
  "verified"?: boolean;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuJobResultsData {
  "jobId": string;
  "jobStatus": "queued" | "running" | "completed" | "partial" | "failed" | "cancelled";
  "results": Array<VastuJsonValue>;
  "nextCursor": string | null;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuJobStatusData {
  "jobId": string;
  "status": "queued" | "running" | "completed" | "partial" | "failed" | "cancelled";
  "operation": "assessments" | "plan-analyze" | "plan-report";
  "itemCount": number;
  "counts": { "succeeded": number; "failed": number; "pending": number; "cancelled": number; };
  "billing": { "currency": "USD"; "pricePerItem": number; "maxCharge": number; "charged": number; "basis": string; };
  "cancelRequested": boolean;
  "webhookId"?: string | null;
  "createdAt": number;
  "updatedAt": number;
  "finishedAt"?: number | null;
  "expiresAt": number;
  "resultsUrl": string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuJobSubmitData {
  "jobId": string;
  "status": "queued" | "running" | "completed" | "partial" | "failed" | "cancelled";
  "itemCount": number;
  "maxCharge": number;
  "replayed": boolean;
  "preview"?: Array<VastuJsonValue>;
  "previewNote"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuLevelAnalysisData {
  "idealLevels": Array<Record<string, VastuJsonValue>>;
  "observedAnalysis": Record<string, VastuJsonValue> | null;
  "sources": Array<Record<string, VastuJsonValue>>;
  "verified": boolean;
  "idealOrdering"?: string;
  "input"?: Record<string, VastuJsonValue>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "principle"?: string;
  "system"?: string;
  "tradition"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuMainGateData {
  "facing": string;
  "padaScheme": string;
  "prescribedPadas": Array<number>;
  "facingAffectsPrescribedPadas"?: boolean;
  "facingNote"?: string;
  "rule": string;
  "remedy": string;
  "sources": Array<Record<string, VastuJsonValue>>;
  "computed": boolean;
  "classification": string;
  "padaVerdict"?: Record<string, VastuJsonValue>;
  "feature"?: string;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "remedyType"?: string;
  "system"?: string;
  "verified"?: boolean;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuMandalaProjectionData {
  "cells": Array<Record<string, VastuJsonValue>>;
  "plotCentroid": Array<number>;
  "bearingDeg": number;
  "sources": Array<string>;
  "verified": boolean;
  "marma"?: Record<string, VastuJsonValue>;
  "labelledGrid"?: Record<string, VastuJsonValue>;
  "mandalaSvg"?: string;
  "bearingAssumedNorth"?: boolean;
  "classification"?: string;
  "computed"?: boolean;
  "gridFrame"?: { "orientation"?: "north-aligned" | "plot-aligned"; "fittedTo"?: "plot-bounding-box"; "rotationDeg"?: number; "gridBoxArea"?: number; "plotAreaShareOfGridBox"?: number | null; "note"?: string; };
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuMandalaReferenceData {
  "zoneCount"?: number;
  "zones"?: Array<{ "remedyKey"?: string; "remedyParams"?: Record<string, VastuJsonValue>; "zone"?: string; "deity"?: string; "element"?: string; "remedy"?: string; "source"?: string; "sourceClassification"?: string; "remedyClassification"?: string; "remedySource"?: string; "prescribed"?: Array<string>; "forbidden"?: Array<string>; "verseBackedRooms"?: Array<string>; "verseBackedRoomsSource"?: string; "deityClassification"?: string; "deitySource"?: string; "elementClassification"?: string; "elementSource"?: string; }>;
  "devataCount"?: number;
  "devatas"?: Array<Record<string, VastuJsonValue>>;
  "cells"?: Array<{ "id"?: string; "padaNumber"?: number; "row"?: number; "col"?: number; "zone"?: string; "isBrahmasthan"?: boolean; "devata"?: string | null; "devatas"?: Array<string>; "source"?: string; "devataVerified"?: boolean; "devataNameVerified"?: boolean; "placementClassification"?: string; "placementSource"?: string; "polygon"?: Array<Array<number>>; "centroid"?: Array<number>; "area"?: number; "insidePlot"?: boolean; }>;
  "padaCount"?: number;
  "grid"?: Record<string, VastuJsonValue>;
  "sources"?: Array<string>;
  "verified": boolean;
  "system"?: string;
  "method"?: string;
  "note"?: string;
  "meta"?: Record<string, VastuJsonValue>;
  "bearingDeg"?: number;
  "brahmasthanPadas"?: Array<number>;
  "classBreakdown"?: Record<string, VastuJsonValue>;
  "devataSource"?: string;
  "devataVerified"?: boolean;
  "mandala"?: string;
  "plotCentroid"?: Array<number>;
  "projected"?: boolean;
  "tradition"?: string;
  "referenceVersion": string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuMeasurementUncertainty {
  "pointResult": Record<string, VastuJsonValue>;
  "results": Array<{ "id"?: VastuJsonValue; "pointResult": Record<string, VastuJsonValue>; "possibleZones": Array<string>; "possiblePadas": Array<Record<string, VastuJsonValue>>; "stable": boolean; "bearingMarginDeg": number | null; "headingErrorDeg"?: number; "positionErrorM"?: number; "method"?: string; }>;
  "stable": boolean;
  "bounds": { "headingErrorDeg": number; "positionErrorM": number; };
  "coordinateUnits"?: "m";
  "rulesChanged": false;
}
export interface VastuObstructionData {
  "input": Record<string, VastuJsonValue>;
  "matchedFeature": string;
  "effect": string;
  "rangeChecked": boolean;
  "inRange": boolean | null;
  "houseHeightMultiples": number | null;
  "verdict": string;
  "note": string;
  "source": string;
  "sources": Array<string>;
  "verified": boolean;
  "computed": boolean;
  "classification": string;
  "rangeClassification"?: string;
  "rangeSource"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuOverallScoreData {
  "score": number | null;
  "grade": string | null;
  "placements": Array<{ "room"?: string; "zone"?: string; "severity"?: string; "weight"?: number; "merit"?: number; "demerit"?: number; "compliant"?: boolean; "recommendedZone"?: string | null; "issue"?: string; "remedy"?: string | null; "remedyType"?: string | null; "remedyClassification"?: string | null; "remedySource"?: string | null; "source"?: string; "verified"?: boolean; "computed"?: boolean; "classification"?: string; "ruleProvenance"?: Record<string, VastuJsonValue>; "tradition"?: string; }>;
  "sources": Array<Record<string, VastuJsonValue>>;
  "verified": boolean;
  "basis"?: string;
  "formula"?: string;
  "gradeLabel"?: string | null;
  "indexType"?: string;
  "input"?: Record<string, VastuJsonValue>;
  "maxScore"?: number;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "scoreBreakdown"?: Record<string, VastuJsonValue>;
  "system"?: string;
  "tradition"?: string;
  "verdict"?: string | null;
  "scoring": { "version": string; "unit": string; "formula": string; "basis": string; "comparisonBasis": string; "classification": string; "inputPlacementCount": number; "uniquePlacementCount": number; "duplicatePlacementCount": number; "verified": false; };
  "notAssessed"?: Array<{ "room": string; "zone": string; "reason": "no placement rule for this space type"; "graded": false; }>;
  "scoreNote"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "receipt"?: { "format": "JWS"; "token": string; "verifyUrl": string; "keyUrl": string; };
  "remedySteps"?: Array<VastuRemedySteps>;
}
export interface VastuPlacementData {
  "system": string;
  "method": string;
  "feature": string;
  "proposedZone": string;
  "verdict": string;
  "severity": string;
  "idealZones": Array<string>;
  "acceptableZones": Array<string>;
  "forbiddenZones": Array<string>;
  "deity": string;
  "deityClassification"?: "classical" | "convention";
  "deitySource"?: string;
  "element": string;
  "elementVerified": boolean;
  "elementSource"?: string;
  "principle": string;
  "reason": string;
  "remedy": string | null;
  "remedyType": string | null;
  "sources": Array<Record<string, VastuJsonValue>>;
  "verified": boolean;
  "meta": Record<string, VastuJsonValue>;
  "tradition"?: string;
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuPlanAuditData {
  "system": string;
  "method": string;
  "input": Record<string, VastuJsonValue>;
  "facing": Record<string, VastuJsonValue>;
  "plotShape": Record<string, VastuJsonValue> | null;
  "overallScore": number | null;
  "grade": string | null;
  "summary": string;
  "zoneCompliance": Array<Record<string, VastuJsonValue>>;
  "roomByRoom": Array<{ "room"?: string; "zone"?: string; "zoneSource"?: string; "ideal"?: string | null; "verdict"?: string; "severity"?: string; "defect"?: string | null; "remedy"?: string | null; "remedyClassification"?: string | null; "remedySource"?: string | null; "source"?: string; "verified"?: boolean; "computed"?: boolean; "classification"?: string; "ruleProvenance"?: Record<string, VastuJsonValue>; "tradition"?: string; "statedZone"?: string; "zoneConflict"?: true; "mappedItems"?: Array<{ "remedyKey": string; "itemId": string; "kind": "sku" | "service"; "label": string; "availability": "in_stock" | "out_of_stock" | "on_request" | "unavailable"; "link"?: string | null; "referralRef"?: string | null; }>; "classifiedAs"?: string; }>;
  "defects": Array<{ "room"?: string; "zone"?: string; "severity"?: string; "issue"?: string; "remedy"?: string; "source"?: string; "verified"?: boolean; "tradition"?: string; "remedyType"?: string; "remedyClassification"?: string | null; "remedySource"?: string | null; "mappedItems"?: Array<{ "remedyKey": string; "itemId": string; "kind": "sku" | "service"; "label": string; "availability": "in_stock" | "out_of_stock" | "on_request" | "unavailable"; "link"?: string | null; "referralRef"?: string | null; }>; }>;
  "remedies": Array<{ "priority"?: number; "room"?: string; "zone"?: string; "severity"?: string; "action"?: string; "source"?: string; "verified"?: boolean; "tradition"?: string; "remedyType"?: string; "remedyClassification"?: string | null; "remedySource"?: string | null; "remedyKey"?: string | null; "remedyParams"?: Record<string, VastuJsonValue>; "mappedItems"?: Array<{ "remedyKey": string; "itemId": string; "kind": "sku" | "service"; "label": string; "availability": "in_stock" | "out_of_stock" | "on_request" | "unavailable"; "link"?: string | null; "referralRef"?: string | null; }>; }>;
  "elementBalance": Record<string, VastuJsonValue>;
  "sources": Array<string>;
  "provenance": Record<string, VastuJsonValue>;
  "meta": Record<string, VastuJsonValue>;
  "printReady"?: Record<string, VastuJsonValue>;
  "tracedGeometry"?: { "region"?: { "geometry"?: { "polygon"?: VastuJsonValue; "holes"?: Array<VastuJsonValue>; "multipolygons"?: Array<VastuJsonValue>; }; "area"?: number; "centroid"?: Array<number>; "centroidInside"?: boolean; "brahmasthan"?: { "pole"?: Array<number>; "poleInside"?: boolean; "basis"?: string; "netArea"?: number; }; "gridZones"?: Array<{ "zone"?: string; "area"?: number; }>; "sectors"?: Array<{ "zone"?: string; "area"?: number; }>; }; };
  "gradeLabel"?: string | null;
  "scoreDisclaimer"?: string;
  "artifact"?: { "contentType": "text/html; charset=utf-8" | "application/pdf"; "filename": "vastu-report.html" | "vastu-report.pdf"; "content": string; "encoding"?: "base64"; };
  "notAssessed"?: Array<{ "room": string; "zone": string; "reason": "no placement rule for this space type"; "graded": false; }>;
  "scoreNote"?: string;
  "warnings"?: Array<Record<string, VastuJsonValue>>;
  "uncertainty"?: VastuMeasurementUncertainty;
  "merchantCatalogId"?: string;
  "merchantCatalogRevision"?: number;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "receipt"?: { "format": "JWS"; "token": string; "verifyUrl": string; "keyUrl": string; };
  "units"?: string;
  "inputUnits"?: string;
  "metresPerInputUnit"?: number;
  "gradeStatus"?: "computed" | "accepted" | "provisional";
  "gradeReasons"?: Array<string>;
  "directionalScoreStatus"?: "computed" | "needs_facing";
  "directionalScoreMessage"?: string;
  "fittings"?: Array<VastuFittingRow>;
  "remedySteps"?: Array<VastuRemedySteps>;
}
export interface VastuPlanConvertUnitsData {
  "plan": Record<string, VastuJsonValue>;
  "inputUnits": "m" | "ft" | "mm" | "in";
  "outputUnits": "m" | "ft" | "mm" | "in";
  "scaleFactor": number;
  "canonicalUnits": "m";
  "pricing"?: Record<string, VastuJsonValue>;
  "units"?: string;
  "metresPerInputUnit"?: number;
}
export interface VastuPlanExportDxfData {
  "dxf": string;
  "contentType": string;
  "fileName": string;
  "version": string;
  "unitsCode": number;
  "trueNorthDeg": number;
  "zones": number;
  "roomCount": number;
  "openingCount": number;
  "dimensionCount": number;
  "findingCount": number;
  "needsReview": boolean;
  "pricing"?: Record<string, VastuJsonValue>;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "units"?: string;
  "inputUnits"?: string;
  "metresPerInputUnit"?: number;
  "canonicalUnits"?: "m";
}
export interface VastuPlanExportIfcData {
  "ifc": string;
  "schema": "IFC4";
  "contentType": string;
  "fileName": string;
  "outputUnits": "m" | "ft" | "mm" | "in";
  "units"?: "m";
  "roomCount": number;
  "pricing"?: Record<string, VastuJsonValue>;
  "inputUnits"?: string;
  "metresPerInputUnit"?: number;
  "canonicalUnits": "m";
  "storeyCount"?: number;
  "storeys"?: Array<{ "level": number; "name": string; "elevationM": number; "roomCount": number; }>;
}
export interface VastuPlanGenerateData {
  "plot": Record<string, VastuJsonValue>;
  "entrance": Record<string, VastuJsonValue>;
  "rooms": Array<Record<string, VastuJsonValue>>;
  "mandala": Record<string, VastuJsonValue>;
  "compliance": Record<string, VastuJsonValue>;
  "openings": Record<string, VastuJsonValue>;
  "svg"?: string;
  "variants": Array<Record<string, VastuJsonValue>>;
  "recommendedVariant": string;
  "architecturalRooms"?: Array<Record<string, VastuJsonValue>>;
  "derivedRoomProgramme"?: Array<Record<string, VastuJsonValue>>;
  "input"?: Record<string, VastuJsonValue>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "requirements"?: Record<string, VastuJsonValue>;
  "roomProgrammeNote"?: string;
  "sources"?: Array<Record<string, VastuJsonValue>>;
  "system"?: string;
  "variantCount"?: number;
  "variantNote"?: string;
  "verified"?: boolean;
  "floors"?: Array<{ "level": number; "label": string; "rooms": Array<string>; "roomCount": number; "openTerrace": boolean; "note"?: string; "compliance"?: Record<string, VastuJsonValue>; "placedArea"?: number; "utilisationPct"?: number | null; "svg"?: string; }>;
  "core"?: Record<string, VastuJsonValue>;
  "verticalChecks"?: Array<Record<string, VastuJsonValue>>;
  "floorNote"?: string;
  "warnings"?: Array<{ "code": "storey-open-terrace" | "storey-bedroom-without-toilet" | "storeys-not-connected"; "floor"?: number; "label"?: string; "field": string; "message": string; }>;
  "uncertainty"?: VastuMeasurementUncertainty;
  "merchantCatalogId"?: string;
  "merchantCatalogRevision"?: number;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "units"?: string;
  "inputUnits"?: string;
  "metresPerInputUnit"?: number;
  "plotRegion"?: { "geometry"?: { "polygon"?: VastuJsonValue; "holes"?: Array<VastuJsonValue>; "multipolygons"?: Array<VastuJsonValue>; }; "area"?: number; "centroid"?: Array<number>; "centroidInside"?: boolean; "brahmasthan"?: { "pole"?: Array<number>; "poleInside"?: boolean; "basis"?: string; "netArea"?: number; }; "gridZones"?: Array<{ "zone"?: string; "area"?: number; }>; "sectors"?: Array<{ "zone"?: string; "area"?: number; }>; };
}
export interface VastuPlanImportData {
  "plan": { "plot": { "polygon": Array<Array<number>>; "width": number | null; "length": number | null; }; "rooms": Array<{ "id": string; "name": string; "roomType": string; "label": string; "polygon": Array<Array<number>>; }>; "openings": Array<{ "start": Array<number>; "end": Array<number>; "kind": "door" | "window" | "opening"; }>; "entrance": { "start": Array<number>; "end": Array<number>; "kind": "door" | "window" | "opening"; } | null; "importReview": { "northKnown": boolean; "scaleKnown": boolean; "analysisReady": boolean; "coordinateFrame": "north-up" | "drawing-up"; "units": "m" | "drawing-units"; }; "units"?: "m" | "drawing-units"; };
  "storeys"?: Array<{ "index": number; "label": string; "roomCount": number; "plan": { "plot": { "polygon": Array<Array<number>>; "width": number | null; "length": number | null; }; "rooms": Array<{ "id": string; "name": string; "roomType": string; "label": string; "polygon": Array<Array<number>>; }>; "openings": Array<{ "start": Array<number>; "end": Array<number>; "kind": "door" | "window" | "opening"; }>; "entrance": { "start": Array<number>; "end": Array<number>; "kind": "door" | "window" | "opening"; } | null; "importReview": { "northKnown": boolean; "scaleKnown": boolean; "analysisReady": boolean; "coordinateFrame": "north-up" | "drawing-up"; "units": "m" | "drawing-units"; }; "units"?: "m" | "drawing-units"; }; "scale": { "metersPerUnit": number | null; "source": string; }; "needsReview": Array<{ "field": string; "reason": string; "label"?: string; }>; "analysisReady": boolean; }>;
  "north": { "bearingDeg": number | null; "confidence": number; "source": string; };
  "scale": { "metersPerUnit": number | null; "source": string; };
  "dimensions": Array<{ "text": string; "start": Array<number>; "end": Array<number>; "confidence": number; }>;
  "confidence": Record<string, VastuJsonValue>;
  "warnings"?: Array<{ "code": "plot-is-image-frame" | "multiple-storeys"; "message": string; }>;
  "needsReview": Array<{ "field": string; "reason": string; "label"?: string; }>;
  "analysisReady": boolean;
  "source": { "method": "vector" | "ocr" | "vision"; "document": { "page": number; "pageCount": number; } | null; };
  "usage": { "inputTokens": number; "outputTokens": number; "computeMicros": number; "cpuMicros": number; "deliveryBytes": number; };
  "pricing": { "currency": "USD"; "price": string; "unit": "image" | "selected-page"; "walletRounding": string; "computedPrice": string; };
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "units"?: "m" | "drawing-units";
  "inputUnits"?: "m" | "ft" | "mm" | "in";
  "metresPerInputUnit"?: number;
}
export interface VastuPlanImportDxfData {
  "plan": { "plot": { "width": number; "length": number; "polygon"?: Array<Array<number>>; "units"?: string; "facing"?: string; "area"?: number; }; "rooms": Array<{ "id": string; "name": string; "polygon": Array<Array<number>>; "x"?: number; "y"?: number; "w"?: number; "h"?: number; "area"?: number; "centre"?: Array<number>; "holes"?: Array<Array<Array<number>>>; "source"?: Record<string, VastuJsonValue>; "labelEntityId"?: string; }>; "openings"?: { "doors"?: Array<{ "id": string; "type": string; "line": Array<Array<number>>; "width": number; "centre"?: Array<number>; "source"?: Record<string, VastuJsonValue>; }>; "windows"?: Array<{ "id": string; "type": string; "line": Array<Array<number>>; "width": number; "centre"?: Array<number>; "source"?: Record<string, VastuJsonValue>; }>; "units"?: string; }; "trueNorthDeg": number; "orientationDeg"?: number; "units": string; "cadMetadata"?: Record<string, VastuJsonValue>; "canonicalUnits"?: "m"; "sourceInputUnits"?: string; };
  "mappingReport": Array<{ "entityId": string; "handle"?: string | null; "stepId"?: number; "entityType": string; "layer"?: string; "role"?: string; "status": string; "planIds"?: Array<string>; "reason"?: string | null; "parentId"?: string; }>;
  "needsReview": boolean;
  "reviewReasons": Array<{ "id"?: string; "reason": string; }>;
  "pricing"?: Record<string, VastuJsonValue>;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "units"?: string;
  "inputUnits"?: string;
  "metresPerInputUnit"?: number;
  "canonicalUnits"?: "m";
  "storeys"?: Array<{ "index": number; "label": string; "roomCount": number; "bounds": { "minX": number; "minY": number; "maxX": number; "maxY": number; }; }>;
  "warnings"?: Array<{ "code": string; "roomId"?: string; "name"?: string; "severity"?: string; "storey"?: string; "index"?: number; "suggestedTrueNorthDeg"?: number; "detail": string; }>;
}
export interface VastuPlanImportIfcData {
  "schema": string;
  "buildings": Array<{ "id": string; "name": string; }>;
  "storeys": Array<{ "id": string; "name": string; "buildingId": string | null; "elevationMetres": number | null; "plan": { "plot": { "width": number; "length": number; "polygon"?: Array<Array<number>>; "units"?: string; }; "rooms": Array<{ "id": string; "name": string; "polygon": Array<Array<number>>; "x"?: number; "y"?: number; "w"?: number; "h"?: number; "area"?: number; "centre"?: Array<number>; "holes"?: Array<Array<Array<number>>>; "source"?: Record<string, VastuJsonValue>; }>; "openings"?: { "doors"?: Array<{ "id": string; "type": string; "line": Array<Array<number>>; "width": number; "centre"?: Array<number>; "source"?: Record<string, VastuJsonValue>; "name"?: string; "openingHeight"?: number | null; }>; "windows"?: Array<{ "id": string; "type": string; "line": Array<Array<number>>; "width": number; "centre"?: Array<number>; "source"?: Record<string, VastuJsonValue>; "name"?: string; "openingHeight"?: number | null; }>; "units"?: string; }; "trueNorthDeg": number; "orientationDeg"?: number; "units": string; "cadMetadata"?: Record<string, VastuJsonValue>; "canonicalUnits"?: "m"; "sourceInputUnits"?: string; }; }>;
  "trueNorthDeg": number;
  "mappingReport": Array<{ "entityId": string; "handle"?: string | null; "stepId"?: number; "entityType": string; "layer"?: string; "role"?: string; "status": string; "planIds"?: Array<string>; "reason"?: string | null; "storeyId"?: string | null; }>;
  "needsReview": boolean;
  "reviewReasons": Array<{ "id"?: string; "reason": string; }>;
  "pricing"?: Record<string, VastuJsonValue>;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "units"?: string;
  "inputUnits"?: string;
  "metresPerInputUnit"?: number;
  "canonicalUnits"?: "m";
}
export interface VastuPlanInstantReportData {
  "reading": VastuJsonValue | null;
  "report": VastuJsonValue | null;
  "reportNotMade"?: { "code": "PLAN_NEEDS_REVIEW" | "STOREY_NEEDED" | "PLAN_LACKS_WHAT_THE_REPORT_NEEDS"; "message": string; "lookAt": VastuJsonValue | null; };
  "charges": Array<{ "part": "reading" | "report"; "endpoint": string; "charged": string; "chargedMillicents": number; "currency": string; }>;
}
export interface VastuPlanOptimizeData {
  "before": Record<string, VastuJsonValue>;
  "after": Record<string, VastuJsonValue>;
  "improvement": Record<string, VastuJsonValue>;
  "moves": Array<Record<string, VastuJsonValue>>;
  "mandala": Record<string, VastuJsonValue>;
  "svg"?: string;
  "compliance"?: Record<string, VastuJsonValue>;
  "entrance"?: Record<string, VastuJsonValue>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "openings"?: Record<string, VastuJsonValue>;
  "plot"?: Record<string, VastuJsonValue>;
  "sources"?: Array<Record<string, VastuJsonValue>>;
  "system"?: string;
  "verified"?: boolean;
  "uncertainty"?: VastuMeasurementUncertainty;
  "unmetConstraints"?: Array<Record<string, VastuJsonValue>>;
  "initialConstraintViolations"?: Array<Record<string, VastuJsonValue>>;
  "feasible"?: boolean;
  "search"?: Record<string, VastuJsonValue>;
  "scoring"?: Record<string, VastuJsonValue>;
  "merchantCatalogId"?: string;
  "merchantCatalogRevision"?: number;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "units"?: string;
  "inputUnits"?: string;
  "metresPerInputUnit"?: number;
  "plotRegion"?: { "geometry"?: { "polygon"?: VastuJsonValue; "holes"?: Array<VastuJsonValue>; "multipolygons"?: Array<VastuJsonValue>; }; "area"?: number; "centroid"?: Array<number>; "centroidInside"?: boolean; "brahmasthan"?: { "pole"?: Array<number>; "poleInside"?: boolean; "basis"?: string; "netArea"?: number; }; "gridZones"?: Array<{ "zone"?: string; "area"?: number; }>; "sectors"?: Array<{ "zone"?: string; "area"?: number; }>; };
}
export interface VastuPlotExtensionsCutsData {
  "directions": Array<Record<string, VastuJsonValue>>;
  "extensions": Array<string>;
  "cuts": Array<string>;
  "severeCuts": Array<string>;
  "sources": Array<string>;
  "verified": boolean;
  "actualPlotArea"?: number;
  "areaEfficiency"?: number;
  "idealRectangleArea"?: number;
  "input"?: Record<string, VastuJsonValue>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "provenance"?: Record<string, VastuJsonValue>;
  "summary"?: string;
  "system"?: string;
  "verdict"?: string;
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuPlotFromSurveyData {
  "method": "plot-from-survey";
  "sourceCrs": string;
  "sourceUnits": string;
  "coordinateOrder": string;
  "frame": Record<string, VastuJsonValue>;
  "plotPolygon": Array<Array<number>>;
  "controlPoints": Array<Record<string, VastuJsonValue>>;
  "areaM2": number;
  "gridConvergenceDeg": number;
  "boundaryGridConvergenceDeg": Array<number>;
  "trueNorthGridBearingDeg": number;
  "maxDistanceFromOriginM": number;
  "pricing"?: { "computedPriceUsd": string; "settledChargeUsd": string; "settlement": string; };
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuPlotOrientationData {
  "facing": string;
  "grade": string;
  "doorPadaScheme": Record<string, VastuJsonValue>;
  "sources": Array<string>;
  "verified": boolean;
  "auspicious"?: boolean;
  "deity"?: string;
  "facingSanskrit"?: string;
  "gradeProvenance"?: Record<string, VastuJsonValue>;
  "input"?: Record<string, VastuJsonValue>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "note"?: string;
  "provenance"?: Record<string, VastuJsonValue>;
  "system"?: string;
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuPlotRatioData {
  "length": number;
  "width": number;
  "units": string;
  "unitsNote": string;
  "lengthM": number | null;
  "widthM": number | null;
  "ratio": number;
  "category": string;
  "acceptable": boolean;
  "remedy": string | null;
  "classicalSource": string;
  "sources": Array<string>;
  "verified": boolean;
  "boundingFrame": "longest-edge-aligned";
  "rectangular"?: false;
  "fillRatio"?: number;
  "ratioScope"?: string;
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuPlotShapeData {
  "shape": string;
  "vertices": number;
  "area": number;
  "bboxArea": number;
  "fillRatio": number;
  "vastuGrade": string;
  "notes": string;
  "classicalSource": string;
  "sources": Array<string>;
  "verified": boolean;
  "boundingFrame": "longest-edge-aligned";
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuPlotSlopeData {
  "downSlopeDirection": string;
  "classicalReference": Record<string, VastuJsonValue>;
  "verdict"?: string;
  "remedy"?: string | null;
  "sources": Array<string>;
  "verified": boolean;
  "auspicious"?: boolean;
  "effect"?: string;
  "effectProvenance"?: Record<string, VastuJsonValue>;
  "idealRule"?: string;
  "idealRuleProvenance"?: Record<string, VastuJsonValue>;
  "input"?: Record<string, VastuJsonValue>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "provenance"?: Record<string, VastuJsonValue>;
  "remedyType"?: string | null;
  "system"?: string;
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuPortfolioAnalyticsData {
  "fromEpoch": number;
  "toEpoch": number;
  "account": { "counts": { "propertiesCreated": number; "propertiesAssessed": number; "reportsDelivered": number; "returningProperties": number; }; "daily": Array<{ "date": string; "counts": { "propertiesCreated": number; "propertiesAssessed": number; "reportsDelivered": number; "returningProperties": number; }; }>; "returningDefinition": string; "deliveryDefinition": string; "coverage": string; };
  "byTag": Record<string, VastuJsonValue>;
}
export interface VastuPortfolioBudgetsGetData {
  "dimensions": Record<string, VastuJsonValue>;
  "period": "lifetime";
}
export interface VastuPortfolioBudgetsSetData {
  "scope": { "propertyId"?: string; "tenantRef"?: string; };
  "capUsd": string | null;
  "period": "lifetime";
}
export interface VastuPortfolioCompareData {
  "properties": Array<{ "propertyId": string; "title": string; "city": string; "tags": Array<string>; "createdAtEpoch": number; "assessment": { "score"?: number; "grade"?: string; "inputSource"?: string; "ruleset"?: string; "zoneDefects"?: Array<string>; "kind"?: "assessed" | "reportDelivered" | "computed"; } | null; "assessedAtEpoch": number | null; }>;
  "comparableGroups": Record<string, VastuJsonValue>;
  "crossRulesetRanking": false;
}
export interface VastuPortfolioSearchData {
  "properties": Array<{ "propertyId": string; "title": string; "city": string; "tags": Array<string>; "createdAtEpoch": number; "assessment": { "score"?: number; "grade"?: string; "inputSource"?: string; "ruleset"?: string; "zoneDefects"?: Array<string>; "kind"?: "assessed" | "reportDelivered" | "computed"; } | null; "assessedAtEpoch": number | null; }>;
  "total": number;
  "nextCursor": string | null;
}
export interface VastuPortfolioUsageData {
  "fromEpoch": number;
  "toEpoch": number;
  "retentionDays": number;
  "groups": Array<{ "propertyId": string | null; "tenantRef": string | null; "calls": number; "chargedUsd": string; "pending": number; }>;
}
export interface VastuPortfolioUsageExportData {
  "csv": string;
  "filename": string;
  "contentType": string;
}
export interface VastuPropertiesActivityExportData {
  "events": Array<{ "sequence": number; "actorId": string; "propertyId": string; "revision": string; "contentHash": string; "action": string; "at": number; "previousHash": string; "hash": string; "details": Record<string, VastuJsonValue>; }>;
  "nextCursor": number | null;
  "format": "jsonl";
  "content": string;
}
export interface VastuPropertiesActivityListData {
  "events": Array<{ "sequence": number; "actorId": string; "propertyId": string; "revision": string; "contentHash": string; "action": string; "at": number; "previousHash": string; "hash": string; "details": Record<string, VastuJsonValue>; }>;
  "nextCursor": number | null;
}
export interface VastuPropertiesCollaborationCommentData {
  "comment": { "id": string; "actorId": string; "assessmentId": string; "revision": string; "contentHash": string; "at": number; "text": string; };
}
export interface VastuPropertiesCollaborationGetData {
  "property": { "propertyId": string; "ownerId": string; "ids": { "project": string; "building": string; "unit": string; "floor": string; "revision": string; }; "title": string; "data": Record<string, VastuJsonValue>; "retentionDays": number; "expiresAtEpoch": number; "linkedScanIds": Array<string>; "linkedAssessmentIds": Array<string>; "archiveTier": { "months": number; "storedBytes": number; "priceCents": number; "setAtEpoch": number; "retainUntilEpoch": number; } | null; "externalId": string | null; "createdAtEpoch": number; "updatedAtEpoch": number; "contentHash": string; };
  "comments": Array<{ "id": string; "actorId": string; "assessmentId": string; "revision": string; "contentHash": string; "at": number; "text": string; }>;
  "reviews": Array<{ "actorId": string; "assessmentId": string; "revision": string; "contentHash": string; "at": number; "decision": "approved" | "rejected"; }>;
}
export interface VastuPropertiesCollaborationInviteData {
  "invitationId": string;
  "status": "pending" | "accepted";
}
export interface VastuPropertiesCollaborationMembersData {
  "members": Record<string, VastuJsonValue>;
}
export interface VastuPropertiesCollaborationReviewData {
  "review": { "actorId": string; "assessmentId": string; "revision": string; "contentHash": string; "at": number; "decision": "approved" | "rejected"; };
}
export interface VastuPropertiesCollaborationRevokeData {
  "accountId"?: string;
  "revoked": boolean;
  "invitationId"?: string;
}
export interface VastuPropertiesCollaborationUpdateData {
  "property": { "propertyId": string; "ownerId": string; "ids": { "project": string; "building": string; "unit": string; "floor": string; "revision": string; }; "title": string; "data": Record<string, VastuJsonValue>; "retentionDays": number; "expiresAtEpoch": number; "linkedScanIds": Array<string>; "linkedAssessmentIds": Array<string>; "archiveTier": { "months": number; "storedBytes": number; "priceCents": number; "setAtEpoch": number; "retainUntilEpoch": number; } | null; "externalId": string | null; "createdAtEpoch": number; "updatedAtEpoch": number; "contentHash": string; };
}
export interface VastuPropertiesCreateData {
  "propertyId": string;
  "ownerId": string;
  "ids": { "project": string; "building": string; "unit": string; "floor": string; "revision": string; };
  "title": string;
  "data": Record<string, VastuJsonValue>;
  "retentionDays": number;
  "expiresAtEpoch": number;
  "linkedScanIds": Array<string>;
  "linkedAssessmentIds": Array<string>;
  "archiveTier": { "months": number; "storedBytes": number; "priceCents": number; "setAtEpoch": number; "retainUntilEpoch": number; } | null;
  "externalId": string | null;
  "createdAtEpoch": number;
  "updatedAtEpoch": number;
  "contentHash": string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuPropertiesDeleteData {
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "propertyId": string;
  "deleted": boolean;
  "erasureStatus"?: "pending" | "completed";
  "erasureReceipt"?: { "schemaVersion": 1; "propertyId": string; "status": "completed"; "scope": "active-property-storage"; "completedAt": string; "removed": Array<{ "kind": string; "recordId"?: string; "artifactId"?: string; "artifactHash"?: string; "versionHash"?: string; "deleteMarker"?: boolean; "versionCount"?: number; "deleteMarkerCount"?: number; "versionsSha256"?: string; }>; "retained": Array<{ "kind": string; "purpose": string; }>; "backupRetentionDays": number; "backupPolicy": string; "hashAlgorithm": "SHA-256"; "receiptHash": string; "linkedScanIds"?: Array<string>; "linkedAssessmentIds"?: Array<string>; "deletedByAccountHash": string; "deletedAtEpoch": number; "revisionId"?: string; "receiptId"?: string; };
  "retryAfterEpoch"?: number;
  "exportDeleted"?: boolean;
  "linkedScanIds"?: Array<string>;
  "linkedAssessmentIds"?: Array<string>;
  "revisionId"?: string;
  "replayed"?: boolean;
  "receiptId"?: string;
  "receiptStatus"?: "pending" | "completed";
  "readReceipt"?: string;
}
export interface VastuPropertiesGetData {
  "propertyId": string;
  "ownerId": string;
  "ids": { "project": string; "building": string; "unit": string; "floor": string; "revision": string; };
  "title": string;
  "data": Record<string, VastuJsonValue>;
  "retentionDays": number;
  "expiresAtEpoch": number;
  "linkedScanIds": Array<string>;
  "linkedAssessmentIds": Array<string>;
  "archiveTier": { "months": number; "storedBytes": number; "priceCents": number; "setAtEpoch": number; "retainUntilEpoch": number; } | null;
  "externalId": string | null;
  "createdAtEpoch": number;
  "updatedAtEpoch": number;
  "contentHash": string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuPropertiesLinkScanData {
  "propertyId": string;
  "ownerId": string;
  "ids": { "project": string; "building": string; "unit": string; "floor": string; "revision": string; };
  "title": string;
  "data": Record<string, VastuJsonValue>;
  "retentionDays": number;
  "expiresAtEpoch": number;
  "linkedScanIds": Array<string>;
  "linkedAssessmentIds": Array<string>;
  "archiveTier": { "months": number; "storedBytes": number; "priceCents": number; "setAtEpoch": number; "retainUntilEpoch": number; } | null;
  "externalId": string | null;
  "createdAtEpoch": number;
  "updatedAtEpoch": number;
  "contentHash": string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuPropertiesListData {
  "properties": Array<{ "propertyId": string; "ownerId": string; "ids": { "project": string; "building": string; "unit": string; "floor": string; "revision": string; }; "title": string; "data": Record<string, VastuJsonValue>; "retentionDays": number; "expiresAtEpoch": number; "linkedScanIds": Array<string>; "linkedAssessmentIds": Array<string>; "archiveTier": { "months": number; "storedBytes": number; "priceCents": number; "setAtEpoch": number; "retainUntilEpoch": number; } | null; "externalId": string | null; "createdAtEpoch": number; "updatedAtEpoch": number; "contentHash": string; }>;
  "nextCursor": string | null;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuPropertiesUpdateData {
  "propertyId": string;
  "ownerId": string;
  "ids": { "project": string; "building": string; "unit": string; "floor": string; "revision": string; };
  "title": string;
  "data": Record<string, VastuJsonValue>;
  "retentionDays": number;
  "expiresAtEpoch": number;
  "linkedScanIds": Array<string>;
  "linkedAssessmentIds": Array<string>;
  "archiveTier": { "months": number; "storedBytes": number; "priceCents": number; "setAtEpoch": number; "retainUntilEpoch": number; } | null;
  "externalId": string | null;
  "createdAtEpoch": number;
  "updatedAtEpoch": number;
  "contentHash": string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuQuoteCalculateData {
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "workflowId": string;
  "currency": "USD";
  "subtotal": string;
  "total": string;
  "lineItems": Array<{ "slug"?: string; "label"?: string; "quantity"?: number; "baseCostUsd"?: string; "totalPriceUsd"?: string; "category"?: string; }>;
  "explanation": string;
}
export interface VastuReceiptVerifyData {
  "valid": true;
  "receipt": { "assessmentId": string; "inputHash": string; "resultHash": string; "rulesVersion": string; "score": number; "grade": string | null; "sourceLabels": Array<string>; "timestamp": number; };
  "inputMatched": boolean | null;
  "charged": 0;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuRemediationTaskData {
  "taskId": string;
  "reportRef": string;
  "findingRef": string;
  "remedyKey": string;
  "title": string;
  "status": "pending" | "in_progress" | "completed" | "cancelled";
  "assignee"?: string | null;
  "dueDate"?: string | null;
  "evidence"?: Array<{ "reference": string; "photoRef"?: string | null; "note"?: string | null; }>;
  "createdAt"?: number;
  "updatedAt"?: number;
  "completedAt"?: number | null;
  "reassessment"?: Record<string, VastuJsonValue>;
  "reassessmentLink"?: { "operation": string; "method": "POST"; "request": { "propertyId": string; }; "resultPointer": string; "propertyId": string; "taskId": string; "assessmentId": string; };
  "history"?: Array<Record<string, VastuJsonValue>>;
}
export interface VastuRemedyComparisonData {
  "before": { "score"?: number | null; "grade"?: string | null; "defectCount"?: number; "prescribedCount"?: number; "defects"?: Array<{ "room"?: string; "zone"?: string; "issue"?: string; "severity"?: string; "remedy"?: string; "recommendedZone"?: string | null; "source"?: string; "classification"?: string; "remedyClassification"?: string | null; "remedySource"?: string | null; }>; };
  "after": { "score"?: number | null; "grade"?: string | null; "defectCount"?: number; "prescribedCount"?: number; "defects"?: Array<{ "room"?: string; "zone"?: string; "issue"?: string; "severity"?: string; "remedy"?: string; "recommendedZone"?: string | null; "source"?: string; "classification"?: string; "remedyClassification"?: string | null; "remedySource"?: string | null; }>; };
  "scoreDelta": number | null;
  "scoring": Record<string, VastuJsonValue>;
  "verdict": string | null;
  "remediesApplied": Array<Record<string, VastuJsonValue>>;
  "roomChanges": Array<Record<string, VastuJsonValue>>;
  "sources": Array<string>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "system"?: string;
  "tradition"?: string;
  "verified"?: boolean;
  "notAssessed"?: Array<{ "room": string; "zone": string; "reason": "no placement rule for this space type"; "graded": false; }>;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "remedySteps"?: Array<VastuRemedySteps>;
}
export interface VastuRemedySteps {
  "code": string;
  "room": string | null;
  "zone": "NE" | "N" | "NW" | "W" | "SW" | "S" | "SE" | "E" | "CENTER";
  "steps": Array<{ "step": "weight" | "today" | "arrange" | "custom" | "owner" | "tenant" | "leave"; "advice": string; "source"?: string; }>;
  "remedyClassification": "convention";
  "remedySource": string;
}
export interface VastuRoadOrientationData {
  "roadAnalysis": Array<Record<string, VastuJsonValue>>;
  "beneficRoads": Array<string>;
  "cautionRoads": Array<string>;
  "veedhiShoola": Record<string, VastuJsonValue>;
  "sources": Array<string>;
  "verified": boolean;
  "chaturMukhi"?: boolean;
  "hasNorthOrEastRoad"?: boolean;
  "input"?: Record<string, VastuJsonValue>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "provenance"?: Record<string, VastuJsonValue>;
  "summary"?: string;
  "system"?: string;
  "verdict"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuRoomData {
  "system": string;
  "method": string;
  "room": string;
  "placement": Record<string, VastuJsonValue>;
  "verdict": string;
  "severity": string;
  "idealZones": Array<string>;
  "acceptableZones": Array<string>;
  "forbiddenZones": Array<string>;
  "defect": Record<string, VastuJsonValue> | null;
  "remedy": string | null;
  "remedyType": string | null;
  "guidance": string | null;
  "citation": Record<string, VastuJsonValue>;
  "verified": boolean;
  "meta": Record<string, VastuJsonValue>;
  "storageType"?: string;
  "placementVerified"?: boolean;
  "guidanceClassification"?: string | null;
  "uncertainty"?: VastuMeasurementUncertainty;
  "roomTypeApplied"?: "master_bedroom" | "bedroom" | "guest" | "children";
  "roomTypeDefaulted"?: boolean;
  "roomTypeNote"?: string;
  "merchantCatalogId"?: string;
  "merchantCatalogRevision"?: number;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "remedySteps"?: Array<VastuRemedySteps>;
}
export interface VastuRuleVersionsData {
  "currentVersion": string;
  "retainedVersions": number;
  "versions": Array<string>;
  "scope": string;
  "scoringVersion": string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuScanStoredData {
  "schemaVersion": 1;
  "propertyId": string;
  "snapshot": VastuJsonValue;
  "audit": VastuJsonValue;
  "scanQuality": VastuJsonValue | null;
  "captureVerification": "unverified-caller-input";
  "geometryUnits": "metres";
  "assessmentNote": string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "auditStatus"?: { "status": "accepted" | "provisional"; "reasons": Array<string>; };
}
export interface VastuScansDeleteData {
  "scanId": string;
  "deleted": boolean;
  "deletionScope": string;
  "persistence": "account-store" | "preview-only";
  "previewNote"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "propertyId"?: string | null;
  "settlement"?: string;
  "alreadyDeleted"?: boolean;
  "receiptId"?: string;
  "deletionReceipt"?: { "schemaVersion": 1; "kind": "scan-deletion" | "scan-deletion-preview"; "scanId": string; "scope": "saved-scan-record" | "synthetic-scan"; "removed": Array<{ "kind": string; "artifactId": string; }>; "scopeNote"?: string; "deletedByAccountHash": string; "deletedAtEpoch": number; "deletedAt": string; "hashAlgorithm": "SHA-256" | "none"; "receiptId": string; "receiptHash": string; };
}
export interface VastuScansListData {
  "scans": Array<VastuJsonValue>;
  "nextCursor": string | null;
  "paginationNote"?: string;
  "persistence": "account-store" | "preview-only";
  "previewNote"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuScansRetrieveData {
  "scan": VastuJsonValue;
  "persistence": "account-store" | "preview-only";
  "previewNote"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "remedySteps"?: Array<VastuRemedySteps>;
}
export interface VastuScansSaveData {
  "scan": VastuJsonValue;
  "replayed": boolean;
  "retentionNote"?: string;
  "persistence": "account-store" | "preview-only";
  "previewNote"?: string;
  "deviceAttestation"?: VastuJsonValue;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "remedySteps"?: Array<VastuRemedySteps>;
}
export interface VastuScansTimelapseData {
  "propertyId": string;
  "scans": Array<VastuJsonValue>;
  "comparisonNote": string;
  "physicalChangeVerified": false;
  "persistence": "account-store" | "preview-only";
  "previewNote"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuSingleRoomAuditData {
  "input": Record<string, VastuJsonValue>;
  "gradedAs"?: Array<{ "roomType": string; "zone": string; "gradedAs": "guest" | "study" | "bedroom"; "basis": "modern Vastu consultancy practice proxy"; }>;
  "compliance": string;
  "severity": string;
  "recommendedZone": string | null;
  "remedy": string;
  "sources": Array<string>;
  "verified": boolean;
  "computed": boolean;
  "classification": string;
  "remedyKey"?: string | null;
  "remedyParams"?: Record<string, VastuJsonValue>;
  "remedyClassification"?: string | null;
  "remedySource"?: string | null;
  "merchantCatalogId"?: string;
  "merchantCatalogRevision"?: number;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "remedySteps"?: Array<VastuRemedySteps>;
}
export interface VastuSpecializedAuditData {
  "system": string;
  "method": string;
  "buildingType": string;
  "score": number | null;
  "grade": string | null;
  "scoringBasis": string;
  "auditedRooms": number;
  "idealCount": number;
  "compliantCount": number;
  "defectCount": number;
  "findings": Array<{ "room"?: string; "zone"?: string; "function"?: string; "status"?: string; "severity"?: string; "idealZones"?: Array<string>; "deity"?: string; "deityClassification"?: string; "deitySource"?: string; "element"?: string; "elementTradition"?: string; "waterEffect"?: Record<string, VastuJsonValue> | null; "note"?: string; "verified"?: boolean; "computed"?: boolean; "classification"?: string; "tradition"?: string; "source"?: string; }>;
  "remedies": Array<Record<string, VastuJsonValue>>;
  "unknownRooms": Array<Record<string, VastuJsonValue>>;
  "sources": Array<string>;
  "provenance": Record<string, VastuJsonValue>;
  "meta": Record<string, VastuJsonValue>;
  "buildingDirection"?: Record<string, VastuJsonValue>;
  "notAssessed"?: Array<{ "room": string; "zone": string; "reason": "no placement rule for this space type"; "graded": false; }>;
  "scoreNote"?: string;
  "uncertainty"?: VastuMeasurementUncertainty;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "receipt"?: { "format": "JWS"; "token": string; "verifyUrl": string; "keyUrl": string; };
  "remedySteps"?: Array<VastuRemedySteps>;
}
export interface VastuSunPathData {
  "input": { "lat": number; "lon": number; "date": string; };
  "sunriseUtc"?: string;
  "sunriseAzimuthDeg"?: number;
  "solarNoonUtc"?: string;
  "solarNoonAzimuthDeg"?: number;
  "solarNoonElevationDeg"?: number;
  "sunsetUtc"?: string;
  "sunsetAzimuthDeg"?: number;
  "declinationDeg"?: number;
  "arc": Array<Record<string, VastuJsonValue>>;
  "sources": Array<string>;
  "verified": boolean;
  "dayStatus"?: "normal" | "polarDay" | "polarNight";
  "note"?: string;
  "noonUtc"?: string;
  "noonElevationDeg"?: number;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuTimingData {
  "system": string;
  "method": string;
  "activity": string;
  "input": Record<string, VastuJsonValue>;
  "summary": Record<string, VastuJsonValue>;
  "auspiciousDates": Array<Record<string, VastuJsonValue>>;
  "meta": Record<string, VastuJsonValue>;
  "guidance": Record<string, VastuJsonValue>;
  "foundationRite"?: Record<string, VastuJsonValue>;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuWallAnalysisData {
  "idealWalls": Array<Record<string, VastuJsonValue>>;
  "observedAnalysis": Record<string, VastuJsonValue> | null;
  "sources": Array<Record<string, VastuJsonValue>>;
  "verified": boolean;
  "idealOrdering"?: string;
  "input"?: Record<string, VastuJsonValue>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "principle"?: string;
  "system"?: string;
  "tradition"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuWorkflowData {
  "revision": number;
  "mutationId"?: string;
  "contentHash"?: string;
  "expiresAt"?: number;
  "updatedAt"?: number;
  "deleted"?: boolean;
  "data"?: { "propertyId"?: string; "catalogId"?: string; "tasks"?: Record<string, VastuRemediationTaskData>; "items"?: Array<{ "remedyKey": string; "itemId": string; "kind": "sku" | "service"; "label": string; "availability": "in_stock" | "out_of_stock" | "on_request" | "unavailable"; "link"?: string | null; "referralRef"?: string | null; }>; };
  "remedies"?: Array<{ "remedyKey"?: string; "remedy"?: string; "classification"?: string; "source"?: string; "mappedItems"?: Array<{ "remedyKey": string; "itemId": string; "kind": "sku" | "service"; "label": string; "availability": "in_stock" | "out_of_stock" | "on_request" | "unavailable"; "link"?: string | null; "referralRef"?: string | null; }>; }>;
  "merchantCatalogId"?: string;
  "merchantCatalogRevision"?: number;
}
export interface VastuWorkspaceData {
  "record"?: Record<string, VastuJsonValue>;
  "replayed"?: boolean;
  "records"?: Array<Record<string, VastuJsonValue>>;
  "id"?: string;
  "title"?: string;
  "expiresAt"?: number;
  "reset"?: boolean;
  "deletedRecords"?: number;
  "payload"?: string;
  "headers"?: Record<string, VastuJsonValue>;
  "deliveryMode"?: string;
  "retentionDays"?: number;
  "maxRecords"?: number;
  "html"?: string;
  "svg"?: string;
}
export interface VastuZoneReferenceData {
  "system"?: string;
  "method"?: string;
  "zoneCount": number;
  "zones": Array<Record<string, VastuJsonValue>>;
  "note"?: string;
  "verified": boolean;
  "tradition"?: string;
  "meta"?: Record<string, VastuJsonValue>;
  "referenceVersion": string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
}
export interface VastuZoneWiseScoreData {
  "zones": Array<{ "zone"?: string; "zoneWeight"?: number; "zoneImportance"?: string; "score"?: number; "grade"?: string; "worstSeverity"?: string; "rooms"?: Array<{ "room"?: string; "severity"?: string; "compliant"?: boolean; "issue"?: string; "remedy"?: string | null; "remedyType"?: string | null; "remedyClassification"?: string | null; "remedySource"?: string | null; "recommendedZone"?: string | null; }>; "source"?: string; "verified"?: boolean; "tradition"?: string; }>;
  "sources": Array<Record<string, VastuJsonValue>>;
  "verified": boolean;
  "basis"?: string;
  "indexType"?: string;
  "input"?: Record<string, VastuJsonValue>;
  "meta"?: Record<string, VastuJsonValue>;
  "method"?: string;
  "overallGrade": string | null;
  "overallScore": number | null;
  "strongestZone"?: string | null;
  "system"?: string;
  "tradition"?: string;
  "weakestZone"?: string | null;
  "zoneWeightingNote"?: string;
  "scoring": { "version": string; "unit": string; "formula": string; "basis": string; "comparisonBasis": string; "classification": string; "inputPlacementCount": number; "uniquePlacementCount": number; "duplicatePlacementCount": number; "verified": false; };
  "notAssessed"?: Array<{ "room": string; "zone": string; "reason": "no placement rule for this space type"; "graded": false; }>;
  "scoreNote"?: string;
  "rulesVersion"?: "vastu-rules-2026-09-23" | "vastu-rules-2026-10-04" | "vastu-rules-2026-10-18" | "vastu-rules-2026-10-20";
  "receipt"?: { "format": "JWS"; "token": string; "verifyUrl": string; "keyUrl": string; };
  "remedySteps"?: Array<VastuRemedySteps>;
}
export type VastuArScanQualityResponse = VastuResponse<VastuArScanQualityData>;
export type VastuArTrueNorthCalibrateResponse = VastuResponse<VastuArTrueNorthData>;
export type VastuAssessmentsResponse = VastuResponseWithOptionalBilling<VastuAssessmentData>;
export interface VastuAssessmentsBatchResponse {
  success: true;
  data: VastuAssessmentBatchData;
}
export type VastuAuditFloorPlanResponse = VastuResponse<VastuFloorPlanAuditData>;
export type VastuAuditFloorPlanDetailedResponse = VastuResponse<VastuDetailedFloorPlanAuditData>;
export type VastuAuditSingleRoomResponse = VastuResponse<VastuSingleRoomAuditData>;
export type VastuCompareBeforeAfterRemedyResponse = VastuResponse<VastuRemedyComparisonData>;
export type VastuCompoundWallAnalysisResponse = VastuResponse<VastuWallAnalysisData>;
export type VastuDirectionAuspiciousFacingResponse = VastuResponse<VastuAuspiciousFacingData>;
export type VastuDirectionCorrectResponse = VastuResponse<VastuDirectionCorrectData>;
export type VastuDirectionDeclinationResponse = VastuResponse<VastuDirectionDeclinationData>;
export type VastuDirectionSunPathResponse = VastuResponse<VastuSunPathData>;
export type VastuDirectionZoneFromBearingResponse = VastuResponse<VastuBearingZoneData>;
export type VastuElementsBalanceSuggestResponse = VastuResponse<VastuElementBalanceData>;
export type VastuElementsDistributionResponse = VastuResponse<VastuElementDistributionData>;
export type VastuEntranceObstructionCheckResponse = VastuResponse<VastuObstructionData>;
export type VastuEntrancePadaResponse = VastuResponse<VastuEntrancePadaData>;
export type VastuEntranceRecommendResponse = VastuResponse<VastuEntranceRecommendData>;
export type VastuFloorLevelAnalysisResponse = VastuResponse<VastuLevelAnalysisData>;
export type VastuFusionChartResponse = VastuResponse<VastuFusionChartData>;
export type VastuMandalaProject81PadaResponse = VastuResponse<VastuMandalaProjectionData>;
export type VastuMandalaProject9ZoneResponse = VastuResponse<VastuMandalaProjectionData>;
export type VastuMandalaProjectBrahmasthanResponse = VastuResponse<VastuBrahmasthanProjectionData>;
export type VastuMultiStoreyFloorRulesResponse = VastuResponse<VastuFloorRulesData>;
export type VastuPlacementBalconyResponse = VastuResponse<VastuPlacementData>;
export type VastuPlacementBorewellResponse = VastuResponse<VastuPlacementData>;
export type VastuPlacementGardenResponse = VastuResponse<VastuPlacementData>;
export type VastuPlacementGeneratorElectricalResponse = VastuResponse<VastuPlacementData>;
export type VastuPlacementMainGateResponse = VastuResponse<VastuMainGateData>;
export type VastuPlacementOverheadTankResponse = VastuResponse<VastuPlacementData>;
export type VastuPlacementSepticTankResponse = VastuResponse<VastuPlacementData>;
export type VastuPlacementTreeResponse = VastuResponse<VastuPlacementData>;
export type VastuPlacementWellResponse = VastuResponse<VastuPlacementData>;
export type VastuPlacementWindowResponse = VastuResponse<VastuPlacementData>;
export type VastuPlanAnalyzeResponse = VastuResponse<VastuPlanAuditData>;
export type VastuPlanFromRequirementsResponse = VastuResponse<VastuPlanGenerateData>;
export type VastuPlanGenerateResponse = VastuResponse<VastuPlanGenerateData>;
export type VastuPlanOptimizeResponse = VastuResponse<VastuPlanOptimizeData>;
export type VastuPlanReportResponse = VastuResponse<VastuPlanAuditData>;
export type VastuPlanUploadResponse = VastuResponse<VastuPlanAuditData>;
export type VastuPlotExtensionsCutsResponse = VastuResponse<VastuPlotExtensionsCutsData>;
export type VastuPlotOrientationResponse = VastuResponse<VastuPlotOrientationData>;
export type VastuPlotRatioResponse = VastuResponse<VastuPlotRatioData>;
export type VastuPlotRoadOrientationResponse = VastuResponse<VastuRoadOrientationData>;
export type VastuPlotShapeResponse = VastuResponse<VastuPlotShapeData>;
export type VastuPlotSlopeResponse = VastuResponse<VastuPlotSlopeData>;
export type VastuReferenceColorsByZoneResponse = VastuResponse<VastuZoneReferenceData>;
export type VastuReferenceDefectsCatalogResponse = VastuResponse<VastuCatalogReferenceData>;
export type VastuReferenceDirections16Response = VastuResponse<VastuDirectionsReferenceData>;
export type VastuReferenceDirections32Response = VastuResponse<VastuDirections32ReferenceData>;
export type VastuReferenceDirections8Response = VastuResponse<VastuDirectionsReferenceData>;
export type VastuReferenceGateObstructionsResponse = VastuResponse<VastuCatalogReferenceData>;
export type VastuReferenceMandala45DevatasResponse = VastuResponse<VastuMandalaReferenceData>;
export type VastuReferenceMandala64PadaResponse = VastuResponse<VastuMandalaReferenceData>;
export type VastuReferenceMandala9ZoneResponse = VastuResponse<VastuMandalaReferenceData>;
export type VastuReferenceMaterialsByZoneResponse = VastuResponse<VastuZoneReferenceData>;
export type VastuReferenceRemediesCatalogResponse = VastuResponse<VastuCatalogReferenceData>;
export type VastuRoomBedroomResponse = VastuResponse<VastuRoomData>;
export type VastuRoomDiningResponse = VastuResponse<VastuRoomData>;
export type VastuRoomKitchenResponse = VastuResponse<VastuRoomData>;
export type VastuRoomLivingResponse = VastuResponse<VastuRoomData>;
export type VastuRoomPoojaResponse = VastuResponse<VastuRoomData>;
export type VastuRoomStaircaseResponse = VastuResponse<VastuRoomData>;
export type VastuRoomStoreResponse = VastuResponse<VastuRoomData>;
export type VastuRoomStudyResponse = VastuResponse<VastuRoomData>;
export type VastuRoomToiletResponse = VastuResponse<VastuRoomData>;
export type VastuRoomWaterStorageResponse = VastuResponse<VastuRoomData>;
export type VastuScoreComplianceIndexResponse = VastuResponse<VastuComplianceIndexData>;
export type VastuScoreOverallResponse = VastuResponse<VastuOverallScoreData>;
export type VastuScoreZoneWiseResponse = VastuResponse<VastuZoneWiseScoreData>;
export type VastuSpecializedCommercialResponse = VastuResponse<VastuSpecializedAuditData>;
export type VastuSpecializedEducationalResponse = VastuResponse<VastuSpecializedAuditData>;
export type VastuSpecializedFactoryResponse = VastuResponse<VastuSpecializedAuditData>;
export type VastuSpecializedHospitalResponse = VastuResponse<VastuSpecializedAuditData>;
export type VastuSpecializedResidentialResponse = VastuResponse<VastuSpecializedAuditData>;
export type VastuSpecializedRestaurantResponse = VastuResponse<VastuSpecializedAuditData>;
export type VastuSpecializedTempleResponse = VastuResponse<VastuSpecializedAuditData>;
export type VastuTimingBhumiPujanResponse = VastuResponse<VastuTimingData>;
export type VastuTimingConstructionStartResponse = VastuResponse<VastuTimingData>;
export type VastuTimingGrihapraveshResponse = VastuResponse<VastuTimingData>;
export type VastuTimingVastuShantiResponse = VastuResponse<VastuTimingData>;
export type VastuArHeatmapRasterResponse = VastuResponse<VastuArHeatmapRasterData>;
export type VastuArAnchorRecommendationsResponse = VastuResponse<VastuArAnchorRecommendationsData>;
export type VastuArZoneTexturesResponse = VastuResponse<VastuArZoneTexturesData>;
export type VastuArYantraMeshesResponse = VastuResponse<VastuArYantraMeshesData>;
export type VastuArDeityIconsResponse = VastuResponse<VastuArDeityIconsData>;
export type VastuArRoomCaptureResponse = VastuResponse<VastuArRoomCaptureData>;
export interface VastuScansSaveResponse { success: true; data: VastuScansSaveData; billing?: VastuResponseBilling | null; meta?: VastuResponseMeta }
export interface VastuScansRetrieveResponse { success: true; data: VastuScansRetrieveData; billing?: VastuResponseBilling | null; meta?: VastuResponseMeta }
export interface VastuScansListResponse { success: true; data: VastuScansListData; billing?: VastuResponseBilling | null; meta?: VastuResponseMeta }
export interface VastuArAttestationChallengeResponse { success: true; data: VastuArAttestationChallengeData; billing?: VastuResponseBilling | null; meta?: VastuResponseMeta }
export interface VastuScansDeleteResponse { success: true; data: VastuScansDeleteData; billing?: VastuResponseBilling | null; meta?: VastuResponseMeta }
export interface VastuScansTimelapseResponse { success: true; data: VastuScansTimelapseData; billing?: VastuResponseBilling | null; meta?: VastuResponseMeta }
export interface VastuCommerceBilling {
  "chargedCents"?: number;
  "actionCents"?: number;
  "meterCents"?: number;
  "totalCents"?: number;
  "storedBytes"?: number;
  "refundedCents"?: number;
  "endpoint"?: string;
  "refundPending"?: boolean;
}
export interface VastuDrawingSheetRequestTitleBlock {
  project: string;
  architect: string;
  drawingNumber?: string;
  revision?: string;
  date?: string;
}

export interface VastuDrawingSheetRequestFieldEvidenceItem {
  label: string;
  note?: string;
  roomId?: string;
  imageDataUrl?: string;
}

export interface VastuDrawingSheetRequest {
  plan: Record<string, VastuJsonValue>;
  titleBlock: VastuDrawingSheetRequestTitleBlock;
  paperSize?: string;
  scaleDenominator?: number;
  format?: string;
  zoneOverlay?: boolean;
  dimensions?: boolean;
  fieldEvidence?: Array<VastuDrawingSheetRequestFieldEvidenceItem>;
}

export interface VastuWorkspaceRequestDrawingTitleBlock {
  project: string;
  architect: string;
  drawingNumber?: string;
  revision?: string;
  date?: string;
}

export interface VastuWorkspaceRequestDrawingFieldEvidenceItem {
  label: string;
  note?: string;
  roomId?: string;
  imageDataUrl?: string;
}

export interface VastuWorkspaceRequestDrawing {
  plan: Record<string, VastuJsonValue>;
  titleBlock: VastuWorkspaceRequestDrawingTitleBlock;
  paperSize?: string;
  scaleDenominator?: number;
  format?: string;
  zoneOverlay?: boolean;
  dimensions?: boolean;
  fieldEvidence?: Array<VastuWorkspaceRequestDrawingFieldEvidenceItem>;
}

export interface VastuWorkspaceRequest {
  propertyId?: string;
  jobId?: string;
  idempotencyKey?: string;
  title?: string;
  input?: Record<string, VastuJsonValue>;
  outcome?: string;
  webhookSecret?: string;
  drawing?: VastuWorkspaceRequestDrawing;
}

export interface VastuDrawingSheetResponse { success: boolean; data: VastuDrawingSheetData; billing?: VastuCommerceBilling }
export interface VastuWorkspaceResponse { success: boolean; data: VastuWorkspaceData; billing?: VastuCommerceBilling; mode: "sandbox" }
export type VastuWorkspaceOperation = "properties" | "jobs" | "get" | "list" | "reset" | "webhook" | "report";
export interface VastuPropertiesCreateRequestIds {
  "project": string;
  "building": string;
  "unit": string;
  "floor": string;
  "revision": string;
}
export interface VastuPropertiesCreateRequest extends VastuUsageAttribution {
  "propertyId"?: string;
  "ids": { "project": string; "building": string; "unit": string; "floor": string; "revision": string; };
  "title": string;
  "data": Record<string, VastuJsonValue>;
  "retentionDays": number;
  "linkedScanIds"?: Array<string>;
  "linkedAssessmentIds"?: Array<string>;
  "externalId"?: string;
}
export interface VastuPropertiesUpdateRequestIds {
  "project": string;
  "building": string;
  "unit": string;
  "floor": string;
  "revision": string;
}
export interface VastuPropertiesUpdateRequest extends VastuUsageAttribution {
  "propertyId": string;
  "ids": { "project": string; "building": string; "unit": string; "floor": string; "revision": string; };
  "title": string;
  "data": Record<string, VastuJsonValue>;
  "retentionDays": number;
  "linkedScanIds"?: Array<string>;
  "linkedAssessmentIds"?: Array<string>;
  "externalId"?: string;
}
export interface VastuPropertiesGetRequest extends VastuUsageAttribution {
  "propertyId": string;
}
export interface VastuPropertiesListRequest extends VastuUsageAttribution {
  "limit"?: number;
  "cursor"?: string;
}
export interface VastuPropertiesDeleteRequest extends VastuUsageAttribution {
  "propertyId": string;
}
export interface VastuPropertiesLinkScanRequest extends VastuUsageAttribution {
  "propertyId": string;
  "addScanIds"?: Array<string>;
  "addAssessmentIds"?: Array<string>;
  "replace"?: boolean;
}
export interface VastuArchiveTierRequest extends VastuUsageAttribution {
  "propertyId": string;
  "months": number;
  "preview"?: boolean;
}
export interface VastuArchiveExportRequest extends VastuUsageAttribution {
  "propertyId": string;
}
export interface VastuArchiveDeleteRequest extends VastuUsageAttribution {
  "propertyId": string;
  "confirmPropertyId": string;
}
export interface VastuArchiveSummaryRequest extends VastuUsageAttribution {
  "propertyId": string;
}
export interface VastuFeedListingsRequestRowsItemPlanAsset {
  "kind": "url" | "uploadId";
  "value": string;
}
export interface VastuFeedListingsRequestRowsItem {
  "externalId": string;
  "revision": string;
  "project": string;
  "building": string;
  "unit": string;
  "floor": string;
  "title": string;
  "address"?: string | null;
  "city"?: string | null;
  "bearingDeg"?: number | null;
  "planAsset"?: { "kind": "url" | "uploadId"; "value": string; } | null;
  "retentionDays"?: number;
}
export interface VastuFeedListingsRequest extends VastuUsageAttribution {
  "csv"?: string;
  "rows"?: Array<{ "externalId": string; "revision": string; "project": string; "building": string; "unit": string; "floor": string; "title": string; "address"?: string | null; "city"?: string | null; "bearingDeg"?: number | null; "planAsset"?: { "kind": "url" | "uploadId"; "value": string; } | null; "retentionDays"?: number; }>;
  "dryRun"?: boolean;
  "skipDuplicates"?: boolean;
}
export interface VastuQuoteCalculateRequestOperationsItem {
  "op": string;
  "quantity"?: number;
  "label"?: string;
}
export interface VastuQuoteCalculateRequest extends VastuUsageAttribution {
  "workflowId"?: string;
  "operations"?: Array<{ "op": string; "quantity"?: number; "label"?: string; }>;
  "retentionMonths"?: number;
  "retentionStoredBytes"?: number;
}
export interface VastuPropertiesCreateResponse { success: true; data: VastuPropertiesCreateData; billing?: VastuCommerceBilling; changed?: boolean; preview?: boolean }
export interface VastuPropertiesUpdateResponse { success: true; data: VastuPropertiesUpdateData; billing?: VastuCommerceBilling; changed?: boolean; preview?: boolean }
export interface VastuPropertiesGetResponse { success: true; data: VastuPropertiesGetData; billing?: VastuCommerceBilling; changed?: boolean; preview?: boolean }
export interface VastuPropertiesListResponse { success: true; data: VastuPropertiesListData; billing?: VastuCommerceBilling; changed?: boolean; preview?: boolean }
export interface VastuPropertiesDeleteResponse { success: true; data: VastuPropertiesDeleteData; billing?: VastuCommerceBilling; changed?: boolean; preview?: boolean }
export interface VastuPropertiesLinkScanResponse { success: true; data: VastuPropertiesLinkScanData; billing?: VastuCommerceBilling; changed?: boolean; preview?: boolean }
export interface VastuArchiveTierResponse { success: true; data: VastuArchiveTierData; billing?: VastuCommerceBilling; changed?: boolean; preview?: boolean }
export interface VastuArchiveExportResponse { success: true; data: VastuArchiveExportData; billing?: VastuCommerceBilling; changed?: boolean; preview?: boolean }
export interface VastuArchiveDeleteResponse { success: true; data: VastuArchiveDeleteData; billing?: VastuCommerceBilling; changed?: boolean; preview?: boolean }
export interface VastuArchiveSummaryResponse { success: true; data: VastuArchiveSummaryData; billing?: VastuCommerceBilling; changed?: boolean; preview?: boolean }
export interface VastuFeedListingsResponse { success: true; data: VastuFeedListingsData; billing?: VastuCommerceBilling; changed?: boolean; preview?: boolean }
export interface VastuQuoteCalculateResponse { success: true; data: VastuQuoteCalculateData; billing?: VastuCommerceBilling; changed?: boolean; preview?: boolean }

export interface VastuWorkflowBilling {
  "charged": string;
  "currency": "USD";
}
export interface VastuRemediationTasksUpsertRequestTaskEvidenceItem {
  "reference": string;
  "photoRef"?: string | null;
  "note"?: string | null;
}
export interface VastuRemediationTasksUpsertRequestTask {
  "taskId": string;
  "reportRef": string;
  "findingRef": string;
  "remedyKey": string;
  "title": string;
  "status": "pending" | "in_progress" | "completed" | "cancelled";
  "assignee"?: string | null;
  "dueDate"?: string | null;
  "evidence"?: Array<{ "reference": string; "photoRef"?: string | null; "note"?: string | null; }>;
}
export interface VastuRemediationTasksUpsertRequest {
  "expectedRevision": number;
  "mutationId": string;
  "propertyId": string;
  "task": { "taskId": string; "reportRef": string; "findingRef": string; "remedyKey": string; "title": string; "status": "pending" | "in_progress" | "completed" | "cancelled"; "assignee"?: string | null; "dueDate"?: string | null; "evidence"?: Array<{ "reference": string; "photoRef"?: string | null; "note"?: string | null; }>; };
}
export interface VastuRemediationTasksListRequest {
  "propertyId": string;
}
export interface VastuRemediationTasksDeleteRequest {
  "id": string;
  "confirmId": string;
}
export interface VastuRemediationReassessRequestPlanRoomsItem {
  "name"?: string;
  "room"?: string;
  "roomType"?: string;
  "label"?: string;
  "zone"?: string;
  "direction"?: string;
  "x"?: number;
  "y"?: number;
  "w"?: number;
  "h"?: number;
  "width"?: number;
  "height"?: number;
  "polygon"?: Array<VastuJsonValue>;
  "outline"?: Array<VastuJsonValue>;
  "area"?: number;
  "headingErrorDeg"?: number;
  "positionErrorM"?: number;
}
export interface VastuRemediationReassessRequestPlanImportReview {
  "northKnown": boolean;
  "scaleKnown": boolean;
  "analysisReady": boolean;
  "coordinateFrame": "north-up" | "drawing-up";
  "units": "m" | "drawing-units";
}
export interface VastuRemediationReassessRequestPlan {
  "rooms": Array<{ "name"?: string; "room"?: string; "roomType"?: string; "label"?: string; "zone"?: string; "direction"?: string; "x"?: number; "y"?: number; "w"?: number; "h"?: number; "width"?: number; "height"?: number; "polygon"?: Array<VastuJsonValue>; "outline"?: Array<VastuJsonValue>; "area"?: number; "headingErrorDeg"?: number; "positionErrorM"?: number; }>;
  "plot"?: Record<string, VastuJsonValue>;
  "zoneResolution"?: 8 | 16 | 32;
  "headingErrorDeg"?: number;
  "positionErrorM"?: number;
  "importReview"?: { "northKnown": boolean; "scaleKnown": boolean; "analysisReady": boolean; "coordinateFrame": "north-up" | "drawing-up"; "units": "m" | "drawing-units"; };
  "merchantCatalogId"?: string;
}
export interface VastuRemediationReassessRequest {
  "expectedRevision": number;
  "mutationId": string;
  "propertyId": string;
  "taskId": string;
  "plan": { "rooms": Array<{ "name"?: string; "room"?: string; "roomType"?: string; "label"?: string; "zone"?: string; "direction"?: string; "x"?: number; "y"?: number; "w"?: number; "h"?: number; "width"?: number; "height"?: number; "polygon"?: Array<VastuJsonValue>; "outline"?: Array<VastuJsonValue>; "area"?: number; "headingErrorDeg"?: number; "positionErrorM"?: number; }>; "plot"?: Record<string, VastuJsonValue>; "zoneResolution"?: 8 | 16 | 32; "headingErrorDeg"?: number; "positionErrorM"?: number; "importReview"?: { "northKnown": boolean; "scaleKnown": boolean; "analysisReady": boolean; "coordinateFrame": "north-up" | "drawing-up"; "units": "m" | "drawing-units"; }; "merchantCatalogId"?: string; };
}
export interface VastuMerchantCatalogUploadRequest {
  "expectedRevision": number;
  "mutationId": string;
  "catalogId": string;
  "format": "csv" | "json";
  "content": VastuJsonValue;
}
export interface VastuMerchantCatalogGetRequest {
  "catalogId": string;
}
export interface VastuMerchantCatalogDeleteRequest {
  "id": string;
  "confirmId": string;
}
export interface VastuMerchantRemediesRequest {
  "catalogId": string;
  "remedyKeys": Array<string>;
}
export interface VastuRemediationTasksUpsertResponse { success: true; data: VastuWorkflowData; billing: VastuWorkflowBilling; replayed: boolean }
export interface VastuRemediationTasksListResponse { success: true; data: VastuWorkflowData; billing: VastuWorkflowBilling; replayed: boolean }
export interface VastuRemediationTasksDeleteResponse { success: true; data: VastuWorkflowData; billing: VastuWorkflowBilling; replayed: boolean }
export interface VastuRemediationReassessResponse { success: true; data: VastuWorkflowData; billing: VastuWorkflowBilling; replayed: boolean }
export interface VastuMerchantCatalogUploadResponse { success: true; data: VastuWorkflowData; billing: VastuWorkflowBilling; replayed: boolean }
export interface VastuMerchantCatalogGetResponse { success: true; data: VastuWorkflowData; billing: VastuWorkflowBilling; replayed: boolean }
export interface VastuMerchantCatalogDeleteResponse { success: true; data: VastuWorkflowData; billing: VastuWorkflowBilling; replayed: boolean }
export interface VastuMerchantRemediesResponse { success: true; data: VastuWorkflowData; billing: VastuWorkflowBilling; replayed: boolean }

export interface VastuPropertiesCollaborationGetRequest {
  propertyId: string;
  ownerId?: string;
}
export interface VastuPropertiesCollaborationGetResponse { success: true; data: VastuPropertiesCollaborationGetData; billing: { chargedCents: number } }
export interface VastuPropertiesCollaborationInviteRequest {
  propertyId: string;
  ownerId?: string;
  accountId?: string;
  email?: string;
  accept?: boolean;
  role: "viewer" | "editor" | "reviewer";
}
export interface VastuPropertiesCollaborationInviteResponse { success: true; data: VastuPropertiesCollaborationInviteData; billing: { chargedCents: number } }
export interface VastuPropertiesCollaborationRevokeRequest {
  propertyId: string;
  ownerId?: string;
  accountId?: string;
  invitationId?: string;
}
export interface VastuPropertiesCollaborationRevokeResponse { success: true; data: VastuPropertiesCollaborationRevokeData; billing: { chargedCents: number } }
export interface VastuPropertiesCollaborationMembersRequest {
  propertyId: string;
  ownerId?: string;
}
export interface VastuPropertiesCollaborationMembersResponse { success: true; data: VastuPropertiesCollaborationMembersData; billing: { chargedCents: number } }
export interface VastuPropertiesCollaborationCommentRequest {
  propertyId: string;
  ownerId?: string;
  assessmentId: string;
  revision: string;
  expectedContentHash: string;
  text: string;
}
export interface VastuPropertiesCollaborationCommentResponse { success: true; data: VastuPropertiesCollaborationCommentData; billing: { chargedCents: number } }
export interface VastuPropertiesCollaborationReviewRequest {
  propertyId: string;
  ownerId?: string;
  assessmentId: string;
  revision: string;
  expectedContentHash: string;
  decision: "approved" | "rejected";
}
export interface VastuPropertiesCollaborationReviewResponse { success: true; data: VastuPropertiesCollaborationReviewData; billing: { chargedCents: number } }
export interface VastuPropertiesCollaborationUpdateRequest {
  propertyId: string;
  ownerId?: string;
  revision: string;
  expectedContentHash: string;
  title: string;
  data: Record<string, VastuJsonValue>;
}
export interface VastuPropertiesCollaborationUpdateResponse { success: true; data: VastuPropertiesCollaborationUpdateData; billing: { chargedCents: number } }
export interface VastuPropertiesActivityListRequest {
  propertyId: string;
  ownerId?: string;
  cursor?: number;
  limit?: number;
}
export interface VastuPropertiesActivityListResponse { success: true; data: VastuPropertiesActivityListData; billing: { chargedCents: number } }
export interface VastuPropertiesActivityExportRequest {
  propertyId: string;
  ownerId?: string;
  cursor?: number;
  limit?: number;
}
export interface VastuPropertiesActivityExportResponse { success: true; data: VastuPropertiesActivityExportData; billing: { chargedCents: number } }

export interface VastuOperationContracts {
  "remediation/tasks/upsert": { method: 'POST'; request: VastuRemediationTasksUpsertRequest; auth: VastuApiKeyAuth; response: VastuRemediationTasksUpsertResponse; error: VastuErrorResponse };
  "remediation/tasks/list": { method: 'POST'; request: VastuRemediationTasksListRequest; auth: VastuApiKeyAuth; response: VastuRemediationTasksListResponse; error: VastuErrorResponse };
  "remediation/tasks/delete": { method: 'POST'; request: VastuRemediationTasksDeleteRequest; auth: VastuApiKeyAuth; response: VastuRemediationTasksDeleteResponse; error: VastuErrorResponse };
  "remediation/reassess": { method: 'POST'; request: VastuRemediationReassessRequest; auth: VastuApiKeyAuth; response: VastuRemediationReassessResponse; error: VastuErrorResponse };
  "merchant/catalog/upload": { method: 'POST'; request: VastuMerchantCatalogUploadRequest; auth: VastuApiKeyAuth; response: VastuMerchantCatalogUploadResponse; error: VastuErrorResponse };
  "merchant/catalog/get": { method: 'POST'; request: VastuMerchantCatalogGetRequest; auth: VastuApiKeyAuth; response: VastuMerchantCatalogGetResponse; error: VastuErrorResponse };
  "merchant/catalog/delete": { method: 'POST'; request: VastuMerchantCatalogDeleteRequest; auth: VastuApiKeyAuth; response: VastuMerchantCatalogDeleteResponse; error: VastuErrorResponse };
  "merchant/remedies": { method: 'POST'; request: VastuMerchantRemediesRequest; auth: VastuApiKeyAuth; response: VastuMerchantRemediesResponse; error: VastuErrorResponse };
  "plan/compare-versions": { method: 'POST'; request: VastuCompareVersionsRequest; auth: VastuApiKeyAuth; response: VastuCompareVersionsResponse; error: VastuErrorResponse };
  "receipt/verify": { method: 'POST'; request: VastuReceiptVerifyRequest; auth: VastuApiKeyAuth; response: VastuReceiptVerifyResponse; error: VastuErrorResponse };
  "rules/versions": { method: 'GET'; request: Record<string, never>; auth: VastuApiKeyAuth; response: VastuRuleVersionsResponse; error: VastuErrorResponse };
  "portfolio/search": { method: "POST"; request: VastuPortfolioSearchRequest; auth: VastuApiKeyAuth; response: VastuPortfolioSearchResponse; error: VastuErrorResponse };
  "portfolio/compare": { method: "POST"; request: VastuPortfolioCompareRequest; auth: VastuApiKeyAuth; response: VastuPortfolioCompareResponse; error: VastuErrorResponse };
  "portfolio/analytics": { method: "POST"; request: VastuPortfolioAnalyticsRequest; auth: VastuApiKeyAuth; response: VastuPortfolioAnalyticsResponse; error: VastuErrorResponse };
  "portfolio/usage": { method: "POST"; request: VastuPortfolioUsageRequest; auth: VastuApiKeyAuth; response: VastuPortfolioUsageResponse; error: VastuErrorResponse };
  "portfolio/usage/export": { method: "POST"; request: VastuPortfolioUsageExportRequest; auth: VastuApiKeyAuth; response: VastuPortfolioUsageExportResponse; error: VastuErrorResponse };
  "portfolio/budgets/set": { method: "POST"; request: VastuPortfolioBudgetsSetRequest; auth: VastuApiKeyAuth; response: VastuPortfolioBudgetsSetResponse; error: VastuErrorResponse };
  "portfolio/budgets/get": { method: "POST"; request: VastuPortfolioBudgetsGetRequest; auth: VastuApiKeyAuth; response: VastuPortfolioBudgetsGetResponse; error: VastuErrorResponse };
  "report/drawing-sheet": { method: "POST"; request: VastuDrawingSheetRequest; auth: VastuApiKeyAuth; response: VastuDrawingSheetResponse; error: VastuErrorResponse };
  "properties/collaboration/get": { method: 'POST'; request: VastuPropertiesCollaborationGetRequest; auth: VastuApiKeyAuth; response: VastuPropertiesCollaborationGetResponse; error: VastuErrorResponse };
  "properties/collaboration/invite": { method: 'POST'; request: VastuPropertiesCollaborationInviteRequest; auth: VastuApiKeyAuth; response: VastuPropertiesCollaborationInviteResponse; error: VastuErrorResponse };
  "properties/collaboration/revoke": { method: 'POST'; request: VastuPropertiesCollaborationRevokeRequest; auth: VastuApiKeyAuth; response: VastuPropertiesCollaborationRevokeResponse; error: VastuErrorResponse };
  "properties/collaboration/members": { method: 'POST'; request: VastuPropertiesCollaborationMembersRequest; auth: VastuApiKeyAuth; response: VastuPropertiesCollaborationMembersResponse; error: VastuErrorResponse };
  "properties/collaboration/comment": { method: 'POST'; request: VastuPropertiesCollaborationCommentRequest; auth: VastuApiKeyAuth; response: VastuPropertiesCollaborationCommentResponse; error: VastuErrorResponse };
  "properties/collaboration/review": { method: 'POST'; request: VastuPropertiesCollaborationReviewRequest; auth: VastuApiKeyAuth; response: VastuPropertiesCollaborationReviewResponse; error: VastuErrorResponse };
  "properties/collaboration/update": { method: 'POST'; request: VastuPropertiesCollaborationUpdateRequest; auth: VastuApiKeyAuth; response: VastuPropertiesCollaborationUpdateResponse; error: VastuErrorResponse };
  "properties/activity/list": { method: 'POST'; request: VastuPropertiesActivityListRequest; auth: VastuApiKeyAuth; response: VastuPropertiesActivityListResponse; error: VastuErrorResponse };
  "properties/activity/export": { method: 'POST'; request: VastuPropertiesActivityExportRequest; auth: VastuApiKeyAuth; response: VastuPropertiesActivityExportResponse; error: VastuErrorResponse };

  "properties/create": { method: 'POST'; request: VastuPropertiesCreateRequest; auth: VastuApiKeyAuth; response: VastuPropertiesCreateResponse; error: VastuErrorResponse };
  "properties/update": { method: 'POST'; request: VastuPropertiesUpdateRequest; auth: VastuApiKeyAuth; response: VastuPropertiesUpdateResponse; error: VastuErrorResponse };
  "properties/get": { method: 'POST'; request: VastuPropertiesGetRequest; auth: VastuApiKeyAuth; response: VastuPropertiesGetResponse; error: VastuErrorResponse };
  "properties/list": { method: 'POST'; request: VastuPropertiesListRequest; auth: VastuApiKeyAuth; response: VastuPropertiesListResponse; error: VastuErrorResponse };
  "properties/delete": { method: 'POST'; request: VastuPropertiesDeleteRequest; auth: VastuApiKeyAuth; response: VastuPropertiesDeleteResponse; error: VastuErrorResponse };
  "properties/link-scan": { method: 'POST'; request: VastuPropertiesLinkScanRequest; auth: VastuApiKeyAuth; response: VastuPropertiesLinkScanResponse; error: VastuErrorResponse };
  "archive/tier": { method: 'POST'; request: VastuArchiveTierRequest; auth: VastuApiKeyAuth; response: VastuArchiveTierResponse; error: VastuErrorResponse };
  "archive/export": { method: 'POST'; request: VastuArchiveExportRequest; auth: VastuApiKeyAuth; response: VastuArchiveExportResponse; error: VastuErrorResponse };
  "archive/delete": { method: 'POST'; request: VastuArchiveDeleteRequest; auth: VastuApiKeyAuth; response: VastuArchiveDeleteResponse; error: VastuErrorResponse };
  "archive/summary": { method: 'POST'; request: VastuArchiveSummaryRequest; auth: VastuApiKeyAuth; response: VastuArchiveSummaryResponse; error: VastuErrorResponse };
  "feed/listings": { method: 'POST'; request: VastuFeedListingsRequest; auth: VastuApiKeyAuth; response: VastuFeedListingsResponse; error: VastuErrorResponse };
  "quote/calculate": { method: 'POST'; request: VastuQuoteCalculateRequest; auth: VastuApiKeyAuth; response: VastuQuoteCalculateResponse; error: VastuErrorResponse };

  "scans/timelapse": { method: 'POST'; request: VastuScansTimelapseRequest; auth: VastuApiKeyAuth; response: VastuScansTimelapseResponse; error: VastuErrorResponse };
  "scans/delete": { method: 'POST'; request: VastuScansDeleteRequest; auth: VastuApiKeyAuth; response: VastuScansDeleteResponse; error: VastuErrorResponse };
  "scans/list": { method: 'POST'; request: VastuScansListRequest; auth: VastuApiKeyAuth; response: VastuScansListResponse; error: VastuErrorResponse };
  "scans/retrieve": { method: 'POST'; request: VastuScansRetrieveRequest; auth: VastuApiKeyAuth; response: VastuScansRetrieveResponse; error: VastuErrorResponse };
  "scans/save": { method: 'POST'; request: VastuScansSaveRequest; auth: VastuApiKeyAuth; response: VastuScansSaveResponse; error: VastuErrorResponse };
  "ar/deity-icons": { method: 'POST'; request: VastuArDeityIconsRequest; auth: VastuApiKeyAuth; response: VastuArDeityIconsResponse; error: VastuErrorResponse };
  "ar/capture-merge": { method: 'POST'; request: VastuArCaptureMergeRequest; auth: VastuApiKeyAuth; response: VastuArCaptureMergeResponse; error: VastuErrorResponse };
  "plot/from-survey": { method: 'POST'; request: VastuPlotFromSurveyRequest; auth: VastuApiKeyAuth; response: VastuPlotFromSurveyResponse; error: VastuErrorResponse };
  "ar/room-capture": { method: 'POST'; request: VastuArRoomCaptureRequest; auth: VastuApiKeyAuth; response: VastuArRoomCaptureResponse; error: VastuErrorResponse };
  "ar/attestation/challenge": { method: 'POST'; request: VastuArAttestationChallengeRequest; auth: VastuApiKeyAuth; response: VastuArAttestationChallengeResponse; error: VastuErrorResponse };
  "ar/yantra-meshes": { method: 'POST'; request: VastuArYantraMeshesRequest; auth: VastuApiKeyAuth; response: VastuArYantraMeshesResponse; error: VastuErrorResponse };
  "ar/zone-textures": { method: 'POST'; request: VastuArZoneTexturesRequest; auth: VastuApiKeyAuth; response: VastuArZoneTexturesResponse; error: VastuErrorResponse };
  "ar/anchor-recommendations": { method: 'POST'; request: VastuArAnchorRecommendationsRequest; auth: VastuApiKeyAuth; response: VastuArAnchorRecommendationsResponse; error: VastuErrorResponse };
  "ar/heatmap-raster": { method: 'POST'; request: VastuArHeatmapRasterRequest; auth: VastuApiKeyAuth; response: VastuArHeatmapRasterResponse; error: VastuErrorResponse };
  "ar/scan-quality": { method: 'POST'; request: VastuArScanQualityRequest; auth: VastuApiKeyAuth; response: VastuArScanQualityResponse; error: VastuErrorResponse };
  "ar/true-north-calibrate": { method: 'POST'; request: VastuArTrueNorthCalibrateRequest; auth: VastuApiKeyAuth; response: VastuArTrueNorthCalibrateResponse; error: VastuErrorResponse };
  "assessments": { method: 'POST'; request: VastuAssessmentsRequest; auth: VastuApiKeyAuth; response: VastuAssessmentsResponse; error: VastuErrorResponse };
  "assessments/batch": { method: 'POST'; request: VastuAssessmentsBatchRequest; auth: VastuApiKeyAuth; response: VastuAssessmentsBatchResponse; error: VastuErrorResponse };
  "jobs": { method: 'POST'; request: VastuJobsRequest; auth: VastuApiKeyAuth; response: VastuJobsResponse; error: VastuErrorResponse };
  "jobs/{id}": { method: 'GET'; request: undefined; auth: VastuApiKeyAuth; response: VastuJobsIdResponse; error: VastuErrorResponse };
  "jobs/{id}/results": { method: 'GET'; request: VastuJobResultsOptions; auth: VastuApiKeyAuth; response: VastuJobsIdResultsResponse; error: VastuErrorResponse };
  "jobs/{id}/cancel": { method: 'POST'; request: undefined; auth: VastuApiKeyAuth; response: VastuJobsIdCancelResponse; error: VastuErrorResponse };
  "audit/floor-plan": { method: 'POST'; request: VastuAuditFloorPlanRequest; auth: VastuApiKeyAuth; response: VastuAuditFloorPlanResponse; error: VastuErrorResponse };
  "audit/floor-plan-detailed": { method: 'POST'; request: VastuAuditFloorPlanDetailedRequest; auth: VastuApiKeyAuth; response: VastuAuditFloorPlanDetailedResponse; error: VastuErrorResponse };
  "audit/single-room": { method: 'POST'; request: VastuAuditSingleRoomRequest; auth: VastuApiKeyAuth; response: VastuAuditSingleRoomResponse; error: VastuErrorResponse };
  "compare/before-after-remedy": { method: 'POST'; request: VastuCompareBeforeAfterRemedyRequest; auth: VastuApiKeyAuth; response: VastuCompareBeforeAfterRemedyResponse; error: VastuErrorResponse };
  "compound/wall-analysis": { method: 'POST'; request: VastuCompoundWallAnalysisRequest; auth: VastuApiKeyAuth; response: VastuCompoundWallAnalysisResponse; error: VastuErrorResponse };
  "direction/auspicious-facing": { method: 'POST'; request: VastuDirectionAuspiciousFacingRequest; auth: VastuApiKeyAuth; response: VastuDirectionAuspiciousFacingResponse; error: VastuErrorResponse };
  "direction/correct": { method: 'POST'; request: VastuDirectionCorrectRequest; auth: VastuApiKeyAuth; response: VastuDirectionCorrectResponse; error: VastuErrorResponse };
  "direction/declination": { method: 'GET' | 'POST'; request: VastuDirectionDeclinationRequest; auth: VastuApiKeyAuth; response: VastuDirectionDeclinationResponse; error: VastuErrorResponse };
  "direction/sun-path": { method: 'POST'; request: VastuDirectionSunPathRequest; auth: VastuApiKeyAuth; response: VastuDirectionSunPathResponse; error: VastuErrorResponse };
  "direction/zone-from-bearing": { method: 'POST'; request: VastuDirectionZoneFromBearingRequest; auth: VastuApiKeyAuth; response: VastuDirectionZoneFromBearingResponse; error: VastuErrorResponse };
  "elements/balance-suggest": { method: 'POST'; request: VastuElementsBalanceSuggestRequest; auth: VastuApiKeyAuth; response: VastuElementsBalanceSuggestResponse; error: VastuErrorResponse };
  "elements/distribution": { method: 'POST'; request: VastuElementsDistributionRequest; auth: VastuApiKeyAuth; response: VastuElementsDistributionResponse; error: VastuErrorResponse };
  "entrance/obstruction-check": { method: 'POST'; request: VastuEntranceObstructionCheckRequest; auth: VastuApiKeyAuth; response: VastuEntranceObstructionCheckResponse; error: VastuErrorResponse };
  "entrance/pada": { method: 'POST'; request: VastuEntrancePadaRequest; auth: VastuApiKeyAuth; response: VastuEntrancePadaResponse; error: VastuErrorResponse };
  "entrance/recommend": { method: 'POST'; request: VastuEntranceRecommendRequest; auth: VastuApiKeyAuth; response: VastuEntranceRecommendResponse; error: VastuErrorResponse };
  "floor/level-analysis": { method: 'POST'; request: VastuFloorLevelAnalysisRequest; auth: VastuApiKeyAuth; response: VastuFloorLevelAnalysisResponse; error: VastuErrorResponse };
  "fusion/chart": { method: 'POST'; request: VastuFusionChartRequest; auth: VastuApiKeyAuth; response: VastuFusionChartResponse; error: VastuErrorResponse };
  "mandala/project/81-pada": { method: 'POST'; request: VastuMandalaProject81PadaRequest; auth: VastuApiKeyAuth; response: VastuMandalaProject81PadaResponse; error: VastuErrorResponse };
  "mandala/project/9-zone": { method: 'POST'; request: VastuMandalaProject9ZoneRequest; auth: VastuApiKeyAuth; response: VastuMandalaProject9ZoneResponse; error: VastuErrorResponse };
  "mandala/project/brahmasthan": { method: 'POST'; request: VastuMandalaProjectBrahmasthanRequest; auth: VastuApiKeyAuth; response: VastuMandalaProjectBrahmasthanResponse; error: VastuErrorResponse };
  "multi-storey/floor-rules": { method: 'POST'; request: VastuMultiStoreyFloorRulesRequest; auth: VastuApiKeyAuth; response: VastuMultiStoreyFloorRulesResponse; error: VastuErrorResponse };
  "placement/balcony": { method: 'POST'; request: VastuPlacementBalconyRequest; auth: VastuApiKeyAuth; response: VastuPlacementBalconyResponse; error: VastuErrorResponse };
  "placement/borewell": { method: 'POST'; request: VastuPlacementBorewellRequest; auth: VastuApiKeyAuth; response: VastuPlacementBorewellResponse; error: VastuErrorResponse };
  "placement/garden": { method: 'POST'; request: VastuPlacementGardenRequest; auth: VastuApiKeyAuth; response: VastuPlacementGardenResponse; error: VastuErrorResponse };
  "placement/generator-electrical": { method: 'POST'; request: VastuPlacementGeneratorElectricalRequest; auth: VastuApiKeyAuth; response: VastuPlacementGeneratorElectricalResponse; error: VastuErrorResponse };
  "placement/main-gate": { method: 'POST'; request: VastuPlacementMainGateRequest; auth: VastuApiKeyAuth; response: VastuPlacementMainGateResponse; error: VastuErrorResponse };
  "placement/overhead-tank": { method: 'POST'; request: VastuPlacementOverheadTankRequest; auth: VastuApiKeyAuth; response: VastuPlacementOverheadTankResponse; error: VastuErrorResponse };
  "placement/septic-tank": { method: 'POST'; request: VastuPlacementSepticTankRequest; auth: VastuApiKeyAuth; response: VastuPlacementSepticTankResponse; error: VastuErrorResponse };
  "placement/tree": { method: 'POST'; request: VastuPlacementTreeRequest; auth: VastuApiKeyAuth; response: VastuPlacementTreeResponse; error: VastuErrorResponse };
  "placement/well": { method: 'POST'; request: VastuPlacementWellRequest; auth: VastuApiKeyAuth; response: VastuPlacementWellResponse; error: VastuErrorResponse };
  "placement/window": { method: 'POST'; request: VastuPlacementWindowRequest; auth: VastuApiKeyAuth; response: VastuPlacementWindowResponse; error: VastuErrorResponse };
  "plan/analyze": { method: 'POST'; request: VastuPlanAnalyzeRequest; auth: VastuApiKeyAuth; response: VastuPlanAnalyzeResponse; error: VastuErrorResponse };
  "plan/from-requirements": { method: 'POST'; request: VastuPlanFromRequirementsRequest; auth: VastuApiKeyAuth; response: VastuPlanFromRequirementsResponse; error: VastuErrorResponse };
  "plan/generate": { method: 'POST'; request: VastuPlanGenerateRequest; auth: VastuApiKeyAuth; response: VastuPlanGenerateResponse; error: VastuErrorResponse };
  "plan/optimize": { method: 'POST'; request: VastuPlanOptimizeRequest; auth: VastuApiKeyAuth; response: VastuPlanOptimizeResponse; error: VastuErrorResponse };
  "plan/report": { method: 'POST'; request: VastuPlanReportRequest; auth: VastuApiKeyAuth; response: VastuPlanReportResponse; error: VastuErrorResponse };
  "plan/import-dxf": { method: 'POST'; request: VastuPlanImportDxfRequest; auth: VastuApiKeyAuth; response: VastuPlanImportDxfResponse; error: VastuErrorResponse };
  "plan/export-dxf": { method: 'POST'; request: VastuPlanExportDxfRequest; auth: VastuApiKeyAuth; response: VastuPlanExportDxfResponse; error: VastuErrorResponse };
  "plan/export-ifc": { method: 'POST'; request: VastuPlanExportIfcRequest; auth: VastuApiKeyAuth; response: VastuPlanExportIfcResponse; error: VastuErrorResponse };
  "plan/convert-units": { method: 'POST'; request: VastuPlanConvertUnitsRequest; auth: VastuApiKeyAuth; response: VastuPlanConvertUnitsResponse; error: VastuErrorResponse };
  "plan/import-ifc": { method: 'POST'; request: VastuPlanImportIfcRequest; auth: VastuApiKeyAuth; response: VastuPlanImportIfcResponse; error: VastuErrorResponse };
  "plan/import-image": { method: 'POST'; request: VastuPlanImportImageRequest; auth: VastuApiKeyAuth; response: VastuPlanImportImageResponse; error: VastuErrorResponse };
  "plan/import-pdf": { method: 'POST'; request: VastuPlanImportPdfRequest; auth: VastuApiKeyAuth; response: VastuPlanImportPdfResponse; error: VastuErrorResponse };
  "plan/instant-report": { method: 'POST'; request: VastuPlanInstantReportRequest; auth: VastuApiKeyAuth; response: VastuPlanInstantReportResponse; error: VastuErrorResponse };
  "plan/upload": { method: 'POST'; request: VastuPlanUploadRequest; auth: VastuApiKeyAuth; response: VastuPlanUploadResponse; error: VastuErrorResponse };
  "plot/extensions-cuts": { method: 'POST'; request: VastuPlotExtensionsCutsRequest; auth: VastuApiKeyAuth; response: VastuPlotExtensionsCutsResponse; error: VastuErrorResponse };
  "plot/orientation": { method: 'POST'; request: VastuPlotOrientationRequest; auth: VastuApiKeyAuth; response: VastuPlotOrientationResponse; error: VastuErrorResponse };
  "plot/ratio": { method: 'POST'; request: VastuPlotRatioRequest; auth: VastuApiKeyAuth; response: VastuPlotRatioResponse; error: VastuErrorResponse };
  "plot/road-orientation": { method: 'POST'; request: VastuPlotRoadOrientationRequest; auth: VastuApiKeyAuth; response: VastuPlotRoadOrientationResponse; error: VastuErrorResponse };
  "plot/shape": { method: 'POST'; request: VastuPlotShapeRequest; auth: VastuApiKeyAuth; response: VastuPlotShapeResponse; error: VastuErrorResponse };
  "plot/slope": { method: 'POST'; request: VastuPlotSlopeRequest; auth: VastuApiKeyAuth; response: VastuPlotSlopeResponse; error: VastuErrorResponse };
  "reference/colors-by-zone": { method: 'GET'; request: undefined; auth: VastuApiKeyAuth; response: VastuReferenceColorsByZoneResponse; error: VastuErrorResponse };
  "reference/defects/catalog": { method: 'GET'; request: undefined; auth: VastuApiKeyAuth; response: VastuReferenceDefectsCatalogResponse; error: VastuErrorResponse };
  "reference/directions/16": { method: 'GET'; request: undefined; auth: VastuApiKeyAuth; response: VastuReferenceDirections16Response; error: VastuErrorResponse };
  "reference/directions/32": { method: 'GET'; request: undefined; auth: VastuApiKeyAuth; response: VastuReferenceDirections32Response; error: VastuErrorResponse };
  "reference/directions/8": { method: 'GET'; request: undefined; auth: VastuApiKeyAuth; response: VastuReferenceDirections8Response; error: VastuErrorResponse };
  "reference/gate-obstructions": { method: 'GET'; request: undefined; auth: VastuApiKeyAuth; response: VastuReferenceGateObstructionsResponse; error: VastuErrorResponse };
  "reference/mandala/45-devatas": { method: 'GET'; request: undefined; auth: VastuApiKeyAuth; response: VastuReferenceMandala45DevatasResponse; error: VastuErrorResponse };
  "reference/mandala/64-pada": { method: 'GET'; request: undefined; auth: VastuApiKeyAuth; response: VastuReferenceMandala64PadaResponse; error: VastuErrorResponse };
  "reference/mandala/9-zone": { method: 'GET'; request: undefined; auth: VastuApiKeyAuth; response: VastuReferenceMandala9ZoneResponse; error: VastuErrorResponse };
  "reference/materials-by-zone": { method: 'GET'; request: undefined; auth: VastuApiKeyAuth; response: VastuReferenceMaterialsByZoneResponse; error: VastuErrorResponse };
  "reference/remedies/catalog": { method: 'GET'; request: undefined; auth: VastuApiKeyAuth; response: VastuReferenceRemediesCatalogResponse; error: VastuErrorResponse };
  "room/bedroom": { method: 'POST'; request: VastuRoomBedroomRequest; auth: VastuApiKeyAuth; response: VastuRoomBedroomResponse; error: VastuErrorResponse };
  "room/dining": { method: 'POST'; request: VastuRoomDiningRequest; auth: VastuApiKeyAuth; response: VastuRoomDiningResponse; error: VastuErrorResponse };
  "room/kitchen": { method: 'POST'; request: VastuRoomKitchenRequest; auth: VastuApiKeyAuth; response: VastuRoomKitchenResponse; error: VastuErrorResponse };
  "room/living": { method: 'POST'; request: VastuRoomLivingRequest; auth: VastuApiKeyAuth; response: VastuRoomLivingResponse; error: VastuErrorResponse };
  "room/pooja": { method: 'POST'; request: VastuRoomPoojaRequest; auth: VastuApiKeyAuth; response: VastuRoomPoojaResponse; error: VastuErrorResponse };
  "room/staircase": { method: 'POST'; request: VastuRoomStaircaseRequest; auth: VastuApiKeyAuth; response: VastuRoomStaircaseResponse; error: VastuErrorResponse };
  "room/store": { method: 'POST'; request: VastuRoomStoreRequest; auth: VastuApiKeyAuth; response: VastuRoomStoreResponse; error: VastuErrorResponse };
  "room/study": { method: 'POST'; request: VastuRoomStudyRequest; auth: VastuApiKeyAuth; response: VastuRoomStudyResponse; error: VastuErrorResponse };
  "room/toilet": { method: 'POST'; request: VastuRoomToiletRequest; auth: VastuApiKeyAuth; response: VastuRoomToiletResponse; error: VastuErrorResponse };
  "room/water-storage": { method: 'POST'; request: VastuRoomWaterStorageRequest; auth: VastuApiKeyAuth; response: VastuRoomWaterStorageResponse; error: VastuErrorResponse };
  "score/compliance-index": { method: 'POST'; request: VastuScoreComplianceIndexRequest; auth: VastuApiKeyAuth; response: VastuScoreComplianceIndexResponse; error: VastuErrorResponse };
  "score/overall": { method: 'POST'; request: VastuScoreOverallRequest; auth: VastuApiKeyAuth; response: VastuScoreOverallResponse; error: VastuErrorResponse };
  "score/zone-wise": { method: 'POST'; request: VastuScoreZoneWiseRequest; auth: VastuApiKeyAuth; response: VastuScoreZoneWiseResponse; error: VastuErrorResponse };
  "specialized/commercial": { method: 'POST'; request: VastuSpecializedCommercialRequest; auth: VastuApiKeyAuth; response: VastuSpecializedCommercialResponse; error: VastuErrorResponse };
  "specialized/educational": { method: 'POST'; request: VastuSpecializedEducationalRequest; auth: VastuApiKeyAuth; response: VastuSpecializedEducationalResponse; error: VastuErrorResponse };
  "specialized/factory": { method: 'POST'; request: VastuSpecializedFactoryRequest; auth: VastuApiKeyAuth; response: VastuSpecializedFactoryResponse; error: VastuErrorResponse };
  "specialized/hospital": { method: 'POST'; request: VastuSpecializedHospitalRequest; auth: VastuApiKeyAuth; response: VastuSpecializedHospitalResponse; error: VastuErrorResponse };
  "specialized/residential": { method: 'POST'; request: VastuSpecializedResidentialRequest; auth: VastuApiKeyAuth; response: VastuSpecializedResidentialResponse; error: VastuErrorResponse };
  "specialized/restaurant": { method: 'POST'; request: VastuSpecializedRestaurantRequest; auth: VastuApiKeyAuth; response: VastuSpecializedRestaurantResponse; error: VastuErrorResponse };
  "specialized/temple": { method: 'POST'; request: VastuSpecializedTempleRequest; auth: VastuApiKeyAuth; response: VastuSpecializedTempleResponse; error: VastuErrorResponse };
  "timing/bhumi-pujan": { method: 'POST'; request: VastuTimingBhumiPujanRequest; auth: VastuApiKeyAuth; response: VastuTimingBhumiPujanResponse; error: VastuErrorResponse };
  "timing/construction-start": { method: 'POST'; request: VastuTimingConstructionStartRequest; auth: VastuApiKeyAuth; response: VastuTimingConstructionStartResponse; error: VastuErrorResponse };
  "timing/grihapravesh": { method: 'POST'; request: VastuTimingGrihapraveshRequest; auth: VastuApiKeyAuth; response: VastuTimingGrihapraveshResponse; error: VastuErrorResponse };
  "timing/vastu-shanti": { method: 'POST'; request: VastuTimingVastuShantiRequest; auth: VastuApiKeyAuth; response: VastuTimingVastuShantiResponse; error: VastuErrorResponse };
}

/** Valid mandala projection schemes for vastuMandalaProject() */
export type VastuMandalaScheme = '9-zone' | '81-pada' | 'brahmasthan';

/** Valid room types for vastuRoom() */
export type VastuRoomType =
  | 'kitchen'
  | 'bedroom'
  | 'pooja'
  | 'toilet'
  | 'staircase'
  | 'study'
  | 'living'
  | 'dining'
  | 'store'
  | 'water-storage';

/** Valid site-feature placements for vastuPlacement() */
export type VastuPlacementFeature =
  | 'main-gate'
  | 'borewell'
  | 'well'
  | 'overhead-tank'
  | 'septic-tank'
  | 'generator-electrical'
  | 'garden'
  | 'tree'
  | 'balcony'
  | 'window';

/** Valid compliance-audit kinds for vastuAudit() */
export type VastuAuditKind = 'single-room' | 'floor-plan' | 'floor-plan-detailed';

/** Valid scoring kinds for vastuScore() */
export type VastuScoreKind = 'overall' | 'zone-wise' | 'compliance-index';

/**
 * Sensor readings for `vastuArScanQuality()`.
 *
 * Every field is optional and an ABSENT field is not the same as a bad one:
 * the grader scores a missing dimension at a neutral 50 and says so in that
 * dimension's `reason`, rather than assuming the worst. Send only what the
 * device actually measured.
 *
 * Field names are verified against the live handler
 * (`ported::vastu::ar_scan_quality`) — a misspelling is silently ignored and
 * costs you a neutral 50 on that dimension.
 */
export type VastuArScanQualityInput = VastuArScanQualityRequest;

/**
 * Input for `vastuArTrueNorthCalibrate()` — all four fields are required.
 *
 * Point the device at the sun, record the heading it reports, and send it with
 * the observation time and location. The response's `offsetDeg` converts any
 * later device heading only while the same sensor reference remains valid.
 * Supply deviceHeadingAccuracyDeg and headingSampleAgeMs for the reported
 * quality gate; without both, reliable is false. Historical datetime values
 * compute the observation geometry and do not certify current calibration.
 */
export type VastuArTrueNorthInput = VastuArTrueNorthCalibrateRequest;

/**
 * Legacy envelope metadata stays optional for existing integrations. The
 * generated operation contracts above use VastuResponseBilling and
 * VastuResponseMeta to require the fields present in their schemas.
 */
export interface VastuBilling {
  charged?: number;
  currency?: string;
  balanceBefore?: number;
  balanceAfter?: number;
  endpoint?: string;
  category?: string;
}

export interface VastuMeta {
  source?: string;
  engine?: string;
  version?: string;
  dataSource?: string;
}

/**
 * The response interceptor (see `client.ts` constructor) unwraps
 * every `/v2/*` response to its `data` payload and stashes the ORIGINAL
 * envelope — including `billing`/`meta`, which are siblings of `data`, not
 * nested inside it — on a non-enumerable `__envelope` property so
 * `JSON.stringify` and normal iteration stay clean. That property existed at
 * runtime but had NO type before this: a TypeScript caller had no way to know
 * `result.__envelope?.billing` was reachable at all. This documents the real
 * shape rather than inventing a `billing`/`meta` that would appear directly on
 * the payload (it does not).
 */
export interface VastuEnvelope {
  success?: boolean;
  data?: unknown;
  billing?: VastuBilling;
  meta?: VastuMeta;
}

/**
 * Return type for the Vastu operations. An index signature keeps every
 * unmodeled per-op field reachable (unchanged behavior from
 * `Record<string, unknown>`); `__envelope` exposes the original wrapper
 * (including `billing`/`meta`) when the server sent one.
 */
export interface VastuOperationResult {
  [key: string]: unknown;
  __envelope?: VastuEnvelope;
}

/**
 * Response format type
 */
export type ResponseFormat = 'text' | 'markdown' | 'json' | 'json_schema';

/**
 * Section within a structured response
 */
export interface StructuredResponseSection {
  heading: string;
  level: 1 | 2 | 3 | 4 | 5 | 6;
  paragraphs: string[];
  bullets: string[];
  numbered: string[];
}

/**
 * Structured JSON response object (when responseFormat='json')
 */
export interface StructuredResponse {
  title: string | null;
  preamble: string | null;
  sections: StructuredResponseSection[];
  raw: string;
}

// ═══════════════════════════════════════════
// Extended Domain Types
// ═══════════════════════════════════════════

/** Tarot card result */
export interface TarotCard {
  /** Card name (e.g. "The Fool", "Ten of Cups") */
  name: string;
  /** Major or minor arcana */
  arcana: 'major' | 'minor';
  /** Suit for minor arcana (wands, cups, swords, pentacles) */
  suit?: string;
  /** Card number / rank */
  number?: number;
  /** Upright or reversed */
  orientation: 'upright' | 'reversed';
  /** Card meaning in context */
  meaning: string;
  /** Keywords associated with this card */
  keywords: string[];
  /** Image URL for the card */
  imageUrl?: string;
}

/** Full tarot reading with spread */
export interface TarotReading {
  /** Spread type used (e.g. "celtic-cross", "three-card", "single") */
  spread: string;
  /** Question asked, if any */
  question?: string;
  /** Cards drawn in spread order */
  cards: TarotCard[];
  /** AI-generated interpretation of the full spread */
  interpretation: string;
  /** Overall theme or message */
  theme?: string;
}

/** Available tarot spread definitions */
export interface SpreadInfo {
  /** Spread slug (e.g. "celtic-cross") */
  id: string;
  /** Human-readable name */
  name: string;
  /** Number of cards in the spread */
  cardCount: number;
  /** Description of the spread */
  description: string;
}

/** List of available tarot spreads */
export interface SpreadList {
  spreads: SpreadInfo[];
}

/** Chinese zodiac animal result */
export interface ChineseZodiac {
  /** Animal name (e.g. "Dragon", "Rat") */
  animal: string;
  /** Yin or Yang polarity */
  polarity: string;
  /** Fixed element for this animal */
  fixedElement?: string;
  /** Heavenly stem element for the year */
  yearElement: string;
  /** Personality traits */
  traits?: string[];
  /** Compatible animals */
  compatible?: string[];
  /** Incompatible animals */
  incompatible?: string[];
  /** Year analyzed */
  year: number;
}

/** The stem or branch of a BaZi pillar */
export interface BaZiSign {
  name: string;
  chinese: string;
  element: string;
  polarity: string;
  animal?: string;
}

/** BaZi (Four Pillars) chart */
export interface BaZiChart {
  /** Year pillar */
  yearPillar: { stem: BaZiSign; branch: BaZiSign; [key: string]: any };
  /** Month pillar */
  monthPillar: { stem: BaZiSign; branch: BaZiSign; [key: string]: any };
  /** Day pillar (Day Master) */
  dayPillar: { stem: BaZiSign; branch: BaZiSign; [key: string]: any };
  /** Hour pillar */
  hourPillar: { stem: BaZiSign; branch: BaZiSign; [key: string]: any };
  /** Day Master stem, such as "Xin" */
  dayMaster: string;
  /** Day Master strength */
  dayMasterStrength?: string;
  /** Favorable elements */
  favorableElements?: string[];
  /** Unfavorable elements */
  unfavorableElements?: string[];
  /** Luck pillars */
  luckPillars?: Array<{ stem: string; branch: string; startAge: number; endAge: number }>;
  /** AI interpretation */
  interpretation?: string;
}

/** Feng Shui Kua number result */
export interface KuaResult {
  /** Personal Kua number (1-9) */
  kuaNumber: number;
  /** East or West group */
  group: string;
  /** Auspicious directions */
  auspiciousDirections: string[];
  /** Inauspicious directions */
  inauspiciousDirections: string[];
  /** Best direction for each purpose */
  bestDirections: {
    success: string;
    health: string;
    relationships: string;
    personal: string;
  };
  /** Gender used for calculation */
  gender: string;
  /** Birth year used */
  birthYear: number;
}

/** I Ching hexagram result */
export interface Hexagram {
  /** Hexagram number (1-64) */
  number: number;
  /** Hexagram name (Chinese) */
  chineseName: string;
  /** Hexagram name (English) */
  englishName: string;
  /** Six-line binary representation (bottom to top) */
  /** 6, 7, 8 or 9, first line at the bottom. */
  lines: number[];
  /** Upper trigram */
  upperTrigram: string;
  /** Lower trigram */
  lowerTrigram: string;
  /** Judgment text */
  judgment: string;
  /** Image text */
  image: string;
  /** Moving lines interpretation */
  movingLines?: number[];
  /** Relating (changed) hexagram, if any moving lines */
  relatingHexagram?: { number: number; chineseName: string; englishName: string };
  /** AI interpretation */
  interpretation?: string;
  /** Question asked */
  question?: string;
}

/** Crystal recommendation */
export interface Crystal {
  /** Crystal name */
  name: string;
  /** Primary healing properties */
  properties: string[];
  /** Chakra association */
  chakra: string;
  /** Element association */
  element: string;
  /** Zodiac sign affinity */
  zodiacAffinity: string[];
  /** Color description */
  color: string;
  /** How to use the crystal */
  usage?: string;
  description?: string;
  /** Image URL */
  imageUrl?: string;
}

/** Human Design body graph */
export interface BodyGraph {
  /** Human Design type */
  type: string;
  /** Strategy */
  strategy: string;
  /** Authority (inner decision-making) */
  authority: string;
  /** Profile, such as lines 2 and 4 */
  profile: { line1: number; line2: number; name: string; description: string };
  /** Defined centers */
  definedCenters: Array<{ name: string; [key: string]: any }>;
  /** Undefined / open centers */
  openCenters: string[];
  /** Defined channels */
  channels: Array<{ name: string; gates: [number, number] }>;
  /** Incarnation cross */
  incarnationCross: string;
  /** Gates activated (conscious + unconscious) */
  gates: Array<{ number: number; line: number; conscious?: boolean }>;
  /** AI interpretation */
  interpretation?: string;
}

/** Human Design type summary */
export interface HDType {
  /** Type name (Manifestor, Generator, etc.) */
  type: string;
  /** Strategy for this type */
  strategy: string;
  /** Not-self theme */
  notSelfTheme: string;
  /** Signature when aligned */
  signature: string;
  /** Authority */
  authority?: string;
  /** Description of this type */
  description?: string;
}

/** Matrimony match result (unified Vedic + KP) */
export interface MatchResult {
  /** Ashtakoota / Dashakoota total score */
  totalScore: number;
  /** Maximum possible score */
  maxScore: number;
  /** Compatibility percentage */
  percentage: number;
  /** Compatibility verdict */
  verdict: string;
  /** 0 to 100, over every system that was matched */
  overallScore?: number;
  /** Individual koota scores */
  kootas: Array<{ name: string; obtained: number; max: number; description: string }>;
  /** Dosha analysis */
  doshaAnalysis: {
    mangalDosha: { present: boolean; cancelled: boolean; details: string; person1?: boolean; person2?: boolean };
    nadiDosha: { present: boolean; cancelled: boolean; details: string };
    bhaKoot: { present: boolean; cancelled: boolean; details: string };
  };
  /** AI recommendation */
  recommendation: string;
}

/** Dosha cancellation result */
export interface DoshaResult {
  /** Dosha type analyzed */
  doshaType: string;
  /** Whether the couple has the dosha */
  present?: boolean;
  /** Not sent: the reply speaks of the couple */
  person1HasDosha?: boolean;
  /** Not sent: the reply speaks of the couple */
  person2HasDosha?: boolean;
  /** Whether the dosha is cancelled by chart factors */
  cancelled: boolean;
  /** Cancellation reasons, if cancelled */
  cancellationReasons: string[];
  /** Severity if not cancelled */
  severity?: string;
  /** Remedial measures */
  remedies?: string[];
  /** Detailed explanation */
  explanation: string;
}

/** Mantra recommendation result */
export interface MantraResult {
  /** Primary recommended mantra */
  mantra: string;
  /** Transliteration in Latin script */
  transliteration?: string;
  /** Meaning / translation */
  meaning?: string;
  /** Associated deity */
  deity: string;
  /** Associated planet */
  planet: string;
  /** Recommended repetitions (japa count) */
  repetitions: number;
  /** Best day to chant */
  bestTime: string;
  /** Additional mantras */
  additionalMantras?: Array<{ mantra: string; transliteration: string; purpose: string }>;
}

/** Deity recommendation result */
export interface DeityResult {
  /** Primary recommended deity */
  deity: string;
  /** Reason for recommendation (based on chart) */
  reason: string;
  /** Associated planet / house */
  associatedPlanet: string;
  /** Worship method */
  worshipMethod?: string;
  /** Auspicious day for worship */
  auspiciousDay?: string;
  /** Offerings recommended */
  offerings?: string[];
  /** Temple / direction to face */
  direction?: string;
  /** Additional deities */
  additionalDeities?: Array<{ deity: string; reason: string }>;
}

/** Past life indication result */
export interface PastLifeResult {
  /** Past life karmic indicators */
  indicators: Array<{
    planet: string;
    house: number;
    sign?: string;
    indication?: string;
    strength?: string;
  }>;
  /** 5th house analysis (Purva Punya) */
  purvaPunya?: string;
  /** 12th house analysis (past life indicator) */
  twelfthHouse?: string;
  /** Karmic debts identified */
  karmicDebts?: string[];
  /** Karmic blessings identified */
  karmicBlessings?: string[];
  /** AI narrative interpretation */
  interpretation: string;
}

/** Daily bundle combining multiple daily insights */
export interface DailyBundle {
  /** The horoscope of one sign */
  horoscope: {
    sign: string;
    prediction: string;
    luckyNumber: number;
    luckyColor: string;
  };
  /** The horoscopes of all twelve signs */
  horoscopes: Array<DailyBundle['horoscope']>;
  /** Today's panchang */
  panchang: {
    tithi: { name: string; number: number; paksha: string };
    nakshatra: { name: string; number: number; pada: number; lord: string };
    yoga: { name: string; number: number };
    karana: { name: string; number: number };
  };
  /** The running tithi, from when to when */
  tithiForecast: { name: string; number: number; paksha: string; startsAt: string; endsAt: string; summary: string };
  weekday: string;
  /** Julian day the bundle was computed for */
  dateJd: number;
  /** @deprecated The API does not send this; it is always undefined. */
  tarotCard?: TarotCard;
  /** @deprecated The API does not send this; it is always undefined. */
  mantra?: { text: string; transliteration: string };
  /** @deprecated The API does not send this; it is always undefined. */
  crystal?: { name: string; properties: string[] };
  /** @deprecated The API does not send this; it is always undefined. */
  date?: string;
}

/** All dasha systems result */
export interface AllDashaResult {
  /** Vimshottari dasha current period */
  vimshottari: { planet: string; startDate: string; endDate: string; level: string };
  /** Ashtottari dasha current period */
  ashtottari?: { planet: string; startDate: string; endDate: string; level: string };
  /** Chara dasha current period */
  chara?: { sign: string; startDate: string; endDate: string; level: string };
  /** Yogini dasha current period */
  yogini?: { yogini: string; planet: string; startDate: string; endDate: string };
  /** Currently active system recommendation */
  recommended: string;
}

/** Health astrology result */
export interface HealthResult {
  /** Vulnerable body areas based on chart */
  vulnerableAreas: Array<{ area: string; planet?: string; house?: number; risk: string; description?: string }>;
  /** Current health transit influences */
  currentTransits?: string;
  /** Preventive recommendations */
  recommendations?: string[];
  /** Ayurvedic constitution (dosha type) */
  ayurvedicDosha?: string;
  /** Favorable healing modalities */
  healingModalities?: string[];
}

/** Career astrology result */
export interface CareerResult {
  /** Best career fields based on chart */
  suitableFields: string[];
  /** Sign of the 10th house */
  tenthHouse: string;
  /** Career-relevant yogas */
  careerYogas?: Array<{ name: string; effect: string }>;
  /** Current career transit forecast */
  transitForecast?: string;
  /** Best periods for career moves */
  auspiciousPeriods: Array<{ period: string; description: string }>;
  /** AI career guidance */
  guidance: string;
}

// ═══════════════════════════════════════════
// Server-Version-Tolerant Surfaces (SDK 3.0.6)
// ═══════════════════════════════════════════
//
// Supported server versions share the v2 contract, so most
// families parse unchanged across them. A few families have a KNOWN
// transition divergence between supported server versions:
//   - western synastry/composite: a server version may OMIT the `interpretation`,
//     `orbQuality`, `signifies` prose blocks (uncited Western lore held back).
//   - matchmaking scoring: total score may differ by version (value, not shape).
//   - angel-message: value/semantics differ (not surfaced as a typed SDK method).
//
// These types make every transition-divergent field OPTIONAL so a response from
// ANY server version type-checks and parses cleanly. They are additive — existing
// untyped `Record<string, any>` returns are unchanged. No field is invented.

/** A single inter-chart aspect in a Western synastry/composite reading. */
export interface SynastryAspect {
  /** First planet in the aspect */
  planet1?: string;
  /** Second planet in the aspect */
  planet2?: string;
  /** Aspect type (conjunction, trine, square, …) */
  aspect?: string;
  /** Orb in degrees */
  orb?: number;
  /** Orb quality (exact / close / wide). OPTIONAL — omitted by some engines. */
  orbQuality?: string;
  /** What this aspect signifies. OPTIONAL — prose held back on some engines. */
  signifies?: string;
  /** Aspect interpretation prose. OPTIONAL — transition-divergent. */
  interpretation?: string;
}

/**
 * Western relationship (synastry / composite) result — transition-tolerant.
 *
 * EVERY interpretive/prose field is optional because a server version may omit
 * `interpretation`, `orbQuality`, and `signifies` while the
 * computed geometry (planets, aspects, orbs, MC) is value-parity-exact. Typing
 * these as optional means consumers that opt into the type never crash on a
 * missing prose block from any server version.
 */
export interface WesternRelationshipResult {
  /** synastry | composite | synastry-aspects | composite-aspects */
  type?: string;
  /** Inter-chart aspects (computed by every server version) */
  aspects?: SynastryAspect[];
  /** Overall relationship interpretation. OPTIONAL — transition-divergent. */
  interpretation?: string;
  /** Composite midheaven, if a composite reading */
  compositeMidheaven?: Record<string, any>;
  /** Any additional engine-specific fields are preserved as-is. */
  [key: string]: any;
}

/**
 * Normalize a Western relationship response so transition-divergent prose
 * fields are always at least present (defaulted to ''/[]), regardless of which
 * server version produced it. Pure shape-tolerance — invents NO data, only
 * guarantees the keys exist so downstream `.interpretation.length` etc. never
 * throws. Pass the raw `getWesternRelationship()` result through this.
 */
export function normalizeWesternRelationship(
  raw: Record<string, any> | null | undefined
): WesternRelationshipResult {
  const r = (raw && typeof raw === 'object') ? raw : {};
  const aspects = Array.isArray(r.aspects)
    ? r.aspects.map((a: any): SynastryAspect => ({
        ...(a && typeof a === 'object' ? a : {}),
        orbQuality: a?.orbQuality ?? a?.orb_quality ?? '',
        signifies: a?.signifies ?? '',
        interpretation: a?.interpretation ?? '',
      }))
    : [];
  return {
    ...r,
    aspects,
    interpretation: r.interpretation ?? '',
  };
}

/** Enhanced question query with V2 options */
export interface EnhancedQuestionQuery extends QuestionQuery, QuestionGenerationControls {
  /** Astrology system: vedic, western, or kp */
  system?: 'vedic' | 'western' | 'kp';
  /** Conversation ID for multi-turn context */
  conversationId?: string;
  /**
   * Your own id for the end user, up to 128 characters. With cross-chat memory on
   * for the key, the answer can use what is saved for this id. Ignored when
   * memory is off.
   */
  memoryUserId?: string;
  /** Partner birth details (for compatibility questions) */
  partnerBirthDetails?: BirthDetails;
  /** Include BPHS remedies */
  includeRemedies?: boolean;
  /** Query category hint */
  category?: string;
  /** Response format: 'text', 'markdown', 'json' or 'json_schema' (with `responseSchema`) */
  responseFormat?: ResponseFormat;
  /** The JSON Schema the answer must follow. Needed with `responseFormat: 'json_schema'`. */
  responseSchema?: Record<string, unknown>;
  /**
   * `true` lets the answer search the web and read pages, such as a link in the
   * question; the model decides on each turn whether a search helps. Each search
   * costs USD 0.02, at most 5 for one answer. The pages come back as `webSearch` on the answer, or as a
   * `web_search` event on a stream.
   */
  webSearch?: boolean;
  /**
   * Your own instructions for the assistant (Enterprise). Leave it out to use the
   * default saved on your key or account; an empty string skips that default.
   */
  systemPrompt?: string;
  /**
   * The answer style, instead of the one picked from the question.
   * `'vedic'`, `'western'`, `'kp'` and `'vastu'` also pick the chart system when
   * `system` is not set, and it is kept with the chat.
   * `'numerology'`, `'faith'` and `'general'` are accepted and change nothing.
   */
  promptSystem?: 'vedic' | 'kp' | 'western' | 'vastu' | 'numerology' | 'faith' | 'general';
}

/** A question to count: as you would ask it. `birthDetails` may be left out. */
export type CountTokensQuery = Omit<EnhancedQuestionQuery, 'birthDetails'> & { birthDetails?: BirthDetails };

export interface VastuPlanImportDxfRequest extends VastuUsageAttribution {
  units?: VastuPlanUnits;
  inputUnits?: VastuPlanUnits; maxChargeUsd?: string; dxf: string; fileName?: string; contentType?: string; trueNorthDeg?: number; unitsOverride?: number; layerRoles?: Record<string, "room" | "plot" | "door" | "window" | "label" | "hole" | "ignore">; }
export type VastuPlanImportDxfResponse = VastuResponse<VastuPlanImportDxfData>;
export interface VastuPlanExportDxfRequest extends VastuUsageAttribution { outputUnits?: VastuPlanUnits;
  units?: VastuPlanUnits;
  inputUnits?: VastuPlanUnits; maxChargeUsd?: string; plan: Record<string, VastuJsonValue>; analysis?: Record<string, VastuJsonValue>; zones?: 8 | 16 | 32; unitsCode?: number; trueNorthDeg?: number; }
export type VastuPlanExportDxfResponse = VastuResponse<VastuPlanExportDxfData>;
export interface VastuPlanImportIfcRequest extends VastuUsageAttribution {
  units?: VastuPlanUnits;
  inputUnits?: VastuPlanUnits; maxChargeUsd?: string; ifc: string; trueNorthDeg?: number; }
export type VastuPlanImportIfcResponse = VastuResponse<VastuPlanImportIfcData>;
export type VastuArCaptureMergeResponse = { success: true; data: VastuArCaptureMergeData; billing: VastuBilling; meta: VastuMeta };

export type VastuPlotFromSurveyResponse = { success: true; data: VastuPlotFromSurveyData; billing: VastuBilling; meta: VastuMeta };

export interface VastuCompareVersionsRequest { fromVersion: string; toVersion: string; operation?: 'plan/analyze' | 'assessments' | 'score/overall' | 'score/zone-wise' | 'score/compliance-index'; input: Record<string, VastuJsonValue>; }
export interface VastuReceiptVerifyRequest { token: string; input?: Record<string, VastuJsonValue>; }
export type VastuCompareVersionsResponse = VastuResponse<VastuCompareVersionsData>;
export type VastuReceiptVerifyResponse = VastuResponse<VastuReceiptVerifyData>;
export type VastuRuleVersionsResponse = VastuResponse<VastuRuleVersionsData>;
export interface VastuUsageAttribution { propertyId?: string; tenantRef?: string }
export interface VastuPortfolioSearchRequest {
  city?: string;
  tags?: string[];
  minScore?: number;
  maxScore?: number;
  zoneDefects?: string[];
  ruleset?: string;
  inputSource?: string;
  sort?: "propertyId" | "scoreAsc" | "scoreDesc" | "city" | "createdAt" | "tags" | "zoneDefectsAsc" | "zoneDefectsDesc";
  limit?: number;
  cursor?: string;
}
export interface VastuPortfolioSearchResponse { success: true; data: VastuPortfolioSearchData; billing: { charged: "0"; currency: "USD" } }
export interface VastuPortfolioCompareRequest {
  propertyIds: string[];
}
export interface VastuPortfolioCompareResponse { success: true; data: VastuPortfolioCompareData; billing: { charged: "0"; currency: "USD" } }
export interface VastuPortfolioAnalyticsRequest {
  fromEpoch?: number;
  toEpoch?: number;
  tag?: string;
  propertyId?: string;
  tenantRef?: string;
}
export interface VastuPortfolioAnalyticsResponse { success: true; data: VastuPortfolioAnalyticsData; billing: { charged: "0"; currency: "USD" } }
export interface VastuPortfolioUsageRequest {
  fromEpoch?: number;
  toEpoch?: number;
  tag?: string;
  propertyId?: string;
  tenantRef?: string;
}
export interface VastuPortfolioUsageResponse { success: true; data: VastuPortfolioUsageData; billing: { charged: "0"; currency: "USD" } }
export interface VastuPortfolioUsageExportRequest {
  fromEpoch?: number;
  toEpoch?: number;
  tag?: string;
  propertyId?: string;
  tenantRef?: string;
}
export interface VastuPortfolioUsageExportResponse { success: true; data: VastuPortfolioUsageExportData; billing: { charged: "0"; currency: "USD" } }
export interface VastuPortfolioBudgetsSetRequest {
  propertyId?: string;
  tenantRef?: string;
  capUsd: string | null;
}
export interface VastuPortfolioBudgetsSetResponse { success: true; data: VastuPortfolioBudgetsSetData; billing: { charged: "0"; currency: "USD" } }
export interface VastuPortfolioBudgetsGetRequest {
  propertyId?: string;
  tenantRef?: string;
}
export interface VastuPortfolioBudgetsGetResponse { success: true; data: VastuPortfolioBudgetsGetData; billing: { charged: "0"; currency: "USD" } }
export type VastuPlanUnits = 'm' | 'ft' | 'mm' | 'in';
export interface VastuPlanRegion { polygon: Array<Array<number>>; holes?: Array<Array<Array<number>>>; }
export interface VastuPlanExportIfcRequest {
  units?: VastuPlanUnits;
  inputUnits?: VastuPlanUnits; plan: Record<string, VastuJsonValue>; outputUnits?: VastuPlanUnits; maxChargeUsd?: string; }
export interface VastuPlanConvertUnitsRequest { plan: Record<string, VastuJsonValue>; inputUnits: VastuPlanUnits; outputUnits: VastuPlanUnits; }
export type VastuPlanExportIfcResponse = VastuResponse<VastuPlanExportIfcData>;
export type VastuPlanConvertUnitsResponse = VastuResponse<VastuPlanConvertUnitsData>;
