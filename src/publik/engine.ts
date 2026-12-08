// publik edition: the completion engine that stands in modelStore.engine while
// a publik cloud model is chosen. Each request goes to publik, except
//  - in a private (offline) chat: always the model on this phone, silently;
//  - with no connection: the model on this phone, with a short note.
// Errors from publik come back tagged (`publikErrorText`) so the chat can show
// publik's own message and its one link.
import {RemoteHttpError} from '../utils/errors';
import type {
  ApiCompletionParams,
  CompletionEngine,
  CompletionResult,
  CompletionStreamData,
} from '../utils/completionTypes';

/** Why a request stays on the phone, or null: it goes to publik. */
export type LocalReason = 'private' | 'offline' | null;

export interface PublikEngineDeps {
  remote: CompletionEngine;
  /** The engine of the model on this phone, when one is loaded. */
  local: () => CompletionEngine | null;
  localReason: () => LocalReason;
  /** The answer comes from the phone because there is no connection. */
  onOfflineFallback?: () => void;
  /** GET /wallet's top_up_url, read when publik answers 402. */
  topUpUrl?: () => Promise<string | null>;
}

const OFFLINE_NO_LOCAL =
  'You’re offline, and publik’s cloud models need a connection. Pick a model on this phone in Manage models.';
export const PUBLIK_ERROR_PREFIX = '[publik ';

/**
 * The text the chat stores for a publik error: `[publik 402 <url>] message`.
 * The url (a publik link) is optional.
 */
export function publikErrorText(
  status: number,
  message: string,
  url?: string | null,
): string {
  // Only a publik link is ever shown.
  const link = url && /^https:\/\/publikhq\.com\/\S*$/.test(url) ? url : null;
  return `${PUBLIK_ERROR_PREFIX}${status}${link ? ` ${link}` : ''}] ${message}`;
}

export interface PublikErrorInfo {
  status: number;
  message: string;
  url: string | null;
}

/** Reads a stored row's text back; null for every other error. */
export function parsePublikError(
  text: string | null | undefined,
): PublikErrorInfo | null {
  if (!text) {
    return null;
  }
  const match =
    /\[publik (\d{1,3})(?: (https:\/\/publikhq\.com\/\S*))?\] (.+)$/s.exec(
      text,
    );
  if (!match) {
    return null;
  }
  return {status: Number(match[1]), url: match[2] ?? null, message: match[3]};
}

const PHONE_IDENTITY = "runs entirely on the user's phone";
const CLOUD_IDENTITY =
  "answers through a cloud model on publik in this chat, not on the user's phone";

/** The system prompt says the assistant runs on the phone; for publik it does not. */
export function cloudParams(params: ApiCompletionParams): ApiCompletionParams {
  const messages = params.messages;
  if (!messages?.length) {
    return params;
  }
  return {
    ...params,
    messages: messages.map(message =>
      message.role === 'system' && typeof message.content === 'string'
        ? {
            ...message,
            content: message.content.replace(PHONE_IDENTITY, CLOUD_IDENTITY),
          }
        : message,
    ),
  };
}

export class PublikEngine implements CompletionEngine {
  private current: CompletionEngine | null = null;

  constructor(private readonly deps: PublikEngineDeps) {}

  async completion(
    params: ApiCompletionParams,
    callback?: (data: CompletionStreamData) => void,
  ): Promise<CompletionResult> {
    const reason = this.deps.localReason();
    if (reason) {
      const local = this.deps.local();
      if (!local) {
        throw new Error(
          publikErrorText(
            0,
            reason === 'offline'
              ? OFFLINE_NO_LOCAL
              : 'This is a private chat, and the model on this phone is not ready yet.',
          ),
        );
      }
      if (reason === 'offline') {
        this.deps.onOfflineFallback?.();
      }
      this.current = local;
      return local.completion(params, callback);
    }
    this.current = this.deps.remote;
    try {
      return await this.deps.remote.completion(cloudParams(params), callback);
    } catch (error) {
      throw await this.tag(error);
    } finally {
      this.current = null;
    }
  }

  async stopCompletion(): Promise<void> {
    await this.current?.stopCompletion();
  }

  private async tag(error: unknown): Promise<unknown> {
    if (error instanceof RemoteHttpError) {
      const url =
        error.status === 402
          ? await this.deps.topUpUrl?.().catch(() => null)
          : null;
      return new Error(
        publikErrorText(
          error.status,
          error.serverMessage ?? `publik could not answer (${error.status}).`,
          url,
        ),
      );
    }
    if (error instanceof Error && /^Unauthorized/.test(error.message)) {
      return new Error(
        publikErrorText(
          401,
          'publik did not accept the key of this phone. Sign out of publik in Settings and sign in again.',
        ),
      );
    }
    return error;
  }
}
