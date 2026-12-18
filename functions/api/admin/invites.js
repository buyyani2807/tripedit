import { json } from '../../_lib/util.js';
import { adminGate } from '../../_lib/admin.js';
import { refCall, REF } from '../../_lib/referrals.js';
// GET /api/admin/invites : how the invite-a-friend loop is doing (codes made, friends who joined, free credits given and spent,
// the top inviters by code). Owner only. Codes are anonymous: no names, emails or contacts are stored.
export async function onRequestGet({ request, env }) {
  const deny = await adminGate(request, env); if (deny) return deny;
  if (!env.REFERRALS) return json({ setup: false, error: 'Invites aren’t set up on this deployment (REFERRALS binding missing).' }, 503);
  const s = await refCall(env, 'stats', {});
  return json({ ...s, reward: REF, dailyCredits: +env.REF_DAILY_CREDITS || REF.dailyCredits });
}
