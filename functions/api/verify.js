import { json, stripe, PLANS, AI_CREDITS, getRecord, putRecord, signToken, readToken, status, isPack } from '../_lib/util.js';
import { logCredits } from '../_lib/accounts.js';
import { noteSold } from '../_lib/usage.js';
import { moveExtra, spendable } from '../_lib/credits.js';
// Called when Checkout sends the buyer back. Confirms payment with Stripe and hands the browser an entitlement token.
export async function onRequestPost({ request, env }) {
  const { session_id, token } = await request.json().catch(() => ({}));
  if (!/^cs_[A-Za-z0-9_]+$/.test(session_id || '')) return json({ error: 'Bad session' }, 400);
  let s; try { s = await stripe(env, `checkout/sessions/${session_id}`, null, 'GET'); } catch (e) { return json({ error: e.message }, 502); }
  if (s.status !== 'complete' || !(s.payment_status === 'paid' || s.payment_status === 'no_payment_required')) return json({ error: 'Payment not completed' }, 402);
  const cid = buyerOf(s); if (!cid) return json({ error: 'No customer on session' }, 502);
  let rec = await applyCheckout(env, cid, s);
  // a plan bought on a phone that already had top-up credits keeps them
  const t = !isPack(s.metadata?.plan) && await readToken(env.TOKEN_SECRET, token); if (t?.cid && await moveExtra(env, t.cid, cid)) rec = await getRecord(env, cid);
  return json({ token: await signToken(env.TOKEN_SECRET, { cid, iat: Date.now() }), ...status(rec), bought: isPack(s.metadata?.plan) ? PLANS[s.metadata.plan].credits : undefined });
}
/* Which purchase record a Stripe Checkout session pays into: a top-up pack goes to the record the buyer's phone already has
   (metadata.target, set by our server from a signed token), everything else to the Stripe customer. */
export const buyerOf = s => (isPack(s.metadata?.plan) && /^[\w-]{3,80}$/.test(s.metadata?.target || '') ? s.metadata.target : null) || s.customer;
export async function applyCheckout(env, cid, s, now = Date.now()) {
  const plan = s.metadata?.plan; const p = PLANS[plan]; if (!p) return getRecord(env, cid);
  const old = (await getRecord(env, cid)) || {};
  if (old.sessions?.includes(s.id)) return old; // already applied (webhook and verify both call this)
  if (p.tier === 'credits') { // a top-up pack: adds credits, changes nothing about the plan
    const rec = { ...old, sessions: [...(old.sessions || []), s.id].slice(-20), extra: (old.extra || 0) + p.credits };
    if (!old.tier) Object.assign(rec, { tier: 'credits', status: 'none' });
    // the wedding pack also brings Premium for the event, unless the record already has a plan that covers it
    if (p.days && !(status(old, now).premium && (old.tier === 'ai' || !old.until))) Object.assign(rec, { tier: 'premium', plan, status: 'active', until: Math.max(status(old, now).premium ? old.until || 0 : 0, now) + p.days * 864e5 });
    await putRecord(env, cid, rec);
    await logCredits(env, cid, 'topup', p.credits, spendable(rec, now), p.days ? `Wedding pack: ${p.credits} credits + ${p.days} days of Premium` : `Bought ${p.credits} credits`);
    await noteSold(env, p.credits);
    return rec;
  }
  const rec = { ...old, status: 'active', sessions: [...(old.sessions || []), s.id].slice(-20) };
  if (p.tier === 'ai') Object.assign(rec, { tier: 'ai', plan, credits: AI_CREDITS, creditsReset: now + 30 * 864e5, subId: s.subscription || old.subId });
  else if (old.tier !== 'ai') Object.assign(rec, { tier: 'premium', plan });
  if (p.days) rec.until = Math.max(old.until || 0, now) + p.days * 864e5; else if (p.mode === 'subscription') { rec.until = null; rec.subId = s.subscription || rec.subId; }
  await putRecord(env, cid, rec);
  if (p.tier === 'ai') { await logCredits(env, cid, 'grant', AI_CREDITS, AI_CREDITS + (rec.extra || 0), old.tier === 'ai' ? 'Premium AI renewed' : 'Premium AI started'); await noteSold(env, AI_CREDITS); }
  return rec;
}
