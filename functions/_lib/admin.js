import { json, hmacHex } from './util.js';
// Owner-only access: the request must carry the ADMIN_TOKEN Worker secret as "Authorization: Bearer <token>".
// Without ADMIN_TOKEN set, the admin API answers 404 as if it didn't exist.
export async function adminGate(request, env) {
  if (!env.ADMIN_TOKEN || String(env.ADMIN_TOKEN).length < 12) return json({ error: 'not found' }, 404);
  const given = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  // compare HMACs so the check takes the same time whatever was typed
  const [a, b] = await Promise.all([hmacHex('admin', given), hmacHex('admin', env.ADMIN_TOKEN)]);
  let diff = 0; for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  if (diff) { await new Promise(r => setTimeout(r, 400)); return json({ error: 'Not authorized' }, 401); }
  return null;
}
export const NOT_SET_UP = { error: 'Usage tracking isn’t set up on this deployment (USAGE binding missing)', setup: false };
