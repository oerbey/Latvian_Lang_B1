/**
 * language.js — Sets the page language before anything is drawn.
 * A plain script in <head>: modules run later, and would show the page in the wrong language first.
 * src/lib/i18n.js translates the page and then shows it.
 */
(() => {
  const html = document.documentElement;
  const supported = ['lv', 'en', 'ru'];
  let chosen;
  try {
    chosen = JSON.parse(localStorage.getItem('llb1:app-state'))?.language;
  } catch {
    // Without storage the browser's own language decides.
  }
  const preferred = [chosen, ...(navigator.languages ?? [navigator.language])];
  const language =
    preferred.map((tag) => String(tag).slice(0, 2)).find((tag) => supported.includes(tag)) ?? 'en';
  if (language === html.lang) return;
  html.lang = language;
  html.style.visibility = 'hidden';
  // A failed download must not leave the page blank.
  setTimeout(() => html.style.removeProperty('visibility'), 2500);
})();
