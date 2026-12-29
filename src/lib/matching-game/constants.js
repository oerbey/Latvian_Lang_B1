/**
 * @file matching-game/constants.js
 * Shared constants and default UI text for the matching-game engine.
 *
 * Defines MODE_ALL / MODE_LOCKED identifiers and Latvian
 * default feedback strings used by all matching-game instances.
 */

export const MODE_ALL = 'all';
export const MODE_LOCKED = 'locked';

export const DEFAULT_TEXTS = {
  correct: 'Labi! Pareizs pāris.',
  incorrect: (lv, tr) => `Nē. “${lv}” nav “${tr}”. Pamēģini vēlreiz.`,
  cleared: ({ right, wrong }) => `Viss savienots! Pāri: ${right}, kļūdas: ${wrong}.`,
  lockedMissing: 'Izveido slēgto kopu ar “Jauna kopa”.',
  lockedReady: (count) => `Slēgtā kopa sagatavota (${count}).`,
  lockedNote: {
    capped: (poolSize) => `Pieejami tikai ${poolSize} vārdi, tāpēc kopa ir mazāka.`,
    smallSet: (setSize) => `Šajā kopā ir ${setSize} vārdi, tāpēc uz dēļa ir visi.`,
  },
  dataUnavailable: 'Dati nav pieejami bezsaistē. Mēģini vēlreiz ar internetu.',
  fallbackUsed:
    'Dati ielādēti no iebūvētās kopijas. Atver lapu caur serveri, lai redzētu jaunāko sarakstu.',
};
