import { json } from '../../_lib/util.js';
import { adminGate, NOT_SET_UP } from '../../_lib/admin.js';
import { setCap, setSetting } from '../../_lib/usage.js';
// Owner only. All amounts are US dollars a day; null goes back to the Worker variable or the built-in default.
// POST /api/admin/cap {"cap": 5}          the photo-edit cap's floor (0 pauses AI photo edits)
// POST /api/admin/cap {"cap": 3, "video": true}   the same for AI videos
// POST /api/admin/cap {"perSub": 0.2}      how much the photo cap grows per active Premium AI subscriber (add "video": true for videos)
// POST /api/admin/cap {"userCap": 3}       one account's own daily limit, photo edits and videos together (0 turns it off)
const amount = v => v === null ? null : +v;
const bad = v => v !== null && !(Number.isFinite(v) && v >= 0 && v <= 1000);
export async function onRequestPost({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  const body = await request.json().catch(() => null);
  if (!body || !('cap' in body || 'perSub' in body || 'userCap' in body)) return json({ error: 'Expected {"cap"}, {"perSub"} or {"userCap"}: a number or null' }, 400);
  const out = {};
  for (const k of ['cap', 'perSub', 'userCap']) if (k in body) { const v = amount(body[k]); if (bad(v)) return json({ error: 'Amounts must be between $0 and $1000' }, 400); out[k] = v; }
  for (const [k, v] of Object.entries(out)) {
    const r = k === 'cap' ? await setCap(env, v, !!body.video) : await setSetting(env, k === 'userCap' ? 'ucap' : body.video ? 'vpsub' : 'psub', v);
    if (!r) return json(NOT_SET_UP, 503);
    out[k] = k === 'cap' ? r.cap : r.value;
  }
  return json(out);
}
