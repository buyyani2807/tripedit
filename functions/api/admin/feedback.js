import { json } from '../../_lib/util.js';
import { adminGate, NOT_SET_UP } from '../../_lib/admin.js';
import { feedbackCall } from '../../_lib/feedback.js';
// GET /api/admin/feedback: the latest messages from "Send feedback" and /contact, with rating counts. Owner only.
// POST {id, done: true|false} marks one handled; POST {id, remove: true} deletes it.
export async function onRequestGet({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  if (!env.USAGE) return json(NOT_SET_UP, 503);
  const limit = +new URL(request.url).searchParams.get('limit') || 100;
  return json({ ...(await feedbackCall(env, 'list', { limit })), emailOn: !!(env.ADMIN_EMAIL && env.RESEND_API_KEY) });
}
export async function onRequestPost({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  if (!env.USAGE) return json(NOT_SET_UP, 503);
  const b = await request.json().catch(() => ({}));
  if (!(+b.id > 0)) return json({ error: 'Which message?' }, 400);
  return json(await feedbackCall(env, b.remove ? 'remove' : 'mark', { id: +b.id, done: !!b.done }));
}
