/**
 * page-init.js — Shared page bootstrapping script loaded on every page.
 * =====================================================================
 *
 * Responsibilities:
 *   1. Install global error handlers (window.onerror, unhandledrejection).
 *   2. Upgrade any data-icon placeholders to inline SVG icons.
 *   3. Set the copyright year in the footer.
 *   4. Ensure browser-tab favicon matches landing-page icon defaults.
 *   5. Show / hide an "Offline mode" banner based on navigator.onLine.
 *   6. Apply an anti-scroll-trap workaround for mobile Safari.
 *   7. Register the service worker (sw.js) and prompt for updates.
 */
import { installGlobalErrorHandlers } from '../src/lib/errors.js';
import { upgradeIcons } from '../src/lib/icon.js';
import { loadLanguage, t } from '../src/lib/i18n.js';

// --- Step 1–2: Global error handling & icon upgrade ---
installGlobalErrorHandlers();
upgradeIcons();

// --- Step 3: Dynamic copyright year ---
const yearEl = document.getElementById('year');
if (yearEl) {
  yearEl.textContent = new Date().getFullYear();
}

function ensureLandingPageFavicon() {
  // Keep page-defined icons when present; only add a fallback for pages without one.
  const faviconSelectors = ['link[rel="icon"]', 'link[rel="shortcut icon"]'];
  const existing = document.querySelectorAll(faviconSelectors.join(','));
  if (existing.length > 0) return;

  const iconHref = new URL('assets/icons/icon-192.png', document.baseURI).toString();
  const icon = document.createElement('link');
  icon.rel = 'icon';
  icon.type = 'image/png';
  icon.sizes = '192x192';
  icon.href = iconHref;
  document.head.append(icon);
}

ensureLandingPageFavicon();

// --- Step 5: Offline mode banner ---
const OFFLINE_BANNER_ID = 'llb1-offline';

/** Create the offline banner element if it doesn't already exist. */
function ensureOfflineBanner() {
  const existing = document.getElementById(OFFLINE_BANNER_ID);
  if (existing) return existing;
  if (!document.body && !document.documentElement) return null;
  const banner = document.createElement('div');
  banner.id = OFFLINE_BANNER_ID;
  banner.className = 'llb1-offline';
  banner.setAttribute('role', 'status');
  banner.setAttribute('aria-live', 'polite');
  void loadLanguage().then(() => (banner.textContent = t('common.offline')));
  (document.body || document.documentElement).appendChild(banner);
  return banner;
}

/** Show or hide the offline banner based on navigator.onLine. */
function updateOfflineBanner() {
  const banner = ensureOfflineBanner();
  if (!banner) return;
  const isOffline = typeof navigator !== 'undefined' && navigator.onLine === false;
  banner.hidden = !isOffline;
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', updateOfflineBanner, { once: true });
} else {
  updateOfflineBanner();
}

window.addEventListener('online', updateOfflineBanner);
window.addEventListener('offline', updateOfflineBanner);

/**
 * Anti-scroll-trap for mobile:
 * - Never cancel vertical swipes.
 * - Allow horizontal gestures (for sliders) to preventDefault.
 * - Runs on every element that can vertically scroll OR that might capture touches.
 */
(function () {
  // If any ancestor wrongly sets touch-action:none, neutralize it up the chain of likely containers.
  const neutralizeTouchAction = (el) => {
    for (let n = el; n; n = n.parentElement) {
      const ta = getComputedStyle(n).touchAction;
      if (ta && ta.includes('none')) n.style.touchAction = 'auto';
    }
  };

  // Find likely scrollable containers (no hard-coded class names needed)
  const candidates = Array.from(document.querySelectorAll('*')).filter((el) => {
    const cs = getComputedStyle(el);
    return /(auto|scroll)/.test(cs.overflowY) || /(auto|scroll)/.test(cs.overflow);
  });

  // Also include any big/fullscreen fixed elements that might eat touches
  const fullscreenFixed = Array.from(document.querySelectorAll('*')).filter((el) => {
    const cs = getComputedStyle(el);
    if (cs.position !== 'fixed') return false;
    const r = el.getBoundingClientRect();
    return (
      r.top <= 0 && r.left <= 0 && r.right >= window.innerWidth && r.bottom >= window.innerHeight
    );
  });

  const targets = [...new Set([...candidates, ...fullscreenFixed])];
  if (targets.length === 0) return;

  targets.forEach((el) => {
    // Encourage browsers (esp. iOS Safari) to treat vertical pan as the default
    el.style.webkitOverflowScrolling = 'touch';
    // Let vertical panning through; allow pinch-zoom
    if (!getComputedStyle(el).touchAction || getComputedStyle(el).touchAction === 'auto') {
      el.style.touchAction = 'pan-y pinch-zoom';
    }
    neutralizeTouchAction(el);

    let sx = 0,
      sy = 0;
    el.addEventListener(
      'touchstart',
      (e) => {
        const t = e.touches[0];
        sx = t.clientX;
        sy = t.clientY;
      },
      { passive: true },
    );

    el.addEventListener(
      'touchmove',
      (e) => {
        const t = e.touches[0];
        const dx = Math.abs(t.clientX - sx);
        const dy = Math.abs(t.clientY - sy);

        const isHorizontal = dx > dy;
        // Only suppress default for horizontal gestures (e.g., custom sliders).
        if (isHorizontal) {
          e.preventDefault(); // requires passive:false
        }
        // If the element itself cannot scroll vertically, let the event bubble so the page can scroll.
        // (Do NOT call preventDefault here.)
      },
      { passive: false },
    );
  });

  // Safety net: if the focused area still can't scroll and fills the screen exactly,
  // make sure there's ever-so-slight page scroll available to escape the trap.
  const root = document.scrollingElement || document.documentElement;
  if (root.scrollHeight <= root.clientHeight) {
    document.body.style.minHeight = 'calc(100dvh + 1px)';
  }
})();

// --- Step 7: Service Worker registration ---
// Register the service worker after the window has fully loaded
let updateAccepted = false;

async function showUpdatePrompt(registration) {
  await loadLanguage();
  if (document.getElementById('llb1-sw-update')) return;

  const banner = document.createElement('div');
  banner.id = 'llb1-sw-update';
  banner.className = 'llb1-sw-update';

  const text = document.createElement('span');
  text.textContent = t('common.updateReady');

  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = t('common.reload');
  button.addEventListener('click', () => {
    updateAccepted = true;
    // Another tab may have started the new version already; then only this page is old.
    if (registration.waiting) registration.waiting.postMessage({ type: 'SKIP_WAITING' });
    else window.location.reload();
  });

  banner.append(text, button);
  document.body.appendChild(banner);
}

window.addEventListener('load', () => {
  if (!('serviceWorker' in navigator)) return;

  let firstWorker = !navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // On a first visit the page is already current, and a reload could interrupt a round.
    if (firstWorker) {
      firstWorker = false;
      return;
    }
    if (updateAccepted) window.location.reload();
    // Accepted in another tab: this one may be in the middle of a round, so it decides itself.
    else void navigator.serviceWorker.ready.then(showUpdatePrompt);
  });

  navigator.serviceWorker
    .register('sw.js')
    .then((registration) => {
      if (registration.waiting) {
        showUpdatePrompt(registration);
      }

      registration.addEventListener('updatefound', () => {
        const newWorker = registration.installing;
        if (!newWorker) return;
        newWorker.addEventListener('statechange', () => {
          if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
            showUpdatePrompt(registration);
          }
        });
      });
    })
    .catch(() => {});
});
