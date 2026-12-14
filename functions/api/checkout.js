import { json, stripe, PLANS, readToken, getRecord } from '../_lib/util.js';
// Starts Stripe Checkout for one plan. Stripe hosts the payment page; card details never touch TripEdit.
export async function onRequestPost({ request, env }) {
  const { plan, token } = await request.json().catch(() => ({}));
  const p = PLANS[plan]; const price = p && env[p.env];
  if (!price && !(p?.usd && env.STRIPE_SECRET_KEY)) return json({ error: 'Unknown or unconfigured plan' }, 400);
  const origin = new URL(request.url).origin;
  const params = {
    mode: p.mode, 'line_items[0][quantity]': '1',
    ...(price ? { 'line_items[0][price]': price } : { 'line_items[0][price_data][currency]': 'usd', 'line_items[0][price_data][unit_amount]': String(p.usd), 'line_items[0][price_data][product_data][name]': p.name }),
    success_url: `${origin}/?session_id={CHECKOUT_SESSION_ID}`, cancel_url: `${origin}/#plans`,
    'metadata[plan]': plan, allow_promotion_codes: 'true',
  };
  if (p.tier === 'credits') { // a top-up pack adds to the purchase this phone already has
    const t = await readToken(env.TOKEN_SECRET, token); if (t?.cid && env.ENTITLEMENTS && await getRecord(env, t.cid)) params['metadata[target]'] = t.cid;
  }
  if (p.mode === 'subscription') params['subscription_data[metadata][plan]'] = plan;
  else params.customer_creation = 'always';
  try { const s = await stripe(env, 'checkout/sessions', params); return json({ url: s.url }); }
  catch (e) { return json({ error: e.message }, 502); }
}
