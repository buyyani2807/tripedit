import { json, readToken, getRecord, putRecord, status, AI_CREDITS } from '../../_lib/util.js';
// Premium AI: forwards ONE photo (already downscaled and stripped of metadata by the app) to the
// generative image provider, returns the result, and keeps nothing. The app asks the user before every call.
const OPS = new Set(['remove', 'replace', 'background', 'expand', 'restore', 'upscale']);
export async function onRequestPost({ request, env }) {
  const form = await request.formData().catch(() => null); if (!form) return json({ error: 'Expected form data' }, 400);
  const t = await readToken(env.TOKEN_SECRET, form.get('token')); if (!t?.cid) return json({ error: 'Premium AI needs a subscription' }, 401);
  const op = form.get('op'); if (!OPS.has(op)) return json({ error: 'Unknown operation' }, 400);
  const img = form.get('image'); if (!(img instanceof File) || img.size > 8e6) return json({ error: 'Image missing or over 8 MB' }, 400);
  const rec = await getRecord(env, t.cid), st = status(rec);
  if (!st.ai) return json({ error: 'Premium AI isn’t active on this account' }, 402);
  if (st.credits <= 0) return json({ error: 'No AI credits left this month' }, 402);
  if (!env.AI_ENDPOINT || !env.AI_KEY) return json({ error: 'Premium AI isn’t switched on yet' }, 501);
  // Provider adapter: a single multipart POST. Swap this block when the provider is chosen.
  const out = new FormData(); out.set('operation', op); out.set('image', img, 'image.jpg');
  const mask = form.get('mask'); if (mask instanceof File) out.set('mask', mask, 'mask.png');
  const prompt = form.get('prompt'); if (prompt) out.set('prompt', String(prompt).slice(0, 500));
  const res = await fetch(env.AI_ENDPOINT, { method: 'POST', headers: { authorization: `Bearer ${env.AI_KEY}` }, body: out });
  if (!res.ok) return json({ error: `AI provider error ${res.status}` }, 502);
  if (rec.creditsReset && rec.creditsReset < Date.now()) { rec.credits = AI_CREDITS; rec.creditsReset = Date.now() + 30 * 864e5; }
  rec.credits = Math.max(0, (rec.credits ?? AI_CREDITS) - 1); await putRecord(env, t.cid, rec);
  return new Response(res.body, { headers: { 'content-type': res.headers.get('content-type') || 'image/png', 'x-credits-left': String(rec.credits), 'cache-control': 'no-store' } });
}
