import { json, readToken, getRecord, putRecord } from '../_lib/util.js';
import { TRIP, tripCall, tripKeyHash, albumKeyHash, screenKeyHash, memberHash, cleanSlug, tripIp, newSecret, cleanId, cleanKey, cleanItemId, dropFiles } from '../_lib/trips.js';
// Friends trips (shared albums). POST JSON { action, trip, key, member, token, ... }:
//   create { title, nick }        -> a new trip: its id + link key, and this person's member id + token (only hashes are stored)
//   peek / join { nick } / list    -> what the invite link shows / join with a nickname / the album
//   remove { item } / rename { title } / drop (owner deletes the trip and its files)
//   details { title, start, end, place, cover } (owner) / caption { item, caption } (who added it, or the owner)
//   shareDraft { draft } (organiser) / feedback { draft, kind: react|cut|add|note, item, emoji, text } / settle { id, state }
//   relink (organiser: new invite link, old one stops) / kick { who, drop } (organiser removes someone; link changes too)
//   album { on } (organiser: view-only album link of the kept photos) / albumView { trip, akey } (anyone with that link)
//   dropRecap { names } (organiser: the trip recap, everyone in the trip gets it) / recapLink { on } / recapView { trip, rkey } (anyone with that link)
//   Wedding guest wall: wallCreate { names, slug, start, end, place, auto } (the family; returns key, token and the hall screen's skey)
//   wallPeek / wallJoin { slug, nick } (guests, from mytripedit.com/w/<slug>) / wallMine and wallWish { text } (a guest, with member + token)
//   wallScreen { trip, skey } (the hall screen) / wallMod { items, wishes, state: 'show'|'hide'|null } and wallSet { auto, names, newScreen } (the family)
//   vote { item, on } (anyone) / pick { items, pick: 'in'|'out'|null } and approve (owner) / meta { metas } and metas (shared photo analysis)
export const tripsOn = env => !!(env.TRIPS && env.TRIPS_DB);
export async function onRequestPost({ request, env }) {
  if (!tripsOn(env)) return json({ error: 'Friends trips aren’t switched on yet' }, 501);
  const b = await request.json().catch(() => ({})), a = b.action, out = (r, extra = {}) => r.ok ? json({ ...r, ...extra }) : json({ error: r.error }, r.status || 400);
  if (a === 'create') {
    const key = newSecret(), token = newSecret();
    const r = await tripCall(env, 'create', { ip: await tripIp(request), keyHash: await tripKeyHash(key), tokenHash: await memberHash(token), title: b.title, nick: b.nick, start: b.start, end: b.end, place: b.place });
    return out(r, { key, token });
  }
  if (a === 'wallCreate') {
    const key = newSecret(), token = newSecret(), skey = newSecret();
    const r = await tripCall(env, 'wallCreate', { ip: await tripIp(request), keyHash: await tripKeyHash(key), tokenHash: await memberHash(token), screenHash: await screenKeyHash(skey), screenKey: skey, names: b.names, slug: b.slug, start: b.start, end: b.end, place: b.place, auto: !!b.auto });
    return out(r, { key, token, skey });
  }
  if (a === 'wallPeek' || a === 'wallJoin') {
    const slug = cleanSlug(b.slug); if (!slug) return json({ error: 'This guest wall link isn’t valid' }, 400);
    if (a === 'wallPeek') return out(await tripCall(env, 'wallPeek', { slug }));
    const token = newSecret(); return out(await tripCall(env, 'wallJoin', { slug, ip: await tripIp(request), tokenHash: await memberHash(token), nick: b.nick }), { token });
  }
  if (a === 'wallScreen') { const trip = cleanId(b.trip), skey = cleanKey(b.skey); if (!trip || !skey) return json({ error: 'This screen link isn’t valid' }, 400); return out(await tripCall(env, 'wallScreen', { trip, screenHash: await screenKeyHash(skey) })); }
  if (a === 'wallMine' || a === 'wallWish') {
    const trip = cleanId(b.trip); if (!trip) return json({ error: 'This guest wall link isn’t valid' }, 400);
    return out(await tripCall(env, a, { trip, member: typeof b.member === 'string' ? b.member.slice(0, 12) : '', tokenHash: typeof b.token === 'string' ? await memberHash(b.token) : '', text: b.text }));
  }
  if (a === 'albumView') { const trip = cleanId(b.trip), akey = cleanKey(b.akey); if (!trip || !akey) return json({ error: 'This album link isn’t valid' }, 400); return out(await tripCall(env, 'albumView', { trip, albumHash: await albumKeyHash(akey) })); }
  if (a === 'recapView') { const trip = cleanId(b.trip), rkey = cleanKey(b.rkey); if (!trip || !rkey) return json({ error: 'This recap link isn’t valid' }, 400); return out(await tripCall(env, 'recapView', { trip, recapKey: rkey })); }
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
  if (a === 'vote') { const item = cleanItemId(b.item); if (!item) return json({ error: 'Unknown photo' }, 400); return out(await tripCall(env, 'vote', { ...await who(), item, on: !!b.on })); }
  if (a === 'pick') return out(await tripCall(env, 'pick', { ...await who(), items: [].concat(b.items || []).map(cleanItemId).filter(Boolean), pick: b.pick ?? null }));
  if (a === 'approve') return out(await tripCall(env, 'approve', await who()));
  if (a === 'shareDraft') return out(await tripCall(env, 'shareDraft', { ...await who(), draft: b.draft }));
  if (a === 'feedback') return out(await tripCall(env, 'feedback', { ...await who(), draft: String(b.draft || '').slice(0, 8), kind: b.kind, item: b.item ? cleanItemId(b.item) : null, emoji: b.emoji, text: b.text }));
  if (a === 'settle') return out(await tripCall(env, 'settle', { ...await who(), id: String(b.id || '').slice(0, 10), state: b.state }));
  if (a === 'approveReel') return out(await tripCall(env, 'approveReel', { ...await who(), reel: b.reel }));
  if (a === 'meta') { const m = {}; for (const [k, v] of Object.entries(b.metas || {})) if (cleanItemId(k)) m[k] = v; return out(await tripCall(env, 'meta', { ...await who(), metas: m })); }
  if (a === 'metas') return out(await tripCall(env, 'metas', await who()));
  if (a === 'relink') { const nk = newSecret(); return out(await tripCall(env, 'relink', { ...await who(), newKeyHash: await tripKeyHash(nk) }), { key: nk }); }
  if (a === 'kick') {
    const nk = newSecret(), r = await tripCall(env, 'kick', { ...await who(), who: String(b.who || '').slice(0, 12), drop: !!b.drop, newKeyHash: await tripKeyHash(nk) });
    if (r.ok && r.keys?.length) for (let i = 0; i < r.keys.length; i += 500) await env.TRIPS.delete(r.keys.slice(i, i + 500));
    return out(r, { key: nk });
  }
  if (a === 'album') { const ak = b.on ? newSecret() : null; return out(await tripCall(env, 'album', { ...await who(), albumHash: ak ? await albumKeyHash(ak) : null, albumKey: ak }), { akey: ak }); }
  if (a === 'wallMod') return out(await tripCall(env, 'wallMod', { ...await who(), items: [].concat(b.items || []).map(cleanItemId).filter(Boolean), wishes: [].concat(b.wishes || []).map(w => String(w).slice(0, 12)), state: b.state ?? null }));
  if (a === 'wallUnlock') {
    // one wedding pack unlocks one guest wall: the purchase record remembers which
    if (!env.ENTITLEMENTS || !env.TOKEN_SECRET) return json({ error: 'Payments aren’t switched on yet' }, 501);
    const tk = await readToken(env.TOKEN_SECRET, b.ent), rec = tk?.cid ? await getRecord(env, tk.cid) : null;
    if (!rec || rec.plan !== 'wedding' || rec.status !== 'active') return json({ error: 'Get the wedding pack first to unlock the full guest wall' }, 402);
    if (rec.wallTrip && rec.wallTrip !== trip) return json({ error: 'This wedding pack already unlocked another guest wall' }, 409);
    const r = await tripCall(env, 'wallUnlock', await who()); if (!r.ok) return out(r);
    if (!rec.wallTrip) await putRecord(env, tk.cid, { ...rec, wallTrip: trip });
    return out(r);
  }
  if (a === 'wallSet') { const sk = b.newScreen ? newSecret() : null; return out(await tripCall(env, 'wallSet', { ...await who(), auto: b.auto, names: b.names, start: b.start, end: b.end, place: b.place, screenHash: sk ? await screenKeyHash(sk) : null, screenKey: sk }), sk ? { skey: sk } : {}); }
  if (a === 'dropRecap') return out(await tripCall(env, 'dropRecap', { ...await who(), names: b.names !== false, recapKey: newSecret() }));
  if (a === 'recapLink') return out(await tripCall(env, 'recapLink', { ...await who(), recapKey: b.on ? newSecret() : null }));
  if (a === 'drop') { const r = await tripCall(env, 'drop', await who()); if (r.ok) await dropFiles(env.TRIPS, trip); return out(r); }
  return json({ error: 'Unknown action' }, 400);
}
export { TRIP };
