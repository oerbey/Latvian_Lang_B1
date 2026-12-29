import test from 'node:test';
import assert from 'node:assert/strict';
import { createProgressSync } from '../../src/lib/progress-sync.js';

const gameId = 'word-quest';
const owner = `extid:${'a'.repeat(64)}`;
const other = `extid:${'b'.repeat(64)}`;
const snapshot = (xp) => ({ xp });
const item = (xp, revision, userId = owner) => ({ gameId, userId, revision, data: snapshot(xp) });
const missing = { status: 'missing' };
const loaded = (...args) => ({ status: 'ok', item: item(...args) });
function deferred() {
  let resolve;
  const promise = new Promise((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function setup(t, overrides = {}) {
  const values = new Map();
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const make = (options = {}) => {
    const waiting = new Map();
    const sync = createProgressSync(gameId, {
      storage,
      saveDelay: 0,
      retryDelays: [],
      load: async () => missing,
      save: async () => assert.fail('Unexpected save'),
      ...overrides,
      ...options,
      onChange(view) {
        waiting.get(view.status)?.resolve(view);
        waiting.delete(view.status);
      },
    });
    t.after(sync.dispose);
    return {
      sync,
      until(status) {
        if (sync.view()?.status === status) return Promise.resolve(sync.view());
        const notification = deferred();
        waiting.set(status, notification);
        return notification.promise;
      },
    };
  };
  return { ...make(), make, storage, values };
}

test('guest progress stays separate from two verified owners and never queues a cloud write', async (t) => {
  const { sync, make } = setup(t);
  await sync.setSession(null);
  assert.equal(sync.saveLocal(snapshot(11)), true);
  assert.equal(sync.view().pending, false);
  await sync.setSession(owner);
  assert.equal(sync.view().data.xp, 0);
  sync.setOnline(false);
  sync.saveLocal(snapshot(22));
  await sync.setSession(other);
  assert.equal(sync.view().data.xp, 0);
  sync.saveLocal(snapshot(33));
  const { sync: reopened } = make();
  reopened.setOnline(false);
  await reopened.setSession(owner);
  assert.equal(reopened.view().data.xp, 22);
  await reopened.setSession(other);
  assert.equal(reopened.view().data.xp, 33);
  await reopened.setSession(null);
  assert.equal(reopened.view().data.xp, 11);
  await reopened.setSession('guest');
  assert.equal(reopened.view().status, 'storage-error');
});

test('offline edits survive refresh and resume against their last acknowledged revision', async (t) => {
  const writes = [];
  const { sync, make } = setup(t, {
    load: async () => loaded(10, 4),
    save: async (id, data, revision, options) => {
      writes.push([id, data.xp, revision, options.userId]);
      return { status: 'saved', item: item(data.xp, revision + 1) };
    },
  });
  await sync.setSession(owner);
  sync.setOnline(false);
  sync.saveLocal(snapshot(20));
  sync.dispose();
  const restored = make();
  restored.sync.setOnline(false);
  await restored.sync.setSession(owner);
  assert.equal(restored.sync.view().pending, true);
  assert.equal(restored.sync.view().data.xp, 20);
  assert.deepEqual(writes, []);
  await restored.sync.setOnline(true);
  await restored.until('saved');
  assert.deepEqual(writes, [[gameId, 20, 4, owner]]);
  assert.equal(restored.sync.view().pending, false);
});

test('a newer local edit survives acknowledgement of an in-flight save', async (t) => {
  const first = deferred();
  const writes = [];
  const { sync, until } = setup(t, {
    save: async (_id, data, revision) => {
      writes.push([data.xp, revision]);
      if (revision === 0) return first.promise;
      return { status: 'saved', item: item(data.xp, revision + 1) };
    },
  });
  await sync.setSession(owner);
  sync.saveLocal(snapshot(1));
  await until('syncing');
  sync.saveLocal(snapshot(2));
  first.resolve({ status: 'saved', item: item(1, 1) });
  await until('saved');
  assert.deepEqual(writes, [
    [1, 0],
    [2, 1],
  ]);
  assert.equal(sync.view().data.xp, 2);
});

test('conflicts require a current explicit choice even when the write response omits cloud data', async (t) => {
  for (const choice of ['cloud', 'local']) {
    let remote = loaded(5, 1);
    const writes = [];
    const { sync, until } = setup(t, {
      load: async () => remote,
      save: async (_id, data, revision) => {
        writes.push([data.xp, revision]);
        if (revision === 1) {
          remote = loaded(15, 2);
          return { status: 'conflict' };
        }
        return { status: 'saved', item: item(data.xp, 3) };
      },
    });
    await sync.setSession(owner);
    sync.saveLocal(snapshot(10));
    const { conflict } = await until('conflict');
    assert.equal(conflict.data.xp, 15);
    assert.deepEqual(writes, [[10, 1]]);
    assert.equal(sync.resolveConflict(choice, conflict.id + 1), false);
    assert.equal(sync.saveLocal(snapshot(99)), false);
    assert.equal(sync.resolveConflict(choice, conflict.id), true);
    await until('saved');
    assert.equal(sync.view().data.xp, choice === 'cloud' ? 15 : 10);
    assert.deepEqual(
      writes,
      choice === 'cloud'
        ? [[10, 1]]
        : [
            [10, 1],
            [10, 2],
          ],
    );
  }
});

test('transient failure rechecks the revision and recognizes a save whose response was lost', async (t) => {
  let remote = missing;
  let writes = 0;
  const { sync, until } = setup(t, {
    retryDelays: [0],
    load: async () => remote,
    save: async (_id, data) => {
      writes++;
      remote = loaded(data.xp, 1);
      return { status: 'unavailable' };
    },
  });
  await sync.setSession(owner);
  sync.saveLocal(snapshot(12));
  await until('saved');
  assert.equal(writes, 1);
  assert.equal(sync.view().pending, false);
});

test('authentication failures retain pending changes until the caller reconnects the owner', async (t) => {
  let writes = 0;
  const { sync, until } = setup(t, {
    retryDelays: [0],
    save: async () => {
      if (++writes === 1) return { status: 'unauthenticated' };
      return { status: 'saved', item: item(7, 1) };
    },
  });
  await sync.setSession(owner);
  sync.saveLocal(snapshot(7));
  await until('reauth');
  assert.equal(sync.view().pending, true);
  assert.equal(writes, 1);
  sync.setOnline(false);
  await sync.setOnline(true);
  await sync.retry();
  assert.equal(sync.view().status, 'reauth');
  assert.equal(writes, 1);
  await sync.setSession(owner);
  await until('saved');
  assert.equal(writes, 2);
});

test('reset queues a revisioned default snapshot and survives refresh before saving', async (t) => {
  const { sync, make } = setup(t, { load: async () => loaded(30, 2) });
  await sync.setSession(owner);
  sync.setOnline(false);
  assert.equal(sync.reset(), true);
  sync.dispose();
  const restored = make({
    save: async (_id, data, revision) => {
      assert.equal(data.xp, 0);
      assert.equal(revision, 2);
      return { status: 'saved', item: item(0, 3) };
    },
  });
  await restored.sync.setSession(owner);
  await restored.until('saved');
  assert.equal(restored.sync.view().data.xp, 0);
});

test('an account switch aborts requests and ignores responses even if the transport finishes later', async (t) => {
  const late = deferred();
  let signal;
  const { sync, until } = setup(t, {
    save: async (_id, _data, _revision, options) => {
      signal = options.signal;
      return late.promise;
    },
  });
  await sync.setSession(owner);
  sync.saveLocal(snapshot(40));
  await until('syncing');
  await sync.setSession(other);
  assert.equal(signal.aborted, true);
  late.resolve({ status: 'saved', item: item(40, 1) });
  await new Promise(setImmediate);
  assert.equal(sync.view().userId, other);
  assert.equal(sync.view().data.xp, 0);
  assert.equal(sync.view().pending, false);
  sync.setOnline(false);
  await sync.setSession(owner);
  assert.equal(sync.view().pending, true);
  assert.equal(sync.view().data.xp, 40);
});

test('a stale tab acknowledgement cannot overwrite another tab’s locally saved edits', async (t) => {
  const late = deferred();
  const { sync, until, make } = setup(t, { save: async () => late.promise });
  await sync.setSession(owner);
  sync.saveLocal(snapshot(10));
  await until('syncing');
  const second = make();
  second.sync.setOnline(false);
  await second.sync.setSession(owner);
  second.sync.saveLocal(snapshot(20));
  late.resolve({ status: 'saved', item: item(10, 1) });
  await until('local-conflict');
  sync.setOnline(false);
  await sync.retry();
  assert.equal(sync.view().data.xp, 20);
  assert.equal(sync.view().pending, true);
});

test('corrupt local data stays intact and failed persistence cannot schedule a cloud write', async (t) => {
  const { sync, values, make } = setup(t);
  await sync.setSession(owner);
  const [key] = values.keys();
  values.set(key, '{broken');
  await sync.setSession(owner);
  assert.equal(sync.view().status, 'storage-error');
  assert.equal(sync.reset(), false);
  assert.equal(values.get(key), '{broken');
  const { sync: blocked } = make({
    storage: {
      getItem: () => null,
      setItem: () => {
        throw new Error('Quota exhausted');
      },
    },
  });
  blocked.setOnline(false);
  await blocked.setSession(owner);
  assert.equal(blocked.saveLocal(snapshot(5)), false);
  assert.equal(blocked.view().status, 'unsaved');
  assert.equal(blocked.view().data.xp, 5);
});

for (const [label, remoteXp] of [
  ['different', 50],
  ['identical', 80],
]) {
  test(`an older cloud revision with ${label} data is retried, then left to the learner`, async (t) => {
    let reads = 0;
    const { sync, until, values } = setup(t, {
      retryDelays: [0, 0],
      load: async () => {
        reads += 1;
        return loaded(remoteXp, 4);
      },
    });
    const key = `llb1:progress:v1:word-quest:${owner}`;
    values.set(key, JSON.stringify({ data: snapshot(80), revision: 5, pending: false }));
    void sync.setSession(owner);
    const view = await until('conflict');
    assert.equal(reads, 3);
    assert.equal(view.data.xp, 80);
    assert.equal(JSON.parse(values.get(key)).revision, 5);
  });
}

test('a stale read followed by a current one keeps the acknowledged save', async (t) => {
  const reads = [loaded(50, 4), loaded(80, 5)];
  const { sync, until, values } = setup(t, { retryDelays: [0], load: async () => reads.shift() });
  const key = `llb1:progress:v1:word-quest:${owner}`;
  values.set(key, JSON.stringify({ data: snapshot(80), revision: 5, pending: false }));
  void sync.setSession(owner);
  const view = await until('saved');
  assert.equal(view.data.xp, 80);
  assert.equal(reads.length, 0);
});

const guestKey = 'llb1:progress:v1:word-quest:guest';
function fakeStorage(values, overrides = {}) {
  return {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: (key) => values.delete(key),
    ...overrides,
  };
}

test('starting over keeps a copy of the unreadable record, and a repeated click does nothing', async (t) => {
  const values = new Map([[guestKey, '{oops']]);
  const { sync } = setup(t, { storage: fakeStorage(values) });
  await sync.setSession(null);
  assert.equal(sync.view().status, 'storage-error');
  assert.equal(sync.view().data, null);
  assert.equal(sync.saveLocal(snapshot(1)), false);
  assert.equal(values.get(guestKey), '{oops');

  sync.startOver();
  assert.equal(values.get(`${guestKey}:damaged`), '{oops');
  assert.equal(sync.view().status, 'local');
  assert.equal(sync.saveLocal(snapshot(7)), true);
  sync.startOver();
  assert.equal(sync.view().status, 'local');
  assert.equal(sync.view().data.xp, 7);
});

test('a repeated start over waits for the account instead of playing without saving', async (t) => {
  const key = `llb1:progress:v1:word-quest:${owner}`;
  const values = new Map([[key, '{oops']]);
  const response = deferred();
  const { sync, until } = setup(t, {
    storage: fakeStorage(values),
    load: () => response.promise,
  });
  await sync.setSession(owner);
  void sync.startOver();
  void sync.startOver();
  assert.equal(sync.view().status, 'checking');
  response.resolve(loaded(80, 5));
  const view = await until('saved');
  assert.equal(view.data.xp, 80);
  assert.equal(view.conflict, null);
});

test('a record that becomes readable again is not set aside by starting over', async (t) => {
  const good = JSON.stringify({ data: snapshot(9), revision: null, pending: false });
  const values = new Map([[guestKey, good]]);
  let blocked = true;
  const { sync } = setup(t, {
    storage: fakeStorage(values, {
      getItem(key) {
        if (blocked) throw new Error('blocked');
        return values.get(key) ?? null;
      },
    }),
  });
  await sync.setSession(null);
  blocked = false;
  sync.startOver();
  assert.equal(sync.view().data.xp, 9);
  assert.equal(values.has(`${guestKey}:damaged`), false);
});

for (const [label, broken, readLegacy] of [
  ['blocked storage', { getItem: () => assert.fail('blocked') }],
  [
    'full storage with old progress to convert',
    { setItem: () => assert.fail('full') },
    () => ({ data: snapshot(3), revision: null, pending: false }),
  ],
])
  test(`${label} lets one owner continue without saving, across reconnects`, async (t) => {
    const { sync } = setup(t, { storage: fakeStorage(new Map(), broken), readLegacy });
    await sync.setSession(null);
    assert.equal(sync.view().status, 'storage-error');
    sync.startOver();
    assert.equal(sync.view().status, 'unsaved');
    assert.equal(sync.saveLocal(snapshot(5)), false);
    await sync.setSession(null);
    assert.equal(sync.view().status, 'unsaved');
    assert.equal(sync.view().data.xp, 5);
    // Another owner in the same tab must not inherit those answers.
    sync.setOnline(false);
    await sync.setSession(owner);
    assert.notEqual(sync.view().data?.xp, 5);
  });

function fillableStorage(values) {
  const state = { full: false, blocked: false };
  const storage = fakeStorage(values, {
    getItem(key) {
      if (state.blocked) throw new Error('blocked');
      return values.get(key) ?? null;
    },
    setItem(key, value) {
      if (state.full) throw new Error('full');
      values.set(key, value);
    },
  });
  return { state, storage };
}

test('storage filling up keeps the account snapshot in memory and uploads it once there is room', async (t) => {
  const key = `llb1:progress:v1:word-quest:${owner}`;
  const values = new Map([
    [key, JSON.stringify({ data: snapshot(10), revision: 1, pending: false })],
  ]);
  const { state, storage } = fillableStorage(values);
  const writes = [];
  const { sync, until } = setup(t, {
    storage,
    load: async () => loaded(10, 1),
    save: async (_gameId, data, revision) => {
      writes.push([data.xp, revision]);
      return { status: 'saved', item: item(data.xp, revision + 1) };
    },
  });
  await sync.setSession(owner);
  state.full = true;
  assert.equal(sync.saveLocal(snapshot(20)), false);
  assert.equal(sync.view().status, 'unsaved');
  // Reconnecting keeps the newer snapshot, although the older one is still readable.
  await sync.setSession(owner);
  assert.equal(sync.view().status, 'unsaved');
  assert.equal(sync.view().data.xp, 20);
  assert.deepEqual(writes, []);

  state.full = false;
  assert.equal(sync.saveLocal(snapshot(30)), true);
  await until('saved');
  assert.deepEqual(writes, [[30, 1]]);
  assert.equal(JSON.parse(values.get(key)).data.xp, 30);
});

test('reconnecting stores the unsaved snapshot, or asks when another tab has stored its own', async (t) => {
  for (const [otherTab, choice, kept] of [
    [false, null, 2],
    [true, 'local', 2],
    [true, 'cloud', 9],
  ]) {
    const values = new Map();
    const { state, storage } = fillableStorage(values);
    const { sync } = setup(t, { storage });
    await sync.setSession(null);
    sync.saveLocal(snapshot(1));
    state.full = true;
    sync.saveLocal(snapshot(2));
    // Losing storage altogether for a while must not lose track of the stored copy.
    state.blocked = true;
    await sync.setSession(null);
    assert.equal(sync.view().status, 'unsaved');
    state.blocked = false;
    if (otherTab)
      values.set(guestKey, JSON.stringify({ data: snapshot(9), revision: null, pending: false }));
    state.full = false;
    await sync.setSession(null);
    if (choice) {
      const { status, conflict, data, atRisk } = sync.view();
      assert.deepEqual([status, conflict.source, atRisk], ['conflict', 'tab', true]);
      assert.deepEqual([data.xp, conflict.data.xp], [2, 9]);
      assert.equal(JSON.parse(values.get(guestKey)).data.xp, 9);
      // Nothing is stored before the choice, and reconnecting asks again.
      assert.equal(sync.saveLocal(snapshot(3)), false);
      await sync.setSession(null);
      assert.equal(sync.resolveConflict(choice, conflict.id), false);
      assert.equal(sync.resolveConflict(choice, sync.view().conflict.id), true);
    }
    assert.equal(sync.view().status, 'local');
    assert.equal(sync.view().atRisk, false);
    assert.equal(sync.view().data.xp, kept);
    assert.equal(JSON.parse(values.get(guestKey)).data.xp, kept);
  }
});

test('a damaged record that cannot be copied is never overwritten by later saves', async (t) => {
  const values = new Map([[guestKey, '{oops']]);
  const { state, storage } = fillableStorage(values);
  const { sync } = setup(t, { storage });
  state.full = true;
  await sync.setSession(null);
  sync.startOver();
  assert.equal(sync.view().status, 'unsaved');
  state.full = false;
  assert.equal(sync.saveLocal(snapshot(4)), false);
  assert.equal(values.get(guestKey), '{oops');
});

test('the other tab saving again during the choice asks about its latest progress', async (t) => {
  const values = new Map();
  const { state, storage } = fillableStorage(values);
  const { sync } = setup(t, { storage });
  const other = (xp) =>
    values.set(guestKey, JSON.stringify({ data: snapshot(xp), revision: null, pending: false }));
  await sync.setSession(null);
  sync.saveLocal(snapshot(1));
  state.full = true;
  sync.saveLocal(snapshot(2));
  state.full = false;
  other(9);
  // The next answer finds the other copy, without waiting for a reconnect.
  assert.equal(sync.saveLocal(snapshot(3)), false);
  assert.equal(sync.view().status, 'conflict');
  other(10);
  assert.equal(sync.resolveConflict('local', sync.view().conflict.id), false);
  assert.equal(sync.view().conflict.data.xp, 10);
  assert.equal(sync.resolveConflict('local', sync.view().conflict.id), true);
  assert.equal(JSON.parse(values.get(guestKey)).data.xp, 3);
});

test('answers given while storage was blocked are kept or offered once it can be read', async (t) => {
  for (const stored of [false, true]) {
    const values = new Map();
    if (stored)
      values.set(guestKey, JSON.stringify({ data: snapshot(9), revision: null, pending: false }));
    const { state, storage } = fillableStorage(values);
    const { sync } = setup(t, { storage });
    state.blocked = true;
    await sync.setSession(null);
    sync.startOver();
    sync.saveLocal(snapshot(2));
    state.blocked = false;
    await sync.setSession(null);
    assert.equal(sync.view().data.xp, 2);
    assert.equal(sync.view().status, stored ? 'conflict' : 'local');
    assert.equal(JSON.parse(values.get(guestKey)).data.xp, stored ? 9 : 2);
  }
});

test('answers kept over another tab’s are uploaded against its revision', async (t) => {
  const key = `llb1:progress:v1:word-quest:${owner}`;
  const values = new Map([
    [key, JSON.stringify({ data: snapshot(1), revision: 1, pending: false })],
  ]);
  const { state, storage } = fillableStorage(values);
  const writes = [];
  const { sync, until } = setup(t, {
    storage,
    load: async () => loaded(9, 2),
    save: async (_gameId, data, revision) => {
      writes.push([data.xp, revision]);
      return { status: 'saved', item: item(data.xp, revision + 1) };
    },
  });
  await sync.setSession(owner, { online: false });
  state.full = true;
  sync.saveLocal(snapshot(5));
  state.full = false;
  values.set(key, JSON.stringify({ data: snapshot(9), revision: 2, pending: false }));
  await sync.retry();
  void sync.setOnline(true);
  assert.equal(sync.view().status, 'conflict');
  sync.resolveConflict('local', sync.view().conflict.id);
  await until('saved');
  assert.deepEqual(writes, [[5, 2]]);
});

test('a slow account lets the learner play on, and still asks about different progress', async (t) => {
  const answer = deferred();
  const { sync, until } = setup(t, { patience: 5, load: () => answer.promise });
  void sync.setSession(owner);
  assert.equal(sync.view().status, 'checking');
  await until('retrying');
  assert.equal(sync.saveLocal(snapshot(5)), true);
  answer.resolve(loaded(9, 4));
  const { data, conflict } = await until('conflict');
  assert.deepEqual([data.xp, conflict.data.xp], [5, 9]);
});

test('a request that never ends counts as failed and is tried again', async (t) => {
  let loads = 0;
  const { sync, until } = setup(t, {
    requestLimit: 5,
    retryDelays: [0],
    load: () => (++loads === 1 ? new Promise(() => {}) : loaded(9, 4)),
  });
  void sync.setSession(owner);
  await until('saved');
  assert.equal(loads, 2);
  assert.equal(sync.view().data.xp, 9);
});

test('reconnecting does not take away progress that is already on the screen', async (t) => {
  const seen = [];
  const { sync } = setup(t, { load: async () => loaded(9, 4) });
  await sync.setSession(owner);
  const answer = sync.setSession(owner);
  seen.push(sync.view().status);
  await answer;
  assert.deepEqual(seen, ['retrying']);
  assert.equal(sync.view().status, 'saved');
});
