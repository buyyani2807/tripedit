import { json, stripe, PLANS, AI_CREDITS, getRecord, putRecord, signToken, status } from '../_lib/util.js';
import { logCredits } from '../_lib/accounts.js';
// Called when Checkout sends the buyer back. Confirms payment with Stripe and hands the browser an entitlement token.
export async function onRequestPost({ request, env }) {
  const { session_id } = await request.json().catch(() => ({}));
  if (!/^cs_[A-Za-z0-9_]+$/.test(session_id || '')) return json({ error: 'Bad session' }, 400);
  let s; try { s = await stripe(env, `checkout/sessions/${session_id}`, null, 'GET'); } catch (e) { return json({ error: e.message }, 502); }
  if (s.status !== 'complete' || !(s.payment_status === 'paid' || s.payment_status === 'no_payment_required')) return json({ error: 'Payment not completed' }, 402);
  const cid = s.customer; if (!cid) return json({ error: 'No customer on session' }, 502);
  const rec = await applyCheckout(env, cid, s);
  return json({ token: await signToken(env.TOKEN_SECRET, { cid, iat: Date.now() }), ...status(rec) });
}
export async function applyCheckout(env, cid, s, now = Date.now()) {
  const plan = s.metadata?.plan; const p = PLANS[plan]; if (!p) return getRecord(env, cid);
  const old = (await getRecord(env, cid)) || {};
  if (old.sessions?.includes(s.id)) return old; // already applied (webhook and verify both call this)
  const rec = { ...old, status: 'active', sessions: [...(old.sessions || []), s.id].slice(-20) };
  if (p.tier === 'ai') Object.assign(rec, { tier: 'ai', plan, credits: AI_CREDITS, creditsReset: now + 30 * 864e5, subId: s.subscription || old.subId });
  else if (old.tier !== 'ai') Object.assign(rec, { tier: 'premium', plan });
  if (p.days) rec.until = Math.max(old.until || 0, now) + p.days * 864e5; else if (p.mode === 'subscription') { rec.until = null; rec.subId = s.subscription || rec.subId; }
  await putRecord(env, cid, rec);
  if (p.tier === 'ai') await logCredits(env, cid, 'grant', AI_CREDITS, AI_CREDITS, old.tier === 'ai' ? 'Premium AI renewed' : 'Premium AI started');
  return rec;
}
