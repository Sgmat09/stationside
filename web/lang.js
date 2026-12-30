// Screen texts. In the code they are written in English inside T(): T('Working'), or with values: T`${n} rooms`. The key of the second one is
// "{0} rooms". web/lang/<code>.json gives the translation of each key (values may change place: "{1} … {0}"). A missing key stays in English.
'use strict';
const LANG = { code: 'en', words: {}, missing: new Set() };
function T(s, ...v) {
  const key = typeof s === 'string' ? s : s.reduce((a, b, i) => a+'{'+(i-1)+'}'+b), t = LANG.words[key];
  if (t === undefined && LANG.code !== 'en') LANG.missing.add(key);
  return typeof s === 'string' ? t ?? key : (t ?? key).replace(/\{(\d+)\}/g, (m, i) => i < v.length ? String(v[i]) : m);
}

// The fixed texts of index.html: every element marked data-t has its text, title and aria-label translated once the page is loaded (words.js has
// then run). Only an element without children has its text replaced.
function translatePage() {
  document.documentElement.lang = LANG.code;
  for (const e of document.querySelectorAll('[data-t]')) {
    if (!e.children.length && /\p{L}/u.test(e.textContent)) e.textContent = T(e.textContent);
    for (const a of ['title', 'aria-label']) if (e.hasAttribute(a)) e.setAttribute(a, T(e.getAttribute(a)));
  }
}
document.addEventListener('DOMContentLoaded', translatePage);
