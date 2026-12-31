// Copy lives in i18n/*.json. Language never touches the town or its seed.
export const LANGS = ['en', 'pt-BR', 'es'];
const STORE = 'nosferatown.lang';
let words = {};
let current = 'en';

export function matchLang(tag) {
  const t = String(tag ?? '').toLowerCase();
  if (t.startsWith('pt')) return 'pt-BR';
  if (t.startsWith('es')) return 'es';
  if (t.startsWith('en')) return 'en';
  return null;
}

export function firstLang(param, saved, preferred) {
  for (const tag of [param, saved, ...(preferred ?? [])]) {
    const hit = matchLang(tag);
    if (hit) return hit;
  }
  return 'en';
}

export function initialLang() {
  let saved = null;
  try { saved = localStorage.getItem(STORE); } catch { /* storage can be blocked */ }
  return firstLang(new URLSearchParams(location.search).get('lang'), saved, navigator.languages);
}

export async function useLang(lang, { save = false } = {}) {
  const res = await fetch(new URL(`../i18n/${lang}.json`, import.meta.url));
  if (!res.ok) throw new Error(`missing language file: ${lang}`);
  words = await res.json();
  current = lang;
  if (save) try { localStorage.setItem(STORE, lang); } catch { /* storage can be blocked */ }
  apply(document);
}

export const lang = () => current;

export function t(key, values = {}) {
  return (words[key] ?? key).replace(/\{(\w+)\}/g, (m, name) => values[name] ?? m);
}

function apply(root) {
  document.documentElement.lang = current;
  document.title = t('meta.title');
  for (const m of document.querySelectorAll('meta[data-copy]')) m.content = t(m.dataset.copy);
  for (const el of root.querySelectorAll('[data-text]')) el.textContent = t(el.dataset.text);
  for (const el of root.querySelectorAll('[data-label]')) {
    const label = t(el.dataset.label);
    el.setAttribute('aria-label', label);
    if (el.matches('button, a')) el.title = label;
  }
  // Sentences with a link inside: the link keeps its own text, the sentence flows around it.
  for (const el of root.querySelectorAll('[data-rich]')) {
    const link = el.querySelector('a');
    const [before, after] = t(el.dataset.rich).split(/\{\w+\}/);
    el.replaceChildren(before, link, after ?? '');
  }
}
