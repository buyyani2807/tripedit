import { json } from '../../_lib/util.js';
import { adminGate } from '../../_lib/admin.js';
import { printReady, gelatoQuote, printProducts } from '../../_lib/print.js';
// Owner only. GET lists the print products; POST {"product":"sq","pages":24,"postCode":"560001"} asks Gelato
// what one copy costs delivered there, and where it would be printed.
export async function onRequestGet({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  return json({ ready: printReady(env), products: Object.fromEntries(Object.entries(printProducts(env)).map(([k, p]) => [k, { name: p.name, set: !!p.uid }])) });
}
export async function onRequestPost({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  if (!printReady(env)) return json({ error: 'Add the GELATO_API_KEY secret in Cloudflare first', setup: false }, 503);
  const b = await request.json().catch(() => ({}));
  try { return json(await gelatoQuote(env, { product: b.product, pages: b.pages, postCode: b.postCode, country: b.country || 'IN', currency: b.currency || 'INR' })); }
  catch (e) { return json({ error: e.message }, e.status || 500); }
}
