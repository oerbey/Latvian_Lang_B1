/**
 * nav.js — Renders the shared navigation bar and footer on every page.
 * ====================================================================
 *
 * The header holds a short, fixed menu. The footer lists every page from
 * nav-config.js, which follows the exercise registry.
 *
 * Functions:
 *   getCurrentPage()     — Derive the current filename from window.location.
 *   renderNav()          — Build the <nav> element with links, account, theme toggle and phone menu.
 *   syncThemeToggleIcon()— Keep the theme-toggle emoji in sync with the active theme.
 *   renderFooter()       — Build the <footer> element with navigation links and copyright.
 */
import { NAV_ITEMS } from './nav-config.js';
import { LANGUAGES, changeLanguage, getLanguage, loadLanguage } from '../src/lib/i18n.js';
import { mountSiteAccount } from '../src/lib/site-account.js';

/**
 * Determine the current HTML filename (e.g. 'index.html') from the URL.
 * Treats trailing slashes as 'index.html' for GitHub Pages compatibility.
 * @returns {string} Current page filename.
 */
function getCurrentPage() {
  const path = new URL(window.location.href).pathname;
  // Treat trailing slash as `index.html` so active-link matching works on GitHub Pages.
  const trimmed = path.endsWith('/') ? `${path}index.html` : path;
  const parts = trimmed.split('/').filter(Boolean);
  return parts.pop() || 'index.html';
}

/**
 * Build the header: three links, the account button, the theme toggle and, on phones, a menu
 * button. Exercise pages mark "Exercises" as the current section.
 */
function renderNav() {
  const nav = document.querySelector('[data-site-nav]');
  if (!nav) return;

  const current = getCurrentPage();
  const isExercise = NAV_ITEMS.slice(1).some(({ href }) => href === current);
  const link = (key, href, currentValue, id = '') =>
    `<li><a class="dp-nav__link${currentValue ? ' dp-nav__link--active' : ''}" data-label="${key}" href="${href}"${id}${currentValue ? ` aria-current="${currentValue}"` : ''}></a></li>`;

  nav.className = 'dp-nav';
  nav.innerHTML = `
    <div class="dp-container dp-nav__inner">
      <a href="index.html" class="dp-nav__brand" aria-label="Latvian B">
        <img
          class="dp-nav__brand-icon"
          src="assets/icons/logo.svg"
          alt=""
          aria-hidden="true"
        />
        <span>Latvian B</span>
      </a>
      <ul class="dp-nav__links" id="nav-links">
        ${link('home', 'index.html', current === 'index.html' && 'page')}
        ${link('exercises', 'index.html#games', isExercise && 'true')}
        ${link('progress', 'my-progress.html', current === 'my-progress.html' && 'page', ' id="site-progress-link"')}
        <li><div class="dp-language" role="group">
          ${Object.entries(LANGUAGES)
            .map(
              ([code, name]) =>
                `<button type="button" class="dp-language__button" lang="${code}" data-site-language="${code}" title="${name}" aria-label="${name}" aria-pressed="${code === getLanguage()}">${code.toUpperCase()}</button>`,
            )
            .join('')}
        </div></li>
      </ul>
      <div class="dp-account" id="site-account"></div>
      <button type="button" class="dp-theme-toggle" id="theme-toggle">🌙</button>
      <button type="button" class="dp-nav__hamburger" id="menu-toggle" aria-controls="nav-links" aria-expanded="false">☰</button>
    </div>
  `;

  const navLinks = nav.querySelector('#nav-links');
  const menuToggle = nav.querySelector('#menu-toggle');

  mountSiteAccount(nav.querySelector('#site-account'), (strings) => {
    nav.setAttribute('aria-label', strings.menu);
    menuToggle.setAttribute('aria-label', strings.menu);
    nav.querySelector('#theme-toggle').setAttribute('aria-label', strings.theme);
    for (const item of navLinks.querySelectorAll('a[data-label]'))
      item.textContent = strings[item.dataset.label];
    navLinks.querySelector('.dp-language').setAttribute('aria-label', strings.language);
  });

  function setMenu(open) {
    navLinks.classList.toggle('open', open);
    menuToggle.setAttribute('aria-expanded', String(open));
  }
  menuToggle.addEventListener('click', () => setMenu(!navLinks.classList.contains('open')));
  navLinks.addEventListener('click', (event) => {
    if (event.target.closest('a')) setMenu(false);
    const choice = event.target.closest('[data-site-language]');
    if (choice) changeLanguage(choice.dataset.siteLanguage);
  });
  document.addEventListener('click', (event) => {
    if (!nav.contains(event.target)) setMenu(false);
  });
  nav.addEventListener('keydown', (event) => {
    if (event.key !== 'Escape' || !navLinks.classList.contains('open')) return;
    setMenu(false);
    menuToggle.focus();
  });

  syncThemeToggleIcon();
  window.addEventListener('llb1-theme-change', syncThemeToggleIcon);
}

/** Update the #theme-toggle button text (☀️/🌙) to match the active theme. */
function syncThemeToggleIcon() {
  const toggle = document.getElementById('theme-toggle');
  if (!toggle) return;
  const isDark =
    document.documentElement.getAttribute('data-theme') === 'dark' ||
    document.documentElement.getAttribute('data-bs-theme') === 'dark';
  toggle.textContent = isDark ? '☀️' : '🌙';
}

/**
 * Build and inject the page footer into the [data-site-footer] element.
 * Contains a copyright line with the dynamic year and navigation links.
 */
function renderFooter() {
  const footer = document.querySelector('[data-site-footer]');
  if (!footer) return;

  // The home page already lists every exercise above its footer.
  const items = getCurrentPage() === 'index.html' ? [] : NAV_ITEMS;
  const links = items
    .map(
      ({ href, label, key }) =>
        `<a class="link-secondary" href="${href}"${key ? ` data-i18n="${key}"` : ''}>${label}</a>`,
    )
    .join('');

  footer.innerHTML = `
    <div class="container d-flex flex-column flex-md-row justify-content-between align-items-center gap-3">
      <span class="text-secondary">© <span id="year"></span> Latvian B Games</span>
      ${links && `<nav class="small" aria-label="Latvian B">${links}</nav>`}
    </div>
    <p class="container small text-secondary mt-3 mb-0">
      <span data-i18n="common.wordSources">Ikdienas vārdu avoti:</span>
      <a class="link-secondary" href="https://tezaurs.lv">Tēzaurs.lv</a>,
      <a class="link-secondary" href="https://en.wiktionary.org">Wiktionary</a>,
      <a class="link-secondary" href="https://github.com/omwn/omw-data">Open Multilingual Wordnet</a>
      (<a class="link-secondary" href="https://creativecommons.org/licenses/by-sa/4.0/">CC BY-SA 4.0</a>)
    </p>
  `;
}

// --- Execute immediately on module import ---
renderNav();
renderFooter();
void loadLanguage();
