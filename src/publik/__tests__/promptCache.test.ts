import {
  activatedTools,
  resetChipState,
} from '../../antichat/engine/tools/chips';
import {registerBuiltinTools} from '../../antichat/engine/tools/install';
import {createToolSelectionProvider} from '../../antichat/engine/tools/selection';
import {
  clearRequestProviders,
  prepareRequest,
  registerRequestProvider,
} from '../../antichat/engine/prompt/registry';
import type {ChatMessage} from '../../antichat/engine/prompt/types';
import {createPromptCacheProvider} from '../promptCache';

const system: ChatMessage = {role: 'system', content: 'You are AntiChat.'};
const user = (content: unknown) => ({role: 'user', content}) as ChatMessage;
const answer = (content: string): ChatMessage => ({role: 'assistant', content});

/** The notes the next request gets, as the memory and clock providers add them. */
let notes: string[] = [];
let revision = 0;
let cloud = true;

async function send(messages: ChatMessage[], chat = 'chat-1') {
  const {messages: sent, tools} = await prepareRequest({
    messages,
    session: {id: chat},
    runtime: {remote: true, nCtx: 128_000, modelName: 'publik-smart'} as any,
  });
  return {sent, tools: tools.map(tool => tool.function.name)};
}

/** Everything of `before` stands unchanged at the start of `after`. */
const readsAll = (
  before: Awaited<ReturnType<typeof send>>,
  after: Awaited<ReturnType<typeof send>>,
) =>
  JSON.stringify(before.tools) === JSON.stringify(after.tools) &&
  JSON.stringify(before.sent) ===
    JSON.stringify(after.sent.slice(0, before.sent.length));

beforeEach(() => {
  clearRequestProviders();
  resetChipState();
  registerBuiltinTools();
  notes = [];
  revision = 0;
  cloud = true;
  registerRequestProvider({
    id: 'test.notes',
    order: 50,
    contribute: () => ({turnContext: notes}),
  });
  registerRequestProvider(createToolSelectionProvider({online: () => true}));
});
afterEach(clearRequestProviders);

const on = () =>
  registerRequestProvider(
    createPromptCacheProvider({
      active: () => cloud,
      memoryRevision: () => revision,
    }),
  );

const TALK = [
  'I want to write a story about a lighthouse keeper.',
  'Make the keeper older and more tired.',
  'Set a timer for ten minutes while I read it.',
  'I read it. The middle part is too slow.',
  'What is the weather forecast for the coast tomorrow?',
  'Good. Use that weather in the last scene.',
  'Now give the keeper a daughter.',
  'Start a countdown for five minutes, then I read again.',
  'I like the daughter. Write the last scene.',
  'Shorter, please.',
];

/** How many requests of one chat find the whole request before them in the cache. */
async function hits() {
  const history: ChatMessage[] = [system];
  let before: Awaited<ReturnType<typeof send>> | undefined;
  let count = 0;
  for (const [i, text] of TALK.entries()) {
    notes = i % 2 ? [`Saved memory that may be relevant here: fact ${i}`] : [];
    const now = await send([...history, user(text)]);
    if (before && readsAll(before, now)) {
      count++;
    }
    before = now;
    history.push(user(text), answer(`Answer ${i}`));
  }
  return count;
}

describe('a chat with a cloud model', () => {
  it('reads the chat from the cache, but for the messages that bring a new tool', async () => {
    expect(await hits()).toBe(2);
    resetChipState();
    on();
    // 9 requests follow another one; "timer" and "weather" each move a tool once.
    expect(await hits()).toBe(7);
  });

  it('sends an old message again with the notes it was sent with', async () => {
    on();
    notes = ['Current local time: 14:05.'];
    await send([system, user('a')]);
    notes = [];
    const {sent} = await send([system, user('a'), answer('b'), user('c')]);
    expect(sent.slice(1).map(message => message.content)).toEqual([
      'a\n\n[Current local time: 14:05.]',
      'b',
      'c',
    ]);
  });

  it('does the same for a message with a picture', async () => {
    on();
    const image = {type: 'image_url', image_url: {url: 'file:///a.jpg'}};
    const message = user([{type: 'text', text: 'what is this'}, image]);
    notes = ['Current local time: 14:05.'];
    const first = await send([system, message]);
    notes = [];
    const second = await send([system, message, answer('b'), user('c')]);
    expect(second.sent[1]).toEqual(first.sent[1]);
    expect((second.sent[1].content as any[])[1]).toEqual(image);
  });

  it('keeps notes to their own chat and to the message they came with', async () => {
    on();
    notes = ['from chat 1'];
    await send([system, user('a')], 'chat-1');
    notes = [];
    const other = await send(
      [system, user('a'), answer('b'), user('c')],
      'chat-2',
    );
    expect(other.sent[1].content).toBe('a');
    const edited = await send([system, user('A'), answer('b'), user('c')]);
    expect(edited.sent[1].content).toBe('A');
  });

  it('forgets the notes when a memory is edited or deleted, or memory is off', async () => {
    on();
    notes = ['Saved memory that may be relevant here: lives in Lisbon'];
    await send([system, user('a')]);
    notes = [];
    revision++;
    const {sent} = await send([system, user('a'), answer('b'), user('c')]);
    expect(JSON.stringify(sent)).not.toContain('Lisbon');
  });

  it('starts again from no notes when they fill too much of the window', async () => {
    on();
    const history: ChatMessage[] = [system];
    let longest = 0;
    for (let i = 0; i < 12; i++) {
      notes = ['x'.repeat(20_000)];
      const {sent} = await send([...history, user(`m${i}`)]);
      longest = Math.max(longest, JSON.stringify(sent).length);
      history.push(user(`m${i}`), answer('ok'));
    }
    expect(longest).toBeLessThan(65_000);
  });

  it('never adds a tool, and does not keep the place of the person switched on', async () => {
    on();
    const near = await send([system, user('which cafes are near me')]);
    expect(near.tools).toContain('get_location');
    expect(activatedTools('chat-1')).not.toContain('get_location');
  });

  it('changes nothing for a model on this phone', async () => {
    on();
    cloud = false;
    notes = ['n'];
    await send([system, user('a')]);
    notes = [];
    const {sent} = await send([system, user('a'), answer('b'), user('c')]);
    expect(sent[1].content).toBe('a');
  });
});
