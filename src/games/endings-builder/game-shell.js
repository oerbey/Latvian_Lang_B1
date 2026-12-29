/**
 * @file endings-builder/game-shell.js
 * Score line, action buttons and keyboard shortcuts of Endings Builder.
 *
 * The markup is in endings-builder.html; this module fills in the translated labels and
 * reports what the learner pressed. Callbacks are injected, so it holds no game rules.
 */

const REPORT_URL = 'https://github.com/oerbey/Latvian_Lang_B1/issues/new';

export function mountGameShell({ root, strings, onCheck, onNext, onToggleRule, onStrictChange }) {
  // The settings panel sits outside the game root, so look in the whole page.
  const find = (name) => document.querySelector(`[data-eb-${name}]`);
  const hits = find('hits');
  const streak = find('streak');
  const accuracy = find('accuracy');
  const check = find('check');
  const next = find('next');
  const rule = find('rule');
  const strict = find('strict');
  const typing = find('typing');
  const report = find('report');
  let solved = false;

  find('hits-label').textContent = strings.labels.score;
  find('streak-label').textContent = strings.labels.streak;
  check.textContent = strings.buttons.check;
  report.textContent = strings.buttons.report;
  rule.textContent = strings.buttons.rule;

  // Only a typed answer needs Check: choosing an ending answers at once.
  function syncCheck() {
    check.hidden = solved || !typing.open;
  }

  check.addEventListener('click', () => onCheck?.());
  next.addEventListener('click', () => onNext?.());
  rule.addEventListener('click', () => onToggleRule?.());
  strict.addEventListener('click', () => {
    onStrictChange?.(strict.getAttribute('aria-pressed') !== 'true');
  });
  typing.addEventListener('toggle', syncCheck);
  report.addEventListener('click', () => {
    const url = new URL(REPORT_URL);
    url.searchParams.set('title', 'Endings Builder feedback');
    url.searchParams.set('body', strings.reportTemplate);
    window.open(url.toString(), '_blank', 'noopener');
  });

  document.addEventListener('keydown', (event) => {
    const target = /** @type {Element} */ (event.target);
    if (root.dataset.screen !== 'play' || event.defaultPrevented) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    if (target.closest('input, textarea, dialog')) return;
    if (event.key.toLowerCase() === 'n') {
      event.preventDefault();
      onNext?.();
    }
    // Buttons and links keep their own Enter.
    if (event.key === 'Enter' && !target.closest('a, button, summary, [role="button"]')) {
      event.preventDefault();
      if (solved) onNext?.();
      else if (typing.open) onCheck?.();
    }
  });

  return {
    typing,
    setScore({ attempts = 0, correct = 0, streak: current = 0 }) {
      hits.textContent = `${correct}/${attempts}`;
      streak.textContent = `${current}`;
      accuracy.textContent = `${attempts > 0 ? Math.round((correct / attempts) * 100) : 0}%`;
    },
    setStrict(value) {
      strict.setAttribute('aria-pressed', String(value));
      strict.querySelector('.ex-toggle__state').textContent = value ? 'Ieslēgts' : 'Izslēgts';
    },
    /** Skip while the word is open; the main step, with the focus on it, once it is built. */
    setSolved(value) {
      solved = value;
      next.textContent = value ? strings.buttons.next : strings.buttons.skip;
      next.classList.toggle('ex-next', value);
      next.classList.toggle('ex-secondary', !value);
      syncCheck();
      if (value) next.focus({ preventScroll: true });
    },
    setRuleOpen(open) {
      rule.setAttribute('aria-expanded', String(open));
    },
  };
}
