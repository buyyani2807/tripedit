/* ---------- Free song library for reels ----------
   Only music that anyone may copy, host and put in videos, with no fee and no permission needed:
   public domain or CC0. Film and label songs (Saregama, T-Series...) are never added: their tune, lyrics and
   recording are still under copyright and get reels muted or claimed.

   Source today: FreePD, Kevin MacLeod's public-domain library ("This music is all licensed CC0 1.0 Universal
   Public Domain Dedication"). freepd.com closed in 2025; its full collection is mirrored with the README at
   a.ocv.me. We copy each track once into our own R2 bucket (binding TRIPS, keys music/<id>.mp3, apart from the
   Friends trips keys t/...), so the app never depends on the mirror after the import.

   The owner runs the import from /admin ("Song library" card). Each step copies a few tracks, to stay inside the
   Worker's per-request limits, and the card repeats steps until it's done. The list lives at music/catalog.json:
   { tracks: [{ id, t (title), m (mood), src (source id), mb }], hidden: [ids], pending: [...], scanned }.

   To add another source later: give it here with its licence. CC BY music (Kevin MacLeod's incompetech, many Free
   Music Archive artists) needs credit: set credit: true and the app puts the credit line in the post caption. */
export const SOURCES = {
  freepd: {
    name: 'FreePD', artist: 'FreePD (Kevin MacLeod and others)', licence: 'CC0 1.0 (public domain)',
    licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', credit: false,
    base: 'https://a.ocv.me/pub/stuff/music/freepd/',
    // folder -> mood shown in the app. Left out: horror, unsorted (unlabelled), rock and country (1-3 tracks).
    folders: { upbeat: 'Happy', chill: 'Chill', romantic: 'Romantic', epic: 'Epic', world: 'World', classical: 'Classical', jazz: 'Jazz', electronic: 'Electronic', comedy: 'Fun', fantasy: 'Dreamy', scoring: 'Cinematic', misc: 'More' },
  },
};
export const MOOD_ORDER = ['Happy', 'Chill', 'Romantic', 'Epic', 'Cinematic', 'World', 'Classical', 'Dreamy', 'Fun', 'Jazz', 'Electronic', 'More'];
export const CATALOG_KEY = 'music/catalog.json';
export const MAX_MB = 15;      // skip anything bigger (long pieces aren't reel music)
export const BATCH = 6;        // tracks copied per admin step
const ID_RE = /^[a-z]{2,8}-[a-z0-9-]{1,80}$/;
export const validId = id => typeof id === 'string' && ID_RE.test(id);

export const slugify = s => s.toLowerCase().normalize('NFKD').replace(/[^\w\s-]/g, '').replace(/[\s_]+/g, '-').replace(/-+/g, '-').replace(/^-|-$/g, '').slice(0, 80);
export const titleOf = file => decodeURIComponent(file).replace(/\.mp3$/i, '').replace(/[_]+/g, ' ').replace(/\s+/g, ' ').trim();

/* every .mp3 link in a directory listing page (any server's index page), as file names */
export function mp3Links(html, base) {
  const out = new Set();
  for (const m of String(html).matchAll(/href\s*=\s*["']([^"'#?]+\.mp3)["']/gi)) {
    let h = m[1]; try { h = new URL(h, base).href; } catch (e) { continue; }
    if (!h.startsWith(base)) continue; // only files inside this folder
    const name = h.slice(base.length); if (!name || name.includes('/')) continue;
    out.add(name);
  }
  return [...out];
}

export async function loadCatalog(env) {
  const o = await env.TRIPS.get(CATALOG_KEY); if (!o) return { tracks: [], hidden: [], pending: null, scanned: null };
  try { const c = await o.json(); return { tracks: c.tracks || [], hidden: c.hidden || [], pending: c.pending || null, scanned: c.scanned || null, failed: c.failed || [] }; }
  catch (e) { return { tracks: [], hidden: [], pending: null, scanned: null }; }
}
export const saveCatalog = (env, c) => env.TRIPS.put(CATALOG_KEY, JSON.stringify(c), { httpMetadata: { contentType: 'application/json' } });

/* what the app sees: visible tracks in mood order, plus each source's licence */
export function publicCatalog(c) {
  const hid = new Set(c.hidden || []), rank = m => { const i = MOOD_ORDER.indexOf(m); return i < 0 ? 99 : i; };
  const tracks = (c.tracks || []).filter(t => !hid.has(t.id)).sort((a, b) => rank(a.m) - rank(b.m) || a.t.localeCompare(b.t)).map(t => ({ id: t.id, t: t.t, m: t.m, src: t.src }));
  const sources = {}; for (const t of tracks) if (!sources[t.src]) { const s = SOURCES[t.src]; if (s) sources[t.src] = { name: s.name, artist: s.artist, licence: s.licence, licenceUrl: s.licenceUrl, credit: s.credit }; }
  return { tracks, sources, moods: MOOD_ORDER.filter(m => tracks.some(t => t.m === m)) };
}

/* list every folder of every source: what isn't copied yet becomes the pending list */
export async function scan(env, cat, fetcher = fetch) {
  const have = new Set(cat.tracks.map(t => t.id)), pending = [], errors = [];
  for (const [sid, s] of Object.entries(SOURCES)) {
    for (const [folder, mood] of Object.entries(s.folders)) {
      const base = s.base + folder + '/';
      try {
        const r = await fetcher(base, { headers: { accept: 'text/html' } }); if (!r.ok) throw new Error('HTTP ' + r.status);
        for (const file of mp3Links(await r.text(), base)) {
          const id = (sid === 'freepd' ? 'fp' : sid.slice(0, 8)) + '-' + slugify(titleOf(file));
          if (!validId(id) || have.has(id) || pending.some(p => p.id === id)) continue;
          pending.push({ id, src: sid, m: mood, t: titleOf(file), url: base + file });
        }
      } catch (e) { errors.push(`${s.name} ${folder}: ${e.message}`); }
    }
  }
  return { pending, errors };
}

/* copy up to BATCH pending tracks into R2 */
export async function copyBatch(env, cat, fetcher = fetch) {
  const done = [], failed = [];
  for (const p of cat.pending.splice(0, BATCH)) {
    try {
      const r = await fetcher(p.url); if (!r.ok) throw new Error('HTTP ' + r.status);
      const len = +r.headers.get('content-length') || 0; if (len > MAX_MB * 1048576) throw new Error('too big');
      const buf = await r.arrayBuffer(), b = new Uint8Array(buf.slice(0, 3));
      if (buf.byteLength > MAX_MB * 1048576) throw new Error('too big');
      // an MP3 starts with an ID3 tag or an MPEG frame sync, not an HTML error page
      if (!((b[0] === 0x49 && b[1] === 0x44 && b[2] === 0x33) || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0))) throw new Error('not an MP3');
      await env.TRIPS.put('music/' + p.id + '.mp3', buf, { httpMetadata: { contentType: 'audio/mpeg' }, customMetadata: { src: p.src, url: p.url } });
      cat.tracks.push({ id: p.id, t: p.t, m: p.m, src: p.src, mb: Math.round(buf.byteLength / 104857.6) / 10 }); done.push(p.id);
    } catch (e) { failed.push({ id: p.id, t: p.t, why: e.message }); }
  }
  cat.failed = [...(cat.failed || []), ...failed].slice(-50);
  return { done, failed };
}
