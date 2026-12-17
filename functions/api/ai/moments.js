import { json, readToken, getRecord, status, aiKey, AI_COST } from '../../_lib/util.js';
import { reserveAI, settleAI, CAP_MESSAGE, USER_CAP_MESSAGE, BRAKE_MESSAGE, OUT_OF_CREDIT_MESSAGE, providerOutOfCredit, isOutOfCredit } from '../../_lib/usage.js';
import { refCall, keyHash, cleanCode } from '../../_lib/referrals.js';
import { spendPlanCredits } from '../../_lib/credits.js';
import { logCredits } from '../../_lib/accounts.js';
// Premium AI for events (weddings first): a vision model looks at small copies of the album's candidate photos and says
// which moment each one shows (varmala, pheras, cake cutting...), how emotional it is, whether it belongs in the album,
// any flaw, and a short caption. A second, text-only task writes the film's and the album's title lines.
//   POST /api/ai/moments  JSON { task: 'moments', type, images: [{ id, b64 }] }   -> { photos: [{ id, mo, em, keep, flaw, cap }], left }
//                         JSON { task: 'story', type, names, chapters: [{ name, moments }] } -> { title, sub, chapters: [line], end, left }
// Plus token / code / ref + refkey like /api/ai/edit. 1 credit per call (up to 20 photos). The app sends 384 px JPEGs with no
// location or other details; nothing is kept here. Model: Claude Haiku 4.5 on the Comfy Router (same COMFY_API_KEY as the
// photo edits); the AI_VISION_MODEL variable switches it.
const ROUTER = 'https://api.comfy.org';
export const VISION_MODEL = 'anthropic/claude-haiku-4-5-20251001';
export const MAX_PHOTOS = 20;
// the moments the app knows what to do with (anything else comes back as 'other')
export const MOMENTS = {
  wedding: ['getting_ready', 'haldi', 'mehendi', 'sangeet_dance', 'baraat', 'varmala', 'pheras', 'kanyadaan', 'sindoor', 'mangalsutra', 'vidaai', 'ring_exchange',
    'first_look', 'couple_portrait', 'family_portrait', 'stage_group', 'blessings', 'emotional', 'dance', 'decor', 'detail', 'food', 'cake_cutting', 'speech', 'entry'],
  corporate: ['keynote', 'speaker', 'panel', 'audience', 'award', 'networking', 'team_photo', 'stage', 'registration', 'branding', 'activity', 'dance', 'food', 'entry'],
  other: ['cake_cutting', 'candles', 'gifts', 'games', 'puja', 'aarti', 'family_portrait', 'couple_portrait', 'dance', 'emotional', 'decor', 'detail', 'food', 'speech', 'entry'],
};
const FLAWS = ['none', 'eyes_closed', 'blurry', 'awkward', 'cut_off', 'blocked'];
const listFor = t => t === 'wedding' || t === 'engagement' ? MOMENTS.wedding : t === 'corporate' ? MOMENTS.corporate : MOMENTS.other;
const kind = t => ({ wedding: 'an Indian wedding', engagement: 'an Indian engagement ceremony', birthday: 'a birthday party', corporate: 'a corporate event', other: 'a family celebration' })[t] || 'a family celebration';
const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(+v || 0)));
const clean = (s, n) => String(s || '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, n);

function momentsBody(type, images) {
  const list = listFor(type);
  const system = `You help make the album and highlight film of ${kind(type)} from the photographer's photos. For each photo, answer with one JSON object. `
    + `"mo": the moment it shows, one of: ${list.join(', ')}, other. "em": emotion and storytelling value 0 to 3 (3 = a moment the family will treasure: tears, laughter, a ritual at its peak). `
    + `"keep": 0 to 3, how much it belongs in a premium album (3 = must include). "flaw": one of ${FLAWS.join(', ')}. `
    + `"cap": a warm caption of at most 8 words describing the moment, no names, no emojis. `
    + 'Reply with only a JSON array of objects, each with "id" copied exactly, in the same order as the photos. Never identify people.';
  const content = [];
  for (const im of images) { content.push({ type: 'text', text: `Photo id ${im.id}` }); content.push({ type: 'image', source: { type: 'base64', media_type: 'image/jpeg', data: im.b64 } }); }
  content.push({ type: 'text', text: 'Now the JSON array.' });
  return { max_tokens: 120 + 70 * images.length, temperature: 0, system, messages: [{ role: 'user', content }] };
}
function storyBody(type, names, chapters) {
  const system = `You write short, warm English title text for ${kind(type)} album and highlight film. Elegant, simple words, no clichés like "happily ever after", no emojis, no hashtags.`;
  const txt = `Names: ${names || '(none given)'}\nChapters in order, with the moments found in each:\n` + chapters.map((c, i) => `${i + 1}. ${c.name}: ${c.moments.join(', ') || 'no details'}`).join('\n')
    + '\nReply with only JSON: {"title": film opening title, at most 6 words, may use the names, "sub": one line under it, at most 8 words, '
    + '"chapters": [one line per chapter, at most 9 words, in the same order], "end": a closing line for the last page, at most 10 words}';
  return { max_tokens: 600, temperature: 0.6, system, messages: [{ role: 'user', content: txt }] };
}
// the model's text -> the first JSON value in it
function firstJson(text, open) {
  const i = text.indexOf(open), j = text.lastIndexOf(open === '[' ? ']' : '}'); if (i < 0 || j <= i) return null;
  try { return JSON.parse(text.slice(i, j + 1)); } catch (e) { return null; }
}
export function readMoments(text, type, ids) {
  const arr = firstJson(text, '['); if (!Array.isArray(arr)) return null;
  const list = listFor(type), want = new Set(ids);
  return arr.filter(o => o && want.has(String(o.id))).map(o => ({ id: String(o.id), mo: list.includes(o.mo) ? o.mo : 'other', em: clampInt(o.em, 0, 3), keep: clampInt(o.keep, 0, 3), flaw: FLAWS.includes(o.flaw) ? o.flaw : 'none', cap: clean(o.cap, 60) }));
}
export function readStory(text, n) {
  const o = firstJson(text, '{'); if (!o || typeof o !== 'object') return null;
  const ch = Array.isArray(o.chapters) ? o.chapters.slice(0, n).map(s => clean(s, 70)) : [];
  while (ch.length < n) ch.push('');
  return { title: clean(o.title, 50), sub: clean(o.sub, 60), chapters: ch, end: clean(o.end, 80) };
}

export async function onRequestPost({ request, env }) {
  const b = await request.json().catch(() => null); if (!b || typeof b !== 'object') return json({ error: 'Expected JSON' }, 400);
  const task = b.task === 'story' ? 'story' : b.task === 'moments' ? 'moments' : null; if (!task) return json({ error: 'Unknown task' }, 400);
  const type = String(b.type || 'wedding');
  let body, ids = [];
  if (task === 'moments') {
    const imgs = Array.isArray(b.images) ? b.images : [];
    if (!imgs.length || imgs.length > MAX_PHOTOS) return json({ error: `Send 1 to ${MAX_PHOTOS} photos` }, 400);
    if (imgs.some(i => !i || typeof i.b64 !== 'string' || i.b64.length > 300e3 || !/^[\w.-]{1,40}$/.test(String(i.id)))) return json({ error: 'Photo missing or too big' }, 400);
    ids = imgs.map(i => String(i.id)); body = momentsBody(type, imgs);
  } else {
    const chapters = (Array.isArray(b.chapters) ? b.chapters : []).slice(0, 12).map(c => ({ name: clean(c?.name, 40) || 'Chapter', moments: (Array.isArray(c?.moments) ? c.moments : []).slice(0, 8).map(m => clean(m, 30)) }));
    if (!chapters.length) return json({ error: 'No chapters' }, 400);
    body = storyBody(type, clean(b.names, 60), chapters); ids = chapters;
  }
  const op = task, cost = AI_COST[op];
  const tester = !!env.AI_TEST_CODE && b.code === env.AI_TEST_CODE;
  let t = null, rec = null, wallet = null;
  if (!tester) {
    t = await readToken(env.TOKEN_SECRET, b.token);
    const st = t?.cid && env.ENTITLEMENTS ? status(rec = await getRecord(env, t.cid)) : null;
    if (!(st && st.credits + st.extra >= cost)) {
      const code = cleanCode(b.ref), rkey = b.refkey;
      if (code && typeof rkey === 'string' && env.REFERRALS) wallet = { code, keyHash: await keyHash(rkey) };
      else if (!t?.cid) return json({ error: 'Premium AI needs a subscription' }, 401);
      else if (!st?.ai && !st?.extra) return json({ error: 'No AI credits on this account. Get Premium AI or buy a credit top-up.' }, 402);
      else return json({ error: `Not enough AI credits left (this needs ${cost}). Buy a top-up to keep going.` }, 402);
      rec = null;
    }
  }
  const key = aiKey(env); if (!key) return json({ error: 'Premium AI isn’t switched on yet' }, 501);
  if (wallet) {
    const sp = await refCall(env, 'spend', { ...wallet, cost, dailyCredits: env.REF_DAILY_CREDITS ? +env.REF_DAILY_CREDITS : undefined });
    if (!sp.ok) return json({ error: sp.error, cap: sp.status === 429 }, sp.status || 402);
    wallet.left = sp.credits;
  }
  const refund = () => wallet ? refCall(env, 'refund', { code: wallet.code, cost }).catch(e => console.error('referral refund failed', e)) : null;
  const gate = await reserveAI(env, { user: tester ? 'tester' : wallet ? 'invite:' + wallet.code : t.cid, op, credits: tester ? 0 : cost, paid: !tester && !wallet });
  if (!gate.ok) { await refund(); return json({ error: gate.brake ? BRAKE_MESSAGE : gate.user ? USER_CAP_MESSAGE : CAP_MESSAGE, cap: true }, 429); }
  const url = (env.COMFY_ROUTER_BASE || ROUTER) + '/v2/models/' + (env.AI_VISION_MODEL || VISION_MODEL); // COMFY_ROUTER_BASE: only for local tests
  let res, out = null, msg = '';
  try { res = await fetch(url, { method: 'POST', headers: { 'x-api-key': key, 'content-type': 'application/json', 'idempotency-key': crypto.randomUUID() }, body: JSON.stringify(body) }); }
  catch (e) { await settleAI(env, gate.entry, false); await refund(); console.error('AI provider unreachable', e); return json({ error: 'The AI service couldn’t be reached. No credits were spent. Please try again.' }, 502); }
  if (res.ok) {
    const j = await res.json().catch(() => null), text = (j?.content || []).filter(c => c.type === 'text').map(c => c.text).join('\n');
    out = task === 'moments' ? readMoments(text, type, ids) : readStory(text, ids.length);
    if (!out || (task === 'moments' && !out.length)) msg = 'The AI answer couldn’t be read';
  } else { try { const e = await res.json(); msg = String(e.error?.message || e.message || e.detail || '').slice(0, 200); } catch (e) { } }
  await settleAI(env, gate.entry, !!out && !msg);
  if (!out || msg) {
    await refund();
    if (res.status === 401 || res.status === 403) return json({ error: 'Premium AI isn’t available right now (the AI service key was refused). No credits were spent.' }, 502);
    if (isOutOfCredit(res.status, msg)) { await providerOutOfCredit(env, res.status); return json({ error: OUT_OF_CREDIT_MESSAGE }, 503); }
    console.error('AI moments failed', res.status, msg);
    return json({ error: `The AI couldn’t read these photos (${msg || 'error ' + res.status}). No credits were spent.` }, 502);
  }
  let left = 'tester', extra = null;
  if (wallet) { left = String(wallet.left); await logCredits(env, 'ref:' + wallet.code, op, -cost, wallet.left); }
  else if (!tester) { left = String(await spendPlanCredits(env, t.cid, rec, op, cost)); extra = String(rec.extra || 0); }
  return json({ ...(task === 'moments' ? { photos: out } : out), left, extra, from: wallet ? 'invite' : tester ? 'tester' : 'plan' });
}
