import { json, status } from '../../_lib/util.js';
import { adminGate, NOT_SET_UP } from '../../_lib/admin.js';
import { replaceSubs } from '../../_lib/usage.js';
// POST /api/admin/subs : recount active Premium AI subscribers from the purchase records in KV. Owner only.
// The count is normally kept up to date on every purchase, renewal and cancellation; this rebuilds it if one was missed.
export async function onRequestPost({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  if (!env.ENTITLEMENTS) return json({ error: 'Payments aren’t set up yet (no ENTITLEMENTS storage), so there are no subscribers to count.' }, 409);
  const list = []; let cursor, checked = 0;
  do {
    const page = await env.ENTITLEMENTS.list({ prefix: 'cust:', cursor });
    for (const k of page.keys) {
      checked++;
      const raw = await env.ENTITLEMENTS.get(k.name); let rec = null; try { rec = raw && JSON.parse(raw); } catch (e) { }
      if (rec?.tier === 'ai' && status(rec).ai) list.push({ id: k.name.slice(5), until: rec.until || null });
    }
    cursor = page.list_complete ? null : page.cursor;
  } while (cursor);
  const r = await replaceSubs(env, list); if (!r) return json(NOT_SET_UP, 503);
  return json({ subs: r.subs, checked });
}
