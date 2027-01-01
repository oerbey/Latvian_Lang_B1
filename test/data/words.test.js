import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const words = JSON.parse(readFileSync(new URL('../../data/words.json', import.meta.url), 'utf8'));

test('every verb is listed once, because the exercises share one memory of it', () => {
  const seen = words.map(({ lv }) => lv);
  assert.deepEqual(
    seen.filter((lv, index) => seen.indexOf(lv) !== index),
    [],
  );
});
