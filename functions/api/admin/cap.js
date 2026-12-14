import { json } from '../../_lib/util.js';
import { adminGate, NOT_SET_UP } from '../../_lib/admin.js';
import { setCap } from '../../_lib/usage.js';
// {"cap": 3, "video": true} sets the separate daily cap for AI videos the same way.
// POST /api/admin/cap {"cap": 5} sets the daily AI spending cap in US dollars (0 pauses AI); {"cap": null} goes back to the default. Owner only.
export async function onRequestPost({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  const body = await request.json().catch(() => null); if (!body || !('cap' in body)) return json({ error: 'Expected {"cap": number or null}' }, 400);
  const cap = body.cap === null ? null : +body.cap;
  if (cap !== null && !(Number.isFinite(cap) && cap >= 0 && cap <= 1000)) return json({ error: 'Cap must be between $0 and $1000' }, 400);
  const r = await setCap(env, cap, !!body.video); if (!r) return json(NOT_SET_UP, 503);
  return json(r);
}
