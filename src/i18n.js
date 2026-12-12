/* ---------- Menu languages. The app is written in English; another language swaps what is on screen using a phrase
   list in public/lang/<code>.json ({"phrases": {"English": "translation"}, "prefixes": [["Export failed: ", "…"]],
   "patterns": [["^Day (\\d+)$", "दिन $1"]]}). A phrase that is missing simply stays in English.
   To add a language: write src/lang/<code>.json and add a line to LANGS. ---------- */
const LANGS = {
  en: { name: 'English', short: 'EN' },
  hi: { name: 'हिन्दी', short: 'हिं', en: 'Hindi' },
  ta: { name: 'தமிழ்', short: 'த', en: 'Tamil' },
  te: { name: 'తెలుగు', short: 'తె', en: 'Telugu' },
  bn: { name: 'বাংলা', short: 'বাং', en: 'Bengali' },
  mr: { name: 'मराठी', short: 'मरा', en: 'Marathi' },
  kn: { name: 'ಕನ್ನಡ', short: 'ಕ', en: 'Kannada' },
};
const LANG_BUILD = '__LANGHASH__';
const LANG_SOON = ['ગુજરાતી', 'മലയാളം', 'ਪੰਜਾਬੀ', 'ଓଡ଼ିଆ'];
const I18N = { lang: 'en', dict: null, orig: new WeakMap(), attrs: ['placeholder', 'aria-label', 'title'], obs: null, title0: document.title };
function langPick() {
  // ?lang=hi is the Hindi home page in search results (see worker/seo.js): open in that language for this visit
  try { const q = new URLSearchParams(location.search).get('lang'); if (q && LANGS[q]) return q; } catch (e) { }
  try { const s = localStorage.getItem('te-lang'); if (s && LANGS[s]) return s; } catch (e) { }
  const nav = (navigator.language || '').toLowerCase().split('-')[0];
  return LANGS[nav] ? nav : 'en'; // a phone set to Tamil, Hindi... starts in that language
}
function compileDict(d) {
  return { phrases: new Map(Object.entries(d.phrases || {}).map(([k, v]) => [k.replace(/\s+/g, ' ').trim(), v])), prefixes: d.prefixes || [], patterns: (d.patterns || []).map(([re, to]) => [new RegExp(re), to]) };
}
/* translate one string, keeping its surrounding spaces; null when there is nothing to change */
function trText(s) {
  const D = I18N.dict; if (!D || !s || !/[A-Za-z]/.test(s)) return null;
  const core = s.replace(/\s+/g, ' ').trim(); if (!core) return null;
  let out = D.phrases.get(core);
  if (out == null) for (const [re, to] of D.patterns) if (re.test(core)) { out = core.replace(re, to); break; }
  if (out == null) for (const [from, to] of D.prefixes) if (core.startsWith(from)) { const rest = core.slice(from.length); out = to + (D.phrases.get(rest) ?? rest); break; }
  if (out == null) return null;
  const lead = /^\s/.test(s) ? ' ' : '', trail = /\s$/.test(s) ? ' ' : '';
  return lead + out + trail;
}
const I18N_SKIP = 'script,style,textarea,[contenteditable],[data-noi18n],code,pre';
function trNode(n) {
  if (n.nodeType === 3) {
    const p = n.parentElement; if (!p || p.closest(I18N_SKIP)) return;
    const rec = I18N.orig.get(n), v = n.nodeValue;
    if (rec && v === rec.out) return;                 // our own translation
    const t = trText(v); I18N.orig.set(n, { src: v, out: t ?? v });
    if (t != null && t !== v) n.nodeValue = t;
    return;
  }
  if (n.nodeType !== 1 || n.matches(I18N_SKIP)) return;
  trAttrs(n);
  const w = document.createTreeWalker(n, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT, { acceptNode: x => x.nodeType === 1 && x.matches(I18N_SKIP) ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT });
  let x; while ((x = w.nextNode())) { if (x.nodeType === 1) trAttrs(x); else trNode(x); }
}
function trAttrs(el) {
  for (const a of I18N.attrs) {
    if (!el.hasAttribute(a)) continue;
    const key = 'i18n' + a.replace(/-./g, m => m[1].toUpperCase()), v = el.getAttribute(a);
    if (el.dataset[key + 'Out'] === v) continue;
    const t = trText(v); el.dataset[key] = v; el.dataset[key + 'Out'] = t ?? v;
    if (t != null && t !== v) el.setAttribute(a, t);
  }
}
/* back to English: put every original string back */
function trRestore() {
  const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT); let x;
  while ((x = w.nextNode())) {
    if (x.nodeType === 3) { const r = I18N.orig.get(x); if (r && x.nodeValue === r.out) x.nodeValue = r.src; I18N.orig.delete(x); continue; }
    for (const a of I18N.attrs) { const key = 'i18n' + a.replace(/-./g, m => m[1].toUpperCase()); if (x.dataset && key in x.dataset) { if (x.getAttribute(a) === x.dataset[key + 'Out']) x.setAttribute(a, x.dataset[key]); delete x.dataset[key]; delete x.dataset[key + 'Out']; } }
  }
}
function trStart() {
  if (I18N.obs) return;
  I18N.obs = new MutationObserver(list => {
    if (!I18N.dict) return;
    for (const m of list) {
      if (m.type === 'characterData') trNode(m.target);
      else if (m.type === 'attributes') { if (m.target.nodeType === 1 && !m.target.closest(I18N_SKIP)) trAttrs(m.target); }
      else m.addedNodes.forEach(trNode);
    }
  });
  I18N.obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: I18N.attrs });
}
async function langLoad(code) {
  const key = 'te-lang-' + code;
  try { const c = JSON.parse(localStorage.getItem(key) || 'null'); if (c && c.build === LANG_BUILD) return c.data; } catch (e) { }
  const r = await fetch('/lang/' + code + '.json'); if (!r.ok) throw new Error('HTTP ' + r.status);
  const data = await r.json();
  try { localStorage.setItem(key, JSON.stringify({ build: LANG_BUILD, data })); } catch (e) { }
  return data;
}
async function setLang(code, save = true) {
  if (!LANGS[code]) code = 'en';
  if (save) try { localStorage.setItem('te-lang', code); } catch (e) { }
  if (code === I18N.lang && (code === 'en' || I18N.dict)) return langButton();
  if (code === 'en') { I18N.dict = null; I18N.lang = 'en'; trRestore(); document.documentElement.lang = 'en'; document.title = I18N.title0; return langButton(); }
  let data; try { data = await langLoad(code); } catch (e) { toast('Couldn’t load that language. Check your connection and try again.'); return; }
  if (I18N.lang !== 'en') trRestore();
  I18N.dict = compileDict(data); I18N.lang = code; document.documentElement.lang = code;
  if (data.title) document.title = data.title;
  trStart(); trNode(document.body); langButton();
}
function langButton() { document.dispatchEvent(new Event('te-lang')); const b = $('#langBtn'); if (b) { b.querySelector('span').textContent = LANGS[I18N.lang].short; b.setAttribute('aria-label', 'Language: ' + LANGS[I18N.lang].name); } }
function langSheet() {
  const d = $('#langDlg'); if (!d) return;
  d.innerHTML = `<div class="ldlg-card" role="dialog" aria-modal="true" aria-labelledby="langT"><h3 id="langT" data-noi18n>Language · भाषा</h3>
    ${Object.entries(LANGS).map(([k, L]) => `<button class="lrow ${k === I18N.lang ? 'on' : ''}" data-act="lang" data-code="${k}" data-noi18n><b>${L.name}</b>${L.en ? `<small>${L.en}</small>` : ''}${k === I18N.lang ? '<i>✓</i>' : ''}</button>`).join('')}
    <p class="small muted">More languages coming soon: <span data-noi18n>${LANG_SOON.join(' · ')}</span></p>
    <button class="btn" data-act="langClose">Close</button></div>`;
  d.hidden = false; trNode(d);
  d.querySelector('.lrow.on, .lrow')?.focus();
}
A.langMenu = () => langSheet();
A.lang = d => { $('#langDlg').hidden = true; setLang(d.code); };
A.langClose = () => { $('#langDlg').hidden = true; };
document.addEventListener('keydown', e => { if (e.key === 'Escape' && $('#langDlg') && !$('#langDlg').hidden) $('#langDlg').hidden = true; });
document.addEventListener('click', e => { if (e.target.id === 'langDlg') e.target.hidden = true; });
