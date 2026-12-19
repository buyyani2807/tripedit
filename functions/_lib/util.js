// Shared helpers for the TripEdit Cloudflare Pages Functions.
import { syncSub } from './usage.js';
// No photo is ever written to storage here: KV holds only purchase records keyed by Stripe customer id or Razorpay subscription/payment id.

export const json = (data, status = 200, headers = {}) =>
  new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

const enc = new TextEncoder();
const b64url = buf => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));

async function hmacKey(secret) {
  return crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}
export async function hmacHex(secret, data) {
  const sig = await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(data));
  return [...new Uint8Array(sig)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function safeEqual(a, b) { if (a.length !== b.length) return false; let r = 0; for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i); return r === 0; }

/* Entitlement token: base64url(payload).base64url(HMAC-SHA256). Holds the Stripe customer id, never an email. */
export async function signToken(secret, payload) {
  const body = b64url(enc.encode(JSON.stringify(payload)));
  const sig = b64url(await crypto.subtle.sign('HMAC', await hmacKey(secret), enc.encode(body)));
  return `${body}.${sig}`;
}
export async function readToken(secret, token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const [body, sig] = token.split('.');
  const ok = await crypto.subtle.verify('HMAC', await hmacKey(secret), fromB64url(sig), enc.encode(body));
  if (!ok) return null;
  try { return JSON.parse(new TextDecoder().decode(fromB64url(body))); } catch { return null; }
}

/* Stripe webhook signature check (Stripe-Signature: t=...,v1=...), 5 minute tolerance. */
export async function verifyStripeSignature(secret, header, rawBody, now = Date.now()) {
  if (!header) return false;
  const parts = Object.fromEntries(header.split(',').map(p => p.split('=')).filter(p => p.length === 2).map(([k, v]) => [k.trim(), v.trim()]));
  const sigs = header.split(',').filter(p => p.trim().startsWith('v1=')).map(p => p.trim().slice(3));
  const t = Number(parts.t); if (!t || !sigs.length) return false;
  if (Math.abs(now / 1000 - t) > 300) return false;
  const expected = await hmacHex(secret, `${t}.${rawBody}`);
  return sigs.some(s => safeEqual(s, expected));
}

export async function stripe(env, path, params, method = 'POST') {
  const url = `https://api.stripe.com/v1/${path}` + (method === 'GET' && params ? `?${new URLSearchParams(params)}` : '');
  const res = await fetch(url, {
    method,
    headers: { authorization: `Bearer ${env.STRIPE_SECRET_KEY}`, 'content-type': 'application/x-www-form-urlencoded' },
    body: method === 'GET' ? undefined : new URLSearchParams(params),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data?.error?.message || `Stripe ${res.status}`);
  return data;
}

/* Plans: three Premium prices plus the Premium AI subscription. Price ids come from Stripe, set as env vars. */
export const PLANS = {
  month: { env: 'PRICE_PREMIUM_MONTH', mode: 'subscription', tier: 'premium' }, // Stripe price: $3.99/month (Dec 18)
  year: { env: 'PRICE_PREMIUM_YEAR', mode: 'subscription', tier: 'premium' }, // Stripe price: $29.99/year (Dec 18)
  trip: { env: 'PRICE_PREMIUM_TRIP', mode: 'payment', tier: 'premium', days: 30 }, // one trip = 30 days of Premium (assumption)
  ai: { env: 'PRICE_PREMIUM_AI', mode: 'subscription', tier: 'ai', credits: 60 },
  // AI credit top-up packs (one-time). Bought credits never expire and work with or without a plan. usd: Stripe price in cents,
  // used when no PRICE_PACK_* id is set (Checkout then makes the price itself). Rupee prices are in _lib/razorpay.js.
  // Worst case every credit goes on the costliest edits ($0.05 a credit): 25 = $1.25, 60 = $3.00.
  pack25: { env: 'PRICE_PACK_25', mode: 'payment', tier: 'credits', credits: 25, usd: 249, name: '25 TripEdit AI credits' },
  pack60: { env: 'PRICE_PACK_60', mode: 'payment', tier: 'credits', credits: 60, usd: 549, name: '60 TripEdit AI credits' },
  // Wedding pack (approved Dec 17 at ₹999 / $11.99; Dec 19 ₹1,499 / $17.99 with the guest wall unlock): 120 AI credits (a typical wedding uses ~60: moments in 300 photos 15, titles 1,
  // AI cover 8, 3 portraits, 2 AI clips 20, ~15 fixes) plus 30 days of Premium for the event. Worst case 120 x $0.05 = $6.
  wedding: { env: 'PRICE_WEDDING', mode: 'payment', tier: 'credits', credits: 120, days: 30, usd: 1799, name: 'TripEdit wedding pack: 120 AI credits, 30 days of Premium and a full guest wall' },
};
export const isPack = plan => PLANS[plan]?.tier === 'credits';
// Provider: Stability AI's image models. Since Dec 10, 2026 Stability serves them only through Comfy (stability.comfy.org,
// same paths, same prices, billed to a Comfy account). 1 credit ~ one $0.04-0.05 call, so 60 credits cost at most ~$3 of the $5.99.
// The key is a Comfy API key ("comfyui-..."): secret COMFY_API_KEY, or the old STABILITY_API_KEY name if the new key was pasted there.
export const aiKey = env => env.COMFY_API_KEY || env.STABILITY_API_KEY || '';
export const AI_CREDITS = 60;
export const AI_COST = { remove: 1, replace: 1, background: 1, expand: 1, upscale: 1, restore: 8, aistyle: 1, sky: 1, avatar: 1, video: 10, moments: 1, story: 1 }; // avatar: one AI avatar picture (~$0.018); moments: AI looks at up to 20 event photos; story: AI writes an event's titles // video: one 5 s AI clip (~$0.11)

export async function getRecord(env, cid) { const r = await env.ENTITLEMENTS.get(`cust:${cid}`); return r ? JSON.parse(r) : null; }
// Every record write also updates the count of active Premium AI subscribers, which the daily AI caps grow with.
export async function putRecord(env, cid, rec) { await env.ENTITLEMENTS.put(`cust:${cid}`, JSON.stringify(rec)); await syncSub(env, cid, rec); }

/* What a record allows right now. */
export function status(rec, now = Date.now()) {
  if (!rec) return { premium: false, ai: false, credits: 0, extra: 0 };
  // tier 'credits': a record that holds only top-up credits (no plan)
  const active = rec.status === 'active' && rec.tier !== 'credits' && (!rec.until || rec.until > now);
  const ai = active && rec.tier === 'ai';
  let credits = rec.credits || 0;
  if (ai && rec.creditsReset && rec.creditsReset < now) credits = AI_CREDITS;
  // credits: this month's Premium AI credits; extra: bought top-up credits (kept until used)
  return { premium: active, ai, credits: ai ? credits : 0, extra: rec.extra || 0, plan: rec.tier === 'credits' ? null : rec.plan, until: rec.until || null, provider: rec.provider || 'stripe', cancelAt: rec.cancelAt || null };
}
