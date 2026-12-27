import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, normalize } from 'node:path';

const root = new URL('..', import.meta.url).pathname;
const read = (path) => readFileSync(join(root, path), 'utf8');
const coreAssets = read('sw.js').match(/const CORE_ASSETS = \[([\s\S]*?)\];/)[1];
const assets = new Set([...coreAssets.matchAll(/'\.\/([^']+)'/g)].map(([, path]) => path));

/** Every script, stylesheet and static import a cached page needs, found by walking it. */
function requirements(page) {
  const queue = [...read(page).matchAll(/(?:src|href)="([^"#:]+\.(?:js|css))"/g)].map(([, path]) =>
    normalize(path.replace(/^\//, '')),
  );
  const seen = new Set();
  while (queue.length) {
    const file = queue.pop();
    if (seen.has(file)) continue;
    seen.add(file);
    if (!file.endsWith('.js') || !existsSync(join(root, file))) continue;
    for (const [, path] of read(file).matchAll(/(?:from|import)\s*\(?\s*['"](\.[^'"]+)['"]/g))
      queue.push(normalize(join(dirname(file), path)));
  }
  // The sign-in SDK is built at deploy time and is useless offline.
  return [...seen].filter((file) => !file.startsWith('assets/vendor/'));
}

test('the offline cache holds everything each cached page imports', () => {
  const missing = [...assets]
    .filter((path) => path.endsWith('.html'))
    .flatMap((page) => requirements(page).filter((file) => !assets.has(file)));
  assert.deepEqual([...new Set(missing)], []);
});

// One missing file stops the whole worker from installing. The sign-in SDK is built only for
// Azure, so requiring it would leave GitHub Pages visitors on their old cached scripts.
test('the offline cache requires only files that every host has', () => {
  assert.deepEqual(
    [...assets].filter(
      (path) => path.startsWith('assets/vendor/') || !existsSync(join(root, path)),
    ),
    [],
  );
});

test('the offline cache holds the data and maps that exercises fetch', () => {
  const sources = [...assets].filter((path) => path.startsWith('src/') && path.endsWith('.js'));
  const fetched = sources.flatMap((path) =>
    [...read(path).matchAll(/['"`]((?:data|assets)\/[\w./-]+\.(?:json|svg))['"`]/g)].map(
      ([, file]) => file,
    ),
  );
  assert.ok(fetched.includes('assets/img/travel-tracker/latvia.svg'));
  assert.deepEqual(
    fetched.filter((file) => existsSync(join(root, file)) && !assets.has(file)),
    [],
  );
});
