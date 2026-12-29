/**
 * @file duty-dispatcher/data.js
 * Data loaders for the Duty Dispatcher game.
 *
 * Fetches roles and tasks JSON via the shared assetUrl helper.
 * Uses no-store cache so content stays fresh between deploys.
 */

import { assetUrl } from '../../lib/paths.js';
async function fetchJSON(path) {
  const url = assetUrl(path);
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Failed to load ${url}: ${res.status}`);
  }
  return res.json();
}

/**
 * Load roles dataset from JSON file.
 * @param {string} path
 * @returns {Promise<unknown>}
 */
export function loadRoles(path) {
  return fetchJSON(path);
}

/**
 * Load tasks dataset from JSON file.
 * @param {string} path
 * @returns {Promise<unknown>}
 */
export function loadTasks(path) {
  return fetchJSON(path);
}
