/**
 * @file endings-builder/data.js
 * Data loader for noun/adjective items used in the Endings Builder game.
 *
 * Supports three load strategies:
 *  1. Embedded fallback (window.__ENDINGS_ITEMS__) for file: protocol.
 *  2. Node.js fs (unit-test environments).
 *  3. Browser fetch via assetUrl().
 */

import { assetUrl } from '../../lib/paths.js';

const clone = (value) => JSON.parse(JSON.stringify(value));

export async function loadItems() {
  const fileUrl = new URL('../../../data/endings-builder/items.json', import.meta.url);
  const fallback = typeof window !== 'undefined' ? window.__ENDINGS_ITEMS__ : undefined;

  if (typeof window !== 'undefined' && window.location?.protocol === 'file:' && fallback) {
    return clone(fallback);
  }

  const isNode = typeof globalThis !== 'undefined' && globalThis.process?.versions?.node;
  if (!fallback && isNode) {
    try {
      const [{ readFile }, { fileURLToPath }] = await Promise.all([
        import('node:fs/promises'),
        import('node:url'),
      ]);
      const raw = await readFile(fileURLToPath(fileUrl), 'utf8');
      return JSON.parse(raw);
    } catch (fsErr) {
      console.warn('Failed reading endings items from filesystem fallback.', fsErr);
    }
  }

  if (typeof fetch === 'function') {
    try {
      const url = assetUrl('data/endings-builder/items.json');
      const res = await fetch(url);
      if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
      return await res.json();
    } catch (err) {
      console.warn('Failed loading endings items via fetch.', err);
    }
  }

  if (fallback) {
    console.warn('Using embedded endings item fallback.');
    return clone(fallback);
  }
  throw new Error('Failed to load endings items.');
}
