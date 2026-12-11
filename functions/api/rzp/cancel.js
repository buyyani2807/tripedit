import { json, readToken, getRecord, putRecord } from '../../_lib/util.js';
import { rzp, rzpReady } from '../../_lib/razorpay.js';
// Razorpay has no customer portal, so the app cancels here. Premium keeps working until the paid period ends.
export async function onRequestPost({ request, env }) {
  const { token } = await request.json().catch(() => ({}));
  const t = await readToken(env.TOKEN_SECRET, token); if (!t?.cid) return json({ error: 'Not signed in' }, 401);
  const rec = await getRecord(env, t.cid);
  if (!rzpReady(env) || rec?.provider !== 'razorpay' || !rec.subId) return json({ error: 'No UPI subscription on this device' }, 404);
  try {
    const s = await rzp(env, `subscriptions/${rec.subId}/cancel`, { cancel_at_cycle_end: 1 });
    rec.cancelAt = s.current_end ? s.current_end * 1000 : rec.cancelAt || null; await putRecord(env, t.cid, rec);
    return json({ ok: true, until: rec.cancelAt });
  } catch (e) { return json({ error: e.message }, 502); }
}
