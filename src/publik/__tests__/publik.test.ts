import fs from 'fs';
import path from 'path';

import type * as Module from '../publik';

type Reply = {status: number; body: unknown};

function memoryStore() {
  const map = new Map<string, string>();
  return {
    map,
    getItem: async (k: string) => map.get(k) ?? null,
    setItem: async (k: string, v: string) => {
      map.set(k, v);
    },
    removeItem: async (k: string) => {
      map.delete(k);
    },
  };
}

function load(token = 'pat_test') {
  (global as any).__PUBLIK_APP_TOKEN__ = token;
  let mod!: typeof Module;
  jest.isolateModules(() => {
    mod = require('../publik');
  });
  const store = memoryStore();
  mod.useStorage(store);
  return {mod, store};
}

function serve(routes: Record<string, Reply | (() => Reply)>) {
  const calls: Array<{url: string; init?: any}> = [];
  (global as any).fetch = jest.fn(async (url: string, init?: any) => {
    calls.push({url, init});
    const key = `${init?.method ?? 'GET'} ${url.replace('https://publikhq.com', '')}`;
    const route = routes[key];
    if (!route) {
      throw new TypeError('Network request failed');
    }
    const reply = typeof route === 'function' ? route() : route;
    return {
      status: reply.status,
      ok: reply.status >= 200 && reply.status < 300,
      json: async () => reply.body,
    };
  });
  return calls;
}

const INSTALL = {
  status: 201,
  body: {
    key: 'pk_live_test',
    install_id: 'i-1',
    claim_url: 'https://publikhq.com/claim/AB-CD',
    embed_url: 'https://publikhq.com/embed/claim/AB-CD',
    claim_state: 'anonymous',
  },
};
const wallet = (claim_state: string) => ({
  status: 200,
  body: {
    claim_state,
    embed_url: 'https://publikhq.com/embed/claim/AB-CD',
    account: claim_state === 'claimed' ? {handle: 'ana'} : null,
  },
});

afterEach(() => {
  delete (global as any).__PUBLIK_APP_TOKEN__;
});

describe('publik module (the scan)', () => {
  it('names the listing and the endpoints in code', () => {
    const source = fs.readFileSync(
      path.join(__dirname, '..', 'publik.ts'),
      'utf8',
    );
    expect(source).toContain('export const APP_SLUG = "antichat";');
    expect(source).toContain('/api/v1/installs');
    expect(source).toContain('/api/v1/telemetry');
    expect(source).toContain("'app_opened'");
  });
});

describe('ensureSignedIn', () => {
  it('shows Sign in with publik and the sign-in inside the app until claimed', async () => {
    const {mod} = load();
    let claimed = false;
    const calls = serve({
      'POST /api/v1/installs': INSTALL,
      'GET /api/v1/wallet': () => wallet(claimed ? 'claimed' : 'anonymous'),
      'POST /api/v1/telemetry': {status: 202, body: {}},
    });
    const screens: string[] = [];
    const signIn = jest.fn(async (url: string) => {
      expect(url).toBe('https://publikhq.com/embed/claim/AB-CD');
      claimed = true;
      return 'done' as const;
    });
    const gate = await mod.ensureSignedIn({
      show: async screen => {
        screens.push(`${screen.id}: ${screen.buttons[0].label}`);
        return 'sign_in';
      },
      signIn,
    });
    expect(screens).toEqual(['sign_in: Sign in with publik']);
    expect(signIn).toHaveBeenCalledTimes(1);
    expect(gate).toMatchObject({key: 'pk_live_test', choice: 'publik'});
    expect(gate.wallet.handle).toBe('ana');
    await new Promise(r => setTimeout(r, 0));
    const telemetry = calls.find(c => c.url.endsWith('/telemetry'));
    expect(JSON.parse(telemetry!.init.body)).toMatchObject({
      app: 'antichat',
      event: 'app_opened',
    });
    mod.stopTelemetry();
  });

  it('Close brings Sign in with publik back; there is no other way past it', async () => {
    const {mod} = load();
    serve({
      'POST /api/v1/installs': INSTALL,
      'GET /api/v1/wallet': wallet('anonymous'),
    });
    let shown = 0;
    const result = await Promise.race([
      mod.ensureSignedIn({
        show: () => {
          shown += 1;
          // Three taps, three Closes; then the screen just stays.
          return shown <= 3
            ? Promise.resolve('sign_in' as const)
            : new Promise(() => undefined);
        },
        signIn: async () => 'closed',
      }),
      new Promise(resolve => setTimeout(() => resolve('still gated'), 50)),
    ]);
    expect(result).toBe('still gated');
    expect(shown).toBe(4);
  });

  it('shows Retry when publik is not reachable and the phone never signed in', async () => {
    const {mod} = load();
    serve({});
    const screen = await new Promise<Module.GateScreen>(resolve => {
      mod
        .ensureSignedIn({
          show: s => {
            resolve(s);
            return new Promise(() => undefined);
          },
          signIn: async () => 'closed',
        })
        .catch(() => undefined);
    });
    expect(screen.id).toBe('unreachable');
    expect(screen.body).toBe('publik is not reachable. Check your connection.');
    expect(screen.buttons).toEqual([{action: 'retry', label: 'Retry'}]);
  });

  it('opens offline on an earlier sign-in (AntiChat keeps working offline)', async () => {
    const {mod, store} = load();
    store.map.set(
      'publik.install',
      JSON.stringify({
        key: 'pk_live_old',
        installId: 'i-1',
        claimUrl: null,
        choice: 'publik',
        claimed: true,
      }),
    );
    serve({});
    const gate = await mod.ensureSignedIn({
      show: async () => {
        throw new Error('no screen expected');
      },
      signIn: async () => 'closed',
    });
    expect(gate).toMatchObject({key: 'pk_live_old', offline: true});
    mod.stopTelemetry();
  });

  it('says so when the build has no app token', async () => {
    const {mod} = load('');
    serve({});
    await expect(mod.selfTest()).resolves.toBe(
      'publik self-test: failed: This build has no publik app token. Ask the developer for a new build.',
    );
  });

  it('self-test: ok after a real GET /wallet', async () => {
    const {mod} = load();
    serve({
      'POST /api/v1/installs': INSTALL,
      'GET /api/v1/wallet': wallet('anonymous'),
    });
    await expect(mod.selfTest()).resolves.toMatch(
      /^publik self-test: ok antichat \S+$/,
    );
  });
});

describe('Count app use', () => {
  it('stops counting when switched off', async () => {
    const {mod} = load();
    const calls = serve({'POST /api/v1/telemetry': {status: 202, body: {}}});
    await mod.setCountUse(false);
    await expect(mod.countUse()).resolves.toBe(false);
    mod.startTelemetry();
    await new Promise(r => setTimeout(r, 0));
    expect(calls).toHaveLength(0);
    mod.stopTelemetry();
    await mod.setCountUse(true);
    await expect(mod.countUse()).resolves.toBe(true);
  });
});

describe('links', () => {
  it('takes only publik sign-in pages', () => {
    const {mod} = load();
    expect(mod.embedUrlFor(null, 'https://publikhq.com/claim/X')).toBe(
      'https://publikhq.com/embed/claim/X',
    );
    expect(mod.embedUrlFor('https://evil.example/embed/claim/X', null)).toBe(
      null,
    );
    expect(mod.isEmbedDoneUrl('https://publikhq.com/embed/done?x=1')).toBe(
      true,
    );
    expect(
      mod.topUpUrlFrom402({error: {message: 'm', top_up_url: 'u'}}),
    ).toEqual({message: 'm', url: 'u'});
  });
});
