import { json } from '../../_lib/util.js';
import { adminGate, NOT_SET_UP } from '../../_lib/admin.js';
import { setCap, setSetting, setComfy } from '../../_lib/usage.js';
// Owner only. Amounts are US dollars; null goes back to the Worker variable or the built-in default.
// POST /api/admin/cap {"cap": 5}                  daily cap on unpaid AI photo edits (tester, invite credits); 0 pauses them
// POST /api/admin/cap {"cap": 3, "video": true}   the same for unpaid AI videos (tester)
// POST /api/admin/cap {"userCap": 3}              one unpaid account's daily limit, photo edits and videos together (0 = off)
// POST /api/admin/cap {"brake": 100}              emergency brake on paid AI per day (null = automatic, from credits sold)
// POST /api/admin/cap {"comfy": {"balance": 20, "low": 5}}   the Comfy balance after a top-up, and when to warn
const amount = v => v === null ? null : +v;
const bad = v => v !== null && !(Number.isFinite(v) && v >= 0 && v <= 100000);
export async function onRequestPost({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  const body = await request.json().catch(() => null);
  const keys = ['cap', 'userCap', 'brake'].filter(k => body && k in body);
  if (!body || !(keys.length || 'comfy' in body)) return json({ error: 'Expected {"cap"}, {"userCap"}, {"brake"} or {"comfy"}' }, 400);
  const out = {};
  for (const k of keys) { const v = amount(body[k]); if (bad(v)) return json({ error: 'Amounts must be between $0 and $100,000' }, 400); out[k] = v; }
  if (body.brake === 0) return json({ error: 'The brake can’t be $0: that would stop paying customers. Set a high amount instead.' }, 400);
  for (const [k, v] of Object.entries(out)) {
    const r = k === 'cap' ? await setCap(env, v, !!body.video) : await setSetting(env, k === 'userCap' ? 'ucap' : 'brake', v);
    if (!r) return json(NOT_SET_UP, 503);
    out[k] = k === 'cap' ? r.cap : r.value;
  }
  if ('comfy' in body) {
    const c = body.comfy, bal = c === null ? null : c?.balance === undefined ? undefined : amount(c.balance), low = c?.low === undefined ? undefined : amount(c.low);
    if ((bal !== undefined && bad(bal)) || (low !== undefined && bad(low))) return json({ error: 'Amounts must be between $0 and $100,000' }, 400);
    const r = await setComfy(env, bal, low); if (!r) return json(NOT_SET_UP, 503);
    out.comfy = r.comfy;
  }
  return json(out);
}
