/**
 * @file conjugation-sprint/logic.js
 * Core game logic for Conjugation Sprint.
 *
 * Responsibilities:
 *  - Builds round queues from verb conjugation data (6 pronouns × 3 tenses and the conditional).
 *  - Validates user answers with diacritics-aware normalisation.
 *  - Manages scoring, streaks, and spaced-repetition weighting.
 *  - Explains a wrong form by its person, tense or verb.
 *  - Exposes PACE_MODES ('timed' / 'untimed') for the UI layer.
 */

import { toConditional } from '../../lib/verb-forms.js';
import { SPRINT_PACE_MODES, SPRINT_TENSES } from '../../lib/progress/conjugation-sprint.js';
import { explainVerbEnding, explainVerbForm } from '../../lib/why.js';

const PRONOUNS = ['es', 'tu', 'viņš/viņa', 'mēs', 'jūs', 'viņi/viņas'];
const SLOT_BY_PRONOUN = {
  es: '1s',
  tu: '2s',
  'viņš/viņa': '3s',
  mēs: '1p',
  jūs: '2p',
  'viņi/viņas': '3p',
};
const TENSES = SPRINT_TENSES;
const INVALID_FORMS = new Set(['', '-', '–', '—']);

export const PACE_MODES = SPRINT_PACE_MODES;

function shuffle(values) {
  const arr = [...values];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

export function isValidForm(form) {
  if (typeof form !== 'string') return false;
  const normalized = form.trim();
  if (INVALID_FORMS.has(normalized)) return false;
  return normalized.length > 0;
}

function normalizeMode(mode) {
  return TENSES.includes(mode) ? mode : 'random';
}

/**
 * Six equal forms of the conditional, for the persons that the verb has in the present.
 * It is built here and not stored, so a verb added to data/words.json has it at once.
 */
function conditionalTable(verb) {
  const form = toConditional(verb.lv.trim());
  const persons = Object.entries(verb.conj?.present ?? {}).filter(([, raw]) => isValidForm(raw));
  return form && Object.fromEntries(persons.map(([slot]) => [slot, form]));
}

/**
 * Every person has the same conditional, so its wrong answers are the verb's other forms: those of
 * the same person first, then the infinitive. Some verbs of the data have only a few forms.
 */
function conditionalMistakes({ lv, conj }, slot) {
  const tables = [conj.future, conj.present, conj.past].filter(Boolean);
  return [...tables.map((table) => table[slot]), lv, ...tables.flatMap(Object.values)];
}

export function buildPromptPool(items, tenseMode = 'random') {
  const mode = normalizeMode(tenseMode);
  const allowedTenses = mode === 'random' ? TENSES : [mode];
  if (!Array.isArray(items)) return [];

  const prompts = [];
  items.forEach((verb, verbIndex) => {
    const lv = typeof verb?.lv === 'string' ? verb.lv.trim() : '';
    if (!lv) return;

    allowedTenses.forEach((tense) => {
      const isConditional = tense === 'conditional';
      const table = isConditional ? conditionalTable(verb) : verb?.conj?.[tense];
      if (!table || typeof table !== 'object') return;

      PRONOUNS.forEach((pronoun) => {
        const slot = SLOT_BY_PRONOUN[pronoun];
        const raw = table[slot];
        if (!isValidForm(raw)) return;

        prompts.push({
          key: `${verbIndex}:${tense}:${slot}`,
          verbIndex,
          lv,
          en: typeof verb?.en === 'string' ? verb.en : '',
          tense,
          pronoun,
          slot,
          correct: raw.trim(),
          ...(isConditional && { mistakes: conditionalMistakes(verb, slot) }),
        });
      });
    });
  });

  return prompts;
}

function addUnique(bucket, value) {
  if (!isValidForm(value)) return;
  const clean = value.trim();
  if (!bucket.includes(clean)) {
    bucket.push(clean);
  }
}

export function buildOptions(prompt, promptPool) {
  if (!prompt || !Array.isArray(promptPool)) return [];

  const distractors = [];
  prompt.mistakes?.forEach((form) => addUnique(distractors, form));

  // Prefer "same verb + same tense" alternatives first to keep wrong answers plausible.
  promptPool.forEach((candidate) => {
    if (!candidate || candidate.key === prompt.key) return;
    if (candidate.verbIndex !== prompt.verbIndex) return;
    if (candidate.tense !== prompt.tense) return;
    addUnique(distractors, candidate.correct);
  });

  // Next fallback: same tense + same pronoun slot from different verbs.
  if (distractors.length < 3) {
    promptPool.forEach((candidate) => {
      if (!candidate || candidate.key === prompt.key) return;
      if (candidate.verbIndex === prompt.verbIndex) return;
      if (candidate.tense !== prompt.tense || candidate.slot !== prompt.slot) return;
      addUnique(distractors, candidate.correct);
    });
  }

  if (distractors.length < 3) {
    promptPool.forEach((candidate) => {
      if (!candidate || candidate.key === prompt.key) return;
      if (candidate.tense !== prompt.tense) return;
      addUnique(distractors, candidate.correct);
    });
  }

  // Final fallback: any remaining forms to guarantee 4 total options when possible.
  if (distractors.length < 3) {
    promptPool.forEach((candidate) => {
      if (!candidate || candidate.key === prompt.key) return;
      addUnique(distractors, candidate.correct);
    });
  }

  const filteredDistractors = distractors.filter((form) => form !== prompt.correct);
  if (filteredDistractors.length < 3) return [];

  return shuffle([prompt.correct, ...filteredDistractors.slice(0, 3)]);
}

const toVerbForm = ({ lv, tense, slot, correct }) => ({ verb: lv, tense, slot, form: correct });

/**
 * Why the chosen form is wrong. After a skip or a timeout only the needed ending is left to say.
 * `allPrompts` has every tense, because a wrong answer can be from a tense that is not practised.
 */
export function explainMistake(prompt, selected, allPrompts) {
  const target = toVerbForm(prompt);
  if (!selected) return explainVerbEnding(target);
  return explainVerbForm(selected, target, allPrompts.map(toVerbForm));
}

export function calculateScoreDelta({ result, paceMode = 'timed', remainingMs = 0 }) {
  if (result === 'correct') {
    let bonus = 0;
    // Timed mode rewards fast answers, but untimed keeps flat scoring.
    if (paceMode === 'timed') {
      if (remainingMs >= 5000) {
        bonus = 2;
      } else if (remainingMs >= 2000) {
        bonus = 1;
      }
    }
    return 2 + bonus;
  }

  if (result === 'wrong' || result === 'skip' || result === 'timeout') {
    return -1;
  }

  return 0;
}

export function normalizePaceMode(mode) {
  return PACE_MODES.includes(mode) ? mode : 'timed';
}

export const CONJUGATION_SPRINT_CONSTANTS = {
  PRONOUNS,
  SLOT_BY_PRONOUN,
  TENSES,
};
