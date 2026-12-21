import { json } from '../_lib/util.js';
import { BUZZ_EVENTS, buzzCall, cleanId } from '../_lib/buzz.js';
// POST /api/buzz {ev, id?}: the app counts a Wrapped made or shared, and remix links sent, opened and turned into reels.
// Counts only (see buzz.js). Never fails loudly: counting must not get in the way of the app.
export async function onRequestPost({ request, env }) {
  if (!env.USAGE) return json({ ok: false });
  if (+(request.headers.get('content-length') || 0) > 500) return json({ ok: false }, 413);
  let b; try { b = await request.json(); } catch { return json({ ok: false }, 400); }
  if (!BUZZ_EVENTS.includes(b?.ev)) return json({ ok: false }, 400);
  try { return json(await buzzCall(env, 'add', { ev: b.ev, id: cleanId(b.id) })); } catch (e) { console.error(e); return json({ ok: false }); }
}
