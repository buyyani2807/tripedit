import { json, readToken, getRecord, putRecord, status, aiKey, AI_CREDITS, AI_COST } from '../../_lib/util.js';
import { reserveAI, settleAI, CAP_MESSAGE } from '../../_lib/usage.js';
import { refCall, keyHash, cleanCode } from '../../_lib/referrals.js';
// Premium AI: forwards ONE photo (already downscaled and stripped of metadata by the app) to Stability AI's image models,
// returns the result, and keeps nothing. The app asks the user before every call.
// Stability retired api.stability.ai for images on Dec 10, 2026 (HTTP 410); the same v2beta routes now run on Comfy's
// Stability endpoint, with a Comfy API key and the same per-call prices. Creative upscale is not offered there (not used here).
// Secrets: COMFY_API_KEY (required for AI; STABILITY_API_KEY also read), AI_TEST_CODE (optional: lets testers use AI without a subscription).
// Without Premium AI, free credits earned by inviting friends pay for the edit (ref + refkey fields; see _lib/referrals.js).
// Every call is checked against the daily spending cap (AI_DAILY_CAP_USD, or the one set on /admin) and counted for the dashboard.
const STABILITY = 'https://stability.comfy.org/v2beta/stable-image';
const int = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+v || 0)));
function providerRequest(op, form, BASE) {
  const f = new FormData(), img = form.get('image'), mask = form.get('mask'), prompt = String(form.get('prompt') || '').slice(0, 1000);
  f.set('image', img, 'image.jpg'); f.set('output_format', 'png');
  const withMask = () => { if (mask instanceof File) f.set('mask', mask, 'mask.png'); };
  switch (op) {
    case 'remove': withMask(); f.set('grow_mask', '6'); return [BASE + '/edit/erase', f];
    case 'replace':
      if (!prompt) return [null, 'Describe what to put there']; withMask(); f.set('prompt', prompt); f.set('grow_mask', '6');
      f.set('negative_prompt', 'blurry, distorted, text, watermark'); return [BASE + '/edit/inpaint', f];
    case 'background':
      if (!prompt) return [null, 'Describe the new background']; if (!(mask instanceof File)) return [null, 'Background mask missing'];
      withMask(); f.set('grow_mask', '0'); f.set('prompt', prompt + ', photo background, natural light, realistic');
      f.set('negative_prompt', 'people, person, blurry, distorted, text, watermark'); return [BASE + '/edit/inpaint', f];
    case 'expand': {
      const m = { left: int(form.get('left'), 0, 2000), right: int(form.get('right'), 0, 2000), up: int(form.get('up'), 0, 2000), down: int(form.get('down'), 0, 2000) };
      if (!(m.left || m.right || m.up || m.down)) return [null, 'Nothing to expand'];
      for (const [k, v] of Object.entries(m)) f.set(k, String(v)); f.set('creativity', '0.4'); if (prompt) f.set('prompt', prompt);
      return [BASE + '/edit/outpaint', f];
    }
    case 'restore':
      // creativity 0.2 (the lowest) left sharp phone photos looking unchanged; 0.3 redraws visibly more detail and still keeps faces true
      f.set('prompt', 'high quality restored photograph, natural detailed faces, sharp eyes, crisp fine detail, clean skin texture, low noise, true colours'); f.set('creativity', '0.3');
      f.set('negative_prompt', 'painting, cartoon, plastic skin, oversharpened, artifacts'); return [BASE + '/upscale/conservative', f];
    case 'upscale': return [BASE + '/upscale/fast', f];
  }
  return [null, 'Unknown operation'];
}
export async function onRequestPost({ request, env }) {
  const form = await request.formData().catch(() => null); if (!form) return json({ error: 'Expected form data' }, 400);
  const op = form.get('op'); if (!(op in AI_COST)) return json({ error: 'Unknown operation' }, 400);
  const img = form.get('image'); if (!(img instanceof File) || img.size > 8e6) return json({ error: 'Image missing or over 8 MB' }, 400);
  const cost = AI_COST[op];
  const tester = !!env.AI_TEST_CODE && form.get('code') === env.AI_TEST_CODE;
  let t = null, rec = null, wallet = null;
  if (!tester) {
    t = await readToken(env.TOKEN_SECRET, form.get('token'));
    const st = t?.cid && env.ENTITLEMENTS ? status(rec = await getRecord(env, t.cid)) : null;
    if (!(st?.ai && st.credits >= cost)) {
      // No Premium AI credits for this edit: use free credits earned by inviting friends, when this device has them.
      const code = cleanCode(form.get('ref')), rkey = form.get('refkey');
      if (code && typeof rkey === 'string' && env.REFERRALS) wallet = { code, keyHash: await keyHash(rkey) };
      else if (!t?.cid) return json({ error: 'Premium AI needs a subscription' }, 401);
      else if (!st?.ai) return json({ error: 'Premium AI isn’t active on this account' }, 402);
      else return json({ error: `Not enough AI credits left this month (this edit needs ${cost})` }, 402);
      rec = null;
    }
  }
  const key = aiKey(env);
  if (!key) return json({ error: 'Premium AI isn’t switched on yet' }, 501);
  const [url, f] = providerRequest(op, form, env.STABILITY_BASE || STABILITY); if (!url) return json({ error: f }, 400); // STABILITY_BASE: only for local tests
  if (wallet) { // invite credits are taken first and given back below if the edit doesn't happen
    const sp = await refCall(env, 'spend', { ...wallet, cost, dailyCredits: env.REF_DAILY_CREDITS ? +env.REF_DAILY_CREDITS : undefined });
    if (!sp.ok) return json({ error: sp.error, cap: sp.status === 429 }, sp.status || 402);
    wallet.left = sp.credits;
  }
  const refund = () => wallet ? refCall(env, 'refund', { code: wallet.code, cost }).catch(e => console.error('referral refund failed', e)) : null;
  const gate = await reserveAI(env, { user: tester ? 'tester' : wallet ? 'invite:' + wallet.code : t.cid, op, credits: tester ? 0 : cost });
  if (!gate.ok) { await refund(); return json({ error: CAP_MESSAGE, cap: true }, 429); }
  let res;
  try { res = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${key}`, accept: 'image/*' }, body: f }); }
  catch (e) { await settleAI(env, gate.entry, false); await refund(); throw e; }
  const filtered = res.ok && (res.headers.get('finish-reason') || '').toUpperCase() === 'CONTENT_FILTERED';
  await settleAI(env, gate.entry, res.ok && !filtered);
  if (!res.ok || filtered) await refund();
  if (!res.ok) {
    // 401/403: the key was refused (an old Stability "sk-" key no longer works; it needs a Comfy key).
    if (res.status === 401 || res.status === 403) return json({ error: 'Premium AI isn’t available right now (the AI service key was refused). No credits were spent.' }, 502);
    let msg = `AI provider error ${res.status}`; try { const j = await res.json(); const e = j.errors?.[0] || j.message || j.name; if (e) msg += ': ' + String(e).slice(0, 200); } catch (e) { }
    return json({ error: msg }, res.status === 400 || res.status === 413 || res.status === 422 ? 422 : 502);
  }
  if (filtered) return json({ error: 'The AI service declined this photo or prompt' }, 422);
  let left = 'tester';
  if (wallet) left = String(wallet.left);
  else if (!tester) {
    if (rec.creditsReset && rec.creditsReset < Date.now()) { rec.credits = AI_CREDITS; rec.creditsReset = Date.now() + 30 * 864e5; }
    rec.credits = Math.max(0, (rec.credits ?? AI_CREDITS) - cost); await putRecord(env, t.cid, rec); left = String(rec.credits);
  }
  return new Response(res.body, { headers: { 'content-type': res.headers.get('content-type') || 'image/png', 'x-credits-left': left, 'x-credits-from': wallet ? 'invite' : tester ? 'tester' : 'plan', 'cache-control': 'no-store' } });
}
