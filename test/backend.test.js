import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hmacHex, signToken, readToken, verifyStripeSignature } from '../functions/_lib/util.js';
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
  // restore costs 8 credits and goes to conservative upscale
  const f2 = new FormData(); f2.set('token', aiTok); f2.set('op', 'restore'); f2.set('image', new File([new Uint8Array(100)], 'i.jpg', { type: 'image/jpeg' }));
  const r2 = await ai.onRequestPost({ request: new Request('https://tripedit.example/api/ai/edit', { method: 'POST', body: f2 }), env });
  assert.equal(r2.headers.get('x-credits-left'), '51'); assert.match(String(seen.url), /upscale\/conservative$/);
  // expand sends the margins to outpaint; replace without a prompt is refused before calling the provider
  const f3 = new FormData(); f3.set('token', aiTok); f3.set('op', 'expand'); f3.set('left', '200'); f3.set('down', '5000'); f3.set('image', new File([new Uint8Array(100)], 'i.jpg', { type: 'image/jpeg' }));
  await ai.onRequestPost({ request: new Request('https://tripedit.example/api/ai/edit', { method: 'POST', body: f3 }), env });
  assert.match(String(seen.url), /edit\/outpaint$/); assert.equal(seen.init.body.get('left'), '200'); assert.equal(seen.init.body.get('down'), '2000');
  const f4 = new FormData(); f4.set('token', aiTok); f4.set('op', 'replace'); f4.set('image', new File([new Uint8Array(100)], 'i.jpg', { type: 'image/jpeg' }));
  assert.equal((await ai.onRequestPost({ request: new Request('https://tripedit.example/api/ai/edit', { method: 'POST', body: f4 }), env })).status, 400);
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
