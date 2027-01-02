import {afterGate} from '../install';
import {
  clearRequestProviders,
  listRequestProviders,
} from '../../antichat/engine/prompt/registry';
import {PROMPT_CACHE_PROVIDER_ID} from '../promptCache';

const mockCloud = {
  active: true,
  start: jest.fn(async () => undefined),
};
const mockConnectivity = {online: true};
const mockMemory = {store: {revision: 3}};
jest.mock('../cloud', () => ({
  get publikCloud() {
    return mockCloud;
  },
}));
jest.mock('../../antichat/adapters', () => ({getPorts: jest.fn()}));
jest.mock('../../antichat/adapters/connectivity', () => ({
  get connectivity() {
    return mockConnectivity;
  },
}));
jest.mock('../../antichat/ui/primitives', () => ({toast: {show: jest.fn()}}));
jest.mock('../../antichat/engine/memory/install', () => ({
  getMemoryEngine: () => mockMemory,
}));

const typed = (content: string) => ({role: 'user' as const, content});

it('starts the prompt cache part once, for a cloud model with a connection only', async () => {
  clearRequestProviders();
  afterGate({key: 'pk_test'} as any);
  afterGate({key: 'pk_test'} as any);
  const found = listRequestProviders().filter(
    provider => provider.id === PROMPT_CACHE_PROVIDER_ID,
  );
  expect(found).toHaveLength(1);
  const run = () =>
    found[0].transform!(
      {messages: [typed('a')], tools: [], params: {}, meta: {}},
      {session: {id: 'chat-1'}, userText: 'a'} as any,
    );
  expect(await run()).toBeDefined();
  mockConnectivity.online = false;
  expect(await run()).toBeUndefined();
  mockConnectivity.online = true;
  mockCloud.active = false;
  expect(await run()).toBeUndefined();
  clearRequestProviders();
});
