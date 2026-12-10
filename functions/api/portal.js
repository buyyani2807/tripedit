import { json, readToken, stripe } from '../_lib/util.js';
// Opens Stripe's customer portal so the buyer can change or cancel their plan and see receipts.
export async function onRequestPost({ request, env }) {
  const { token } = await request.json().catch(() => ({}));
  const t = await readToken(env.TOKEN_SECRET, token); if (!t?.cid) return json({ error: 'Not signed in' }, 401);
  try { const s = await stripe(env, 'billing_portal/sessions', { customer: t.cid, return_url: new URL(request.url).origin + '/#plans' }); return json({ url: s.url }); }
  catch (e) { return json({ error: e.message }, 502); }
}
