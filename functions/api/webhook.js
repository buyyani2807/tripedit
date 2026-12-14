import { json, verifyStripeSignature, getRecord, putRecord, AI_CREDITS } from '../_lib/util.js';
import { applyCheckout, buyerOf } from './verify.js';
import { noteSold } from '../_lib/usage.js';
import { logCredits } from '../_lib/accounts.js';
// Stripe -> TripEdit events keep purchase records current (renewals, cancellations, refunds).
export async function onRequestPost({ request, env }) {
  const raw = await request.text();
  if (!await verifyStripeSignature(env.STRIPE_WEBHOOK_SECRET, request.headers.get('stripe-signature'), raw)) return json({ error: 'Bad signature' }, 400);
  const ev = JSON.parse(raw), o = ev.data?.object || {};
  if (ev.type === 'checkout.session.completed' && o.customer && (o.payment_status === 'paid' || o.payment_status === 'no_payment_required')) await applyCheckout(env, buyerOf(o), o);
  else if (ev.type === 'customer.subscription.updated' || ev.type === 'customer.subscription.deleted') {
    const rec = await getRecord(env, o.customer); if (rec && (!rec.subId || rec.subId === o.id)) {
      rec.status = ev.type.endsWith('deleted') || ['canceled', 'unpaid', 'incomplete_expired'].includes(o.status) ? 'canceled' : 'active';
      await putRecord(env, o.customer, rec);
    }
  } else if (ev.type === 'invoice.paid' && o.customer) {
    const rec = await getRecord(env, o.customer); if (rec?.tier === 'ai') {
      rec.credits = AI_CREDITS; rec.creditsReset = Date.now() + 30 * 864e5; rec.status = 'active'; await putRecord(env, o.customer, rec);
      if (o.billing_reason !== 'subscription_create') { await logCredits(env, o.customer, 'grant', AI_CREDITS, AI_CREDITS + (rec.extra || 0), 'Premium AI renewed'); await noteSold(env, AI_CREDITS); } // the first month is logged at checkout
    }
  } else if (ev.type === 'charge.refunded' && o.customer) {
    const rec = await getRecord(env, o.customer); if (rec && rec.plan === 'trip') { rec.status = 'canceled'; await putRecord(env, o.customer, rec); }
  }
  return json({ received: true });
}
