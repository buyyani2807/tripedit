import { json, readToken, getRecord, status } from '../_lib/util.js';
// The app asks on launch whether this browser's token is still entitled to Premium.
export async function onRequestPost({ request, env }) {
  const { token } = await request.json().catch(() => ({}));
  const t = await readToken(env.TOKEN_SECRET, token); if (!t?.cid) return json({ premium: false, ai: false, credits: 0 }, 401);
  return json(status(await getRecord(env, t.cid)));
}
