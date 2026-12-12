// Local stand-in for Cloudflare Pages: serves public/ and runs functions/ with an in-memory KV and a fake Stripe.
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
const routes = { 'config': await import('../functions/api/config.js'), 'checkout': await import('../functions/api/checkout.js'), 'verify': await import('../functions/api/verify.js'), 'entitlement': await import('../functions/api/entitlement.js'), 'portal': await import('../functions/api/portal.js'), 'ai/edit': await import('../functions/api/ai/edit.js'), 'trends': await import('../functions/api/trends.js'), 'ref': await import('../functions/api/ref.js') };
// invite rewards: the Referrals Durable Object on node:sqlite
import { DatabaseSync } from 'node:sqlite'; import { Referrals } from '../functions/_lib/referrals.js';
const refDb = new DatabaseSync(':memory:'), refObj = new Referrals({ storage: { sql: { exec: (q, ...b) => { const st = refDb.prepare(q); return /^\s*SELECT/i.test(q) ? st.all(...b) : (st.run(...b), []); } } } });
const REFERRALS = { idFromName: n => n, get: () => ({ fetch: (u, init) => refObj.fetch(new Request(u, init)) }) };
const m = new Map(); const env = { STRIPE_SECRET_KEY: 'sk_test', TOKEN_SECRET: 'dev', STRIPE_WEBHOOK_SECRET: 'wh', ENTITLEMENTS: { get: async k => m.get(k) ?? null, put: async (k, v) => m.set(k, v) }, PRICE_PREMIUM_MONTH: 'p1', PRICE_PREMIUM_YEAR: 'p2', PRICE_PREMIUM_TRIP: 'p3', PRICE_PREMIUM_AI: 'p4', STABILITY_API_KEY: 'k', STABILITY_BASE: 'https://fake-ai.test', REFERRALS, AI_TEST_CODE: process.env.AI_TEST_CODE || undefined };
const PORT = +process.env.PORT || 8090; const sessions = new Map(); let n = 0;
const realFetch = globalThis.fetch;
globalThis.fetch = async (url, init) => {
  url = String(url);
  if (url.startsWith('https://api.stripe.com/v1/checkout/sessions') && init?.method === 'POST') { const p = new URLSearchParams(init.body); const id = 'cs_test_' + (++n); sessions.set(id, { id, status: 'complete', payment_status: 'paid', customer: 'cus_' + n, subscription: 'sub_' + n, metadata: { plan: p.get('metadata[plan]') } }); return Response.json({ url: `http://localhost:${PORT}/?session_id=${id}` }); }
  if (url.startsWith('https://fake-ai.test/')) { if (process.env.FAKE_AI_DELAY) await new Promise(r => setTimeout(r, +process.env.FAKE_AI_DELAY)); const png = process.env.FAKE_AI_IMAGE ? fs.readFileSync(process.env.FAKE_AI_IMAGE) : fs.readFileSync('public/icons/' + fs.readdirSync('public/icons').find(f => f.endsWith('.png'))); return new Response(png, { headers: { 'content-type': 'image/png' } }); }
  const g = url.match(/checkout\/sessions\/(cs_test_\d+)/); if (g) return Response.json(sessions.get(g[1]));
  return realFetch(url, init);
};
http.createServer(async (req, res) => {
  const u = new URL(req.url, `http://localhost:${PORT}`);
  if (u.pathname.startsWith('/api/')) {
    const mod = routes[u.pathname.slice(5)]; if (!mod) { res.writeHead(404); return res.end(); }
    const chunks = []; for await (const c of req) chunks.push(c);
    const request = new Request(u, { method: req.method, headers: req.headers, body: req.method === 'GET' ? undefined : Buffer.concat(chunks) });
    const r = await (req.method === 'GET' ? mod.onRequestGet : mod.onRequestPost)({ request, env, ctx: { waitUntil: () => { } } });
    res.writeHead(r.status, Object.fromEntries(r.headers)); if (r.body) { for await (const c of r.body) res.write(c); } return res.end(); // streamed, like the Worker
  }
  const f = path.join('public', u.pathname === '/' ? 'index.html' : u.pathname);
  if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': f.endsWith('.html') ? 'text/html' : f.endsWith('.js') ? 'text/javascript' : f.endsWith('.json') ? 'application/json' : 'application/octet-stream' }); fs.createReadStream(f).pipe(res);
}).listen(PORT, () => console.log('mock on', PORT));
