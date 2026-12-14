import { json, aiKey } from '../_lib/util.js';
import { refCall, ipHash, keyHash, cleanCode, REF } from '../_lib/referrals.js';
import { logCredits } from '../_lib/accounts.js';
// Invite-a-friend rewards. POST { action: 'join' } gives this device an invite code and a secret key (only the key's hash is stored);
// { action: 'claim', ref } is sent once by a new friend after their first export; { action: 'status', code, key } reads the balance.
const newKey = () => [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(16).padStart(2, '0')).join('');
export async function onRequestPost({ request, env }) {
  if (!env.REFERRALS || !aiKey(env)) return json({ error: 'Invites aren’t switched on yet' }, 501);
  const b = await request.json().catch(() => ({})), ip = await ipHash(request);
  if (b.action === 'join' || b.action === 'claim') {
    const ref = b.action === 'claim' ? cleanCode(b.ref) : null; if (b.action === 'claim' && !ref) return json({ error: 'That invite code isn’t valid' }, 400);
    const key = newKey(), r = await refCall(env, b.action, { ip, keyHash: await keyHash(key), ref });
    if (r.ok && ref) { // credit history: the friend's welcome gift and the inviter's reward
      await logCredits(env, 'ref:' + r.code, 'invite', REF.friendWelcome, r.credits, 'Welcome gift from an invite');
      if (r.inviterRewarded) await logCredits(env, 'ref:' + ref, 'invite', REF.inviterReward, null, 'A friend you invited joined');
    }
    return r.ok ? json({ ...r, key, reward: REF }) : json({ error: r.error }, /found/.test(r.error) ? 404 : 429);
  }
  if (b.action === 'status') {
    const code = cleanCode(b.code); if (!code || typeof b.key !== 'string') return json({ error: 'Missing invite code' }, 400);
    const r = await refCall(env, 'status', { code, keyHash: await keyHash(b.key) });
    return r.ok ? json({ ...r, reward: REF }) : json({ error: r.error }, 404);
  }
  return json({ error: 'Unknown action' }, 400);
}
