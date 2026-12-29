/**
 * @file travel-tracker/loaders.js
 * Asset loaders for the Travel Tracker game.
 *
 * Fetches the route data and loads the raw SVG text of the Latvia map.
 */

import { assetUrl } from '../../lib/paths.js';
import { setTrustedHTML } from '../../lib/safeHtml.js';
import { t } from '../../lib/i18n.js';

export async function fetchJSON(path) {
  const url = assetUrl(path);
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  return res.json();
}

export async function loadText(path) {
  const url = assetUrl(path);
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) throw new Error(`Failed to load ${url}: ${res.status}`);
  return res.text();
}

export async function loadMap(selectors, mapPath) {
  const markup = await loadText(mapPath);
  setTrustedHTML(selectors.mapInner, markup);
  const svg = selectors.mapInner.querySelector('svg');
  if (!svg) {
    throw new Error('Latvia SVG missing');
  }

  let viewBox = { width: 800, height: 500 };
  svg.setAttribute('aria-label', t('travelTracker.map'));

  if (svg.hasAttribute('viewBox')) {
    const parts = svg.getAttribute('viewBox').split(/\s+/).map(Number);
    viewBox = { width: parts[2], height: parts[3] };
  } else {
    const w = Number(svg.getAttribute('width') || 800);
    const h = Number(svg.getAttribute('height') || 500);
    viewBox = { width: w, height: h };
    svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
  }

  const cityCoords = new Map();
  svg.querySelectorAll('[data-city]').forEach((node) => {
    const name = node.getAttribute('data-city');
    const cx = Number(node.getAttribute('cx') || node.getAttribute('x'));
    const cy = Number(node.getAttribute('cy') || node.getAttribute('y'));
    if (name && Number.isFinite(cx) && Number.isFinite(cy)) {
      cityCoords.set(name.trim(), { x: cx, y: cy });
    }
  });

  const overlaySvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  overlaySvg.setAttribute('viewBox', `0 0 ${viewBox.width} ${viewBox.height}`);
  overlaySvg.setAttribute('aria-hidden', 'true');
  overlaySvg.setAttribute('focusable', 'false');
  selectors.routeLayer.replaceChildren();
  selectors.routeLayer.appendChild(overlaySvg);
  selectors.bus.classList.add('travel-map__bus--hidden');

  return { overlaySvg, viewBox, cityCoords };
}
