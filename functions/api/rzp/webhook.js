import { json, PLANS } from '../../_lib/util.js';
import { checkWebhookSignature, linkedRecord, link, putRecord, getRecord } from '../../_lib/razorpay.js';
import { applyCheckout } from '../verify.js';
// Razorpay -> TripEdit events keep purchase records current: renewals (fresh AI credits), cancellations, failed renewals, refunds.
export async function onRequestPost({ request, env }) {
  const raw = await request.text();
  if (!await checkWebhookSignature(env.RAZORPAY_WEBHOOK_SECRET, request.headers.get('x-razorpay-signature'), raw)) return json({ error: 'Bad signature' }, 400);
  const ev = JSON.parse(raw), pl = ev.payload || {};
  const sub = pl.subscription?.entity, pay = pl.payment?.entity;
  if (ev.event === 'subscription.charged' && sub && pay) {
    const plan = sub.notes?.plan; if (!PLANS[plan]) return json({ received: true, ignored: 'no plan' });
    const cid = (await linkedRecord(env, sub.id))?.cid || 'rzp_' + sub.id;
    const rec = await applyCheckout(env, cid, { id: pay.id, metadata: { plan }, subscription: sub.id });
    rec.provider = 'razorpay'; rec.status = 'active'; await putRecord(env, cid, rec);
    await link(env, sub.id, cid); await link(env, pay.id, cid);
  } else if (ev.event === 'order.paid' && pl.order?.entity && pay) {
    // a one-time order (trip pass or top-up pack) paid: apply it even if the phone closed before confirming (applyCheckout skips repeats)
    const o = pl.order.entity, plan = o.notes?.plan; if (!PLANS[plan] || PLANS[plan].mode !== 'payment') return json({ received: true, ignored: 'no plan' });
    const known = await linkedRecord(env, pay.id);
    const cid = known?.cid || (o.notes?.target && await getRecord(env, o.notes.target) ? o.notes.target : 'rzp_' + pay.id);
    const rec = await applyCheckout(env, cid, { id: pay.id, metadata: { plan } });
    if (!rec.provider && cid.startsWith('rzp_')) { rec.provider = 'razorpay'; await putRecord(env, cid, rec); }
    await link(env, pay.id, cid);
  } else if (sub && /^subscription\.(cancelled|completed|halted|paused|resumed)$/.test(ev.event)) {
    const l = await linkedRecord(env, sub.id);
    if (l?.rec && l.rec.subId === sub.id) { l.rec.status = ev.event === 'subscription.resumed' ? 'active' : 'canceled'; await putRecord(env, l.cid, l.rec); }
  } else if (/^refund\.(created|processed)$/.test(ev.event) || ev.event === 'payment.refunded') {
    const pid = pl.refund?.entity?.payment_id || pay?.id; const l = pid && await linkedRecord(env, pid);
    if (l?.rec && l.rec.plan === 'trip') { l.rec.status = 'canceled'; await putRecord(env, l.cid, l.rec); }
  }
  return json({ received: true });
}
