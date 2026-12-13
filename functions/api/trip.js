import { json } from '../_lib/util.js';
import { TRIP, tripCall, tripKeyHash, memberHash, tripIp, newSecret, cleanId, cleanKey, cleanItemId, dropFiles } from '../_lib/trips.js';
// Friends trips (shared albums). POST JSON { action, trip, key, member, token, ... }:
//   create { title, nick }        -> a new trip: its id + link key, and this person's member id + token (only hashes are stored)
//   peek / join { nick } / list    -> what the invite link shows / join with a nickname / the album
//   remove { item } / rename { title } / drop (owner deletes the trip and its files)
//   details { title, start, end, place, cover } (owner) / caption { item, caption } (who added it, or the owner)
export const tripsOn = env => !!(env.TRIPS && env.TRIPS_DB);
export async function onRequestPost({ request, env }) {
  if (!tripsOn(env)) return json({ error: 'Friends trips aren’t switched on yet' }, 501);
  const b = await request.json().catch(() => ({})), a = b.action, out = (r, extra = {}) => r.ok ? json({ ...r, ...extra }) : json({ error: r.error }, r.status || 400);
  if (a === 'create') {
    const key = newSecret(), token = newSecret();
    const r = await tripCall(env, 'create', { ip: await tripIp(request), keyHash: await tripKeyHash(key), tokenHash: await memberHash(token), title: b.title, nick: b.nick, start: b.start, end: b.end, place: b.place });
    return out(r, { key, token });
  }
  const trip = cleanId(b.trip), key = cleanKey(b.key); if (!trip || !key) return json({ error: 'This trip link isn’t valid' }, 400);
  const base = { trip, keyHash: await tripKeyHash(key) };
  const who = async () => ({ ...base, member: typeof b.member === 'string' ? b.member.slice(0, 12) : '', tokenHash: typeof b.token === 'string' ? await memberHash(b.token) : '' });
  if (a === 'peek') return out(await tripCall(env, 'peek', base));
  if (a === 'join') { const token = newSecret(); return out(await tripCall(env, 'join', { ...base, ip: await tripIp(request), tokenHash: await memberHash(token), nick: b.nick }), { token }); }
  if (a === 'list') return out(await tripCall(env, 'list', await who()));
  if (a === 'rename') return out(await tripCall(env, 'rename', { ...await who(), title: b.title }));
  if (a === 'details') return out(await tripCall(env, 'details', { ...await who(), title: b.title, start: b.start, end: b.end, place: b.place, cover: b.cover }));
  if (a === 'caption') { const item = cleanItemId(b.item); if (!item) return json({ error: 'Unknown photo' }, 400); return out(await tripCall(env, 'caption', { ...await who(), item, caption: b.caption })); }
  if (a === 'remove') {
    const item = cleanItemId(b.item); if (!item) return json({ error: 'Unknown photo' }, 400);
    const r = await tripCall(env, 'remove', { ...await who(), item }); if (r.ok && r.keys?.length) await env.TRIPS.delete(r.keys);
    return out(r);
  }
  if (a === 'drop') { const r = await tripCall(env, 'drop', await who()); if (r.ok) await dropFiles(env.TRIPS, trip); return out(r); }
  return json({ error: 'Unknown action' }, 400);
}
export { TRIP };
