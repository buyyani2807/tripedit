import { json, PLANS, readToken, getRecord } from '../../_lib/util.js';
import { INR, rzp, rzpReady, planId, totalCount, rzpLabel } from '../../_lib/razorpay.js';
// Starts a Razorpay payment in rupees. A trip pass is a one-time order; monthly, yearly and Premium AI are
// subscriptions the buyer approves once (UPI Autopay, card or e-mandate) and Razorpay renews.
export async function onRequestPost({ request, env }) {
  if (!rzpReady(env) || !env.ENTITLEMENTS) return json({ error: 'UPI payments aren’t switched on yet' }, 501);
  const { plan, token } = await request.json().catch(() => ({}));
  const p = PLANS[plan]; if (!p || !INR[plan]) return json({ error: 'Unknown plan' }, 400);
  const base = { key: env.RAZORPAY_KEY_ID, plan, amount: INR[plan], currency: 'INR', description: rzpLabel(plan) };
  try {
    if (p.mode === 'payment') {
      // target: the purchase this phone already has, so a trip pass or top-up pack adds to it (also used by the order.paid webhook)
      const t = await readToken(env.TOKEN_SECRET, token), target = t?.cid && await getRecord(env, t.cid) ? t.cid : undefined;
      const o = await rzp(env, 'orders', { amount: INR[plan], currency: 'INR', receipt: 'te_' + crypto.randomUUID().slice(0, 30), notes: { plan, ...(target ? { target } : {}) } });
      return json({ ...base, order_id: o.id });
    }
    const s = await rzp(env, 'subscriptions', { plan_id: await planId(env, plan), total_count: totalCount(plan), customer_notify: 1, notes: { plan } });
    return json({ ...base, subscription_id: s.id });
  } catch (e) { return json({ error: e.message }, 502); }
}
