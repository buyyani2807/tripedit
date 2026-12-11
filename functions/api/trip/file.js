import { json } from '../../_lib/util.js';
import { tripCall, tripKeyHash, cleanId, cleanKey, cleanItemId, objKey } from '../../_lib/trips.js';
// GET ?t=<trip>&k=<link key>&i=<item>&p=thumb|file: a shared photo, clip or thumbnail, for people who have the trip link.
// Files never change once added, so the phone can keep them in its cache.
const seen = new Map(); // trip|keyHash -> expiry of a recent successful check, so a grid of thumbnails costs one lookup
export async function onRequestGet({ request, env }) {
  if (!(env.TRIPS && env.TRIPS_DB)) return json({ error: 'Friends trips aren’t switched on yet' }, 501);
  const q = new URL(request.url).searchParams, trip = cleanId(q.get('t')), key = cleanKey(q.get('k')), item = cleanItemId(q.get('i')), part = q.get('p') === 'file' ? 'file' : 'thumb';
  if (!trip || !key || !item) return json({ error: 'Not found' }, 404);
  const kh = await tripKeyHash(key), sk = trip + '|' + kh;
  if (!(seen.get(sk) > Date.now())) {
    const r = await tripCall(env, 'peek', { trip, keyHash: kh }); if (!r.ok) return json({ error: r.error }, 404);
    if (seen.size > 500) seen.clear(); seen.set(sk, Date.now() + 60e3);
  }
  const obj = await env.TRIPS.get(objKey(trip, item, part)); if (!obj) return json({ error: 'Not found' }, 404);
  return new Response(obj.body, { headers: { 'content-type': obj.httpMetadata?.contentType || 'application/octet-stream', 'content-length': String(obj.size), 'cache-control': 'private, max-age=2592000, immutable', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' } });
}
