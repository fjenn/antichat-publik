// publik edition: keeps the start of each request to a publik cloud model the
// same as in the request before, so the model reads the chat from its prompt
// cache. A cached token costs a tenth of a new one or less, and a long chat is
// nearly all old tokens.
//
// Two things changed the start of a request, and each made the model read the
// whole chat again at the full price:
//
//  1. Notes. The seam adds saved memories, the time or parts of a file to the
//     newest message and leaves them out one message later. Here the old
//     message goes out again with the notes it was sent with.
//  2. Tools. They come before the messages. A tool that a message asks for by
//     keyword was put first in the list, for that one message only. Here it
//     stays on for the chat (through `activateTools`, so every switch that
//     takes a tool away still does), and the list keeps its order.
//
// Models on this phone keep the old behaviour: their window is small, and they
// read the last exchange again at no cost.
import {activateTools} from '../antichat/engine/tools/chips';
import {toolCatalog} from '../antichat/engine/tools/catalog';
import {matchingTools} from '../antichat/engine/tools/selection';
import type {AntichatTool} from '../antichat/engine/tools/types';
import type {
  ChatMessage,
  RequestDraft,
  RequestProvider,
  ToolDefinition,
} from '../antichat/engine/prompt/types';

export const PROMPT_CACHE_PROVIDER_ID = 'publik.prompt-cache';

export interface PromptCacheOptions {
  /** A publik cloud model gets this request. */
  active: () => boolean;
  /**
   * Changes when a memory is edited or deleted, or when memory is switched
   * off. The notes may hold the old text, so they are forgotten at once.
   */
  memoryRevision: () => number;
}

interface Note {
  /** Where the message stood in the request. */
  index: number;
  /** What the person wrote. */
  typed: string;
  /** The same message as it was sent, with its notes. */
  sent: string;
}

interface ChatState {
  system: string;
  revision: number;
  notes: Note[];
  tools: string[];
}

const LOCATION_TOOL = 'get_location';
const MAX_CHATS = 8;
/** About 15,000 tokens of notes in one chat; then they start again from none. */
const MAX_NOTE_CHARS = 60_000;
const MAX_KEPT_TOOLS = 6;
const MAX_MATCHED = 4;

/** The text the seam adds notes to: the last text part. */
function textOf(message: ChatMessage | undefined): string {
  const content: unknown = message?.content;
  if (typeof content === 'string') {
    return content;
  }
  const parts = Array.isArray(content) ? content : [];
  for (let i = parts.length - 1; i >= 0; i--) {
    if (parts[i]?.type === 'text' && typeof parts[i].text === 'string') {
      return parts[i].text;
    }
  }
  return '';
}

function withText(message: ChatMessage, text: string): ChatMessage {
  const content: unknown = message.content;
  if (!Array.isArray(content)) {
    return {...message, content: text} as ChatMessage;
  }
  const at = content.map(part => part?.type).lastIndexOf('text');
  return {
    ...message,
    content: content.map((part, i) => (i === at ? {...part, text} : part)),
  } as ChatMessage;
}

/** The old messages with the notes they were sent with; remembers the new ones. */
function keepNotes(
  messages: ChatMessage[],
  typed: string,
  state: ChatState,
): ChatMessage[] {
  const newest = messages.map(message => message.role).lastIndexOf('user');
  const out = [...messages];
  const notes: Note[] = [];
  for (const note of state.notes) {
    const message = messages[note.index];
    if (
      note.index >= newest ||
      message?.role !== 'user' ||
      textOf(message) !== note.typed
    ) {
      // Edited or cut history: nothing after this point is cached.
      break;
    }
    out[note.index] = withText(message, note.sent);
    notes.push(note);
  }
  const sent = textOf(messages[newest]);
  const fresh =
    typed && sent.startsWith(`${typed}\n\n[`) && sent.endsWith(']')
      ? [{index: newest, typed, sent}]
      : [];
  const size = [...notes, ...fresh].reduce(
    (sum, note) => sum + note.sent.length - note.typed.length,
    0,
  );
  if (size > MAX_NOTE_CHARS) {
    state.notes = fresh;
    return messages;
  }
  state.notes = [...notes, ...fresh];
  return out;
}

/** The same tools, those of earlier requests first and in their old order. */
function keepOrder(
  tools: ToolDefinition[],
  state: ChatState,
): ToolDefinition[] {
  for (const tool of tools) {
    if (!state.tools.includes(tool.function.name)) {
      state.tools.push(tool.function.name);
    }
  }
  const place = (tool: ToolDefinition) =>
    state.tools.indexOf(tool.function.name);
  return [...tools].sort((a, b) => place(a) - place(b));
}

export function createPromptCacheProvider(
  options: PromptCacheOptions,
): RequestProvider {
  const chats = new Map<string, ChatState>();
  return {
    id: PROMPT_CACHE_PROVIDER_ID,
    // Last: after context fitting (900), which may cut the history.
    order: 950,
    transform(draft, context): RequestDraft | void {
      const chat = context.session.id;
      if (!chat || !options.active()) {
        return;
      }
      const system =
        draft.messages[0]?.role === 'system' ? textOf(draft.messages[0]) : '';
      const revision = options.memoryRevision();
      let state = chats.get(chat);
      if (!state || state.revision !== revision || state.system !== system) {
        // Another system message: the cache is gone, so nothing is lost by
        // starting again. The tools keep their order.
        state = {system, revision, notes: [], tools: state?.tools ?? []};
      }
      chats.delete(chat);
      chats.set(chat, state);
      if (chats.size > MAX_CHATS) {
        chats.delete(chats.keys().next().value!);
      }

      const offered = draft.tools
        .map(tool => toolCatalog.get(tool.function.name))
        .filter(
          // Where the person is: only for the message that asks for it.
          (tool): tool is AntichatTool =>
            !!tool && !tool.sticky && tool.name !== LOCATION_TOOL,
        );
      const asked = matchingTools(context.userText, offered)
        .slice(0, MAX_MATCHED)
        .map(tool => tool.name);
      if (asked.length > 0) {
        activateTools(chat, asked, MAX_KEPT_TOOLS);
      }
      return {
        ...draft,
        messages: keepNotes(draft.messages, context.userText, state),
        tools: keepOrder(draft.tools, state),
      };
    },
  };
}
