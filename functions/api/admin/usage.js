import { json, aiKey } from '../../_lib/util.js';
import { adminGate, NOT_SET_UP } from '../../_lib/admin.js';
import { usageStats } from '../../_lib/usage.js';
// GET /api/admin/usage?days=30 : AI calls, credits and estimated spend per day, user and operation. Owner only.
export async function onRequestGet({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  const s = await usageStats(env, new URL(request.url).searchParams.get('days') || 30);
  if (!s) return json(NOT_SET_UP, 503);
  return json({ ...s, aiOn: !!aiKey(env), payments: !!env.ENTITLEMENTS, alertEmail: !!(env.ADMIN_EMAIL && env.RESEND_API_KEY) });
}
