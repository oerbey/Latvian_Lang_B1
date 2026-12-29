/**
 * nav-config.js — Every page link shown in the footer.
 * The exercise registry is the single source of names, so a new exercise appears here by itself.
 *
 * @type {Array<{ href: string, label: string }>}
 */
import { EXERCISES } from '../src/lib/exercise-registry.js';

export const NAV_ITEMS = [
  { href: 'index.html', label: 'Home' },
  ...EXERCISES.map(({ href, title }) => ({ href, label: title })),
];
