// publik edition: what runs once the gate has passed (see App.tsx).
import {registerLocale, type Messages} from '../antichat/locales';
import {publikCloud} from './cloud';
import type {GateResult} from './publik';

type DeepPartial<T> = {[K in keyof T]?: DeepPartial<T[K]>};

/** The privacy page says what the publik edition adds; the rest of the copy is the app's own. */
export const PRIVACY_COPY: DeepPartial<Messages> = {
  settings: {
    privacy_: {
      stays1:
        'Everything you type and every answer, unless you pick a publik cloud model',
      never1: 'No account beyond Sign in with publik',
      never2:
        'No ads. publik counts app opens; turn it off in Settings > publik',
    },
  },
} as DeepPartial<Messages>;

let copyRegistered = false;

/** Start the publik side of the app (cloud models) with this phone's key. */
export function afterGate(gate: GateResult): void {
  if (!copyRegistered) {
    copyRegistered = true;
    registerLocale('en', PRIVACY_COPY as never);
  }
  const {getPorts} =
    require('../antichat/adapters') as typeof import('../antichat/adapters');
  const {connectivity} =
    require('../antichat/adapters/connectivity') as typeof import('../antichat/adapters/connectivity');
  const {toast} =
    require('../antichat/ui/primitives') as typeof import('../antichat/ui/primitives');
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
