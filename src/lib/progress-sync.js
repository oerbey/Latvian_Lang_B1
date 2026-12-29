import { loadCloudProgress, saveCloudProgress } from './cloud-progress.js';
import { getProgressAdapter } from './progress/index.js';
import { openProgressStore } from './progress-store.js';

/** The learner may play on with the progress of this browser after waiting this long. */
const PATIENCE = 6000;
/** A request without an answer by now counts as failed, so that it is tried again. */
const REQUEST_LIMIT = 30000;

const authFailures = new Set(['reauth', 'unauthenticated', 'forbidden']);

function sameData(left, right) {
  const serialize = (data) =>
    JSON.stringify(data, (_key, value) =>
      value && typeof value === 'object' && !Array.isArray(value)
        ? Object.fromEntries(
            Object.keys(value)
              .sort()
              .map((key) => [key, value[key]]),
          )
        : value,
    );
  return serialize(left) === serialize(right);
}

/**
 * Synchronize one exercise. Call setSession with a verified owner (null for a guest)
 * and forward connectivity changes through setOnline. onChange receives detached views.
 */
export function createProgressSync(
  gameId,
  {
    storage,
    readLegacy,
    load = loadCloudProgress,
    save = saveCloudProgress,
    onChange = () => {},
    saveDelay = 750,
    retryDelays = [1000, 2000, 4000, 8000, 16000],
    patience = PATIENCE,
    requestLimit = REQUEST_LIMIT,
  } = {},
) {
  const adapter = getProgressAdapter(gameId);
  if (!adapter) throw new TypeError('Unsupported exercise');

  let scope;
  let run;
  let online = true;
  let conflictId = 0;

  function view() {
    if (!scope) return null;
    const { userId, record, status, conflict } = scope;
    return structuredClone({
      userId,
      status,
      data: record?.data ?? null,
      pending: record?.pending ?? false,
      conflict,
      // Answers only this tab holds although storage works, so waiting or retrying can save them.
      atRisk: status === 'unsaved' ? Boolean(scope.storable) : conflict?.source === 'tab',
    });
  }

  function publish(current, status) {
    current.status = status;
    // From now on the learner sees this progress, so later checks must not take it away.
    if (status !== 'checking' && current.record) current.shown = true;
    onChange(view());
  }

  function stop() {
    const previous = run;
    run = null;
    previous?.controller.abort();
    clearTimeout(previous?.timer);
    clearTimeout(previous?.patience);
  }

  function persist(current, record) {
    try {
      const problem = current.store.write(record);
      if (!problem) {
        current.record = record;
        return true;
      }
      stop();
      publish(current, problem);
    } catch {
      continueUnsaved(record, { storable: true });
    }
    return false;
  }

  function active(operation) {
    return run === operation;
  }

  function schedule(operation, work, delay) {
    if (!active(operation)) return;
    clearTimeout(operation.timer);
    operation.timer = setTimeout(() => {
      if (active(operation)) void work(operation);
    }, delay);
  }

  function failed(operation, status) {
    if (!active(operation)) return;
    const current = operation.scope;
    operation.ready = false;
    if (authFailures.has(status)) {
      current.needsAuth = true;
      publish(current, 'reauth');
    } else if (status === 'unavailable' && operation.retries < retryDelays.length) {
      const delay = retryDelays[operation.retries++];
      publish(current, 'retrying');
      schedule(operation, reconcile, delay);
    } else {
      publish(current, 'unavailable');
    }
  }

  /** Settle as unavailable when the network never answers. */
  function limited(request, signal) {
    let timer;
    signal.addEventListener('abort', () => clearTimeout(timer), { once: true });
    const limit = new Promise((resolve) => {
      timer = setTimeout(() => resolve({ status: 'unavailable' }), requestLimit);
    });
    return Promise.race([request, limit]).finally(() => clearTimeout(timer));
  }

  function cloudRecord(operation, item) {
    if (
      item?.userId !== operation.scope.userId ||
      item.gameId !== gameId ||
      !Number.isSafeInteger(item.revision) ||
      item.revision < 1 ||
      !item.data
    )
      throw new TypeError('Invalid cloud progress');
    return { data: adapter.normalize(item.data), revision: item.revision, pending: false };
  }

  function reconcileRecord(operation, remote) {
    const current = operation.scope;
    const local = current.record;
    const matches = sameData(local.data, remote.data);
    const behind =
      local.revision > 0 && remote.revision < local.revision && (remote.revision > 0 || matches);
    if (behind) {
      // Usually a stale read, so ask again before asking the learner which copy to keep.
      operation.ready = false;
      if (operation.retries < retryDelays.length) {
        publish(current, 'retrying');
        schedule(operation, reconcile, retryDelays[operation.retries++]);
      } else {
        current.conflict = { data: remote.data, revision: remote.revision, id: ++conflictId };
        publish(current, 'conflict');
      }
      return;
    }
    if (
      (local.pending || (remote.revision === 0 && local.revision > 0)) &&
      !matches &&
      local.revision !== remote.revision &&
      !(local.revision === null && remote.revision === 0)
    ) {
      current.conflict = { data: remote.data, revision: remote.revision, id: ++conflictId };
      operation.ready = false;
      publish(current, 'conflict');
      return;
    }

    const record =
      local.pending && !matches
        ? { ...local, revision: remote.revision }
        : matches
          ? { ...remote, data: local.data }
          : remote;
    if (!persist(current, record)) return;
    current.conflict = null;
    operation.ready = true;
    publish(current, record.pending ? 'pending' : remote.revision ? 'saved' : 'ready');
    if (record.pending) schedule(operation, flush, saveDelay);
    else operation.retries = 0;
  }

  async function reconcile(operation) {
    if (!active(operation)) return;
    operation.ready = false;
    const current = operation.scope;
    if (current.shown) publish(current, current.record.pending ? 'syncing' : 'retrying');
    else {
      publish(current, 'checking');
      // A slow answer is still compared with whatever the learner does in the meantime.
      operation.patience = setTimeout(() => {
        if (active(operation) && !current.shown) publish(current, 'retrying');
      }, patience);
    }
    if (!active(operation)) return;
    try {
      const response = await limited(load(gameId, operation.options), operation.controller.signal);
      clearTimeout(operation.patience);
      if (!active(operation)) return;
      if (response.status === 'missing') {
        reconcileRecord(operation, { data: adapter.createDefault(), revision: 0, pending: false });
      } else if (response.status === 'ok') {
        reconcileRecord(operation, cloudRecord(operation, response.item));
      } else failed(operation, response.status);
    } catch {
      failed(operation, 'unavailable');
    }
  }

  async function flush(operation) {
    const current = operation.scope;
    const record = current.record;
    if (!operation.ready || operation.saving || !record.pending) return;
    try {
      if (!current.store.isCurrent()) {
        stop();
        publish(current, 'local-conflict');
        return;
      }
    } catch {
      continueUnsaved(record, { storable: true });
      return;
    }
    operation.saving = true;
    publish(current, 'syncing');
    if (!active(operation)) return;
    let response;
    try {
      response = await limited(
        save(gameId, record.data, record.revision, operation.options),
        operation.controller.signal,
      );
    } catch {
      response = { status: 'unavailable' };
    }
    if (!active(operation)) return;
    operation.saving = false;
    if (response.status === 'saved') {
      let acknowledged;
      try {
        acknowledged = cloudRecord(operation, response.item);
        if (
          acknowledged.revision !== record.revision + 1 ||
          !sameData(acknowledged.data, record.data)
        )
          throw new TypeError('Invalid save acknowledgement');
      } catch {
        failed(operation, 'unavailable');
        return;
      }
      const latest = current.record;
      const next = { ...latest, revision: acknowledged.revision, pending: latest !== record };
      if (!persist(current, next)) return;
      operation.retries = 0;
      publish(current, next.pending ? 'pending' : 'saved');
      if (next.pending) schedule(operation, flush, saveDelay);
    } else if (response.status === 'conflict') {
      // A conditional write conflict may omit the current record. Read it before offering a choice.
      if (!response.item) await reconcile(operation);
      else {
        try {
          reconcileRecord(operation, cloudRecord(operation, response.item));
        } catch {
          failed(operation, 'unavailable');
        }
      }
    } else failed(operation, response.status);
  }

  function resume() {
    stop();
    // The learner has to choose between two tabs before anything is stored or uploaded.
    if (scope?.conflict?.source === 'tab') return;
    if (!scope?.record || ['local-conflict', 'storage-error', 'unsaved'].includes(scope.status))
      return;
    if (scope.userId === null || !online) {
      publish(scope, scope.userId === null ? 'local' : 'offline');
      return;
    }
    if (scope.needsAuth) {
      publish(scope, 'reauth');
      return;
    }
    const controller = new AbortController();
    run = {
      scope,
      controller,
      ready: false,
      saving: false,
      retries: 0,
      options: { userId: scope.userId, signal: controller.signal },
    };
    return reconcile(run);
  }

  function setSession(userId, { online: connected = online } = {}) {
    stop();
    const unsaved =
      scope?.userId === userId && (scope.status === 'unsaved' || scope.conflict?.source === 'tab')
        ? scope
        : null;
    online = connected;
    // Reconnecting the same owner must not take away a screen that is already in use.
    const shown = scope?.userId === userId && Boolean(scope.shown);
    scope = { userId, record: null, conflict: null, status: 'checking', shown };
    try {
      scope.store = openProgressStore(
        gameId,
        userId,
        storage ?? globalThis.localStorage,
        adapter,
        readLegacy,
      );
      scope.record = scope.store.read();
      if (unsaved && !sameData(unsaved.record.data, scope.record.data)) {
        // The stored copy is older than what is in memory, unless another tab has replaced it.
        const outdated = unsaved.storable && !unsaved.conflict && unsaved.store.isCurrent();
        const untouched = sameData(unsaved.record.data, adapter.createDefault());
        if (scope.store.isEmpty() || outdated) {
          scope.store.write(unsaved.record);
          scope.record = unsaved.record;
        } else if (!untouched) {
          askAboutTabs(unsaved.record);
          return;
        }
      }
    } catch {
      // Reconnecting must not interrupt an owner who is playing without saving.
      if (unsaved) {
        // Its store still knows which stored copy this progress was based on.
        scope.store = unsaved.store;
        continueUnsaved(unsaved.record, unsaved);
      } else publish(scope, 'storage-error');
      return;
    }
    return resume();
  }

  /** Another tab stored different progress while this one could not save. */
  function askAboutTabs(record) {
    const { data, revision } = scope.record;
    scope.stored = scope.record;
    scope.record = record;
    scope.storable = true;
    scope.conflict = { data, revision, id: ++conflictId, source: 'tab' };
    publish(scope, 'conflict');
  }

  function resolveTabs(choice) {
    const current = scope;
    try {
      if (!current.store.isCurrent()) {
        // The other tab has moved on, so ask again about its latest progress.
        void setSession(current.userId);
        return false;
      }
    } catch {
      continueUnsaved(current.record, { storable: true });
      return false;
    }
    const { stored } = current;
    if (choice === 'cloud') current.record = stored;
    else {
      const next = {
        data: current.record.data,
        revision: stored.revision,
        pending: current.userId !== null,
      };
      if (!persist(current, next)) return false;
    }
    current.conflict = null;
    void resume();
    return true;
  }

  function saveLocal(data) {
    const current = scope;
    if (
      !current?.record ||
      current.conflict ||
      ['local-conflict', 'storage-error'].includes(current.status)
    )
      return false;
    const next = {
      ...current.record,
      data: adapter.normalize(data),
      pending: current.userId !== null,
    };
    if (current.status === 'unsaved' && !current.storable) {
      continueUnsaved(next);
      return false;
    }
    if (current.status === 'unsaved' && isReplaced(current)) {
      current.record = next;
      void setSession(current.userId);
      return false;
    }
    if (!persist(current, next)) return false;
    if (current.status === 'unsaved') {
      // There is room again. Announce this snapshot before syncing, so it is not redrawn.
      publish(current, 'pending');
      void resume();
      return true;
    }
    if (run?.ready) {
      const operation = run;
      publish(current, 'pending');
      schedule(operation, flush, saveDelay);
    } else onChange(view());
    return true;
  }

  function isReplaced({ store }) {
    try {
      return !store.isCurrent();
    } catch {
      return false;
    }
  }

  function resolveConflict(choice, id) {
    if (scope?.conflict?.source === 'tab')
      return scope.conflict.id === id && ['local', 'cloud'].includes(choice)
        ? resolveTabs(choice)
        : false;
    if (
      !run ||
      !scope.conflict ||
      scope.conflict.id !== id ||
      scope.status !== 'conflict' ||
      !['local', 'cloud'].includes(choice)
    )
      return false;
    const operation = run;
    const current = scope;
    const { data, revision } = current.conflict;
    const next = { data: choice === 'cloud' ? data : current.record.data, revision };
    if (!persist(current, { ...next, pending: choice === 'local' })) return false;
    current.conflict = null;
    operation.ready = true;
    operation.retries = 0;
    publish(current, choice === 'local' ? 'pending' : revision ? 'saved' : 'ready');
    if (choice === 'local') schedule(operation, flush, saveDelay);
    return true;
  }

  /**
   * Explicit choice for a record that cannot be read. A readable copy is kept aside; if storage
   * still refuses a fresh record, play continues in memory under the 'unsaved' status.
   */
  function startOver() {
    // A repeated click arrives after the first one has already recovered the session.
    if (!scope || scope.record || scope.status !== 'storage-error') return;
    // Read once more first, so a record that has become readable is never set aside.
    let pending = setSession(scope.userId);
    if (scope.record) return pending;
    try {
      scope.store?.quarantine();
    } catch {
      // Blocked or full storage is handled below.
    }
    pending = setSession(scope.userId);
    if (!scope.record)
      continueUnsaved({ data: adapter.createDefault(), revision: null, pending: false });
    return pending;
  }

  /**
   * Keep playing in memory. A storable record came from readable storage that is now full or
   * blocked, so later saves try again; otherwise an unreadable record is still there to protect.
   */
  function continueUnsaved(record, { storable = false } = {}) {
    stop();
    scope.record = record;
    scope.storable = storable;
    scope.conflict = null;
    publish(scope, 'unsaved');
  }

  return {
    view,
    setSession,
    startOver,
    saveLocal,
    resolveConflict,
    reset: () => saveLocal(adapter.createDefault()),
    retry: () =>
      scope &&
      (['local-conflict', 'storage-error', 'unsaved'].includes(scope.status)
        ? setSession(scope.userId)
        : resume()),
    setOnline(value) {
      if (online === value) return;
      online = value;
      return resume();
    },
    dispose() {
      stop();
      scope = null;
    },
  };
}
