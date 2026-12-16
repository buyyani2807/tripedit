import { json, readToken, getRecord, putRecord, status, aiKey, AI_CREDITS, AI_COST } from '../../_lib/util.js';
import { reserveAI, settleAI, jobPut, jobGet, jobFinish, VIDEO_CAP_MESSAGE, USER_CAP_MESSAGE, BRAKE_MESSAGE, OUT_OF_CREDIT_MESSAGE, providerOutOfCredit, isOutOfCredit } from '../../_lib/usage.js';
import { spendPlanCredits, refundPlanCredits } from '../../_lib/credits.js';
// Premium AI video (trial, Dec 14): a 5-second 720p clip from words, or from one trip photo brought to life.
// Runs on ByteDance's Seedance 1.0 Pro Fast through the Comfy Router (api.comfy.org, the same Comfy account and key as the
// photo edits: secret COMFY_API_KEY). Making a clip takes 1 to 3 minutes, so it is a job:
//   POST /api/ai/video                 form: prompt, optional image (the app's resized JPEG, no location), ratio, real (0 = creative), token or code
//                                      -> { job, left }  (credits are taken now and given back if the clip fails)
//   GET  /api/ai/video?job=ID          -> { state: waiting | working | done | failed, error? }
//   GET  /api/ai/video?job=ID&file=1   -> the MP4 (Comfy keeps it for 24 hours; the app saves it on the device)
// Premium AI subscribers and testers only: invite credits don't pay for video. Nothing is stored here but the job's booking
// (in the UsageMeter Durable Object, for the separate daily video cap and the refund); no prompt, photo or video is kept.
const ROUTER = 'https://api.comfy.org';
// $1 per million video tokens; a 5 s 720p clip is ~108,000 tokens = ~$0.11. Change with the AI_VIDEO_MODEL variable if it is retired.
export const VIDEO_MODEL = 'byteplus/seedance-1-0-pro-fast-251015';
export const VIDEO_SECONDS = 5, VIDEO_RES = '720p';
const RATIOS = ['9:16', '16:9', '1:1', '3:4', '4:3', 'adaptive'];
// "Keep it real" (on by default for a photo, Dec 14): Sudheer's first live test turned a street photo into an invented sunset
// beach. This keeps the place as it is, so a trip photo comes alive without becoming somewhere else. Off for creative clips.
export const KEEP_REAL = 'Keep the exact same place, scene, people and lighting as the photo. Only gentle, natural motion: people breathing, blinking, '
  + 'smiling and moving slightly, hair, clothes, leaves, water and clouds moving softly, with a slow, steady camera. Do not add new scenery, '
  + 'buildings, objects or people, do not change the location, the weather or the time of day, and do not cut to another scene.';
const FAILED_MSG = 'The AI couldn’t make this clip. The video model may have declined the photo or the words. Your credits were given back.';

const model = env => env.AI_VIDEO_MODEL || VIDEO_MODEL;
const base = env => (env.COMFY_ROUTER_BASE || ROUTER) + '/v2/models/' + model(env) + '/requests'; // COMFY_ROUTER_BASE: only for local tests
const hdrs = (key, extra = {}) => ({ 'x-api-key': key, ...extra });
/* Seedance reads "--flag value" settings out of the prompt text; drop them so a prompt can't ask for a longer or bigger clip */
export const cleanPrompt = p => String(p || '').replace(/--\w+(\s+[^\s-][^\s]*)?/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 800);
async function dataUri(file) {
  const b = new Uint8Array(await file.arrayBuffer()); let s = '';
  for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode.apply(null, b.subarray(i, i + 0x8000));
  return `data:${file.type === 'image/png' ? 'image/png' : 'image/jpeg'};base64,${btoa(s)}`;
}
async function giveBack(env, job) {
  if (!job?.payer?.startsWith('plan:') || !job.credits) return;
  await refundPlanCredits(env, job.payer.slice(5), 'video', job.credits);
}
async function fail(env, id) { const r = await jobFinish(env, id, false); if (r?.changed) await giveBack(env, r.job).catch(e => console.error('video refund failed', e)); }

export async function onRequestPost({ request, env }) {
  const form = await request.formData().catch(() => null); if (!form) return json({ error: 'Expected form data' }, 400);
  const prompt = cleanPrompt(form.get('prompt')), img = form.get('image'), hasImg = img instanceof File && img.size > 0;
  if (!prompt && !hasImg) return json({ error: 'Describe the video, or pick a photo to bring to life' }, 400);
  if (hasImg && img.size > 8e6) return json({ error: 'Photo over 8 MB' }, 400);
  const ratio = RATIOS.includes(form.get('ratio')) ? form.get('ratio') : '9:16';
  if (ratio === 'adaptive' && !hasImg) return json({ error: 'Pick a shape for the video' }, 400);
  const cost = AI_COST.video;
  const tester = !!env.AI_TEST_CODE && form.get('code') === env.AI_TEST_CODE;
  let t = null, rec = null;
  if (!tester) {
    t = await readToken(env.TOKEN_SECRET, form.get('token'));
    if (!t?.cid) return json({ error: 'AI video needs Premium AI or AI credits' }, 401);
    const st = env.ENTITLEMENTS ? status(rec = await getRecord(env, t.cid)) : null;
    if (!st?.ai && !st?.extra) return json({ error: 'AI video needs Premium AI or AI credits' }, 402);
    if (st.credits + st.extra < cost) return json({ error: `Not enough AI credits left (a video needs ${cost}). Buy a top-up to keep going.` }, 402);
  }
  const key = aiKey(env);
  if (!key || !env.USAGE) return json({ error: 'AI video isn’t switched on yet' }, 501);
  const gate = await reserveAI(env, { user: tester ? 'tester' : t.cid, op: 'video', credits: tester ? 0 : cost, paid: !tester }); // paid: only the emergency brake
  if (!gate.ok) return json({ error: gate.brake ? BRAKE_MESSAGE : gate.user ? USER_CAP_MESSAGE : VIDEO_CAP_MESSAGE, cap: true }, 429);
  const id = crypto.randomUUID();
  const content = [];
  const real = hasImg && form.get('real') !== '0';
  const text = real ? (prompt ? prompt.replace(/[.\s]*$/, '. ') : '') + KEEP_REAL : prompt;
  if (text) content.push({ type: 'text', text });
  if (hasImg) content.push({ type: 'image_url', image_url: { url: await dataUri(img) }, role: 'first_frame' });
  const body = { content, duration: VIDEO_SECONDS, resolution: VIDEO_RES, ratio, watermark: false };
  let res, sub = null;
  try {
    res = await fetch(base(env), { method: 'POST', headers: hdrs(key, { 'content-type': 'application/json', 'idempotency-key': id }), body: JSON.stringify(body) });
    sub = await res.json().catch(() => null);
  } catch (e) { console.error('AI video provider unreachable', e); res = null; }
  if (!res?.ok || !sub?.request_id) {
    await settleAI(env, gate.entry, false);
    if (!res) return json({ error: 'The AI service couldn’t be reached. No credits were spent. Please try again.' }, 502);
    if (res.status === 401 || res.status === 403) return json({ error: 'AI video isn’t available right now (the AI service key was refused). No credits were spent.' }, 502);
    const why = sub?.detail ? (typeof sub.detail === 'string' ? sub.detail : JSON.stringify(sub.detail)).slice(0, 200) : '';
    console.error('AI video submit', res.status, why);
    if (isOutOfCredit(res.status, why)) { await providerOutOfCredit(env, res.status); return json({ error: OUT_OF_CREDIT_MESSAGE }, 503); }
    return json({ error: `The AI video service said no (${res.status}${why ? ': ' + why : ''}). No credits were spent.` }, res.status === 422 || res.status === 400 ? 422 : 502);
  }
  let left = 'tester', extra;
  if (!tester) { // taken now, so two clips started at once can't overspend; given back if the clip fails
    left = String(await spendPlanCredits(env, t.cid, rec, 'video', cost)); extra = String(rec.extra || 0);
  }
  const e = gate.entry || {};
  await jobPut(env, { id, rid: sub.request_id, day: e.day, user: e.user || (tester ? 'tester' : t.cid), op: 'video', credits: tester ? 0 : cost, cost: e.cost || 0, payer: tester ? 'tester' : 'plan:' + t.cid });
  return json({ job: id, left, extra, seconds: VIDEO_SECONDS, resolution: VIDEO_RES });
}

export async function onRequestGet({ request, env }) {
  const q = new URL(request.url).searchParams, id = q.get('job') || '';
  if (!/^[0-9a-f-]{36}$/.test(id)) return json({ error: 'Unknown video' }, 404);
  const key = aiKey(env); if (!key || !env.USAGE) return json({ error: 'AI video isn’t switched on yet' }, 501);
  const job = await jobGet(env, id); if (!job) return json({ error: 'Unknown video' }, 404);
  const url = base(env) + '/' + encodeURIComponent(job.rid);
  /* the finished clip: Comfy's result holds a signed link that expires, so it is fetched here and passed straight through */
  const result = async () => {
    const r = await fetch(url, { headers: hdrs(key) });
    if (r.status === 202) return { pending: true };
    const j = await r.json().catch(() => null);
    if (!r.ok) return { failed: true, why: (r.headers.get('x-comfy-error-type') || j?.error_type || r.status) + '' };
    const v = j?.content?.video_url || j?.video_url || j?.output?.video_url;
    if (j?.status && j.status !== 'succeeded') return j.status === 'failed' || j.status === 'cancelled' || j.status === 'expired' ? { failed: true, why: j.error?.code || j.status } : { pending: true };
    return v ? { video: v } : { failed: true, why: 'no video in result' };
  };
  if (q.get('file') === '1') {
    if (job.state !== 'done') return json({ error: 'This video isn’t ready' }, 409);
    const out = await result(); if (!out.video) return json({ error: 'This video is no longer available (AI videos are kept for 24 hours)' }, 410);
    const v = await fetch(out.video); if (!v.ok) return json({ error: 'Couldn’t fetch the video. Please try again.' }, 502);
    return new Response(v.body, { headers: { 'content-type': v.headers.get('content-type')?.startsWith('video/') ? v.headers.get('content-type') : 'video/mp4', 'cache-control': 'no-store' } });
  }
  if (job.state === 'done') return json({ state: 'done' });
  if (job.state === 'failed') return json({ state: 'failed', error: FAILED_MSG });
  const st = await fetch(url + '/status', { headers: hdrs(key) }).catch(() => null);
  const sj = st ? await st.json().catch(() => null) : null;
  if (!st || !st.ok) {
    if (st && (st.status === 404 || st.status === 410)) { await fail(env, id); return json({ state: 'failed', error: FAILED_MSG }); }
    return json({ state: 'working' }); // a hiccup: the app asks again
  }
  if (sj?.status === 'IN_QUEUE') return json({ state: 'waiting', queue: sj.queue_position ?? null });
  if (sj?.status !== 'COMPLETED') return json({ state: 'working' });
  if (sj.error_type) { console.error('AI video failed', sj.error_type); await fail(env, id); return json({ state: 'failed', error: FAILED_MSG }); }
  const out = await result();
  if (out.pending) return json({ state: 'working' });
  if (out.failed) { console.error('AI video failed', out.why); await fail(env, id); return json({ state: 'failed', error: FAILED_MSG }); }
  await jobFinish(env, id, true);
  return json({ state: 'done' });
}
