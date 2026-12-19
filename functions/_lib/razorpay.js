// Razorpay (India): UPI, UPI Autopay, RuPay/cards, netbanking and wallets, priced in rupees.
// Razorpay's own Checkout window takes the payment, so no UPI id or card number ever reaches TripEdit.
// KV keeps only purchase records plus the ids that link a Razorpay payment or subscription to one.
import { hmacHex, getRecord, putRecord } from './util.js';

/* Rupee prices in paise (₹1 = 100 paise). Change a price here and the next checkout uses it:
   subscriptions get a matching Razorpay plan created automatically the first time a new amount is used. */
export const INR = { trip: 4900, month: 9900, year: 79900, ai: 39900, pack25: 19900, pack60: 44900, wedding: 149900 };
// top-up packs: worst case 25 credits cost ₹116 and 60 credits ₹278 of AI (all on $0.05 edits at ₹92.6/$)
const PERIOD = { month: ['monthly', 60], year: ['yearly', 10], ai: ['monthly', 60] }; // [period, billing cycles before the mandate ends]
const LABEL = { trip: 'TripEdit Premium, one trip (30 days)', month: 'TripEdit Premium, monthly', year: 'TripEdit Premium, yearly', ai: 'TripEdit Premium AI, monthly (60 AI credits)', pack25: '25 TripEdit AI credits', pack60: '60 TripEdit AI credits', wedding: 'TripEdit wedding pack (120 AI credits + 30 days of Premium)' };
export const rzpLabel = plan => LABEL[plan];

export const rzpReady = env => !!(env.RAZORPAY_KEY_ID && env.RAZORPAY_KEY_SECRET);

export async function rzp(env, path, body, method = 'POST') {
  const res = await fetch(`https://api.razorpay.com/v1/${path}`, {
    method,
    headers: { authorization: 'Basic ' + btoa(`${env.RAZORPAY_KEY_ID}:${env.RAZORPAY_KEY_SECRET}`), 'content-type': 'application/json' },
    body: method === 'GET' ? undefined : JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.description || `Razorpay ${res.status}`);
  return data;
}

function safeEqual(a, b) { if (typeof a !== 'string' || a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }
/* Checkout's handler signature: HMAC-SHA256(key_secret) over "order_id|payment_id", or "payment_id|subscription_id" for subscriptions. */
export async function checkPaymentSignature(env, { order_id, subscription_id, payment_id, signature }) {
  const msg = subscription_id ? `${payment_id}|${subscription_id}` : `${order_id}|${payment_id}`;
  return safeEqual(signature, await hmacHex(env.RAZORPAY_KEY_SECRET, msg));
}
/* Webhooks: X-Razorpay-Signature = HMAC-SHA256(webhook secret) over the raw body. */
export const checkWebhookSignature = async (secret, header, raw) => !!secret && safeEqual(header, await hmacHex(secret, raw));

/* One Razorpay plan per (plan, price). Created on first use and remembered in KV, so there is nothing to set up by hand. */
export async function planId(env, plan) {
  const amount = INR[plan], [period] = PERIOD[plan], key = `rzpplan:${plan}:${amount}`;
  const known = await env.ENTITLEMENTS.get(key); if (known) return known;
  const p = await rzp(env, 'plans', { period, interval: 1, item: { name: LABEL[plan], amount, currency: 'INR' }, notes: { tripedit_plan: plan } });
  await env.ENTITLEMENTS.put(key, p.id); return p.id;
}
export const totalCount = plan => PERIOD[plan][1];

/* Which purchase record a Razorpay payment or subscription belongs to. */
export const linkKey = id => `rzplink:${id}`;
export async function linkedRecord(env, id) {
  const cid = await env.ENTITLEMENTS.get(linkKey(id)); if (!cid) return null;
  return { cid, rec: await getRecord(env, cid) };
}
export const link = (env, id, cid) => env.ENTITLEMENTS.put(linkKey(id), cid);
export { getRecord, putRecord };
