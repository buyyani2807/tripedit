import { json } from '../../_lib/util.js';
import { adminGate } from '../../_lib/admin.js';
import { loadCatalog, saveCatalog, scan, copyBatch, SOURCES, validId } from '../../_lib/music.js';
// Owner only: the free song library (functions/_lib/music.js).
// GET: what's in it. POST {"step": true}: find new tracks (first time) and copy the next few into R2; repeat until
// "left" is 0. {"rescan": true}: look for new tracks at the sources again. {"hide": [ids]} / {"show": [ids]}: take a
// track out of the app or put it back.
const view = (c, extra = {}) => ({
  setup: true, count: c.tracks.length, hidden: c.hidden, left: c.pending ? c.pending.length : null, scanned: c.scanned,
  failed: c.failed || [], sources: Object.values(SOURCES).map(s => ({ name: s.name, licence: s.licence, licenceUrl: s.licenceUrl })),
  tracks: c.tracks.map(t => ({ id: t.id, t: t.t, m: t.m, mb: t.mb })), ...extra,
});
export async function onRequestGet({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  if (!env.TRIPS) return json({ setup: false, error: 'The R2 bucket (binding TRIPS) isn’t connected, so there is nowhere to keep the songs.' }, 503);
  return json(view(await loadCatalog(env)));
}
export async function onRequestPost({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  if (!env.TRIPS) return json({ setup: false, error: 'The R2 bucket (binding TRIPS) isn’t connected, so there is nowhere to keep the songs.' }, 503);
  const body = await request.json().catch(() => null); if (!body || typeof body !== 'object') return json({ error: 'Expected JSON' }, 400);
  const c = await loadCatalog(env); let extra = {};
  if (Array.isArray(body.hide) || Array.isArray(body.show)) {
    const h = new Set(c.hidden); (body.hide || []).filter(validId).forEach(i => h.add(i)); (body.show || []).filter(validId).forEach(i => h.delete(i)); c.hidden = [...h];
  }
  if (body.rescan || (body.step && !c.pending)) {
    const s = await scan(env, c); c.pending = s.pending; c.scanned = new Date().toISOString(); extra.errors = s.errors; extra.found = s.pending.length;
  } else if (body.step && c.pending.length) {
    const r = await copyBatch(env, c); extra.copied = r.done.length; extra.failedNow = r.failed;
  }
  await saveCatalog(env, c);
  return json(view(c, extra));
}
