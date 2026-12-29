/**
 * i18n-format.js — Locale-aware number and date formatting.
 * ===========================================================
 * Thin wrappers around Intl.NumberFormat and Intl.DateTimeFormat that
 * auto-detect locale from the document language and degrade gracefully
 * when the Intl API is unavailable.
 *
 * Exports:
 *   formatNumber(value, locale, options)    — Format a number (e.g. "1,234").
 *   formatDateTime(value, locale, options)  — Format a Date (e.g. "3/21/2025, 2:30 PM").
 */

/**
 * Infer locale from document.documentElement.lang or navigator.language.
 * Falls back to 'en' if unavailable.
 * @returns {string}
 */
function getDefaultLocale() {
  if (typeof document !== 'undefined' && document.documentElement?.lang) {
    return document.documentElement.lang;
  }
  if (typeof navigator !== 'undefined' && navigator.language) {
    return navigator.language;
  }
  return 'en';
}

/**
 * Format number with locale-aware grouping (e.g., 1,000 or 1.000 depending on locale).
 * Falls back to string representation if Intl unavailable.
 * @param {number} value
 * @param {string} [locale] - BCP 47 language tag (defaults to document lang)
 * @param {object} [options] - Intl.NumberFormat options
 * @returns {string}
 */
export function formatNumber(value, locale = getDefaultLocale(), options = {}) {
  const number = Number(value);
  if (!Number.isFinite(number)) return String(value ?? '');
  if (typeof Intl === 'undefined' || !Intl.NumberFormat) return String(number);
  return new Intl.NumberFormat(locale, options).format(number);
}

/**
 * Format date/time with locale-aware formatting (e.g., "3/21/2025, 2:30 PM" in en-US).
 * Returns '—' for invalid/missing dates; falls back to toLocaleString if Intl unavailable.
 * @param {Date | string | number | null} value
 * @param {string} [locale] - BCP 47 language tag
 * @param {object} [options] - Intl.DateTimeFormat options
 * @returns {string}
 */
export function formatDateTime(value, locale = getDefaultLocale(), options = {}) {
  if (!value) return '—';
  const when = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(when.getTime())) return '—';
  if (typeof Intl === 'undefined' || !Intl.DateTimeFormat) {
    return when.toLocaleString();
  }
  const formatOptions = Object.keys(options).length
    ? options
    : { dateStyle: 'short', timeStyle: 'short' };
  return new Intl.DateTimeFormat(locale, formatOptions).format(when);
}
