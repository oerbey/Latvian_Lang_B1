/* eslint-env node */
const test = require('node:test');
const assert = require('node:assert/strict');
const { HttpResponse } = require('@azure/functions');
const { getProgressHandler } = require('../src/functions/getProgress');
const { saveProgressHandler } = require('../src/functions/saveProgress');
const { getProgressSummaryHandler } = require('../src/functions/getProgressSummary');
const { getProgressDefinitions } = require('../src/lib/progress-definitions');
const { validateSaveRequest, MAX_PROGRESS_BYTES } = require('../src/lib/progress-validation');
const { createProgressContainer } = require('./helpers/progress-container.cjs');
const { identity } = require('./helpers/external-identity.cjs');
const matchingFixture = require('../../test/fixtures/progress/darbibas-vards.json');
const questFixture = require('../../test/fixtures/progress/word-quest.json');
let learner;
let other;
let definitions;

test.before(async () => {
  learner = await identity();
  other = await identity('55555555-5555-4555-8555-555555555555');
  definitions = await getProgressDefinitions();
});

function request({
  gameId = 'darbibas-vards',
  data = matchingFixture,
  expectedRevision = 0,
  principal = learner,
  extra = {},
} = {}) {
  return {
    headers: new Headers({ 'X-Latvian-Authorization': `Bearer ${principal.token}` }),
    query: new URLSearchParams({ gameId, userId: other.userId }),
    json: async () => ({ gameId, data, expectedRevision, ...extra }),
  };
}

function dependencies(container) {
  return { ...learner.dependencies, getContainer: () => container };
}

test('matching progress saves and restores independently for two games and two verified owners', async () => {
  const container = createProgressContainer();
  const deps = dependencies(container);
  for (const options of [
    { extra: { userId: other.userId, identityProvider: 'forged', ownershipSchemaVersion: 99 } },
    { gameId: 'word-quest', data: questFixture },
    { principal: other, data: { ...matchingFixture, currentBoard: null } },
  ])
    assert.equal((await saveProgressHandler(request(options), deps)).status, 200);
  assert.equal(container.records.size, 3);
  const matching = await getProgressHandler(request(), deps);
  assert.deepEqual(matching.jsonBody.data, matchingFixture);
  assert.equal(matching.jsonBody.userId, learner.userId);
  assert.equal(matching.jsonBody.gameId, 'darbibas-vards');
  assert.equal(matching.jsonBody.revision, 1);
  assert.equal(matching.jsonBody._etag, undefined);
  assert.equal(matching.jsonBody.identityProvider, undefined);
  const record = container.records.get(`${learner.userId}:${learner.userId}:darbibas-vards`);
  assert.equal(record.ownershipSchemaVersion, 2);
  assert.equal(record.identityProvider, 'external-id');
  assert.deepEqual(
    (await getProgressHandler(request({ gameId: 'word-quest' }), deps)).jsonBody.data,
    questFixture,
  );
  assert.equal(
    (await getProgressHandler(request({ principal: other }), deps)).jsonBody.data.currentBoard,
    null,
  );
  assert.equal(
    await new HttpResponse(
      await getProgressHandler(request({ gameId: 'word-quest', principal: other }), deps),
    ).json(),
    null,
  );
  for (const call of container.calls.filter(({ operation }) => operation === 'item')) {
    assert.ok(call.id.startsWith(`${call.partitionKey}:`));
  }
});

test('unsupported games and malformed matching snapshots are rejected before storage', async () => {
  const deps = {
    ...learner.dependencies,
    getContainer: () => assert.fail('Invalid requests must not access Cosmos'),
  };
  for (const gameId of ['other', 'not-an-exercise', '__proto__', '../word-quest']) {
    assert.equal((await getProgressHandler(request({ gameId }), deps)).status, 400);
    assert.equal((await saveProgressHandler(request({ gameId }), deps)).status, 400);
  }
  for (const data of [
    {},
    null,
    [],
    questFixture,
    { ...matchingFixture, schemaVersion: 2 },
    { ...matchingFixture, settings: { ...matchingFixture.settings, boardSize: 99 } },
    { ...matchingFixture, stats: { word: { correct: -1, incorrect: 0, lastSeen: 0 } } },
    { ...matchingFixture, currentBoard: { itemIds: ['a'], matchedIds: ['b'], wrong: 0 } },
    { ...matchingFixture, padding: 'ā'.repeat(256 * 1024) },
  ])
    assert.equal((await saveProgressHandler(request({ data }), deps)).status, 400);
  for (const expectedRevision of [undefined, -1, 0.5, '1']) {
    const body = { gameId: 'darbibas-vards', data: matchingFixture, expectedRevision };
    assert.match((await validateSaveRequest(body)).error, /expectedRevision/);
  }
});

test('Word Quest retains its existing optional fields, schema handling and size limit', async () => {
  assert.equal(MAX_PROGRESS_BYTES, definitions.getAdapter('word-quest').maxBytes);
  const container = createProgressContainer();
  const data = { xp: 12, schemaVersion: 0, extension: { keep: true } };
  const saved = await saveProgressHandler(
    request({ gameId: 'word-quest', data }),
    dependencies(container),
  );
  assert.equal(saved.status, 200);
  assert.deepEqual(saved.jsonBody.item.data, data);
  assert.deepEqual(
    (await getProgressHandler(request({ gameId: 'word-quest' }), dependencies(container))).jsonBody
      .data,
    data,
  );
  const summary = await getProgressSummaryHandler(request(), dependencies(container));
  const quest = summary.jsonBody.exercises.find(({ gameId }) => gameId === 'word-quest');
  assert.equal(quest.status, 'saved');
  assert.equal(quest.summary.xp, 12);
  assert.equal(quest.summary.attempts, null);
  assert.equal(
    (
      await validateSaveRequest({
        gameId: 'word-quest',
        data: { xp: 1, padding: 'x'.repeat(MAX_PROGRESS_BYTES) },
        expectedRevision: 0,
      })
    ).error.includes('exceeds'),
    true,
  );
});

test('ETag races return conflicts without losing or overwriting a newer exercise snapshot', async () => {
  const container = createProgressContainer();
  const deps = dependencies(container);
  assert.equal((await saveProgressHandler(request(), deps)).status, 200);
  const item = container.item.bind(container);
  let readers = 0;
  let release;
  const ready = new Promise((resolve) => {
    release = resolve;
  });
  container.item = (...args) => {
    const document = item(...args);
    return {
      ...document,
      read: async () => {
        const result = await document.read();
        if (++readers === 2) release();
        await ready;
        return result;
      },
    };
  };
  const results = await Promise.all([
    saveProgressHandler(request({ expectedRevision: 1 }), deps),
    saveProgressHandler(
      request({ expectedRevision: 1, data: { ...matchingFixture, currentBoard: null } }),
      deps,
    ),
  ]);
  assert.deepEqual(results.map(({ status }) => status).sort(), [200, 409]);
  assert.equal([...container.records.values()][0].revision, 2);
  const updates = container.calls.filter(({ operation }) => operation === 'replace');
  assert.equal(updates.length, 2);
  assert.ok(updates.every(({ options }) => options.accessCondition.type === 'IfMatch'));
});

test('summaries use only the verified partition, derive metrics and omit raw learning/ownership metadata', async () => {
  const container = createProgressContainer();
  const deps = dependencies(container);
  const ids = definitions.contexts['darbibas-vards'].itemIds;
  const data = {
    ...matchingFixture,
    stats: {
      [ids[0]]: { correct: 3, incorrect: 1, lastSeen: 1794650400000 },
      [ids[1]]: { correct: 0, incorrect: 2, lastSeen: 1794650460000 },
    },
    summary: { attempts: 99999, accuracy: 100 },
  };
  await saveProgressHandler(request({ data }), deps);
  await saveProgressHandler(request({ gameId: 'word-quest', data: questFixture }), deps);
  await saveProgressHandler(
    request({ principal: other, gameId: 'word-quest', data: { ...questFixture, xp: 98765 } }),
    deps,
  );
  const response = await getProgressSummaryHandler(request(), deps);
  assert.equal(response.status, 200);
  assert.equal(response.headers['Cache-Control'], 'no-store');
  const payload = await new HttpResponse(response).json();
  assert.equal(payload.userId, learner.userId);
  assert.equal(payload.exercises.length, definitions.exercises.length);
  const verbs = payload.exercises.find(({ gameId }) => gameId === 'darbibas-vards');
  assert.deepEqual(verbs, {
    gameId: 'darbibas-vards',
    tracking: 'cloud',
    status: 'saved',
    summary: {
      attempts: 6,
      correct: 3,
      accuracy: 50,
      lastPlayedAt: '2026-11-14T10:01:00.000Z',
      wordsPractised: 2,
      coverage: { practised: 2, total: ids.length },
    },
  });
  const quest = payload.exercises.find(({ gameId }) => gameId === 'word-quest');
  assert.equal(quest.summary.xp, 125);
  assert.deepEqual(quest.summary.completion, { completed: 3, total: 49 });
  assert.equal(quest.summary.lastPlayedAt, null);
  const otherSummary = await getProgressSummaryHandler(request({ principal: other }), deps);
  assert.equal(otherSummary.jsonBody.userId, other.userId);
  assert.equal(
    otherSummary.jsonBody.exercises.find(({ gameId }) => gameId === 'word-quest').summary.xp,
    98765,
  );
  assert.equal(
    otherSummary.jsonBody.exercises.find(({ gameId }) => gameId === 'darbibas-vards').status,
    'not-started',
  );
  assert.ok(
    payload.exercises
      .filter(({ gameId }) => !definitions.gameIds.includes(gameId))
      .every(({ status, summary }) => status === 'not-connected' && summary === null),
  );
  const query = container.calls.find(({ operation }) => operation === 'query');
  assert.equal(query.options.partitionKey, learner.userId);
  assert.equal(query.options.maxItemCount, definitions.gameIds.length);
  assert.deepEqual(query.spec.parameters, [
    { name: '@userId', value: learner.userId },
    { name: '@gameIds', value: definitions.gameIds },
  ]);
  assert.match(query.spec.query, /c\.userId = @userId/);
  assert.match(query.spec.query, /c\.id = CONCAT/);
  for (const privateField of [
    'stats',
    'currentBoard',
    'worlds',
    'identityProvider',
    'ownershipSchemaVersion',
    '_etag',
    other.userId,
    '98765',
  ]) {
    assert.equal(JSON.stringify(payload).includes(privateField), false, privateField);
  }
});

test('V2 progress round-trips independently and summarizes only learner metrics', async () => {
  const gameId = 'darbibas-vardi-v2';
  const adapter = definitions.getAdapter(gameId);
  const deps = dependencies(createProgressContainer());
  const data = adapter.createDefault();
  data.records['būt'] = { box: 4, dueAt: 1000, seen: 4, correct: 4, wrong: 0 };
  data.xp = 60;
  data.bestStreak = 4;
  data.lastAnswerISO = '2026-11-20T08:00:00.000Z';
  data.checkpoint = {
    queue: ['iet'],
    retried: [],
    review: {},
    answered: 0,
    correct: 0,
    streak: 0,
    bestStreak: 0,
    xp: 0,
  };
  assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
  assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  const freshDevice = await getProgressSummaryHandler(request(), deps);
  const result = freshDevice.jsonBody.exercises.find((entry) => entry.gameId === gameId);
  assert.equal(result.status, 'saved');
  assert.deepEqual(result.summary, {
    attempts: 4,
    correct: 4,
    accuracy: 100,
    lastPlayedAt: data.lastAnswerISO,
    mastery: { mastered: 1, total: definitions.contexts[gameId].itemIds.length },
    xp: 60,
    bestStreak: 4,
  });
  const otherAccount = await getProgressSummaryHandler(request({ principal: other }), deps);
  assert.equal(
    otherAccount.jsonBody.exercises.find((entry) => entry.gameId === gameId).status,
    'not-started',
  );
});

test('Form Factory v3 saves the selected deck and derives mastery for current forms', async () => {
  const gameId = 'form-factory-v3';
  const adapter = definitions.getAdapter(gameId);
  const deps = dependencies(createProgressContainer());
  const data = adapter.createDefault();
  data.deckId = 'core';
  data.records['ff-001'] = { box: 4, dueAt: 1000, seen: 4, correct: 4, wrong: 0 };
  data.records.retired = { box: 4, dueAt: 1000, seen: 5, correct: 4, wrong: 1 };
  data.xp = 80;
  data.checkpoint = {
    queue: ['ff-002'],
    retried: [],
    review: {},
    answered: 0,
    correct: 0,
    streak: 0,
    bestStreak: 0,
    xp: 0,
  };
  assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
  assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  const result = await getProgressSummaryHandler(request(), deps);
  const summary = result.jsonBody.exercises.find((entry) => entry.gameId === gameId).summary;
  assert.equal(summary.attempts, 9);
  assert.equal(summary.xp, 80);
  assert.deepEqual(summary.mastery, {
    mastered: 1,
    total: definitions.contexts[gameId].itemIds.length,
  });
  assert.equal(summary.checkpoint, undefined);
  const invalid = { ...data, deckId: 'missing' };
  assert.equal(
    (await saveProgressHandler(request({ gameId, data: invalid, expectedRevision: 1 }), deps))
      .status,
    400,
  );
});

test('Sentence Surgery stores the repair checkpoint and summarizes current completions', async () => {
  const gameId = 'sentence-surgery-passive';
  const adapter = definitions.getAdapter(gameId);
  const ids = definitions.contexts[gameId].itemIds;
  const deps = dependencies(createProgressContainer());
  const data = adapter.createDefault();
  data.completedItemIds = [ids[0], 'retired'];
  data.totalAttempts = 4;
  data.correctCount = 2;
  data.streak = 1;
  data.updatedAt = '2026-11-25T10:00:00.000Z';
  data.settings.order = 'sequential';
  data.checkpoint = {
    remainingIds: [ids[1]],
    position: 1,
    review: false,
    wrongChoices: ['tiek'],
    hintUsed: true,
  };
  assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
  assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  const result = await getProgressSummaryHandler(request(), deps);
  assert.deepEqual(result.jsonBody.exercises.find((entry) => entry.gameId === gameId).summary, {
    attempts: 4,
    correct: 2,
    accuracy: 50,
    lastPlayedAt: data.updatedAt,
    completion: { completed: 1, total: ids.length },
  });
  data.checkpoint.remainingIds.push(ids[1]);
  assert.equal(
    (await saveProgressHandler(request({ gameId, data, expectedRevision: 1 }), deps)).status,
    400,
  );
});

test('Similar Word Groups stores its task checkpoint and derives lifetime completion', async () => {
  const gameId = 'similar-word-groups';
  const adapter = definitions.getAdapter(gameId);
  const ids = definitions.contexts[gameId].itemIds;
  const deps = dependencies(createProgressContainer());
  const data = adapter.createDefault();
  data.completedItemIds = [ids[0], 'retired-task'];
  data.attempts = 4;
  data.correct = 2;
  data.roundScore = 1;
  data.lastPlayedAt = '2026-12-05T10:00:00.000Z';
  data.checkpoint = { taskId: ids[1], wrongChoices: ['atzīmēta'], outcome: null };
  assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
  assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  const result = await getProgressSummaryHandler(request(), deps);
  assert.deepEqual(result.jsonBody.exercises.find((entry) => entry.gameId === gameId).summary, {
    attempts: 4,
    correct: 2,
    accuracy: 50,
    lastPlayedAt: data.lastPlayedAt,
    completion: { completed: 1, total: ids.length },
  });
  const invalid = { ...data, checkpoint: { ...data.checkpoint, outcome: 'revealed' } };
  assert.equal(
    (await saveProgressHandler(request({ gameId, data: invalid, expectedRevision: 1 }), deps))
      .status,
    400,
  );
});

test('prefixed verbs validate sentence-builder drafts and derive lifetime completion', async () => {
  const gameId = 'prefixed-coming-verbs';
  const adapter = definitions.getAdapter(gameId);
  const ids = definitions.contexts[gameId].itemIds;
  const deps = dependencies(createProgressContainer());
  const data = adapter.createDefault();
  data.completedItemIds = [ids[0], 'retired-task'];
  data.attempts = 4;
  data.correct = 2;
  data.roundScore = 1;
  data.lastPlayedAt = '2026-12-05T10:00:00.000Z';
  data.checkpoint = {
    taskId: 'pv_015',
    chunkIndexes: [2, 0],
    wrongAttempts: 1,
    choice: '',
    outcome: null,
  };
  assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
  assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  const result = await getProgressSummaryHandler(request(), deps);
  assert.deepEqual(result.jsonBody.exercises.find((entry) => entry.gameId === gameId).summary, {
    attempts: 4,
    correct: 2,
    accuracy: 50,
    lastPlayedAt: data.lastPlayedAt,
    completion: { completed: 1, total: ids.length },
  });
  const invalid = { ...data, checkpoint: { ...data.checkpoint, chunkIndexes: [2, 2] } };
  assert.equal(
    (await saveProgressHandler(request({ gameId, data: invalid, expectedRevision: 1 }), deps))
      .status,
    400,
  );
});

test('Conjugation Sprint saves scores and preferences and summarizes recorded answers', async () => {
  const gameId = 'conjugation-sprint';
  const adapter = definitions.getAdapter(gameId);
  const deps = dependencies(createProgressContainer());
  const data = {
    ...adapter.createDefault(),
    bestScore: 12,
    bestStreak: 3,
    attempts: 4,
    correct: 3,
    lastPlayedAt: '2026-12-06T10:00:00.000Z',
    paceMode: 'timed',
    tenseMode: 'future',
  };
  assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
  assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  const result = await getProgressSummaryHandler(request(), deps);
  assert.deepEqual(result.jsonBody.exercises.find((entry) => entry.gameId === gameId).summary, {
    bestScore: 12,
    bestStreak: 3,
    attempts: 4,
    correct: 3,
    accuracy: 75,
    lastPlayedAt: data.lastPlayedAt,
  });
  const invalid = { ...data, paceMode: 'invalid' };
  assert.equal(
    (await saveProgressHandler(request({ gameId, data: invalid, expectedRevision: 1 }), deps))
      .status,
    400,
  );
});

test('original Form Factory saves round progress with its own lifetime results', async () => {
  const gameId = 'form-factory';
  const adapter = definitions.getAdapter(gameId);
  const deps = dependencies(createProgressContainer());
  const data = {
    ...adapter.createDefault(),
    bestScore: 2,
    bestStreak: 1,
    attempts: 4,
    correct: 2,
    lastPlayedAt: '2026-12-06T10:00:00.000Z',
    mode: 'build',
    round: { itemIds: ['ff-001', 'ff-002'], answered: 1, correct: 1, streak: 1 },
  };
  assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
  assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  const otherVersion = await getProgressHandler(request({ gameId: 'form-factory-v3' }), deps);
  assert.equal(otherVersion.status, 200);
  assert.equal(JSON.parse(otherVersion.body), null);
  const result = await getProgressSummaryHandler(request(), deps);
  assert.deepEqual(result.jsonBody.exercises.find((entry) => entry.gameId === gameId).summary, {
    bestScore: 2,
    bestStreak: 1,
    attempts: 4,
    correct: 2,
    accuracy: 50,
    lastPlayedAt: data.lastPlayedAt,
  });
  const invalid = { ...data, round: { ...data.round, answered: 3 } };
  assert.equal(
    (await saveProgressHandler(request({ gameId, data: invalid, expectedRevision: 1 }), deps))
      .status,
    400,
  );
});

test('Form Factory v2 saves its deck and lifetime results apart from the other versions', async () => {
  const gameId = 'form-factory-v2';
  const deps = dependencies(createProgressContainer());
  const data = {
    ...definitions.getAdapter(gameId).createDefault(),
    bestScore: 3,
    bestStreak: 2,
    attempts: 4,
    correct: 3,
    lastPlayedAt: '2026-12-23T10:00:00.000Z',
    deck: 'plural',
  };
  assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
  assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  for (const otherId of ['form-factory', 'form-factory-v3']) {
    const other = await getProgressHandler(request({ gameId: otherId }), deps);
    assert.equal(JSON.parse(other.body), null);
  }
  const result = await getProgressSummaryHandler(request(), deps);
  assert.deepEqual(result.jsonBody.exercises.find((entry) => entry.gameId === gameId).summary, {
    bestScore: 3,
    bestStreak: 2,
    attempts: 4,
    correct: 3,
    accuracy: 75,
    lastPlayedAt: data.lastPlayedAt,
  });
  const invalid = { ...data, deck: 'unknown' };
  assert.equal(
    (await saveProgressHandler(request({ gameId, data: invalid, expectedRevision: 1 }), deps))
      .status,
    400,
  );
});

test('summary distinguishes missing records, invalid saved data, unsupported schemas and storage outages', async () => {
  const container = createProgressContainer();
  const deps = dependencies(container);
  const fresh = await getProgressSummaryHandler(request(), deps);
  assert.ok(
    fresh.jsonBody.exercises
      .filter(({ gameId }) => definitions.gameIds.includes(gameId))
      .every(({ status, summary }) => status === 'not-started' && summary === null),
  );
  await saveProgressHandler(request(), deps);
  await saveProgressHandler(request({ gameId: 'word-quest', data: questFixture }), deps);
  const key = `${learner.userId}:${learner.userId}:word-quest`;
  container.records.get(key).data.schemaVersion = 2;
  const partial = await getProgressSummaryHandler(request(), deps);
  assert.equal(partial.status, 200);
  assert.equal(
    partial.jsonBody.exercises.find(({ gameId }) => gameId === 'word-quest').status,
    'unavailable',
  );
  assert.equal(
    partial.jsonBody.exercises.find(({ gameId }) => gameId === 'darbibas-vards').status,
    'saved',
  );
  assert.equal(container.records.get(key).data.schemaVersion, 2);
  for (const failing of [
    () => {
      throw new Error('Secret config unavailable');
    },
    () => ({
      items: {
        query: () => ({
          fetchAll: async () => {
            throw new Error('Private database details');
          },
        }),
      },
    }),
  ]) {
    assert.deepEqual(
      await getProgressSummaryHandler(request(), { ...deps, getContainer: failing }),
      {
        status: 503,
        headers: { 'Cache-Control': 'no-store' },
        jsonBody: { error: 'progress service unavailable' },
      },
    );
  }
});

test('summary cannot expose a mismatched owner or non-canonical record from an unexpected storage response', async () => {
  const response = await getProgressSummaryHandler(request(), {
    ...learner.dependencies,
    getContainer: () => ({
      items: {
        query: () => ({
          fetchAll: async () => ({
            resources: [
              {
                id: `${other.userId}:word-quest`,
                userId: other.userId,
                gameId: 'word-quest',
                data: questFixture,
              },
              {
                id: 'non-canonical',
                userId: learner.userId,
                gameId: 'darbibas-vards',
                data: matchingFixture,
              },
            ],
          }),
        }),
      },
    }),
  });
  assert.equal(response.status, 200);
  assert.ok(response.jsonBody.exercises.every(({ summary }) => summary === null));
});

test('all progress endpoints reject anonymous, legacy-only and wrong-scope identities before storage', async () => {
  const forbidden = await identity(undefined, { scp: 'other.scope' });
  for (const handler of [getProgressHandler, saveProgressHandler, getProgressSummaryHandler]) {
    for (const headers of [new Headers(), new Headers({ 'x-ms-client-principal': 'forged' })]) {
      assert.equal(
        (
          await handler(
            { ...request(), headers },
            {
              ...learner.dependencies,
              getContainer: () => assert.fail('Anonymous storage access'),
            },
          )
        ).status,
        401,
      );
    }
    assert.equal(
      (
        await handler(request({ principal: forbidden }), {
          ...learner.dependencies,
          getContainer: () => assert.fail('Forbidden storage access'),
        })
      ).status,
      403,
    );
  }
});

test('flash cards save their schedule and report cards that are still in a deck', async () => {
  const gameId = 'flash-cards';
  const adapter = definitions.getAdapter(gameId);
  const { itemIds } = definitions.contexts[gameId];
  const deps = dependencies(createProgressContainer());
  const [first, second] = itemIds;
  const mastered = { box: 4, dueAt: 1000, seen: 4, correct: 4, wrong: 0 };
  const data = {
    ...adapter.createDefault(),
    records: { [first]: mastered, 'retired-word': mastered },
    lastAnswerISO: '2026-12-29T10:00:00.000Z',
    checkpoint: { deck: 'verbs', queue: [second], known: [first], missed: [] },
  };
  assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
  assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  const result = await getProgressSummaryHandler(request(), deps);
  assert.deepEqual(result.jsonBody.exercises.find((entry) => entry.gameId === gameId).summary, {
    attempts: 8,
    correct: 8,
    accuracy: 100,
    lastPlayedAt: data.lastAnswerISO,
    mastery: { mastered: 1, total: itemIds.length },
  });
  const invalid = { ...data, checkpoint: { ...data.checkpoint, deck: 'other' } };
  assert.equal(
    (await saveProgressHandler(request({ gameId, data: invalid, expectedRevision: 1 }), deps))
      .status,
    400,
  );
});

test('Tirgus diena saves answers per product and reports the best shopping trip', async () => {
  const gameId = 'market-day';
  const adapter = definitions.getAdapter(gameId);
  const deps = dependencies(createProgressContainer());
  const data = {
    ...adapter.createDefault(),
    stats: { medus: { correct: 3, incorrect: 1, lastSeen: 1000 } },
    bestScore: 180,
    lastPlayedAt: '2026-12-29T10:00:00.000Z',
  };
  assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
  assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  const result = await getProgressSummaryHandler(request(), deps);
  assert.deepEqual(result.jsonBody.exercises.find((entry) => entry.gameId === gameId).summary, {
    attempts: 4,
    correct: 3,
    accuracy: 75,
    lastPlayedAt: data.lastPlayedAt,
    wordsPractised: 1,
    bestScore: 180,
  });
  const invalid = { ...data, bestScore: -1 };
  assert.equal(
    (await saveProgressHandler(request({ gameId, data: invalid, expectedRevision: 1 }), deps))
      .status,
    400,
  );
});

test('Ledus iet! saves answers per sentence and reports the best crossing', async () => {
  const gameId = 'ledus-iet';
  const adapter = definitions.getAdapter(gameId);
  const deps = dependencies(createProgressContainer());
  const data = {
    ...adapter.createDefault(),
    stats: { 'liels-galds-nom-sg': { correct: 1, incorrect: 1, lastSeen: 1000 } },
    bestScore: 85,
    lastPlayedAt: '2026-12-29T10:00:00.000Z',
  };
  assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
  assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  const result = await getProgressSummaryHandler(request(), deps);
  const { summary } = result.jsonBody.exercises.find((entry) => entry.gameId === gameId);
  assert.equal(summary.bestScore, 85);
  assert.equal(summary.accuracy, 50);
});

test('Zvans par sludinājumu saves first tries per question and reports the best round', async () => {
  const gameId = 'phone-call';
  const adapter = definitions.getAdapter(gameId);
  const deps = dependencies(createProgressContainer());
  const data = {
    ...adapter.createDefault(),
    stats: { 'kurss-cena': { correct: 3, incorrect: 1, lastSeen: 1000 } },
    bestScore: 120,
    lastPlayedAt: '2026-12-31T10:00:00.000Z',
  };
  assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
  assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  const result = await getProgressSummaryHandler(request(), deps);
  const { summary } = result.jsonBody.exercises.find((entry) => entry.gameId === gameId);
  assert.equal(summary.bestScore, 120);
  assert.equal(summary.accuracy, 75);
});

test('Jau izdarīts! and the conditional of Conjugation Sprint can be saved', async () => {
  const deps = dependencies(createProgressContainer());
  const answers = {
    ...definitions.getAdapter('already-done').createDefault(),
    stats: { 'tense-aiziet': { correct: 1, incorrect: 1, lastSeen: 1000 } },
    bestScore: 95,
    lastPlayedAt: '2027-01-01T10:00:00.000Z',
  };
  const sprint = {
    ...definitions.getAdapter('conjugation-sprint').createDefault(),
    tenseMode: 'conditional',
  };
  for (const [gameId, data] of Object.entries({
    'already-done': answers,
    'conjugation-sprint': sprint,
  })) {
    assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
    assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  }
});

test('Dienas atkārtojums saves when each item returns and reports what is firmly known', async () => {
  const gameId = 'daily-review';
  const adapter = definitions.getAdapter(gameId);
  const deps = dependencies(createProgressContainer());
  const data = {
    ...adapter.createDefault(),
    records: {
      'form:mēģināt|future|1s': { box: 4, due: 20900, at: 1000, correct: 5, wrong: 0 },
      'verb:maksāt': { box: 0, due: 20830, at: 1000, correct: 0, wrong: 1 },
    },
    attempts: 6,
    correct: 5,
    lastAnswerISO: '2027-01-05T10:00:00.000Z',
  };
  assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
  assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  const result = await getProgressSummaryHandler(request(), deps);
  const { summary } = result.jsonBody.exercises.find((entry) => entry.gameId === gameId);
  assert.deepEqual(summary.mastery, { mastered: 1, total: 2 });
  assert.equal(summary.accuracy, 83);
});

test('Kaķis pazudis saves answers per claim and reports the best search', async () => {
  const gameId = 'cat-missing';
  const adapter = definitions.getAdapter(gameId);
  const deps = dependencies(createProgressContainer());
  const data = {
    ...adapter.createDefault(),
    stats: { 'zari-1': { correct: 3, incorrect: 1, lastSeen: 1000 } },
    bestScore: 100,
    lastPlayedAt: '2027-01-01T10:00:00.000Z',
  };
  assert.equal((await saveProgressHandler(request({ gameId, data }), deps)).status, 200);
  assert.deepEqual((await getProgressHandler(request({ gameId }), deps)).jsonBody.data, data);
  const result = await getProgressSummaryHandler(request(), deps);
  const { summary } = result.jsonBody.exercises.find((entry) => entry.gameId === gameId);
  assert.equal(summary.bestScore, 100);
  assert.equal(summary.accuracy, 75);
});
