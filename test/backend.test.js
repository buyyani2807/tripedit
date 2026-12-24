import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hmacHex, signToken, readToken, verifyStripeSignature, AI_COST } from '../functions/_lib/util.js';
import * as checkout from '../functions/api/checkout.js';
import * as verify from '../functions/api/verify.js';
import * as entitlement from '../functions/api/entitlement.js';
import * as webhook from '../functions/api/webhook.js';
import * as config from '../functions/api/config.js';
import * as trends from '../functions/api/trends.js';
import * as ai from '../functions/api/ai/edit.js';

const kv = () => { const m = new Map(); return { get: async k => m.get(k) ?? null, put: async (k, v) => { m.set(k, v); }, m }; };
const baseEnv = () => ({ STRIPE_SECRET_KEY: 'sk_test_x', STRIPE_WEBHOOK_SECRET: 'whsec_x', TOKEN_SECRET: 'tok_secret', ENTITLEMENTS: kv(), PRICE_PREMIUM_MONTH: 'price_m', PRICE_PREMIUM_YEAR: 'price_y', PRICE_PREMIUM_TRIP: 'price_t', PRICE_PREMIUM_AI: 'price_ai' });
const post = (path, body, headers = {}) => new Request('https://tripedit.example' + path, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: typeof body === 'string' ? body : JSON.stringify(body) });
let stripeCalls = [];
const mockFetch = handler => { globalThis.fetch = async (url, init) => { stripeCalls.push({ url: String(url), init }); return handler(String(url), init); }; };
const jres = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json' } });

test('stripe signature: valid, tampered, stale', async () => {
  const body = '{"a":1}', t = Math.floor(Date.now() / 1000);
  const sig = await hmacHex('whsec_x', `${t}.${body}`);
  assert.equal(await verifyStripeSignature('whsec_x', `t=${t},v1=${sig}`, body), true);
  assert.equal(await verifyStripeSignature('whsec_x', `t=${t},v1=${sig}`, body + ' '), false);
  assert.equal(await verifyStripeSignature('whsec_x', `t=${t - 1000},v1=${await hmacHex('whsec_x', `${t - 1000}.${body}`)}`, body), false);
});
test('entitlement token: round trip and tamper', async () => {
  const tok = await signToken('s', { cid: 'cus_1' });
  assert.equal((await readToken('s', tok)).cid, 'cus_1');
  assert.equal(await readToken('other', tok), null);
  assert.equal(await readToken('s', tok.replace(/^./, c => c === 'e' ? 'f' : 'e')), null);
});
test('config reports payments only when configured', async () => {
  assert.equal((await (await config.onRequestGet({ env: {} })).json()).payments, false);
  const c = await (await config.onRequestGet({ env: baseEnv() })).json();
  assert.equal(c.payments, true); assert.equal(c.ai, false);
});
test('checkout creates a subscription session for the monthly plan', async () => {
  stripeCalls = []; mockFetch(() => jres({ url: 'https://checkout.stripe.com/c/pay/cs_test_1' }));
  const r = await checkout.onRequestPost({ request: post('/api/checkout', { plan: 'month' }), env: baseEnv() });
  assert.equal((await r.json()).url, 'https://checkout.stripe.com/c/pay/cs_test_1');
  const p = new URLSearchParams(stripeCalls[0].init.body);
  assert.equal(p.get('mode'), 'subscription'); assert.equal(p.get('line_items[0][price]'), 'price_m'); assert.equal(p.get('metadata[plan]'), 'month');
  assert.equal((await checkout.onRequestPost({ request: post('/api/checkout', { plan: 'gold' }), env: baseEnv() })).status, 400);
});
test('verify -> token -> entitlement; webhook cancellation ends Premium', async () => {
  const env = baseEnv();
  mockFetch(() => jres({ id: 'cs_1', status: 'complete', payment_status: 'paid', customer: 'cus_9', subscription: 'sub_9', metadata: { plan: 'year' } }));
  const v = await (await verify.onRequestPost({ request: post('/api/verify', { session_id: 'cs_1' }), env })).json();
  assert.equal(v.premium, true); assert.ok(v.token);
  let e = await (await entitlement.onRequestPost({ request: post('/api/entitlement', { token: v.token }), env })).json();
  assert.equal(e.premium, true);
  const ev = JSON.stringify({ type: 'customer.subscription.deleted', data: { object: { id: 'sub_9', customer: 'cus_9', status: 'canceled' } } });
  const t = Math.floor(Date.now() / 1000);
  const wr = await webhook.onRequestPost({ request: post('/api/webhook', ev, { 'stripe-signature': `t=${t},v1=${await hmacHex('whsec_x', `${t}.${ev}`)}` }), env });
  assert.equal(wr.status, 200);
  e = await (await entitlement.onRequestPost({ request: post('/api/entitlement', { token: v.token }), env })).json();
  assert.equal(e.premium, false);
  const bad = await webhook.onRequestPost({ request: post('/api/webhook', ev, { 'stripe-signature': `t=${t},v1=deadbeef` }), env });
  assert.equal(bad.status, 400);
});
test('unpaid session is refused; trip pass lasts 30 days', async () => {
  const env = baseEnv();
  mockFetch(() => jres({ id: 'cs_2', status: 'open', payment_status: 'unpaid', customer: 'cus_2', metadata: { plan: 'trip' } }));
  assert.equal((await verify.onRequestPost({ request: post('/api/verify', { session_id: 'cs_2' }), env })).status, 402);
  mockFetch(() => jres({ id: 'cs_3', status: 'complete', payment_status: 'paid', customer: 'cus_3', metadata: { plan: 'trip' } }));
  const v = await (await verify.onRequestPost({ request: post('/api/verify', { session_id: 'cs_3' }), env })).json();
  assert.equal(v.premium, true); const days = (v.until - Date.now()) / 864e5; assert.ok(days > 29.9 && days <= 30);
});
test('Premium AI: refuses without plan, 501 until provider set, spends a credit when it works', async () => {
  const env = baseEnv();
  mockFetch(() => jres({ id: 'cs_4', status: 'complete', payment_status: 'paid', customer: 'cus_4', subscription: 'sub_4', metadata: { plan: 'month' } }));
  const prem = await (await verify.onRequestPost({ request: post('/api/verify', { session_id: 'cs_4' }), env })).json();
  const form = tok => { const f = new FormData(); f.set('token', tok); f.set('op', 'remove'); f.set('image', new File([new Uint8Array(100)], 'i.jpg', { type: 'image/jpeg' })); return new Request('https://tripedit.example/api/ai/edit', { method: 'POST', body: f }); };
  assert.equal((await ai.onRequestPost({ request: form(prem.token), env })).status, 402);
  mockFetch(() => jres({ id: 'cs_5', status: 'complete', payment_status: 'paid', customer: 'cus_5', subscription: 'sub_5', metadata: { plan: 'ai' } }));
  const aiTok = (await (await verify.onRequestPost({ request: post('/api/verify', { session_id: 'cs_5' }), env })).json()).token;
  assert.equal((await ai.onRequestPost({ request: form(aiTok), env })).status, 501);
  env.STABILITY_API_KEY = 'sk-stab';
  let seen = null; mockFetch((url, init) => { seen = { url, init }; return new Response(new Uint8Array([137, 80, 78, 71]), { headers: { 'content-type': 'image/png' } }); });
  const r = await ai.onRequestPost({ request: form(aiTok), env });
  assert.equal(r.status, 200); assert.equal(r.headers.get('x-credits-left'), '59');
  assert.match(String(seen.url), /\/v2beta\/stable-image\/edit\/erase$/); assert.equal(seen.init.headers.authorization, 'Bearer sk-stab');
  // Stability's image API moved to Comfy on Dec 10, 2026: default host is stability.comfy.org, and COMFY_API_KEY wins over the old name
  assert.match(String(seen.url), /^https:\/\/stability\.comfy\.org\/v2beta\/stable-image\//);
  env.COMFY_API_KEY = 'comfyui-abc';
  await ai.onRequestPost({ request: form(aiTok), env });
  assert.equal(seen.init.headers.authorization, 'Bearer comfyui-abc');
  // a refused key gives a plain message and spends no credits
  mockFetch(() => jres({ errors: ['unauthorized'] }, 401));
  const bad = await ai.onRequestPost({ request: form(aiTok), env });
  assert.equal(bad.status, 502); assert.match((await bad.json()).error, /key was refused/);
  env.COMFY_API_KEY = ''; mockFetch((url, init) => { seen = { url, init }; return new Response(new Uint8Array([137, 80, 78, 71]), { headers: { 'content-type': 'image/png' } }); });
  // restore costs 8 credits and goes to conservative upscale
  const f2 = new FormData(); f2.set('token', aiTok); f2.set('op', 'restore'); f2.set('image', new File([new Uint8Array(100)], 'i.jpg', { type: 'image/jpeg' }));
  const r2 = await ai.onRequestPost({ request: new Request('https://tripedit.example/api/ai/edit', { method: 'POST', body: f2 }), env });
  assert.equal(r2.headers.get('x-credits-left'), '50'); assert.match(String(seen.url), /upscale\/conservative$/);
  // expand sends the margins to outpaint; replace without a prompt is refused before calling the provider
  const f3 = new FormData(); f3.set('token', aiTok); f3.set('op', 'expand'); f3.set('left', '200'); f3.set('down', '5000'); f3.set('image', new File([new Uint8Array(100)], 'i.jpg', { type: 'image/jpeg' }));
  await ai.onRequestPost({ request: new Request('https://tripedit.example/api/ai/edit', { method: 'POST', body: f3 }), env });
  assert.match(String(seen.url), /edit\/outpaint$/); assert.equal(seen.init.body.get('left'), '200'); assert.equal(seen.init.body.get('down'), '2000');
  const f4 = new FormData(); f4.set('token', aiTok); f4.set('op', 'replace'); f4.set('image', new File([new Uint8Array(100)], 'i.jpg', { type: 'image/jpeg' }));
  assert.equal((await ai.onRequestPost({ request: new Request('https://tripedit.example/api/ai/edit', { method: 'POST', body: f4 }), env })).status, 400);
  // AI art style: fixed styles only, sent to structure control with the style's prompt and preset, 1 credit
  const mkf = (op, extra) => { const f = new FormData(); f.set('token', aiTok); f.set('op', op); f.set('image', new File([new Uint8Array(100)], 'i.jpg', { type: 'image/jpeg' })); for (const [k, v] of Object.entries(extra)) f.set(k, v); return new Request('https://tripedit.example/api/ai/edit', { method: 'POST', body: f }); };
  const rs = await ai.onRequestPost({ request: mkf('aistyle', { style: 'anime' }), env });
  assert.equal(rs.status, 200); assert.equal(rs.headers.get('x-credits-left'), '48');
  assert.match(String(seen.url), /control\/structure$/); assert.equal(seen.init.body.get('style_preset'), 'anime'); assert.match(seen.init.body.get('prompt'), /anime/); assert.equal(seen.init.body.get('control_strength'), '0.75');
  await ai.onRequestPost({ request: mkf('aistyle', { style: 'watercolor' }), env }); assert.equal(seen.init.body.get('style_preset'), null);
  seen = null; assert.equal((await ai.onRequestPost({ request: mkf('aistyle', { style: 'anything', prompt: 'x' }), env })).status, 400); assert.equal(seen, null);
  // sky swap: search-and-replace on "sky", a preset sky or the user's own words
  await ai.onRequestPost({ request: mkf('sky', { sky: 'sunset' }), env });
  assert.match(String(seen.url), /edit\/search-and-replace$/); assert.equal(seen.init.body.get('search_prompt'), 'sky'); assert.match(seen.init.body.get('prompt'), /golden sunset/);
  await ai.onRequestPost({ request: mkf('sky', { sky: 'sunset', prompt: 'monsoon clouds over hills' }), env }); assert.match(seen.init.body.get('prompt'), /^monsoon clouds over hills/);
  assert.equal((await ai.onRequestPost({ request: mkf('sky', {}), env })).status, 400);
});

test('Premium AI tester code works without a subscription and spends nothing', async () => {
  const env = { ...baseEnv(), STABILITY_API_KEY: 'k', AI_TEST_CODE: 'letmein' };
  mockFetch(() => new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }));
  const mk = code => { const f = new FormData(); f.set('code', code); f.set('op', 'upscale'); f.set('image', new File([new Uint8Array(10)], 'i.jpg')); return new Request('https://x.example/api/ai/edit', { method: 'POST', body: f }); };
  assert.equal((await ai.onRequestPost({ request: mk('wrong'), env })).status, 401);
  const r = await ai.onRequestPost({ request: mk('letmein'), env }); assert.equal(r.status, 200); assert.equal(r.headers.get('x-credits-left'), 'tester');
  const c = await (await config.onRequestGet({ env })).json(); assert.equal(c.ai, true); assert.equal(c.aiTest, true);
});

test('trends: built-in list, overridable from TRENDS_JSON', async () => {
  const a = await (await trends.onRequestGet({ env: {} })).json();
  assert.equal(a.max.instagram, 5); assert.ok(a.places.length > 20);
  const b = await (await trends.onRequestGet({ env: { TRENDS_JSON: '{"always":{"instagram":["#newtrend"]}}' } })).json();
  assert.deepEqual(b.always.instagram, ['#newtrend']); assert.equal(b.max.instagram, 5);
  const c = await (await trends.onRequestGet({ env: { TRENDS_JSON: 'not json' } })).json(); assert.equal(c.max.instagram, 5);
});

import { previewPage, PREVIEW_BOT } from '../worker/index.js';
import { readFileSync } from 'node:fs';
test('link-preview crawlers get a small page with absolute og tags', () => {
  assert.ok(PREVIEW_BOT.test('WhatsApp/2.23.20.0 A')); assert.ok(PREVIEW_BOT.test('facebookexternalhit/1.1')); assert.ok(!PREVIEW_BOT.test('Mozilla/5.0 (iPhone; CPU iPhone OS 17_0) Safari/604.1'));
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8'), p = previewPage(html, 'https://example.app');
  assert.ok(p.length < 6000, 'small: ' + p.length);
  assert.match(p, /<meta property="og:title" content="TripEdit:/);
  assert.match(p, /<meta property="og:image" content="https:\/\/example\.app\/og\/tripedit-share-2\.jpg">/);
  assert.match(p, /<meta property="og:description"/); assert.ok(!p.includes('tripedit.workers.dev'));
});

// --- AI spending cap + admin dashboard (Durable Object emulated with node:sqlite) ---
import { DatabaseSync } from 'node:sqlite';
import { UsageMeter, dayKey, AI_PRICE_USD, DEFAULT_DAILY_CAP_USD } from '../functions/_lib/usage.js';
import * as adminUsage from '../functions/api/admin/usage.js';
import * as adminCap from '../functions/api/admin/cap.js';
import worker from '../worker/index.js';
const fakeUsageNS = () => {
  const db = new DatabaseSync(':memory:');
  const sql = { exec: (q, ...b) => { const st = db.prepare(q); return /^\s*(SELECT)/i.test(q) ? st.all(...b) : (st.run(...b), []); } };
  const obj = new UsageMeter({ storage: { sql } });
  return { idFromName: n => n, get: () => ({ fetch: (u, init) => obj.fetch(new Request(u, init)) }) };
};
const aiReq = (op = 'remove', code = 'letmein') => { const f = new FormData(); f.set('code', code); f.set('op', op); f.set('image', new File([new Uint8Array(10)], 'i.jpg')); return new Request('https://x.example/api/ai/edit', { method: 'POST', body: f }); };
const admin = (path, tok, body) => new Request('https://x.example/api/admin/' + path, { method: body ? 'POST' : 'GET', headers: { authorization: 'Bearer ' + tok, 'content-type': 'application/json' }, body: body ? JSON.stringify(body) : undefined });

test('daily cap: counts spend, blocks with a friendly 429 when the cap is hit, failed calls are refunded', async () => {
  const env = { ...baseEnv(), STABILITY_API_KEY: 'k', AI_TEST_CODE: 'letmein', USAGE: fakeUsageNS(), AI_DAILY_CAP_USD: '0.45', ADMIN_TOKEN: 'owner-secret-123' };
  let fail = false; mockFetch(() => fail ? jres({ errors: ['boom'] }, 500) : new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }));
  assert.equal((await ai.onRequestPost({ request: aiReq('restore'), env })).status, 200); // $0.40
  fail = true; assert.equal((await ai.onRequestPost({ request: aiReq('upscale'), env })).status, 502); fail = false; // refunded
  assert.equal((await ai.onRequestPost({ request: aiReq('upscale'), env })).status, 200); // $0.42
  const blocked = await ai.onRequestPost({ request: aiReq('remove'), env }); // +0.05 would pass $0.45
  assert.equal(blocked.status, 429); assert.match((await blocked.json()).error, /try again tomorrow/);
  const s = await (await adminUsage.onRequestGet({ request: admin('usage', 'owner-secret-123'), env })).json();
  const today = s.daily.find(d => d.day === dayKey());
  assert.equal(s.cap, 0.45); assert.equal(today.calls, 3); assert.equal(today.ok, 2); assert.equal(today.failed, 1); assert.equal(today.blocked, 1);
  assert.equal(today.cost, Math.round((AI_PRICE_USD.restore + AI_PRICE_USD.upscale) * 100) / 100);
  assert.equal(s.usersToday[0].user, 'tester'); assert.equal(s.ops.find(o => o.op === 'restore').calls, 1);
  // owner raises the cap on the dashboard, then pauses AI, then goes back to the Worker variable
  assert.equal((await (await adminCap.onRequestPost({ request: admin('cap', 'owner-secret-123', { cap: 2 }), env })).json()).cap, 2);
  assert.equal((await ai.onRequestPost({ request: aiReq('remove'), env })).status, 200);
  await adminCap.onRequestPost({ request: admin('cap', 'owner-secret-123', { cap: 0 }), env });
  assert.equal((await ai.onRequestPost({ request: aiReq('upscale'), env })).status, 429);
  await adminCap.onRequestPost({ request: admin('cap', 'owner-secret-123', { cap: null }), env });
  assert.equal((await (await adminUsage.onRequestGet({ request: admin('usage', 'owner-secret-123'), env })).json()).cap, 0.45);
  assert.equal((await adminCap.onRequestPost({ request: admin('cap', 'owner-secret-123', { cap: -1 }), env })).status, 400);
});
test('subscriber usage is logged per Stripe customer with credits', async () => {
  const env = { ...baseEnv(), STABILITY_API_KEY: 'k', USAGE: fakeUsageNS(), ADMIN_TOKEN: 'owner-secret-123' };
  mockFetch(() => jres({ id: 'cs_6', status: 'complete', payment_status: 'paid', customer: 'cus_66', subscription: 'sub_6', metadata: { plan: 'ai' } }));
  const tok = (await (await verify.onRequestPost({ request: post('/api/verify', { session_id: 'cs_6' }), env })).json()).token;
  mockFetch(() => new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }));
  const f = new FormData(); f.set('token', tok); f.set('op', 'restore'); f.set('image', new File([new Uint8Array(10)], 'i.jpg'));
  assert.equal((await ai.onRequestPost({ request: new Request('https://x.example/api/ai/edit', { method: 'POST', body: f }), env })).status, 200);
  const s = await (await adminUsage.onRequestGet({ request: admin('usage', 'owner-secret-123'), env })).json();
  assert.deepEqual([s.usersToday[0].user, s.usersToday[0].credits], ['cus_66', 8]); assert.equal(s.cap, DEFAULT_DAILY_CAP_USD);
});
test('admin API: hidden without ADMIN_TOKEN, refuses a wrong password; AI still works with no USAGE binding', async () => {
  const env = { ...baseEnv(), STABILITY_API_KEY: 'k', AI_TEST_CODE: 'letmein', USAGE: fakeUsageNS() };
  assert.equal((await adminUsage.onRequestGet({ request: admin('usage', 'x'), env })).status, 404);
  env.ADMIN_TOKEN = 'owner-secret-123';
  assert.equal((await adminUsage.onRequestGet({ request: admin('usage', 'owner-secret-12'), env })).status, 401);
  assert.equal((await adminCap.onRequestPost({ request: admin('cap', 'nope', { cap: 100 }), env })).status, 401);
  assert.equal((await adminUsage.onRequestGet({ request: new Request('https://x.example/api/admin/usage'), env })).status, 401);
  delete env.USAGE; mockFetch(() => new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }));
  assert.equal((await ai.onRequestPost({ request: aiReq(), env })).status, 200);
  assert.equal((await adminUsage.onRequestGet({ request: admin('usage', 'owner-secret-123'), env })).status, 503);
});
test('/admin page is served by the Worker with noindex and holds no data', async () => {
  const r = await worker.fetch(new Request('https://x.example/admin'), { ASSETS: { fetch: () => new Response('asset') } }, {});
  assert.equal(r.status, 200); assert.match(r.headers.get('x-robots-tag'), /noindex/); assert.equal(r.headers.get('cache-control'), 'no-store');
  const html = await r.text(); assert.match(html, /Admin password/); assert.ok(!/cus_|ADMIN_TOKEN=/.test(html));
  assert.ok(!readFileSync(new URL('../public/index.html', import.meta.url), 'utf8').includes('/admin'), 'the public app never links to /admin');
});

/* ---------- Razorpay (UPI, rupees) ---------- */
import * as rzCheckout from '../functions/api/rzp/checkout.js';
import * as rzVerify from '../functions/api/rzp/verify.js';
import * as rzWebhook from '../functions/api/rzp/webhook.js';
import * as rzCancel from '../functions/api/rzp/cancel.js';
import { INR } from '../functions/_lib/razorpay.js';
const rzEnv = () => ({ RAZORPAY_KEY_ID: 'rzp_test_k', RAZORPAY_KEY_SECRET: 'rz_secret', RAZORPAY_WEBHOOK_SECRET: 'rz_wh', TOKEN_SECRET: 'tok_secret', ENTITLEMENTS: kv() });
/* a tiny fake Razorpay API */
function fakeRazorpay() {
  const st = { orders: new Map(), subs: new Map(), pays: new Map(), plans: [], calls: [] };
  mockFetch((url, init) => {
    const path = url.replace('https://api.razorpay.com/v1/', ''), body = init?.body ? JSON.parse(init.body) : null;
    st.calls.push({ path, method: init?.method, body, auth: init?.headers?.authorization });
    if (path === 'plans') { const id = 'plan_' + (st.plans.length + 1); st.plans.push({ id, ...body }); return jres({ id }); }
    if (path === 'orders') { const id = 'order_' + (st.orders.size + 1); st.orders.set(id, { id, ...body }); return jres({ id, ...body }); }
    if (path === 'subscriptions') { const id = 'sub_R' + (st.subs.size + 1); st.subs.set(id, { id, status: 'created', ...body }); return jres(st.subs.get(id)); }
    let m;
    if ((m = path.match(/^orders\/(\w+)$/))) return jres(st.orders.get(m[1]));
    if ((m = path.match(/^subscriptions\/(\w+)\/cancel$/))) return jres({ ...st.subs.get(m[1]), status: 'active', current_end: 1900000000 });
    if ((m = path.match(/^subscriptions\/(\w+)$/))) return jres(st.subs.get(m[1]));
    if ((m = path.match(/^payments\/(\w+)$/))) return st.pays.has(m[1]) ? jres(st.pays.get(m[1])) : jres({ error: { description: 'not found' } }, 400);
    return jres({ error: { description: 'unexpected ' + path } }, 400);
  });
  return st;
}
const rzWebhookReq = async (obj, secret = 'rz_wh') => { const raw = JSON.stringify(obj); return post('/api/rzp/webhook', raw, { 'x-razorpay-signature': await hmacHex(secret, raw) }); };

test('config: UPI turns payments on with rupee prices, Stripe not needed', async () => {
  const c = await (await config.onRequestGet({ env: rzEnv() })).json();
  assert.equal(c.payments, true); assert.equal(c.upi, true); assert.equal(c.stripe, false);
  assert.deepEqual(c.inr, INR); assert.equal(c.plans.month, true); assert.equal(c.stripePlans.month, false);
  const both = await (await config.onRequestGet({ env: { ...baseEnv(), ...rzEnv() } })).json();
  assert.equal(both.stripe, true); assert.equal(both.upi, true);
  assert.equal((await (await config.onRequestGet({ env: { ...rzEnv(), ENTITLEMENTS: undefined } })).json()).payments, false);
});
test('UPI trip pass: order in paise, signed receipt verified, 30 days of Premium, forged receipts refused', async () => {
  const env = rzEnv(), st = fakeRazorpay();
  const o = await (await rzCheckout.onRequestPost({ request: post('/api/rzp/checkout', { plan: 'trip' }), env })).json();
  assert.equal(o.order_id, 'order_1'); assert.equal(o.amount, INR.trip); assert.equal(o.currency, 'INR'); assert.equal(o.key, 'rzp_test_k');
  assert.equal(st.calls[0].body.amount, INR.trip); assert.equal(st.calls[0].body.notes.plan, 'trip');
  assert.equal(st.calls[0].auth, 'Basic ' + btoa('rzp_test_k:rz_secret'));
  st.pays.set('pay_1', { id: 'pay_1', status: 'captured', order_id: 'order_1', amount: INR.trip });
  const good = { razorpay_payment_id: 'pay_1', razorpay_order_id: 'order_1', razorpay_signature: await hmacHex('rz_secret', 'order_1|pay_1') };
  assert.equal((await rzVerify.onRequestPost({ request: post('/api/rzp/verify', { ...good, razorpay_signature: 'f'.repeat(64) }), env })).status, 400);
  assert.equal((await rzVerify.onRequestPost({ request: post('/api/rzp/verify', { ...good, razorpay_signature: await hmacHex('wrong', 'order_1|pay_1') }), env })).status, 400);
  const v = await (await rzVerify.onRequestPost({ request: post('/api/rzp/verify', good), env })).json();
  assert.equal(v.premium, true); assert.equal(v.plan, 'trip'); assert.equal(v.provider, 'razorpay'); assert.ok(v.token);
  const days = (v.until - Date.now()) / 864e5; assert.ok(days > 29.9 && days <= 30);
  // same receipt twice does not add another 30 days
  const v2 = await (await rzVerify.onRequestPost({ request: post('/api/rzp/verify', good), env })).json(); assert.equal(v2.until, v.until);
  // refund ends the pass
  assert.equal((await rzWebhook.onRequestPost({ request: await rzWebhookReq({ event: 'refund.processed', payload: { refund: { entity: { payment_id: 'pay_1' } } } }, 'bad'), env })).status, 400);
  await rzWebhook.onRequestPost({ request: await rzWebhookReq({ event: 'refund.processed', payload: { refund: { entity: { payment_id: 'pay_1' } } } }), env });
  const e = await (await entitlement.onRequestPost({ request: post('/api/entitlement', { token: v.token }), env })).json();
  assert.equal(e.premium, false);
});
test('UPI trip: a payment that is not captured, or for another order, is refused', async () => {
  const env = rzEnv(), st = fakeRazorpay();
  await rzCheckout.onRequestPost({ request: post('/api/rzp/checkout', { plan: 'trip' }), env });
  st.pays.set('pay_2', { id: 'pay_2', status: 'failed', order_id: 'order_1' });
  const r = await rzVerify.onRequestPost({ request: post('/api/rzp/verify', { razorpay_payment_id: 'pay_2', razorpay_order_id: 'order_1', razorpay_signature: await hmacHex('rz_secret', 'order_1|pay_2') }), env });
  assert.equal(r.status, 402);
  st.pays.set('pay_3', { id: 'pay_3', status: 'captured', order_id: 'order_9' });
  const r2 = await rzVerify.onRequestPost({ request: post('/api/rzp/verify', { razorpay_payment_id: 'pay_3', razorpay_order_id: 'order_1', razorpay_signature: await hmacHex('rz_secret', 'order_1|pay_3') }), env });
  assert.equal(r2.status, 400);
});
test('UPI Autopay Premium AI: plan created once, renewal refills credits, cancel at period end, cancelled event ends it', async () => {
  const env = rzEnv(), st = fakeRazorpay();
  const o = await (await rzCheckout.onRequestPost({ request: post('/api/rzp/checkout', { plan: 'ai' }), env })).json();
  assert.equal(o.subscription_id, 'sub_R1'); assert.equal(st.plans.length, 1);
  assert.deepEqual(st.plans[0].item, { name: 'TripEdit Premium AI, monthly (60 AI credits)', amount: INR.ai, currency: 'INR' }); assert.equal(st.plans[0].period, 'monthly');
  await rzCheckout.onRequestPost({ request: post('/api/rzp/checkout', { plan: 'ai' }), env });
  assert.equal(st.plans.length, 1, 'plan reused for the same price');
  st.pays.set('pay_a', { id: 'pay_a', status: 'captured' });
  const v = await (await rzVerify.onRequestPost({ request: post('/api/rzp/verify', { razorpay_payment_id: 'pay_a', razorpay_subscription_id: 'sub_R1', razorpay_signature: await hmacHex('rz_secret', 'pay_a|sub_R1') }), env })).json();
  assert.equal(v.ai, true); assert.equal(v.credits, 60); assert.equal(v.provider, 'razorpay');
  // spend some credits, then a renewal arrives
  const rec = JSON.parse(env.ENTITLEMENTS.m.get('cust:rzp_sub_R1')); rec.credits = 3; env.ENTITLEMENTS.m.set('cust:rzp_sub_R1', JSON.stringify(rec));
  const sub = { id: 'sub_R1', status: 'active', notes: { plan: 'ai' } };
  await rzWebhook.onRequestPost({ request: await rzWebhookReq({ event: 'subscription.charged', payload: { subscription: { entity: sub }, payment: { entity: { id: 'pay_a' } } } }), env });
  assert.equal(JSON.parse(env.ENTITLEMENTS.m.get('cust:rzp_sub_R1')).credits, 3, 'the first charge was already applied');
  await rzWebhook.onRequestPost({ request: await rzWebhookReq({ event: 'subscription.charged', payload: { subscription: { entity: sub }, payment: { entity: { id: 'pay_b' } } } }), env });
  assert.equal(JSON.parse(env.ENTITLEMENTS.m.get('cust:rzp_sub_R1')).credits, 60);
  const c = await (await rzCancel.onRequestPost({ request: post('/api/rzp/cancel', { token: v.token }), env })).json();
  assert.equal(c.until, 1900000000 * 1000); assert.deepEqual(st.calls.at(-1).body, { cancel_at_cycle_end: 1 });
  let e = await (await entitlement.onRequestPost({ request: post('/api/entitlement', { token: v.token }), env })).json();
  assert.equal(e.ai, true); assert.equal(e.cancelAt, 1900000000 * 1000);
  await rzWebhook.onRequestPost({ request: await rzWebhookReq({ event: 'subscription.cancelled', payload: { subscription: { entity: { ...sub, status: 'cancelled' } } } }), env });
  e = await (await entitlement.onRequestPost({ request: post('/api/entitlement', { token: v.token }), env })).json();
  assert.equal(e.premium, false); assert.equal(e.ai, false);
});
test('UPI checkout refuses unknown plans and says when Razorpay is not set up', async () => {
  fakeRazorpay();
  assert.equal((await rzCheckout.onRequestPost({ request: post('/api/rzp/checkout', { plan: 'gold' }), env: rzEnv() })).status, 400);
  assert.equal((await rzCheckout.onRequestPost({ request: post('/api/rzp/checkout', { plan: 'month' }), env: baseEnv() })).status, 501);
});

// --- invite-a-friend rewards (Durable Object emulated with node:sqlite) ---
import { Referrals, REF } from '../functions/_lib/referrals.js';
import * as refApi from '../functions/api/ref.js';
import * as adminInvites from '../functions/api/admin/invites.js';
const fakeNS = Cls => {
  const db = new DatabaseSync(':memory:');
  const sql = { exec: (q, ...b) => { const st = db.prepare(q); return /^\s*(SELECT)/i.test(q) ? st.all(...b) : (st.run(...b), []); } };
  const obj = new Cls({ storage: { sql } });
  return { idFromName: n => n, get: () => ({ fetch: (u, init) => obj.fetch(new Request(u, init)) }) };
};
const refReq = (body, ip = '1.1.1.1') => new Request('https://x.example/api/ref', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) });
const refPost = async (env, body, ip) => { const r = await refApi.onRequestPost({ request: refReq(body, ip), env }); return { status: r.status, j: await r.json() }; };
const refAiReq = (w, op = 'remove') => { const f = new FormData(); f.set('ref', w.code); f.set('refkey', w.key); f.set('op', op); f.set('image', new File([new Uint8Array(10)], 'i.jpg')); return new Request('https://x.example/api/ai/edit', { method: 'POST', body: f }); };

test('invites: off until AI and storage exist; join, claim rewards both sides, status needs the key', async () => {
  assert.equal((await refPost({}, { action: 'join' })).status, 501);
  const env = { STABILITY_API_KEY: 'k', REFERRALS: fakeNS(Referrals) };
  assert.equal((await (await config.onRequestGet({ env })).json()).invites, true);
  const a = (await refPost(env, { action: 'join' }, '9.9.9.9')).j;
  assert.match(a.code, /^[A-Z2-9]{6}$/); assert.equal(a.credits, 0); assert.equal(a.key.length, 48);
  const b = await refPost(env, { action: 'claim', ref: a.code.toLowerCase() }, '8.8.8.8');
  assert.equal(b.status, 200); assert.equal(b.j.credits, REF.friendWelcome); assert.notEqual(b.j.code, a.code);
  const s = (await refPost(env, { action: 'status', code: a.code, key: a.key })).j;
  assert.equal(s.credits, REF.inviterReward); assert.equal(s.invited, 1);
  assert.equal((await refPost(env, { action: 'status', code: a.code, key: 'wrong' })).status, 404);
  assert.equal((await refPost(env, { action: 'claim', ref: 'ZZZZZZ' })).status, 404);
  assert.equal((await refPost(env, { action: 'claim', ref: 'bad!' })).status, 400);
});
test('invites: per-network limit and monthly reward cap', async () => {
  const env = { STABILITY_API_KEY: 'k', REFERRALS: fakeNS(Referrals) };
  const a = (await refPost(env, { action: 'join' })).j;
  for (let i = 0; i < REF.ipClaimsPerDay; i++) assert.equal((await refPost(env, { action: 'claim', ref: a.code }, '7.7.7.7')).status, 200);
  assert.equal((await refPost(env, { action: 'claim', ref: a.code }, '7.7.7.7')).status, 429);
  for (let i = 0; i < 12; i++) await refPost(env, { action: 'claim', ref: a.code }, '10.0.0.' + i);
  const s = (await refPost(env, { action: 'status', code: a.code, key: a.key })).j;
  assert.equal(s.invited, REF.ipClaimsPerDay + 12); assert.equal(s.earned, REF.maxRewardsPerMonth * REF.inviterReward);
});
test('admin invites card: codes, joins and top inviters, owner only, no personal data', async () => {
  const env = { ...baseEnv(), STABILITY_API_KEY: 'k', REFERRALS: fakeNS(Referrals), ADMIN_TOKEN: 'owner-secret-123' };
  assert.equal((await adminInvites.onRequestGet({ request: admin('invites', 'wrong'), env })).status, 401);
  const a = (await refPost(env, { action: 'join' })).j;
  await refPost(env, { action: 'claim', ref: a.code }, '3.3.3.3'); await refPost(env, { action: 'claim', ref: a.code }, '4.4.4.4');
  const s = await (await adminInvites.onRequestGet({ request: admin('invites', 'owner-secret-123'), env })).json();
  assert.equal(s.wallets, 3); assert.equal(s.invited, 2); assert.equal(s.joins.today, 2); assert.equal(s.joins.all, 2); assert.equal(s.codes.week, 3);
  assert.deepEqual(s.top.map(t => [t.code, t.invited, t.earned]), [[a.code, 2, 2 * REF.inviterReward]]);
  assert.equal(Object.values(s.daily).reduce((x, y) => x + y, 0), 2); assert.equal(s.reward.friendWelcome, REF.friendWelcome);
  assert.ok(!/key_hash|"ip"/.test(JSON.stringify(s)));
});
test('invite credits pay for AI edits, are refunded on failure, and respect the daily free-credit limit', async () => {
  const env = { ...baseEnv(), STABILITY_API_KEY: 'k', REFERRALS: fakeNS(Referrals), USAGE: fakeUsageNS(), REF_DAILY_CREDITS: '3' };
  const a = (await refPost(env, { action: 'join' })).j, b = { ...(await refPost(env, { action: 'claim', ref: a.code }, '2.2.2.2')).j };
  let fail = false; mockFetch(() => fail ? jres({ errors: ['boom'] }, 500) : new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }));
  let r = await ai.onRequestPost({ request: refAiReq(b), env });
  assert.equal(r.status, 200); assert.equal(r.headers.get('x-credits-left'), String(REF.friendWelcome - 1)); assert.equal(r.headers.get('x-credits-from'), 'invite');
  fail = true; r = await ai.onRequestPost({ request: refAiReq(b), env }); assert.equal(r.status, 502);
  assert.equal((await refPost(env, { action: 'status', code: b.code, key: b.key })).j.credits, REF.friendWelcome - 1, 'failed edit refunded');
  fail = false; assert.equal((await ai.onRequestPost({ request: refAiReq(b, 'restore'), env })).status, 402, 'restore costs more than the balance');
  assert.equal((await ai.onRequestPost({ request: refAiReq({ ...b, key: 'nope' }), env })).status, 401);
  assert.equal((await ai.onRequestPost({ request: refAiReq(b), env })).status, 200);
  assert.equal((await ai.onRequestPost({ request: refAiReq(a), env })).status, 200);
  r = await ai.onRequestPost({ request: refAiReq(a), env }); assert.equal(r.status, 429, 'daily free-credit limit across everyone');
});

/* ---------- trend templates ---------- */
import * as tplApi from '../functions/api/templates.js';
import * as adminTpl from '../functions/api/admin/templates.js';
import { TEMPLATES, arrangeTemplates, cleanTemplate, tplWindow } from '../functions/_lib/templates.js';
import { STYLES_KEYS } from './tpl-keys.mjs';
test('templates: every built-in one is valid and uses only the app\'s own tracks, filters, transitions and effects', () => {
  const ids = new Set();
  for (const t of TEMPLATES.list) {
    assert.ok(!ids.has(t.id), 'duplicate id ' + t.id); ids.add(t.id);
    assert.deepEqual(cleanTemplate(t), cleanTemplate(cleanTemplate(t)), t.id); assert.ok(cleanTemplate(t), t.id);
    assert.ok(STYLES_KEYS.music.includes(t.music), `${t.id}: music ${t.music}`); assert.ok(STYLES_KEYS.look.includes(t.look), `${t.id}: look ${t.look}`);
    for (const s of t.seq) { for (const [k, list] of [['tr', 'tr'], ['fx', 'fx'], ['kf', 'kf'], ['look', 'look']]) if (s[k]) assert.ok(STYLES_KEYS[list].includes(s[k]), `${t.id}: ${k} ${s[k]}`); }
    assert.equal(cleanTemplate(t).seq.length, t.seq.length, t.id + ' lost cuts when cleaned');
  }
  assert.ok(TEMPLATES.list.filter(t => t.pack === 'fest').length >= 10 && TEMPLATES.list.some(t => t.dump) && TEMPLATES.list.some(t => t.pack === 'college'));
  assert.ok(TEMPLATES.list.filter(t => t.pack === 'genz').length >= 5 && arrangeTemplates({ list: TEMPLATES.list }).week.some(t => t.pack === 'genz'));
});
test('templates: the travel pack keeps its drawn scenes, order and shot words through the server, and bad values are dropped', () => {
  const tr = TEMPLATES.list.filter(t => t.pack === 'travel'), c = new Map(tr.map(t => [t.id, cleanTemplate(t)]));
  assert.ok(tr.length >= 15 && tr.every(t => t.order === 'time' && t.hi?.name && c.get(t.id).order === 'time'));
  for (const t of tr) { assert.deepEqual(c.get(t.id).open, t.open); for (const m of JSON.stringify(t).matchAll(/\{(\w+)\}/g)) assert.ok(['place', 'year', 'month', 'n', 'days', 'day', 'clock', 'date', 'spot'].includes(m[1]), t.id + ' ' + m[0]); }
  assert.equal(c.get('passport-stamps').mark, 'stamp'); assert.equal(c.get('nature-film').bars, true); assert.equal(c.get('every-shot').all, true);
  for (const t of tr) { const k = c.get(t.id); assert.deepEqual([k.ttl, k.cam, k.seq.map(x => x.lay), k.text?.map(x => x.rot)], [t.ttl, t.cam, t.seq.map(x => x.lay), t.text?.map(x => x.rot)], t.id + ' title, camcorder and layout'); }
  assert.ok(tr.filter(t => t.ttl).length >= 30);
  const badT = cleanTemplate({ id: 'x2', pack: 'travel', name: 'x', seq: [{ b: 1, lay: 'cube' }], ttl: { k: 'evil', t: 'x' }, cam: 'yes' }); assert.ok(badT && !badT.ttl && !badT.seq[0].lay && badT.cam === true);
  const bad = cleanTemplate({ id: 'x1', pack: 'travel', name: 'x', seq: [{ b: 1 }], open: { k: 'rocket', b: 4 }, mark: 'x', order: 'up' }); assert.ok(bad && !bad.open && !bad.mark && !bad.order);
  const a = arrangeTemplates({ list: TEMPLATES.list }, Date.parse('2026-12-24T06:00:00Z')); assert.equal(a.packs.travel.length, tr.length); assert.ok(a.week.filter(t => t.pack === 'travel').length === 3 && a.week.some(t => t.dump));
});
test('templates: every tab is well stocked, words and layouts survive the server, and one-subject templates stay out of the automatic picks', () => {
  const L = TEMPLATES.list, n = p => L.filter(t => t.pack === p).length; assert.ok(n('trend') >= 30 && n('fest') >= 45 && n('genz') >= 20 && n('college') >= 17 && n('dump') >= 11 && n('creator') >= 22 && L.every(t => t.pack !== 'creator' || t.base && cleanTemplate(t).base === t.base), ['trend', 'fest', 'genz', 'creator', 'college', 'dump'].map(n).join());
  for (const t of L.filter(t => t.pack !== 'travel')) { const k = cleanTemplate(t); assert.deepEqual([k.ttl, k.topic, k.order, k.when, k.tx, k.text?.map(x => x.t), k.seq.map(x => [x.lay, x.t])], [t.ttl, t.topic, t.order, t.when, t.tx, t.text?.map(x => x.t), t.seq.map(x => [x.lay, x.t])], t.id); assert.ok(t.hi?.name && t.hi?.desc, t.id + ' has no Hindi name'); for (const m of JSON.stringify([t.name, t.hook, t.ttl, t.text, t.seq]).matchAll(/\{(\w+)(\|[^}]*)?\}/g)) assert.ok(['place', 'year', 'next', 'month', 'n', 'days', 'day', 'clock', 'date', 'spot'].includes(m[1]), t.id + ' ' + m[0]); if (t.when) assert.ok(tplWindow(t, Date.parse('2026-12-24T06:00:00Z')), t.id + ' is already over'); }
  for (let w = 0; w < 52; w++) { const a = arrangeTemplates({ list: L }, Date.parse('2026-12-24T06:00:00Z') + w * 7 * 864e5); assert.ok(a.week.every(t => !t.topic) && a.week.length >= 8 && a.week.some(t => t.dump), 'week ' + w); }
  const x = arrangeTemplates({ list: L }, Date.parse('2026-12-24T06:00:00Z')).packs.fest; assert.ok(['merry-lights', 'christmas'].includes(x[0].id), 'the festival about to end comes first: ' + x[0].id);
});
test('templates: "This week" has festivals that are on or coming up and changes every Monday', () => {
  const d = { list: TEMPLATES.list }, at = s => Date.parse(s);
  const dec = arrangeTemplates(d, at('2026-12-11T06:00:00Z'));
  assert.ok(dec.week.some(t => t.id === 'year-recap') && dec.week.some(t => /christmas|merry/.test(t.id)) && dec.week.some(t => /shaadi|haldi|baraat/.test(t.id)));
  assert.ok(!dec.week.some(t => t.id === 'diwali')); assert.equal(dec.packs.fest[0].when != null, true);
  const oct = arrangeTemplates(d, at('2027-10-20T06:00:00Z')); assert.ok(oct.week.some(t => t.id === 'diwali'));
  assert.equal(tplWindow({ when: { from: '2027-01-06', to: '2027-01-14' } }, at('2027-02-01T00:00:00Z')), null); // a one-year festival that is over is dropped
  const w1 = arrangeTemplates(d, at('2027-02-08T06:00:00Z')), w2 = arrangeTemplates(d, at('2027-02-15T06:00:00Z')), w1b = arrangeTemplates(d, at('2027-02-14T06:00:00Z'));
  const trend = a => a.week.filter(t => t.pack === 'trend').map(t => t.id).join();
  assert.equal(trend(w1), trend(w1b)); assert.notEqual(trend(w1), trend(w2));
});
test('templates: TEMPLATES_JSON and the dashboard feature, hide and add templates without a release', async () => {
  const env = { USAGE: fakeUsageNS(), ADMIN_TOKEN: 'owner-secret-123', TEMPLATES_JSON: JSON.stringify({ hidden: ['hostel'], add: [{ id: 'new-one', pack: 'trend', name: 'New one', music: 'sunny', look: 'vivid', seq: [{ b: 1, tr: 'flash' }] }, { id: 'Bad id!', pack: 'trend', name: 'x', seq: [{ b: 1 }] }] }) };
  const a = await (await tplApi.onRequestGet({ env })).json();
  assert.ok(a.list.some(t => t.id === 'new-one')); assert.ok(!a.list.some(t => t.id === 'Bad id!')); assert.deepEqual(a.hidden, ['hostel']);
  assert.equal((await adminTpl.onRequestGet({ request: admin('templates', 'wrong-password-1'), env })).status, 401);
  const saved = await (await adminTpl.onRequestPost({ request: admin('templates', 'owner-secret-123', { featured: ['dump', 'nope!'], hidden: ['farewell'], add: [{ id: 'mine', pack: 'dump', name: 'My dump', seq: [{ b: 2 }], dump: true }] }), env })).json();
  assert.equal(saved.week[0], 'dump'); assert.deepEqual(saved.hidden, ['farewell']); assert.ok(saved.list.some(t => t.id === 'mine' && !t.builtin));
  const b = await (await tplApi.onRequestGet({ env })).json();
  assert.deepEqual(b.featured, ['dump']); assert.ok(b.list.some(t => t.id === 'mine') && b.list.some(t => t.id === 'new-one'));
  assert.equal((await adminTpl.onRequestPost({ request: admin('templates', 'owner-secret-123', { add: [{ id: 'x' }] }), env })).status, 400);
  await adminTpl.onRequestPost({ request: admin('templates', 'owner-secret-123', { reset: true }), env });
  const c = await (await tplApi.onRequestGet({ env: { ...env, TEMPLATES_JSON: 'not json' } })).json();
  assert.equal(c.list.length, TEMPLATES.list.length); assert.deepEqual(c.featured, []);
  const r = await worker.fetch(new Request('https://x.example/api/templates'), { ASSETS: { fetch: () => new Response('') } }, {}); assert.equal(r.status, 200);
});

// mytripedit.com is the real address: www and workers.dev pages redirect there, while /api/* keeps answering on workers.dev.
import { canonicalRedirect } from '../worker/index.js';
test('www and workers.dev send visitors to mytripedit.com', async () => {
  const env = { ASSETS: { fetch: () => new Response('<html></html>', { headers: { 'content-type': 'text/html' } }) } };
  const go = (u, method = 'GET') => worker.fetch(new Request(u, { method }), env, {});
  let r = await go('https://www.mytripedit.com/?ref=abc#studio'); assert.equal(r.status, 301); assert.equal(r.headers.get('location'), 'https://mytripedit.com/?ref=abc');
  r = await go('https://tripedit.tripedit.workers.dev/?ref=x1'); assert.equal(r.status, 301); assert.equal(r.headers.get('location'), 'https://mytripedit.com/?ref=x1');
  r = await go('https://tripedit.tripedit.workers.dev/icons/icon-192.png'); assert.equal(r.headers.get('location'), 'https://mytripedit.com/icons/icon-192.png');
  assert.equal(canonicalRedirect(new URL('https://tripedit.tripedit.workers.dev/api/rzp/webhook'), 'POST'), null);
  assert.equal(canonicalRedirect(new URL('https://tripedit.tripedit.workers.dev/api/config'), 'GET'), null);
  assert.equal(canonicalRedirect(new URL('https://tripedit.tripedit.workers.dev/sw.js'), 'GET'), null);
  assert.equal(canonicalRedirect(new URL('https://mytripedit.com/'), 'GET'), null);
  assert.equal(canonicalRedirect(new URL('http://localhost:8787/'), 'GET'), null);
  r = await go('https://tripedit.tripedit.workers.dev/api/nope'); assert.equal(r.status, 404);
});

// --- Friends trips (Durable Object emulated with node:sqlite, R2 with a Map) ---
import { Trips, TRIP } from '../functions/_lib/trips.js';
import * as tripApi from '../functions/api/trip.js';
import * as tripUpload from '../functions/api/trip/upload.js';
import * as tripFile from '../functions/api/trip/file.js';
const fakeR2 = () => {
  const m = new Map();
  return { m, put: async (k, v, o) => { m.set(k, { data: new Uint8Array(v), type: o?.httpMetadata?.contentType }); },
    get: async k => { const o = m.get(k); return o ? { body: o.data, size: o.data.length, httpMetadata: { contentType: o.type } } : null; },
    delete: async ks => { for (const k of [].concat(ks)) m.delete(k); },
    list: async ({ prefix }) => ({ objects: [...m.keys()].filter(k => k.startsWith(prefix)).map(key => ({ key })), truncated: false }) };
};
const tripEnv = () => ({ TRIPS: fakeR2(), TRIPS_DB: fakeNS(Trips) });
const tPost = async (env, body, ip = '1.1.1.1') => { const r = await tripApi.onRequestPost({ request: new Request('https://x.example/api/trip', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) }), env }); return { status: r.status, j: await r.json() }; };
const tUp = async (env, who, kind = 'photo', size = 1000, type = 'image/jpeg') => {
  const f = new FormData(); for (const [k, v] of Object.entries({ trip: who.trip, key: who.key, member: who.member, token: who.token, kind, w: 2048, h: 1536, time: 1765000000000 })) f.set(k, String(v));
  f.set('file', new File([new Uint8Array(size)], 'f', { type })); f.set('thumb', new File([new Uint8Array(50)], 't.jpg', { type: 'image/jpeg' }));
  const r = await tripUpload.onRequestPost({ request: new Request('https://x.example/api/trip/upload', { method: 'POST', body: f }), env }); return { status: r.status, j: await r.json() };
};

test('friends trips: off without storage; create, invite peek, join, upload, list, file access needs the key', async () => {
  assert.equal((await tPost({}, { action: 'create', nick: 'A' })).status, 501);
  assert.equal((await (await config.onRequestGet({ env: {} })).json()).trips, false);
  const env = tripEnv();
  assert.equal((await (await config.onRequestGet({ env })).json()).trips, true);
  assert.equal((await tPost(env, { action: 'create', title: 'Goa', nick: '  ' })).status, 400);
  const c = (await tPost(env, { action: 'create', title: 'Goa <b>2026</b>', nick: 'Riya' })).j;
  assert.match(c.id, /^[a-z2-9]{10}$/); assert.match(c.key, /^[0-9a-f]{36}$/); assert.equal(c.trip.title, 'Goa b2026/b'); assert.equal(c.trip.owner, c.member);
  const owner = { trip: c.id, key: c.key, member: c.member, token: c.token };
  assert.equal((await tPost(env, { action: 'peek', trip: c.id, key: 'f'.repeat(36) })).status, 404);
  const p = (await tPost(env, { action: 'peek', trip: c.id, key: c.key })).j; assert.equal(p.members[0].nick, 'Riya'); assert.equal(p.photos, 0);
  const jn = (await tPost(env, { action: 'join', trip: c.id, key: c.key, nick: 'Aman' })).j; assert.equal(jn.members.length, 2);
  const friend = { trip: c.id, key: c.key, member: jn.member, token: jn.token };
  const u = await tUp(env, friend); assert.equal(u.status, 200);
  const v = await tUp(env, owner, 'video', 3000, 'video/webm;codecs=vp9'); assert.equal(v.status, 200);
  assert.equal((await tUp(env, { ...friend, token: 'nope' })).status, 403);
  assert.equal((await tUp(env, friend, 'photo', TRIP.maxPhotoBytes + 1)).status, 413);
  const l = (await tPost(env, { action: 'list', ...friend })).j;
  assert.equal(l.items.length, 2); assert.equal(l.me, jn.member); assert.equal(l.items.find(i => i.kind === 'photo').member, jn.member);
  assert.equal(env.TRIPS.m.size, 4);
  const get = (k, p = 'file') => tripFile.onRequestGet({ request: new Request(`https://x.example/api/trip/file?t=${c.id}&k=${k}&i=${u.j.item}&p=${p}`), env });
  const fr = await get(c.key); assert.equal(fr.status, 200); assert.equal(fr.headers.get('content-type'), 'image/jpeg');
  assert.equal((await get('0'.repeat(36))).status, 404);
  const vr = await tripFile.onRequestGet({ request: new Request(`https://x.example/api/trip/file?t=${c.id}&k=${c.key}&i=${v.j.item}&p=file`), env }); assert.equal(vr.headers.get('content-type'), 'video/webm');
});
test('friends trips: who can remove what, owner deletes everything, expiry sweeps files', async () => {
  const env = tripEnv();
  const c = (await tPost(env, { action: 'create', title: 'Manali', nick: 'Riya' })).j, owner = { trip: c.id, key: c.key, member: c.member, token: c.token };
  const a = (await tPost(env, { action: 'join', trip: c.id, key: c.key, nick: 'Aman' })).j, A1 = { trip: c.id, key: c.key, member: a.member, token: a.token };
  const b = (await tPost(env, { action: 'join', trip: c.id, key: c.key, nick: 'Bo' })).j, B1 = { trip: c.id, key: c.key, member: b.member, token: b.token };
  const it = (await tUp(env, A1)).j.item;
  assert.equal((await tPost(env, { action: 'remove', ...B1, item: it })).status, 403);
  assert.equal((await tPost(env, { action: 'remove', ...owner, item: it })).status, 200);
  assert.equal(env.TRIPS.m.size, 0);
  await tUp(env, B1); assert.equal(env.TRIPS.m.size, 2);
  assert.equal((await tPost(env, { action: 'drop', ...B1 })).status, 403);
  assert.equal((await tPost(env, { action: 'drop', ...owner })).status, 200);
  assert.equal(env.TRIPS.m.size, 0); assert.equal((await tPost(env, { action: 'list', ...owner })).status, 404);
  // expiry: the Durable Object's alarm deletes trips past their end date and their files
  const db = new DatabaseSync(':memory:'), sql = { exec: (q, ...bb) => { const st = db.prepare(q); return /^\s*(SELECT)/i.test(q) ? st.all(...bb) : (st.run(...bb), []); } };
  const r2 = fakeR2(), obj = new Trips({ storage: { sql, setAlarm: async () => { }, getAlarm: async () => 1 } }, { TRIPS: r2 });
  const env2 = { TRIPS: r2, TRIPS_DB: { idFromName: n => n, get: () => ({ fetch: (u, init) => obj.fetch(new Request(u, init)) }) } };
  const d = (await tPost(env2, { action: 'create', nick: 'X' })).j; await tUp(env2, { trip: d.id, key: d.key, member: d.member, token: d.token });
  assert.equal(r2.m.size, 2);
  const realNow = Date.now; Date.now = () => realNow() + (TRIP.days + 1) * 864e5;
  try { await obj.alarm(); } finally { Date.now = realNow; }
  assert.equal(r2.m.size, 0); assert.equal((await tPost(env2, { action: 'peek', trip: d.id, key: d.key })).status, 404);
});
test('friends trips: per-network create limit and per-trip item limit', async () => {
  const env = tripEnv();
  for (let i = 0; i < TRIP.ipCreatesPerDay; i++) assert.equal((await tPost(env, { action: 'create', nick: 'A' }, '5.5.5.5')).status, 200);
  assert.equal((await tPost(env, { action: 'create', nick: 'A' }, '5.5.5.5')).status, 429);
  const keep = TRIP.maxItemsPerMember; TRIP.maxItemsPerMember = 2;
  try {
    const c = (await tPost(env, { action: 'create', nick: 'A' })).j, me = { trip: c.id, key: c.key, member: c.member, token: c.token };
    assert.equal((await tUp(env, me)).status, 200); assert.equal((await tUp(env, me)).status, 200); assert.equal((await tUp(env, me)).status, 409);
  } finally { TRIP.maxItemsPerMember = keep; }
});
test('friends trips: dates, place and cover (owner only), notes on items, the same photo is not shared twice', async () => {
  const env = tripEnv();
  const c = (await tPost(env, { action: 'create', title: 'Coorg', nick: 'Riya', start: '2026-12-20', end: '2026-12-18', place: ' Coorg,  Karnataka ' })).j, owner = { trip: c.id, key: c.key, member: c.member, token: c.token };
  assert.equal(c.trip.start, '2026-12-18'); assert.equal(c.trip.end, '2026-12-20'); assert.equal(c.trip.place, 'Coorg, Karnataka'); assert.equal(c.trip.cover, null);
  const a = (await tPost(env, { action: 'join', trip: c.id, key: c.key, nick: 'Aman' })).j, A1 = { trip: c.id, key: c.key, member: a.member, token: a.token };
  const up = async (who, fp) => { const f = new FormData(); for (const [k, v] of Object.entries({ ...who, kind: 'photo', w: 10, h: 10, fp })) f.set(k, String(v)); f.set('file', new File([new Uint8Array(100)], 'f', { type: 'image/jpeg' })); f.set('thumb', new File([new Uint8Array(5)], 't', { type: 'image/jpeg' })); const r = await tripUpload.onRequestPost({ request: new Request('https://x.example/api/trip/upload', { method: 'POST', body: f }), env }); return { status: r.status, j: await r.json() }; };
  const p1 = await up(A1, 'ab'.repeat(16)); assert.equal(p1.status, 200);
  const dup = await up(owner, 'ab'.repeat(16)); assert.equal(dup.status, 409); assert.equal(dup.j.dup, p1.j.item); assert.equal(dup.j.by, a.member);
  assert.equal((await up(owner, 'cd'.repeat(16))).status, 200);
  assert.equal((await tPost(env, { action: 'details', ...A1, place: 'Ooty' })).status, 403);
  const d = (await tPost(env, { action: 'details', ...owner, place: 'Madikeri', cover: p1.j.item, start: '', end: '' })).j;
  assert.equal(d.trip.place, 'Madikeri'); assert.equal(d.trip.cover, p1.j.item); assert.equal(d.trip.start, null);
  assert.equal((await tPost(env, { action: 'caption', ...owner, item: p1.j.item, caption: 'Sunrise at <Raja’s Seat>' })).status, 200); // the owner may tidy notes
  const B = (await tPost(env, { action: 'join', trip: c.id, key: c.key, nick: 'Bo' })).j;
  assert.equal((await tPost(env, { action: 'caption', trip: c.id, key: c.key, member: B.member, token: B.token, item: p1.j.item, caption: 'x' })).status, 403);
  const l = (await tPost(env, { action: 'list', ...A1 })).j; assert.equal(l.items.find(i => i.id === p1.j.item).caption, 'Sunrise at Raja’s Seat');
  assert.equal((await tPost(env, { action: 'remove', ...A1, item: p1.j.item })).status, 200);
  assert.equal((await tPost(env, { action: 'list', ...owner })).j.trip.cover, null, 'removing the cover photo clears the cover');
});
test('friends trips: a store made before Dec 13 gets the new columns and keeps its trips', async () => {
  const db = new DatabaseSync(':memory:'), sql = { exec: (q, ...b) => { const st = db.prepare(q); return /^\s*(SELECT)/i.test(q) ? st.all(...b) : (st.run(...b), []); } };
  db.exec(`CREATE TABLE trip (id TEXT PRIMARY KEY, key_hash TEXT NOT NULL, title TEXT NOT NULL, owner TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, bytes INTEGER NOT NULL DEFAULT 0)`);
  db.exec(`CREATE TABLE item (trip TEXT NOT NULL, id TEXT NOT NULL, member TEXT NOT NULL, kind TEXT NOT NULL, bytes INTEGER NOT NULL, w INTEGER, h INTEGER, dur REAL, time INTEGER, added INTEGER NOT NULL, ok INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (trip, id))`);
  db.exec(`INSERT INTO trip VALUES ('abcdefghjk', 'h', 'Old trip', 'm1', 1, ${Date.now() + 1e9}, 0)`); db.exec(`INSERT INTO item VALUES ('abcdefghjk', 'i1', 'm1', 'photo', 10, 1, 1, null, null, 1, 1)`);
  const obj = new Trips({ storage: { sql } }, {}); new Trips({ storage: { sql } }, {}); // twice: adding columns again is harmless
  const v = obj.store.view(obj.store.trip('abcdefghjk', 'h', Date.now()), null); assert.equal(v.trip.title, 'Old trip'); assert.equal(v.items[0].caption, null); assert.equal(v.trip.place, '');
});
test('friends trips: votes from anyone, in/out and approval by the organiser only, shared photo analysis', async () => {
  const env = tripEnv();
  const c = (await tPost(env, { action: 'create', title: 'Hampi', nick: 'Riya' })).j, O = { trip: c.id, key: c.key, member: c.member, token: c.token };
  const a = (await tPost(env, { action: 'join', trip: c.id, key: c.key, nick: 'Aman' })).j, A1 = { trip: c.id, key: c.key, member: a.member, token: a.token };
  const i1 = (await tUp(env, A1)).j.item, i2 = (await tUp(env, O)).j.item;
  assert.deepEqual((await tPost(env, { action: 'vote', ...A1, item: i2, on: true })).j.votes, [a.member]);
  await tPost(env, { action: 'vote', ...O, item: i2, on: true }); await tPost(env, { action: 'vote', ...O, item: i2, on: true }); // twice counts once
  assert.equal((await tPost(env, { action: 'vote', ...A1, item: i2, on: false })).j.votes.length, 1);
  assert.equal((await tPost(env, { action: 'pick', ...A1, items: [i1], pick: 'out' })).status, 403, 'friends can’t decide');
  assert.equal((await tPost(env, { action: 'pick', ...O, items: [i1], pick: 'maybe' })).status, 400);
  assert.equal((await tPost(env, { action: 'pick', ...O, items: [i1], pick: 'out' })).status, 200);
  assert.equal((await tPost(env, { action: 'approve', ...A1 })).status, 403);
  const ap = (await tPost(env, { action: 'approve', ...O })).j; assert.ok(ap.selAt > 0);
  assert.equal((await tPost(env, { action: 'meta', ...A1, metas: { [i1]: JSON.stringify({ m: { mean: 120 } }), [i2]: 'not json', ['x'.repeat(12)]: '{}' } })).j.saved, 1);
  const l = (await tPost(env, { action: 'list', ...A1 })).j, x1 = l.items.find(i => i.id === i1), x2 = l.items.find(i => i.id === i2);
  assert.equal(x1.pick, 'out'); assert.equal(x1.hasMeta, true); assert.equal(x2.hasMeta, false); assert.deepEqual(x2.votes, [c.member]); assert.equal(l.trip.selAt, ap.selAt);
  assert.deepEqual(JSON.parse((await tPost(env, { action: 'metas', trip: c.id, key: c.key })).j.metas[i1]), { m: { mean: 120 } });
  assert.equal((await tPost(env, { action: 'remove', ...O, item: i2 })).status, 200);
});
test('friends trips: shared drafts, reactions and suggestions; only the organiser settles them', async () => {
  const env = tripEnv();
  const c = (await tPost(env, { action: 'create', title: 'Ooty', nick: 'Riya' })).j, O = { trip: c.id, key: c.key, member: c.member, token: c.token };
  const a = (await tPost(env, { action: 'join', trip: c.id, key: c.key, nick: 'Aman' })).j, A1 = { trip: c.id, key: c.key, member: a.member, token: a.token };
  const i1 = (await tUp(env, A1)).j.item, i2 = (await tUp(env, O)).j.item;
  const plan = { n: 2, name: 'Funny friends edit', summary: 'Opens on a candid moment', segs: [{ i: i1, d: 2.5, c: 'Day 1' }, { i: i2, d: 3 }, { i: 'zzzzzzzzzzzz', d: 2 }] };
  assert.equal((await tPost(env, { action: 'shareDraft', ...A1, draft: plan })).status, 403);
  const d = (await tPost(env, { action: 'shareDraft', ...O, draft: plan })).j; assert.ok(d.id);
  let l = (await tPost(env, { action: 'list', ...A1 })).j; assert.equal(l.drafts.length, 1); assert.equal(l.drafts[0].plan.segs.length, 2, 'unknown shots are dropped'); assert.equal(l.drafts[0].plan.len, 6);
  const fb = (kind, extra, who = A1) => tPost(env, { action: 'feedback', ...who, draft: d.id, kind, ...extra });
  assert.equal((await fb('react', { item: i1, emoji: '😂' })).status, 200);
  assert.equal((await fb('react', { item: i1, emoji: '🔥' })).status, 200); // replaces the first
  assert.equal((await fb('react', { item: i1, emoji: '💩' })).status, 400);
  const cut = (await fb('cut', { item: i2 })).j.id; assert.equal((await fb('note', { text: '  ' })).status, 400);
  const note = (await fb('note', { text: 'End on the bonfire!' })).j.id;
  l = (await tPost(env, { action: 'list', ...O })).j; assert.deepEqual(l.feedback.filter(f => f.kind === 'react').map(f => f.emoji), ['🔥']); assert.equal(l.feedback.length, 3);
  assert.equal((await tPost(env, { action: 'settle', ...A1, id: cut, state: 'accepted' })).status, 403);
  assert.equal((await tPost(env, { action: 'settle', ...O, id: cut, state: 'accepted' })).status, 200);
  assert.equal((await tPost(env, { action: 'settle', ...O, id: note, state: 'ignored' })).status, 200);
  assert.equal((await tPost(env, { action: 'settle', ...A1, id: note, state: 'delete' })).status, 200, 'the writer can take it back');
  l = (await tPost(env, { action: 'list', ...O })).j; assert.equal(l.feedback.find(f => f.id === cut).state, 'accepted'); assert.equal(l.feedback.length, 2);
  for (let k = 0; k < TRIP.maxDrafts; k++) await tPost(env, { action: 'shareDraft', ...O, draft: plan });
  l = (await tPost(env, { action: 'list', ...O })).j; assert.equal(l.drafts.length, TRIP.maxDrafts); assert.ok(!l.drafts.some(x => x.id === d.id)); assert.equal(l.feedback.length, 0, 'feedback goes with its draft');
});
test('friends trips: organiser removes people, turns the invite link off, shares a view-only album', async () => {
  const env = tripEnv();
  const c = (await tPost(env, { action: 'create', title: 'Coorg', nick: 'Riya' })).j, O = { trip: c.id, key: c.key, member: c.member, token: c.token };
  const a = (await tPost(env, { action: 'join', trip: c.id, key: c.key, nick: 'Aman' })).j, A1 = { trip: c.id, key: c.key, member: a.member, token: a.token };
  const b = (await tPost(env, { action: 'join', trip: c.id, key: c.key, nick: 'Bo' })).j, B1 = { trip: c.id, key: c.key, member: b.member, token: b.token };
  const ia = (await tUp(env, A1)).j.item, ib = (await tUp(env, B1)).j.item, io = (await tUp(env, O)).j.item;
  const file = (q, i) => tripFile.onRequestGet({ request: new Request(`https://x.example/api/trip/file?t=${c.id}&${q}&i=${i}&p=thumb`), env });
  // turning the link off: the old link stops, people already in keep everything
  assert.equal((await tPost(env, { action: 'relink', ...A1 })).status, 403);
  const rl = (await tPost(env, { action: 'relink', ...O })).j; assert.match(rl.key, /^[0-9a-f]{36}$/); assert.notEqual(rl.key, c.key);
  assert.equal((await tPost(env, { action: 'peek', trip: c.id, key: c.key })).status, 404);
  assert.equal((await tPost(env, { action: 'join', trip: c.id, key: c.key, nick: 'Eve' })).status, 404);
  const la = (await tPost(env, { action: 'list', ...A1 })).j; assert.equal(la.items.length, 3); assert.equal(la.linkOld, true);
  assert.equal((await tPost(env, { action: 'list', trip: c.id, key: c.key })).status, 404, 'the old link alone shows nothing');
  assert.equal((await file(`k=${c.key}&m=${a.member}&s=${a.token}`, io)).status, 200);
  assert.equal((await file(`k=${c.key}`, io)).status, 404);
  assert.equal((await tPost(env, { action: 'peek', trip: c.id, key: rl.key })).status, 200);
  // removing someone: only the organiser, never the organiser; their files go if asked; the link changes again
  assert.equal((await tPost(env, { action: 'kick', ...A1, who: b.member })).status, 403);
  assert.equal((await tPost(env, { action: 'kick', ...O, key: rl.key, who: c.member })).status, 400);
  await tPost(env, { action: 'vote', ...B1, item: ia, on: true });
  const k = (await tPost(env, { action: 'kick', ...O, key: rl.key, who: b.member, drop: true })).j;
  assert.equal(k.members.length, 2); assert.ok(!k.items.some(i => i.id === ib)); assert.deepEqual(k.items.find(i => i.id === ia).votes, []);
  assert.equal(env.TRIPS.m.has(`t/${c.id}/${ib}/file`), false); assert.equal((await tPost(env, { action: 'peek', trip: c.id, key: rl.key })).status, 404);
  const gone = await tPost(env, { action: 'list', ...B1, key: rl.key }); assert.equal(gone.status, 403); assert.match(gone.j.error, /no longer in this trip/);
  assert.equal((await tUp(env, { ...B1, key: rl.key })).status >= 400, true);
  const k2 = (await tPost(env, { action: 'kick', ...O, key: k.key, who: a.member })).j; assert.equal(k2.items.some(i => i.id === ia), true, 'keeping their photos');
  const cy = (await tPost(env, { action: 'join', trip: c.id, key: k2.key, nick: 'Cy' })).j, C1 = { trip: c.id, key: k2.key, member: cy.member, token: cy.token };
  // album link: the kept photos only, view-only, and it can be turned off
  await tPost(env, { action: 'pick', ...O, items: [io], pick: 'out' });
  assert.equal((await tPost(env, { action: 'album', ...C1, on: true })).status, 403);
  const al = (await tPost(env, { action: 'album', ...O, on: true })).j; assert.match(al.akey, /^[0-9a-f]{36}$/); assert.equal(al.trip.album, true);
  const av = (await tPost(env, { action: 'albumView', trip: c.id, akey: al.akey })).j;
  assert.deepEqual(av.items.map(i => i.id), [ia]); assert.equal(av.items[0].by, 'Aman'); assert.equal(av.items[0].member, undefined); assert.equal(av.trip.title, 'Coorg');
  assert.equal((await file(`a=${al.akey}`, ia)).status, 200); assert.equal((await file(`a=${al.akey}`, io)).status, 404, 'left-out photos aren’t in the album');
  assert.equal((await tPost(env, { action: 'albumView', trip: c.id, akey: c.key })).status, 404);
  await tPost(env, { action: 'album', ...O, on: false });
  assert.equal((await tPost(env, { action: 'albumView', trip: c.id, akey: al.akey })).status, 404);
});
test('friends trips: the organiser drops a trip recap; everyone gets it; a recap link shows only the story', async () => {
  const env = tripEnv();
  const c = (await tPost(env, { action: 'create', title: 'Goa', nick: 'Riya', start: '2026-12-18', end: '2026-12-21', place: 'North Goa' })).j, O = { trip: c.id, key: c.key, member: c.member, token: c.token };
  const a = (await tPost(env, { action: 'join', trip: c.id, key: c.key, nick: 'Aman' })).j, A1 = { trip: c.id, key: c.key, member: a.member, token: a.token };
  const b = (await tPost(env, { action: 'join', trip: c.id, key: c.key, nick: 'Bo' })).j, B1 = { trip: c.id, key: c.key, member: b.member, token: b.token };
  const io = (await tUp(env, O)).j.item;
  assert.equal((await tPost(env, { action: 'dropRecap', ...O })).status, 400, 'too little to recap yet');
  const ia = [(await tUp(env, A1)).j.item, (await tUp(env, A1)).j.item, (await tUp(env, A1)).j.item], ib = (await tUp(env, B1, 'video', 3000, 'video/webm')).j.item;
  await tPost(env, { action: 'vote', ...O, item: ia[1], on: true }); await tPost(env, { action: 'vote', ...B1, item: ia[1], on: true }); await tPost(env, { action: 'vote', ...B1, item: io, on: true });
  await tPost(env, { action: 'caption', ...B1, item: ib, caption: 'Bo jumps in' });
  assert.equal((await tPost(env, { action: 'dropRecap', ...A1 })).status, 403, 'only the organiser drops it');
  const d = (await tPost(env, { action: 'dropRecap', ...O })).j, R = d.trip.recap;
  assert.match(d.trip.recapKey, /^[0-9a-f]{36}$/);
  assert.equal(R.title, 'Goa'); assert.equal(R.n.photos, 4); assert.equal(R.n.clips, 1); assert.equal(R.n.people, 3); assert.equal(R.n.days, 4); assert.equal(R.n.stars, 3);
  assert.equal(R.shot.id, ia[1], 'shot of the trip = most stars'); assert.equal(R.shot.nick, 'Aman'); assert.equal(R.shot.stars, 2);
  const aw = Object.fromEntries(R.awards.map(x => [x.k, x.nick]));
  assert.equal(aw.photographer, 'Aman'); assert.equal(new Set(R.awards.map(x => x.m)).size, R.awards.length, 'one award each while there are people without one');
  assert.ok(R.awards.length >= 3, 'everyone who took part gets an award'); assert.ok(!R.top.some(t => t.id === R.shot.id));
  assert.equal(R.people.find(p => p.nick === 'Bo').clips, 1);
  // everyone in the trip sees the same drop
  const la = (await tPost(env, { action: 'list', ...A1 })).j; assert.equal(la.trip.recap.at, R.at); assert.equal(la.trip.recapKey, d.trip.recapKey);
  // an invite link (not joined yet) only learns that a recap exists
  const pk = (await tPost(env, { action: 'peek', trip: c.id, key: c.key })).j; assert.equal(pk.trip.recap, undefined); assert.equal(pk.trip.recapKey, undefined); assert.equal(pk.trip.recapAt, R.at);
  // the recap link: the story without anyone's per-person numbers or member ids; only its moments can be opened
  const rv = (await tPost(env, { action: 'recapView', trip: c.id, rkey: d.trip.recapKey })).j;
  assert.equal(rv.recap.people, undefined); assert.equal(rv.recap.shot.by, undefined); assert.equal(rv.recap.shot.nick, 'Aman'); assert.ok(rv.recap.awards.every(x => x.m === undefined));
  assert.equal((await tPost(env, { action: 'recapView', trip: c.id, rkey: c.key })).status, 404);
  const file = (q, i) => tripFile.onRequestGet({ request: new Request(`https://x.example/api/trip/file?t=${c.id}&${q}&i=${i}&p=thumb`), env });
  const shown = new Set([rv.recap.cover, rv.recap.shot.id, ...rv.recap.top.map(t => t.id)]);
  for (const i of [io, ...ia, ib]) assert.equal((await file(`r=${d.trip.recapKey}`, i)).status, shown.has(i) ? 200 : 404);
  // names hidden: friends get stand-in names on the link (inside the trip, names stay)
  const d2 = (await tPost(env, { action: 'dropRecap', ...O, names: false })).j; assert.equal(d2.trip.recapKey, d.trip.recapKey, 'updating keeps the link');
  const rv2 = (await tPost(env, { action: 'recapView', trip: c.id, rkey: d.trip.recapKey })).j;
  assert.match(rv2.recap.shot.nick, /^Friend \d$/); assert.ok(!JSON.stringify(rv2.recap).includes('Aman')); assert.equal(d2.trip.recap.shot.nick, 'Aman');
  // the organiser turns the link off and on (a new key)
  assert.equal((await tPost(env, { action: 'recapLink', ...A1, on: false })).status, 403);
  const off = (await tPost(env, { action: 'recapLink', ...O, on: false })).j; assert.equal(off.trip.recapKey, null);
  assert.equal((await tPost(env, { action: 'recapView', trip: c.id, rkey: d.trip.recapKey })).status, 404);
  // (a file someone opened in the last 30 s can still load from the server's short access cache, as with album links)
  const on = (await tPost(env, { action: 'recapLink', ...O, on: true })).j; assert.match(on.trip.recapKey, /^[0-9a-f]{36}$/); assert.notEqual(on.trip.recapKey, d.trip.recapKey);
});
test('join links: the app is served at /join with an invite preview for chat apps', async () => {
  const html = '<!DOCTYPE html><html><head><title>T</title><meta property="og:title" content="TripEdit"><meta property="og:description" content="d"><meta property="og:url" content="https://tripedit.tripedit.workers.dev/"><style></style></head><body></body></html>';
  const env = { ASSETS: { fetch: async req => { assert.equal(new URL(req.url).pathname, '/'); return new Response(html, { headers: { 'content-type': 'text/html' } }); } } };
  const r = await worker.fetch(new Request('https://x.example/join', { headers: { 'user-agent': 'WhatsApp/2.23' } }), env, {});
  const body = await r.text(); assert.match(body, /Join our trip on TripEdit/); assert.match(body, /content="https:\/\/x.example\/join"/);
  const ab = await (await worker.fetch(new Request('https://x.example/album', { headers: { 'user-agent': 'WhatsApp/2.23' } }), env, {})).text();
  assert.match(ab, /trip album on TripEdit/); assert.match(ab, /content="https:\/\/x.example\/album"/);
  const rc = await (await worker.fetch(new Request('https://x.example/recap', { headers: { 'user-agent': 'WhatsApp/2.23' } }), env, {})).text();
  assert.match(rc, /recap just dropped/); assert.match(rc, /content="https:\/\/x.example\/recap"/);
});
test('worker module only exports what Cloudflare accepts (handlers, Durable Object classes, functions, objects)', async () => {
  const mod = await import('../worker/index.js');
  for (const [k, v] of Object.entries(mod)) assert.ok(typeof v === 'function' || (v && typeof v === 'object'), `export ${k} is a ${typeof v}: Cloudflare refuses to start the Worker`);
});

// --- Search engines (worker/seo.js, seo/pages.mjs) ---
import { HOME_LANGS, SITE, homeLang } from '../worker/seo.js';
test('SEO: every menu language has a localized home page, hreflang link and sitemap entry', () => {
  const head = readFileSync(new URL('../src/head.html', import.meta.url), 'utf8'), i18n = readFileSync(new URL('../src/i18n.js', import.meta.url), 'utf8');
  const sitemap = readFileSync(new URL('../public/sitemap.xml', import.meta.url), 'utf8'), robots = readFileSync(new URL('../public/robots.txt', import.meta.url), 'utf8');
  const menu = [...i18n.match(/const LANGS = \{([\s\S]*?)\n\};/)[1].matchAll(/^\s+(\w+):/gm)].map(m => m[1]).filter(l => l !== 'en');
  assert.deepEqual(Object.keys(HOME_LANGS).sort(), menu.sort());
  assert.match(head, new RegExp(`<link rel="canonical" href="${SITE}/">`));
  for (const l of menu) {
    assert.ok(head.includes(`hreflang="${l}" href="${SITE}/?lang=${l}"`), 'hreflang ' + l);
    assert.ok(sitemap.includes(`<loc>${SITE}/?lang=${l}</loc>`), 'sitemap ' + l);
    const json = JSON.parse(readFileSync(new URL(`../src/lang/${l}.json`, import.meta.url), 'utf8'));
    assert.equal(json.title, HOME_LANGS[l].title, 'app title matches the search title for ' + l);
  }
  for (const p of ['trip-reel-maker', 'photo-dump-maker', 'indian-language-captions', 'creators']) {
    const h = readFileSync(new URL(`../public/${p}.html`, import.meta.url), 'utf8');
    assert.ok(sitemap.includes(`<loc>${SITE}/${p}</loc>`)); assert.match(h, new RegExp(`<link rel="canonical" href="${SITE}/${p}">`));
    assert.match(h, /<h1>/); JSON.parse(h.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  }
  JSON.parse(head.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.match(robots, /Sitemap: https:\/\/mytripedit\.com\/sitemap\.xml/); assert.match(robots, /Disallow: \/api\//);
  assert.equal(homeLang(new URL('https://x/?lang=hi')), 'hi'); assert.equal(homeLang(new URL('https://x/?lang=xx')), null); assert.equal(homeLang(new URL('https://x/?lang=constructor')), null);
});
test('SEO: crawlers get the Hindi title and canonical on /?lang=hi; invite links are noindex', async () => {
  const html = readFileSync(new URL('../public/index.html', import.meta.url), 'utf8');
  const env = { ASSETS: { fetch: async () => new Response(html, { headers: { 'content-type': 'text/html' } }) } };
  const r = await worker.fetch(new Request('https://mytripedit.com/?lang=hi', { headers: { 'user-agent': 'facebookexternalhit/1.1' } }), env, {});
  const body = await r.text();
  assert.match(body, /<html lang="hi">/); assert.ok(body.includes(`<title>${HOME_LANGS.hi.title}</title>`));
  assert.match(body, /<link rel="canonical" href="https:\/\/mytripedit\.com\/\?lang=hi">/); assert.ok(body.includes(`property="og:description" content="${HOME_LANGS.hi.desc}"`));
  const j = await worker.fetch(new Request('https://mytripedit.com/join', { headers: { 'user-agent': 'WhatsApp/2.23' } }), env, {});
  assert.equal(j.headers.get('x-robots-tag'), 'noindex');
});
test('AI stream mode: answers at once, then the image after a marker line; provider errors come as an error line and are refunded', async () => {
  const env = { ...baseEnv(), STABILITY_API_KEY: 'k', AI_TEST_CODE: 'letmein', USAGE: fakeUsageNS(), ADMIN_TOKEN: 'owner-secret-123' };
  const sreq = op => { const r = aiReq(op); return r.formData().then(f => { f.set('stream', '1'); return new Request(r.url, { method: 'POST', body: f }); }); };
  let fail = false; mockFetch(() => fail ? jres({ errors: ['boom'] }, 500) : new Response(new Uint8Array([7, 8, 9]), { headers: { 'content-type': 'image/png' } }));
  const r = await ai.onRequestPost({ request: await sreq('restore'), env, ctx: { waitUntil: () => { } } });
  assert.equal(r.status, 200); assert.equal(r.headers.get('x-tripedit-stream'), '1');
  const b = new Uint8Array(await r.arrayBuffer()), txt = new TextDecoder().decode(b);
  assert.match(txt, /^\nTRIPEDIT-IMAGE \{"type":"image\/png","left":"tester","from":"tester"\}\n/); assert.deepEqual([...b.slice(-3)], [7, 8, 9]);
  fail = true; const e = await ai.onRequestPost({ request: await sreq('upscale'), env, ctx: { waitUntil: () => { } } });
  assert.match(await e.text(), /TRIPEDIT-ERROR \{"error":"AI provider error 500: boom","status":502/);
  const s = await (await adminUsage.onRequestGet({ request: admin('usage', 'owner-secret-123'), env })).json();
  const today = s.daily.find(d => d.day === dayKey()); assert.equal(today.ok, 1); assert.equal(today.failed, 1);
});

// --- Premium AI video (Comfy Router queue: submit, status, result) ---
import * as aiVideo from '../functions/api/ai/video.js';
test('AI video: Premium AI only, 10 credits, separate daily cap, polled to done, failed clips refunded once', async () => {
  const env = { ...baseEnv(), COMFY_API_KEY: 'comfyui-k', AI_TEST_CODE: 'letmein', USAGE: fakeUsageNS(), ADMIN_TOKEN: 'owner-secret-123', AI_DAILY_CAP_USD: '0.05' };
  mockFetch(() => jres({ id: 'cs_v', status: 'complete', payment_status: 'paid', customer: 'cus_v', subscription: 'sub_v', metadata: { plan: 'ai' } }));
  const aiTok = (await (await verify.onRequestPost({ request: post('/api/verify', { session_id: 'cs_v' }), env })).json()).token;
  mockFetch(() => jres({ id: 'cs_p', status: 'complete', payment_status: 'paid', customer: 'cus_p', subscription: 'sub_p', metadata: { plan: 'month' } }));
  const premTok = (await (await verify.onRequestPost({ request: post('/api/verify', { session_id: 'cs_p' }), env })).json()).token;
  const vreq = (f) => { const fd = new FormData(); for (const [k, v] of Object.entries(f)) fd.set(k, v); return new Request('https://x.example/api/ai/video', { method: 'POST', body: fd }); };
  const poll = (job, file) => aiVideo.onRequestGet({ request: new Request(`https://x.example/api/ai/video?job=${job}${file ? '&file=1' : ''}`), env });
  // the Comfy Router, emulated: queue state per request id
  const runs = new Map(); let calls = [], n = 0;
  mockFetch((url, init) => {
    calls.push({ url, init });
    if (url.startsWith('https://cdn.example/')) return new Response(new Uint8Array([0, 0, 0, 24, 102, 116, 121, 112]), { headers: { 'content-type': 'video/mp4' } });
    const m = url.match(/\/requests(?:\/([^/]+))?(\/status)?$/);
    if (init?.method === 'POST') { const id = 'r' + (++n); runs.set(id, { step: 0, body: JSON.parse(init.body) }); return jres({ request_id: id, status: 'IN_QUEUE', queue_position: 2 }, 201); }
    const r = runs.get(m[1]); if (!r) return jres({ detail: 'not found', error_type: 'request_not_found' }, 404);
    if (m[2]) { r.step++; return r.step === 1 ? jres({ request_id: m[1], status: 'IN_QUEUE', queue_position: 1 }) : r.step === 2 ? jres({ request_id: m[1], status: 'IN_PROGRESS' }) : jres({ request_id: m[1], status: 'COMPLETED', ...(r.fail ? { error_type: 'content_refused' } : {}) }); }
    return jres({ id: m[1], status: 'succeeded', content: { video_url: 'https://cdn.example/' + m[1] + '.mp4' } });
  });
  // only Premium AI (or a tester) can make videos; invite credits and plain Premium can't
  assert.equal((await aiVideo.onRequestPost({ request: vreq({ prompt: 'waves at sunset' }), env })).status, 401);
  assert.equal((await aiVideo.onRequestPost({ request: vreq({ token: premTok, prompt: 'waves at sunset' }), env })).status, 402);
  assert.equal((await aiVideo.onRequestPost({ request: vreq({ token: aiTok }), env })).status, 400); // nothing to make
  assert.equal(calls.length, 0);
  // a photo brought to life: first frame as a data URI, 5 s 720p, prompt flags stripped, 10 credits taken
  const img = new File([new Uint8Array([255, 216, 255, 1, 2, 3])], 'p.jpg', { type: 'image/jpeg' });
  const r1 = await aiVideo.onRequestPost({ request: vreq({ token: aiTok, prompt: 'hair moving in the breeze --rs 1080p --dur 12', image: img, ratio: 'adaptive' }), env });
  assert.equal(r1.status, 200); const j1 = await r1.json(); assert.equal(j1.left, '50');
  assert.match(calls[0].url, /^https:\/\/api\.comfy\.org\/v2\/models\/byteplus\/seedance-1-0-pro-fast-251015\/requests$/);
  assert.equal(calls[0].init.headers['x-api-key'], 'comfyui-k'); assert.equal(calls[0].init.headers['idempotency-key'], j1.job);
  const b = runs.get('r1').body; assert.equal(b.duration, 5); assert.equal(b.resolution, '720p'); assert.equal(b.ratio, 'adaptive'); assert.equal(b.watermark, false);
  // "Keep it real" is on by default for a photo: the place stays the place
  assert.ok(b.content[0].text.startsWith('hair moving in the breeze. Keep the exact same place')); assert.match(b.content[0].text, /Do not add new scenery/); assert.equal(b.content[1].role, 'first_frame'); assert.match(b.content[1].image_url.url, /^data:image\/jpeg;base64,\/9j\//);
  // the photo-edit cap ($0.05) doesn't stop videos: they have their own ($3 default)
  assert.equal((await (await poll(j1.job)).json()).state, 'waiting');
  assert.equal((await (await poll(j1.job)).json()).state, 'working');
  assert.equal((await poll(j1.job, true)).status, 409); // not ready yet
  assert.equal((await (await poll(j1.job)).json()).state, 'done');
  assert.equal((await (await poll(j1.job)).json()).state, 'done');
  const file = await poll(j1.job, true); assert.equal(file.status, 200); assert.equal(file.headers.get('content-type'), 'video/mp4'); assert.equal((await file.arrayBuffer()).byteLength, 8);
  // a clip the model declines: credits come back once, however often the app asks
  const r2 = await aiVideo.onRequestPost({ request: vreq({ token: aiTok, prompt: 'a temple at dawn', ratio: '9:16' }), env }); const j2 = await r2.json(); assert.equal(j2.left, '40');
  runs.get('r2').fail = true; await poll(j2.job); await poll(j2.job);
  const f2 = await (await poll(j2.job)).json(); assert.equal(f2.state, 'failed'); assert.match(f2.error, /credits were given back/);
  assert.equal((await (await poll(j2.job)).json()).state, 'failed');
  assert.equal(JSON.parse(env.ENTITLEMENTS.m.get('cust:cus_v')).credits, 50);
  assert.equal((await poll('00000000-0000-0000-0000-000000000000')).status, 404);
  // dashboard: video spend shown on its own; owner can set the video cap; at $0 videos stop with a friendly 429
  let s = await (await adminUsage.onRequestGet({ request: admin('usage', 'owner-secret-123'), env })).json();
  assert.equal(s.video.cap, 3); assert.equal(s.video.clipsToday, 2); assert.equal(s.video.allToday, AI_PRICE_USD.video);
  assert.equal(s.ops.find(o => o.op === 'video').calls, 2);
  await adminCap.onRequestPost({ request: admin('cap', 'owner-secret-123', { cap: 0, video: true }), env });
  const capped = await aiVideo.onRequestPost({ request: vreq({ code: 'letmein', prompt: 'x' }), env });
  assert.equal(capped.status, 429); assert.match((await capped.json()).error, /AI videos are all used up/);
  s = await (await adminUsage.onRequestGet({ request: admin('usage', 'owner-secret-123'), env })).json(); assert.equal(s.video.cap, 0); assert.equal(s.subs, 1); assert.equal(s.cap, 0.05);
  // photo edits still work under their own cap even though videos spent more than it today
  mockFetch(() => new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }));
  assert.equal((await ai.onRequestPost({ request: aiReq('remove'), env })).status, 200);
  // a refused key spends nothing
  await adminCap.onRequestPost({ request: admin('cap', 'owner-secret-123', { cap: null, video: true }), env });
  mockFetch(() => jres({ detail: 'bad key', error_type: 'unauthorized' }, 401));
  const bad = await aiVideo.onRequestPost({ request: vreq({ token: aiTok, prompt: 'x' }), env });
  assert.equal(bad.status, 502); assert.match((await bad.json()).error, /No credits were spent/); assert.equal(JSON.parse(env.ENTITLEMENTS.m.get('cust:cus_v')).credits, 50);
  // config tells the app when video is on
  assert.equal((await (await config.onRequestGet({ env })).json()).aiVideo, true);
  assert.equal((await (await config.onRequestGet({ env: { ...env, USAGE: undefined } })).json()).aiVideo, false);
});

// --- accounts: Google / email-code sign-in, purchases follow the account, credit history (Durable Object emulated with node:sqlite) ---
import { Accounts, _resetGoogleKeys, acctCall } from '../functions/_lib/accounts.js';
import * as accountApi from '../functions/api/account.js';
import { refundPlanCredits } from '../functions/_lib/credits.js';
const b64u = s => Buffer.from(s).toString('base64url');
async function googleKit(aud = 'gid.apps.googleusercontent.com') {
  const kp = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
  const jwk = { ...(await crypto.subtle.exportKey('jwk', kp.publicKey)), kid: 'k1', use: 'sig', alg: 'RS256' };
  const sign = async (claims, kid = 'k1') => {
    const h = b64u(JSON.stringify({ alg: 'RS256', kid, typ: 'JWT' })), p = b64u(JSON.stringify({ iss: 'https://accounts.google.com', aud, exp: Math.floor(Date.now() / 1000) + 3600, iat: Math.floor(Date.now() / 1000), ...claims }));
    return `${h}.${p}.${Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', kp.privateKey, new TextEncoder().encode(h + '.' + p))).toString('base64url')}`;
  };
  return { jwk, sign };
}
const acctReq = (body, ip = '2.2.2.2') => new Request('https://x.example/api/account', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) });
const acct = async (env, body, ip) => { const r = await accountApi.onRequestPost({ request: acctReq(body, ip), env }); return { status: r.status, j: await r.json() }; };
const acctEnv = () => ({ ...baseEnv(), STABILITY_API_KEY: 'k', USAGE: fakeUsageNS(), ACCOUNTS: fakeNS(Accounts), REFERRALS: fakeNS(Referrals), GOOGLE_CLIENT_ID: 'gid.apps.googleusercontent.com', RESEND_API_KEY: 're_x', RESEND_BASE: 'https://resend.test' });

test('accounts: off until set up; config says which sign-ins exist', async () => {
  assert.equal((await acct({ ...baseEnv() }, { action: 'me' })).status, 501);
  assert.equal((await (await config.onRequestGet({ env: baseEnv() })).json()).accounts, null);
  const c = await (await config.onRequestGet({ env: acctEnv() })).json();
  assert.deepEqual(c.accounts, { google: 'gid.apps.googleusercontent.com', email: true });
  const g = await (await config.onRequestGet({ env: { ...acctEnv(), RESEND_API_KEY: undefined } })).json();
  assert.deepEqual(g.accounts, { google: 'gid.apps.googleusercontent.com', email: false });
});
test('accounts: Google sign-in checks signature, audience and expiry; same email = same account', async () => {
  _resetGoogleKeys(); const env = acctEnv(), kit = await googleKit(), other = await googleKit('someone-else');
  mockFetch(url => url.includes('googleapis.com/oauth2/v3/certs') ? new Response(JSON.stringify({ keys: [kit.jwk] }), { headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=600' } }) : jres({}, 404));
  const ok = await acct(env, { action: 'google', credential: await kit.sign({ sub: 'g-1', email: 'Asha@Example.com', email_verified: true, name: 'Asha' }) });
  assert.equal(ok.status, 200); assert.ok(ok.j.session); assert.equal(ok.j.account.email, 'asha@example.com'); assert.equal(ok.j.premium, false); assert.deepEqual(ok.j.history, []);
  assert.equal((await acct(env, { action: 'google', credential: await other.sign({ sub: 'g-1' }) })).status, 401); // signed by another key
  assert.equal((await acct(env, { action: 'google', credential: await kit.sign({ sub: 'g-1', aud: 'not-us' }) })).status, 401);
  assert.equal((await acct(env, { action: 'google', credential: await kit.sign({ sub: 'g-1', exp: Math.floor(Date.now() / 1000) - 3600 }) })).status, 401);
  const tampered = (await kit.sign({ sub: 'g-1' })).split('.'); tampered[1] = b64u(JSON.stringify({ iss: 'accounts.google.com', aud: 'gid.apps.googleusercontent.com', sub: 'g-2', exp: 9e9 }));
  assert.equal((await acct(env, { action: 'google', credential: tampered.join('.') })).status, 401);
  // the same person later uses an emailed code: same account
  let sent = null; mockFetch((url, init) => { if (url.startsWith('https://resend.test/emails')) { sent = JSON.parse(init.body); return jres({ id: 'em_1' }); } return jres({}, 404); });
  assert.equal((await acct(env, { action: 'email-start', email: 'asha@example.com' })).status, 200);
  const code = /(\d{6})/.exec(sent.subject)[1];
  const v = await acct(env, { action: 'email-verify', email: 'ASHA@example.com ', code });
  assert.equal(v.status, 200); assert.equal(v.j.account.google, true);
});
test('accounts: email codes expire after 5 wrong tries, are rate limited, and a failed send is not counted', async () => {
  const env = acctEnv(); let sent = [], down = false;
  mockFetch((url, init) => { if (down) return jres({ message: 'nope' }, 500); sent.push(JSON.parse(init.body)); return jres({ id: 'x' }); });
  assert.equal((await acct(env, { action: 'email-start', email: 'not an email' })).status, 400);
  down = true; assert.equal((await acct(env, { action: 'email-start', email: 'ravi@example.in' })).status, 502); down = false;
  assert.equal((await acct(env, { action: 'email-start', email: 'ravi@example.in' })).status, 200); // the failed send didn't start the 1-minute wait
  assert.equal(sent.length, 1); assert.deepEqual(sent[0].to, ['ravi@example.in']); assert.match(sent[0].from, /mytripedit\.com/);
  assert.equal((await acct(env, { action: 'email-start', email: 'ravi@example.in' })).status, 429); // a minute between codes
  const right = /(\d{6})/.exec(sent[0].subject)[1], wrong = right === '000000' ? '111111' : '000000';
  for (let i = 0; i < 5; i++) assert.equal((await acct(env, { action: 'email-verify', email: 'ravi@example.in', code: wrong })).status, 400);
  assert.equal((await acct(env, { action: 'email-verify', email: 'ravi@example.in', code: right })).status, 429); // locked after 5 wrong tries
  // a network can ask for at most 10 codes a day
  for (let i = 0; i < 9; i++) assert.equal((await acct(env, { action: 'email-start', email: `p${i}@example.in` }, '9.9.9.9')).status, 200);
  assert.equal((await acct(env, { action: 'email-start', email: 'p9@example.in' }, '9.9.9.9')).status, 200);
  assert.equal((await acct(env, { action: 'email-start', email: 'p10@example.in' }, '9.9.9.9')).status, 429);
});
test('accounts: a purchase joins the account, AI use is in the credit history, a new phone gets it all back', async () => {
  const env = acctEnv(); let code = null;
  mockFetch((url, init) => {
    if (url.startsWith('https://resend.test')) { code = /(\d{6})/.exec(JSON.parse(init.body).subject)[1]; return jres({ id: 'e' }); }
    if (url.includes('checkout/sessions/')) return jres({ id: 'cs_ai', status: 'complete', payment_status: 'paid', customer: 'cus_ai', subscription: 'sub_ai', metadata: { plan: 'ai' } });
    return new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }); // the AI provider
  });
  // phone 1: buys Premium AI, then signs in
  const v = await (await verify.onRequestPost({ request: post('/api/verify', { session_id: 'cs_ai' }), env })).json();
  await acct(env, { action: 'email-start', email: 'meera@example.com' });
  const s1 = await acct(env, { action: 'email-verify', email: 'meera@example.com', code, token: v.token });
  assert.equal(s1.j.ai, true); assert.equal(s1.j.credits, 60); assert.equal(s1.j.total, 60); assert.ok(s1.j.resetAt > Date.now() + 29 * 864e5);
  assert.equal(s1.j.history[0].op, 'grant'); assert.equal(s1.j.history[0].note, 'Premium AI started');
  // uses AI enhance (8) and sky swap (1)
  const aiForm = op => { const f = new FormData(); f.set('token', v.token); f.set('op', op); f.set('image', new File([new Uint8Array(10)], 'i.jpg')); if (op === 'sky') f.set('sky', 'sunset'); return new Request('https://x.example/api/ai/edit', { method: 'POST', body: f }); };
  assert.equal((await ai.onRequestPost({ request: aiForm('restore'), env })).status, 200);
  assert.equal((await ai.onRequestPost({ request: aiForm('sky'), env })).status, 200);
  await refundPlanCredits(env, 'cus_ai', 'video', 10); // a failed AI video's credits coming back are listed too
  // phone 2: signs in with nothing on it and gets the plan, a token for AI calls and the history
  const p2 = await acct(env, { action: 'me', session: s1.j.session });
  assert.equal(p2.j.credits, 61); assert.equal(p2.j.purchases, 1);
  assert.deepEqual(p2.j.history.map(h => [h.op, h.credits, h.left]), [['video', 10, 61], ['sky', -1, 51], ['restore', -8, 52], ['grant', 60, 60]]);
  const t2 = await readToken('tok_secret', p2.j.ent); assert.equal(t2.cid, 'cus_ai');
  // someone else can't take this purchase into their account
  await acct(env, { action: 'email-start', email: 'other@example.com' }, '3.3.3.3');
  const o = await acct(env, { action: 'email-verify', email: 'other@example.com', code, token: v.token }, '3.3.3.3');
  assert.equal(o.j.ai, false); assert.match(o.j.note, /another TripEdit account/);
  // sign out everywhere ends the session; delete removes the account but not the purchase
  assert.equal((await acct(env, { action: 'signout-all', session: s1.j.session })).status, 200);
  assert.equal((await acct(env, { action: 'me', session: s1.j.session })).status, 401);
  assert.equal((await (await entitlement.onRequestPost({ request: post('/api/entitlement', { token: v.token }), env })).json()).ai, true);
});
test('accounts: invite credits used are listed under the account once the wallet is added', async () => {
  const env = acctEnv(); _resetGoogleKeys(); const kit = await googleKit();
  mockFetch(url => url.includes('googleapis') ? jres({ keys: [kit.jwk] }) : new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } }));
  const inviter = (await refPost(env, { action: 'join' })).j, friend = (await refPost(env, { action: 'claim', ref: inviter.code }, '4.4.4.4')).j;
  assert.equal((await ai.onRequestPost({ request: refAiReq(friend, 'remove'), env })).status, 200);
  const s = await acct(env, { action: 'google', credential: await kit.sign({ sub: 'g-9', email: 'f@example.com', email_verified: true }), ref: friend.code, refkey: friend.key });
  assert.deepEqual(s.j.history.map(h => [h.op, h.credits, h.from]), [['remove', -1, 'invite'], ['invite', REF.friendWelcome, 'invite']]);
  const bad = await acct(env, { action: 'google', credential: await kit.sign({ sub: 'g-10' }), ref: inviter.code, refkey: 'wrong' });
  assert.deepEqual(bad.j.history, []); // a wallet is only added with its key
});
test('AI video: "Keep it real" guidance only for photo clips, and off when the user picks creative', async () => {
  const env = { ...baseEnv(), COMFY_API_KEY: 'comfyui-k', AI_TEST_CODE: 'letmein', USAGE: fakeUsageNS() };
  const sent = []; mockFetch((url, init) => { sent.push(JSON.parse(init.body).content.find(c => c.type === 'text')?.text); return jres({ request_id: 'r' + sent.length, status: 'IN_QUEUE' }, 201); });
  const vreq = f => { const fd = new FormData(); for (const [k, v] of Object.entries(f)) fd.set(k, v); return new Request('https://x.example/api/ai/video', { method: 'POST', body: fd }); };
  const img = () => new File([new Uint8Array([255, 216, 255, 1])], 'p.jpg', { type: 'image/jpeg' });
  await aiVideo.onRequestPost({ request: vreq({ code: 'letmein', prompt: 'family walking', image: img() }), env });
  await aiVideo.onRequestPost({ request: vreq({ code: 'letmein', image: img() }), env });
  await aiVideo.onRequestPost({ request: vreq({ code: 'letmein', prompt: 'turn the street into a beach', image: img(), real: '0' }), env });
  await aiVideo.onRequestPost({ request: vreq({ code: 'letmein', prompt: 'a temple at dawn' }), env });
  assert.equal(sent[0], 'family walking. ' + aiVideo.KEEP_REAL); assert.equal(sent[1], aiVideo.KEEP_REAL);
  assert.equal(sent[2], 'turn the street into a beach'); assert.equal(sent[3], 'a temple at dawn');
});

// --- Launch safety: paying users never capped, top-up packs, emergency brake, one-account limit for unpaid use, owner alerts ---
import * as adminSubs from '../functions/api/admin/subs.js';
import * as rzpCheckout from '../functions/api/rzp/checkout.js';
import * as rzpVerify from '../functions/api/rzp/verify.js';
import * as rzpWebhook from '../functions/api/rzp/webhook.js';
import * as aiVideo2 from '../functions/api/ai/video.js';
import { putRecord, status as recStatus } from '../functions/_lib/util.js';
import { DEFAULT_USER_CAP_USD, BRAKE_MIN_USD } from '../functions/_lib/usage.js';
const kvList = () => { const k = kv(); k.list = async ({ prefix }) => ({ keys: [...k.m.keys()].filter(x => x.startsWith(prefix)).map(name => ({ name })), list_complete: true }); return k; };
const usage = async env => (await adminUsage.onRequestGet({ request: admin('usage', 'owner-secret-123'), env })).json();
const png = () => new Response(new Uint8Array([1]), { headers: { 'content-type': 'image/png' } });
const tokReq = (tok, op = 'remove') => { const f = new FormData(); f.set('token', tok); f.set('op', op); f.set('image', new File([new Uint8Array(10)], 'i.jpg')); return new Request('https://x.example/api/ai/edit', { method: 'POST', body: f }); };
test('subscriber count follows purchase records; recount rebuilds it from KV', async () => {
  const env = { ...baseEnv(), ENTITLEMENTS: kvList(), USAGE: fakeUsageNS(), ADMIN_TOKEN: 'owner-secret-123' };
  let s = await usage(env);
  assert.equal(s.subs, 0); assert.equal(s.cap, 5); assert.equal(s.video.cap, 3); assert.equal(s.user.cap, DEFAULT_USER_CAP_USD); assert.equal(s.brake.cap, BRAKE_MIN_USD);
  for (let i = 0; i < 40; i++) await putRecord(env, 'cus_' + i, { tier: 'ai', status: 'active', credits: 60 });
  await putRecord(env, 'cus_p', { tier: 'premium', status: 'active' });
  await putRecord(env, 'cus_old', { tier: 'ai', status: 'active', until: Date.now() - 1000 });
  await putRecord(env, 'cus_c', { tier: 'credits', status: 'none', extra: 25 }); // top-up only: not a subscriber, not Premium
  assert.equal(recStatus({ tier: 'credits', status: 'active', extra: 3 }).premium, false);
  s = await usage(env); assert.equal(s.subs, 40); assert.equal(s.cap, 5); // unpaid caps no longer move with subscribers
  await putRecord(env, 'cus_0', { tier: 'ai', status: 'canceled' }); assert.equal((await usage(env)).subs, 39);
  env.ENTITLEMENTS.m.delete('cust:cus_1'); env.ENTITLEMENTS.m.delete('cust:cus_2');
  const rc = await (await adminSubs.onRequestPost({ request: admin('subs', 'owner-secret-123', {}), env })).json();
  assert.equal(rc.subs, 37); assert.equal((await usage(env)).subs, 37);
  assert.equal((await adminSubs.onRequestPost({ request: admin('subs', 'wrong-password', {}), env })).status, 401);
});
test('paying users are never held back by the daily caps or the one-account limit; only the emergency brake', async () => {
  const env = { ...baseEnv(), STABILITY_API_KEY: 'k', AI_TEST_CODE: 'letmein', USAGE: fakeUsageNS(), ADMIN_TOKEN: 'owner-secret-123', AI_DAILY_CAP_USD: '0', AI_USER_DAILY_CAP_USD: '0.1' };
  const tok = await signToken('tok_secret', { cid: 'cus_rich' });
  await putRecord(env, 'cus_rich', { tier: 'ai', status: 'active', credits: 60, creditsReset: Date.now() + 864e5, extra: 200 });
  mockFetch(png);
  assert.equal((await ai.onRequestPost({ request: aiReq('remove'), env })).status, 429); // tester: unpaid cap is $0
  for (let i = 0; i < 10; i++) assert.equal((await ai.onRequestPost({ request: tokReq(tok, 'restore'), env })).status, 200); // $4 paid: caps and $0.10 limit don't apply
  const rec = JSON.parse(env.ENTITLEMENTS.m.get('cust:cus_rich'));
  assert.equal(rec.credits, 0); assert.equal(rec.extra, 180); // monthly credits first, then bought ones
  let s = await usage(env); assert.equal(s.brake.paidToday, 4); assert.equal(s.user.blockedToday, 0);
  // the brake: $25 minimum, or the value of credits sold in 30 days; a $0 brake is refused
  assert.equal((await adminCap.onRequestPost({ request: admin('cap', 'owner-secret-123', { brake: 0 }), env })).status, 400);
  await adminCap.onRequestPost({ request: admin('cap', 'owner-secret-123', { brake: 4.2 }), env });
  assert.equal((await ai.onRequestPost({ request: tokReq(tok, 'restore'), env })).status, 429);
  const r = await ai.onRequestPost({ request: tokReq(tok, 'remove'), env }); assert.equal(r.status, 200); // $4.05 still fits
  s = await usage(env); assert.equal(s.brake.blockedToday, 1); assert.ok(s.alerts.some(a => a.kind === 'brake:hit'));
  assert.equal(JSON.parse(env.ENTITLEMENTS.m.get('cust:cus_rich')).extra, 179); // the refused call cost nothing
});
test('top-up packs: Razorpay order adds bought credits to this phone’s purchase, once; Stripe makes its own price; config lists packs', async () => {
  const env = { ...baseEnv(), RAZORPAY_KEY_ID: 'rzp_k', RAZORPAY_KEY_SECRET: 'rzp_s', RAZORPAY_WEBHOOK_SECRET: 'rzp_wh', USAGE: fakeUsageNS(), ADMIN_TOKEN: 'owner-secret-123', STABILITY_API_KEY: 'k' };
  const c = await (await config.onRequestGet({ env })).json(); assert.equal(c.plans.pack25, true); assert.equal(c.inr.pack25, 19900); assert.equal(c.inr.pack60, 44900); assert.equal(c.stripePlans.pack25, true);
  await putRecord(env, 'cus_ai', { tier: 'ai', status: 'active', credits: 2, creditsReset: Date.now() + 864e5 });
  const tok = await signToken('tok_secret', { cid: 'cus_ai' });
  let orderNotes = null;
  mockFetch((url, init) => {
    if (url.endsWith('/orders')) { orderNotes = JSON.parse(init.body).notes; return jres({ id: 'order_P1' }); }
    if (url.includes('/payments/pay_P1')) return jres({ id: 'pay_P1', status: 'captured', order_id: 'order_P1' });
    if (url.includes('/orders/order_P1')) return jres({ id: 'order_P1', amount: 19900, notes: orderNotes });
    return jres({});
  });
  const o = await (await rzpCheckout.onRequestPost({ request: post('/api/rzp/checkout', { plan: 'pack25', token: tok }), env })).json();
  assert.equal(o.amount, 19900); assert.deepEqual(orderNotes, { plan: 'pack25', target: 'cus_ai' });
  const sig = await hmacHex('rzp_s', 'order_P1|pay_P1');
  const v = await (await rzpVerify.onRequestPost({ request: post('/api/rzp/verify', { razorpay_payment_id: 'pay_P1', razorpay_order_id: 'order_P1', razorpay_signature: sig, token: tok }), env })).json();
  assert.equal(v.bought, 25); assert.equal(v.extra, 25); assert.equal(v.ai, true); assert.equal(v.credits, 2);
  // the order.paid webhook for the same payment adds nothing more
  const wb = JSON.stringify({ event: 'order.paid', payload: { order: { entity: { id: 'order_P1', notes: orderNotes } }, payment: { entity: { id: 'pay_P1' } } } });
  await rzpWebhook.onRequestPost({ request: post('/api/rzp/webhook', wb, { 'x-razorpay-signature': await hmacHex('rzp_wh', wb) }), env });
  assert.equal(JSON.parse(env.ENTITLEMENTS.m.get('cust:cus_ai')).extra, 25);
  assert.equal((await usage(env)).brake.sold30, 25); // credits sold raise the automatic brake
  // a 6-credit edit uses the 2 monthly credits, then 4 bought ones
  mockFetch(png);
  const r = await ai.onRequestPost({ request: tokReq(tok, 'restore'), env }); assert.equal(r.status, 200);
  assert.equal(r.headers.get('x-credits-left'), '0'); assert.equal(r.headers.get('x-credits-extra'), '19');
  // a phone with no purchase: the webhook alone creates a credits-only record
  const wb2 = JSON.stringify({ event: 'order.paid', payload: { order: { entity: { id: 'order_P2', notes: { plan: 'pack60' } } }, payment: { entity: { id: 'pay_P2' } } } });
  await rzpWebhook.onRequestPost({ request: post('/api/rzp/webhook', wb2, { 'x-razorpay-signature': await hmacHex('rzp_wh', wb2) }), env });
  const nr = JSON.parse(env.ENTITLEMENTS.m.get('cust:rzp_pay_P2')); assert.equal(nr.extra, 60); assert.equal(nr.tier, 'credits');
  assert.deepEqual([recStatus(nr).premium, recStatus(nr).ai, recStatus(nr).extra], [false, false, 60]);
  // a credits-only buyer can use AI edits and AI video
  const tok2 = await signToken('tok_secret', { cid: 'rzp_pay_P2' });
  assert.equal((await ai.onRequestPost({ request: tokReq(tok2, 'remove'), env })).status, 200);
  assert.equal(JSON.parse(env.ENTITLEMENTS.m.get('cust:rzp_pay_P2')).extra, 59);
  // Stripe: no price id needed for a pack, and it pays into this phone's purchase
  let params = null; mockFetch((url, init) => { params = new URLSearchParams(init.body); return jres({ url: 'https://checkout.stripe.com/x' }); });
  assert.equal((await checkout.onRequestPost({ request: post('/api/checkout', { plan: 'pack60', token: tok }), env })).status, 200);
  assert.equal(params.get('line_items[0][price_data][unit_amount]'), '549'); assert.equal(params.get('metadata[target]'), 'cus_ai'); assert.equal(params.get('mode'), 'payment');
  mockFetch(() => jres({ id: 'cs_P', status: 'complete', payment_status: 'paid', customer: 'cus_new', metadata: { plan: 'pack60', target: 'cus_ai' } }));
  const sv = await (await verify.onRequestPost({ request: post('/api/verify', { session_id: 'cs_P', token: tok }), env })).json();
  assert.equal(sv.bought, 60); assert.equal(sv.extra, 79); assert.equal(env.ENTITLEMENTS.m.get('cust:cus_new'), undefined);
});
test('one unpaid account can’t drain the pool: per-account daily limit, tester counts as one account', async () => {
  const env = { ...baseEnv(), STABILITY_API_KEY: 'k', AI_TEST_CODE: 'letmein', USAGE: fakeUsageNS(), ADMIN_TOKEN: 'owner-secret-123', AI_USER_DAILY_CAP_USD: '0.85' };
  mockFetch(png);
  assert.equal((await ai.onRequestPost({ request: aiReq('restore'), env })).status, 200);
  assert.equal((await ai.onRequestPost({ request: aiReq('restore'), env })).status, 200);
  assert.equal((await ai.onRequestPost({ request: aiReq('remove'), env })).status, 200); // exactly $0.85
  const blocked = await ai.onRequestPost({ request: aiReq('upscale'), env });
  assert.equal(blocked.status, 429); assert.match((await blocked.json()).error, /limit for one account/);
  const s = await usage(env); assert.equal(s.user.blockedToday, 1); assert.ok(s.alerts.some(a => a.kind === 'user'));
  await adminCap.onRequestPost({ request: admin('cap', 'owner-secret-123', { userCap: 0 }), env });
  assert.equal((await ai.onRequestPost({ request: aiReq('upscale'), env })).status, 200);
});
test('owner alerts: 80% and cap hit once a day by email; Comfy balance low and out', async () => {
  const env = { ...baseEnv(), STABILITY_API_KEY: 'k', AI_TEST_CODE: 'letmein', USAGE: fakeUsageNS(), ADMIN_TOKEN: 'owner-secret-123', AI_DAILY_CAP_USD: '0.5',
    RESEND_API_KEY: 're_x', ADMIN_EMAIL: 'owner@example.com' };
  const mails = []; let provider = png;
  mockFetch((url, init) => { if (url.includes('resend')) { mails.push(JSON.parse(init.body)); return jres({ id: 'm' }); } return provider(); });
  assert.equal((await ai.onRequestPost({ request: aiReq('restore'), env })).status, 200); // $0.40 = 80%
  assert.equal(mails.length, 1); assert.deepEqual(mails[0].to, ['owner@example.com']); assert.match(mails[0].subject, /80%/); assert.match(mails[0].text, /\$0\.40 of today's \$0\.50/);
  assert.equal((await ai.onRequestPost({ request: aiReq('remove'), env })).status, 200);
  assert.equal((await ai.onRequestPost({ request: aiReq('remove'), env })).status, 200); // exactly the cap
  assert.equal(mails.length, 1);
  assert.equal((await ai.onRequestPost({ request: aiReq('remove'), env })).status, 429);
  assert.equal((await ai.onRequestPost({ request: aiReq('remove'), env })).status, 429);
  assert.equal(mails.length, 2); assert.match(mails[1].subject, /cap was hit/);
  let s = await usage(env); assert.deepEqual(s.alerts.map(a => a.kind).sort(), ['photo:80', 'photo:hit']); assert.equal(s.alertEmail, true);
  // Comfy balance typed in on /admin; estimated spend counts down; warning below the low mark
  await adminCap.onRequestPost({ request: admin('cap', 'owner-secret-123', { cap: 100 }), env });
  const cr = await (await adminCap.onRequestPost({ request: admin('cap', 'owner-secret-123', { comfy: { balance: 1, low: 0.5 } }), env })).json();
  assert.equal(cr.comfy.left, 1);
  await ai.onRequestPost({ request: aiReq('restore'), env }); // $0.40 -> $0.60 left
  assert.equal((await usage(env)).comfy.left, 0.6); assert.equal(mails.length, 2);
  await ai.onRequestPost({ request: aiReq('restore'), env }); // $0.20 left
  assert.equal(mails.length, 3); assert.match(mails[2].subject, /Comfy balance low/);
  provider = () => jres({ errors: ['insufficient credits'] }, 402);
  const out = await ai.onRequestPost({ request: aiReq('remove'), env });
  assert.equal(out.status, 503); assert.match((await out.json()).error, /paused for a short while/);
  assert.equal(mails.length, 4); assert.match(mails[3].subject, /ran out/);
  s = await usage(env); assert.ok(s.alerts.some(a => a.kind === 'comfy:out')); assert.equal(s.comfy.left, 0.2); // the failed call isn't counted
  // without ADMIN_EMAIL nothing is sent, alerts still show on /admin
  const env2 = { ...env, ADMIN_EMAIL: undefined, USAGE: fakeUsageNS() }; mails.length = 0; provider = png;
  await ai.onRequestPost({ request: aiReq('restore'), env: env2 }); assert.equal(mails.length, 0);
  assert.equal((await usage(env2)).alerts[0].kind, 'photo:80');
});
test('admin: sign-up counts (total, today, last 7 days, Google vs email, paying) are owner only', async () => {
  const adminAccounts = await import('../functions/api/admin/accounts.js');
  const env = { ...acctEnv(), ADMIN_TOKEN: 'owner-secret-123' };
  assert.equal((await adminAccounts.onRequestGet({ request: admin('accounts', 'wrong-token-xyz'), env })).status, 401);
  const now = Date.now(), call = (m, b) => acctCall(env, m, b);
  await call('signInGoogle', { sub: 'g-1', email: 'old@example.com', now: now - 20 * 864e5 });
  await call('signInGoogle', { sub: 'g-2', email: 'mid@example.com', now: now - 3 * 864e5 });
  const s = await call('codeStart', { email: 'new@example.in', hash: 'h', ip: '1.1.1.1', now }); assert.ok(s.ok);
  const v = await call('codeVerify', { email: 'new@example.in', hash: 'h', now }); assert.ok(v.ok);
  await call('link', { account: v.account.id, owner: 'cus_1' });
  await call('link', { account: v.account.id, owner: 'ref:ABC' });
  const r = await adminAccounts.onRequestGet({ request: admin('accounts', 'owner-secret-123'), env });
  assert.equal(r.status, 200); const j = await r.json();
  assert.equal(j.total, 3); assert.equal(j.today, 1); assert.equal(j.week, 2); assert.equal(j.month, 3);
  assert.equal(j.google, 2); assert.equal(j.email, 1); assert.equal(j.paying, 1); assert.equal(j.signIn.on, true);
  assert.deepEqual(j.recent.map(x => [x.email, x.method, x.paying]), [['new@example.in', 'email', true], ['mid@example.com', 'google', false], ['old@example.com', 'google', false]]);
  assert.equal((await adminAccounts.onRequestGet({ request: admin('accounts', 'owner-secret-123'), env: { ...env, ACCOUNTS: undefined } })).status, 503);
});

/* ---------- AI avatars (Seedream on the Comfy Router) ---------- */
test('AI avatars: Premium AI credits only, up to 4 photos to Seedream, faces-kept prompt, refused pictures refunded', async () => {
  const env = { ...baseEnv(), COMFY_API_KEY: 'comfyui-abc', COMFY_ROUTER_BASE: 'https://router.test', REFERRALS: fakeNS(Referrals), USAGE: fakeUsageNS() };
  mockFetch(() => jres({ id: 'cs_av', status: 'complete', payment_status: 'paid', customer: 'cus_av', subscription: 'sub_av', metadata: { plan: 'ai' } }));
  const aiTok = (await (await verify.onRequestPost({ request: post('/api/verify', { session_id: 'cs_av' }), env })).json()).token;
  const img = () => new File([new Uint8Array([255, 216, 255, 1, 2, 3])], 'i.jpg', { type: 'image/jpeg' });
  const req = (extra, n = 1, who = { token: aiTok }) => { const f = new FormData(); for (const [k, v] of Object.entries(who)) f.set(k, v); f.set('op', 'avatar'); f.set('image', img()); for (let i = 2; i <= n; i++) f.set('image' + i, img()); for (const [k, v] of Object.entries(extra)) f.set(k, v); return new Request('https://tripedit.example/api/ai/edit', { method: 'POST', body: f }); };
  let seen = [], refuse = false;
  mockFetch((url, init) => {
    seen.push({ url, init });
    if (url.startsWith('https://router.test/')) return refuse ? jres({ error: { code: 'OutputImageSensitiveContentDetected', message: 'no' } }, 400) : jres({ data: [{ url: 'https://cdn.test/a.jpeg' }], usage: { generated_images: 1 } });
    if (url === 'https://cdn.test/a.jpeg') return new Response(new Uint8Array([255, 216, 255]), { headers: { 'content-type': 'image/jpeg' } });
    return jres({}, 404);
  });
  const r = await ai.onRequestPost({ request: req({ style: 'poster', place: 'Goa "beach"', shape: 'square' }, 3), env });
  assert.equal(r.status, 200); assert.equal(r.headers.get('content-type'), 'image/jpeg'); assert.equal(r.headers.get('x-credits-left'), String(60 - AI_COST.avatar));
  const call = seen.find(s => s.url.startsWith('https://router.test/')), body = JSON.parse(call.init.body);
  assert.equal(call.url, 'https://router.test/v2/models/' + ai.AVATAR_MODEL); assert.equal(call.init.headers['x-api-key'], 'comfyui-abc');
  assert.equal(body.image.length, 3); assert.match(body.image[0], /^data:image\/jpeg;base64,/); assert.equal(body.size, '2048x2048'); assert.equal(body.watermark, false);
  assert.match(body.prompt, /travel poster/); assert.match(body.prompt, /"GOA BEACH"/); assert.match(body.prompt, /recognisable/); assert.match(body.prompt, /all 3 photos/);
  // one photo: a single image string; a 5th photo is ignored; unknown style refused before any call
  seen = []; await ai.onRequestPost({ request: req({ style: 'cartoon' }), env }); assert.equal(typeof JSON.parse(seen[0].init.body).image, 'string');
  seen = []; await ai.onRequestPost({ request: req({ style: 'anime' }, 5), env }); assert.equal(JSON.parse(seen[0].init.body).image.length, 4);
  seen = []; assert.equal((await ai.onRequestPost({ request: req({ style: 'nope' }), env })).status, 400); assert.equal(seen.length, 0);
  // AI_AVATAR_MODEL swaps the model
  env.AI_AVATAR_MODEL = 'byteplus/seedream-4-0-250828'; seen = []; await ai.onRequestPost({ request: req({ style: 'comic' }), env }); assert.match(seen[0].url, /seedream-4-0-250828$/); delete env.AI_AVATAR_MODEL;
  // a refused picture costs nothing
  const before = (await (await entitlement.onRequestPost({ request: post('/api/entitlement', { token: aiTok }), env })).json()).credits;
  refuse = true; const rf = await ai.onRequestPost({ request: req({ style: 'cartoon' }), env }); assert.equal(rf.status, 422);
  assert.equal((await (await entitlement.onRequestPost({ request: post('/api/entitlement', { token: aiTok }), env })).json()).credits, before);
  // invite credits don't pay for avatars; no plan at all is refused
  refuse = false; const a = (await refPost(env, { action: 'join' })).j, b = { ...(await refPost(env, { action: 'claim', ref: a.code }, '2.2.2.2')).j };
  assert.equal((await ai.onRequestPost({ request: req({ style: 'cartoon' }, 1, { ref: b.code, refkey: b.key }), env })).status, 401);
  assert.equal((await refPost(env, { action: 'status', code: b.code, key: b.key })).j.credits, REF.friendWelcome, 'invite credits untouched');
  // config tells the app the price
  assert.equal((await (await config.onRequestGet({ env })).json()).aiCost.avatar, AI_COST.avatar);
});

// --- Print (Gelato) price check, owner only ---
import * as adminPrint from '../functions/api/admin/print.js';
import { gelatoQuote, gelatoPageCount } from '../functions/_lib/print.js';
test('print: admin price check asks Gelato and sums product + cheapest delivery', async () => {
  const env = { ADMIN_TOKEN: 'owner-secret-123' };
  assert.equal((await adminPrint.onRequestPost({ request: admin('print', 'wrong-token-xyz', { product: 'sq' }), env })).status, 401);
  assert.equal((await adminPrint.onRequestPost({ request: admin('print', 'owner-secret-123', { product: 'sq' }), env })).status, 503); // no key yet
  let sent = null;
  const fake = async (url, init) => { sent = { url, init, body: JSON.parse(init.body) }; return new Response(JSON.stringify({ quotes: [{ fulfillmentCountry: 'IN', shipmentMethods: [{ name: 'Express', price: 400, minDeliveryDays: 2, maxDeliveryDays: 3 }, { name: 'Standard', price: 150, minDeliveryDays: 4, maxDeliveryDays: 7 }], products: [{ price: 899.5, currency: 'INR' }] }] }), { status: 200 }); };
  const q = await gelatoQuote({ GELATO_API_KEY: 'k' }, { product: 'sq', pages: 32, postCode: '560001' }, fake);
  assert.equal(sent.url, 'https://order.gelatoapis.com/v4/orders:quote'); assert.equal(sent.init.headers['x-api-key'], 'k');
  assert.equal(sent.body.products[0].pageCount, gelatoPageCount(32)); assert.equal(sent.body.recipient.country, 'IN'); assert.equal(sent.body.currency, 'INR');
  assert.deepEqual([q.productPrice, q.shipping, q.total, q.printedIn, q.delivery.name], [899.5, 150, 1049.5, 'IN', 'Standard']);
  await assert.rejects(gelatoQuote({ GELATO_API_KEY: 'k' }, { product: 'cal' }, fake), /GELATO_PRODUCTS/);
  const q2 = await gelatoQuote({ GELATO_API_KEY: 'k', GELATO_PRODUCTS: '{"cal":"calendars_x"}' }, { product: 'cal' }, fake);
  assert.equal(sent.body.products[0].productUid, 'calendars_x'); assert.equal(sent.body.products[0].pageCount, undefined); assert.equal(q2.total, 1049.5);
  const cfg = await (await config.onRequestGet({ env: { GELATO_API_KEY: 'k' } })).json(); assert.equal(cfg.printOrders, false);
});

import * as moments from '../functions/api/ai/moments.js';
test('event AI moments: tester path, answer cleaned, bad input refused, failed call spends nothing', async () => {
  const env = { ...baseEnv(), COMFY_API_KEY: 'k', AI_TEST_CODE: 'letmein' };
  let sent = null;
  mockFetch((url, init) => { sent = { url, body: JSON.parse(init.body) }; return Response.json({ content: [{ type: 'text', text: 'Here: [{"id":"a1","mo":"pheras","em":5,"keep":2,"flaw":"eyes_closed","cap":"Seven <b>vows</b>"},{"id":"zz","mo":"x"},{"id":"b2","mo":"made_up","em":1,"keep":1,"flaw":"weird","cap":"x"}]' }] }); });
  const mk = b => new Request('https://x.example/api/ai/moments', { method: 'POST', body: JSON.stringify(b) });
  const img = id => ({ id, b64: 'AAAA' });
  assert.equal((await moments.onRequestPost({ request: mk({ task: 'moments', type: 'wedding', images: [img('a1')] }), env })).status, 401); // no plan, no code
  assert.equal((await moments.onRequestPost({ request: mk({ task: 'moments', code: 'letmein', images: Array.from({ length: 21 }, (_, i) => img('p' + i)) }), env })).status, 400);
  assert.equal((await moments.onRequestPost({ request: mk({ task: 'moments', code: 'letmein', images: [{ id: '../x', b64: 'A' }] }), env })).status, 400);
  assert.equal((await moments.onRequestPost({ request: mk({ task: 'nope', code: 'letmein' }), env })).status, 400);
  const r = await moments.onRequestPost({ request: mk({ task: 'moments', type: 'wedding', code: 'letmein', images: [img('a1'), img('b2')] }), env });
  assert.equal(r.status, 200); const j = await r.json();
  assert.match(sent.url, /\/v2\/models\/anthropic\/claude-haiku/);
  assert.equal(sent.body.messages[0].content.filter(c => c.type === 'image').length, 2);
  assert.deepEqual(j.photos, [{ id: 'a1', mo: 'pheras', em: 3, keep: 2, flaw: 'eyes_closed', cap: 'Seven b vows /b' }, { id: 'b2', mo: 'other', em: 1, keep: 1, flaw: 'none', cap: 'x' }]);
  assert.equal(j.from, 'tester');
  // story: one line per chapter, padded when the model gives fewer
  mockFetch(() => Response.json({ content: [{ type: 'text', text: '{"title":"Priya and Rahul","sub":"Two families, one day","chapters":["Turmeric and laughter"],"end":"With love"}' }] }));
  const s = await (await moments.onRequestPost({ request: mk({ task: 'story', type: 'wedding', code: 'letmein', names: 'Priya & Rahul', chapters: [{ name: 'Haldi', moments: ['Haldi'] }, { name: 'Wedding', moments: [] }] }), env })).json();
  assert.equal(s.title, 'Priya and Rahul'); assert.deepEqual(s.chapters, ['Turmeric and laughter', '']); assert.equal(s.end, 'With love');
  // an unreadable answer is an error, not a charge
  mockFetch(() => Response.json({ content: [{ type: 'text', text: 'Sorry, I cannot help.' }] }));
  assert.equal((await moments.onRequestPost({ request: mk({ task: 'moments', code: 'letmein', images: [img('a1')] }), env })).status, 502);
  // the photo-edit endpoint does not accept these ops
  const f = new FormData(); f.set('code', 'letmein'); f.set('op', 'moments'); f.set('image', new File([new Uint8Array(10)], 'i.jpg'));
  assert.equal((await ai.onRequestPost({ request: new Request('https://x.example/api/ai/edit', { method: 'POST', body: f }), env })).status, 400);
});
test('wedding portrait styles are offered by the AI styles endpoint', () => {
  assert.ok(ai.AI_STYLES.oilportrait && ai.AI_STYLES.miniature);
});
test('wedding pack: 120 credits plus 30 days of Premium; a running subscription is left alone', async () => {
  const { applyCheckout } = await import('../functions/api/verify.js');
  const { PLANS, status, getRecord, putRecord } = await import('../functions/_lib/util.js');
  const env = baseEnv(), now = Date.UTC(2026, 11, 17);
  assert.equal(PLANS.wedding.credits, 120); assert.equal(PLANS.wedding.usd, 2499); assert.equal(INR.wedding, 149900);
  let rec = await applyCheckout(env, 'c1', { id: 's1', metadata: { plan: 'wedding' } }, now), st = status(rec, now + 1);
  assert.equal(st.extra, 120); assert.equal(st.premium, true); assert.equal(rec.until, now + 30 * 864e5); assert.equal(st.plan, 'wedding');
  assert.equal(status(rec, now + 31 * 864e5).premium, false); assert.equal(status(rec, now + 31 * 864e5).extra, 120); // credits outlive the Premium days
  rec = await applyCheckout(env, 'c1', { id: 's1', metadata: { plan: 'wedding' } }, now); assert.equal(rec.extra, 120); // same payment twice adds once
  await putRecord(env, 'c2', { tier: 'ai', plan: 'ai', status: 'active', credits: 60, until: null });
  rec = await applyCheckout(env, 'c2', { id: 's2', metadata: { plan: 'wedding' } }, now); st = status(rec, now);
  assert.equal(st.ai, true); assert.equal(st.plan, 'ai'); assert.equal(st.extra, 120);
  const c = await (await config.onRequestGet({ env: { ...env, STRIPE_SECRET_KEY: 'sk' } })).json(); assert.equal(c.plans.wedding, true);
});

/* ---------- free song library ---------- */
import { mp3Links, titleOf, scan, copyBatch, publicCatalog, loadCatalog, saveCatalog, SOURCES, BATCH } from '../functions/_lib/music.js';
import * as songsApi from '../functions/api/songs.js';
import * as songApi from '../functions/api/song.js';
import * as adminMusic from '../functions/api/admin/music.js';
const r2 = () => { const m = new Map(); return { m,
  get: async k => { const v = m.get(k); if (!v) return null; const bytes = typeof v.body === 'string' ? new TextEncoder().encode(v.body) : new Uint8Array(v.body); return { size: bytes.length, body: new Response(bytes).body, json: async () => JSON.parse(new TextDecoder().decode(bytes)) }; },
  put: async (k, body, o) => { m.set(k, { body: typeof body === 'string' ? body : body.slice(0), o }); } }; };
const MP3 = () => new Uint8Array([0x49, 0x44, 0x33, 3, 0, 0, 1, 2, 3, 4]).buffer;
const BASE = SOURCES.freepd.base;
const fakeSource = url => {
  if (url === BASE + 'upbeat/') return new Response('<a href="../">up</a><a href="Happy%20Whistling.mp3">x</a><a href="/pub/stuff/music/freepd/upbeat/Big_Sunny_Day.mp3">y</a><a href="https://evil.example/x.mp3">z</a><a href="Bad.mp3">b</a>', { headers: { 'content-type': 'text/html' } });
  if (url === BASE + 'chill/') return new Response('<a href="Lazy%20Afternoon.mp3">x</a><a href="Happy%20Whistling.mp3">dupe</a>');
  if (url.endsWith('/Bad.mp3')) return new Response('<html>not found</html>');
  if (url.endsWith('.mp3')) return new Response(MP3(), { headers: { 'content-type': 'audio/mpeg' } });
  return new Response('nope', { status: 404 });
};
test('song library: directory links, titles', () => {
  const l = mp3Links('<a href="A%20B.mp3">a</a><a href=\'sub/c.mp3\'>c</a><a href="https://x.y/d.mp3">d</a><a href="A%20B.mp3">again</a>', BASE + 'chill/');
  assert.deepEqual(l, ['A%20B.mp3']);
  assert.equal(titleOf('Big_Sunny_Day.mp3'), 'Big Sunny Day');
});
test('song library: scan, copy into R2, skip non-MP3s, public list', async () => {
  const env = { TRIPS: r2() }, cat = await loadCatalog(env);
  const s = await scan(env, cat, fakeSource);
  assert.deepEqual(s.pending.map(p => p.id).sort(), ['fp-bad', 'fp-big-sunny-day', 'fp-happy-whistling', 'fp-lazy-afternoon']);
  assert.ok(s.errors.length > 0); // the other folders 404 in this fake
  cat.pending = s.pending;
  const r = await copyBatch(env, cat, fakeSource);
  assert.equal(r.done.length, 3); assert.equal(r.failed[0].id, 'fp-bad'); assert.equal(cat.pending.length, 0);
  assert.ok(env.TRIPS.m.has('music/fp-happy-whistling.mp3'));
  cat.hidden = ['fp-lazy-afternoon'];
  const pub = publicCatalog(cat);
  assert.deepEqual(pub.tracks.map(t => t.id), ['fp-big-sunny-day', 'fp-happy-whistling']);
  assert.deepEqual(pub.moods, ['Happy']); assert.equal(pub.sources.freepd.credit, false);
  assert.ok(BATCH >= 1);
});
test('song library: API serves the list and MP3s, admin fills it step by step', async () => {
  const env = { TRIPS: r2(), ADMIN_TOKEN: 'admin-token-123456' }, auth = { authorization: 'Bearer admin-token-123456' };
  assert.equal((await (await songsApi.onRequestGet({ env: {} })).json()).setup, false);
  assert.equal((await adminMusic.onRequestPost({ request: post('/api/admin/music', { step: true }), env })).status, 401);
  const realFetch = globalThis.fetch; globalThis.fetch = async url => fakeSource(String(url));
  try {
    let j = await (await adminMusic.onRequestPost({ request: post('/api/admin/music', { step: true }, auth), env })).json();
    assert.equal(j.found, 4); assert.equal(j.left, 4); assert.equal(j.count, 0);
    j = await (await adminMusic.onRequestPost({ request: post('/api/admin/music', { step: true }, auth), env })).json();
    assert.equal(j.left, 0); assert.equal(j.count, 3); assert.equal(j.failed.length, 1);
    j = await (await adminMusic.onRequestPost({ request: post('/api/admin/music', { hide: ['fp-bad-id-$$', 'fp-lazy-afternoon'] }, auth), env })).json();
    assert.deepEqual(j.hidden, ['fp-lazy-afternoon']);
  } finally { globalThis.fetch = realFetch; }
  const list = await (await songsApi.onRequestGet({ env })).json();
  assert.equal(list.tracks.length, 2);
  const one = await songApi.onRequestGet({ request: new Request('https://t.example/api/song?id=fp-happy-whistling'), env });
  assert.equal(one.status, 200); assert.equal(one.headers.get('content-type'), 'audio/mpeg'); assert.equal((await one.arrayBuffer()).byteLength, 10);
  assert.equal((await songApi.onRequestGet({ request: new Request('https://t.example/api/song?id=../../t/x'), env })).status, 400);
  assert.equal((await songApi.onRequestGet({ request: new Request('https://t.example/api/song?id=fp-nope'), env })).status, 404);
});

// --- Send feedback + /contact form (stored in the USAGE Durable Object, shown on /admin) ---
import * as feedbackApi from '../functions/api/feedback.js';
import * as adminFeedback from '../functions/api/admin/feedback.js';
import { parseFeedback, feedbackEmail, FEEDBACK } from '../functions/_lib/feedback.js';
const fbReq = (body, ip = '1.2.3.4') => new Request('https://x.example/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json', 'cf-connecting-ip': ip }, body: JSON.stringify(body) });

test('feedback: checks input, saves, limits per IP, owner lists/marks/deletes, emails owner with reply-to', async () => {
  assert.match(parseFeedback({}).error, /rating/);
  assert.match(parseFeedback({ rating: 9 }).error, /1 to 5/);
  assert.match(parseFeedback({ text: 'hi there', email: 'nope' }).error, /email/);
  assert.equal(parseFeedback({ rating: 4, kind: 'weird', text: 'x'.repeat(5000) }).text.length, FEEDBACK.maxText);
  assert.equal(parseFeedback({ rating: 4, kind: 'weird' }).kind, 'other');
  const mails = []; mockFetch((url, init) => { mails.push(JSON.parse(init.body)); return jres({ id: 'm1' }); });
  const env = { USAGE: fakeUsageNS(), ADMIN_TOKEN: 'owner-secret-123', ADMIN_EMAIL: 'owner@example.com', RESEND_API_KEY: 're_x' };
  const r = await feedbackApi.onRequestPost({ request: fbReq({ rating: 5, kind: 'love', text: 'Reels are great', email: 'Friend@Example.com', page: 'done:reel', lang: 'hi', phone: true }), env });
  assert.equal(r.status, 200);
  assert.equal(mails.length, 1); assert.equal(mails[0].reply_to, 'friend@example.com'); assert.deepEqual(mails[0].to, ['owner@example.com']); assert.match(mails[0].subject, /★★★★★/);
  assert.equal((await feedbackApi.onRequestPost({ request: fbReq({ text: 'spam', website: 'http://x' }), env })).status, 200); // bot field: dropped quietly
  assert.equal((await feedbackApi.onRequestPost({ request: fbReq({}), env })).status, 400);
  for (let i = 1; i < FEEDBACK.perIpDay; i++) assert.equal((await feedbackApi.onRequestPost({ request: fbReq({ rating: 3 }), env })).status, 200);
  assert.equal((await feedbackApi.onRequestPost({ request: fbReq({ rating: 3 }), env })).status, 429); // 9th from one IP today
  assert.equal((await feedbackApi.onRequestPost({ request: fbReq({ rating: 1, kind: 'bug', text: 'export failed' }, '5.6.7.8'), env })).status, 200);
  assert.equal((await adminFeedback.onRequestGet({ request: admin('feedback', 'wrong-token-xyz'), env })).status, 401);
  const l = await (await adminFeedback.onRequestGet({ request: admin('feedback', 'owner-secret-123'), env })).json();
  assert.equal(l.total, FEEDBACK.perIpDay + 1); assert.equal(l.today, l.total); assert.equal(l.open, l.total); assert.equal(l.stars[5], 1); assert.equal(l.stars[1], 1); assert.equal(l.emailOn, true);
  assert.equal(l.items[0].text, 'export failed'); assert.equal(l.items.at(-1).email, 'friend@example.com'); assert.equal(l.items.at(-1).lang, 'hi');
  const id = l.items[0].id;
  await adminFeedback.onRequestPost({ request: admin('feedback', 'owner-secret-123', { id, done: true }), env });
  await adminFeedback.onRequestPost({ request: admin('feedback', 'owner-secret-123', { id: l.items[1].id, remove: true }), env });
  const l2 = await (await adminFeedback.onRequestGet({ request: admin('feedback', 'owner-secret-123'), env })).json();
  assert.equal(l2.total, l.total - 1); assert.equal(l2.open, l.total - 2); assert.equal(l2.items[0].done, 1);
  // no USAGE binding: a friendly 503 (the page then offers the email address)
  assert.equal((await feedbackApi.onRequestPost({ request: fbReq({ rating: 4 }), env: {} })).status, 503);
  assert.match(feedbackEmail({ rating: null, kind: 'contact', text: 'Hello', email: null }).text, /no email given/);
});

test('worker routes /api/feedback and /api/admin/feedback', async () => {
  const env = { USAGE: fakeUsageNS(), ADMIN_TOKEN: 'owner-secret-123', ASSETS: { fetch: () => new Response('') } };
  const r = await worker.fetch(fbReq({ rating: 4 }), env, { waitUntil: () => { } });
  assert.equal(r.status, 200);
  const l = await (await worker.fetch(admin('feedback', 'owner-secret-123'), env, { waitUntil: () => { } })).json();
  assert.equal(l.total, 1);
});

// --- Wedding guest wall (a Friends trip with a short link, guest-only uploads, family approval and a hall screen) ---
test('guest wall: short link, guests join by name and only add, family approves, hall screen and album show approved only', async () => {
  const env = tripEnv();
  assert.equal((await tPost(env, { action: 'wallCreate', names: '  ' })).status, 400);
  const c = (await tPost(env, { action: 'wallCreate', names: 'Priya & Rahul', start: '2027-02-12', end: '2027-02-14', place: 'Hyderabad' })).j;
  assert.equal(c.slug, 'priya-rahul'); assert.match(c.skey, /^[0-9a-f]{36}$/); assert.equal(c.trip.wall.slug, 'priya-rahul'); assert.equal(c.trip.title, 'Priya & Rahul · Wedding');
  assert.ok(c.trip.expires - Date.now() > 59 * 864e5, 'kept two months');
  const c2 = (await tPost(env, { action: 'wallCreate', names: 'Priya & Rahul' })).j; assert.equal(c2.slug, 'priya-rahul-2', 'same names get their own link');
  const fam = { trip: c.id, key: c.key, member: c.member, token: c.token };
  const pk = (await tPost(env, { action: 'wallPeek', slug: 'Priya-Rahul' })).j; assert.equal(pk.wall.names, 'Priya & Rahul'); assert.equal(pk.wall.place, 'Hyderabad'); assert.equal(pk.wall.album, null);
  assert.equal((await tPost(env, { action: 'wallPeek', slug: 'nobody-here' })).status, 404);
  // many guests on one venue Wi-Fi can join (Friends trips allow 40 joins per network a day)
  for (let i = 0; i < 45; i++) assert.equal((await tPost(env, { action: 'wallJoin', slug: 'priya-rahul', nick: 'Guest ' + i }, '9.9.9.9')).status, 200);
  const g = (await tPost(env, { action: 'wallJoin', slug: 'priya-rahul', nick: 'Ravi uncle' }, '9.9.9.9')).j; assert.equal(g.trip, c.id);
  const guest = { trip: g.trip, member: g.member, token: g.token };
  // a guest uploads with no trip key, just their token; it waits for the family
  const u1 = await tUp(env, { ...guest, key: '' }); assert.equal(u1.status, 200);
  const u2 = await tUp(env, { ...guest, key: '' }); assert.equal(u2.status, 200);
  assert.equal((await tUp(env, { ...guest, key: '', token: 'x' })).status, 404);
  assert.equal((await tPost(env, { action: 'wallWish', ...guest, text: 'Congrats bhai! 🎉 <script>' })).j.wish, 'Congrats bhai! 🎉 script');
  let mine = (await tPost(env, { action: 'wallMine', ...guest })).j; assert.equal(mine.sent, 2); assert.equal(mine.shown, 0); assert.equal(mine.nick, 'Ravi uncle');
  // guests can't list the wall or download other people's photos, even with a guessed key
  assert.equal((await tPost(env, { action: 'list', ...guest, key: 'f'.repeat(36) })).status, 403);
  assert.equal((await tPost(env, { action: 'metas', ...guest, key: 'f'.repeat(36) })).status, 403);
  // nothing on the hall screen until the family approves
  let sc = (await tPost(env, { action: 'wallScreen', trip: c.id, skey: c.skey })).j; assert.equal(sc.items.length, 0); assert.equal(sc.total, 2); assert.equal(sc.wishes.length, 0);
  assert.equal((await tPost(env, { action: 'wallScreen', trip: c.id, skey: '0'.repeat(36) })).status, 404);
  const scr = (i, k = c.skey) => tripFile.onRequestGet({ request: new Request(`https://x.example/api/trip/file?t=${c.id}&w=${k}&i=${i}&p=thumb`), env });
  assert.equal((await scr(u1.j.item)).status, 404);
  // the family's list shows what waits, with the wish
  let l = (await tPost(env, { action: 'list', ...fam })).j; assert.equal(l.items.filter(i => i.wall === null).length, 2); assert.equal(l.members.find(m => m.id === g.member).wish, 'Congrats bhai! 🎉 script');
  assert.equal((await tPost(env, { action: 'wallMod', ...guest, key: c.key, items: [u1.j.item], state: 'show' })).status, 403, 'a guest with the key still is not the family');
  l = (await tPost(env, { action: 'wallMod', ...fam, items: [u1.j.item], wishes: [g.member], state: 'show' })).j; assert.equal(l.items.find(i => i.id === u1.j.item).wall, 'show');
  await tPost(env, { action: 'wallMod', ...fam, items: [u2.j.item], state: 'hide' });
  sc = (await tPost(env, { action: 'wallScreen', trip: c.id, skey: c.skey })).j;
  assert.deepEqual(sc.items.map(i => [i.id, i.by, i.wish]), [[u1.j.item, 'Ravi uncle', 'Congrats bhai! 🎉 script']]); assert.equal(sc.wishes.length, 1);
  assert.equal((await scr(u1.j.item)).status, 200); assert.equal((await scr(u2.j.item)).status, 404);
  mine = (await tPost(env, { action: 'wallMine', ...guest })).j; assert.equal(mine.shown, 1);
  // auto-approve: new arrivals go straight up
  await tPost(env, { action: 'wallSet', ...fam, auto: true });
  const u3 = await tUp(env, { ...guest, key: '' }); sc = (await tPost(env, { action: 'wallScreen', trip: c.id, skey: c.skey })).j; assert.equal(sc.items[0].id, u3.j.item);
  // a new screen link turns the old one off
  const ns = (await tPost(env, { action: 'wallSet', ...fam, newScreen: true })).j; assert.match(ns.skey, /^[0-9a-f]{36}$/);
  assert.equal((await tPost(env, { action: 'wallScreen', trip: c.id, skey: c.skey })).status, 404); assert.equal((await tPost(env, { action: 'wallScreen', trip: c.id, skey: ns.skey })).status, 200);
  // the family shares the album: guests see its link on their page, and it holds approved photos and wishes only
  const al = (await tPost(env, { action: 'album', ...fam, on: true })).j; assert.match(al.akey, /^[0-9a-f]{36}$/);
  mine = (await tPost(env, { action: 'wallMine', ...guest })).j; assert.equal(mine.wall.album, al.akey); assert.equal(mine.wall.trip, c.id);
  const av = (await tPost(env, { action: 'albumView', trip: c.id, akey: al.akey })).j; assert.deepEqual(av.items.map(i => i.id).sort(), [u1.j.item, u3.j.item].sort()); assert.equal(av.wishes[0].by, 'Ravi uncle'); assert.equal(av.trip.wall, true);
  const alf = i => tripFile.onRequestGet({ request: new Request(`https://x.example/api/trip/file?t=${c.id}&a=${al.akey}&i=${i}&p=thumb`), env });
  assert.equal((await alf(u1.j.item)).status, 200); assert.equal((await alf(u2.j.item)).status, 404);
  await tPost(env, { action: 'album', ...fam, on: false }); assert.equal((await tPost(env, { action: 'wallMine', ...guest })).j.wall.album, null);
  // a guest can take back their own photo
  assert.equal((await tPost(env, { action: 'remove', ...guest, key: 'f'.repeat(36), item: u3.j.item })).status, 200);
  assert.equal((await tPost(env, { action: 'remove', ...guest, key: 'f'.repeat(36), item: u2.j.item })).status, 200);
  assert.equal((await tPost(env, { action: 'wallMine', ...guest })).j.sent, 1);
});
test('guest wall: free walls take 100 photos; a wedding pack unlocks one wall to 2,000', async () => {
  const env = { ...tripEnv(), TOKEN_SECRET: 'tok_secret', ENTITLEMENTS: kv() };
  const c = (await tPost(env, { action: 'wallCreate', names: 'Asha & Dev' })).j, fam = { trip: c.id, key: c.key, member: c.member, token: c.token };
  assert.equal(c.trip.wall.paid, false); assert.equal(c.trip.wall.max, 100);
  for (let i = 0; i < 100; i++) assert.equal((await tUp(env, fam)).status, 200);
  const full = await tUp(env, fam); assert.equal(full.status, 409); assert.match(full.j.error, /100 free photos/);
  // no pack, someone else's plan, then a wedding pack
  assert.equal((await tPost(env, { action: 'wallUnlock', ...fam, ent: 'nope' })).status, 402);
  env.ENTITLEMENTS.m.set('cust:c_month', JSON.stringify({ plan: 'month', status: 'active' }));
  assert.equal((await tPost(env, { action: 'wallUnlock', ...fam, ent: await signToken('tok_secret', { cid: 'c_month' }) })).status, 402);
  env.ENTITLEMENTS.m.set('cust:c_wed', JSON.stringify({ plan: 'wedding', tier: 'ai', status: 'active', credits: 120 }));
  const ent = await signToken('tok_secret', { cid: 'c_wed' });
  const u = (await tPost(env, { action: 'wallUnlock', ...fam, ent })); assert.equal(u.status, 200); assert.equal(u.j.trip.wall.paid, true); assert.equal(u.j.trip.wall.max, 2000);
  assert.equal((await tUp(env, fam)).status, 200);
  assert.equal(JSON.parse(env.ENTITLEMENTS.m.get('cust:c_wed')).wallTrip, c.id);
  assert.equal((await tPost(env, { action: 'wallUnlock', ...fam, ent })).status, 200, 'unlocking the same wall again is fine');
  const c2 = (await tPost(env, { action: 'wallCreate', names: 'Other couple' })).j;
  assert.equal((await tPost(env, { action: 'wallUnlock', trip: c2.id, key: c2.key, member: c2.member, token: c2.token, ent })).status, 409, 'one pack, one wall');
});
test('guest wall: family helpers join with the helper link and approve; guests and removed helpers cannot', async () => {
  const env = tripEnv();
  const c = (await tPost(env, { action: 'wallCreate', names: 'Meera & Arjun' })).j, fam = { trip: c.id, key: c.key, member: c.member, token: c.token };
  assert.equal(c.trip.wall.skey, c.skey, 'the family can share the screen link with helpers');
  const g = (await tPost(env, { action: 'wallJoin', slug: c.slug, nick: 'Guest' })).j; const up = await tUp(env, { trip: g.trip, key: '', member: g.member, token: g.token });
  const hj = (await tPost(env, { action: 'join', trip: c.id, key: c.key, nick: 'Kiran' })).j, helper = { trip: c.id, key: c.key, member: hj.member, token: hj.token };
  assert.equal(hj.members.find(m => m.id === hj.member).helper, true); assert.equal(hj.members.find(m => m.id === g.member).helper, undefined);
  assert.equal(hj.trip.wall.skey, c.skey);
  assert.equal((await tPost(env, { action: 'wallMod', ...helper, items: [up.j.item], state: 'show' })).status, 200);
  assert.equal((await tPost(env, { action: 'album', ...helper, on: true })).status, 200);
  assert.equal((await tPost(env, { action: 'drop', ...helper })).status, 403, 'only the family phone deletes the wall');
  assert.equal((await tPost(env, { action: 'wallMod', ...g, key: c.key, items: [up.j.item], state: 'hide' })).status, 403, 'a guest is never a helper');
  await tPost(env, { action: 'kick', ...fam, who: hj.member });
  assert.equal((await tPost(env, { action: 'wallMod', ...helper, items: [up.j.item], state: 'hide' })).status, 403, 'a removed helper loses access');
});
test('guest wall: a photo the guest’s phone flags (blurry, dark, burst copy) stays off the wall even with auto-approve', async () => {
  const env = tripEnv(); const c = (await tPost(env, { action: 'wallCreate', names: 'Ria & Sam', auto: true })).j;
  const g = (await tPost(env, { action: 'wallJoin', slug: c.slug, nick: 'G' })).j;
  const up = async flag => { const f = new FormData(); for (const [k, v] of Object.entries({ trip: g.trip, member: g.member, token: g.token, kind: 'photo', w: 10, h: 10, ...(flag ? { flag } : {}) })) f.set(k, String(v)); f.set('file', new File([new Uint8Array(10)], 'f', { type: 'image/jpeg' })); f.set('thumb', new File([new Uint8Array(5)], 't.jpg', { type: 'image/jpeg' })); return (await (await tripUpload.onRequestPost({ request: new Request('https://x/api/trip/upload', { method: 'POST', body: f }), env })).json()).item; };
  const good = await up(), blur = await up('blur'), odd = await up('nonsense');
  const l = (await tPost(env, { action: 'list', trip: c.id, key: c.key, member: c.member, token: c.token })).j, by = id => l.items.find(i => i.id === id);
  assert.deepEqual([by(good).wall, by(blur).wall, by(blur).flag, by(odd).wall, by(odd).flag], ['show', 'hide', 'blur', 'show', null]);
});

// --- one price list per visitor: rupees in India, US dollars elsewhere, never both (Dec 19) ---
import { PRICE_USD as WORKER_USD, localPrices, isAbroad, visitorCountry, countryMeta } from '../worker/prices.js';
test('prices: the app and the Worker use the same dollar prices', () => {
  const src = readFileSync(new URL('../src/edit-ui.js', import.meta.url), 'utf8');
  const app = Function('return ' + src.match(/const PRICE_USD = (\{[^}]*\})/)[1])();
  assert.deepEqual(app, WORKER_USD);
});
test('prices: guide pages show only the visitor\'s currency', async () => {
  for (const f of ['trip-reel-maker', 'creators']) {
    const html = readFileSync(new URL(`../public/${f}.html`, import.meta.url), 'utf8');
    assert.ok(!/\$\d/.test(html) && !/elsewhere|outside India|in India;/.test(html), f + ' as written has rupees only');
    const us = localPrices(html, 'US'); assert.ok(!us.includes('₹'), f + ' abroad has no rupees'); assert.match(us, /\$3\.99 a month/);
    assert.equal(localPrices(html, 'IN'), html); assert.equal(localPrices(html, 'XX'), html); assert.equal(localPrices(html, ''), html);
  }
  assert.equal(localPrices('₹1,499 · ₹49 · ₹99 · ₹799 · ₹4,900', 'GB'), '$24.99 · $4.99 · $3.99 · $29.99 · ₹4,900');
  assert.ok(isAbroad('US') && !isAbroad('IN') && !isAbroad('T1') && !isAbroad(''));
  assert.equal(visitorCountry(new Request('https://x.example/', { headers: { 'cf-ipcountry': 'de' } })), 'DE');
  assert.equal(countryMeta('US'), '<meta name="tripedit-country" content="US">'); assert.equal(countryMeta('<x'), '');
  const page = '<html><head></head><body><p>Premium (₹99 a month or ₹49 for one trip)</p></body></html>';
  const env = { ASSETS: { fetch: async () => new Response(page, { headers: { 'content-type': 'text/html', 'content-length': '99' } }) } };
  const us = await worker.fetch(new Request('https://x.example/creators', { headers: { 'cf-ipcountry': 'US' } }), env, {});
  assert.match(await us.text(), /\$3\.99 a month or \$4\.99 for one trip/); assert.equal(us.headers.get('cache-control'), 'private, no-cache');
  const ind = await worker.fetch(new Request('https://x.example/creators', { headers: { 'cf-ipcountry': 'IN' } }), env, {});
  assert.match(await ind.text(), /₹99 a month or ₹49 for one trip/);
  const bot = await worker.fetch(new Request('https://x.example/trip-reel-maker', { headers: { 'cf-ipcountry': 'US', 'user-agent': 'WhatsApp/2.23' } }), env, {});
  assert.ok(!(await bot.text()).includes('₹'));
});

// --- 2026 Wrapped + remix links: counts on /admin, link previews for /r/<template> ---
import * as buzzApi from '../functions/api/buzz.js';
import * as adminBuzz from '../functions/api/admin/buzz.js';
import { sharedPath, remixMeta, joinPreview } from '../worker/index.js';
test('buzz: counts Wrapped and remix-link events, rejects unknown ones, owner sees totals and top templates', async () => {
  const env = { USAGE: fakeUsageNS(), ADMIN_TOKEN: 'owner-secret-123' };
  const send = b => buzzApi.onRequestPost({ request: new Request('https://x.example/api/buzz', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(b) }), env });
  assert.equal((await send({ ev: 'hack', id: 'x' })).status, 400);
  for (const b of [{ ev: 'wrapped:made' }, { ev: 'wrapped:made' }, { ev: 'wrapped:shared' }, { ev: 'remix:link', id: 'beat-drop' }, { ev: 'remix:open', id: 'beat-drop' }, { ev: 'remix:open', id: 'beat-drop' },
    { ev: 'remix:done', id: 'beat-drop' }, { ev: 'remix:open', id: 'wrapped' }, { ev: 'remix:open', id: 'BAD id<script>' }]) assert.equal((await send(b)).status, 200);
  assert.equal((await adminBuzz.onRequestGet({ request: admin('buzz', 'wrong-token-xyz'), env })).status, 401);
  const s = await (await adminBuzz.onRequestGet({ request: admin('buzz', 'owner-secret-123'), env })).json();
  assert.equal(s.totals['wrapped:made'].all, 2); assert.equal(s.totals['wrapped:shared'].today, 1); assert.equal(s.totals['remix:open'].week, 4);
  assert.deepEqual(s.top[0], { id: 'beat-drop', opens: 2, done: 1, links: 1 });
  assert.ok(!s.top.some(t => /script/i.test(t.id)), 'a bad template id is not stored');
  assert.equal((await buzzApi.onRequestPost({ request: new Request('https://x.example/api/buzz', { method: 'POST', body: '{"ev":"wrapped:made"}' }), env: {} })).status, 200); // no USAGE: quiet
});
test('remix links: /r/<template> is a shared page with the template in its preview', () => {
  assert.equal(sharedPath('/r/beat-drop'), '/r'); assert.equal(sharedPath('/r/wrapped'), '/r'); assert.equal(sharedPath('/r'), null); assert.equal(sharedPath('/r/Bad_Id'), null); assert.equal(sharedPath('/r/a/b'), null);
  assert.match(remixMeta('/r/beat-drop')[0], /Wait for the drop: make this reel with your photos/);
  assert.match(remixMeta('/r/wrapped')[0], /Wrapped/);
  assert.match(remixMeta('/r/nope-not-a-template')[0], /Make this reel with your photos/);
  const html = '<html><head><title>TripEdit</title><meta property="og:title" content="TripEdit"><meta property="og:description" content="d"><meta property="og:url" content="https://mytripedit.com/"></head>';
  assert.match(joinPreview(html, 'https://mytripedit.com', '/r', '/r/beat-drop'), /og:title" content="💥 Wait for the drop/);
});
