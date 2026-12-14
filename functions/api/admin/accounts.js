import { json } from '../../_lib/util.js';
import { adminGate } from '../../_lib/admin.js';
import { acctCall, emailReady } from '../../_lib/accounts.js';
import { accountsReady } from '../account.js';
// GET /api/admin/accounts : how many people have signed up (Google or email code), and the latest sign-ups. Owner only.
export async function onRequestGet({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  if (!env.ACCOUNTS) return json({ setup: false, error: 'Accounts aren’t set up on this deployment (ACCOUNTS binding missing).' }, 503);
  const s = await acctCall(env, 'stats', { now: Date.now(), recent: 25 });
  const on = { on: accountsReady(env), google: !!env.GOOGLE_CLIENT_ID, email: emailReady(env), token: !!env.TOKEN_SECRET };
  return json({ ...s, signIn: on });
}
