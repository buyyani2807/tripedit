import { json } from '../../_lib/util.js';
import { TRIP, tripCall, tripKeyHash, memberHash, cleanId, cleanKey, objKey } from '../../_lib/trips.js';
// One photo or clip for a Friends trip: multipart form with trip, key, member, token, kind, w, h, dur, time,
// file (the resized photo / re-encoded clip made on the phone) and thumb (a small JPEG for the album grid).
export async function onRequestPost({ request, env }) {
  if (!(env.TRIPS && env.TRIPS_DB)) return json({ error: 'Friends trips aren’t switched on yet' }, 501);
  const len = Number(request.headers.get('content-length') || 0);
  if (len > TRIP.maxVideoBytes + TRIP.maxThumbBytes + 65536) return json({ error: 'This file is too big to share' }, 413);
  let f; try { f = await request.formData(); } catch (e) { return json({ error: 'Upload was cut off. Try again.' }, 400); }
  const trip = cleanId(f.get('trip')), key = cleanKey(f.get('key')), file = f.get('file'), thumb = f.get('thumb'), kind = f.get('kind');
  // guests at a wedding guest wall have no trip key, only their member token (the store checks it)
  if (!trip || (!key && !(f.get('member') && f.get('token')))) return json({ error: 'This trip link isn’t valid' }, 400);
  if (!file || typeof file === 'string' || !thumb || typeof thumb === 'string') return json({ error: 'Nothing to upload' }, 400);
  const type = kind === 'photo' ? 'image/jpeg' : /^video\/(mp4|webm)/.test(file.type) ? file.type.split(';')[0] : null;
  if (!type) return json({ error: 'Only photos and clips can be added' }, 400);
  const r = await tripCall(env, 'reserve', {
    trip, keyHash: key ? await tripKeyHash(key) : '', member: String(f.get('member') || '').slice(0, 12), tokenHash: await memberHash(String(f.get('token') || '')),
    kind, bytes: file.size, thumbBytes: thumb.size, w: f.get('w'), h: f.get('h'), dur: f.get('dur'), time: f.get('time'), fp: f.get('fp') || null, flag: f.get('flag') || null, totalGB: Number(env.TRIPS_MAX_GB) || undefined,
  });
  if (!r.ok) return json({ error: r.error, dup: r.dup, by: r.by }, r.status || 400);
  try {
    await env.TRIPS.put(objKey(trip, r.item, 'thumb'), await thumb.arrayBuffer(), { httpMetadata: { contentType: 'image/jpeg' } });
    await env.TRIPS.put(objKey(trip, r.item, 'file'), await file.arrayBuffer(), { httpMetadata: { contentType: type } });
  } catch (e) {
    console.error(e); await tripCall(env, 'cancel', { trip, item: r.item }).catch(() => { });
    await env.TRIPS.delete([objKey(trip, r.item, 'thumb'), objKey(trip, r.item, 'file')]).catch(() => { });
    return json({ error: 'Couldn’t save it. Try again.' }, 502);
  }
  await tripCall(env, 'commit', { trip, item: r.item });
  return json({ ok: true, item: r.item });
}
