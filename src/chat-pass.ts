/**
 * The chat box of the AI agent.
 *
 * `client.createChatPass()` asks the API for a short-lived pass. Your server hands it to your
 * page, where the chat box script asks with it, so your API key never stands in the page. It
 * lives in this module so the client file stays as it is.
 *
 * Importing the package (`index.ts`) loads this module, which adds the method to `VedikaClient`.
 */

import type { AnswerFile } from './agent-tools';
import { VedikaClient } from './client';
import { VedikaAPIError } from './exceptions';
import type { BirthDetails } from './types';

/** Options for {@link VedikaClient.createChatPass}. */
export interface ChatPassOptions {
  /** The one site the pass works on, such as `https://example.com`, with no path. */
  origin: string;
  /** How long the pass works, 60 to 3600 seconds (default 900). */
  ttlSeconds?: number;
  /** Questions this one pass may ask, 1 to 200 (default 20). */
  maxQuestions?: number;
  /** `'pro-ultra'` (default) or `'pro-ultra-max'`. */
  model?: 'pro-ultra' | 'pro-ultra-max';
  /** Your own instructions for the assistant (Enterprise). */
  systemPrompt?: string;
  /** Answer language such as `hi` (auto-detected when omitted). */
  language?: string;
  /** Birth details of the person signed in on your site. */
  birthDetails?: BirthDetails;
  /** Your own id for the end user, for cross-chat memory. */
  memoryUserId?: string;
  /** The pass before this one, as the box sends it: the same chat goes on. */
  previousPass?: string;
}

/** A chat box pass. It is a credential that spends your balance: give it to one visitor only. */
export interface ChatPass {
  pass: string;
  /** When the pass stops working (ISO 8601, UTC). */
  expiresAt: string;
  conversationId: string;
}

/**
 * A file as the chat box's own stream sends it to a page that holds a pass. It has no `id`:
 * `download` names the file, for that box only.
 */
export interface ChatPassFile extends Omit<AnswerFile, 'id'> {
  download: string;
}

declare module './client' {
  interface VedikaClient {
    /**
     * Make a pass for the chat box. Call it from your server with your API key, and answer the
     * box's request with what comes back. Making a pass is free; each question asked with it is
     * billed to your key like any question.
     *
     * @example
     * ```typescript
     * app.post('/chat-pass', async (req, res) => {
     *   res.json(await client.createChatPass({
     *     origin: 'https://example.com',
     *     previousPass: req.body.previousPass,
     *   }));
     * });
     * ```
     */
    createChatPass(options: ChatPassOptions): Promise<ChatPass>;
  }
}

/** The JSON body of a pass request: the fields that are set. */
export function chatPassBody(options: ChatPassOptions): Record<string, unknown> {
  const fields: Record<string, unknown> = {
    origin: options.origin,
    ttlSeconds: options.ttlSeconds,
    maxQuestions: options.maxQuestions,
    model: options.model,
    systemPrompt: options.systemPrompt,
    language: options.language,
    birthDetails: options.birthDetails,
    memoryUserId: options.memoryUserId,
    previousPass: options.previousPass,
  };
  return Object.fromEntries(Object.entries(fields).filter(([, value]) => value !== undefined));
}

VedikaClient.prototype.createChatPass = async function createChatPass(
  this: VedikaClient,
  options: ChatPassOptions,
): Promise<ChatPass> {
  try {
    return await this.post<ChatPass>('/api/v1/chat/pass', chatPassBody(options));
  } catch (error) {
    // This route answers `{ error: { code, message } }`; surface the code as `error.code`.
    if (error instanceof VedikaAPIError && error.code === undefined) {
      const code = error.body?.error?.code;
      if (typeof code === 'string') error.code = code;
    }
    throw error;
  }
};
