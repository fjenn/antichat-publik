// publik edition: what runs once the gate has passed (see App.tsx).
import {publikCloud} from './cloud';
import type {GateResult} from './publik';

/** Start the publik side of the app (cloud models) with this phone's key. */
export function afterGate(gate: GateResult): void {
  const {getPorts} =
    require('../antichat/adapters') as typeof import('../antichat/adapters');
  const {connectivity} =
    require('../antichat/adapters/connectivity') as typeof import('../antichat/adapters/connectivity');
  const {toast} =
    require('../antichat/ui/primitives') as typeof import('../antichat/ui/primitives');
  const {getMemoryEngine} =
    require('../antichat/engine/memory/install') as typeof import('../antichat/engine/memory/install');
  const {registerRequestProvider} =
    require('../antichat/engine/prompt/registry') as typeof import('../antichat/engine/prompt/registry');
  const {createPromptCacheProvider} =
    require('./promptCache') as typeof import('./promptCache');
  registerRequestProvider(
    createPromptCacheProvider({
      active: () => publikCloud.active && connectivity.online,
      memoryRevision: () => getMemoryEngine()?.store.revision ?? 0,
    }),
  );
  publikCloud
    .start(gate.key, {
      localLoaded: () => {
        const port = getPorts().model;
        const id = port.activeModelId;
        return id !== null && port.stateOf(id).status === 'loaded';
      },
      online: () => connectivity.online,
      onOfflineFallback: () =>
        toast.show({
          message:
            'You’re offline. This answer comes from the model on this phone.',
        }),
    })
    .catch(() => undefined);
}
