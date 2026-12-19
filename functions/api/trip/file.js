import { json } from '../../_lib/util.js';
import { tripCall, tripKeyHash, albumKeyHash, screenKeyHash, memberHash, cleanId, cleanKey, cleanItemId, objKey } from '../../_lib/trips.js';
// GET ?t=<trip>&k=<link key>&m=<member>&s=<member token>&i=<item>&p=thumb|file: a shared photo, clip or thumbnail, for people
// who can see the album link; ?t&a=<album key>&i&p for a view-only album link (kept photos only), or ?t&r=<recap key>&i&p for a
// recap link (only the few moments the recap shows), or ?t&w=<screen key>&i&p for a guest wall's hall screen (approved photos only).
// Files never change once added, so the phone can keep them in its cache.
const seen = new Map(); // trip|who -> expiry of a recent successful check, so a grid of thumbnails costs one lookup
export async function onRequestGet({ request, env }) {
  if (!(env.TRIPS && env.TRIPS_DB)) return json({ error: 'Friends trips aren’t switched on yet' }, 501);
  const q = new URL(request.url).searchParams, trip = cleanId(q.get('t')), key = cleanKey(q.get('k')), item = cleanItemId(q.get('i')), part = q.get('p') === 'file' ? 'file' : 'thumb';
  const akey = cleanKey(q.get('a')), rkey = cleanKey(q.get('r')), wkey = cleanKey(q.get('w')), member = (q.get('m') || '').slice(0, 12), token = q.get('s') || '';
  if (!trip || !item || !(key || akey || rkey || wkey)) return json({ error: 'Not found' }, 404);
  const body = wkey ? { trip, item, screenHash: await screenKeyHash(wkey) } : rkey ? { trip, item, recapKey: rkey } : akey ? { trip, item, albumHash: await albumKeyHash(akey) } : { trip, keyHash: await tripKeyHash(key), member, tokenHash: token ? await memberHash(token) : '' };
  const sk = wkey ? `${trip}|w|${body.screenHash}|${item}` : rkey ? `${trip}|r|${rkey}|${item}` : akey ? `${trip}|a|${body.albumHash}|${item}` : `${trip}|${body.keyHash}|${member}|${body.tokenHash}`;
  if (!(seen.get(sk) > Date.now())) {
    const r = await tripCall(env, 'access', body); if (!r.ok) return json({ error: 'This link has expired or was turned off.' }, 404);
    if (seen.size > 500) seen.clear(); seen.set(sk, Date.now() + 30e3);
  }
  const obj = await env.TRIPS.get(objKey(trip, item, part)); if (!obj) return json({ error: 'Not found' }, 404);
  return new Response(obj.body, { headers: { 'content-type': obj.httpMetadata?.contentType || 'application/octet-stream', 'content-length': String(obj.size), 'cache-control': 'private, max-age=2592000, immutable', 'x-robots-tag': 'noindex', 'referrer-policy': 'no-referrer' } });
}
