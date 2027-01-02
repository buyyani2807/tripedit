'use strict';
/* ---------- older iPhones (iOS 13 to 14.4): Web Audio only under webkit names, decodeAudioData only with callbacks,
   no Blob.arrayBuffer. Fill those in once so every song, sound and video-audio path works there too. Newer browsers skip this. */
(() => {
  const w = typeof window !== 'undefined' ? window : null; if (!w) return;
  const prom = C => {
    const p = C && C.prototype, orig = p && p.decodeAudioData; if (!orig || orig._te) return;
    p.decodeAudioData = function (buf, ok, bad) {
      return new Promise((res, rej) => {
        let done = false; const yes = b => { if (done) return; done = true; ok && ok(b); res(b); }, no = e => { if (done) return; done = true; bad && bad(e); rej(e || new Error('Audio could not be decoded')); };
        try { const r = orig.call(this, buf, yes, no); if (r && typeof r.then === 'function') r.then(yes, no); } catch (e) { no(e); }
      });
    };
    p.decodeAudioData._te = true;
  };
  if (!w.OfflineAudioContext && w.webkitOfflineAudioContext) {
    w.OfflineAudioContext = w.webkitOfflineAudioContext; prom(w.OfflineAudioContext);
    // there startRendering() returns nothing and hands the result to a "complete" event: without this a reel's sound mix never finishes
    const p = w.OfflineAudioContext.prototype, sr = p.startRendering;
    if (sr && !sr._te) { p.startRendering = function () { return new Promise((res, rej) => { this.addEventListener('complete', e => res(e.renderedBuffer), { once: true }); try { const r = sr.call(this); if (r && typeof r.then === 'function') r.then(res, rej); } catch (e) { rej(e); } }); }; p.startRendering._te = true; }
  }
  // new AudioBuffer({...}) is refused there ("Illegal constructor"): make one through a small offline context instead
  try { new w.AudioBuffer({ length: 1, sampleRate: 44100 }); } catch (e) {
    if (w.OfflineAudioContext && w.AudioBuffer) { const AB = w.AudioBuffer; let mk = null; const F = function (o) { mk = mk || new w.OfflineAudioContext(1, 1, 44100); return mk.createBuffer(o.numberOfChannels || 1, o.length, o.sampleRate); }; F.prototype = AB.prototype; w.AudioBuffer = F; }
  }
  if (!w.AudioContext && w.webkitAudioContext) { const W = w.webkitAudioContext; w.AudioContext = function () { return new W(); }; w.AudioContext.prototype = W.prototype; prom(W); }
  if (w.Blob && !Blob.prototype.arrayBuffer) Blob.prototype.arrayBuffer = function () { return new Response(this).arrayBuffer(); };
})();
const APP_BUILD = '__BUILD__'; // filled in by build.sh: shows which version a phone is running
/* ---------- type: Plus Jakarta Sans for display, Inter for UI, Noto Sans for Indian scripts (all self-hosted in /fonts) ---------- */
const FONT_UI = '"Inter","Indic",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
const FONT_DISPLAY = '"Jakarta","Inter","Indic",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif';
/* canvas text only uses a web font once it has loaded, so load the faces (and the script subsets the text needs) before drawing */
async function fontsFor(text = '') { if (!document.fonts?.load) return; const t = (text || '') + 'Aa₹0'; try { await Promise.race([Promise.all([...['500', '700', '800'].map(w => document.fonts.load(`${w} 40px Jakarta`, t)), document.fonts.load('600 40px Inter', t), /[\u0900-\u0DFF]/.test(text) ? document.fonts.load('700 40px Indic', text.replace(/[^\u0900-\u0DFF\s]/g, '')) : 0]), new Promise(r => setTimeout(r, 4000))]); } catch (e) { } }
/* ---------- small helpers ---------- */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
const sleep = ms => new Promise(r => setTimeout(r, ms));
const uid = () => Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-5);
const plural = (n, w, p) => `${n} ${n === 1 ? w : (p || w + 's')}`;
const H = 3600e3, MIN = 60e3;
/* Times are kept as "wall clock written as UTC" so a photo taken at 14:30 local time shows 14:30 anywhere. */
const dayKeyOf = ms => new Date(ms - 3 * H).toISOString().slice(0, 10); // a photo at 1am still belongs to the evening before (guess)
const fmtDay = key => { const [y, m, d] = key.slice(0, 10).split('-').map(Number); // events: "2026-12-12~2" is that day's 2nd chapter
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' }); };
const fmtTime = ms => new Date(ms).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });
const fmtMonth = ms => new Date(ms).toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
const utcToWall = ms => ms - new Date(ms).getTimezoneOffset() * MIN; // guess: the device's time zone
function mulberry32(a) { return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function haversine(a, b, c, d) { const R = 6371, r = Math.PI / 180; const x = Math.sin((c - a) * r / 2) ** 2 + Math.cos(a * r) * Math.cos(c * r) * Math.sin((d - b) * r / 2) ** 2; return 2 * R * Math.asin(Math.sqrt(x)); }
function once(el, ev, ms = 8000) {
  return new Promise((res, rej) => {
    const t = setTimeout(() => { cleanup(); rej(new Error('timeout ' + ev)); }, ms);
    const ok = () => { cleanup(); res(); }, bad = () => { cleanup(); rej(new Error('This video format cannot be played in this browser.')); };
    const cleanup = () => { clearTimeout(t); el.removeEventListener(ev, ok); el.removeEventListener('error', bad); };
    el.addEventListener(ev, ok); el.addEventListener('error', bad);
  });
}
function toast(msg, ms = 2600) { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toast.t); toast.t = setTimeout(() => t.classList.remove('on'), ms); }

/* ---------- storage: IndexedDB with an in-memory fallback ---------- */
const DB = (() => {
  const mem = { projects: new Map(), blobs: new Map(), thumbs: new Map() };
  let dbp = null, ok = true, opened = false;
  /* iPhones can shut Safari's storage process while the page is in the background (behind the Files or Photos picker, say).
     The open database is then dead for good: every read and save fails with "Connection to Indexed Database server lost"
     (WebKit bugs 277615, 309386). So a lost connection is dropped and the work is done once more on a fresh one. */
  const lost = e => !!e && (/^(InvalidStateError|UnknownError)$/.test(e.name) || /connection|server lost|clos(ed|ing)/i.test(e.message || ''));
  function open() {
    if (!dbp) dbp = new Promise((res, rej) => {
      try {
        const r = indexedDB.open('tripedit', 1);
        r.onupgradeneeded = () => { const d = r.result; for (const s of ['projects', 'blobs', 'thumbs']) if (!d.objectStoreNames.contains(s)) d.createObjectStore(s); };
        r.onsuccess = () => { const d = r.result; opened = true; d.onclose = () => { dbp = null; }; res(d); }; r.onerror = () => rej(r.error);
      } catch (e) { rej(e); }
    }).catch(e => { if (opened) { dbp = null; throw e; } ok = false; return null; }); // worked before: report it, never fall back to memory and lose saves quietly
    return dbp;
  }
  async function retry(job) { // job(db): db is null when this browser has no storage
    const p = open();
    try { return await job(await p); }
    catch (e) { if (!lost(e)) throw e; if (dbp === p) dbp = null; return job(await open()); }
  }
  const run = (store, mode, fn) => retry(d => {
    if (!d) return fn(null, mem[store]);
    return new Promise((res, rej) => {
      const t = d.transaction(store, mode); const s = t.objectStore(store); let out;
      const r = fn(s); if (r && 'onsuccess' in r) r.onsuccess = () => { out = r.result; };
      t.oncomplete = () => res(out); t.onerror = t.onabort = () => rej(t.error || new Error('Storage error'));
    });
  });
  const range = p => IDBKeyRange.bound(p, p + '￿');
  return {
    get ok() { return ok; },
    open,
    get: (st, k) => run(st, 'readonly', (s, m) => s ? s.get(k) : m.get(k)),
    has: async (st, k) => !!await run(st, 'readonly', (s, m) => s ? s.count(k) : m.has(k)),
    put: (st, k, v) => run(st, 'readwrite', (s, m) => { if (s) return s.put(v, k); m.set(k, v); }),
    putMany: (st, kv) => run(st, 'readwrite', (s, m) => { for (const [k, v] of kv) s ? s.put(v, k) : m.set(k, v); }), // one transaction: far faster than one per file
    del: (st, k) => run(st, 'readwrite', (s, m) => { if (s) return s.delete(k); m.delete(k); }),
    delPrefix: (st, p) => run(st, 'readwrite', (s, m) => { if (s) return s.delete(range(p)); for (const k of [...m.keys()]) if (k.startsWith(p)) m.delete(k); }),
    all: st => run(st, 'readonly', (s, m) => s ? s.getAll() : [...m.values()]),
    entries: (st, p) => retry(d => {
      if (!d) return [...mem[st]].filter(([k]) => k.startsWith(p));
      return new Promise((res, rej) => {
        const out = []; const t = d.transaction(st, 'readonly'); const c = t.objectStore(st).openCursor(range(p));
        c.onsuccess = () => { const cur = c.result; if (cur) { out.push([cur.key, cur.value]); cur.continue(); } };
        t.oncomplete = () => res(out); t.onerror = t.onabort = () => rej(t.error || new Error('Storage error'));
      });
    }),
  };
})();

/* ---------- metadata ---------- */
function parseExifDate(s) {
  const m = /^(\d{4}):(\d{2}):(\d{2}) (\d{2}):(\d{2}):(\d{2})/.exec(s || ''); if (!m) return null;
  const [y, mo, d, h, mi, se] = m.slice(1).map(Number); if (y < 1990 || mo < 1 || mo > 12 || d < 1) return null;
  return Date.UTC(y, mo - 1, d, h, mi, se);
}
function dateFromName(name) {
  const m = /(20\d{2})[-_.]?(\d{2})[-_.]?(\d{2})[ _T-]{0,3}(?:at )?(\d{2})[.:_-]?(\d{2})[.:_-]?(\d{2})/.exec(name); if (!m) return null;
  const [y, mo, d, h, mi, se] = m.slice(1).map(Number);
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || h > 23 || mi > 59 || se > 59) return null;
  return Date.UTC(y, mo - 1, d, h, mi, se);
}
async function readJpegMeta(file) {
  const buf = await file.slice(0, 256 * 1024).arrayBuffer(); const v = new DataView(buf); const out = {};
  try {
    if (v.getUint16(0) !== 0xFFD8) return out;
    let off = 2;
    while (off + 4 < v.byteLength) {
      const mk = v.getUint16(off); if ((mk & 0xFF00) !== 0xFF00) break;
      const len = v.getUint16(off + 2);
      if (mk === 0xFFE1 && v.getUint32(off + 4) === 0x45786966) return parseTiff(v, off + 10);
      if (mk === 0xFFDA) break; off += 2 + len;
    }
  } catch (e) { }
  return out;
}
function parseTiff(v, t) {
  const out = {};
  try {
    const le = v.getUint16(t) === 0x4949;
    const u16 = o => v.getUint16(t + o, le), u32 = o => v.getUint32(t + o, le);
    const ifd = o => { const n = u16(o), tags = {}; for (let i = 0; i < n; i++) { const e = o + 2 + i * 12; tags[u16(e)] = { type: u16(e + 2), count: u32(e + 4), vo: e + 8 }; } return tags; };
    const val = tag => {
      if (!tag) return; const { type, count, vo } = tag; const sz = { 1: 1, 2: 1, 3: 2, 4: 4, 5: 8, 7: 1, 9: 4, 10: 8 }[type] || 1;
      const p = sz * count > 4 ? u32(vo) : vo;
      if (type === 2) { let s = ''; for (let i = 0; i < count - 1; i++) { const c = v.getUint8(t + p + i); if (!c) break; s += String.fromCharCode(c); } return s; }
      if (type === 3) return u16(p); if (type === 4) return u32(p);
      if (type === 5) { const a = []; for (let i = 0; i < count; i++) a.push(u32(p + i * 8) / (u32(p + i * 8 + 4) || 1)); return a; }
      return v.getUint8(t + p);
    };
    const i0 = ifd(u32(4));
    out.orientation = val(i0[0x112]);
    let dt = val(i0[0x132]);
    if (i0[0x8769]) { const ex = ifd(val(i0[0x8769])); dt = val(ex[0x9003]) || val(ex[0x9004]) || dt; }
    if (dt) { const ms = parseExifDate(dt); if (ms) out.time = ms; }
    if (i0[0x8825]) {
      const g = ifd(val(i0[0x8825])); const la = val(g[2]), lo = val(g[4]);
      if (la && lo) { const f = a => a[0] + a[1] / 60 + a[2] / 3600; let lat = f(la), lon = f(lo); if (val(g[1]) === 'S') lat = -lat; if (val(g[3]) === 'W') lon = -lon; if (isFinite(lat) && isFinite(lon) && (lat || lon)) { out.lat = lat; out.lon = lon; } }
    }
  } catch (e) { }
  return out;
}
/* iPhone photos picked with Format: Current arrive as HEIC, with the date and place in an "Exif" item. The file's meta box lists
   its items (iinf) and where each one's bytes are (iloc). Without this, every such photo looked taken at the moment it was added. */
async function readHeicMeta(file) {
  try {
    const box = (v, o) => { let len = v.getUint32(o), h = 8; if (len === 1) { len = Number(v.getBigUint64(o + 8)); h = 16; } else if (len === 0) len = v.byteLength - o; return { type: String.fromCharCode(v.getUint8(o + 4), v.getUint8(o + 5), v.getUint8(o + 6), v.getUint8(o + 7)), start: o + h, end: o + len, len }; };
    const kids = (v, from, to) => { const out = {}; for (let o = from; o + 8 <= to;) { const b = box(v, o); if (b.len < 8) break; out[b.type] = b; o = b.end; } return out; };
    for (let off = 0, k = 0; k < 16 && off + 16 <= file.size; k++) {
      const hv = new DataView(await file.slice(off, off + 16).arrayBuffer()), head = box(hv, 0), len = hv.getUint32(0) ? head.len : file.size - off; // size 0: runs to the end of the file
      if (head.type !== 'meta') { if (len < 8) break; off += len; continue; }
      const v = new DataView(await file.slice(off, off + Math.min(len, 4e6)).arrayBuffer()), m = kids(v, head.start + 4, v.byteLength); if (!m.iinf || !m.iloc) break;
      const uint = (o, n) => n === 2 ? v.getUint16(o) : n === 4 ? v.getUint32(o) : n === 8 ? Number(v.getBigUint64(o)) : 0;
      // which item is the Exif one
      let id = null; const wide = v.getUint8(m.iinf.start) ? 4 : 2;
      for (let o = m.iinf.start + 4 + wide; o + 8 <= m.iinf.end;) { const b = box(v, o); if (b.len < 8) break; const n = v.getUint8(b.start) >= 3 ? 4 : 2; if (v.getUint32(b.start + 4 + n + 2) === 0x45786966) { id = uint(b.start + 4, n); break; } o = b.end; }
      if (id == null) break;
      // where its bytes are
      const ver = v.getUint8(m.iloc.start), z = v.getUint8(m.iloc.start + 4), z2 = v.getUint8(m.iloc.start + 5), oS = z >> 4, lS = z & 15, bS = z2 >> 4, iS = ver ? z2 & 15 : 0, w = ver < 2 ? 2 : 4;
      let o = m.iloc.start + 6; const count = uint(o, w); o += w;
      for (let i = 0; i < count; i++) {
        const item = uint(o, w); o += w; const how = ver ? v.getUint16(o) & 15 : 0; if (ver) o += 2; o += 2;
        const base = uint(o, bS); o += bS; const n = v.getUint16(o); o += 2;
        if (item === id && n && !how) { const at = base + uint(o + iS, oS), size = uint(o + iS + oS, lS), e = new DataView(await file.slice(at, at + Math.min(size, 1e6)).arrayBuffer()); return parseTiff(e, 4 + e.getUint32(0)); }
        o += n * (iS + oS + lS);
      }
      break;
    }
  } catch (e) { }
  return {};
}
async function readMovMeta(file) {
  const out = {}; let off = 0;
  try {
    for (let k = 0; k < 64 && off + 8 <= file.size; k++) {
      const h = new DataView(await file.slice(off, off + 16).arrayBuffer());
      let len = h.getUint32(0); const type = String.fromCharCode(h.getUint8(4), h.getUint8(5), h.getUint8(6), h.getUint8(7));
      if (len === 1) len = Number(h.getBigUint64(8)); else if (len === 0) len = file.size - off;
      if (type === 'moov') { parseMoov(new Uint8Array(await file.slice(off, off + Math.min(len, 6e6)).arrayBuffer()), out); break; }
      if (len < 8) break; off += len;
    }
  } catch (e) { }
  return out;
}
function parseMoov(b, out) {
  const txt = new TextDecoder('latin1').decode(b);
  if (txt.includes('mp4-muxer-hdlr')) out.reel = true; // a video TripEdit exported itself (the name mp4-muxer gives its tracks)
  const cd = /creationdate[\s\S]{0,80}?(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})/.exec(txt); // Apple: local time with offset
  if (cd) { const [y, mo, d, hh, mi, s] = cd.slice(1).map(Number); out.time = Date.UTC(y, mo - 1, d, hh, mi, s); out.src = 'video'; }
  const i = txt.indexOf('mvhd');
  if (!out.time && i > 0) {
    const dv = new DataView(b.buffer, b.byteOffset + i + 4); const ver = dv.getUint8(0);
    const secs = ver === 1 ? Number(dv.getBigUint64(4)) : dv.getUint32(4);
    const ms = (secs - 2082844800) * 1000; if (ms > 946684800000) { out.time = utcToWall(ms); out.src = 'video'; }
  }
  // length and picture size from the header, for when a phone won't open the video itself (see openVideo)
  if (i > 0) { const dv = new DataView(b.buffer, b.byteOffset + i + 4), v1 = dv.getUint8(0) === 1, ts = dv.getUint32(v1 ? 20 : 12), du = v1 ? Number(dv.getBigUint64(24)) : dv.getUint32(16); if (ts > 0 && du > 0) out.dur = du / ts; }
  for (let j = txt.indexOf('tkhd'); j > 0 && !out.w; j = txt.indexOf('tkhd', j + 4)) {
    const dv = new DataView(b.buffer, b.byteOffset + j + 4), m = dv.getUint8(0) === 1 ? 52 : 40; if (m + 44 > dv.byteLength) break;
    const w = dv.getUint32(m + 36) / 65536, h = dv.getUint32(m + 40) / 65536, turned = dv.getInt32(m) === 0 && dv.getInt32(m + 4) !== 0; // a 90/270 degree matrix: shown on its side
    if (w > 0 && h > 0) { out.w = Math.round(turned ? h : w); out.h = Math.round(turned ? w : h); }
  }
  const li = Math.max(txt.indexOf('\xa9xyz'), txt.indexOf('ISO6709'));
  if (li > 0) { const m = /([+-]\d{1,2}\.\d+)([+-]\d{1,3}\.\d+)/.exec(txt.slice(li, li + 300)); if (m) { out.lat = +m[1]; out.lon = +m[2]; } }
}

/* ---------- decoding ---------- */
async function decodeImage(blob) {
  try { return await createImageBitmap(blob, { imageOrientation: 'from-image' }); } catch (e) { }
  try { return await createImageBitmap(blob); } catch (e) { }
  const url = URL.createObjectURL(blob);
  try { const im = new Image(); im.src = url; await im.decode(); return im; }
  catch (e) { throw new Error(/heic|heif/i.test(blob.type || '') ? 'This browser can’t read HEIC photos. Open TripEdit in Safari, or export as JPEG.' : 'This file couldn’t be read as a photo.'); }
  finally { setTimeout(() => URL.revokeObjectURL(url), 1000); }
}
const srcW = s => s.videoWidth || s.naturalWidth || s.width, srcH = s => s.videoHeight || s.naturalHeight || s.height;
function canvasOf(w, h) { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(h)); return c; }
/* ---------- iPhone/iPad media: Safari only lets a page start sound and video from a tap, so the reel buttons "bless" an audio context and a few video elements during the tap, and the players use those ---------- */
const IOS = /iP(hone|od|ad)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const MEDIA = { ac: null, pool: [] };
/* ---------- crash guard ----------
   On an iPhone, Safari closes a page that uses too much memory and reloads it. If the same heavy work starts again on the
   reload, the page closes again until Safari gives up ("A problem repeatedly occurred"). tripedit:alive is set while the
   page is on screen and cleared when it is hidden or closed the normal way, so finding it set at start means the last
   visit was closed by the phone. tripedit:heavy names the clip a background check (sound, steadying, faces) was working
   on: that check is then skipped for that clip from now on, and the rest carry on. Heavy checks also run one at a time. */
const CRASH = (() => {
  const r = { crashed: false, culprit: null };
  try {
    r.crashed = localStorage.getItem('tripedit:alive') === '1';
    const h = localStorage.getItem('tripedit:heavy');
    if (r.crashed && h) { r.culprit = h; const sk = JSON.parse(localStorage.getItem('tripedit:heavySkip') || '[]'); if (!sk.includes(h)) sk.push(h); localStorage.setItem('tripedit:heavySkip', JSON.stringify(sk.slice(-80))); }
    localStorage.removeItem('tripedit:heavy');
  } catch (e) { }
  return r;
})();
const aliveMark = on => { try { if (on) localStorage.setItem('tripedit:alive', '1'); else localStorage.removeItem('tripedit:alive'); } catch (e) { } };
aliveMark(document.visibilityState !== 'hidden');
document.addEventListener('visibilitychange', () => aliveMark(document.visibilityState !== 'hidden'));
addEventListener('pagehide', () => aliveMark(false)); addEventListener('pageshow', () => aliveMark(document.visibilityState !== 'hidden'));
const heavySkipped = (job, id) => { try { return JSON.parse(localStorage.getItem('tripedit:heavySkip') || '[]').includes(job + ':' + id); } catch (e) { return false; } };
let heavyQ = Promise.resolve();
function heavyStep(job, id, fn) {
  const run = heavyQ.then(async () => {
    try { localStorage.setItem('tripedit:heavy', job + ':' + id); } catch (e) { }
    try { return await fn(); } finally { try { localStorage.removeItem('tripedit:heavy'); } catch (e) { } }
  });
  heavyQ = run.catch(() => { }); return run;
}
function mediaUnlock(n = 8) {
  try {
    if (!MEDIA.ac || MEDIA.ac.state === 'closed') MEDIA.ac = new AudioContext({ latencyHint: 'playback' });
    const ac = MEDIA.ac; ac.resume().catch(() => { });
    const s = ac.createBufferSource(); s.buffer = ac.createBuffer(1, 1, ac.sampleRate); s.connect(ac.destination); s.start(0); // a silent blip, which is what unlocks sound on older iPhones
  } catch (e) { }
  blessVideos(n);
}
// video elements played (with nothing in them) during a tap: Safari then lets the page play them later without a tap
function blessVideos(n = 8) { while (MEDIA.pool.length < n) { const v = newVideo(); v.play().catch(() => { }); MEDIA.pool.push(v); } }
function newVideo() { const v = document.createElement('video'); v.muted = true; v.defaultMuted = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('muted', ''); v.preload = 'auto'; return v; }
const takeVideo = () => { const v = MEDIA.pool.pop() || newVideo(); v.muted = true; v.playbackRate = v.defaultPlaybackRate = 1; return v; };
function giveVideo(v) { if (!v) return; try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) { } if (!v._wired && MEDIA.pool.length < 12) MEDIA.pool.push(v); } // a video wired into an old audio context can't be reused for sound
function takeAC(opt = {}) { const ac = MEDIA.ac; MEDIA.ac = null; if (ac && ac.state !== 'closed') return ac; return new AudioContext({ latencyHint: 'playback', ...opt }); }
// Safari caps the memory all canvases may use and frees it late, so canvases we are done with are shrunk to nothing right away
function freeCanvas(c) { try { if (c && typeof HTMLCanvasElement !== 'undefined' && c instanceof HTMLCanvasElement) c.width = c.height = 0; else c?.close?.(); } catch (e) { } }
// iPhones sometimes don't load a video that hasn't been played yet; a quick play and pause nudges it
async function vidReady(v, ms = 15000) {
  if (v.readyState >= 2) return;
  const k = setTimeout(() => { if (v.readyState < 2) { v._nudge = true; v.play().then(() => { if (v._nudge) v.pause(); }, () => { }); } }, 2000);
  try { await once(v, 'loadeddata', ms); } finally { clearTimeout(k); v._nudge = false; }
}
// a seek for reading one frame: if the frame hasn't come after 1.5 s, an iPhone gets the same play-and-pause nudge
async function seekFrame(v, t, ms) {
  const k = setTimeout(() => { v._nudge = true; v.play().then(() => { if (v._nudge) v.pause(); v.currentTime = t; }, () => { }); }, 1500);
  v.currentTime = t;
  try { await once(v, 'seeked', ms); } finally { clearTimeout(k); if (v._nudge) { v._nudge = false; v.pause(); } }
}
/* opens a video for reading its frames (Reel Studio, trip import). An iPhone may not start loading a video until it is played:
   Safari can skip preloading (Low Power or Low Data Mode, memory pressure), and only lets a page play a video it was handed
   during a tap. So on iPhones the element comes from the pool blessed in the last tap (the Choose / Make taps bless it), it gets
   a muted play after 1 s with nothing loaded (3 s elsewhere), and a failure says what state it was in, so a screenshot shows why.
   Dec 19: an iPhone 13 gave "timeout loadedmetadata" for every video. Give the element back with shutVideo(). */
async function openVideo(url, ms = 15000) {
  const v = IOS ? takeVideo() : newVideo(); let tried = '';
  v.src = url;
  const k = setTimeout(() => { if (v.readyState >= 1) return; v._nudge = true; tried = 'no answer to play'; v.play().then(() => { tried = 'played'; if (v._nudge) v.pause(); }, e => { tried = e?.name || 'play refused'; }); }, IOS ? 1000 : 3000);
  try { await once(v, 'loadedmetadata', ms); v.pause(); return v; } // a blessed element may still have its blessing play() pending: it would start playing
  catch (e) {
    const why = /format/.test(e.message) ? e.message : `This video didn’t open on this phone (ready ${v.readyState}, net ${v.networkState}${v.error ? ', error ' + v.error.code : ''}${tried ? ', ' + tried : ''}).`;
    shutVideo(v); throw new Error(why);
  } finally { clearTimeout(k); if (v._nudge) { v._nudge = false; v.pause(); } }
}
function shutVideo(v) { if (!v) return; if (IOS) return giveVideo(v); try { v.pause(); v.removeAttribute('src'); v.load(); } catch (e) { } }
// true when a 2D canvas has lost its memory (iPhones do this under memory pressure): drawing then does nothing and reads come back see-through.
// Only ask about canvases that were just painted with something opaque. The pixel read is for iPhones only: Chrome may move a canvas that is read often off the GPU.
function canvasLost(ctx, read) {
  try { if (ctx.isContextLost?.()) return true; if (!read) return false; const c = ctx.canvas; return ctx.getImageData(c.width >> 1, c.height >> 1, 1, 1).data[3] === 0; }
  catch (e) { return e?.name !== 'SecurityError'; }
}
function makeRecorder(stream, mime, opt) {
  let rec; try { rec = new MediaRecorder(stream, mime ? { mimeType: mime, ...opt } : opt); } catch (e) { }
  if (!rec) try { rec = new MediaRecorder(stream, opt); } catch (e) { }
  return keepRec(rec || new MediaRecorder(stream), stream);
}
// Hold on to a recording's stream and tracks until it stops. If they are only kept in a local variable, iPhone Safari can
// garbage-collect the canvas capture a few seconds in: the picture then freezes on one frame while the sound records on.
const REC_KEEP = new Set();
function keepRec(rec, stream) { const k = { rec, stream, tracks: stream.getTracks() }; REC_KEEP.add(k); rec.addEventListener('stop', () => setTimeout(() => REC_KEEP.delete(k), 1000)); return rec; }
const recType = (rec, mime) => (rec.mimeType || mime || (IOS ? 'video/mp4' : 'video/webm')).split(';')[0];
// Safari has had bugs joining timed chunks, so on iPhones the recorder hands over the whole video at the end
const recStart = rec => IOS ? rec.start() : rec.start(1000);

/* ---------- recording a reel from a canvas ----------
   iPhone Safari's MediaRecorder kept only the first 10 seconds of picture from canvas.captureStream (sound ran on), in
   both Reel Studio and Trip highlights, Dec 2026. So on iPhones the picture and sound are encoded with WebCodecs
   (VideoEncoder H.264 + AudioEncoder AAC, Safari/iOS 26+) and put into an MP4 here (mp4-muxer, MIT, public/vendor/mp4muxer).
   Elsewhere, or if that can't start, MediaRecorder as before. startRec(canvas, ac, node, opt) -> { frame(), stop() -> Blob }:
   call frame() after each drawn picture; node is the audio node whose sound goes into the video (or null).
   With opt.buf (the finished soundtrack as an AudioBuffer) the WebCodecs recorder needs no real-time clock: it returns
   timed: true, frame(t) takes the picture's own time in the reel (seconds), and the sound is encoded straight from the
   buffer. The player can then wait for a slow clip without the wait showing in the video. */
let MUXER = null;
const loadMuxer = () => MUXER = MUXER || new Promise((res, rej) => { if (window.Mp4Muxer) return res(window.Mp4Muxer); const s = document.createElement('script'); s.src = '/vendor/mp4muxer/mp4-muxer.js'; s.onload = () => window.Mp4Muxer ? res(window.Mp4Muxer) : rej(new Error('muxer')); s.onerror = () => { MUXER = null; rej(new Error('muxer')); }; document.head.appendChild(s); });
/* The AAC settings an MP4 needs (AudioSpecificConfig, 2+ bytes: "AAC-LC, 48 kHz, stereo"). Safari's AudioEncoder hands them over
   wrapped in a whole ES descriptor (03 .. 04 .. 05 .., twice over). Written into the file like that, no player could tell
   how to decode the sound: iPhone reels played without music, and iOS dropped the sound track when it converted the
   video (Jan 2027). So take the inner bytes out, or write them ourselves if they aren't there. */
function aacConfig(desc, sr, ch) {
  const b = !desc ? new Uint8Array(0) : ArrayBuffer.isView(desc) ? new Uint8Array(desc.buffer, desc.byteOffset, desc.byteLength) : new Uint8Array(desc);
  const good = u => u && u.length >= 2 && [2, 5, 29].includes(u[0] >> 3); // AAC-LC, or HE-AAC
  const find = (u, n = 0) => {
    if (good(u)) return u; if (n > 8) return null;
    for (let i = 0; i < u.length;) {
      const tag = u[i++]; let len = 0, k = 0, x; do { x = u[i++]; len = len << 7 | x & 127; } while (x & 128 && ++k < 4); if (x === undefined) return null;
      const body = u.subarray(i, i + len), skip = tag === 3 ? 3 : tag === 4 ? 13 : tag === 5 ? 0 : -1;
      if (skip >= 0) { const r = find(body.subarray(skip), n + 1); if (r) return r; } i += len;
    }
    return null;
  };
  const r = find(b); if (r) return r.slice();
  const i = Math.max(0, [96000, 88200, 64000, 48000, 44100, 32000, 24000, 22050, 16000, 12000, 11025, 8000].indexOf(sr)), v = 2 << 11 | i << 7 | ch << 3;
  return new Uint8Array([v >> 8, v & 255]);
}
const useWC = timed => (IOS || window.TripEditWC === true || !!timed) && window.TripEditWC !== false && !!(window.VideoEncoder && window.VideoFrame);
/* Android and computers use the same encoder for timed exports (Reel Studio, Video editor), but only with AAC sound: a browser
   that can only make Opus sound keeps MediaRecorder, because many apps don't play an MP4 with Opus */
const wcSounds = () => IOS || window.TripEditWC === true ? [['mp4a.40.2', 'aac'], ['opus', 'opus']] : [['mp4a.40.2', 'aac']];
const WC_H264 = ['avc1.640033', 'avc1.4d0033', 'avc1.42e033', 'avc1.64002a', 'avc1.640028', 'avc1.42e028'];
async function wcVideoCfg(width, height, framerate, bitrate) {
  const fast = Math.ceil(width / 16) * Math.ceil(height / 16) * framerate > 983040; // 4K at 60 needs a higher H.264 level
  for (const codec of fast ? ['avc1.640034', 'avc1.4d0034', 'avc1.42e034', ...WC_H264] : WC_H264) { const c = { codec, width, height, bitrate, framerate, avc: { format: 'avc' } }; try { if ((await VideoEncoder.isConfigSupported(c)).supported) return c; } catch (e) { } }
  return null;
}
/* can this browser make a timed video of this size and speed? */
const WC_CAN = new Map();
function wcCan(w, h, fps) {
  const k = [w, h, fps, window.TripEditWC].join(); if (WC_CAN.has(k)) return WC_CAN.get(k);
  const p = (async () => {
    if (!useWC(true) || !window.AudioEncoder || !window.AudioData || !await wcVideoCfg(w, h, fps, vidRate(w, h, fps))) return false;
    for (const [codec] of wcSounds()) try { if ((await AudioEncoder.isConfigSupported({ codec, sampleRate: 48000, numberOfChannels: 2, bitrate: 192e3 })).supported) return true; } catch (e) { }
    return false;
  })(); WC_CAN.set(k, p); return p;
}
/* bits a second for a video: 10 Mbps at 1080p and 30 a second, more for bigger or smoother ones */
const vidRate = (w, h, fps = 30) => Math.round((w * h > 1.5e6 ? 10e6 * Math.max(1, w * h / 2073600) ** 0.85 : 6e6) * (fps > 30 ? 1.5 : 1));
/* iPhone Safari copies a whole file into the page's memory to open the share list ("Save Video"); past some size nothing opens
   or the page reloads. So a timed export there is kept under SHARE_MAX by using fewer bits for a long video, as far as it still
   looks good; a bigger file is saved as a download instead (saveFile in ui.js). */
const SHARE_MAX = 120e6;
const fitRate = (rate, secs) => !IOS || !secs ? rate : Math.min(rate, Math.max(SHARE_MAX * 0.9 * 8 / secs - 192e3, rate * 0.5));
/* a long or sharp video is handed over in pieces while it is made, so the whole file never sits in the page's memory */
function blobTarget(M) {
  let first = null, end = 0, bad = false; const parts = []; // the first piece stays as bytes: the muxer goes back once, to fill in a size near the start
  return { target: new M.StreamTarget({ chunked: true, chunkSize: 8 * 2 ** 20, onData: (data, pos) => {
      if (!first && pos === 0) { first = data.slice(); end = first.length; }
      else if (first && pos + data.length <= first.length) first.set(data, pos);
      else if (pos === end) { parts.push(new Blob([data])); end += data.length; }
      else bad = true;
    } }),
    blob() { if (bad || !first) throw new Error('a piece of the video is missing'); return new Blob([first, ...parts], { type: 'video/mp4' }); } };
}
async function wcRec(canvas, ac, node, opt = {}) {
  const M = await loadMuxer(), W = canvas.width, H = canvas.height, fps = opt.fps || 30;
  const vcfg = await wcVideoCfg(W, H, fps, opt.vbr || 8e6);
  if (!vcfg) throw new Error('no H.264 encoder');
  if (opt.timedOnly && node && !opt.buf) throw new Error('no soundtrack');
  let acfg = null;
  // iPhones on iOS 16.4–18 have the video encoder but no AudioEncoder (iOS 26+): a WebCodecs reel would come out
  // silent, so a reel with sound is recorded with MediaRecorder there instead
  if (node && !(window.AudioEncoder && window.AudioData)) throw new Error('no audio encoder');
  if (node) {
    for (const [codec, mc] of wcSounds()) {
      const c = { codec, sampleRate: opt.buf ? opt.buf.sampleRate : ac.sampleRate, numberOfChannels: 2, bitrate: opt.abr || 160e3 };
      try { if ((await AudioEncoder.isConfigSupported(c)).supported) { acfg = c; acfg.mc = mc; break; } } catch (e) { }
    }
    if (!acfg) throw new Error('no audio encoder');
  }
  const big = (opt.buf?.duration || opt.secs || 0) * (opt.vbr || 8e6) / 8 > 60e6 || window.TripEditPieces === true ? blobTarget(M) : null, target = big?.target || new M.ArrayBufferTarget();
  const mux = new M.Muxer({ target, fastStart: big ? false : 'in-memory', firstTimestampBehavior: 'offset', video: { codec: 'avc', width: W, height: H, frameRate: fps }, ...(acfg ? { audio: { codec: acfg.mc, sampleRate: acfg.sampleRate, numberOfChannels: 2 } } : {}) });
  let err = null, frames = 0;
  const venc = new VideoEncoder({ output: (ch, meta) => { try { mux.addVideoChunk(ch, meta); frames++; } catch (e) { err = err || e; } }, error: e => { err = err || e; } });
  venc.configure((({ mc, ...c }) => c)(vcfg));
  // The sound: a ScriptProcessor tap gave iPhone exports no music (Dec 17), so the sound is recorded on its own with
  // MediaRecorder (sound-only recording works on iPhones; Voice-over uses it), then decoded and encoded to AAC at the end.
  let arec = null, achunks = [], amime = '';
  if (acfg && !opt.buf) {
    const d = ac.createMediaStreamDestination(); node.connect(d); const astream = d.stream;
    amime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(m => window.MediaRecorder && MediaRecorder.isTypeSupported(m)) || '';
    arec = keepRec(new MediaRecorder(astream, amime ? { mimeType: amime, audioBitsPerSecond: 256e3 } : {}), astream);
    arec.ondataavailable = e => e.data.size && achunks.push(e.data); arec.start(1000); arec._node = d; // timed chunks, as Voice-over records
  }
  const t0 = performance.now(); let lastTs = -1e9, lastKey = -1e9, lastNo = -1;
  return {
    wc: true, fps, timed: !!opt.timedOnly || !!(acfg && opt.buf),
    get busy() { return !err && venc.state === 'configured' && venc.encodeQueueSize > 4; },
    get failed() { return !!err || venc.state !== 'configured'; },
    frame(at) {
      if (err || venc.state !== 'configured') return; const ts = Math.round(at != null ? at * 1e6 : (performance.now() - t0) * 1000);
      if (ts - lastTs < 1e6 / fps - 4000) return; // at most 30 (or 60) pictures a second
      const no = Math.round(ts * fps / 1e6); if (no === lastNo) return; // the file counts whole pictures: two in one place would show neither properly
      if (venc.encodeQueueSize > 6) return; // the encoder is behind: skip this picture rather than pile them up
      const vf = new VideoFrame(canvas, { timestamp: ts, duration: Math.round(1e6 / fps) }), key = ts - lastKey >= 2e6; if (key) lastKey = ts; lastTs = ts; lastNo = no;
      try { venc.encode(vf, { keyFrame: key }); } finally { vf.close(); }
    },
    async stop() {
      try { await venc.flush(); } catch (e) { err = err || e; } try { venc.close(); } catch (e) { }
      if (err || !frames) throw new Error('The video encoder stopped: ' + (err?.message || err || 'no pictures'));
      if (acfg) {
        let ab = opt.buf; if (arec) { await sleep(150); await Promise.race([new Promise(r => { arec.onstop = r; arec.stop(); }), sleep(4000)]); try { node.disconnect(arec._node); } catch (e) { }
        ab = await new OfflineAudioContext(2, 1, acfg.sampleRate).decodeAudioData(await new Blob(achunks, { type: arec.mimeType || amime }).arrayBuffer()).catch(() => null); }
        if (!ab) throw new Error('The sound couldn’t be recorded');
        const aenc = new AudioEncoder({ output: (ch, meta) => { try { const d = meta?.decoderConfig; mux.addAudioChunk(ch, d && acfg.mc === 'aac' ? { decoderConfig: { codec: d.codec || acfg.codec, sampleRate: acfg.sampleRate, numberOfChannels: 2, description: aacConfig(d.description, acfg.sampleRate, 2) } } : meta); } catch (e) { err = err || e; } }, error: e => { err = err || e; } });
        aenc.configure((({ mc, ...c }) => c)(acfg));
        const n = ab.length, sr = ab.sampleRate, L = ab.getChannelData(0), R = ab.numberOfChannels > 1 ? ab.getChannelData(1) : L, step = 4096;
        for (let o = 0; o < n && !err; o += step) {
          const k = Math.min(step, n - o), data = new Float32Array(k * 2); data.set(L.subarray(o, o + k), 0); data.set(R.subarray(o, o + k), k);
          const ad = new AudioData({ format: 'f32-planar', sampleRate: sr, numberOfFrames: k, numberOfChannels: 2, timestamp: Math.round(o / sr * 1e6), data });
          try { aenc.encode(ad); } finally { ad.close(); }
          if (aenc.encodeQueueSize > 50) await new Promise(r => setTimeout(r, 0));
        }
        try { await aenc.flush(); } catch (e) { err = err || e; } try { aenc.close(); } catch (e) { }
        if (err) throw new Error('The sound couldn’t be encoded: ' + (err.message || err));
      }
      mux.finalize(); return big ? big.blob() : new Blob([target.buffer], { type: 'video/mp4' });
    },
  };
}
async function mrRec(canvas, ac, node, opt = {}) {
  const stream = canvas.captureStream(30), vtrack = stream.getVideoTracks()[0];
  if (node) { const d = ac.createMediaStreamDestination(); node.connect(d); stream.addTrack(d.stream.getAudioTracks()[0]); }
  const mime = pickMime(!!node), rec = makeRecorder(stream, mime, { videoBitsPerSecond: opt.vbr || 8e6, audioBitsPerSecond: opt.abr || 160e3 }), chunks = [];
  rec.ondataavailable = e => e.data.size && chunks.push(e.data); recStart(rec);
  return { vtrack, frame() { }, async stop() { await sleep(150); await new Promise(r => { rec.onstop = r; rec.stop(); }); return new Blob(chunks, { type: recType(rec, mime) }); } };
}
const AWAKE_MP4 = 'data:video/mp4;base64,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';
/* keeps the screen on during a long job (a locked screen freezes a video being made). Call it straight from the tap,
   before anything is awaited: iPhone Safari only grants a wake lock while the tap still counts. It asks again whenever
   the page comes back, because the lock is dropped when the page is hidden. */
function keepAwake() {
  const k = { lock: null, on: true };
  // no wake lock (iPhone before iOS 16.4, or the Home Screen app before iOS 18.4): a tiny silent video playing on a loop
  // also keeps the screen from locking
  const vid = () => { if (k.v || !k.on) return; try { const v = k.v = document.createElement('video'); v.muted = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.setAttribute('aria-hidden', 'true'); v.style.cssText = 'position:fixed;left:0;bottom:0;width:2px;height:2px;opacity:.01;pointer-events:none'; v.src = AWAKE_MP4; document.body.appendChild(v); v.play().catch(() => { }); } catch (e) { } };
  const ask = () => { if (!navigator.wakeLock) return vid(); try { navigator.wakeLock.request('screen').then(l => { if (k.on) k.lock = l; else l.release().catch(() => { }); }, vid); } catch (e) { vid(); } };
  const vis = () => { if (k.on && document.visibilityState === 'visible') { if (k.v) k.v.play().catch(() => { }); else if (!k.lock || k.lock.released) ask(); } };
  ask(); document.addEventListener('visibilitychange', vis);
  k.release = () => { if (!k.on) return; k.on = false; document.removeEventListener('visibilitychange', vis); try { k.lock?.release().catch(() => { }); } catch (e) { } if (k.v) { try { k.v.pause(); k.v.removeAttribute('src'); k.v.load(); k.v.remove(); } catch (e) { } k.v = null; } };
  return k;
}
async function startRec(canvas, ac, node, opt) {
  let r = null;
  if (useWC(opt.timedOnly)) try { r = await wcRec(canvas, ac, node, opt); } catch (e) { console.warn('WebCodecs recording unavailable, using MediaRecorder', e); }
  if (!r && opt.timedOnly) return null;
  r = r || await mrRec(canvas, ac, node, opt);
  // a phone whose recorder has no encoder for this video hands back a file of a few hundred bytes that no app opens:
  // say the export failed instead of offering it as the video
  const stop = r.stop.bind(r);
  r.stop = async (...a) => { const b = await stop(...a); if (b && b.size < 4096) throw new Error('this phone made an empty video file. Try again, or try a lower quality (720p)'); return b; };
  return r;
}
function scaled(src, maxSide) { const w = srcW(src), h = srcH(src), k = Math.min(1, maxSide / Math.max(w, h)); const c = canvasOf(w * k, h * k); c.getContext('2d').drawImage(src, 0, 0, c.width, c.height); return c; }
const toBlob = (c, type = 'image/jpeg', q = 0.85) => new Promise((res, rej) => c.toBlob(b => b ? res(b) : rej(new Error('encode failed')), type, q));

/* ---------- image analysis (all local) ---------- */
function analyzeCanvas(c) {
  const w = c.width, h = c.height; const d = c.getContext('2d', { willReadFrequently: true }).getImageData(0, 0, w, h).data;
  const n = w * h, L = new Float32Array(n), hist = new Uint32Array(256);
  let sum = 0, hi = 0, lo = 0, skin = 0, sx = 0, sy = 0, rgS = 0, ybS = 0, rgQ = 0, ybQ = 0, wr = 0, wg = 0, wb = 0, wn = 0, sumSq = 0;
  const sig = new Float32Array(27), sigN = new Float32Array(9), tgS = new Float32Array(144), tgN = new Float32Array(144);
  for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
    const r = d[i * 4], g = d[i * 4 + 1], b = d[i * 4 + 2];
    const l = 0.299 * r + 0.587 * g + 0.114 * b; L[i] = l; sum += l; sumSq += l * l; hist[l | 0]++;
    if (l > 248) hi++; if (l < 8) lo++;
    const cb = 128 - 0.168736 * r - 0.331264 * g + 0.5 * b, cr = 128 + 0.5 * r - 0.418688 * g - 0.081312 * b;
    const isSkin = cb >= 77 && cb <= 127 && cr >= 138 && cr <= 173 && r > g && g > b * 0.9 && l > 45 && l < 235 && (r - b) > 15;
    if (isSkin) { skin++; sx += x; sy += y; }
    else if (l > 35 && l < 225) { wr += r; wg += g; wb += b; wn++; }
    const rg = r - g, yb = 0.5 * (r + g) - b; rgS += rg; ybS += yb; rgQ += rg * rg; ybQ += yb * yb;
    const cell = Math.min(2, (y * 3 / h) | 0) * 3 + Math.min(2, (x * 3 / w) | 0);
    sig[cell * 3] += r; sig[cell * 3 + 1] += g; sig[cell * 3 + 2] += b; sigN[cell]++;
    const tc = Math.min(11, (y * 12 / h) | 0) * 12 + Math.min(11, (x * 12 / w) | 0); tgS[tc] += l; tgN[tc]++;
  }
  const mean = sum / n;
  // sharpness: variance of the Laplacian in a 4x4 grid of tiles; the subject only needs to be sharp somewhere
  const T = 4, tv = new Float64Array(T * T), tm = new Float64Array(T * T), tn = new Float64Array(T * T);
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) {
    const i = y * w + x; const lap = 4 * L[i] - L[i - 1] - L[i + 1] - L[i - w] - L[i + w];
    const t = Math.min(T - 1, (y * T / h) | 0) * T + Math.min(T - 1, (x * T / w) | 0);
    tv[t] += lap * lap; tm[t] += lap; tn[t]++;
  }
  const tvar = [...tv].map((v, i) => tn[i] ? v / tn[i] - (tm[i] / tn[i]) ** 2 : 0);
  const sortedT = [...tvar].sort((a, b) => b - a);
  const sharp = (sortedT[0] + sortedT[1] + sortedT[2]) / 3;
  const center = [5, 6, 9, 10].map(i => tvar[i]), edge = [0, 1, 2, 3, 4, 7, 8, 11, 12, 13, 14, 15].map(i => tvar[i]);
  const sharpC = center.reduce((a, b) => a + b) / 4, sharpE = edge.reduce((a, b) => a + b) / 12;
  let best = 0; tvar.forEach((v, i) => { if (v > tvar[best]) best = i; });
  // percentiles
  let acc = 0, p1 = 0, p99 = 255; for (let i = 0; i < 256; i++) { acc += hist[i]; if (acc < n * 0.01) p1 = i; if (acc <= n * 0.99) p99 = i; }
  // colourfulness (Hasler & Suesstrunk)
  const rgM = rgS / n, ybM = ybS / n; const color = Math.sqrt(Math.max(0, rgQ / n - rgM * rgM) + Math.max(0, ybQ / n - ybM * ybM)) + 0.3 * Math.sqrt(rgM * rgM + ybM * ybM);
  // perceptual hash (dHash 9x8)
  const g9 = new Float32Array(72), g9n = new Float32Array(72);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const k = Math.min(7, (y * 8 / h) | 0) * 9 + Math.min(8, (x * 9 / w) | 0); g9[k] += L[y * w + x]; g9n[k]++; }
  let h1 = 0, h2 = 0; for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { const bit = g9[y * 9 + x] / g9n[y * 9 + x] > g9[y * 9 + x + 1] / g9n[y * 9 + x + 1] ? 1 : 0; const k = y * 8 + x; if (k < 32) h1 = (h1 | (bit << k)) >>> 0; else h2 = (h2 | (bit << (k - 32))) >>> 0; }
  const sf = skin / n;
  const fx = sf > 0.01 ? sx / skin / w : ((best % T) + 0.5) / T * 0.5 + 0.25, fy = sf > 0.01 ? Math.max(0, sy / skin / h - 0.08) : (((best / T) | 0) + 0.5) / T * 0.5 + 0.25;
  const r2 = v => Math.round(v * 1000) / 1000;
  return {
    mean: r2(mean), hi: r2(hi / n), lo: r2(lo / n), p1, p99, contrast: r2(Math.sqrt(Math.max(0, sumSq / n - mean * mean))),
    sharp: r2(sharp), sharpC: r2(sharpC), sharpE: r2(sharpE), color: r2(color), skin: r2(sf), faces: 0,
    fx: r2(clamp(fx, 0.05, 0.95)), fy: r2(clamp(fy, 0.05, 0.95)),
    wb: wn ? [r2(wr / wn), r2(wg / wn), r2(wb / wn)] : [128, 128, 128],
    h1, h2, sig: [...sig].map((v, i) => Math.round(v / sigN[(i / 3) | 0])),
    tg: [...tgS].map((v, i) => Math.round(tgN[i] ? v / tgN[i] : 0)), // 12x12 brightness grid: finds near-identical frames (best.js)
  };
}
const pop = x => { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0xF0F0F0F) * 0x1010101) >>> 24; };
const ham = (a, b) => pop(a.m.h1 ^ b.m.h1) + pop(a.m.h2 ^ b.m.h2);
const sigDist = (a, b) => { let s = 0; for (let i = 0; i < 27; i++) s += Math.abs(a.m.sig[i] - b.m.sig[i]); return s / 27 / 255; };
async function detectFaces(c) {
  if (!('FaceDetector' in window)) return 0;
  try { const fd = new window.FaceDetector({ fastMode: true, maxDetectedFaces: 10 }); return (await fd.detect(c)).length; } catch (e) { return 0; }
}

/* ---------- one-tap enhancement: exposure, white balance, colour (skin-aware) ---------- */
// night = the outing night fix (outing.js): lifts a dark photo further, to a slightly darker target that keeps the mood
function enhParams(m, night, amt = 1) { // amt: how strong (Subtle 0.6, Natural 1, Strong 1.4)
  // black point: only a small stretch, so dark hair and darker skin keep their shadow detail
  const lo = Math.min(m.p1, 10), hi = Math.max(m.p99, 238), tgt = night ? 0.42 : 0.47;
  const mean = clamp((m.mean - lo) / (hi - lo), 0.05, 0.95);
  // a bright daylight photo is not "too bright": only lift dark photos. Darken a little only when highlights really
  // blow out and there are no people in the shot (darkening a bright scene makes faces muddy and dark)
  const blown = (m.hi || 0) > 0.03 && (m.skin || 0) < 0.01;
  const gamma = Math.abs(mean - tgt) < 0.04 ? 1 : clamp(Math.log(tgt) / Math.log(mean), night ? 0.5 : 0.72, blown ? 1.12 : 1);
  const [r, g, b] = m.wb; const avg = (r + g + b) / 3;
  const k = 0.55 * (1 - Math.min(0.7, m.skin * 6)); // less correction when lots of skin, to keep skin tones natural
  const gain = [r, g, b].map(c => clamp(1 + (avg / Math.max(c, 1) - 1) * k, 0.92, 1.08));
  if (amt !== 1) return { lo: lo * amt, hi: 255 - (255 - hi) * amt, gamma: Math.round(clamp(1 + (gamma - 1) * amt, 0.45, 1.5) * 1000) / 1000, gain: gain.map(g => 1 + (g - 1) * amt), vib: (night ? 0.1 : 0.16) * amt };
  return { lo, hi, gamma: Math.round(gamma * 1000) / 1000, gain, vib: night ? 0.1 : 0.16 };
}
function applyEnh(c, p) {
  const ctx = c.getContext('2d', { willReadFrequently: true }); const im = ctx.getImageData(0, 0, c.width, c.height); const d = im.data;
  const lut = [0, 1, 2].map(ch => { const a = new Uint8ClampedArray(256); for (let v = 0; v < 256; v++) { let x = (v * p.gain[ch] - p.lo) / (p.hi - p.lo); x = clamp(x, 0, 1) ** p.gamma; a[v] = x * 255; } return a; });
  const vib = p.vib;
  for (let i = 0; i < d.length; i += 4) {
    let r = lut[0][d[i]], g = lut[1][d[i + 1]], b = lut[2][d[i + 2]];
    const mx = Math.max(r, g, b), mn = Math.min(r, g, b); const sat = mx ? (mx - mn) / mx : 0;
    let amt = vib * (1 - sat);
    if (r > g && g > b && r - b > 20 && r - b < 120) amt *= 0.25; // protect skin hues
    const avg = (r + g + b) / 3; d[i] = r + (r - avg) * amt; d[i + 1] = g + (g - avg) * amt; d[i + 2] = b + (b - avg) * amt;
  }
  ctx.putImageData(im, 0, 0); return c;
}
function videoFilter(m, night, amt = 1) { const b = 1 + (clamp(Math.sqrt(118 / Math.max(m.mean, 20)), 0.97, night && m.mean < 80 ? 1.5 : 1.22) - 1) * amt; return `brightness(${b.toFixed(3)}) contrast(${(1 + (night ? 0.03 : 0.06) * amt).toFixed(3)}) saturate(${(1 + (night ? 0.05 : 0.1) * amt).toFixed(3)})`; }

/* ---------- crop maths ---------- */
function cropRect(W, Hh, aspect, crop) {
  if (!aspect) return { x: 0, y: 0, w: W, h: Hh };
  const z = crop?.z || 1, fx = crop?.fx ?? 0.5, fy = crop?.fy ?? 0.5;
  let w, h; if (W / Hh > aspect) { h = Hh / z; w = h * aspect; } else { w = W / z; h = w / aspect; }
  return { x: clamp(fx * W - w / 2, 0, W - w), y: clamp(fy * Hh - h / 2, 0, Hh - h), w, h };
}

/* ---------- EXIF writer for exports: capture time always, GPS only when the user opts in ---------- */
function exifSegment(time, gps) {
  const ascii = s => { const a = new Uint8Array(s.length + 1); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
  const rat = vals => { const a = new Uint8Array(vals.length * 8), dv = new DataView(a.buffer); vals.forEach(([n, d], i) => { dv.setUint32(i * 8, n); dv.setUint32(i * 8 + 4, d); }); return a; };
  const long = v => { const a = new Uint8Array(4); new DataView(a.buffer).setUint32(0, v); return a; };
  const ifd = (entries, start) => {
    const n = entries.length, head = 2 + n * 12 + 4; const extra = entries.reduce((s, e) => s + (e.data.length > 4 ? e.data.length + (e.data.length & 1) : 0), 0);
    const buf = new Uint8Array(head + extra), dv = new DataView(buf.buffer); dv.setUint16(0, n); let off = head;
    entries.forEach((e, i) => { const p = 2 + i * 12; dv.setUint16(p, e.tag); dv.setUint16(p + 2, e.type); dv.setUint32(p + 4, e.count); if (e.data.length <= 4) buf.set(e.data, p + 8); else { dv.setUint32(p + 8, start + off); buf.set(e.data, off); off += e.data.length + (e.data.length & 1); } });
    return buf;
  };
  const dt = new Date(time).toISOString().replace(/-/g, ':').replace('T', ' ').slice(0, 19);
  const i0n = gps ? 2 : 1, i0size = 2 + i0n * 12 + 4, exStart = 8 + i0size;
  const exif = ifd([{ tag: 0x9003, type: 2, count: 20, data: ascii(dt) }], exStart);
  let gpsB = null; const gpsStart = exStart + exif.length;
  if (gps) {
    const dms = v => { v = Math.abs(v); const d = Math.floor(v), m = Math.floor((v - d) * 60), s = Math.round(((v - d) * 60 - m) * 60 * 1000); return [[d, 1], [m, 1], [s, 1000]]; };
    gpsB = ifd([
      { tag: 0, type: 1, count: 4, data: new Uint8Array([2, 3, 0, 0]) },
      { tag: 1, type: 2, count: 2, data: ascii(gps.lat >= 0 ? 'N' : 'S') }, { tag: 2, type: 5, count: 3, data: rat(dms(gps.lat)) },
      { tag: 3, type: 2, count: 2, data: ascii(gps.lon >= 0 ? 'E' : 'W') }, { tag: 4, type: 5, count: 3, data: rat(dms(gps.lon)) },
    ], gpsStart);
  }
  const i0 = ifd([{ tag: 0x8769, type: 4, count: 1, data: long(exStart) }].concat(gps ? [{ tag: 0x8825, type: 4, count: 1, data: long(gpsStart) }] : []), 8);
  const tiffLen = 8 + i0.length + exif.length + (gpsB ? gpsB.length : 0);
  const seg = new Uint8Array(10 + tiffLen), dv = new DataView(seg.buffer);
  dv.setUint16(0, 0xFFE1); dv.setUint16(2, 8 + tiffLen); seg.set([0x45, 0x78, 0x69, 0x66, 0, 0], 4);
  seg.set([0x4D, 0x4D, 0, 42, 0, 0, 0, 8], 10); seg.set(i0, 18); seg.set(exif, 18 + i0.length); if (gpsB) seg.set(gpsB, 18 + i0.length + exif.length);
  return seg;
}
async function withExif(jpeg, time, gps) { const b = new Uint8Array(await jpeg.arrayBuffer()); return new Blob([b.slice(0, 2), exifSegment(time, gps), b.slice(2)], { type: 'image/jpeg' }); }

/* ---------- tiny ZIP writer (stored, no compression; JPEG/MP4 are already compressed) ---------- */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
function crc32(u8) { let c = 0xFFFFFFFF; for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
async function makeZip(files) {
  const parts = [], central = []; let off = 0; const enc = new TextEncoder(); const now = new Date();
  const dtime = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), ddate = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const f of files) {
    const data = new Uint8Array(await f.blob.arrayBuffer()), name = enc.encode(f.name), crc = crc32(data);
    const lh = new DataView(new ArrayBuffer(30));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(8, 0, true); lh.setUint16(10, dtime, true); lh.setUint16(12, ddate, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, data.length, true); lh.setUint32(22, data.length, true); lh.setUint16(26, name.length, true); lh.setUint16(28, 0, true);
    parts.push(lh.buffer, name, data);
    const ch = new DataView(new ArrayBuffer(46));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 20, true); ch.setUint16(6, 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(10, 0, true); ch.setUint16(12, dtime, true); ch.setUint16(14, ddate, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, data.length, true); ch.setUint32(24, data.length, true); ch.setUint16(28, name.length, true); ch.setUint32(42, off, true);
    central.push(ch.buffer, name); off += 30 + name.length + data.length;
  }
  const csize = central.reduce((s, p) => s + p.byteLength, 0);
  const end = new DataView(new ArrayBuffer(22)); end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, csize, true); end.setUint32(16, off, true);
  return new Blob([...parts, ...central, end.buffer], { type: 'application/zip' });
}

/* ---------- original, royalty-free music generated on the device ---------- */
const STYLES = {
  // mood groups the pickers use; every track is original and made on the device, so there is nothing to license
  sunny: { mood: 'Happy', name: 'Sunny day', bpm: 112, prog: [[60, 64, 67], [55, 59, 62, 67], [57, 60, 64], [53, 57, 60, 65]], arp: [0, 1, 2, 1, 0, 2, 1, 2], drums: 1, bass: [1, 0, 1, 1, 1, 0, 1, 0], vol: 0.8 },
  adventure: { mood: 'Happy', name: 'Road trip', bpm: 124, prog: [[57, 60, 64], [53, 57, 60], [48, 52, 55, 60], [55, 59, 62]], arp: [0, 1, 2, 0, 1, 2, 0, 1], drums: 2, bass: [1, 1, 1, 1, 1, 1, 1, 1], vol: 0.8 },
  dropit: { mood: 'Happy', name: 'Drop it', bpm: 128, drop: 4, prog: [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]], arp: [0, 1, 2, 1, 0, 2, 1, 2], drums: 5, bass: [1, 1, 1, 1, 1, 1, 1, 1], vol: 0.8, wave: 'sawtooth', arpVol: 0.5, lead: [12, null, 12, 15, 14, null, 12, null, 10, null, 12, null, 7, null, null, null] },
  bollypop: { mood: 'Happy', name: 'Bolly pop', bpm: 118, prog: [[48, 52, 55], [55, 59, 62], [57, 60, 64], [53, 57, 60]], arp: [0, 2, 1, 2, 0, 2, 1, 2], drums: 5, bass: [1, 0, 1, 0, 1, 0, 1, 1], vol: 0.8, lead: [12, null, 14, 12, 9, null, 7, null, 9, 12, null, 9, 7, null, 4, null] },
  kids: { mood: 'Happy', name: 'Happy kids', bpm: 132, prog: [[60, 64, 67], [65, 69, 72], [67, 71, 74], [60, 64, 67]], arp: [0, 1, 2, 1, 0, 1, 2, 1], drums: 2, bass: [1, 0, 1, 0, 1, 0, 1, 0], vol: 0.78, wave: 'square', arpOct: 12, arpVol: 0.6 },
  desi: { mood: 'Desi', name: 'Desi groove', bpm: 100, prog: [[62, 65, 69], [60, 64, 67], [58, 62, 65], [60, 64, 67, 70]], arp: [0, 2, 1, 2, 0, 1, 2, 1], drums: 3, bass: [1, 0, 0, 1, 1, 0, 1, 0], vol: 0.82 },
  bhangra: { mood: 'Desi', name: 'Bhangra beat', bpm: 124, prog: [[55, 59, 62], [53, 57, 60], [55, 59, 62], [53, 58, 62]], arp: [0, 1, 2, 1, 0, 1, 2, 2], drums: 4, bass: [1, 0, 0, 1, 0, 0, 1, 0], vol: 0.82, wave: 'sawtooth', arpVol: 0.45, lead: [7, 7, 9, 7, 5, null, 7, null, 10, 9, 7, 5, 7, null, null, null] },
  festive: { mood: 'Desi', name: 'Festive dhol', bpm: 132, prog: [[62, 66, 69], [55, 59, 62, 67], [57, 61, 64], [62, 66, 69]], arp: [0, 1, 2, 0, 1, 2, 1, 0], drums: 4, bass: [1, 0, 1, 0, 1, 0, 1, 0], vol: 0.82, lead: [12, 14, 16, 14, 12, null, 9, null, 12, 14, 12, 9, 7, null, null, null] },
  sufi: { mood: 'Desi', name: 'Sufi evening', bpm: 92, prog: [[62, 65, 69], [55, 58, 62], [57, 61, 64], [62, 65, 69]], arp: [0, 2, 1, 2, 0, 2, 1, 2], drums: 3, bass: [1, 0, 0, 0, 1, 0, 0, 0], vol: 0.84, drone: 1, lead: [0, null, 1, 0, -2, null, -4, null, -2, 0, null, 1, 3, null, 1, null] },
  temple: { mood: 'Desi', name: 'Temple bells', bpm: 96, prog: [[60, 64, 67, 69], [62, 67, 69], [60, 64, 67, 72], [55, 60, 64, 67]], arp: [0, 2, 3, 1, 0, 3, 2, 1], drums: 3, bass: [1, 0, 0, 0, 1, 0, 0, 0], vol: 0.82, drone: 1, wave: 'sine', arpOct: 24, arpVol: 0.9 },
  gentle: { mood: 'Calm', name: 'Gentle memories', bpm: 76, prog: [[53, 57, 60, 64], [52, 55, 60, 64], [50, 53, 57, 60], [46, 50, 53, 57]], arp: [0, 2, 3, 2, 1, 2, 3, 2], drums: 0, bass: [1, 0, 0, 0, 1, 0, 0, 0], vol: 0.85 },
  lofi: { mood: 'Calm', name: 'Lo-fi chai', bpm: 82, prog: [[53, 57, 60, 64], [52, 55, 59, 62], [50, 53, 57, 60], [48, 52, 55, 59]], arp: [0, 3, 2, 3, 1, 3, 2, 3], drums: 6, bass: [1, 0, 0, 1, 0, 0, 1, 0], vol: 0.82, swing: 0.18, lp: 2600, wave: 'sine', arpVol: 0.8 },
  monsoon: { mood: 'Calm', name: 'Monsoon rain', bpm: 78, prog: [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 64]], arp: [0, 2, 3, 2, 0, 3, 2, 1], drums: 6, bass: [1, 0, 0, 0, 1, 0, 0, 0], vol: 0.82, rain: 1, lp: 3000, swing: 0.12 },
  sunset: { mood: 'Calm', name: 'Sunset house', bpm: 120, prog: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 65]], arp: [0, 2, 1, 3, 0, 2, 1, 3], drums: 5, bass: [0, 1, 0, 1, 0, 1, 0, 1], vol: 0.8 },
  epic: { mood: 'Cinematic', name: 'Epic journey', bpm: 90, prog: [[50, 53, 57], [46, 50, 53], [53, 57, 60], [48, 52, 55]], arp: [0, 1, 2, 1, 0, 1, 2, 1], drums: 7, bass: [1, 0, 0, 0, 1, 0, 1, 0], vol: 0.84, lead: [12, null, null, 14, 15, null, 14, null, 12, null, 10, null, 9, null, null, null] },
  romantic: { mood: 'Cinematic', name: 'Romantic', bpm: 70, prog: [[60, 64, 67], [57, 60, 64], [53, 57, 60, 65], [55, 59, 62, 67]], arp: [0, 1, 2, 1, 0, 1, 2, 1], drums: 0, bass: [1, 0, 0, 0, 1, 0, 0, 0], vol: 0.84, wave: 'sine', arpVol: 0.9, lead: [16, null, 14, 12, 14, null, null, null, 12, null, 11, 9, 7, null, null, null] },
  nostalgia: { mood: 'Cinematic', name: 'Old memories', bpm: 86, prog: [[52, 55, 59], [48, 52, 55], [55, 59, 62], [50, 54, 57]], arp: [0, 2, 1, 2, 0, 2, 1, 2], drums: 1, bass: [1, 0, 0, 0, 1, 0, 0, 0], vol: 0.84, lp: 3400 },
};
const MOODS = ['Happy', 'Desi', 'Calm', 'Cinematic'];
const trackOptions = (sel, extra = '') => MOODS.map(m => `<optgroup label="${m}">${Object.entries(STYLES).filter(([, s]) => s.mood === m).map(([k, s]) => `<option value="${k}" ${sel === k ? 'selected' : ''}>${s.name}</option>`).join('')}</optgroup>`).join('') + extra;
const musicCache = new Map();
async function renderMusic(style, dur) {
  const key = style + ':' + Math.ceil(dur); if (musicCache.has(key)) return musicCache.get(key);
  const st = STYLES[style] || STYLES.sunny, sr = 44100, oc = new OfflineAudioContext(2, Math.ceil((dur + 0.5) * sr), sr);
  const beat = 60 / st.bpm, bar = beat * 4, mtof = m => 440 * 2 ** ((m - 69) / 12);
  const bus = oc.createGain(); bus.gain.setValueAtTime(0, 0); bus.gain.linearRampToValueAtTime(1, 0.8); bus.gain.setValueAtTime(1, Math.max(0.9, dur - 2)); bus.gain.linearRampToValueAtTime(0, dur);
  const comp = oc.createDynamicsCompressor(); comp.connect(oc.destination);
  if (st.lp) { const lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = st.lp; bus.connect(lp); lp.connect(comp); } else bus.connect(comp);
  const noise = oc.createBuffer(1, sr, sr); { const c = noise.getChannelData(0); for (let i = 0; i < c.length; i++) c[i] = Math.random() * 2 - 1; }
  const env = (g, t, a, peak, d) => { g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); };
  const pad = (f, t, len) => { const g = oc.createGain(), lp = oc.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1100; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.035, t + 0.35); g.gain.setValueAtTime(0.035, t + len - 0.3); g.gain.linearRampToValueAtTime(0.0001, t + len + 0.2); lp.connect(g); g.connect(bus); for (const det of [-7, 7]) { const o = oc.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det; o.connect(lp); o.start(t); o.stop(t + len + 0.3); } };
  const pluck = (f, t, v) => { const o = oc.createOscillator(), g = oc.createGain(); o.type = st.wave || 'triangle'; v *= st.arpVol ?? 1; o.frequency.value = f; env(g, t, 0.005, v, 0.4); o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.5); };
  const bass = (f, t, len) => { const o = oc.createOscillator(), g = oc.createGain(); o.type = 'sine'; o.frequency.value = f; env(g, t, 0.01, 0.22, len); o.connect(g); g.connect(bus); o.start(t); o.stop(t + len + 0.05); };
  const kick = t => { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.setValueAtTime(130, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.14); env(g, t, 0.002, 0.5, 0.25); o.connect(g); g.connect(bus); o.start(t); o.stop(t + 0.3); };
  const hat = (t, v) => { const s = oc.createBufferSource(), hp = oc.createBiquadFilter(), g = oc.createGain(); s.buffer = noise; hp.type = 'highpass'; hp.frequency.value = 7000; env(g, t, 0.001, v, 0.05); s.connect(hp); hp.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + 0.08); };
  // tabla-like strokes: the low bayan bends down in pitch, the high dayan rings briefly
  const tabla = (t, low, v) => { const o = oc.createOscillator(), g = oc.createGain(); o.type = 'sine'; if (low) { o.frequency.setValueAtTime(95, t); o.frequency.exponentialRampToValueAtTime(62, t + 0.25); env(g, t, 0.003, v, 0.35); } else { o.frequency.setValueAtTime(520, t); env(g, t, 0.001, v, 0.09); const o2 = oc.createOscillator(); o2.frequency.value = 1300; o2.connect(g); o2.start(t); o2.stop(t + 0.12); } o.connect(g); g.connect(bus); o.start(t); o.stop(t + (low ? 0.4 : 0.15)); };
  const snap = (t, f, v, len) => { const s = oc.createBufferSource(), bp = oc.createBiquadFilter(), g = oc.createGain(); s.buffer = noise; bp.type = 'bandpass'; bp.frequency.value = f; bp.Q.value = 1.2; env(g, t, 0.002, v, len); s.connect(bp); bp.connect(g); g.connect(bus); s.start(t, Math.random() * 0.5); s.stop(t + len + 0.05); };
  const boom = (t, v, f0, f1, len) => { const o = oc.createOscillator(), g = oc.createGain(); o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(f1, t + len * 0.6); env(g, t, 0.003, v, len); o.connect(g); g.connect(bus); o.start(t); o.stop(t + len + 0.05); };
  // a flute-like lead with gentle vibrato
  const flute = (f, t, len) => { const o = oc.createOscillator(), g = oc.createGain(), l = oc.createOscillator(), lg = oc.createGain(); o.type = 'sine'; o.frequency.value = f; l.frequency.value = 5.5; lg.gain.value = f * 0.006; l.connect(lg); lg.connect(o.frequency); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.09, t + 0.06); g.gain.setValueAtTime(0.09, t + len * 0.7); g.gain.exponentialRampToValueAtTime(0.0001, t + len + 0.15); o.connect(g); g.connect(bus); o.start(t); l.start(t); o.stop(t + len + 0.2); l.stop(t + len + 0.2); };
  // tanpura-like drone on the root and fifth
  const drone = (f, t, len) => { for (const m of [1, 1.5, 2]) { const o = oc.createOscillator(), lp = oc.createBiquadFilter(), g = oc.createGain(); o.type = 'sawtooth'; o.frequency.value = f * m; lp.type = 'lowpass'; lp.frequency.value = 900; g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(m === 1.5 ? 0.012 : 0.018, t + 0.5); g.gain.setValueAtTime(m === 1.5 ? 0.012 : 0.018, t + len - 0.2); g.gain.linearRampToValueAtTime(0.0001, t + len + 0.3); o.connect(lp); lp.connect(g); g.connect(bus); o.start(t); o.stop(t + len + 0.4); } };
  if (st.rain) { const s = oc.createBufferSource(), lp = oc.createBiquadFilter(), hp = oc.createBiquadFilter(), g = oc.createGain(); s.buffer = noise; s.loop = true; lp.type = 'lowpass'; lp.frequency.value = 5000; hp.type = 'highpass'; hp.frequency.value = 700; g.gain.value = 0.035; s.connect(hp); hp.connect(lp); lp.connect(g); g.connect(bus); s.start(0); s.stop(dur + 0.4); }
  const sw = i => (i % 2 ? (st.swing || 0) * beat / 2 : 0), root = st.prog[0][0], d0 = st.drop || 1; // drums and bass come in at bar d0
  for (let b = 0; b * bar < dur; b++) {
    const ch = st.prog[b % st.prog.length], t0 = b * bar;
    if (st.drop && b === st.drop - 1) { // build-up: a rising noise sweep and snare roll into the drop, then a short gap
      const s = oc.createBufferSource(), bp = oc.createBiquadFilter(), g = oc.createGain(); s.buffer = noise; s.loop = true; bp.type = 'bandpass'; bp.Q.value = 2; bp.frequency.setValueAtTime(400, t0); bp.frequency.exponentialRampToValueAtTime(7000, t0 + bar - beat / 4);
      g.gain.setValueAtTime(0.0001, t0); g.gain.exponentialRampToValueAtTime(0.16, t0 + bar - beat / 4); g.gain.linearRampToValueAtTime(0, t0 + bar - beat / 4 + 0.02); s.connect(bp); bp.connect(g); g.connect(bus); s.start(t0); s.stop(t0 + bar);
      for (let i = 0; i < 14; i++) snap(t0 + beat * 2 + i * beat / 8, 1900, 0.04 + i * 0.008, 0.05);
    }
    if (st.drop && b === st.drop) { boom(t0, 0.75, 160, 38, 0.9); snap(t0, 5200, 0.2, 0.7); } // the drop hits
    const dropGap = st.drop && b === st.drop - 1;
    if (st.drone) drone(mtof(root - 24), t0, bar);
    if (st.lead && b >= 2 && b % 4 >= 2) { const half = (b % 4 - 2) * 8; for (let i = 0; i < 8; i++) { const n = st.lead[half + i]; if (n == null) continue; let len = 1; while (i + len < 8 && st.lead[half + i + len] == null) len++; flute(mtof(root + 12 + n), t0 + i * beat / 2 + sw(i), Math.min(len, 3) * beat / 2 * 0.95); } }
    ch.forEach(n => pad(mtof(n), t0, bar));
    st.bass.forEach((on, i) => { if (on && b >= d0) bass(mtof(ch[0] - 12), t0 + i * beat / 2, beat / 2 * 0.9); });
    for (let i = 0; i < (dropGap ? 7 : 8); i++) { const n = ch[st.arp[i] % ch.length] + (st.arpOct ?? 12); pluck(mtof(n), t0 + i * beat / 2 + sw(i), i % 2 ? 0.05 : 0.08); }
    if (st.drums === 3 && b >= d0) for (let i = 0; i < 8; i++) { const t = t0 + i * beat / 2; if ([0, 3, 4, 6].includes(i)) tabla(t, true, i === 0 ? 0.5 : 0.32); tabla(t, false, i % 2 ? 0.07 : 0.11); if (i === 5) tabla(t + beat / 4, false, 0.05); }
    else if (st.drums === 4 && b >= d0) for (let i = 0; i < 8; i++) { const t = t0 + i * beat / 2; if ([0, 3, 4, 6].includes(i)) boom(t, i === 0 ? 0.55 : 0.4, 120, 58, 0.3); if ([2, 6].includes(i)) snap(t, 2200, 0.22, 0.08); else snap(t, 3500, 0.05, 0.04); } // dhol: dagga boom + tilli slap
    else if (st.drums === 5 && b >= d0) for (let i = 0; i < 4; i++) { kick(t0 + i * beat); hat(t0 + i * beat + beat / 2, 0.07); if (i % 2) snap(t0 + i * beat, 1500, 0.16, 0.12); } // four on the floor with claps
    else if (st.drums === 6 && b >= d0) { kick(t0); kick(t0 + beat * 2.5); snap(t0 + beat, 1800, 0.1, 0.1); snap(t0 + beat * 3, 1800, 0.1, 0.1); for (let i = 0; i < 8; i++) hat(t0 + i * beat / 2 + sw(i), i % 2 ? 0.025 : 0.04); } // laid-back lo-fi
    else if (st.drums === 7 && b >= d0) { boom(t0, 0.6, 90, 38, 0.8); boom(t0 + beat * 1.5, 0.35, 110, 60, 0.4); boom(t0 + beat * 2.5, 0.45, 90, 40, 0.6); if (b % 2 === 0) snap(t0, 900, 0.12, 0.6); for (let i = 0; i < 4; i++) hat(t0 + i * beat + beat / 2, 0.03); } // cinematic toms
    else if (st.drums && b >= d0) for (let i = 0; i < 4; i++) { if (st.drums === 2 || i % 2 === 0) kick(t0 + i * beat); hat(t0 + i * beat + beat / 2, 0.06); if (st.drums === 2) hat(t0 + i * beat + beat * 0.75, 0.03); }
  }
  const buf = await oc.startRendering();
  let peak = 0; for (let c = 0; c < buf.numberOfChannels; c++) { const a = buf.getChannelData(c); for (let i = 0; i < a.length; i += 3) peak = Math.max(peak, Math.abs(a[i])); }
  const k = peak > 0 ? st.vol * 0.85 / peak : 1; for (let c = 0; c < buf.numberOfChannels; c++) { const a = buf.getChannelData(c); for (let i = 0; i < a.length; i++) a[i] *= k; }
  musicCache.set(key, buf); return buf;
}
