import { json } from '../../_lib/util.js';
import { adminGate, NOT_SET_UP } from '../../_lib/admin.js';
import { buzzCall } from '../../_lib/buzz.js';
// GET /api/admin/buzz: 2026 Wrapped and remix-link counts (today, last 7 days, all time) and the most remixed templates. Owner only.
export async function onRequestGet({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  if (!env.USAGE) return json(NOT_SET_UP, 503);
  return json(await buzzCall(env, 'stats', {}));
}
