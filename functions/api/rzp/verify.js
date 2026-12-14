import { json, readToken, signToken, status, PLANS } from '../../_lib/util.js';
import { INR, rzp, rzpReady, checkPaymentSignature, link, linkedRecord, getRecord, putRecord } from '../../_lib/razorpay.js';
import { applyCheckout } from '../verify.js';
import { moveExtra } from '../../_lib/credits.js';
// Razorpay Checkout hands the browser a signed receipt. Check the signature with our secret, confirm with Razorpay,
// then give the browser an entitlement token, the same kind Stripe buyers get.
export async function onRequestPost({ request, env }) {
  if (!rzpReady(env) || !env.ENTITLEMENTS) return json({ error: 'UPI payments aren’t switched on yet' }, 501);
  const b = await request.json().catch(() => ({}));
  const payment_id = b.razorpay_payment_id, order_id = b.razorpay_order_id, subscription_id = b.razorpay_subscription_id, signature = b.razorpay_signature;
  const ok = /^pay_\w+$/.test(payment_id || '') && (/^order_\w+$/.test(order_id || '') || /^sub_\w+$/.test(subscription_id || ''));
  if (!ok || !await checkPaymentSignature(env, { order_id: subscription_id ? null : order_id, subscription_id, payment_id, signature })) return json({ error: 'Payment could not be verified' }, 400);
  let plan, cid;
  try {
    const pay = await rzp(env, `payments/${payment_id}`, null, 'GET');
    if (!['authorized', 'captured'].includes(pay.status)) return json({ error: 'Payment not completed' }, 402);
    if (subscription_id) {
      const s = await rzp(env, `subscriptions/${subscription_id}`, null, 'GET');
      plan = s.notes?.plan; cid = 'rzp_' + subscription_id;
    } else {
      const o = await rzp(env, `orders/${order_id}`, null, 'GET');
      plan = o.notes?.plan; if (pay.order_id !== order_id || o.amount !== INR[plan]) return json({ error: 'Payment does not match the order' }, 400);
      const t = await readToken(env.TOKEN_SECRET, b.token); // a trip pass bought on a device that already has a plan adds to it
      cid = (await linkedRecord(env, payment_id))?.cid || (t?.cid && await getRecord(env, t.cid) ? t.cid : 'rzp_' + payment_id); // the order.paid webhook may have applied it already
    }
  } catch (e) { return json({ error: e.message }, 502); }
  if (!PLANS[plan]) return json({ error: 'Unknown plan' }, 400);
  let rec = await applyCheckout(env, cid, { id: payment_id, metadata: { plan }, subscription: subscription_id });
  if (subscription_id) { const t = await readToken(env.TOKEN_SECRET, b.token); if (t?.cid && await moveExtra(env, t.cid, cid)) rec = await getRecord(env, cid); } // top-up credits move to the new plan
  if (subscription_id || !rec.provider && cid.startsWith('rzp_')) { rec.provider = 'razorpay'; await putRecord(env, cid, rec); }
  if (subscription_id) await link(env, subscription_id, cid);
  await link(env, payment_id, cid);
  return json({ token: await signToken(env.TOKEN_SECRET, { cid, iat: Date.now() }), ...status(rec), bought: PLANS[plan].tier === 'credits' ? PLANS[plan].credits : undefined });
}
