/**
 * @file endings-builder/ui.js
 * UI rendering for the Endings Builder game.
 *
 * Builds round prompts, draggable ending-tile options, feedback
 * text, an interactive declension table with column highlighting,
 * and the explanation panel. Uses drag-and-drop from ./dnd.js.
 */

import { mountDnD } from './dnd.js';
import { t } from '../../lib/i18n.js';
import { getTable, isSoftened } from './endings-resolver.js';
import { norm } from './norm.js';
import { buildFullForm } from './rounds.js';

function interpolate(template, values) {
  if (!template) return '';
  return template.replace(/\{(\w+)\}/g, (_, key) => values[key] ?? '');
}

export function resolveGramColumnKey(gram) {
  if (!gram) return '';
  if (gram.gender) return `${gram.number}_${gram.gender}`;
  return gram.number;
}

export function formatGramLabel(gram, strings) {
  const caseLabel = strings.cases?.[gram.case] || gram.case;
  const columnKey = resolveGramColumnKey(gram);
  const numberLabel = strings.labels.columns?.[columnKey] || columnKey;
  return `${caseLabel} · ${numberLabel}`;
}

export function buildRoundBrief({ round, state, strings }) {
  const gramLabel = formatGramLabel(round.gram, strings);
  const lemma =
    round.item.translation?.lv ||
    round.item.translation?.en ||
    round.item.display ||
    `${round.item.stem}-`;
  const meaning = round.item.translation?.en || round.item.translation?.lv || '';

  return {
    eyebrow: interpolate(strings.round.eyebrow, {
      round: `${state?.roundNumber || 1}`,
    }),
    title: interpolate(strings.round.targetTemplate, {
      gram: gramLabel,
    }),
    meta: interpolate(strings.round.wordTemplate, {
      lemma,
      meaning,
    }).trim(),
    gramLabel,
  };
}

/** @param {'right' | 'wrong' | ''} tone Without a tone the text is a plain hint. */
export function setFeedback(feedbackEl, tone, text, why = '') {
  if (tone) feedbackEl.dataset.tone = tone;
  else delete feedbackEl.dataset.tone;
  feedbackEl.querySelector('[data-eb-feedback]').textContent = text;
  feedbackEl.querySelector('[data-eb-why]').textContent = why;
}

export function insertChar(answerInput, ch) {
  if (answerInput.disabled) return;
  const { selectionStart, selectionEnd, value } = answerInput;
  const start = selectionStart ?? value.length;
  const end = selectionEnd ?? value.length;
  answerInput.value = `${value.slice(0, start)}${ch}${value.slice(end)}`;
  const caret = start + ch.length;
  answerInput.focus();
  answerInput.setSelectionRange(caret, caret);
}

export function setupKeypad({ keypadEl, letters, onInsert }) {
  keypadEl.replaceChildren();
  letters.forEach((ch) => {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = ch;
    btn.dataset.ch = ch;
    btn.addEventListener('click', () => onInsert(ch));
    keypadEl.append(btn);
  });
}

export function renderRound({ round, state, elements, strings, buildOptions, onDrop }) {
  const { board, pool } = elements;
  board.replaceChildren();
  pool.replaceChildren();

  const brief = buildRoundBrief({ round, state, strings });
  elements.roundEl.textContent = brief.eyebrow;
  elements.targetEl.textContent = brief.title;
  elements.wordEl.textContent = brief.meta;

  const stemEl = document.createElement('div');
  stemEl.className = 'eb-stem';
  stemEl.dataset.pos = round.item.pos;
  stemEl.dataset.schema = round.item.schema;
  stemEl.dataset.case = round.gram.case;
  stemEl.dataset.number = round.gram.number;
  if (round.gram.gender) stemEl.dataset.gender = round.gram.gender;
  stemEl.textContent = `${round.stem}-`;

  const slot = document.createElement('div');
  slot.className = 'eb-slot';
  slot.dataset.placeholder = strings.labels.dropPlaceholder;
  slot.dataset.role = 'slot';
  slot.setAttribute(
    'aria-label',
    `${strings.labels.dropPlaceholder}: ${formatGramLabel(round.gram, strings)}`,
  );

  board.append(stemEl, slot);

  const options = buildOptions(round);
  options.forEach((text) => {
    const ending = document.createElement('div');
    ending.className = 'ex-choice eb-ending';
    ending.textContent = text;
    pool.append(ending);
  });

  mountDnD({
    dragSelector: '.eb-ending',
    dropSelector: '.eb-slot',
    onDrop: (endingEl, slotEl) => {
      onDrop(endingEl.textContent.trim(), slotEl, endingEl);
    },
  });
}

export function renderExplanation({ round, strings, explainEl, shell }) {
  const meta = explain(round, strings);
  const table = buildRuleTable(round, strings);
  const body = document.createElement('div');
  const metaParagraph = document.createElement('p');
  metaParagraph.textContent = meta;
  body.append(metaParagraph);
  if (table) body.append(table);
  explainEl.replaceChildren();
  explainEl.append(body);
  explainEl.hidden = false;
  shell.setRuleOpen(true);
}

/** Every slot of the word's table with its ending and full form. */
function listForms({ item }) {
  const table = getTable(item.pos, item.schema) ?? {};
  return Object.entries(table).flatMap(([name, row]) =>
    Object.entries(row).map(([column, ending]) => {
      const [number, gender] = column.split('_');
      const gram = { case: name, number, ...(gender && { gender }) };
      const stem = (isSoftened({ schema: item.schema, gram }) && item.softStem) || item.stem;
      return { gram, ending, form: buildFullForm(stem, ending) };
    }),
  );
}

function explainMistake(round, found, strings, [key, values, unknown]) {
  // Some labels end in an abbreviation, whose full stop would double the one of the sentence.
  const describe = (grams) =>
    [...new Set(grams.map((gram) => formatGramLabel(gram, strings)))].join(', ').replace(/\.$/, '');
  const uses = describe(found.map(({ gram }) => gram));
  const chosen = uses ? t(key, { ...values, uses }) : t(unknown, values);
  return `${chosen} ${t('why.needed', { uses: describe([round.gram]) })}`;
}

/** Say which cases a wrong ending belongs to in the table of this word. */
export function explainEnding(round, ending, strings) {
  const found = listForms(round).filter((entry) => entry.ending === ending);
  return explainMistake(round, found, strings, ['why.endingIs', { ending }, 'why.noEnding']);
}

/** Say which cases a wrong typed form stands for, when the word has such a form. */
export function explainTyped(round, form, strings) {
  const found = listForms(round).filter((entry) => norm(entry.form) === form);
  const word = round.item.translation?.lv ?? round.item.display;
  return explainMistake(round, found, strings, ['why.formIs', { form, word }, 'why.noForm']);
}

function explain(round, strings) {
  const gram = formatGramLabel(round.gram, strings);
  const built = `${strings.explain.prefix} ${round.stem}- + ${round.ending} → ${round.fullForm} (${gram})`;
  if (round.stem === round.item.stem) return built;
  const change = { hard: round.item.stem, soft: round.stem };
  return `${built}. ${interpolate(strings.explain.softened, change)}`;
}

function buildRuleTable(round, strings) {
  const tableData = getTable(round.item.pos, round.item.schema);
  if (!tableData) return null;
  const table = document.createElement('table');
  table.className = 'ex-table';
  const targetColumn = resolveGramColumnKey(round.gram);
  const header = document.createElement('tr');
  const headerCell = document.createElement('th');
  headerCell.textContent = strings.labels.case;
  header.append(headerCell);
  const columnKeys = collectColumnKeys(tableData);
  columnKeys.forEach((key) => {
    const th = document.createElement('th');
    th.textContent = strings.labels.columns?.[key] || key;
    header.append(th);
  });
  const thead = document.createElement('thead');
  thead.append(header);
  table.append(thead);

  const tbody = document.createElement('tbody');
  Object.entries(tableData).forEach(([caseKey, row]) => {
    const tr = document.createElement('tr');
    const caseCell = document.createElement('th');
    caseCell.scope = 'row';
    caseCell.textContent = strings.cases?.[caseKey] || caseKey;
    tr.append(caseCell);
    columnKeys.forEach((key) => {
      const td = document.createElement('td');
      td.textContent = row[key] ?? '–';
      td.classList.toggle('is-target', caseKey === round.gram.case && key === targetColumn);
      tr.append(td);
    });
    tbody.append(tr);
  });
  table.append(tbody);
  table.setAttribute('aria-label', strings.labels.ruleTitle);
  return table;
}

function collectColumnKeys(tableData) {
  const keys = new Set();
  Object.values(tableData).forEach((row) => {
    Object.keys(row).forEach((key) => keys.add(key));
  });
  return [...keys];
}
