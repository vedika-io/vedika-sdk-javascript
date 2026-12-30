/**
 * Live voice call links.
 *
 * `client.createVoiceCall()` asks the API for a short-lived live voice call link. Your web or
 * mobile app joins the call's room with the returned `url` and `token`, and the person in it
 * talks to Vedika by voice. It lives in this module so the client file stays as it is.
 *
 * Importing the package (`index.ts`) loads this module, which adds the method to `VedikaClient`.
 */

import { VedikaClient } from './client';
import { VedikaAPIError } from './exceptions';
import type { BirthDetails } from './types';

/**
 * Options for {@link VedikaClient.createVoiceCall}. Every field is optional. The API refuses
 * fields it does not know, so only these are sent.
 */
export interface VoiceCallOptions {
  /** Voice tier identifier from the current API catalog (default: the standard tier). */
  tier?: string;
  /** Language code such as `hi` or `en-IN` (auto-detected when omitted). */
  language?: string;
  /** Continue an existing voice conversation. */
  conversationId?: string;
  /** Birth details for chart-bound answers. */
  birth?: BirthDetails;
  /** How long the link works, 60 to 3600 seconds (default 1800). */
  ttlSeconds?: number;
  /** Id of a saved agent of your account. */
  agent?: string;
  /** Voice id from `GET /api/v1/voice/voices`; it names its tier. */
  voice?: string;
  /** Speech model id from `GET /api/v1/voice/models`. */
  model?: string;
  /** 0.7 to 1.2, 1 is the usual pace; only for a model that offers it. */
  speed?: number;
  /** 0 to 1, lower is livelier and higher is steadier; only for a model that offers it. */
  stability?: number;
  /** 0.5 to 2, 1 is the usual loudness; only for a model that offers it. */
  volume?: number;
  /** Your own text for the `{{name}}` places of the agent, by name. Needs `agent`. */
  variables?: Record<string, string>;
  /**
   * What your app can draw beside an answer. The AI draws one when it helps, and the browser
   * client hands it to `onShown`. Leave it out and the call is in words only.
   */
  show?: Array<'chart' | 'card'>;
}

/** A live voice call link. The token is a credential: do not log it. */
export interface VoiceCallLink {
  /** The call's room URL. Your app joins the room here. */
  url: string;
  /** The access token your app joins the room with. */
  token: string;
  room: string;
  /** When the link stops working (ISO 8601, UTC). */
  expiresAt: string;
  tier: string;
}

declare module './client' {
  interface VedikaClient {
    /**
     * Make a live voice call link. Call it from your backend with your API key, and pass the
     * returned `url` and `token` to your web or mobile app, which joins the call's room with
     * them. Making a link is free; each spoken turn is billed like a voice question. A key may
     * hold 3 live links at once: a fourth is refused with 429 `VOICE_CALL_LIMIT` until one
     * expires.
     *
     * @example
     * ```typescript
     * const link = await client.createVoiceCall({ language: 'hi', ttlSeconds: 900 });
     * // send link.url and link.token to the app that opens the call screen
     * ```
     */
    createVoiceCall(options?: VoiceCallOptions): Promise<VoiceCallLink>;
  }
}

/** The JSON body of a link request: the fields that are set, under the names the API reads. */
export function voiceCallBody(options: VoiceCallOptions = {}): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    tier: options.tier,
    language: options.language,
    conversationId: options.conversationId,
    birth: options.birth,
    ttlSeconds: options.ttlSeconds,
    agent: options.agent,
    voice: options.voice,
    model: options.model,
    speed: options.speed,
    stability: options.stability,
    volume: options.volume,
    variables: options.variables,
    show: options.show,
  };
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
}

VedikaClient.prototype.createVoiceCall = async function createVoiceCall(
  this: VedikaClient,
  options: VoiceCallOptions = {},
): Promise<VoiceCallLink> {
  try {
    return await this.post<VoiceCallLink>('/api/v1/voice/call', voiceCallBody(options));
  } catch (error) {
    // This route answers `{ error: { code, message } }`; surface the code as `error.code`
    // (for example `VOICE_CALL_LIMIT`, `INVALID_TTL`).
    if (error instanceof VedikaAPIError && error.code === undefined) {
      const code = error.body?.error?.code;
      if (typeof code === 'string') error.code = code;
    }
    throw error;
  }
};
