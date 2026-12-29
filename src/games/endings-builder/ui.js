/**
 * @file endings-builder/ui.js
 * UI rendering for the Endings Builder game.
 *
 * Builds round prompts, draggable ending-tile options, feedback
 * text, an interactive declension table with column highlighting,
 * and the explanation panel. Uses drag-and-drop from ./dnd.js.
 */

import { mountDnD } from './dnd.js';
import { getTable } from './endings-resolver.js';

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
    eyebrow: interpolate(strings.round?.eyebrow || 'Round {round}', {
      round: `${state?.roundNumber || 1}`,
    }),
    title: interpolate(strings.round?.targetTemplate || 'Build the {gram} form.', {
      gram: gramLabel,
    }),
    meta: interpolate(strings.round?.wordTemplate || 'Word: {lemma} ({meaning})', {
      lemma,
      meaning,
    }).trim(),
    gramLabel,
  };
}

export function applyStrings({ elements, strings }) {
  const { headingEl, subtitleEl, answerLabelEl, answerInput, keypadEl, pool } = elements;
  headingEl.textContent = strings.title;
  subtitleEl.textContent = strings.subtitle;
  answerLabelEl.textContent = strings.labels.answer;
  answerInput.setAttribute('placeholder', strings.labels.answerPlaceholder);
  keypadEl.setAttribute('aria-label', strings.labels.keypad);
  pool.setAttribute('aria-label', strings.labels.options);
}

/** @param {'right' | 'wrong' | ''} tone Without a tone the text is a plain hint. */
export function setFeedback(feedbackEl, tone, text) {
  if (tone) feedbackEl.dataset.tone = tone;
  else delete feedbackEl.dataset.tone;
  feedbackEl.querySelector('[data-eb-feedback]').textContent = text;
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
  stemEl.textContent = round.item.display || `${round.item.stem}-`;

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

function explain(round, strings) {
  const gram = formatGramLabel(round.gram, strings);
  return `${strings.explain.prefix} ${round.item.stem}- + ${round.ending} → ${round.fullForm} (${gram})`;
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
