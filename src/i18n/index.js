import { reactive } from 'vue';
import english from './en.json';
import legacyAliases from './legacy-aliases.json';

export const locales = [{ code: 'en', name: 'English' }];
const catalogs = { en: english };

function persistEnglish() {
  try {
    localStorage.setItem('floorplan:locale', 'en');
    localStorage.setItem('huxing-lang', 'en');
  } catch {}
}

export const localeState = reactive({ locale: 'en' });

export function setLocale(locale) {
  if (locale !== 'en') return;
  localeState.locale = 'en';
  document.documentElement.lang = 'en';
  document.documentElement.dir = 'ltr';
  persistEnglish();
  window.dispatchEvent(new CustomEvent('floorplan:locale-changed', { detail: 'en' }));
}

const missing = new Set();
export function t(id, params) {
  if (id === undefined || id === null) return '';
  const input = String(id);
  const key = Object.hasOwn(catalogs.en, input) ? input : legacyAliases[input.trim()];
  if (!key) { missing.add(input); return input; }
  let value = catalogs.en[key];
  if (typeof value !== 'string' || !value.trim()) value = input;
  if (params && typeof params === 'object')
    return value.replace(/\{([\w]+)\}/g, (_, param) => String(params[param] ?? `{${param}}`));
  return value;
}
export function missingTranslationKeys() { return [...missing].sort(); }
export function initLocale() {
  localeState.locale = 'en';
  document.documentElement.lang = 'en';
  document.documentElement.dir = 'ltr';
  persistEnglish();
}
