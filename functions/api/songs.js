import { json } from '../_lib/util.js';
import { loadCatalog, publicCatalog, validId } from '../_lib/music.js';
// The free song library (functions/_lib/music.js). GET /api/songs: the list. GET /api/song?id=...: one track's MP3.
export async function onRequestGet({ env }) {
  if (!env.TRIPS) return json({ tracks: [], sources: {}, moods: [], setup: false });
  const r = json({ ...publicCatalog(await loadCatalog(env)), setup: true }); r.headers.set('cache-control', 'public, max-age=600'); return r;
}
export async function song({ request, env }) {
  const id = new URL(request.url).searchParams.get('id');
  if (!validId(id)) return json({ error: 'Unknown song' }, 400);
  if (!env.TRIPS) return json({ error: 'The song library isn’t set up here' }, 503);
  const o = await env.TRIPS.get('music/' + id + '.mp3'); if (!o) return json({ error: 'Song not found' }, 404);
  return new Response(request.method === 'HEAD' ? null : o.body, { headers: { 'content-type': 'audio/mpeg', 'content-length': String(o.size), 'cache-control': 'public, max-age=31536000, immutable', 'access-control-allow-origin': '*' } });
}
