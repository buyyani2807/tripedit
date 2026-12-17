import { json, readToken, getRecord, putRecord, status, aiKey, AI_CREDITS, AI_COST } from '../../_lib/util.js';
import { reserveAI, settleAI, CAP_MESSAGE, USER_CAP_MESSAGE, BRAKE_MESSAGE, OUT_OF_CREDIT_MESSAGE, providerOutOfCredit, isOutOfCredit } from '../../_lib/usage.js';
import { refCall, keyHash, cleanCode } from '../../_lib/referrals.js';
import { spendPlanCredits, spendable } from '../../_lib/credits.js';
import { logCredits } from '../../_lib/accounts.js';
// Premium AI: forwards ONE photo (already downscaled and stripped of metadata by the app) to Stability AI's image models,
// returns the result, and keeps nothing. The app asks the user before every call.
// Stability retired api.stability.ai for images on Dec 10, 2026 (HTTP 410); the same v2beta routes now run on Comfy's
// Stability endpoint, with a Comfy API key and the same per-call prices. Creative upscale is not offered there (not used here).
// Secrets: COMFY_API_KEY (required for AI; STABILITY_API_KEY also read), AI_TEST_CODE (optional: lets testers use AI without a subscription).
// Without Premium AI, free credits earned by inviting friends pay for the edit (ref + refkey fields; see _lib/referrals.js).
// Every call is checked against the daily spending cap (AI_DAILY_CAP_USD, or the one set on /admin) and counted for the dashboard.
const STABILITY = 'https://stability.comfy.org/v2beta/stable-image';
// AI art styles (control/structure keeps the photo's shapes and layout and redraws it in the style) and sky swap
// (edit/search-and-replace finds the sky itself, no mask needed). Only these fixed styles are accepted; sky also takes an
// optional description. Both are $0.05 a call on Comfy's Stability endpoint (5 Stability credits), like erase and inpaint.
export const AI_STYLES = {
  anime: { preset: 'anime', prompt: 'anime illustration of this photo, clean line art, soft cel shading, vibrant colours, detailed background', strength: 0.75 },
  cartoon3d: { preset: '3d-model', prompt: '3D animated movie still of this photo, cute stylised characters, soft studio lighting, smooth shading', strength: 0.7 },
  comic: { preset: 'comic-book', prompt: 'comic book illustration of this photo, bold ink outlines, halftone shading, punchy colours', strength: 0.75 },
  watercolor: { preset: null, prompt: 'watercolour painting of this photo, loose brush strokes, soft paper texture, gentle washes of colour', strength: 0.7 },
  fantasy: { preset: 'fantasy-art', prompt: 'dreamy fantasy painting of this photo, glowing light, rich colours, storybook atmosphere', strength: 0.7 },
  // wedding portraits (offered from the event album, and to everyone in the AI tab)
  oilportrait: { preset: null, prompt: 'classic oil painting portrait of this photo, rich warm colours, fine visible brush strokes, museum quality', strength: 0.7 },
  miniature: { preset: null, prompt: 'Indian miniature painting of this photo in Rajasthani style, flat rich colours, fine detail, ornate gold border', strength: 0.7 },
  pixel: { preset: 'pixel-art', prompt: 'pixel art scene of this photo, retro 16-bit game style, crisp pixels', strength: 0.75 },
};
export const AI_SKIES = {
  sunset: 'golden sunset sky with warm orange and pink clouds',
  blue: 'clear bright blue sky with a few soft white clouds',
  dramatic: 'dramatic sky with big towering clouds and sun rays',
  dusk: 'pastel pink and purple dusk sky, soft glow',
  stars: 'deep blue night sky full of stars and the milky way',
  rainbow: 'fresh sky after rain with a soft rainbow',
};
// AI avatars (Dec 14): family members redrawn as cartoon, travel-poster and other characters, faces kept recognisable.
// Runs on ByteDance's Seedream 5.0 Flash through the Comfy Router (api.comfy.org, same COMFY_API_KEY as AI video): it takes
// up to 10 reference photos in one call, so up to 4 photos (one per person, or one group photo) become one picture.
// $0.018 an image at any size (reference photos are free, failed calls aren't billed). AI_AVATAR_MODEL overrides the model
// (e.g. byteplus/seedream-4-0-250828 at $0.03, same request shape). Premium AI and top-up credits only: invite credits don't pay.
const ROUTER = 'https://api.comfy.org';
export const AVATAR_MODEL = 'byteplus/seedream-5-0-flash-260915';
export const AVATAR_MAX_PHOTOS = 4;
export const AVATAR_STYLES = {
  cartoon: 'a 3D animated family-movie character, soft studio lighting, smooth stylised skin, warm and friendly, a polished animated-film look',
  poster: 'a vintage travel poster: flat screen-print colours, bold simple shapes, sunny sky, mid-century illustration, the people as the poster’s heroes in front of a famous view',
  anime: 'a hand-drawn anime character: clean line art, soft cel shading, bright clear colours, a detailed anime background',
  storybook: 'a children’s storybook illustration: gentle watercolour and coloured pencil, soft paper texture, warm and cosy',
  comic: 'a comic-book hero: bold ink outlines, halftone shading, punchy colours, a heroic pose, dynamic background (no logos, no speech bubbles)',
  filmy: 'a retro hand-painted Indian cinema poster: rich painted colours, dramatic lighting, glamorous heroic poses, painted brush texture',
};
export const AVATAR_SIZES = { portrait: '1536x2048', square: '2048x2048', story: '1440x2560' };
const AVATAR_KEEP = 'Keep every person clearly recognisable as themselves: the same face shape, eyes, nose, mouth, skin tone, hair, glasses, beard, '
  + 'age and body type. Keep the same number of people; do not add or remove anyone and do not change anyone’s gender or age. Friendly, family-safe.';
/* place: what the user typed for "where" (a backdrop, and the poster's title). Letters, numbers and a little punctuation only. */
export const cleanPlace = v => String(v || '').replace(/[^\p{L}\p{N} ,.'&-]/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
export function avatarPrompt(style, n, place) {
  const look = AVATAR_STYLES[style]; if (!look) return null;
  const who = n > 1 ? `The ${n} reference photos each show family members; put everyone from all ${n} photos together in one picture, side by side as a happy family group.`
    : 'Use the person or people in the reference photo.';
  const where = place ? (style === 'poster' ? ` The scene is ${place}, with its best-known view behind them, and the poster's title "${place.toUpperCase()}" in large bold vintage letters at the top. No other text.`
    : ` The background is ${place}.`) : (style === 'poster' ? ' Pick a sunny holiday view to suit the photo. No text.' : ' No text.');
  return `Redraw this as ${look}. ${who}${where} ${AVATAR_KEEP} No watermark, no signature, no logos.`;
}
async function dataUri(file) {
  const b = new Uint8Array(await file.arrayBuffer()); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return `data:${file.type === 'image/png' ? 'image/png' : 'image/jpeg'};base64,${btoa(s)}`;
}
/* the Comfy Router request for an avatar, or [null, error] */
async function avatarRequest(form, env) {
  const imgs = [form.get('image'), ...Array.from({ length: AVATAR_MAX_PHOTOS - 1 }, (_, i) => form.get('image' + (i + 2)))].filter(f => f instanceof File && f.size > 0);
  if (imgs.some(f => f.size > 8e6)) return [null, 'Photo over 8 MB'];
  const style = String(form.get('style') || ''), prompt = avatarPrompt(style, imgs.length, cleanPlace(form.get('place')));
  if (!prompt) return [null, 'Unknown avatar style'];
  const body = { prompt, image: imgs.length > 1 ? await Promise.all(imgs.map(dataUri)) : await dataUri(imgs[0]), size: AVATAR_SIZES[form.get('shape')] || AVATAR_SIZES.portrait,
    response_format: 'url', output_format: 'jpeg', watermark: false };
  return [(env.COMFY_ROUTER_BASE || ROUTER) + '/v2/models/' + (env.AI_AVATAR_MODEL || AVATAR_MODEL), body]; // COMFY_ROUTER_BASE: only for local tests
}
/* Seedream answers with JSON holding a link to the picture; turn that into the same shape as a Stability answer */
async function avatarCall(url, body, key) {
  const res = await fetch(url, { method: 'POST', headers: { 'x-api-key': key, 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify(body) });
  const j = await res.json().catch(() => null), err = j?.error || (res.ok ? null : j);
  if (!res.ok || err) {
    const code = String(err?.code || err?.error_type || ''), msg = String(err?.message || err?.detail || code || '').slice(0, 200);
    if (/Sensitive|Policy|Moderat|Refus/i.test(code + msg)) return { ok: true, filtered: true };
    return { ok: false, status: res.ok ? 422 : res.status, msg: `AI provider error ${res.status}${msg ? ': ' + msg : ''}` };
  }
  const d = j?.data?.[0];
  if (d?.b64_json) { const bin = atob(d.b64_json), u = new Uint8Array(bin.length); for (let i = 0; i < u.length; i++) u[i] = bin.charCodeAt(i); return { ok: true, body: u, type: 'image/jpeg' }; }
  if (!d?.url) return { ok: false, status: 502, msg: 'AI provider error: no picture in the answer' };
  const img = await fetch(d.url); if (!img.ok) return { ok: false, status: 502, msg: `Couldn’t fetch the picture (${img.status})` };
  return { ok: true, body: img.body, type: img.headers.get('content-type')?.startsWith('image/') ? img.headers.get('content-type') : 'image/jpeg' };
}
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
    case 'aistyle': {
      const st = AI_STYLES[form.get('style')]; if (!st) return [null, 'Unknown style'];
      f.set('prompt', st.prompt); f.set('control_strength', String(st.strength)); if (st.preset) f.set('style_preset', st.preset);
      f.set('negative_prompt', 'blurry, distorted faces, extra limbs, text, watermark, signature'); return [BASE + '/control/structure', f];
    }
    case 'sky': {
      const sky = prompt || AI_SKIES[form.get('sky')]; if (!sky) return [null, 'Pick a sky'];
      f.set('search_prompt', 'sky'); f.set('prompt', sky + ', realistic photo, natural light matching the scene'); f.set('grow_mask', '3');
      f.set('negative_prompt', 'people, buildings, text, watermark, blurry'); return [BASE + '/edit/search-and-replace', f];
    }
  }
  return [null, 'Unknown operation'];
}
export async function onRequestPost({ request, env, ctx, waitUntil }) {
  const form = await request.formData().catch(() => null); if (!form) return json({ error: 'Expected form data' }, 400);
  const op = form.get('op'); if (!(op in AI_COST) || ['video', 'moments', 'story'].includes(op)) return json({ error: 'Unknown operation' }, 400);
  const img = form.get('image'); if (!(img instanceof File) || img.size > 8e6) return json({ error: 'Image missing or over 8 MB' }, 400);
  const cost = AI_COST[op];
  const tester = !!env.AI_TEST_CODE && form.get('code') === env.AI_TEST_CODE;
  let t = null, rec = null, wallet = null;
  if (!tester) {
    t = await readToken(env.TOKEN_SECRET, form.get('token'));
    const st = t?.cid && env.ENTITLEMENTS ? status(rec = await getRecord(env, t.cid)) : null;
    if (!(st && st.credits + st.extra >= cost)) { // monthly Premium AI credits plus bought top-up credits
      if (op === 'avatar') { // avatars: Premium AI or bought credits only, never invite credits
        if (!t?.cid) return json({ error: 'AI avatars need Premium AI or AI credits' }, 401);
        if (!st?.ai && !st?.extra) return json({ error: 'AI avatars need Premium AI or AI credits' }, 402);
        return json({ error: `Not enough AI credits left (an avatar needs ${cost}). Buy a top-up to keep going.` }, 402);
      }
      // No Premium AI credits for this edit: use free credits earned by inviting friends, when this device has them.
      const code = cleanCode(form.get('ref')), rkey = form.get('refkey');
      if (code && typeof rkey === 'string' && env.REFERRALS) wallet = { code, keyHash: await keyHash(rkey) };
      else if (!t?.cid) return json({ error: 'Premium AI needs a subscription' }, 401);
      else if (!st?.ai && !st?.extra) return json({ error: 'No AI credits on this account. Get Premium AI or buy a credit top-up.' }, 402);
      else return json({ error: `Not enough AI credits left (this edit needs ${cost}). Buy a top-up to keep going.` }, 402);
      rec = null;
    }
  }
  const key = aiKey(env);
  if (!key) return json({ error: 'Premium AI isn’t switched on yet' }, 501);
  const [url, f] = op === 'avatar' ? await avatarRequest(form, env) : providerRequest(op, form, env.STABILITY_BASE || STABILITY); if (!url) return json({ error: f }, 400); // STABILITY_BASE: only for local tests
  if (wallet) { // invite credits are taken first and given back below if the edit doesn't happen
    const sp = await refCall(env, 'spend', { ...wallet, cost, dailyCredits: env.REF_DAILY_CREDITS ? +env.REF_DAILY_CREDITS : undefined });
    if (!sp.ok) return json({ error: sp.error, cap: sp.status === 429 }, sp.status || 402);
    wallet.left = sp.credits;
  }
  const refund = () => wallet ? refCall(env, 'refund', { code: wallet.code, cost }).catch(e => console.error('referral refund failed', e)) : null;
  // paid with bought credits: never held back by the daily caps, only by the emergency brake
  const gate = await reserveAI(env, { user: tester ? 'tester' : wallet ? 'invite:' + wallet.code : t.cid, op, credits: tester ? 0 : cost, paid: !tester && !wallet });
  if (!gate.ok) { await refund(); return json({ error: gate.brake ? BRAKE_MESSAGE : gate.user ? USER_CAP_MESSAGE : CAP_MESSAGE, cap: true }, 429); }
  // The provider call, its accounting and its answer. Resolves to { body, type, left, from } or { error, status, cap }.
  const run = async () => {
    let res, av = null;
    try {
      if (op === 'avatar') av = await avatarCall(url, f, key);
      else res = await fetch(url, { method: 'POST', headers: { authorization: `Bearer ${key}`, accept: 'image/*' }, body: f });
    }
    catch (e) { await settleAI(env, gate.entry, false); await refund(); console.error('AI provider unreachable', e); return { error: 'The AI service couldn’t be reached. No credits were spent. Please try again.', status: 502 }; }
    if (av) res = { ok: av.ok, status: av.status || 200, body: av.body, headers: new Headers({ 'content-type': av.type || 'image/jpeg', ...(av.filtered ? { 'finish-reason': 'CONTENT_FILTERED' } : {}) }) };
    const filtered = res.ok && (res.headers.get('finish-reason') || '').toUpperCase() === 'CONTENT_FILTERED';
    await settleAI(env, gate.entry, res.ok && !filtered);
    if (!res.ok || filtered) await refund();
    if (!res.ok) {
      // 401/403: the key was refused (an old Stability "sk-" key no longer works; it needs a Comfy key).
      if (res.status === 401 || res.status === 403) return { error: 'Premium AI isn’t available right now (the AI service key was refused). No credits were spent.', status: 502 };
      let msg = `AI provider error ${res.status}`;
      if (av) msg = av.msg; else try { const j = await res.json(); const e = j.errors?.[0] || j.message || j.name; if (e) msg += ': ' + String(e).slice(0, 200); } catch (e) { }
      console.error(msg);
      if (isOutOfCredit(res.status, msg)) { await providerOutOfCredit(env, res.status); return { error: OUT_OF_CREDIT_MESSAGE, status: 503 }; } // the owner's Comfy balance ran out
      return { error: msg, status: res.status === 400 || res.status === 413 || res.status === 422 ? 422 : 502 };
    }
    if (filtered) return { error: 'The AI service declined this photo or prompt', status: 422 };
    let left = 'tester';
    if (wallet) { left = String(wallet.left); await logCredits(env, 'ref:' + wallet.code, op, -cost, wallet.left); }
    let extra = null;
    if (!wallet && !tester) { left = String(await spendPlanCredits(env, t.cid, rec, op, cost)); extra = String(rec.extra || 0); }
    return { body: res.body, type: res.headers.get('content-type') || 'image/png', left, extra, from: wallet ? 'invite' : tester ? 'tester' : 'plan' };
  };
  // stream=1 (the app since Dec 12): answer at once and send a newline every few seconds while the AI works, then one line
  // "TRIPEDIT-IMAGE {meta}" and the image bytes, or one line "TRIPEDIT-ERROR {error,status}". iPhone Safari gives up on a
  // request that receives nothing for about a minute ("Load failed"), and Restore can take longer than that.
  if (form.get('stream') === '1') {
    const { readable, writable } = new TransformStream(), w = writable.getWriter(), enc = new TextEncoder();
    const ping = setInterval(() => { w.write(enc.encode('\n')).catch(() => { }); }, 5000);
    const job = (async () => {
      let out; try { await w.write(enc.encode('\n')); out = await run(); } catch (e) { console.error(e); out = { error: 'AI edit failed on the server. Please try again.', status: 500 }; }
      clearInterval(ping);
      try {
        if (out.error) { await w.write(enc.encode('TRIPEDIT-ERROR ' + JSON.stringify({ error: out.error, status: out.status, cap: !!out.cap }) + '\n')); await w.close(); return; }
        await w.write(enc.encode('TRIPEDIT-IMAGE ' + JSON.stringify({ type: out.type, left: out.left, ...(out.extra !== null ? { extra: out.extra } : {}), from: out.from }) + '\n')); w.releaseLock();
        await out.body.pipeTo(writable);
      } catch (e) { console.error('AI stream to the app broke', e); try { await writable.abort(e); } catch (x) { } }
    })();
    if (ctx?.waitUntil) ctx.waitUntil(job); else if (typeof waitUntil === 'function') waitUntil(job);
    return new Response(readable, { headers: { 'content-type': 'application/octet-stream', 'x-tripedit-stream': '1', 'cache-control': 'no-store, no-transform' } });
  }
  const out = await run();
  if (out.error) return json({ error: out.error }, out.status);
  return new Response(out.body, { headers: { 'content-type': out.type, 'x-credits-left': out.left, ...(out.extra !== null ? { 'x-credits-extra': out.extra } : {}), 'x-credits-from': out.from, 'cache-control': 'no-store' } });
}

