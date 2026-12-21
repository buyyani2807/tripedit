// Local stand-in for Cloudflare Pages: serves public/ and runs functions/ with an in-memory KV and a fake Stripe.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const routes = { 'config': await import('../functions/api/config.js'), 'checkout': await import('../functions/api/checkout.js'), 'verify': await import('../functions/api/verify.js'), 'entitlement': await import('../functions/api/entitlement.js'), 'portal': await import('../functions/api/portal.js'), 'ai/edit': await import('../functions/api/ai/edit.js'), 'ai/video': await import('../functions/api/ai/video.js'), 'ai/moments': await import('../functions/api/ai/moments.js'), 'trends': await import('../functions/api/trends.js'), 'ref': await import('../functions/api/ref.js'), 'account': await import('../functions/api/account.js'),
  'admin/usage': await import('../functions/api/admin/usage.js'), 'admin/accounts': await import('../functions/api/admin/accounts.js'), 'admin/invites': await import('../functions/api/admin/invites.js'), 'admin/buzz': await import('../functions/api/admin/buzz.js'), 'buzz': await import('../functions/api/buzz.js'), 'feedback': await import('../functions/api/feedback.js'), 'admin/feedback': await import('../functions/api/admin/feedback.js') };
import { ADMIN_HTML } from '../worker/admin-page.js';
// invite rewards: the Referrals Durable Object on node:sqlite
import { DatabaseSync } from 'node:sqlite'; import { Referrals } from '../functions/_lib/referrals.js';
const refDb = new DatabaseSync(':memory:'), refObj = new Referrals({ storage: { sql: { exec: (q, ...b) => { const st = refDb.prepare(q); return /^\s*SELECT/i.test(q) ? st.all(...b) : (st.run(...b), []); } } } });
// AI spending cap + AI video jobs: the UsageMeter Durable Object on node:sqlite
import { UsageMeter } from '../functions/_lib/usage.js';
const useDb = new DatabaseSync(':memory:'), useObj = new UsageMeter({ storage: { sql: { exec: (q, ...b) => { const st = useDb.prepare(q); return /^\s*SELECT/i.test(q) ? st.all(...b) : (st.run(...b), []); } } } });
const USAGE = { idFromName: n => n, get: () => ({ fetch: (u, init) => useObj.fetch(new Request(u, init)) }) };
// accounts: the Accounts Durable Object on node:sqlite; sign-in emails are caught (GET /__mail), Google ID tokens are minted
// with a local key (GET /__gtoken?sub=&email=) and its public half is served as Google's keys
import { Accounts } from '../functions/_lib/accounts.js';
const accDb = new DatabaseSync(':memory:'), accObj = new Accounts({ storage: { sql: { exec: (q, ...b) => { const st = accDb.prepare(q); return /^\s*SELECT/i.test(q) ? st.all(...b) : (st.run(...b), []); } } } });
const ACCOUNTS = { idFromName: n => n, get: () => ({ fetch: (u, init) => accObj.fetch(new Request(u, init)) }) };
const gKey = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const gJwk = { ...(await crypto.subtle.exportKey('jwk', gKey.publicKey)), kid: 'mock', alg: 'RS256', use: 'sig' };
const b64u = s => Buffer.from(s).toString('base64url');
async function gToken(sub, email) {
  const h = b64u(JSON.stringify({ alg: 'RS256', kid: 'mock', typ: 'JWT' })), p = b64u(JSON.stringify({ iss: 'https://accounts.google.com', aud: 'mock-client.apps.googleusercontent.com', sub, email, email_verified: true, exp: Math.floor(Date.now() / 1000) + 3600 }));
  return `${h}.${p}.${Buffer.from(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', gKey.privateKey, new TextEncoder().encode(h + '.' + p))).toString('base64url')}`;
}
let lastMail = null;
const REFERRALS = { idFromName: n => n, get: () => ({ fetch: (u, init) => refObj.fetch(new Request(u, init)) }) };
const m = new Map(); const env = { ADMIN_TOKEN: 'owner-secret-123', STRIPE_SECRET_KEY: 'sk_test', TOKEN_SECRET: 'dev', STRIPE_WEBHOOK_SECRET: 'wh', ENTITLEMENTS: { get: async k => m.get(k) ?? null, put: async (k, v) => m.set(k, v) }, PRICE_PREMIUM_MONTH: 'p1', PRICE_PREMIUM_YEAR: 'p2', PRICE_PREMIUM_TRIP: 'p3', PRICE_PREMIUM_AI: 'p4', STABILITY_API_KEY: 'k', STABILITY_BASE: 'https://fake-ai.test', REFERRALS, USAGE, ACCOUNTS, GOOGLE_CLIENT_ID: 'mock-client.apps.googleusercontent.com', RESEND_API_KEY: 're_mock', RESEND_BASE: 'https://fake-resend.test', COMFY_ROUTER_BASE: 'https://fake-router.test', AI_TEST_CODE: process.env.AI_TEST_CODE || undefined };
const PORT = +process.env.PORT || 8090; const sessions = new Map(), vruns = new Map(); let n = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  url = String(url);
  if (url.startsWith('https://api.stripe.com/v1/checkout/sessions') && init?.method === 'POST') { const p = new URLSearchParams(init.body); const id = 'cs_test_' + (++n); sessions.set(id, { id, status: 'complete', payment_status: 'paid', customer: 'cus_' + n, subscription: 'sub_' + n, metadata: { plan: p.get('metadata[plan]'), ...(p.get('metadata[target]') ? { target: p.get('metadata[target]') } : {}) } }); return Response.json({ url: `http://localhost:${PORT}/?session_id=${id}` }); }
  if (url.startsWith('https://fake-ai.test/')) { if (process.env.FAKE_AI_DELAY) await new Promise(r => setTimeout(r, +process.env.FAKE_AI_DELAY)); const png = process.env.FAKE_AI_IMAGE ? fs.readFileSync(process.env.FAKE_AI_IMAGE) : fs.readFileSync('public/icons/' + fs.readdirSync('public/icons').find(f => f.endsWith('.png'))); return new Response(png, { headers: { 'content-type': 'image/png' } }); }
  // Comfy Router queue for AI video: each status read moves a clip one step (queue, working, done); FAKE_AI_VIDEO is the clip
  // Comfy Router sync call for AI avatars (Seedream): answers with a link to the picture (FAKE_AI_IMAGE, or an app icon)
  if (url.startsWith('https://fake-router.test/') && /seedream/.test(url) && !/\/requests/.test(url)) {
    if (process.env.FAKE_AI_DELAY) await new Promise(r => setTimeout(r, +process.env.FAKE_AI_DELAY));
    globalThis.lastAvatar = JSON.parse(init.body); return Response.json({ data: [{ url: 'https://fake-cdn.test/avatar.jpg' }], usage: { generated_images: 1 } });
  }
  if (url === 'https://fake-cdn.test/avatar.jpg') return new Response(process.env.FAKE_AI_IMAGE ? fs.readFileSync(process.env.FAKE_AI_IMAGE) : fs.readFileSync('public/icons/icon-512.png'), { headers: { 'content-type': process.env.FAKE_AI_IMAGE ? 'image/jpeg' : 'image/png' } });
  // Comfy Router sync call to the vision model (event moments and titles): a made-up but well-formed answer
  if (url.startsWith('https://fake-router.test/v2/models/anthropic/')) {
    const b = JSON.parse(init.body), parts = Array.isArray(b.messages[0].content) ? b.messages[0].content : [], ids = parts.filter(c => c.type === 'text' && c.text.startsWith('Photo id ')).map(c => c.text.slice(9));
    const MO = ['varmala', 'pheras', 'sindoor', 'couple_portrait', 'dance', 'stage_group', 'detail', 'emotional', 'haldi', 'mehendi'];
    const text = ids.length ? JSON.stringify(ids.map((id, i) => ({ id, mo: MO[(id.length + i) % MO.length], em: i % 4, keep: 1 + i % 3, flaw: i % 11 === 5 ? 'eyes_closed' : 'none', cap: 'A moment to remember ' + (i + 1) })))
      : JSON.stringify({ title: 'Priya and Rahul', sub: 'Two families, one celebration', chapters: Array.from({ length: 12 }, (_, i) => 'Chapter line ' + (i + 1)), end: 'With love, always' });
    return Response.json({ id: 'msg_' + (++n), type: 'message', role: 'assistant', content: [{ type: 'text', text }], usage: { input_tokens: 100, output_tokens: 50 } });
  }
  if (url.startsWith('https://fake-router.test/')) {
    const id = (url.match(/\/requests\/([^/]+)/) || [])[1];
    if (init?.method === 'POST') { const rid = 'r' + (++n); vruns.set(rid, { step: 0, prompt: JSON.parse(init.body).content.find(c => c.type === 'text')?.text || '' }); return Response.json({ request_id: rid, status: 'IN_QUEUE', queue_position: 1 }, { status: 201 }); }
    const r = vruns.get(id); if (!r) return Response.json({ detail: 'not found' }, { status: 404 });
    if (url.endsWith('/status')) { r.step++; const fail = /fail/.test(r.prompt) && r.step >= 2; return Response.json({ request_id: id, status: r.step === 1 ? 'IN_QUEUE' : r.step === 2 && !fail ? 'IN_PROGRESS' : 'COMPLETED', ...(fail ? { error_type: 'content_refused' } : {}) }); }
    return Response.json({ status: 'succeeded', content: { video_url: 'https://fake-cdn.test/' + id + '.mp4' } });
  }
  if (url.startsWith('https://fake-resend.test/')) { lastMail = JSON.parse(init.body); return Response.json({ id: 'em_' + (++n) }); }
  if (url.startsWith('https://www.googleapis.com/oauth2/v3/certs')) return Response.json({ keys: [gJwk] }, { headers: { 'cache-control': 'max-age=3600' } });
  if (url.startsWith('https://fake-cdn.test/')) return new Response(fs.readFileSync(process.env.FAKE_AI_VIDEO || 'test/og/none.mp4'), { headers: { 'content-type': 'video/mp4' } });
  const g = url.match(/checkout\/sessions\/(cs_test_\d+)/); if (g) return Response.json(sessions.get(g[1]));
  return realFetch(url, init);
};
http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://localhost:${PORT}`);
  if (u.pathname === '/__avatar') { const a = globalThis.lastAvatar; res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(a ? { ...a, image: [].concat(a.image).length } : null)); }
  if (u.pathname === '/__mail') { res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify(lastMail)); }
  if (u.pathname === '/__gtoken') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end(await gToken(u.searchParams.get('sub'), u.searchParams.get('email'))); }
  if (u.pathname === '/admin') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(ADMIN_HTML); }
  if (u.pathname.startsWith('/api/')) {
    const mod = routes[u.pathname.slice(5)]; if (!mod) { res.writeHead(404); return res.end(); }
    const chunks = []; for await (const c of req) chunks.push(c);
    const request = new Request(u, { method: req.method, headers: req.headers, body: req.method === 'GET' ? undefined : Buffer.concat(chunks) });
    const r = await (req.method === 'GET' ? mod.onRequestGet : mod.onRequestPost)({ request, env, ctx: { waitUntil: () => { } } });
    res.writeHead(r.status, Object.fromEntries(r.headers)); if (r.body) { for await (const c of r.body) res.write(c); } return res.end(); // streamed, like the Worker
  }
  const f = path.join('public', u.pathname === '/' || /^\/(r|w)\/[a-z0-9-]+\/?$/.test(u.pathname) ? 'index.html' : u.pathname); // /r/<template> and /w/<couple>: the app itself, as on the Worker
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.json') ? 'application/json' : 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log('mock on', PORT));
