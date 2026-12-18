import { json } from '../_lib/util.js';
import { sha } from '../_lib/referrals.js';
import { parseFeedback, feedbackCall, emailFeedback } from '../_lib/feedback.js';
// POST /api/feedback {rating 1-5, text, email?, kind, page, lang, build, phone}: "Send feedback" in the app and the form on /contact.
export async function onRequestPost({ request, env, ctx }) {
  if (!env.USAGE) return json({ error: 'Feedback isn’t switched on here yet. Please email us instead.' }, 503);
  if (+(request.headers.get('content-length') || 0) > 16000) return json({ error: 'That message is too long.' }, 413);
  let b; try { b = await request.json(); } catch { return json({ error: 'Bad request' }, 400); }
  if (b && b.website) return json({ ok: true }); // a form field people never see: only bots fill it in
  const f = parseFeedback(b || {}); if (f.error) return json({ error: f.error }, 400);
  const ip = (await sha('tripedit-fb-ip:' + (request.headers.get('cf-connecting-ip') || 'unknown'))).slice(0, 20);
  const r = await feedbackCall(env, 'add', { f, ip });
  if (!r.ok) return json({ error: 'Thanks! We’ve had a lot of messages from here today. Please try again tomorrow.' }, 429);
  const mail = emailFeedback(env, f).catch(e => console.error('feedback email failed', e));
  if (ctx?.waitUntil) ctx.waitUntil(mail); else await mail;
  return json({ ok: true });
}
