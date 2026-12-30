/**
 * Vedika API Client
 * Main client class for interacting with the Vedika Astrology API.
 */

import type { VastuDrawingSheetRequest, VastuWorkspaceRequest, VastuWorkspaceResponse, VastuWorkspaceOperation } from './types';
import axios, { AxiosInstance, AxiosError } from 'axios';
import * as replies from './replies';
import {
  VedikaClientOptions,
  QuestionQuery,
  QuestionResponse,
  BirthChartQuery,
  BirthChart,
  BirthDetails,
  DashaResponse,
  CompatibilityQuery,
  CompatibilityResponse,
  YogaResponse,
  DoshaResponse,
  MuhurthaQuery,
  MuhurthaResponse,
  NumerologyQuery,
  NumerologyResponse,
  BatchQueryItem,
  V2Query,
  PredictionQuery,
  HoroscopeQuery,
  EnhancedQuestionQuery,
  CountTokensQuery,
  ModelList,
  TokenCount,
  QuestionGenerationControls,
  VastuReportQuestion,
  ChartType,
  DashaSystem,
  DoshaType,
  MatchingType,
  MuhurtaType,
  DivisionalChartType,
  PredictionPeriod,
  StrengthType,
  NumerologyType,
  WesternRelationshipType,
  WesternRelationshipResult,
  TarotCard,
  TarotReading,
  SpreadList,
  ChineseZodiac,
  BaZiChart,
  KuaResult,
  Hexagram,
  Crystal,
  BodyGraph,
  HDType,
  MatchResult,
  DoshaResult,
  MantraResult,
  DeityResult,
  PastLifeResult,
  DailyBundle,
  AllDashaResult,
  HealthResult,
  CareerResult,
  VastuMandalaScheme,
  VastuRoomType,
  VastuPlacementFeature,
  VastuAuditKind,
  VastuScoreKind,
  VastuArScanQualityInput,
  VastuOperationResult,
  VastuOperation,
  VastuOperationContracts,
  VastuCompareVersionsRequest, VastuCompareVersionsResponse, VastuReceiptVerifyRequest, VastuReceiptVerifyResponse, VastuRuleVersionsResponse,
  VastuCallOptions,
  VastuAssessmentsRequest,
  VastuAssessmentData,
  VastuEnvelope,
  VastuJobIdOperation,
  VastuJobsRequest,
  VastuJobsResponse,
  VastuJobsIdResponse,
  VastuJobsIdResultsResponse,
  VastuJobsIdCancelResponse,
  VastuJobResultItem,
  VastuJobResultsOptions,
  VastuChatUploadData,
  VastuChatUploadFile,
} from './types';
import {
  VedikaAPIError,
  AuthenticationError,
  RateLimitError,
  InsufficientCreditsError,
  SubscriptionExpiredError,
  ValidationError,
  TimeoutError,
  ServerError,
  NetworkError,
  InvalidInputError,
  DailyLimitExceededError,
  ProUltraUnavailableError,
  OutputBudgetExhaustedError,
  QuestionErrorCode,
} from './exceptions';
import { sseData, sseEvents } from './sse';
import { QuestionStream, askUserReplyText, guardChunks, readResponseMeta } from './stream-events';
import { bodyChunks, streamAdapter } from './stream-body';
import { answerToolFields, runToolCalls, RunnableTool } from './agent-tools';
import { encodeQuestionFiles } from './question-files';
import { encodeQuestionImages } from './question-images';
import {
  PALM_DEFAULT_TIMEOUT_MS,
  assertPalmReadingId,
  buildPalmReadBody,
  decodePalmPdf,
} from './palmistry';
import type {
  PalmAnswer,
  PalmAskRequest,
  PalmCallOptions,
  PalmCompatibility,
  PalmCompatibilityRequest,
  PalmDeleteResult,
  PalmReadRequest,
  PalmReading,
  PalmReportPdf,
  PalmReportPdfRequest,
  PalmWithChart,
  PalmWithChartRequest,
} from './palmistry';
import type { SavedMemory, VoiceQuery, VoiceResult, VoiceMetaHeader, VoiceResponse } from './types';
// Value import (runtime helper) — transition-tolerant western normalizer (3.0.6).
import { normalizeWesternRelationship, VASTU_OPERATIONS } from './types';

/**
 * Main client for the Vedika Astrology API
 *
 * Astrology APIs with structured calculations and conversational readings.
 *
 * @example
 * ```typescript
 * import { VedikaClient } from '@vedika-io/sdk';
 *
 * const client = new VedikaClient({ apiKey: 'vk_live_...' });
 *
 * const response = await client.askQuestion({
 *   question: 'What are my career prospects?',
 *   birthDetails: {
 *     datetime: '1990-06-15T14:30:00',
 *     latitude: 28.6139,
 *     longitude: 77.2090,
 *     timezone: '+05:30'
 *   }
 * });
 * ```
 */
/** Extract the UTC offset (e.g. "+05:30", "Z") from an ISO datetime, or undefined. */
function offsetFromDatetime(dt: string): string | undefined {
  const m = /([+-]\d{2}:?\d{2}|Z)$/.exec(dt || '');
  return m ? m[1] : undefined;
}

/** Strip a leading slash so `vastu('/score/overall')` and `vastu('score/overall')` both work. */
function stripLeadingSlash(path: string): string {
  return path.replace(/^\/+/, '');
}

/**
 * A caller value as one escaped URL path segment. With `route` the value names an operation (`score/overall`,
 * `dosha/grahan`) and may hold several segments, each held to the same rule.
 * Characters an ordinary id may carry unescaped stay as they are.
 */
function pathSegment(name: string, value: unknown, route = false): string {
  const text = typeof value === 'string' || typeof value === 'number' ? String(value) : '';
  if (route) return text.split('/').map((part) => pathSegment(name, part)).join('/');
  if (text === '' || text === '.' || text === '..' || /[/\\]/.test(text)) {
    throw new ValidationError(`${name} is not a valid value for a URL path`);
  }
  return encodeURIComponent(text).replace(/%(24|26|2B|2C|3A|3B|3D|40)/g, (code) => decodeURIComponent(code));
}

function memoryPath(memoryUserId: string): string {
  return `/api/v1/memory/${pathSegment('memoryUserId', memoryUserId)}`;
}

/**
 * Generate a fresh client-side idempotency key. Not a secret — a dedupe token
 * the server keys a retry-safe charge on (the API accepts
 * `Idempotency-Key` / `X-Idempotency-Key` / `X-Request-Id`, case-insensitive).
 * Prefers `crypto.randomUUID` (Node 14.17+ / modern browsers) and falls back
 * to a `Math.random`-based token on older runtimes — this package declares
 * `engines.node >= 14.0.0`, which predates guaranteed `randomUUID` support.
 */
function generateIdempotencyKey(): string {
  const g: any = typeof globalThis !== 'undefined' ? (globalThis as any) : {};
  if (g.crypto && typeof g.crypto.randomUUID === 'function') {
    return g.crypto.randomUUID();
  }
  return `idem-${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}-${Math.random().toString(36).slice(2)}`;
}

/**
 * Scan save/retrieve/list/delete/timelapse carry their retry identity in the
 * body (scanId or requestId) and the server answers 422 to any retry header,
 * so these requests never get one and are still safe to retry.
 */
const BODY_IDENTITY_SCAN_PATH = /^\/v2\/(?:astrology\/)?vastu\/scans\/(?:save|retrieve|list|delete|timelapse)$/;
function usesBodyIdentity(url: string | undefined): boolean {
  return BODY_IDENTITY_SCAN_PATH.test(new URL(url || '', 'https://api.vedika.io').pathname);
}

/** Does `headers` already carry a client idempotency key (any accepted casing)? */
function hasIdempotencyHeader(headers: Record<string, any> | undefined): boolean {
  if (!headers) return false;
  return Object.keys(headers).some((k) => {
    const lower = k.toLowerCase();
    return lower === 'idempotency-key' || lower === 'x-idempotency-key' || lower === 'x-request-id';
  });
}

/**
 * The retry key the caller put in a JSON body (`idempotencyKey` or
 * `idempotency_key`), if any. `data` is an object on the first attempt and the
 * serialized JSON on a resend.
 */
function bodyRetryKey(data: unknown): string | undefined {
  let body: any = data;
  if (typeof body === 'string') {
    try { body = JSON.parse(body); } catch { return undefined; }
  }
  const key = body?.idempotencyKey ?? body?.idempotency_key;
  return typeof key === 'string' && key.trim() ? key.trim() : undefined;
}

/**
 * The transport can send this request again: it never streams or consumes a
 * one-shot body (`askQuestionStream`, `askVoice`'s arraybuffer response).
 * A GET that reads bytes (`downloadFile`) has no body, so it can.
 */
function isReplayableTransport(config: any): boolean {
  if (!config) return false;
  if (config.responseType === 'arraybuffer') return (config.method || 'get').toLowerCase() === 'get';
  return config.responseType !== 'stream';
}

/** Free, so sending it twice costs nothing. */
const FREE_COUNT_PATH = '/api/v1/models/count-tokens';

/**
 * True when repeating the request after an AMBIGUOUS failure (timeout, dropped
 * connection, 502/503/504) cannot charge twice: GET/HEAD/OPTIONS, a token count,
 * or a request that carries a client idempotency key the server dedupes on.
 */
function isRetryableRequest(config: any): boolean {
  if (!isReplayableTransport(config)) return false;
  const method = (config.method || 'get').toLowerCase();
  if (method === 'get' || method === 'head' || method === 'options' || config.url === FREE_COUNT_PATH) return true;
  return usesBodyIdentity(config.url) || hasIdempotencyHeader(config.headers);
}

/**
 * 429 codes that will not clear by waiting a few seconds: never retried.
 * `MONTHLY_SPEND_LIMIT_REACHED` clears only when the UTC month rolls over or the
 * account owner raises or removes the limit.
 */
const NON_RETRYABLE_429_CODES = new Set(['DAILY_LIMIT_EXCEEDED', 'PLAN_LIMIT_EXCEEDED', 'MONTHLY_SPEND_LIMIT_REACHED']);

/** Longest Retry-After the SDK will sleep for. A longer ask is surfaced to the caller instead. */
const MAX_RETRY_AFTER_MS = 30_000;

/** Seconds the server asked us to wait: body `retryAfter`, nested `error.retryAfter`, `retryAfterSeconds`, else `Retry-After` header. */
function retryAfterSeconds(body: any, headers: any): number | undefined {
  const inner = body && typeof body === 'object' && body.error && typeof body.error === 'object' ? body.error : undefined;
  const rawHeader = headers && (headers['retry-after'] ?? headers['Retry-After']);
  for (const candidate of [body?.retryAfter, inner?.retryAfter, body?.retryAfterSeconds, rawHeader]) {
    if (candidate === undefined || candidate === null || candidate === '' || typeof candidate === 'boolean') continue;
    const n = Number(candidate);
    if (Number.isFinite(n) && n >= 0) return n;
  }
  return undefined;
}

/** Extract the machine-readable error code from PublicError, Error, ModelError, or ChatCompletionError bodies. */
function extractErrorCode(data: any): string | undefined {
  if (!data || typeof data !== 'object') return undefined;
  if (typeof data.code === 'string' && data.code) return data.code;
  if (data.error && typeof data.error === 'object') {
    if (typeof data.error.code === 'string' && data.error.code) return data.error.code;
    if (typeof data.error.type === 'string' && data.error.type) return data.error.type;
  }
  return undefined;
}

/** Extract the human-readable error message from PublicError, Error, ModelError, or ChatCompletionError bodies. */
function extractErrorMessage(data: any): string | undefined {
  if (!data || typeof data !== 'object') return undefined;
  if (typeof data.message === 'string' && data.message) return data.message;
  if (typeof data.error === 'string' && data.error) return data.error;
  if (data.error && typeof data.error === 'object' && typeof data.error.message === 'string' && data.error.message) {
    return data.error.message;
  }
  return undefined;
}

/**
 * Parse an error response body into an object. Voice responses arrive as an
 * arraybuffer and streaming responses as a stream, so a plain `data.message`
 * read loses the code and message there.
 */
async function readErrorBody(data: any): Promise<Record<string, any> | undefined> {
  if (data === undefined || data === null) return undefined;
  try {
    if (typeof data === 'string') {
      const parsed = JSON.parse(data);
      return parsed && typeof parsed === 'object' ? parsed : undefined;
    }
    if (data instanceof ArrayBuffer || ArrayBuffer.isView(data)) {
      const bytes = data instanceof ArrayBuffer ? new Uint8Array(data) : new Uint8Array(data.buffer, data.byteOffset, data.byteLength);
      const parsed = JSON.parse(new TextDecoder().decode(bytes));
      return parsed && typeof parsed === 'object' ? parsed : undefined;
    }
    const nodeStream = typeof data[Symbol.asyncIterator] === 'function' && typeof data.on === 'function';
    if (typeof data === 'object' && (nodeStream || typeof data.getReader === 'function')) {
      const chunks: Uint8Array[] = [];
      let size = 0;
      for await (const chunk of bodyChunks(data)) {
        const part: Uint8Array = typeof chunk === 'string' ? new TextEncoder().encode(chunk) : chunk;
        size += part.length;
        if (size > 65536) return undefined;
        chunks.push(part);
      }
      const all = new Uint8Array(size);
      let at = 0;
      for (const c of chunks) { all.set(c, at); at += c.length; }
      const parsed = JSON.parse(new TextDecoder().decode(all));
      return parsed && typeof parsed === 'object' ? parsed : undefined;
    }
  } catch {
    return undefined;
  }
  return typeof data === 'object' ? data : undefined;
}

/**
 * True for the Vastu ops the backend serves over GET, so the generic `vastu()`
 * escape hatch uses the right verb. The 11 `reference/*` tables (10 original +
 * `reference/gate-obstructions`) are GET-only (a POST returns 405);
 * `direction/declination` is a GET+POST dual whose verified path is
 * GET-with-query. Everything else is POST. Kept in sync with
 * the server's Vastu route tables.
 */
function isVastuGetOp(op: string): boolean {
  return (op === 'rules/versions' || op.startsWith('reference/')) || op === 'direction/declination' || VASTU_JOB_GET_PATH.test(op);
}

/** A job id as the server issues it. Checked before it is put into a path. */
const VASTU_JOB_ID = /^vjob_[0-9a-f]{32}$/;
/** `jobs/{id}` and `jobs/{id}/results` are GET; `jobs` and `jobs/{id}/cancel` are POST. */
const VASTU_JOB_GET_PATH = /^jobs\/[^/]+(?:\/results)?$/;
const VASTU_JOB_ID_PATH = /^jobs\/([^/]+)(?:\/(?:results|cancel))?$/;

function assertVastuJobId(jobId: unknown): string {
  if (typeof jobId !== 'string' || !VASTU_JOB_ID.test(jobId)) {
    throw new ValidationError('jobId must be the vjob_... id returned when the job was submitted');
  }
  return jobId;
}

/**
 * The delivery-tier and answer-length fields of an AI question, copied from the
 * caller's query into the request body. A field is sent only when it is set;
 * an empty string is treated as unset, and `0` is a valid `seed`. The API
 * validates the values and refuses unsupported ones before billing; nothing is
 * checked here.
 */
/** A question for the answer stream: the same fields as `askQuestion`, and `thinkingSummary`. */
export type StreamQuestionQuery = EnhancedQuestionQuery & {
  /**
   * `true` adds a short readable note on how the model reasoned, as a
   * `thinking_summary` event and as `thinkingSummary` on the final answer.
   * `standard` and `pro-ultra` give one, though not on every turn.
   */
  thinkingSummary?: boolean;
};

/** Options of one question. */
export interface QuestionRequestOptions {
  /**
   * Your own retry key, sent as `Idempotency-Key`. The same key with the same
   * question within 6 hours gives back the first answer, free of charge.
   */
  idempotencyKey?: string;
}

/** Options of `runTools`. `idempotencyKey` is the key of its first request. */
export interface RunToolsOptions extends QuestionRequestOptions {
  /**
   * The most requests to make. When the last one still asks for tools, its
   * answer comes back with `toolUses` and those calls are not run. Left out,
   * the loop goes on until an answer asks for no tool.
   */
  maxIterations?: number;
}

/** The request config that carries the caller's own retry key, when one was given. */
function idempotencyHeaders(key: string | undefined): { headers?: Record<string, string> } {
  if (key === undefined) return {};
  if (typeof key !== 'string' || !key.trim()) throw new ValidationError('idempotencyKey must be a nonblank string');
  return { headers: { 'Idempotency-Key': key.trim() } };
}

/** Options for opening an answer stream. */
export interface StreamRequestOptions extends QuestionRequestOptions {
  /** Aborting stops the request and closes the stream. */
  signal?: AbortSignal;
}

function generationControlFields(query: QuestionGenerationControls): QuestionGenerationControls {
  const fields: QuestionGenerationControls = answerToolFields(query);
  if (query.images?.length) fields.images = encodeQuestionImages(query.images);
  if (query.attachments?.length) fields.attachments = encodeQuestionFiles(query.attachments);
  if (query.toolChoice) fields.toolChoice = query.toolChoice;
  if (query.container !== undefined) fields.container = query.container;
  if (query.speed) fields.speed = query.speed;
  if (query.model) fields.model = query.model;
  if (query.version) fields.version = query.version;
  if (query.detail) fields.detail = query.detail;
  if (query.effort) fields.effort = query.effort;
  if (query.thinking) fields.thinking = query.thinking;
  if (query.maxTokens != null) fields.maxTokens = query.maxTokens;
  if (query.stop != null) fields.stop = query.stop;
  if (query.seed != null) fields.seed = query.seed;
  return fields;
}

/** The body of a question. An answer, a stream and a token count all send the same one. */
function questionBody(query: CountTokensQuery, defaultLanguage?: string): Record<string, unknown> {
  const language = query.language || defaultLanguage;
  return {
    question: query.question,
    ...(query.birthDetails !== undefined && { birthDetails: query.birthDetails }),
    ...(language && { language }),
    ...(query.system && { system: query.system }),
    ...generationControlFields(query),
    ...(query.conversationId && { conversationId: query.conversationId }),
    ...(query.memoryUserId && { memoryUserId: query.memoryUserId }),
    ...(query.partnerBirthDetails && { partnerBirthDetails: query.partnerBirthDetails }),
    ...(query.includeRemedies !== undefined && { includeRemedies: query.includeRemedies }),
    ...(query.category && { category: query.category }),
    ...(query.responseFormat && { responseFormat: query.responseFormat }),
    ...(query.responseSchema && { responseSchema: query.responseSchema }),
    ...(query.webSearch !== undefined && { webSearch: query.webSearch }),
    // An empty string is a choice: it skips the default saved on the key or the account.
    ...(query.systemPrompt !== undefined && { systemPrompt: query.systemPrompt }),
    ...(query.promptSystem && { promptSystem: query.promptSystem }),
  };
}

/** The API names the words of an answer `response`. */
function withAnswer<T extends QuestionResponse>(reply: T): T {
  const words = (reply as { response?: unknown } | undefined)?.response;
  return reply && reply.answer === undefined && typeof words === 'string' ? { ...reply, answer: words } : reply;
}

/** Idempotency-Key rule shared by the multipart upload: 1-256 visible ASCII characters. */
const VASTU_UPLOAD_KEY = /^[!-~]{1,256}$/;

function vastuCallConfig(op: string, options?: VastuCallOptions): { headers: Record<string, string> } | undefined {
  const key = options?.idempotencyKey;
  const attributionHeaders: Record<string, string> = {};
  if (options?.propertyId) attributionHeaders['x-vastu-property-id'] = options.propertyId;
  if (options?.tenantRef) attributionHeaders['x-vastu-tenant-ref'] = options.tenantRef;
  if (usesBodyIdentity(`/v2/vastu/${op}`)) {
    if (key !== undefined) {
      throw new ValidationError('Scan operations use scanId or requestId in the body; do not pass an Idempotency-Key');
    }
    return Object.keys(attributionHeaders).length ? { headers: attributionHeaders } : undefined;
  }
  if ((op === 'assessments/batch' || op === 'jobs' || op === 'plan/instant-report' || key !== undefined) && (typeof key !== 'string' || !key.trim())) {
    throw new ValidationError('A nonblank caller-retained Idempotency-Key is required');
  }
  if (key !== undefined) attributionHeaders['Idempotency-Key'] = key;
  return Object.keys(attributionHeaders).length ? { headers: attributionHeaders } : undefined;
}

const VASTU_OPERATION_CONTRACTS = {
  'remediation/tasks/upsert': { method: 'POST', requestSchema: 'VastuRemediationTasksUpsertRequest', responseSchema: 'VastuRemediationTasksUpsertResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 503] },
  'remediation/tasks/list': { method: 'POST', requestSchema: 'VastuRemediationTasksListRequest', responseSchema: 'VastuRemediationTasksListResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 503] },
  'remediation/tasks/delete': { method: 'POST', requestSchema: 'VastuRemediationTasksDeleteRequest', responseSchema: 'VastuRemediationTasksDeleteResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 503] },
  'remediation/reassess': { method: 'POST', requestSchema: 'VastuRemediationReassessRequest', responseSchema: 'VastuRemediationReassessResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 503] },
  'merchant/catalog/upload': { method: 'POST', requestSchema: 'VastuMerchantCatalogUploadRequest', responseSchema: 'VastuMerchantCatalogUploadResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 503] },
  'merchant/catalog/get': { method: 'POST', requestSchema: 'VastuMerchantCatalogGetRequest', responseSchema: 'VastuMerchantCatalogGetResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 503] },
  'merchant/catalog/delete': { method: 'POST', requestSchema: 'VastuMerchantCatalogDeleteRequest', responseSchema: 'VastuMerchantCatalogDeleteResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 503] },
  'merchant/remedies': { method: 'POST', requestSchema: 'VastuMerchantRemediesRequest', responseSchema: 'VastuMerchantRemediesResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 503] },

  'plan/compare-versions': { method: 'POST', requestSchema: 'VastuCompareVersionsRequest', responseSchema: 'VastuCompareVersionsResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 503] },
  'receipt/verify': { method: 'POST', requestSchema: 'VastuReceiptVerifyRequest', responseSchema: 'VastuReceiptVerifyResponse', auth: 'apiKey', errors: [400, 401, 405, 415, 503] },
  'rules/versions': { method: 'GET', requestSchema: null, responseSchema: 'VastuRuleVersionsResponse', auth: 'apiKey', errors: [400, 401, 405, 503] },
  'portfolio/search': { method: 'POST', requestSchema: 'VastuPortfolioSearchRequest', responseSchema: 'VastuPortfolioSearchResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 422, 503] },
  'portfolio/compare': { method: 'POST', requestSchema: 'VastuPortfolioCompareRequest', responseSchema: 'VastuPortfolioCompareResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 422, 503] },
  'portfolio/analytics': { method: 'POST', requestSchema: 'VastuPortfolioAnalyticsRequest', responseSchema: 'VastuPortfolioAnalyticsResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 422, 503] },
  'portfolio/usage': { method: 'POST', requestSchema: 'VastuPortfolioUsageRequest', responseSchema: 'VastuPortfolioUsageResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 422, 503] },
  'portfolio/usage/export': { method: 'POST', requestSchema: 'VastuPortfolioUsageExportRequest', responseSchema: 'VastuPortfolioUsageExportResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 422, 503] },
  'portfolio/budgets/set': { method: 'POST', requestSchema: 'VastuPortfolioBudgetsSetRequest', responseSchema: 'VastuPortfolioBudgetsSetResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 422, 503] },
  'portfolio/budgets/get': { method: 'POST', requestSchema: 'VastuPortfolioBudgetsGetRequest', responseSchema: 'VastuPortfolioBudgetsGetResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 422, 503] },

  'report/drawing-sheet': { method: 'POST', requestSchema: 'VastuDrawingSheetRequest', responseSchema: 'VastuDrawingSheetResponse', auth: 'apiKey', errors: [400, 401, 402, 403, 404, 405, 409, 410, 413, 415, 503] },
  'properties/create': { method: 'POST', requestSchema: 'VastuPropertiesCreateRequest', responseSchema: 'VastuPropertiesCreateResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 503] },
  'properties/update': { method: 'POST', requestSchema: 'VastuPropertiesUpdateRequest', responseSchema: 'VastuPropertiesUpdateResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 503] },
  'properties/collaboration/get': { method: 'POST', requestSchema: 'VastuPropertiesCollaborationGetRequest', responseSchema: 'VastuPropertiesCollaborationGetResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'properties/collaboration/invite': { method: 'POST', requestSchema: 'VastuPropertiesCollaborationInviteRequest', responseSchema: 'VastuPropertiesCollaborationInviteResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 429, 503] },
  'properties/collaboration/revoke': { method: 'POST', requestSchema: 'VastuPropertiesCollaborationRevokeRequest', responseSchema: 'VastuPropertiesCollaborationRevokeResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'properties/collaboration/members': { method: 'POST', requestSchema: 'VastuPropertiesCollaborationMembersRequest', responseSchema: 'VastuPropertiesCollaborationMembersResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'properties/collaboration/comment': { method: 'POST', requestSchema: 'VastuPropertiesCollaborationCommentRequest', responseSchema: 'VastuPropertiesCollaborationCommentResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'properties/collaboration/review': { method: 'POST', requestSchema: 'VastuPropertiesCollaborationReviewRequest', responseSchema: 'VastuPropertiesCollaborationReviewResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'properties/collaboration/update': { method: 'POST', requestSchema: 'VastuPropertiesCollaborationUpdateRequest', responseSchema: 'VastuPropertiesCollaborationUpdateResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'properties/activity/list': { method: 'POST', requestSchema: 'VastuPropertiesActivityListRequest', responseSchema: 'VastuPropertiesActivityListResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'properties/activity/export': { method: 'POST', requestSchema: 'VastuPropertiesActivityExportRequest', responseSchema: 'VastuPropertiesActivityExportResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'properties/get': { method: 'POST', requestSchema: 'VastuPropertiesGetRequest', responseSchema: 'VastuPropertiesGetResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'properties/list': { method: 'POST', requestSchema: 'VastuPropertiesListRequest', responseSchema: 'VastuPropertiesListResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'properties/delete': { method: 'POST', requestSchema: 'VastuPropertiesDeleteRequest', responseSchema: 'VastuPropertiesDeleteResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'properties/link-scan': { method: 'POST', requestSchema: 'VastuPropertiesLinkScanRequest', responseSchema: 'VastuPropertiesLinkScanResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'archive/tier': { method: 'POST', requestSchema: 'VastuArchiveTierRequest', responseSchema: 'VastuArchiveTierResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 503] },
  'archive/export': { method: 'POST', requestSchema: 'VastuArchiveExportRequest', responseSchema: 'VastuArchiveExportResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 503] },
  'archive/delete': { method: 'POST', requestSchema: 'VastuArchiveDeleteRequest', responseSchema: 'VastuArchiveDeleteResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'archive/summary': { method: 'POST', requestSchema: 'VastuArchiveSummaryRequest', responseSchema: 'VastuArchiveSummaryResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'feed/listings': { method: 'POST', requestSchema: 'VastuFeedListingsRequest', responseSchema: 'VastuFeedListingsResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 503] },
  'quote/calculate': { method: 'POST', requestSchema: 'VastuQuoteCalculateRequest', responseSchema: 'VastuQuoteCalculateResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },

  'ar/heatmap-raster': { method: 'POST', requestSchema: 'VastuArHeatmapRasterRequest', responseSchema: 'VastuArHeatmapRasterResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'ar/anchor-recommendations': { method: 'POST', requestSchema: 'VastuArAnchorRecommendationsRequest', responseSchema: 'VastuArAnchorRecommendationsResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'ar/zone-textures': { method: 'POST', requestSchema: 'VastuArZoneTexturesRequest', responseSchema: 'VastuArZoneTexturesResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'ar/yantra-meshes': { method: 'POST', requestSchema: 'VastuArYantraMeshesRequest', responseSchema: 'VastuArYantraMeshesResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'ar/deity-icons': { method: 'POST', requestSchema: 'VastuArDeityIconsRequest', responseSchema: 'VastuArDeityIconsResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'ar/capture-merge': { method: 'POST', requestSchema: 'VastuArCaptureMergeRequest', responseSchema: 'VastuArCaptureMergeResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500, 503] },
  'plot/from-survey': { method: 'POST', requestSchema: 'VastuPlotFromSurveyRequest', responseSchema: 'VastuPlotFromSurveyResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500, 503] },
  'ar/room-capture': { method: 'POST', requestSchema: 'VastuArRoomCaptureRequest', responseSchema: 'VastuArRoomCaptureResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500, 503] },
  'ar/attestation/challenge': { method: 'POST', requestSchema: 'VastuArAttestationChallengeRequest', responseSchema: 'VastuArAttestationChallengeResponse', auth: 'apiKey', errors: [400, 401, 405, 415, 503] },
  'scans/save': { method: 'POST', requestSchema: 'VastuScansSaveRequest', responseSchema: 'VastuScansSaveResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 422, 503] },
  'scans/retrieve': { method: 'POST', requestSchema: 'VastuScansRetrieveRequest', responseSchema: 'VastuScansRetrieveResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 422, 503] },
  'scans/list': { method: 'POST', requestSchema: 'VastuScansListRequest', responseSchema: 'VastuScansListResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 422, 503] },
  'scans/delete': { method: 'POST', requestSchema: 'VastuScansDeleteRequest', responseSchema: 'VastuScansDeleteResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 409, 410, 413, 415, 503] },
  'scans/timelapse': { method: 'POST', requestSchema: 'VastuScansTimelapseRequest', responseSchema: 'VastuScansTimelapseResponse', auth: 'apiKey', errors: [400, 401, 402, 404, 405, 409, 410, 413, 415, 422, 503] },
  'plot/shape': { method: 'POST', requestSchema: 'VastuPlotShapeRequest', responseSchema: 'VastuPlotShapeResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'plot/ratio': { method: 'POST', requestSchema: 'VastuPlotRatioRequest', responseSchema: 'VastuPlotRatioResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'entrance/pada': { method: 'POST', requestSchema: 'VastuEntrancePadaRequest', responseSchema: 'VastuEntrancePadaResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'direction/correct': { method: 'POST', requestSchema: 'VastuDirectionCorrectRequest', responseSchema: 'VastuDirectionCorrectResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'direction/declination': { method: 'GET_OR_POST', requestSchema: 'VastuDirectionDeclinationRequest', responseSchema: 'VastuDirectionDeclinationResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'direction/zone-from-bearing': { method: 'POST', requestSchema: 'VastuDirectionZoneFromBearingRequest', responseSchema: 'VastuDirectionZoneFromBearingResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'audit/floor-plan': { method: 'POST', requestSchema: 'VastuAuditFloorPlanRequest', responseSchema: 'VastuAuditFloorPlanResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 429, 500] },
  'audit/floor-plan-detailed': { method: 'POST', requestSchema: 'VastuAuditFloorPlanDetailedRequest', responseSchema: 'VastuAuditFloorPlanDetailedResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'audit/single-room': { method: 'POST', requestSchema: 'VastuAuditSingleRoomRequest', responseSchema: 'VastuAuditSingleRoomResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'ar/scan-quality': { method: 'POST', requestSchema: 'VastuArScanQualityRequest', responseSchema: 'VastuArScanQualityResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500, 503] },
  'mandala/project/9-zone': { method: 'POST', requestSchema: 'VastuMandalaProject9ZoneRequest', responseSchema: 'VastuMandalaProject9ZoneResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'mandala/project/81-pada': { method: 'POST', requestSchema: 'VastuMandalaProject81PadaRequest', responseSchema: 'VastuMandalaProject81PadaResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'mandala/project/brahmasthan': { method: 'POST', requestSchema: 'VastuMandalaProjectBrahmasthanRequest', responseSchema: 'VastuMandalaProjectBrahmasthanResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'reference/directions/8': { method: 'GET', requestSchema: null, responseSchema: 'VastuReferenceDirections8Response', auth: 'apiKey', errors: [400, 401, 402, 405, 500] },
  'reference/mandala/9-zone': { method: 'GET', requestSchema: null, responseSchema: 'VastuReferenceMandala9ZoneResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 500] },
  'reference/mandala/45-devatas': { method: 'GET', requestSchema: null, responseSchema: 'VastuReferenceMandala45DevatasResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 500] },
  'reference/defects/catalog': { method: 'GET', requestSchema: null, responseSchema: 'VastuReferenceDefectsCatalogResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 500] },
  'reference/remedies/catalog': { method: 'GET', requestSchema: null, responseSchema: 'VastuReferenceRemediesCatalogResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 500] },
  'reference/directions/16': { method: 'GET', requestSchema: null, responseSchema: 'VastuReferenceDirections16Response', auth: 'apiKey', errors: [400, 401, 402, 405, 500] },
  'reference/directions/32': { method: 'GET', requestSchema: null, responseSchema: 'VastuReferenceDirections32Response', auth: 'apiKey', errors: [400, 401, 402, 405, 500] },
  'reference/colors-by-zone': { method: 'GET', requestSchema: null, responseSchema: 'VastuReferenceColorsByZoneResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 500] },
  'reference/materials-by-zone': { method: 'GET', requestSchema: null, responseSchema: 'VastuReferenceMaterialsByZoneResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 500] },
  'reference/mandala/64-pada': { method: 'GET', requestSchema: null, responseSchema: 'VastuReferenceMandala64PadaResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 500] },
  'reference/gate-obstructions': { method: 'GET', requestSchema: null, responseSchema: 'VastuReferenceGateObstructionsResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 500] },
  'room/kitchen': { method: 'POST', requestSchema: 'VastuRoomKitchenRequest', responseSchema: 'VastuRoomKitchenResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'room/bedroom': { method: 'POST', requestSchema: 'VastuRoomBedroomRequest', responseSchema: 'VastuRoomBedroomResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'room/pooja': { method: 'POST', requestSchema: 'VastuRoomPoojaRequest', responseSchema: 'VastuRoomPoojaResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'room/toilet': { method: 'POST', requestSchema: 'VastuRoomToiletRequest', responseSchema: 'VastuRoomToiletResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'room/staircase': { method: 'POST', requestSchema: 'VastuRoomStaircaseRequest', responseSchema: 'VastuRoomStaircaseResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'room/study': { method: 'POST', requestSchema: 'VastuRoomStudyRequest', responseSchema: 'VastuRoomStudyResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'room/living': { method: 'POST', requestSchema: 'VastuRoomLivingRequest', responseSchema: 'VastuRoomLivingResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'room/dining': { method: 'POST', requestSchema: 'VastuRoomDiningRequest', responseSchema: 'VastuRoomDiningResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'room/store': { method: 'POST', requestSchema: 'VastuRoomStoreRequest', responseSchema: 'VastuRoomStoreResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'room/water-storage': { method: 'POST', requestSchema: 'VastuRoomWaterStorageRequest', responseSchema: 'VastuRoomWaterStorageResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'placement/borewell': { method: 'POST', requestSchema: 'VastuPlacementBorewellRequest', responseSchema: 'VastuPlacementBorewellResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'placement/well': { method: 'POST', requestSchema: 'VastuPlacementWellRequest', responseSchema: 'VastuPlacementWellResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'placement/septic-tank': { method: 'POST', requestSchema: 'VastuPlacementSepticTankRequest', responseSchema: 'VastuPlacementSepticTankResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'placement/overhead-tank': { method: 'POST', requestSchema: 'VastuPlacementOverheadTankRequest', responseSchema: 'VastuPlacementOverheadTankResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'placement/tree': { method: 'POST', requestSchema: 'VastuPlacementTreeRequest', responseSchema: 'VastuPlacementTreeResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'placement/garden': { method: 'POST', requestSchema: 'VastuPlacementGardenRequest', responseSchema: 'VastuPlacementGardenResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'placement/balcony': { method: 'POST', requestSchema: 'VastuPlacementBalconyRequest', responseSchema: 'VastuPlacementBalconyResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'placement/window': { method: 'POST', requestSchema: 'VastuPlacementWindowRequest', responseSchema: 'VastuPlacementWindowResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'placement/generator-electrical': { method: 'POST', requestSchema: 'VastuPlacementGeneratorElectricalRequest', responseSchema: 'VastuPlacementGeneratorElectricalResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'placement/main-gate': { method: 'POST', requestSchema: 'VastuPlacementMainGateRequest', responseSchema: 'VastuPlacementMainGateResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'plot/extensions-cuts': { method: 'POST', requestSchema: 'VastuPlotExtensionsCutsRequest', responseSchema: 'VastuPlotExtensionsCutsResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'plot/slope': { method: 'POST', requestSchema: 'VastuPlotSlopeRequest', responseSchema: 'VastuPlotSlopeResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'plot/orientation': { method: 'POST', requestSchema: 'VastuPlotOrientationRequest', responseSchema: 'VastuPlotOrientationResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'plot/road-orientation': { method: 'POST', requestSchema: 'VastuPlotRoadOrientationRequest', responseSchema: 'VastuPlotRoadOrientationResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'entrance/recommend': { method: 'POST', requestSchema: 'VastuEntranceRecommendRequest', responseSchema: 'VastuEntranceRecommendResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'elements/distribution': { method: 'POST', requestSchema: 'VastuElementsDistributionRequest', responseSchema: 'VastuElementsDistributionResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'elements/balance-suggest': { method: 'POST', requestSchema: 'VastuElementsBalanceSuggestRequest', responseSchema: 'VastuElementsBalanceSuggestResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'direction/auspicious-facing': { method: 'POST', requestSchema: 'VastuDirectionAuspiciousFacingRequest', responseSchema: 'VastuDirectionAuspiciousFacingResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'score/overall': { method: 'POST', requestSchema: 'VastuScoreOverallRequest', responseSchema: 'VastuScoreOverallResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500, 503] },
  'score/zone-wise': { method: 'POST', requestSchema: 'VastuScoreZoneWiseRequest', responseSchema: 'VastuScoreZoneWiseResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500, 503] },
  'score/compliance-index': { method: 'POST', requestSchema: 'VastuScoreComplianceIndexRequest', responseSchema: 'VastuScoreComplianceIndexResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500, 503] },
  'multi-storey/floor-rules': { method: 'POST', requestSchema: 'VastuMultiStoreyFloorRulesRequest', responseSchema: 'VastuMultiStoreyFloorRulesResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'compound/wall-analysis': { method: 'POST', requestSchema: 'VastuCompoundWallAnalysisRequest', responseSchema: 'VastuCompoundWallAnalysisResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'floor/level-analysis': { method: 'POST', requestSchema: 'VastuFloorLevelAnalysisRequest', responseSchema: 'VastuFloorLevelAnalysisResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'specialized/residential': { method: 'POST', requestSchema: 'VastuSpecializedResidentialRequest', responseSchema: 'VastuSpecializedResidentialResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'specialized/commercial': { method: 'POST', requestSchema: 'VastuSpecializedCommercialRequest', responseSchema: 'VastuSpecializedCommercialResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'specialized/temple': { method: 'POST', requestSchema: 'VastuSpecializedTempleRequest', responseSchema: 'VastuSpecializedTempleResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'specialized/factory': { method: 'POST', requestSchema: 'VastuSpecializedFactoryRequest', responseSchema: 'VastuSpecializedFactoryResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'specialized/hospital': { method: 'POST', requestSchema: 'VastuSpecializedHospitalRequest', responseSchema: 'VastuSpecializedHospitalResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'specialized/restaurant': { method: 'POST', requestSchema: 'VastuSpecializedRestaurantRequest', responseSchema: 'VastuSpecializedRestaurantResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'specialized/educational': { method: 'POST', requestSchema: 'VastuSpecializedEducationalRequest', responseSchema: 'VastuSpecializedEducationalResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'timing/bhumi-pujan': { method: 'POST', requestSchema: 'VastuTimingBhumiPujanRequest', responseSchema: 'VastuTimingBhumiPujanResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'timing/grihapravesh': { method: 'POST', requestSchema: 'VastuTimingGrihapraveshRequest', responseSchema: 'VastuTimingGrihapraveshResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'timing/construction-start': { method: 'POST', requestSchema: 'VastuTimingConstructionStartRequest', responseSchema: 'VastuTimingConstructionStartResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'timing/vastu-shanti': { method: 'POST', requestSchema: 'VastuTimingVastuShantiRequest', responseSchema: 'VastuTimingVastuShantiResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'plan/analyze': { method: 'POST', requestSchema: 'VastuPlanAnalyzeRequest', responseSchema: 'VastuPlanAnalyzeResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500, 503] },
  'plan/import-dxf': { method: 'POST', requestSchema: 'VastuPlanImportDxfRequest', responseSchema: 'VastuPlanImportDxfResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500, 503] },
  'plan/export-dxf': { method: 'POST', requestSchema: 'VastuPlanExportDxfRequest', responseSchema: 'VastuPlanExportDxfResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500, 503] },
  'plan/export-ifc': { method: 'POST', requestSchema: 'VastuPlanExportIfcRequest', responseSchema: 'VastuPlanExportIfcResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500, 503] },
  'plan/convert-units': { method: 'POST', requestSchema: 'VastuPlanConvertUnitsRequest', responseSchema: 'VastuPlanConvertUnitsResponse', auth: 'apiKey', errors: [400, 401, 405, 415, 500, 503] },
  'plan/import-ifc': { method: 'POST', requestSchema: 'VastuPlanImportIfcRequest', responseSchema: 'VastuPlanImportIfcResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500, 503] },
  'plan/import-image': { method: 'POST', requestSchema: 'VastuPlanImportImageRequest', responseSchema: 'VastuPlanImportImageResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 413, 415, 422, 500, 503] },
  'plan/import-pdf': { method: 'POST', requestSchema: 'VastuPlanImportPdfRequest', responseSchema: 'VastuPlanImportPdfResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 413, 415, 422, 500, 503] },
  'plan/instant-report': { method: 'POST', requestSchema: 'VastuPlanInstantReportRequest', responseSchema: 'VastuPlanInstantReportResponse', auth: 'apiKey', errors: [400, 401, 402, 403, 405, 413, 415, 422, 500, 502, 503] },
  'plan/upload': { method: 'POST', requestSchema: 'VastuPlanUploadRequest', responseSchema: 'VastuPlanUploadResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'plan/report': { method: 'POST', requestSchema: 'VastuPlanReportRequest', responseSchema: 'VastuPlanReportResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'plan/generate': { method: 'POST', requestSchema: 'VastuPlanGenerateRequest', responseSchema: 'VastuPlanGenerateResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'plan/from-requirements': { method: 'POST', requestSchema: 'VastuPlanFromRequirementsRequest', responseSchema: 'VastuPlanFromRequirementsResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'plan/optimize': { method: 'POST', requestSchema: 'VastuPlanOptimizeRequest', responseSchema: 'VastuPlanOptimizeResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'fusion/chart': { method: 'POST', requestSchema: 'VastuFusionChartRequest', responseSchema: 'VastuFusionChartResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'compare/before-after-remedy': { method: 'POST', requestSchema: 'VastuCompareBeforeAfterRemedyRequest', responseSchema: 'VastuCompareBeforeAfterRemedyResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'entrance/obstruction-check': { method: 'POST', requestSchema: 'VastuEntranceObstructionCheckRequest', responseSchema: 'VastuEntranceObstructionCheckResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'direction/sun-path': { method: 'POST', requestSchema: 'VastuDirectionSunPathRequest', responseSchema: 'VastuDirectionSunPathResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'ar/true-north-calibrate': { method: 'POST', requestSchema: 'VastuArTrueNorthCalibrateRequest', responseSchema: 'VastuArTrueNorthCalibrateResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'assessments': { method: 'POST', requestSchema: 'VastuAssessmentsRequest', responseSchema: 'VastuAssessmentsResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500, 503] },
  'assessments/batch': { method: 'POST', requestSchema: 'VastuAssessmentsBatchRequest', responseSchema: 'VastuAssessmentsBatchResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 415, 500] },
  'jobs': { method: 'POST', requestSchema: 'VastuJobsRequest', responseSchema: 'VastuJobsResponse', auth: 'apiKey', errors: [400, 401, 402, 405, 409, 415, 429, 503] },
  'jobs/{id}': { method: 'GET', requestSchema: null, responseSchema: 'VastuJobsIdResponse', auth: 'apiKey', errors: [401, 404, 405, 503] },
  'jobs/{id}/results': { method: 'GET', requestSchema: null, responseSchema: 'VastuJobsIdResultsResponse', auth: 'apiKey', errors: [400, 401, 404, 405, 410, 503] },
  'jobs/{id}/cancel': { method: 'POST', requestSchema: null, responseSchema: 'VastuJobsIdCancelResponse', auth: 'apiKey', errors: [401, 404, 405, 415, 503] },
} as const satisfies Record<VastuOperation, {
  method: 'GET' | 'POST' | 'GET_OR_POST';
  requestSchema: string | null;
  responseSchema: string;
  auth: 'apiKey';
  errors: readonly number[];
}>;

/**
 * True only for genuine loopback: the literal `localhost`, the IPv6 loopback
 * `::1`, or an IPv4 address in 127.0.0.0/8. A DNS name that merely starts with
 * "127." (e.g. `127.attacker.invalid`) is NOT loopback and must not bypass the
 * cleartext-HTTP policy.
 */
function isLoopbackHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (h === 'localhost' || h === '::1') return true;
  const m = /^127\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(h);
  if (!m) return false;
  return m.slice(1).every((o) => Number(o) <= 255);
}

/** Credentials may use the official HTTPS origin or local loopback HTTP only. */
function assertSafeBaseUrl(baseUrl: string): URL {
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    throw new AuthenticationError(`Invalid baseUrl`);
  }
  // Reject embedded credentials: `https://api.vedika.io@attacker.invalid` parses
  // with host `attacker.invalid` but reads as api.vedika.io, so the Bearer API key
  // would ride to the attacker on the very first request. No legitimate API base
  // URL carries userinfo, a path, a query, or a fragment.
  if (url.username || url.password) {
    throw new AuthenticationError(
      `baseUrl must not contain embedded credentials (user:pass@host)`
    );
  }
  if ((url.pathname && url.pathname !== '/') || url.search || url.hash) {
    throw new AuthenticationError(
      `baseUrl must be a bare origin (scheme://host[:port]) with no path/query/fragment`
    );
  }
  if (url.origin === 'https://api.vedika.io') return url;
  if (url.protocol === 'http:' && isLoopbackHost(url.hostname)) return url;
  throw new AuthenticationError(
    'baseUrl must use https://api.vedika.io or loopback http://; custom origins are not allowed'
  );
}

/** HTTP verbs `VedikaClient.request` accepts. */
export type VedikaHttpMethod = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

/** Options for `VedikaClient.request`, `get` and `post`. */
export interface VedikaRequestOptions {
  /** JSON request body (POST/PUT/PATCH). */
  body?: unknown;
  /** Query-string parameters. */
  query?: Record<string, unknown>;
  /**
   * A caller-retained retry key, sent as `Idempotency-Key`. Without one the
   * client makes a new key for each call and keeps it across its own retries.
   * Keep and pass your own to make a resend from your code a retry of the same
   * call. Vastu scan operations refuse a key: their identity is in the body.
   */
  idempotencyKey?: string;
}

export class VedikaClient {
  /** One entry per mounted logical route; both public URL aliases share it. */
  static readonly VASTU_OPERATIONS = VASTU_OPERATIONS;
  static readonly VASTU_OPERATION_CONTRACTS = VASTU_OPERATION_CONTRACTS;
  private client: AxiosInstance;
  private apiKey: string;
  private defaultLanguage?: string;
  /** Maximum automatic retries for safe (idempotent) requests. 0 disables retry. */
  private maxRetries: number;
  /** The client-wide timeout in milliseconds; palm calls use the longer of this and the palm default. */
  private timeoutMs: number;

  /**
   * Create a new Vedika API client
   *
   * @param options - Client configuration options
   * @throws {AuthenticationError} If API key is not provided
   */
  constructor(options: VedikaClientOptions) {
    if (!options.apiKey) {
      throw new AuthenticationError(
        'API key is required. Get one at https://vedika.io/dashboard.html'
      );
    }

    this.apiKey = options.apiKey;
    this.defaultLanguage = options.language;
    this.maxRetries = options.maxRetries ?? 3;

    const baseURL = options.baseUrl || 'https://api.vedika.io';
    const timeout = options.timeout || 120000;
    this.timeoutMs = timeout;

    // Validate before creating a transport that holds credential headers.
    const allowedOrigin = assertSafeBaseUrl(baseURL).origin;

    // Authorization: Bearer is the only credential header this client sends.
    // UA synced to actual package version.
    this.client = axios.create({
      baseURL,
      timeout,
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${this.apiKey}`,
        'User-Agent': 'vedika-javascript-sdk/4.4.0',
      },
      // Credential-routing hardening, NODE TRANSPORT ONLY: no redirect is
      // ever followed. Stripping auth headers is not enough, because a 307 or
      // 308 resends the private request body (and the retained Idempotency-Key)
      // to the redirect target. With maxRedirects 0 a 3xx comes back as an
      // error response that handleError turns into a VedikaAPIError, and no
      // second request is sent. The browser XHR/fetch adapter follows redirects
      // opaquely and cannot be intercepted here, so browser callers should keep
      // keys server-side behind their own proxy.
      maxRedirects: 0,
      // A local server is called directly.
      ...(isLoopbackHost(new URL(allowedOrigin).hostname) && { proxy: false as const }),
    });

    // The constructor check alone is not the invariant. axios ignores `baseURL`
    // whenever the request URL is absolute OR protocol-relative (`//host/path`),
    // and a per-request `baseURL` overrides the instance default outright — so a
    // single method that forwarded a caller-supplied path would reopen the leak
    // behind a guard that looks intact. This resolves every outgoing request
    // against the approved origin and refuses anything that lands elsewhere.
    // No public method can reach it today; it is here so none ever can.
    this.client.interceptors.request.use((config) => {
      const base = (config.baseURL ?? baseURL) as string;
      let target: URL;
      try {
        target = new URL(config.url || '', base);
      } catch {
        throw new AuthenticationError(
          `Refusing to send the API key: request URL ${config.url} is not resolvable ` +
          `against ${allowedOrigin}.`
        );
      }
      if (target.origin !== allowedOrigin) {
        throw new AuthenticationError(
          `Refusing to send the API key to ${target.origin} — this client is bound ` +
          `to ${allowedOrigin}.`
        );
      }
      return config;
    });

    // Every request carries a retry key, so a resend (ours or a proxy's) of a
    // billed call is charged once. Vastu scan operations are the exception: the
    // API refuses a key there and reads their identity from the body. A key the
    // caller set is never replaced, and one named in the body is repeated in the
    // header. The SAME config object is reused across retries (see
    // `this.client.request(config)` below), so the key stays identical for
    // every attempt of one logical call.
    this.client.interceptors.request.use((config) => {
      if (hasIdempotencyHeader(config.headers as any) || usesBodyIdentity(config.url)) return config;
      const own = bodyRetryKey(config.data);
      // A body key that no header can carry stays where it is: no second key is
      // added beside it, and the call is not resent after a server error.
      if (own !== undefined && !/^[\x21-\x7e]+$/.test(own)) return config;
      config.headers = config.headers || ({} as any);
      (config.headers as any)['Idempotency-Key'] = own ?? generateIdempotencyKey();
      return config;
    });

    // Add response interceptor for error handling
    this.client.interceptors.response.use(
      (response) => {
        // V2 envelope unwrap (3.0.4): every /v2/* endpoint wraps its payload as
        // { success, data, billing, meta }. Pre-3.0.4 the typed methods returned
        // the WRAPPER, so callers got {success,data,...} instead of the reading.
        // Unwrap to the payload here, centrally, so v1 shapes
        // (askQuestion {success,response,metadata}; chart {chartData,metadata})
        // are never touched. The original envelope stays reachable as a
        // non-enumerable `__envelope` (won't pollute JSON.stringify).
        //
        // Server-version tolerance (3.0.6): `billing` is no longer REQUIRED
        // to recognise the envelope. Supported server versions share the v2
        // contract, but some families emit the envelope without a
        // top-level `billing` block (billing may move to `meta`, or be omitted on
        // free/idempotent paths). Keying the unwrap on `billing` left those
        // responses wrapped, so callers on the direct-return methods
        // (matrimony, western relationship, spiritual, human-design, iching)
        // got the raw {success,data} envelope instead of the payload. We now
        // unwrap on the load-bearing `success===true && data is object`
        // signature, which every server version shares. v1 payloads
        // ({answer,...} / {ascendant,...}) never carry BOTH keys, so they are
        // still never touched.
        const b: any = response.data;
        if (b && typeof b === 'object' && !Array.isArray(b)
            && b.success === true
            && b.data !== undefined && b.data !== null && typeof b.data === 'object') {
          const payload = b.data;
          try { Object.defineProperty(payload, '__envelope', { value: b, enumerable: false }); }
          catch { /* frozen payload — skip */ }
          response.data = payload;
        }
        return response;
      },
      async (error: AxiosError) => {
        // A credential-routing refusal is thrown by the request interceptor
        // above, so it arrives here as a rejection with no `response`. Both the
        // retry rule ("no response — the request may never have landed") and
        // handleError's fallback would mangle it: the SDK would dial the same
        // refusal three times and then report it as a generic VedikaAPIError.
        // Anything already typed is final — surface it unchanged.
        if (error instanceof VedikaAPIError) throw error;
        const config: any = error.config;
        const body = error.response ? await readErrorBody(error.response.data) : undefined;

        // maxRetries: retry BEFORE converting to a typed exception — once
        // handleError throws, the axios config is gone.
        const decision = this.retryDecision(error, config, body);
        if (decision !== undefined) {
          config.__retryCount = (config.__retryCount || 0) + 1;
          await this.sleep(decision);
          return this.client.request(config);
        }
        try {
          return this.handleError(error, body);
        } catch (typed) {
          // Quote-able ids on every failed call: the request id and rate-limit headers.
          if (typed instanceof VedikaAPIError && error.response) {
            const meta = readResponseMeta(error.response.headers);
            if (meta.requestId !== undefined) typed.requestId = meta.requestId;
            if (meta.rateLimit !== undefined) typed.rateLimit = meta.rateLimit;
          }
          throw typed;
        }
      }
    );
  }

  /**
   * Decide whether to retry a failed request. Returns the delay in ms, or
   * `undefined` for "do not retry".
   *
   * 402 (money) and 401 (key) are never retried. A 429 is judged by the JSON
   * body `code`, never by the rate-limit headers: those describe the per-minute
   * limiter while the daily limiter may be the one that refused.
   */
  private retryDecision(error: AxiosError, config: any, body: Record<string, any> | undefined): number | undefined {
    if (this.maxRetries <= 0 || !config || !isReplayableTransport(config)) return undefined;
    const attempt = (config.__retryCount || 0) + 1;
    if (attempt > this.maxRetries) return undefined;
    const backoff = Math.min(1000 * 2 ** (attempt - 1), 8000);
    const response = error.response;

    if (!response) {
      // Network error / timeout: the request may or may not have landed.
      return isRetryableRequest(config) ? backoff : undefined;
    }
    if (response.status === 429) {
      const code = extractErrorCode(body);
      if (code && NON_RETRYABLE_429_CODES.has(code)) return undefined;
      // A limiter refusal happens before any charge, so an unkeyed POST may be
      // resent only when the server names the per-minute limiter explicitly.
      if (!isRetryableRequest(config) && code !== 'RATE_LIMIT_EXCEEDED') return undefined;
      const wait = retryAfterSeconds(body, response.headers);
      if (wait === undefined) return backoff;
      return wait * 1000 > MAX_RETRY_AFTER_MS ? undefined : Math.max(wait * 1000, 0);
    }
    if (response.status === 502 || response.status === 503 || response.status === 504 || response.status === 529) {
      if (!isRetryableRequest(config)) return undefined;
      if (response.status === 529) {
        const wait = retryAfterSeconds(body, response.headers);
        if (wait !== undefined) {
          return wait * 1000 > MAX_RETRY_AFTER_MS ? undefined : Math.max(wait * 1000, 0);
        }
      }
      return backoff;
    }
    return undefined;
  }

  /** Delay helper for retry backoff — overridable in tests. */
  private sleep(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  /**
   * Handle API errors and convert to appropriate exception types
   */
  private handleError(error: AxiosError, parsedBody?: Record<string, any>): never {
    if (error.response) {
      const status = error.response.status;
      const data: Record<string, any> | undefined = parsedBody;
      const code = extractErrorCode(data);
      const text = (value: unknown) => (typeof value === 'string' && value ? value : undefined);
      const message = extractErrorMessage(data) || error.message;
      const details = { ...(code !== undefined && { code }), ...(data !== undefined && { body: data }) };

      if (status >= 300 && status < 400) {
        throw new VedikaAPIError(
          `Unexpected redirect (HTTP ${status}) not followed; credentials and the request body were not forwarded. Check baseUrl.`,
          status
        );
      }

      // Pro Ultra's two refusals get their own types. Both are answered before
      // anything is billed, and neither is ever retried with other settings.
      if (status === 503 && code === QuestionErrorCode.PRO_ULTRA_UNAVAILABLE) {
        throw new ProUltraUnavailableError(message, { ...details, retryAfter: retryAfterSeconds(data, error.response.headers) });
      }
      if (status === 400 && code === QuestionErrorCode.OUTPUT_BUDGET_EXHAUSTED) {
        throw new OutputBudgetExhaustedError(message, details);
      }

      switch (status) {
        case 401:
          throw new AuthenticationError(message, details);
        case 402: {
          // Branch on server code field to
          // distinguish expired subscription from genuine wallet underrun.
          // Server emits SUBSCRIPTION_EXPIRED when billing period ended
          if (code === 'SUBSCRIPTION_EXPIRED') {
            throw new SubscriptionExpiredError(message, details);
          }
          // INSUFFICIENT_BALANCE / _PRECHECK / _RESERVATION carry wallet.{required,available,deficit} (USD).
          const wallet = data && typeof data.wallet === 'object' && data.wallet ? data.wallet : {};
          const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : undefined);
          throw new InsufficientCreditsError(message, {
            ...details,
            required: num(wallet.required),
            available: num(wallet.available),
            deficit: num(wallet.deficit),
            purchaseUrl: text(data?.purchaseUrl),
          });
        }
        case 408:
          throw new TimeoutError(message, details);
        case 422:
          throw new ValidationError(message, details);
        case 429: {
          const retryAfter = retryAfterSeconds(data, error.response.headers);
          const limits = data && typeof data.limits === 'object' && data.limits ? data.limits : undefined;
          const rate = { ...details, retryAfter, limits };
          if (code === 'DAILY_LIMIT_EXCEEDED') {
            throw new DailyLimitExceededError(message, {
              ...rate,
              upgradeUrl: text(data?.upgradeUrl),
              usage: data && typeof data.usage === 'object' && data.usage ? data.usage : undefined,
            });
          }
          throw new RateLimitError(message, rate);
        }
        case 500:
        case 502:
        case 503:
        case 504:
        case 529:
          throw new ServerError(message, status, details);
        default:
          throw new VedikaAPIError(`HTTP ${status}: ${message}`, status, details);
      }
    } else if (error.code === 'ECONNABORTED') {
      throw new TimeoutError('Request timed out. For complex queries, try increasing timeout.');
    } else if (error.request) {
      throw new NetworkError('Network error. Check your internet connection.');
    } else {
      throw new VedikaAPIError(error.message);
    }
  }

  /**
   * Ask a conversational astrology question
   *
   * This method sends natural-language questions to the Vedika API.
   *
   * @param query - Question query parameters
   * @returns Promise resolving to the answer
   *
   * @example
   * ```typescript
   * const response = await client.askQuestion({
   *   question: 'What are my career prospects this year?',
   *   birthDetails: {
   *     datetime: '1990-06-15T14:30:00+05:30',
   *     latitude: 28.6139,
   *     longitude: 77.2090,
   *     timezone: '+05:30'
   *   },
   *   language: 'en'
   * });
   *
   * console.log(response.answer);
   * console.log(`Confidence: ${response.confidence}`);
   *
   * // A short answer capped at 600 output tokens
   * const brief = await client.askQuestion({
   *   question: 'What are my career prospects this year?',
   *   birthDetails,
   *   detail: 'brief',
   *   maxTokens: 4096
   * });
   *
   * // Let the answer search the web, and show the pages it used
   * const timings = await client.askQuestion({
   *   question: 'What time does the Kashi Vishwanath temple open today?',
   *   birthDetails,
   *   webSearch: true
   * });
   * for (const page of timings.webSearch?.sources ?? []) console.log(page.title, page.url);
   * ```
   */
  async askQuestion(query: QuestionQuery | EnhancedQuestionQuery, options?: QuestionRequestOptions): Promise<QuestionResponse> {
    const response = await this.client.post<QuestionResponse>(
      '/api/v1/astrology/query',
      questionBody(query, this.defaultLanguage),
      idempotencyHeaders(options?.idempotencyKey),
    );
    return withAnswer(response.data);
  }

  /**
   * Ask a question and run your own tools for it: each call of the model goes to
   * the tool's `run`, and the results go back with the same question, until an
   * answer asks for no tool. A request that stops on your tools costs its tokens
   * and no platform fee; the request that brings the answer carries the fee.
   *
   * There is no limit on the number of requests unless you set `maxIterations`.
   * With `toolChoice` of type `any` or `tool` you must set it: every round is
   * made to call a tool again, so the loop does not end and each round is paid.
   *
   * @example
   * ```typescript
   * const answer = await client.runTools({
   *   question: 'Which of my saved dates suits a house move?',
   *   birthDetails,
   *   tools: [{ name: 'saved_dates', inputSchema: { type: 'object' }, run: async () => ({ dates: await readSavedDates() }) }],
   * });
   * ```
   */
  async runTools(
    query: (QuestionQuery | EnhancedQuestionQuery) & { tools: RunnableTool[] },
    options: RunToolsOptions = {},
  ): Promise<QuestionResponse> {
    const { maxIterations = Infinity, ...first } = options;
    let answer = await this.askQuestion(query, first);
    for (let made = 1; answer.toolUses?.length && made < maxIterations; made++) {
      const toolTurnId = answer.toolTurnId as string;
      const toolResults = await runToolCalls(query.tools, answer.toolUses);
      // The caller's key names the first request only: this one gets a key of its own.
      answer = await this.askQuestion({ ...query, toolTurnId, toolResults });
    }
    return answer;
  }

  /**
   * Ask a question about a Vastu report you already hold, or about a home: its `plan`, or the
   * `propertyId` of a home you saved.
   *
   * @example
   * ```typescript
   * const report = await client.vastu('plan/analyze', { ... });
   * const first = await client.askVastuReport({ question: 'What should I fix first?', report });
   * const next = await client.askVastuReport({
   *   question: 'And the kitchen?',
   *   conversationId: first.conversationId,
   * });
   * ```
   */
  async askVastuReport(query: VastuReportQuestion): Promise<QuestionResponse & { conversationId?: string }> {
    const about = [query.report, query.reportRef, query.plan, query.propertyId].filter((given) => given !== undefined);
    if (about.length > 1) {
      throw new ValidationError('askVastuReport takes exactly one of report, reportRef, plan or propertyId');
    }
    if (query.reportRef !== undefined &&
        (query.reportRef === null || typeof query.reportRef !== 'object' || query.reportRef.type !== 'upload' ||
         typeof query.reportRef.id !== 'string' || !/^vup_[0-9a-f]{32}$/.test(query.reportRef.id))) {
      throw new ValidationError('reportRef must be { type: "upload", id: "vup_..." } from uploadVastuReport');
    }
    if (about.length === 0 && !query.conversationId) {
      throw new ValidationError('askVastuReport needs a report, a reportRef, a plan, a propertyId or a conversationId that already holds one');
    }
    const response = await this.client.post<QuestionResponse & { conversationId?: string }>('/api/v1/astrology/query', {
      question: query.question,
      ...((query.language || this.defaultLanguage) && { language: query.language || this.defaultLanguage }),
      ...(query.report !== undefined && { vastuContext: { report: query.report } }),
      ...(query.reportRef !== undefined && { vastuContext: { reportRef: { type: query.reportRef.type, id: query.reportRef.id } } }),
      ...(query.plan !== undefined && { vastuContext: { plan: query.plan } }),
      ...(query.propertyId !== undefined && { vastuContext: { propertyId: query.propertyId } }),
      ...(query.conversationId && { conversationId: query.conversationId }),
      ...generationControlFields(query),
    });
    return withAnswer(response.data);
  }

  /**
   * Stream conversational astrology question response in real-time
   *
   * @param query - Question query parameters
   * @returns Async generator yielding complete SSE event data strings. Multiline
   * data is joined with newlines; incomplete events at EOF are discarded.
   *
   * @example
   * ```typescript
   * for await (const chunk of client.askQuestionStream({
   *   question: 'What are my career prospects?',
   *   birthDetails: birthInfo
   * })) {
   *   process.stdout.write(chunk);
   * }
   * ```
   */
  async *askQuestionStream(
    query: StreamQuestionQuery,
    options?: StreamRequestOptions,
  ): AsyncGenerator<string> {
    const response = await this.openStream(query, options);
    yield* sseData(guardChunks(response.data, options?.signal));
  }

  /**
   * Open the answer stream and read it as typed events.
   *
   * Every frame arrives named and parsed (`started`, `clause`, `ask_user`,
   * `completed`, ...); an unknown frame is `type: 'unknown'`, never an error.
   * The returned stream also carries `requestId` and `rateLimit` from the
   * response headers, and `finalAnswer()` reads it to the end. Pass
   * `signal` to cancel: aborting stops the request and closes the stream.
   *
   * @example
   * ```typescript
   * const stream = await client.streamQuestion({ question, birthDetails });
   * for await (const event of stream) {
   *   process.stdout.write(event.text ?? '');
   *   if (event.type === 'ask_user') showCard(event.data);
   * }
   * console.log(stream.conversationId, stream.requestId);
   * ```
   */
  async streamQuestion(query: StreamQuestionQuery, options?: StreamRequestOptions): Promise<QuestionStream> {
    const response = await this.openStream(query, options);
    return new QuestionStream(sseEvents(guardChunks(response.data, options?.signal)), readResponseMeta(response.headers));
  }

  /**
   * Answer an `ask_user` question: sends the picked label(s) as the next
   * question on the same conversation. The server keeps no pending state, so
   * this is an ordinary next turn. A pick that is not one of the offered
   * labels is the user's own words ("Other") and is sent as typed.
   *
   * @param picks - The label of the option picked, or labels for a multi-select
   * @param context - `conversationId` (from the turn that asked) and the birth details
   */
  async replyToAskUser(
    picks: string | string[],
    context: Omit<StreamQuestionQuery, 'question' | 'conversationId'> & { conversationId: string },
    options?: StreamRequestOptions,
  ): Promise<QuestionStream> {
    if (!context?.conversationId) {
      throw new InvalidInputError('replyToAskUser needs the conversationId of the turn that asked');
    }
    let question: string;
    try {
      question = askUserReplyText(picks);
    } catch (error) {
      throw new InvalidInputError((error as Error).message);
    }
    return this.streamQuestion({ ...context, question }, options);
  }

  private async openStream(query: StreamQuestionQuery, options?: StreamRequestOptions) {
    try {
      return await this.client.post(
        '/api/v1/astrology/query/stream',
        {
          ...questionBody(query, this.defaultLanguage),
          ...(query.thinkingSummary !== undefined && { thinkingSummary: query.thinkingSummary }),
        },
        {
          responseType: 'stream',
          ...streamAdapter(),
          ...(options?.signal && { signal: options.signal }),
          ...idempotencyHeaders(options?.idempotencyKey),
        }
      );
    } catch (error) {
      // Cancelled before the answer began: say so, with no request attached to the error.
      if (options?.signal?.aborted) throw new NetworkError('The request was cancelled.');
      throw error;
    }
  }

  /**
   * Generate a complete birth chart
   *
   * @param query - Birth chart query parameters
   * @returns Promise resolving to the birth chart
   *
   * @example
   * ```typescript
   * const chart = await client.getBirthChart({
   *   datetime: '1990-06-15T14:30:00+05:30',
   *   latitude: 28.6139,
   *   longitude: 77.2090,
   *   timezone: '+05:30',
   *   ayanamsa: 'lahiri'
   * });
   *
   * console.log(chart.ascendant);
   * console.log(chart.planets);
   * ```
   */
  async getBirthChart(query: BirthChartQuery): Promise<BirthChart> {
    const ayanamsa = query.ayanamsa || 'lahiri';
    const response = await this.client.post<BirthChart>('/api/v1/chart', {
      birthDetails: {
        datetime: query.datetime,
        latitude: query.latitude,
        longitude: query.longitude,
        ...(query.timezone ? { timezone: query.timezone } : {}),
        ayanamsa,
      },
      ayanamsa,
    });

    return replies.birthChart(response.data, ayanamsa);
  }

  /**
   * Get Vimshottari Dasha periods
   *
   * @param birthDetails - Birth information
   * @returns Promise resolving to dasha periods
   *
   * @example
   * ```typescript
   * const dashas = await client.getDashas(birthDetails);
   *
   * dashas.mahadashas.forEach(dasha => {
   *   console.log(`${dasha.planet}: ${dasha.startDate} to ${dasha.endDate}`);
   * });
   * ```
   */
  async getDashas(birthDetails: BirthDetails): Promise<DashaResponse> {
    const response = await this.client.post<DashaResponse>('/v2/astrology/dasha-periods', {
      ...birthDetails,
    });

    return replies.dashas(response.data);
  }

  /**
   * Check marriage compatibility using Ashtakoota matching
   *
   * @param query - Compatibility query parameters
   * @returns Promise resolving to compatibility analysis
   *
   * @example
   * ```typescript
   * const compatibility = await client.checkCompatibility({
   *   person1: birthDetails1,
   *   person2: birthDetails2
   * });
   *
   * console.log(`Total score: ${compatibility.totalScore}/36`);
   * console.log(`Compatibility: ${compatibility.compatibilityLevel}`);
   * ```
   */
  async checkCompatibility(query: CompatibilityQuery): Promise<CompatibilityResponse> {
    const response = await this.client.post<CompatibilityResponse>('/api/v1/compatibility', {
      person1: query.person1,
      person2: query.person2,
    });

    return replies.compatibility(response.data);
  }

  /**
   * Find the Jaimini rajayogas of a birth chart. The list is often empty.
   *
   * @param birthDetails - Birth information
   * @returns Promise resolving to detected yogas
   *
   * @example
   * ```typescript
   * const yogas = await client.detectYogas(birthDetails);
   *
   * console.log(`Found ${yogas.yogas.length} yogas:`);
   * yogas.yogas.forEach(yoga => {
   *   console.log(`- ${yoga.name}: ${yoga.description}`);
   * });
   * ```
   */
  async detectYogas(birthDetails: BirthDetails): Promise<YogaResponse> {
    const response = await this.client.post<YogaResponse>('/v2/astrology/jaimini/rajayogas', {
      ...birthDetails,
    });

    return replies.rajayogas(response.data);
  }

  /**
   * Analyze doshas (Kaal Sarp, Mangal, Pitra and others). Sade Sati is not part of it: use getSadeSati().
   *
   * @param birthDetails - Birth information
   * @returns Promise resolving to dosha analysis
   *
   * @example
   * ```typescript
   * const doshas = await client.analyzeDoshas(birthDetails);
   *
   * if (doshas.kaalSarpDosha.present) {
   *   console.log('Kaal Sarp Dosha detected');
   *   console.log(`Type: ${doshas.kaalSarpDosha.type}`);
   * }
   * ```
   */
  async analyzeDoshas(birthDetails: BirthDetails): Promise<DoshaResponse> {
    const response = await this.client.post<DoshaResponse>('/v2/astrology/all-doshas', {
      ...birthDetails,
    });

    return replies.doshas(response.data);
  }

  /**
   * Find auspicious times (Muhurtha) for important events
   *
   * @param query - Muhurtha query parameters
   * @returns Promise resolving to auspicious timing analysis
   *
   * @example
   * ```typescript
   * const muhurtha = await client.getMuhurtha({
   *   date: '2025-11-01',
   *   location: { latitude: 28.6139, longitude: 77.2090 },
   *   eventType: 'wedding'
   * });
   *
   * console.log(`Best time: ${muhurtha.bestTime}`);
   * ```
   */
  async getMuhurtha(query: MuhurthaQuery): Promise<MuhurthaResponse> {
    const response = await this.client.post<MuhurthaResponse>('/v2/astrology/muhurta', {
      date: query.date,
      latitude: query.location.latitude,
      longitude: query.location.longitude,
      eventType: query.eventType,
    });

    return replies.muhurtha(response.data, query.date, query.eventType);
  }

  /**
   * Get numerology analysis (37 calculations)
   *
   * @param query - Numerology query parameters
   * @returns Promise resolving to numerology analysis
   *
   * @example
   * ```typescript
   * const numerology = await client.getNumerology({
   *   name: 'John Doe',
   *   birthDate: '1990-06-15'
   * });
   *
   * console.log(`Life Path Number: ${numerology.lifePath}`);
   * ```
   */
  async getNumerology(query: NumerologyQuery): Promise<NumerologyResponse> {
    const response = await this.client.post<NumerologyResponse>('/v2/astrology/numerology/complete', {
      name: query.name,
      dateOfBirth: query.birthDate,
    });

    return replies.numerology(response.data);
  }

  // ═══════════════════════════════════════════
  // V2 Vedic Computation Endpoints
  // ═══════════════════════════════════════════

  /** Get birth chart via V2 endpoint (faster, cheaper) */
  async getBirthChartV2(type: ChartType | string, birthDetails: V2Query): Promise<Record<string, any>> {
    const response = await this.client.post(`/v2/astrology/${pathSegment('type', type, true)}`, birthDetails);
    return response.data;
  }

  /** Get Dasha periods via V2 endpoint */
  async getDashaV2(system: DashaSystem | string, birthDetails: V2Query): Promise<Record<string, any>> {
    const response = await this.client.post(`/v2/astrology/${pathSegment('system', system, true)}`, birthDetails);
    return response.data;
  }

  /** Get Dosha analysis via V2 endpoint */
  async getDoshasV2(type: DoshaType | string, birthDetails: V2Query): Promise<Record<string, any>> {
    const response = await this.client.post(`/v2/astrology/${pathSegment('type', type, true)}`, birthDetails);
    return response.data;
  }

  /** Get compatibility matching via V2 endpoint */
  async getCompatibilityV2(
    type: MatchingType | string,
    male: V2Query,
    female: V2Query
  ): Promise<Record<string, any>> {
    const response = await this.client.post(`/v2/astrology/${pathSegment('type', type, true)}`, { male, female });
    return response.data;
  }

  /** Get Panchang (Hindu calendar) data */
  async getPanchang(options?: {
    date?: string;
    latitude?: number;
    longitude?: number;
    timezone?: string;
  }): Promise<Record<string, any>> {
    const response = await this.client.get('/v2/astrology/panchang', { params: options });
    return response.data;
  }

  /** Get Muhurta (auspicious timing) via V2 endpoint */
  async getMuhurtaV2(
    type: MuhurtaType | string,
    options?: { latitude?: number; longitude?: number; timezone?: string }
  ): Promise<Record<string, any>> {
    const response = await this.client.get(`/v2/astrology/${pathSegment('type', type, true)}`, { params: options });
    return response.data;
  }

  /** Get divisional chart (D2-D60) */
  async getDivisionalChart(chart: DivisionalChartType | string, birthDetails: V2Query): Promise<Record<string, any>> {
    // D2 'hora' is /v2/astrology/hora-chart; /hora is the muhurta planetary-hours endpoint.
    const path = (chart === 'hora' || chart === 'D2') ? 'hora-chart' : chart;
    const response = await this.client.post(`/v2/astrology/${pathSegment('chart', path, true)}`, birthDetails);
    return response.data;
  }

  /** Get predictions (daily/weekly/monthly/quarterly/yearly) */
  async getPrediction(
    period: PredictionPeriod | string,
    options?: PredictionQuery
  ): Promise<Record<string, any>> {
    const response = await this.client.post(`/v2/astrology/prediction/${pathSegment('period', period)}`, options);
    return response.data;
  }

  /** Get Ashtakavarga analysis */
  async getAshtakavarga(type: 'ashtakavarga' | 'sarvashtakavarga' | string, birthDetails: V2Query): Promise<Record<string, any>> {
    const response = await this.client.post(`/v2/astrology/${pathSegment('type', type, true)}`, birthDetails);
    return response.data;
  }

  /** Get Varshaphal (annual horoscope) */
  async getVarshaphal(birthDetails: V2Query, year?: number): Promise<Record<string, any>> {
    const response = await this.client.post('/v2/astrology/varshaphal', { ...birthDetails, year });
    return response.data;
  }

  /** Get planetary strength analysis */
  async getStrength(type: StrengthType | string, birthDetails: V2Query): Promise<Record<string, any>> {
    const response = await this.client.post(`/v2/astrology/${pathSegment('type', type, true)}`, birthDetails);
    return response.data;
  }

  /** Get numerology via V2 endpoint */
  async getNumerologyV2(
    type: NumerologyType | string,
    options: { name?: string; birthDate?: string; system?: string; year?: number }
  ): Promise<Record<string, any>> {
    const response = await this.client.post(`/v2/astrology/numerology/${pathSegment('type', type, true)}`, options);
    return response.data;
  }

  // ═══════════════════════════════════════════
  // Vastu (103 logical operations, mounted under two public aliases)
  //
  // Vastu takes a BUILDING (plot polygon, rooms, compass zone), never a
  // birth chart. Real paths are verified against the 82-operation
  // served OpenAPI contract — all live under
  // /v2/astrology/vastu/. `vastu()` and `vastuReference()` are generic
  // escape hatches for the long tail of the family set; the named helpers
  // below cover the common operations.
  // ═══════════════════════════════════════════

  /**
   * Any Vastu operation by its path suffix under `/v2/astrology/vastu/`.
   *
   * @example
   * ```typescript
   * const score = await client.vastu('score/overall', { rooms: [...] });
   * ```
   */
  async vastu(op: string, params: Record<string, unknown>, options?: VastuCallOptions): Promise<VastuOperationResult> {
    const path = stripLeadingSlash(op);
    if (path.startsWith('jobs/')) {
      const jobPath = VASTU_JOB_ID_PATH.exec(path);
      if (!jobPath) throw new ValidationError('Job paths are jobs/{jobId}, jobs/{jobId}/results and jobs/{jobId}/cancel');
      assertVastuJobId(jobPath[1]);
    }
    const route = pathSegment('op', path, true);
    const config = vastuCallConfig(path, options);
    const response = isVastuGetOp(path)
      ? await this.client.get(`/v2/astrology/vastu/${route}`, { params, ...config })
      : config
        ? await this.client.post(`/v2/astrology/vastu/${route}`, params, config)
        : await this.client.post(`/v2/astrology/vastu/${route}`, params);
    return response.data;
  }

  /** Closed, typed Vastu surface. Batch calls require a retained caller key. */
  async vastuOperation<Operation extends Exclude<VastuOperation, VastuJobIdOperation>>(
    operation: Operation,
    params: VastuOperationContracts[Operation]['request'],
    options?: VastuCallOptions
  ): Promise<VastuOperationContracts[Operation]['response']> {
    if (/\{id\}/.test(operation)) {
      throw new ValidationError(`${operation} carries a job id; use vastuJobStatus, vastuJobResults or vastuJobCancel`);
    }
    const route = pathSegment('operation', operation, true);
    const payload = (params ?? {}) as object;
    const config = vastuCallConfig(operation, options);
    const response = isVastuGetOp(operation)
      ? await this.client.get(`/v2/astrology/vastu/${route}`, { params: payload, ...config })
      : config
        ? await this.client.post(`/v2/astrology/vastu/${route}`, payload, config)
        : await this.client.post(`/v2/astrology/vastu/${route}`, payload);
    // The general client unwraps V2 data. Exact typed methods expose the
    // original response so success, billing, and metadata match their types.
    return (response.data?.__envelope ?? response.data) as VastuOperationContracts[Operation]['response'];
  }

  /**
   * Fetch a Vastu reference table, e.g. `reference/mandala/9-zone`,
   * `reference/directions/8`, `reference/defects/catalog`,
   * `reference/remedies/catalog`, `reference/mandala/45-devatas`,
   * `reference/gate-obstructions`.
   */
  async vastuReference(table: string): Promise<Record<string, unknown>> {
    const response = await this.client.get(
      `/v2/astrology/vastu/${pathSegment('table', stripLeadingSlash(table), true)}`
    );
    return response.data;
  }

  /**
   * Project a mandala onto a plot. `scheme`: 9-zone, 81-pada, or brahmasthan.
   * Body: `{ plotPolygon, bearingDeg }`.
   */
  async vastuMandalaProject(
    scheme: VastuMandalaScheme | string,
    params: Record<string, unknown>,
    options?: VastuCallOptions
  ): Promise<Record<string, unknown>> {
    return this.postVastu(`mandala/project/${pathSegment('scheme', stripLeadingSlash(scheme))}`, params, options);
  }

  /** Exact door-pada operation. Body requires `plotPolygon` and `doorXY`. */
  async vastuEntrancePada(
    params: VastuOperationContracts['entrance/pada']['request'],
    options?: VastuCallOptions
  ): Promise<VastuOperationContracts['entrance/pada']['response']> {
    return this.vastuOperation('entrance/pada', params, options);
  }

  /**
   * Grade an AR scan before you pay to audit it.
   *
   * Returns `score` (0-100), `grade` (A-F), per-dimension `dimensions`,
   * `missingData`, `warnings`, `reScanSuggestions`, and `acceptForAudit` — the
   * one field worth branching on. Call this BEFORE an audit or assessment: a
   * scan the grader will not accept produces findings nobody should bill for.
   *
   * Omitted readings score a neutral 50 rather than a zero, so a partial scan
   * is graded on what it actually measured. See {@link VastuArScanQualityInput}.
   *
   * @example
   * ```typescript
   * const q = await client.vastuArScanQuality({
   *   pointCloudDensity: 850, polygonClosure: true, roomsTagged: true,
   *   compassConfidence: 0.9, gpsConfidence: 0.8,
   *   scanDurationSec: 240, scannedAreaM2: 60,
   * });
   * if (!q.data.acceptForAudit) console.log(q.data.reScanSuggestions);
   * ```
   */
  async vastuArScanQuality(
    params: VastuOperationContracts['ar/scan-quality']['request'],
    options?: VastuCallOptions
  ): Promise<VastuOperationContracts['ar/scan-quality']['response']> {
    return this.vastuOperation('ar/scan-quality', params, options);
  }

  /**
   * Derive true north from a sun sighting, for devices whose magnetic compass
   * cannot be trusted indoors — the calibration the native `VastuArView`
   * shells perform before any bearing is used.
   *
   * Apply the returned `offsetDeg` as
   * `trueHeadingDeg = (deviceHeadingDeg + offsetDeg) mod 360`.
   *
   * ALWAYS check `reliable` first. The sun is refused as a reference near the
   * horizon and near the zenith (above ~70 degrees elevation), where azimuth
   * moves too fast to fix a heading; in that case `reliable` is `false`,
   * `reason` says why, and `offsetDeg` must not be used.
   *
   * @example
   * ```typescript
   * const cal = await client.vastuArTrueNorthCalibrate({
   *   lat: 28.61, lon: 77.21,
   *   datetime: '2025-12-21T03:30:00Z',
   *   deviceHeadingAtSunDeg: 130,
   * });
   * if (cal.data.reliable) applyOffset(cal.data.offsetDeg);
   * ```
   */
  async vastuArTrueNorthCalibrate(
    params: VastuOperationContracts['ar/true-north-calibrate']['request'],
    options?: VastuCallOptions
  ): Promise<VastuOperationContracts['ar/true-north-calibrate']['response']> {
    return this.vastuOperation('ar/true-north-calibrate', params, options);
  }

  /** Exact entrance recommendation operation. Body requires `facing`. */
  async vastuEntranceRecommend(
    params: VastuOperationContracts['entrance/recommend']['request'],
    options?: VastuCallOptions
  ): Promise<VastuOperationContracts['entrance/recommend']['response']> {
    return this.vastuOperation('entrance/recommend', params, options);
  }

  /**
   * Single-room placement, e.g. `vastuRoom('kitchen', { zone: 'southeast' })`.
   * `roomType`: kitchen, bedroom, pooja, toilet, staircase, study, living,
   * dining, store, water-storage.
   */
  async vastuRoom(
    roomType: VastuRoomType | string,
    params: Record<string, unknown>,
    options?: VastuCallOptions
  ): Promise<Record<string, unknown>> {
    return this.postVastu(`room/${pathSegment('roomType', stripLeadingSlash(roomType))}`, params, options);
  }

  /** Site-feature placement, e.g. `vastuPlacement('borewell', { zone: 'north-east' })`. */
  async vastuPlacement(
    feature: VastuPlacementFeature | string,
    params: Record<string, unknown>,
    options?: VastuCallOptions
  ): Promise<Record<string, unknown>> {
    return this.postVastu(`placement/${pathSegment('feature', stripLeadingSlash(feature))}`, params, options);
  }

  /**
   * Compliance audit. `kind`: single-room, floor-plan, floor-plan-detailed.
   * Body: `{ rooms: [...], plot? }`.
   */
  async vastuAudit(
    kind: VastuAuditKind | string,
    params: Record<string, unknown>,
    options?: VastuCallOptions
  ): Promise<VastuOperationResult> {
    return this.postVastu(`audit/${pathSegment('kind', stripLeadingSlash(kind))}`, params, options);
  }

  /**
   * Assess a real-estate listing's Vastu compliance. Folds `score/overall`,
   * the 9-zone reference, `entrance/pada`, and
   * `ar/scan-quality` into one buyer-facing verdict with a badge.
   *
   * Body must include `inputSource` ("seller-supplied" | "plan-derived" |
   * "measured") — it decides the badge and confidence ceiling and is never
   * inferred. Only `plan-derived` and `measured` listings can ever carry
   * an assessed badge; `seller-supplied` input is scored but never badge-eligible.
   *
   * Returns `score`, `confidence`, `badgeEligibility` (`{ inputSource, badge,
   * eligible, variant }`), `findings`, `grade`, and `confidenceBasis`. Check
   * `badgeEligibility.eligible` before displaying any badge to a buyer.
   */
  async vastuListingAssessment(
    params: VastuAssessmentsRequest,
    options?: VastuCallOptions
  ): Promise<VastuAssessmentData & { __envelope?: VastuEnvelope }> {
    return this.postVastu('assessments', params as unknown as Record<string, unknown>, options) as unknown as Promise<
      VastuAssessmentData & { __envelope?: VastuEnvelope }
    >;
  }

  /** Vastu score. `kind`: overall, zone-wise, compliance-index. */
  async vastuScore(
    kind: VastuScoreKind | string,
    params: Record<string, unknown>,
    options?: VastuCallOptions
  ): Promise<VastuOperationResult> {
    return this.postVastu(`score/${pathSegment('kind', stripLeadingSlash(kind))}`, params, options);
  }

  async vastuCompareVersions(params: VastuCompareVersionsRequest, options?: VastuCallOptions): Promise<VastuCompareVersionsResponse> {
    return this.vastuOperation('plan/compare-versions', params, options);
  }
  async vastuVerifyReceipt(params: VastuReceiptVerifyRequest): Promise<VastuReceiptVerifyResponse> {
    return this.vastuOperation('receipt/verify', params);
  }
  async vastuRuleVersions(): Promise<VastuRuleVersionsResponse> {
    return this.vastuOperation('rules/versions', {});
  }

  /** Paid CAD operation; preserves units and stable source ids. */
  async vastuPlanImportDxf(params: VastuOperationContracts['plan/import-dxf']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['plan/import-dxf']['response']> {
    return this.vastuOperation('plan/import-dxf', params, options);
  }

  /** Paid CAD operation; preserves units and stable source ids. */
  async vastuPlanExportDxf(params: VastuOperationContracts['plan/export-dxf']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['plan/export-dxf']['response']> {
    return this.vastuOperation('plan/export-dxf', params, options);
  }

  async vastuPlanExportIfc(params: VastuOperationContracts['plan/export-ifc']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['plan/export-ifc']['response']> {
    return this.vastuOperation('plan/export-ifc', params, options);
  }
  async vastuPlanConvertUnits(params: VastuOperationContracts['plan/convert-units']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['plan/convert-units']['response']> {
    return this.vastuOperation('plan/convert-units', params, options);
  }

  /** Paid CAD operation; preserves units and stable source ids. */
  async vastuPlanImportIfc(params: VastuOperationContracts['plan/import-ifc']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['plan/import-ifc']['response']> {
    return this.vastuOperation('plan/import-ifc', params, options);
  }

  /** Generate up to 3 ranked floor plans from a plot + room programme. */
  async vastuPlanGenerate(
    params: VastuOperationContracts['plan/generate']['request'],
    options?: VastuCallOptions
  ): Promise<VastuOperationContracts['plan/generate']['response']> {
    return this.vastuOperation('plan/generate', params, options);
  }

  /** Generate a floor plan from a high-level brief (BHK, bathrooms, parking, ...). */
  async vastuPlanFromRequirements(
    params: VastuOperationContracts['plan/from-requirements']['request'],
    options?: VastuCallOptions
  ): Promise<VastuOperationContracts['plan/from-requirements']['response']> {
    return this.vastuOperation('plan/from-requirements', params, options);
  }

  /** Magnetic declination (true-north correction) for a location. India grid. */
  async vastuDeclination(
    options: VastuOperationContracts['direction/declination']['request'],
    callOptions?: VastuCallOptions
  ): Promise<VastuOperationContracts['direction/declination']['response']> {
    return this.vastuOperation('direction/declination', options, callOptions);
  }

  /** POST to a Vastu path, forwarding a caller-retained Idempotency-Key when one is given. */
  async vastuPortfolioSearch(params: VastuOperationContracts['portfolio/search']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['portfolio/search']['response']> {
    return this.vastuOperation('portfolio/search', params, options);
  }
  async vastuPortfolioCompare(params: VastuOperationContracts['portfolio/compare']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['portfolio/compare']['response']> {
    return this.vastuOperation('portfolio/compare', params, options);
  }
  async vastuPortfolioAnalytics(params: VastuOperationContracts['portfolio/analytics']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['portfolio/analytics']['response']> {
    return this.vastuOperation('portfolio/analytics', params, options);
  }
  async vastuPortfolioUsage(params: VastuOperationContracts['portfolio/usage']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['portfolio/usage']['response']> {
    return this.vastuOperation('portfolio/usage', params, options);
  }
  async vastuPortfolioUsageExport(params: VastuOperationContracts['portfolio/usage/export']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['portfolio/usage/export']['response']> {
    return this.vastuOperation('portfolio/usage/export', params, options);
  }
  async vastuPortfolioBudgetsSet(params: VastuOperationContracts['portfolio/budgets/set']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['portfolio/budgets/set']['response']> {
    return this.vastuOperation('portfolio/budgets/set', params, options);
  }
  async vastuPortfolioBudgetsGet(params: VastuOperationContracts['portfolio/budgets/get']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['portfolio/budgets/get']['response']> {
    return this.vastuOperation('portfolio/budgets/get', params, options);
  }
  async vastuDrawingSheet(params: VastuDrawingSheetRequest, options?: VastuCallOptions): Promise<VastuOperationContracts['report/drawing-sheet']['response']> {
    return this.vastuOperation('report/drawing-sheet', params, options);
  }
  async vastuWorkspace(operation: VastuWorkspaceOperation, params: VastuWorkspaceRequest = {}): Promise<VastuWorkspaceResponse> {
    if (!['properties', 'jobs', 'get', 'list', 'reset', 'webhook', 'report'].includes(operation)) throw new Error('Unknown workspace operation');
    const response = await this.client.post(`/sandbox/v2/vastu/workspace/${operation}`, params);
    return (response.data?.__envelope ?? response.data) as VastuWorkspaceResponse;
  }
  async vastuPropertiesCreate(params: VastuOperationContracts['properties/create']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/create']['response']> {
    return this.vastuOperation('properties/create', params, options);
  }
  async vastuPropertiesUpdate(params: VastuOperationContracts['properties/update']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/update']['response']> {
    return this.vastuOperation('properties/update', params, options);
  }
  async vastuPropertiesCollaborationGet(params: VastuOperationContracts['properties/collaboration/get']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/collaboration/get']['response']> {
    return this.vastuOperation('properties/collaboration/get', params, options);
  }
  async vastuPropertiesCollaborationInvite(params: VastuOperationContracts['properties/collaboration/invite']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/collaboration/invite']['response']> {
    return this.vastuOperation('properties/collaboration/invite', params, options);
  }
  async vastuPropertiesCollaborationRevoke(params: VastuOperationContracts['properties/collaboration/revoke']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/collaboration/revoke']['response']> {
    return this.vastuOperation('properties/collaboration/revoke', params, options);
  }
  async vastuPropertiesCollaborationMembers(params: VastuOperationContracts['properties/collaboration/members']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/collaboration/members']['response']> {
    return this.vastuOperation('properties/collaboration/members', params, options);
  }
  async vastuPropertiesCollaborationComment(params: VastuOperationContracts['properties/collaboration/comment']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/collaboration/comment']['response']> {
    return this.vastuOperation('properties/collaboration/comment', params, options);
  }
  async vastuPropertiesCollaborationReview(params: VastuOperationContracts['properties/collaboration/review']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/collaboration/review']['response']> {
    return this.vastuOperation('properties/collaboration/review', params, options);
  }
  async vastuPropertiesCollaborationUpdate(params: VastuOperationContracts['properties/collaboration/update']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/collaboration/update']['response']> {
    return this.vastuOperation('properties/collaboration/update', params, options);
  }
  async vastuPropertiesActivityList(params: VastuOperationContracts['properties/activity/list']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/activity/list']['response']> {
    return this.vastuOperation('properties/activity/list', params, options);
  }
  async vastuPropertiesActivityExport(params: VastuOperationContracts['properties/activity/export']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/activity/export']['response']> {
    return this.vastuOperation('properties/activity/export', params, options);
  }
  async vastuPropertiesGet(params: VastuOperationContracts['properties/get']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/get']['response']> {
    return this.vastuOperation('properties/get', params, options);
  }
  async vastuPropertiesList(params: VastuOperationContracts['properties/list']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/list']['response']> {
    return this.vastuOperation('properties/list', params, options);
  }
  async vastuPropertiesDelete(params: VastuOperationContracts['properties/delete']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/delete']['response']> {
    return this.vastuOperation('properties/delete', params, options);
  }
  async vastuPropertiesLinkScan(params: VastuOperationContracts['properties/link-scan']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['properties/link-scan']['response']> {
    return this.vastuOperation('properties/link-scan', params, options);
  }
  async vastuArchiveTier(params: VastuOperationContracts['archive/tier']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['archive/tier']['response']> {
    return this.vastuOperation('archive/tier', params, options);
  }
  async vastuArchiveExport(params: VastuOperationContracts['archive/export']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['archive/export']['response']> {
    return this.vastuOperation('archive/export', params, options);
  }
  async vastuArchiveDelete(params: VastuOperationContracts['archive/delete']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['archive/delete']['response']> {
    return this.vastuOperation('archive/delete', params, options);
  }
  async vastuArchiveSummary(params: VastuOperationContracts['archive/summary']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['archive/summary']['response']> {
    return this.vastuOperation('archive/summary', params, options);
  }
  async vastuFeedListings(params: VastuOperationContracts['feed/listings']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['feed/listings']['response']> {
    return this.vastuOperation('feed/listings', params, options);
  }
  async vastuQuoteCalculate(params: VastuOperationContracts['quote/calculate']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['quote/calculate']['response']> {
    return this.vastuOperation('quote/calculate', params, options);
  }

  async vastuRemediationTasksUpsert(params: VastuOperationContracts['remediation/tasks/upsert']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['remediation/tasks/upsert']['response']> {
    return this.vastuOperation('remediation/tasks/upsert', params, options);
  }
  async vastuRemediationTasksList(params: VastuOperationContracts['remediation/tasks/list']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['remediation/tasks/list']['response']> {
    return this.vastuOperation('remediation/tasks/list', params, options);
  }
  async vastuRemediationTasksDelete(params: VastuOperationContracts['remediation/tasks/delete']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['remediation/tasks/delete']['response']> {
    return this.vastuOperation('remediation/tasks/delete', params, options);
  }
  async vastuRemediationReassess(params: VastuOperationContracts['remediation/reassess']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['remediation/reassess']['response']> {
    return this.vastuOperation('remediation/reassess', params, options);
  }
  async vastuMerchantCatalogUpload(params: VastuOperationContracts['merchant/catalog/upload']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['merchant/catalog/upload']['response']> {
    return this.vastuOperation('merchant/catalog/upload', params, options);
  }
  async vastuMerchantCatalogGet(params: VastuOperationContracts['merchant/catalog/get']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['merchant/catalog/get']['response']> {
    return this.vastuOperation('merchant/catalog/get', params, options);
  }
  async vastuMerchantCatalogDelete(params: VastuOperationContracts['merchant/catalog/delete']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['merchant/catalog/delete']['response']> {
    return this.vastuOperation('merchant/catalog/delete', params, options);
  }
  async vastuMerchantRemedies(params: VastuOperationContracts['merchant/remedies']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['merchant/remedies']['response']> {
    return this.vastuOperation('merchant/remedies', params, options);
  }

  async vastuPlanImportImage(params: VastuOperationContracts['plan/import-image']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['plan/import-image']['response']> {
    return this.vastuOperation('plan/import-image', params, options);
  }
  async vastuPlanImportPdf(params: VastuOperationContracts['plan/import-pdf']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['plan/import-pdf']['response']> {
    return this.vastuOperation('plan/import-pdf', params, options);
  }
  /**
   * A plan file in, the finished Vastu report out. The reading and the report are each charged at their own price.
   * Keep `idempotencyKey` with the request: sent again with the same key, it returns the same result without a second
   * charge. Give the client a `timeout` of at least 120000 ms.
   */
  async vastuPlanInstantReport(params: VastuOperationContracts['plan/instant-report']['request'], options: VastuCallOptions & { idempotencyKey: string }): Promise<VastuOperationContracts['plan/instant-report']['response']> {
    return this.vastuOperation('plan/instant-report', params, options);
  }

  async vastuCaptureMerge(params: VastuOperationContracts['ar/capture-merge']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['ar/capture-merge']['response']> {
    return this.vastuOperation('ar/capture-merge', params, options);
  }
  async vastuFromSurvey(params: VastuOperationContracts['plot/from-survey']['request'], options?: VastuCallOptions): Promise<VastuOperationContracts['plot/from-survey']['response']> {
    return this.vastuOperation('plot/from-survey', params, options);
  }
  private async postVastu(path: string, params: Record<string, unknown>, options?: VastuCallOptions): Promise<VastuOperationResult> {
    const config = vastuCallConfig(path, options);
    const url = `/v2/astrology/vastu/${path}`;
    const response = config ? await this.client.post(url, params, config) : await this.client.post(url, params);
    return response.data;
  }

  /**
   * Queue 1 to 1,000 assessments and get a `jobId` back at once (202).
   *
   * The caller-retained `idempotencyKey` is mandatory. Store it with the
   * request: after a lost response, resubmit the same body with the same key
   * and you get the original job back (`replayed: true`) instead of a second
   * paid job. A different body under the same key is refused with 409.
   * Each item is charged only after it succeeds.
   */
  async vastuJobSubmit(request: VastuJobsRequest, options: { idempotencyKey: string }): Promise<VastuJobsResponse> {
    return this.vastuOperation('jobs', request, options);
  }

  /** Status, per-state counts and billing of a job. Free. */
  async vastuJobStatus(jobId: string): Promise<VastuJobsIdResponse> {
    const response = await this.client.get(`/v2/astrology/vastu/jobs/${assertVastuJobId(jobId)}`);
    return (response.data?.__envelope ?? response.data) as VastuJobsIdResponse;
  }

  /**
   * One page (up to 50) of finished item results, in item order. Free.
   * Cursor pagination only: pass the previous page's `nextCursor`; it is
   * `null` on the last page. See {@link vastuJobResultItems} to walk them all.
   */
  async vastuJobResults(jobId: string, options?: VastuJobResultsOptions): Promise<VastuJobsIdResultsResponse> {
    const cursor = options?.cursor;
    if (cursor !== undefined && (typeof cursor !== 'string' || !cursor || cursor.length > 32)) {
      throw new ValidationError('cursor must be the nextCursor of the previous page (1 to 32 characters)');
    }
    const response = await this.client.get(
      `/v2/astrology/vastu/jobs/${assertVastuJobId(jobId)}/results`,
      cursor === undefined ? undefined : { params: { cursor } }
    );
    return (response.data?.__envelope ?? response.data) as VastuJobsIdResultsResponse;
  }

  /**
   * Every finished item of a job, following `nextCursor` until it is null.
   * @throws {ValidationError} If the server reuses a cursor, including in a longer cycle.
   */
  async *vastuJobResultItems(jobId: string): AsyncGenerator<VastuJobResultItem> {
    let cursor: string | undefined;
    const seenCursors = new Set<string>();
    for (;;) {
      const page: VastuJobsIdResultsResponse = await this.vastuJobResults(jobId, cursor === undefined ? undefined : { cursor });
      for (const item of page.data.results) yield item;
      const next = page.data.nextCursor;
      if (!next) return;
      if (seenCursors.has(next)) throw new ValidationError('The server returned the same results cursor twice');
      seenCursors.add(next);
      cursor = next;
    }
  }

  /** Stop a queued or running job. Items already charged stay charged; the rest are not run. Free. */
  async vastuJobCancel(jobId: string): Promise<VastuJobsIdCancelResponse> {
    const response = await this.client.post(`/v2/astrology/vastu/jobs/${assertVastuJobId(jobId)}/cancel`);
    return (response.data?.__envelope ?? response.data) as VastuJobsIdCancelResponse;
  }

  /**
   * Upload a report PDF (5 MiB, 40 pages, text layer) so questions can be
   * asked about it with `askVastuReport({ reportRef })`. The upload is paid.
   *
   * `idempotencyKey` is mandatory and names this one file permanently: after a
   * lost response, call again with the same key and the same file and the
   * original upload comes back without a second charge. Use a new key for
   * every new file. 1 to 256 visible ASCII characters.
   */
  async uploadVastuReport(file: VastuChatUploadFile, options: { idempotencyKey: string }): Promise<VastuChatUploadData> {
    const key = options?.idempotencyKey;
    if (typeof key !== 'string' || !VASTU_UPLOAD_KEY.test(key)) {
      throw new ValidationError('A caller-retained Idempotency-Key of 1 to 256 visible ASCII characters is required');
    }
    const bytes = file.data instanceof ArrayBuffer ? new Uint8Array(file.data) : file.data;
    if (!(bytes instanceof Uint8Array) || bytes.length === 0) {
      throw new ValidationError('file.data must be the non-empty bytes of a PDF');
    }
    const filename = (file.filename || 'report.pdf').replace(/[\r\n"\\]/g, '_');
    const boundary = `----vedika${generateIdempotencyKey().replace(/[^A-Za-z0-9]/g, '')}`;
    // Plain Uint8Array concatenation, so this works in Node and in a browser.
    const encoder = new TextEncoder();
    const head = encoder.encode(
      `--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="${filename}"\r\n` +
      'Content-Type: application/pdf\r\n\r\n'
    );
    const tail = encoder.encode(`\r\n--${boundary}--\r\n`);
    const body = new Uint8Array(head.length + bytes.length + tail.length);
    body.set(head, 0);
    body.set(bytes, head.length);
    body.set(tail, head.length + bytes.length);
    const response = await this.client.post<VastuChatUploadData>('/api/v1/vastu/chat/uploads', body, {
      headers: { 'Content-Type': `multipart/form-data; boundary=${boundary}`, 'Idempotency-Key': key },
      maxBodyLength: Infinity,
    });
    return response.data;
  }

  // ═══════════════════════════════════════════
  // Horoscope
  // ═══════════════════════════════════════════

  /** Get horoscope for a zodiac sign */
  async getHoroscope(
    sign: string,
    options?: HoroscopeQuery
  ): Promise<Record<string, any>> {
    const system = options?.system || 'vedic';
    const basePath = system === 'western' ? '/v2/western' : '/v2/astrology';
    const period = options?.period || 'daily';
    const segment = pathSegment('sign', sign);
    // Western only exposes the base /horoscope/{sign}; the Vedic path supports /{period} segments.
    const path = (period === 'daily' || system === 'western')
      ? `${basePath}/horoscope/${segment}`
      : `${basePath}/horoscope/${segment}/${pathSegment('period', period)}`;
    const response = await this.client.get(path);
    return response.data;
  }

  // ═══════════════════════════════════════════
  // Western Astrology
  // ═══════════════════════════════════════════

  /** Get Western transit chart and aspects */
  async getWesternTransits(
    birthDetails: V2Query,
    transitDateTime?: string
  ): Promise<Record<string, any>> {
    const response = await this.client.post('/v2/western/transit-chart', {
      ...birthDetails,
      transitDateTime,
    });
    return response.data;
  }

  /** Get Western secondary progressions */
  async getWesternProgressions(
    birthDetails: V2Query,
    progressionDate?: string
  ): Promise<Record<string, any>> {
    const response = await this.client.post('/v2/western/progressions', {
      ...birthDetails,
      progressionDate,
    });
    return response.data;
  }

  /** Get Western solar return chart */
  async getWesternSolarReturn(
    birthDetails: V2Query,
    year?: number
  ): Promise<Record<string, any>> {
    const response = await this.client.post('/v2/western/solar-return', {
      ...birthDetails,
      year,
    });
    return response.data;
  }

  /**
   * Get Western relationship analysis (synastry/composite).
   *
   * Server-version note (3.0.6): the result is normalized so the
   * version-divergent prose fields (`interpretation`, per-aspect
   * `orbQuality`/`signifies`) are always at least present — a server version may
   * omit them while the computed geometry stays parity-exact. Every prose field
   * on `WesternRelationshipResult` is optional, so consumers never crash on a
   * missing block from any server version. The full raw payload is preserved via the
   * index signature.
   */
  async getWesternRelationship(
    type: WesternRelationshipType | string,
    person1: V2Query,
    person2: V2Query
  ): Promise<WesternRelationshipResult> {
    const response = await this.client.post(`/v2/western/${pathSegment('type', type)}`, { person1, person2 });
    return normalizeWesternRelationship(response.data as Record<string, any>);
  }

  // ═══════════════════════════════════════════
  // Palm reading
  // ═══════════════════════════════════════════

  /**
   * POST a palm route. Palm calls are slow, so the timeout is at least
   * {@link PALM_DEFAULT_TIMEOUT_MS} unless the caller sets one. The paid routes
   * carry a retry key (the caller's own, or one made for the call), which is
   * what makes an automatic retry safe.
   */
  private async palmPost<T>(
    path: string,
    body: Record<string, unknown>,
    options: PalmCallOptions | undefined,
    defaultTimeout: number,
  ): Promise<T> {
    const key = options?.idempotencyKey;
    if (key !== undefined && (typeof key !== 'string' || !key.trim())) {
      throw new ValidationError('idempotencyKey must be a nonblank string');
    }
    const timeout = options?.timeout ?? defaultTimeout;
    if (typeof timeout !== 'number' || !Number.isFinite(timeout) || timeout <= 0) {
      throw new ValidationError('timeout must be a positive number of milliseconds');
    }
    const response = await this.client.request<T>({
      method: 'POST',
      url: path,
      data: body,
      timeout,
      maxBodyLength: Infinity,
      ...(key !== undefined && { headers: { 'Idempotency-Key': key.trim() } }),
    });
    return response.data;
  }

  /**
   * Palm reading from a photo, then follow-ups on the stored reading.
   *
   * @example
   * ```typescript
   * const reading = await client.palmistry.read({ image: './palm.jpg', hand: 'right' });
   * const answer = await client.palmistry.ask({
   *   readingId: reading.readingId,
   *   question: 'Meri career line kaisi hai?',
   *   language: 'hinglish',
   * });
   * const pdf = await client.palmistry.reportPdfBytes({ readingId: reading.readingId });
   * await client.palmistry.deleteReading(reading.readingId);
   * ```
   */
  public palmistry = {
    /**
     * Read one palm photo, or both hands from two photos. Returns the reading
     * and its `readingId`. A photo that is not a palm, or too unclear, throws a
     * `ValidationError` (422, not charged); see `palmRetakeTips`.
     */
    read: async (request: PalmReadRequest, options?: PalmCallOptions): Promise<PalmReading> =>
      this.palmPost<PalmReading>('/v2/palmistry/ai-reading', buildPalmReadBody(request), options, this.palmTimeout()),

    /** Ask a follow-up question about a stored reading, in English, Hindi or Hinglish. */
    ask: async (request: PalmAskRequest, options?: PalmCallOptions): Promise<PalmAnswer> => {
      const body: Record<string, unknown> = {
        readingId: assertPalmReadingId(request?.readingId),
        question: request?.question,
      };
      if (request.language !== undefined) body.language = request.language;
      if (request.history !== undefined) body.history = request.history;
      return this.palmPost<PalmAnswer>('/v2/palmistry/ask', body, options, this.palmTimeout());
    },

    /** Compare two stored palm readings. */
    compatibility: async (request: PalmCompatibilityRequest, options?: PalmCallOptions): Promise<PalmCompatibility> => {
      const body: Record<string, unknown> = {
        readingIdA: assertPalmReadingId(request?.readingIdA, 'readingIdA'),
        readingIdB: assertPalmReadingId(request?.readingIdB, 'readingIdB'),
      };
      if (request.language !== undefined) body.language = request.language;
      if (request.nameA !== undefined) body.nameA = request.nameA;
      if (request.nameB !== undefined) body.nameB = request.nameB;
      return this.palmPost<PalmCompatibility>('/v2/palmistry/compatibility', body, options, this.palmTimeout());
    },

    /** Set a stored palm reading beside the birth chart. */
    withChart: async (request: PalmWithChartRequest, options?: PalmCallOptions): Promise<PalmWithChart> => {
      const body: Record<string, unknown> = {
        readingId: assertPalmReadingId(request?.readingId),
        datetime: request.datetime,
        latitude: request.latitude,
        longitude: request.longitude,
      };
      if (request.timezone !== undefined) body.timezone = request.timezone;
      if (request.language !== undefined) body.language = request.language;
      return this.palmPost<PalmWithChart>('/v2/palmistry/with-chart', body, options, this.palmTimeout());
    },

    /** The PDF report as the API returns it (`pdfBase64` holds the file). */
    reportPdf: async (request: PalmReportPdfRequest, options?: PalmCallOptions): Promise<PalmReportPdf> =>
      this.palmPost<PalmReportPdf>('/v2/palmistry/report-pdf', this.palmReportBody(request), options, this.palmTimeout()),

    /** The PDF report as bytes, ready to write to a file (a `Buffer` in Node). */
    reportPdfBytes: async (request: PalmReportPdfRequest, options?: PalmCallOptions): Promise<Uint8Array> =>
      decodePalmPdf(await this.palmistry.reportPdf(request, options)),

    /**
     * Delete a stored reading. Free. An unknown, expired or foreign id throws a
     * `VedikaAPIError` with status 404 and code `PALM_READING_NOT_FOUND`; a
     * delete that is sent twice answers 404 the second time, so this call is
     * not retried automatically after a lost response.
     */
    deleteReading: async (readingId: string, options?: Pick<PalmCallOptions, 'timeout'>): Promise<PalmDeleteResult> =>
      this.palmPost<PalmDeleteResult>(
        '/v2/palmistry/delete-reading',
        { readingId: assertPalmReadingId(readingId) },
        options,
        this.timeoutMs,
      ),
  };

  private palmTimeout(): number {
    return Math.max(this.timeoutMs, PALM_DEFAULT_TIMEOUT_MS);
  }

  private palmReportBody(request: PalmReportPdfRequest): Record<string, unknown> {
    const body: Record<string, unknown> = { readingId: assertPalmReadingId(request?.readingId) };
    if (request.language !== undefined) body.lang = request.language;
    if (request.name !== undefined) body.name = request.name;
    if (request.branding !== undefined) body.branding = request.branding;
    if (request.includeChart !== undefined) body.includeChart = request.includeChart;
    return body;
  }

  // ═══════════════════════════════════════════
  // Extended Domains
  // ═══════════════════════════════════════════

  /** Tarot domain methods */
  public tarot = {
    /** Get a single card of the day */
    cardOfTheDay: async (): Promise<TarotCard> => {
      const response = await this.client.get<TarotCard>('/v2/tarot/card-of-the-day');
      return replies.tarotCardOfTheDay(response.data);
    },

    /** Draw a tarot spread (spread id is a path segment: love, career, celtic-cross, …) */
    draw: async (spread: string, question?: string): Promise<TarotReading> => {
      const response = await this.client.post<TarotReading>(
        `/v2/tarot/draw/${pathSegment('spread', spread)}`,
        { ...(question && { question }) },
      );
      return replies.tarotDraw(response.data);
    },

    /** List available tarot spreads */
    spreads: async (): Promise<SpreadList> => {
      const response = await this.client.get<SpreadList>('/v2/tarot/spreads');
      return response.data;
    },
  };

  /** Chinese astrology domain methods */
  public chinese = {
    /** Get Chinese zodiac animal for a year */
    zodiacAnimal: async (year: number): Promise<ChineseZodiac> => {
      const response = await this.client.post<ChineseZodiac>('/v2/chinese/zodiac-animal', { year });
      return replies.zodiacAnimal(response.data);
    },

    /** Get BaZi (Four Pillars of Destiny) chart */
    bazi: async (birthDetails: V2Query): Promise<BaZiChart> => {
      const response = await this.client.post<BaZiChart>('/v2/chinese/bazi/chart', birthDetails);
      return replies.bazi(response.data);
    },

    /** Feng Shui sub-domain */
    fengShui: {
      /** Calculate personal Kua number */
      kuaNumber: async (birthYear: number, gender: string): Promise<KuaResult> => {
        const response = await this.client.post<KuaResult>('/v2/chinese/feng-shui/kua-number', {
          birthYear,
          gender,
        });
        return replies.kua(response.data);
      },
    },
  };

  /** I Ching domain methods */
  public iching = {
    /** Cast an I Ching hexagram */
    cast: async (question?: string): Promise<Hexagram> => {
      const response = await this.client.post<Hexagram>('/v2/iching/cast', {
        ...(question && { question }),
      });
      return replies.hexagram(response.data);
    },

    /** Get daily I Ching hexagram */
    daily: async (): Promise<Hexagram> => {
      const response = await this.client.get<Hexagram>('/v2/iching/daily');
      return replies.hexagram(response.data);
    },
  };

  /** Crystal recommendations domain */
  public crystals = {
    /** Get crystals recommended for a zodiac sign */
    byZodiac: async (sign: string): Promise<Crystal[]> => {
      const response = await this.client.get<Crystal[]>(`/v2/crystals/by-zodiac/${pathSegment('sign', sign)}`);
      return replies.crystals(response.data);
    },

    /** Get full crystal catalog */
    catalog: async (): Promise<Crystal[]> => {
      const response = await this.client.get<Crystal[]>('/v2/crystals/catalog');
      return replies.crystals(response.data);
    },
  };

  /** Human Design domain methods */
  public humanDesign = {
    /** Get full Human Design body graph chart */
    chart: async (birthDetails: V2Query): Promise<BodyGraph> => {
      const response = await this.client.post<BodyGraph>('/v2/human-design/chart', birthDetails);
      return replies.bodyGraph(response.data);
    },

    /** Get Human Design type summary */
    type: async (birthDetails: V2Query): Promise<HDType> => {
      const response = await this.client.post<HDType>('/v2/human-design/type', birthDetails);
      return response.data;
    },
  };

  /** Matrimony / advanced matching domain */
  public matrimony = {
    /** Unified match analysis (Vedic + KP combined). The groom (`male`) comes first. */
    unifiedMatch: async (male: V2Query, female: V2Query): Promise<MatchResult> => {
      const response = await this.client.post<MatchResult>('/v2/matrimony/unified-match', {
        male,
        female,
      });
      return replies.unifiedMatch(response.data);
    },

    /** Check dosha cancellation between two charts. The groom (`male`) comes first. */
    doshaCancellation: async (male: V2Query, female: V2Query): Promise<DoshaResult> => {
      const response = await this.client.post<DoshaResult>('/v2/matrimony/dosha-cancellation', {
        male,
        female,
      });
      return replies.doshaCancellation(response.data);
    },
  };

  /** Spiritual guidance domain */
  public spiritual = {
    /** Get personalized mantra recommendation */
    mantra: async (birthDetails: V2Query): Promise<MantraResult> => {
      const response = await this.client.post<MantraResult>('/v2/spiritual/mantra', birthDetails);
      return replies.mantra(response.data);
    },

    /** Get recommended deity for worship */
    deity: async (birthDetails: V2Query): Promise<DeityResult> => {
      const response = await this.client.post<DeityResult>('/v2/spiritual/deity', birthDetails);
      return replies.deity(response.data);
    },

    /** Get past life karmic indicators */
    pastLife: async (birthDetails: V2Query): Promise<PastLifeResult> => {
      const response = await this.client.post<PastLifeResult>('/v2/spiritual/past-life', birthDetails);
      return replies.pastLife(response.data);
    },
  };

  /** Daily insights domain */
  public daily = {
    /** Get comprehensive daily bundle (horoscope + panchang + tarot + mantra) */
    bundle: async (): Promise<DailyBundle> => {
      const response = await this.client.get<DailyBundle>('/v2/daily/bundle');
      return response.data;
    },

    /** Get daily horoscope for a zodiac sign */
    horoscope: async (sign: string): Promise<Record<string, any>> => {
      const response = await this.client.get(`/v2/astrology/horoscope/${pathSegment('sign', sign)}`);
      return response.data;
    },
  };

  /** Extended dasha systems */
  public dasha = {
    /** Get Ashtottari Dasha periods (108-year cycle) */
    ashtottari: async (birthDetails: V2Query): Promise<Record<string, any>> => {
      const response = await this.client.post('/v2/astrology/ashtottari-dasha', birthDetails);
      return response.data;
    },

    /** Get Chara (Jaimini) Dasha periods */
    chara: async (birthDetails: V2Query): Promise<Record<string, any>> => {
      const response = await this.client.post('/v2/astrology/chara-dasha', birthDetails);
      return response.data;
    },

    /** Get current periods from ALL dasha systems at once */
    currentAll: async (birthDetails: V2Query): Promise<AllDashaResult> => {
      const response = await this.client.post<AllDashaResult>('/v2/astrology/dasha/current-all', birthDetails);
      return response.data;
    },
  };

  /** Health astrology domain */
  public health = {
    /** Get health analysis from birth chart */
    analysis: async (birthDetails: V2Query): Promise<HealthResult> => {
      const response = await this.client.post<HealthResult>('/v2/health/vulnerabilities', {
        dateOfBirth: birthDetails.datetime.slice(0, 10),
        timeOfBirth: birthDetails.datetime.slice(11, 16),
        latitude: birthDetails.latitude,
        longitude: birthDetails.longitude,
        timezone: birthDetails.timezone || offsetFromDatetime(birthDetails.datetime),
      });
      return replies.health(response.data);
    },
  };

  /** Career astrology domain */
  public career = {
    /** Get career analysis from birth chart */
    analysis: async (birthDetails: V2Query): Promise<CareerResult> => {
      const response = await this.client.post<CareerResult>('/v2/career/suitable', {
        dateOfBirth: birthDetails.datetime.slice(0, 10),
        timeOfBirth: birthDetails.datetime.slice(11, 16),
        latitude: birthDetails.latitude,
        longitude: birthDetails.longitude,
        timezone: birthDetails.timezone || offsetFromDatetime(birthDetails.datetime),
      });
      return replies.career(response.data);
    },
  };

  // ═══════════════════════════════════════════
  // Convenience Methods (Common Use Cases)
  // ═══════════════════════════════════════════

  /** Get today's panchang (no parameters needed) */
  async getPanchangToday(): Promise<Record<string, any>> {
    const response = await this.client.get('/v2/astrology/panchang/today');
    return response.data;
  }

  /** Get Sade Sati status for a birth chart */
  async getSadeSati(birthDetails: V2Query): Promise<Record<string, any>> {
    return this.getDoshasV2('sade-sati', birthDetails);
  }

  /** Get Chandrashtama (Moon transit) periods */
  async getChandrashtama(birthDetails: V2Query): Promise<Record<string, any>> {
    const response = await this.client.post('/v2/astrology/chandrashtama', birthDetails);
    return response.data;
  }

  /** Get Kundli (complete birth chart with all details) */
  async getKundli(birthDetails: V2Query): Promise<Record<string, any>> {
    return this.getBirthChartV2('kundli', birthDetails);
  }

  /** Get Navamsa (D9) chart */
  async getNavamsa(birthDetails: V2Query): Promise<Record<string, any>> {
    return this.getDivisionalChart('navamsa', birthDetails);
  }

  /** Get Guna Milan (36-point matching) */
  async getGunaMilan(male: V2Query, female: V2Query): Promise<Record<string, any>> {
    return this.getCompatibilityV2('guna-milan', male, female);
  }

  /** Get Vimshottari Dasha timeline */
  async getVimshottariDasha(birthDetails: V2Query): Promise<Record<string, any>> {
    return this.getDashaV2('vimshottari-dasha', birthDetails);
  }

  /** Get daily prediction for a zodiac sign */
  async getDailyPrediction(rashi: string): Promise<Record<string, any>> {
    return this.getPrediction('daily', { rashi });
  }

  /** Get Shadbala (6-fold planetary strength) */
  async getShadbala(birthDetails: V2Query): Promise<Record<string, any>> {
    return this.getStrength('shadbala', birthDetails);
  }

  // ═══════════════════════════════════════════
  // Utility
  // ═══════════════════════════════════════════

  /**
   * List recent active conversations, ordered by last activity.
   * The server defaults to 10 results; limit accepts 1..100.
   * Pass the returned nextCursor to continue, including after an empty page.
   * Stop at null; paginationAvailable=false means the serving backend cannot continue.
   * Activity can change between calls; the listing is not a snapshot.
   */
  async getConversations(limit?: number, cursor?: string): Promise<Record<string, any>> {
    if (limit !== undefined && (!Number.isInteger(limit) || limit < 1 || limit > 100)) {
      throw new RangeError('limit must be an integer between 1 and 100');
    }
    if (cursor !== undefined && (typeof cursor !== 'string' || !cursor.length || cursor.length > 2048)) {
      throw new TypeError('cursor must be a non-empty string of at most 2048 characters');
    }
    const params = { ...(limit === undefined ? {} : { limit }), ...(cursor === undefined ? {} : { cursor }) };
    const response = await this.client.get('/api/v1/conversations',
      Object.keys(params).length ? { params } : undefined);
    return response.data;
  }

  /**
   * Call any API operation by path, for the long tail the named methods do not
   * cover. The path must start with a single `/` (for example
   * `/v2/astrology/kundli`); the request always goes to this client's own
   * origin with its credentials, and a full URL is refused.
   *
   * Returns the response payload with the `{ success, data }` envelope unwrapped,
   * like the named methods; the original envelope (billing, meta) is on the
   * non-enumerable `__envelope` property of an object result.
   *
   * @example
   * ```typescript
   * const kundli = await client.request('POST', '/v2/astrology/kundli', {
   *   body: { datetime: '1990-06-15T14:30:00+05:30', latitude: 28.6139, longitude: 77.2090 },
   * });
   * ```
   */
  async request<T = any>(method: VedikaHttpMethod, path: string, options: VedikaRequestOptions = {}): Promise<T> {
    const verb = String(method).toUpperCase();
    if (!['GET', 'POST', 'PUT', 'PATCH', 'DELETE'].includes(verb)) {
      throw new ValidationError(`Unsupported HTTP method: ${String(method)}`);
    }
    if (typeof path !== 'string' || !/^\/(?!\/)/.test(path) || /[\\\s]|:\/\//.test(path)) {
      throw new ValidationError('path must start with a single "/" and must not be a full URL, for example "/v2/astrology/kundli"');
    }
    const key = options.idempotencyKey;
    if (key !== undefined && (typeof key !== 'string' || !key.trim())) {
      throw new ValidationError('idempotencyKey must be a nonblank string');
    }
    const response = await this.client.request<T>({
      method: verb,
      url: path,
      ...(options.query !== undefined && { params: options.query }),
      ...(options.body !== undefined && { data: options.body }),
      ...(key !== undefined && { headers: { 'Idempotency-Key': key } }),
    });
    return response.data;
  }

  /** GET any API path. See {@link VedikaClient.request}. */
  async get<T = any>(path: string, query?: Record<string, unknown>): Promise<T> {
    return this.request<T>('GET', path, query === undefined ? {} : { query });
  }

  /** POST any API path. See {@link VedikaClient.request}. */
  async post<T = any>(path: string, body?: unknown, options: Omit<VedikaRequestOptions, 'body'> = {}): Promise<T> {
    return this.request<T>('POST', path, { ...options, body });
  }

  /** The bytes of a file an answer made, by its `id` in `files`. */
  async downloadFile(fileId: string): Promise<Uint8Array> {
    const { data } = await this.client.get<ArrayBuffer>(`/v1/files/${pathSegment('fileId', fileId)}/content`, {
      responseType: 'arraybuffer',
    });
    return new Uint8Array(data);
  }

  /** Read one conversation back with its messages. */
  async getConversation(conversationId: string): Promise<Record<string, any>> {
    return this.request('GET', `/api/v1/conversations/${pathSegment('conversationId', conversationId)}`);
  }

  /** Delete a conversation */
  async deleteConversation(conversationId: string): Promise<void> {
    await this.client.delete(`/api/v1/conversations/${pathSegment('conversationId', conversationId)}`);
  }

  /**
   * Keep a conversation for that many hours more, 1 to 8760. Free. One that has already
   * expired is not reopened: the error's code is `CONVERSATION_EXPIRED` (410).
   */
  async extendConversation(conversationId: string, hours = 24): Promise<void> {
    await this.request('POST', `/api/v1/conversations/${pathSegment('conversationId', conversationId)}/extend`, { body: { hours } });
  }

  /**
   * Make the older messages of a long conversation into a summary now. Free. The API does
   * it by itself when a conversation needs it; `reason` says what happened.
   */
  async compactConversation(conversationId: string): Promise<{
    conversationId: string;
    compacted: boolean;
    reason: 'compacted' | 'nothing_to_compact' | 'not_available' | 'failed';
    tokensBefore: number | null;
    tokensAfter: number | null;
  }> {
    return this.request('POST', `/api/v1/conversations/${pathSegment('conversationId', conversationId)}/compact`);
  }

  /**
   * Read what is saved for one of your end users, the `memoryUserId` you send with
   * their questions. Free. A `MEMORY_NOT_FOUND` error (404) means nothing is saved.
   */
  async getMemory(memoryUserId: string): Promise<SavedMemory> {
    return this.request('GET', memoryPath(memoryUserId));
  }

  /**
   * Replace what is saved for one of your end users, up to 6,000 characters. Free.
   * Cross-chat memory must be on for the key (dashboard, AI defaults).
   */
  async replaceMemory(memoryUserId: string, text: string): Promise<SavedMemory> {
    return this.request('PUT', memoryPath(memoryUserId), { body: { text } });
  }

  /** Delete what is saved for one of your end users. Free, and works with memory off too. */
  async deleteMemory(memoryUserId: string): Promise<{ memoryUserId: string; deleted: boolean }> {
    return this.request('DELETE', memoryPath(memoryUserId));
  }

  /**
   * List the models with their prices, limits and the settings each one takes. Free.
   *
   * @example
   * ```typescript
   * const { models } = await client.getModels();
   * const proUltra = models.find((model) => model.id === 'pro-ultra');
   * console.log(proUltra?.inputUsdPerMillion, proUltra?.supports.effort);
   * ```
   */
  async getModels(): Promise<ModelList> {
    const response = await this.client.get<ModelList>('/api/v1/models');
    return response.data;
  }

  /**
   * Count the tokens of a question, with its instructions, photos and saved
   * conversation, without asking it. Free. The birth chart joins only when the
   * answer is written, so the bill shows more.
   *
   * @example
   * ```typescript
   * const { inputTokens } = await client.countTokens({ question });
   * ```
   */
  async countTokens(query: CountTokensQuery): Promise<TokenCount> {
    const response = await this.client.post<TokenCount>(FREE_COUNT_PATH, questionBody(query, this.defaultLanguage));
    return response.data;
  }

  /** Get wallet usage and balance */
  async getUsage(): Promise<Record<string, any>> {
    const response = await this.client.get('/api/v1/usage/wallet');
    return response.data;
  }

  /**
   * Process multiple queries in batch for efficiency
   *
   * @param queries - Array of query items
   * @returns Promise resolving to array of responses
   *
   * @example
   * ```typescript
   * const queries = [
   *   { question: 'Career prospects?', birthDetails: birth1 },
   *   { question: 'Marriage timing?', birthDetails: birth2 }
   * ];
   *
   * const results = await client.batchProcess(queries);
   * ```
   */
  async batchProcess(queries: BatchQueryItem[]): Promise<QuestionResponse[]> {
    const promises = queries.map((query) =>
      this.askQuestion({
        question: query.question,
        birthDetails: query.birthDetails,
        language: query.language,
      })
    );

    return Promise.all(promises);
  }

  // ═══════════════════════════════════════════
  // Voice (audio-in → audio-out)
  // typed voice envelope
  // ═══════════════════════════════════════════

  /**
   * Send a voice query (multipart audio upload).
   *
   * Returns a unified `VoiceResult` that branches on the server response:
   *
   * - **binary mode** (`kind: 'binary'`): TTS succeeded, `audio` holds the
   *   raw audio bytes (`contentType` names the format, `audio/wav` or
   *   `audio/mpeg`) and `meta` holds the parsed
   *   `X-Vedika-Voice-Meta` header.
   * - **json mode** (`kind: 'json'`): TTS fallback, `json.audio` is null
   *   and `json.response` holds the text answer.
   *
   * @example
   * ```typescript
   * const audioFile = new Blob([buffer], { type: 'audio/wav' });
   * const result = await client.askVoice({
   *   audio: audioFile,
   *   tier: 'vedika-voice-expressive',
   *   birthDetails: { ... },
   * });
   * if (result.kind === 'binary') {
   *   playAudio(result.audio!);
   *   console.log('Language:', result.meta?.language);
   * } else {
   *   console.log('Text fallback:', result.json!.response);
   * }
   * ```
   */
  async askVoice(query: VoiceQuery): Promise<VoiceResult> {
    // FormData is available in both browser and Node 18+ (undici).
    const form = new FormData();

    // Normalize audio input to Blob for FormData compatibility.
    const audioBlob = query.audio instanceof Blob
      ? query.audio
      : new Blob([query.audio as any]);
    form.append('audio', audioBlob as any, 'audio');

    if (query.tier) form.append('tier', query.tier);
    if (query.birthDetails) form.append('birthDetails', JSON.stringify(query.birthDetails));
    if (query.partnerBirthDetails) form.append('partnerBirthDetails', JSON.stringify(query.partnerBirthDetails));
    if (query.language) form.append('language', query.language);
    if (query.includeDailyContext !== undefined) form.append('includeDailyContext', String(query.includeDailyContext));
    if (query.allow_general !== undefined) form.append('allow_general', String(query.allow_general));
    if (query.conversationId) form.append('conversationId', query.conversationId);

    const response = await this.client.post('/api/v1/voice', form, {
      responseType: 'arraybuffer',
      // Let axios/browser set the multipart boundary; drop the JSON default.
      headers: { 'Content-Type': undefined, ...(query.persona ? { 'x-vedika-voice-persona': query.persona } : {}) },
      // Accept both binary audio (audio/wav or audio/mpeg) and application/json (TTS fallback)
      // so we can branch on the response content-type.
      validateStatus: (s) => s >= 200 && s < 300,
    });

    const contentType = (response.headers['content-type'] || '') as string;

    if (contentType.includes('application/json')) {
      // TTS fallback path — decode JSON body.
      const buf = response.data as ArrayBuffer;
      const text = new TextDecoder().decode(new Uint8Array(buf));
      const json = JSON.parse(text) as VoiceResponse;
      return { kind: 'json', json, contentType };
    }

    // Binary audio path (audio/wav or audio/mpeg) — parse metadata header.
    const metaHeader = response.headers['x-vedika-voice-meta'] as string | undefined;
    const meta: VoiceMetaHeader | undefined = metaHeader ? replies.voiceMeta(metaHeader) : undefined;

    return {
      kind: 'binary',
      audio: response.data as ArrayBuffer,
      contentType,
      meta,
    };
  }

  /**
   * Get voice pricing tiers, rate limits, and language support.
   * Gated to Business + Enterprise plans (returns 403 VOICE_PLAN_REQUIRED otherwise).
   */
  async getVoicePricing(): Promise<Record<string, any>> {
    const response = await this.client.get('/api/v1/voice/pricing');
    return response.data;
  }
}
