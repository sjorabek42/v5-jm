import { useSyncExternalStore, useCallback } from 'react';
import { LANGUAGES, TRANSLATIONS, toNewUzbek } from './translations';

const STORAGE_KEY = 'app_language';
const listeners = new Set();

let currentLang = (() => {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved && LANGUAGES.some((l) => l.code === saved)) return saved;
  } catch {
    /* ignore */
  }
  return 'uz';
})();

// Keep <html lang="..."> synced for SEO & accessibility
if (typeof document !== 'undefined') {
  document.documentElement.lang = currentLang === 'uz-new' ? 'uz' : currentLang;
}

export function getLanguage() {
  return currentLang;
}

export function setLanguage(code) {
  if (!LANGUAGES.some((l) => l.code === code)) return;
  currentLang = code;
  try {
    localStorage.setItem(STORAGE_KEY, code);
  } catch {
    /* ignore */
  }
  if (typeof document !== 'undefined') {
    document.documentElement.lang = code === 'uz-new' ? 'uz' : code;
  }
  listeners.forEach((fn) => fn());
}

export function translate(key, lang = currentLang, params = null) {
  let text;
  if (lang === 'uz-new') {
    const uzText = TRANSLATIONS.uz[key] ?? TRANSLATIONS.en[key] ?? key;
    text = toNewUzbek(uzText);
  } else {
    text = TRANSLATIONS[lang]?.[key] ?? TRANSLATIONS.en[key] ?? TRANSLATIONS.uz[key] ?? key;
  }

  if (params && typeof text === 'string') {
    Object.entries(params).forEach(([k, v]) => {
      text = text.replace(new RegExp(`\\{\\{${k}\\}\\}`, 'g'), String(v));
    });
  }
  return text;
}

function subscribe(callback) {
  listeners.add(callback);
  return () => listeners.delete(callback);
}

export function useTranslation() {
  const lang = useSyncExternalStore(subscribe, getLanguage, () => 'uz');
  const t = useCallback((key, params) => translate(key, lang, params), [lang]);
  return { t, lang, setLanguage, languages: LANGUAGES };
}

export { LANGUAGES };
