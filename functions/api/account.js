import { json, readToken, signToken, getRecord, status, AI_CREDITS } from '../_lib/util.js';
import { acctCall, sessionFor, sessionAccount, verifyGoogle, emailReady, sendCode, cleanEmail, EMAIL_LIMITS } from '../_lib/accounts.js';
import { refCall, keyHash, cleanCode, sha } from '../_lib/referrals.js';
import { moveExtra } from '../_lib/credits.js';
// TripEdit accounts (optional: the free, on-device app never needs one). POST { action, ... }:
//   google        { credential }            Google's ID token from the sign-in button  -> { session, ...me }
//   email-start   { email }                 sends a 6-digit code                        -> { sent: true }
//   email-verify  { email, code }           -> { session, ...me }
//   me            { session }               -> the account, its plan, credits and credit history
//   signout-all   { session }               ends every session of this account
//   delete        { session }               deletes the account (purchases keep working on the phone that bought them)
// Every action that signs in or reads "me" also takes this phone's purchase token and invite wallet ({ token, ref, refkey }),
// and adds them to the account, so a purchase made before signing in (or on another phone) shows up under the account.
export const accountsReady = env => !!(env.ACCOUNTS && env.TOKEN_SECRET && (env.GOOGLE_CLIENT_ID || emailReady(env)));

const rank = s => s.ai ? 3e15 + (s.credits || 0) : s.premium ? (s.until ? 1e15 + s.until : 2e15) : (s.extra || 0); // a record with only bought credits beats none
async function attach(env, account, b) {
  let note = null;
  const t = await readToken(env.TOKEN_SECRET, b.token);
  if (t?.cid) { const r = await acctCall(env, 'link', { account: account.id, owner: t.cid }); if (r && !r.ok) note = 'The purchase on this phone belongs to another TripEdit account, so it wasn’t added here.'; }
  const code = cleanCode(b.ref);
  if (code && typeof b.refkey === 'string' && env.REFERRALS) {
    const w = await refCall(env, 'status', { code, keyHash: await keyHash(b.refkey) }).catch(() => null);
    if (w?.ok) await acctCall(env, 'link', { account: account.id, owner: 'ref:' + code });
  }
  return note;
}
export async function me(env, account, note = null) {
  const owners = (await acctCall(env, 'owners', { account: account.id }))?.owners || [];
  const cids = owners.filter(o => !o.startsWith('ref:'));
  let best = null;
  if (env.ENTITLEMENTS) for (const cid of cids) {
    const rec = await getRecord(env, cid); if (!rec) continue;
    const st = status(rec); if (!best || rank(st) > rank(best.st)) best = { cid, rec, st };
  }
  // bought top-up credits on the account's other purchases move to the one this phone uses, so none are stranded
  if (best) for (const cid of cids) if (cid !== best.cid && await moveExtra(env, cid, best.cid)) { best.rec = await getRecord(env, best.cid); best.st = status(best.rec); }
  const st = best?.st || { premium: false, ai: false, credits: 0 };
  const resetAt = st.ai ? (best.rec.creditsReset && best.rec.creditsReset > Date.now() ? best.rec.creditsReset : null) : null;
  const history = (await acctCall(env, 'history', { owners, limit: 200 }))?.items || [];
  return {
    account: { email: account.email, name: account.name, google: !!account.google, since: account.created },
    ...st, // premium, ai, credits, plan, until, provider, cancelAt: the same shape /api/entitlement gives
    ent: best ? await signToken(env.TOKEN_SECRET, { cid: best.cid, iat: Date.now() }) : null, // this phone's purchase token, for AI calls
    total: AI_CREDITS, resetAt, periodStart: resetAt ? resetAt - 30 * 864e5 : Date.now() - 30 * 864e5,
    history: history.map(h => ({ ts: h.ts, op: h.op, credits: h.credits, left: h.left, note: h.note, from: h.owner.startsWith('ref:') ? 'invite' : 'plan' })),
    purchases: cids.length, note,
  };
}
const ipOf = async request => (await sha('tripedit-acct-ip:' + (request.headers.get('cf-connecting-ip') || 'unknown'))).slice(0, 20);
const codeHash = (env, email, code) => sha(`tripedit-code:${env.TOKEN_SECRET}:${email}:${code}`);

export async function onRequestPost({ request, env }) {
  if (!accountsReady(env)) return json({ error: 'Accounts aren’t switched on yet' }, 501);
  const b = await request.json().catch(() => ({}));
  const signedIn = async account => { const note = await attach(env, account, b); return json({ session: await sessionFor(env, account), ...await me(env, account, note) }); };
  switch (b.action) {
    case 'google': {
      let g; try { g = await verifyGoogle(env, b.credential); } catch (e) { console.error('google sign-in', e); return json({ error: 'Couldn’t reach Google. Please try again.' }, 502); }
      if (!g) return json({ error: 'Google sign-in didn’t work. Please try again.' }, 401);
      return signedIn((await acctCall(env, 'signInGoogle', g)).account);
    }
    case 'email-start': {
      if (!emailReady(env)) return json({ error: 'Email sign-in isn’t switched on. Please sign in with Google.' }, 501);
      const email = cleanEmail(b.email); if (!email) return json({ error: 'Please check the email address' }, 400);
      const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1e6).padStart(6, '0'), ip = await ipOf(request);
      const r = await acctCall(env, 'codeStart', { email, ip, hash: await codeHash(env, email, code), dailyMax: +env.EMAIL_DAILY_MAX || EMAIL_LIMITS.dailyDefault });
      if (!r.ok) return json({ error: r.error }, r.status || 429);
      try { await sendCode(env, email, code); } catch (e) { console.error('sign-in email failed', e); await acctCall(env, 'codeUnsend', { email, ip }); return json({ error: 'We couldn’t send the email. Please check the address, or sign in with Google.' }, 502); }
      return json({ sent: true });
    }
    case 'email-verify': {
      const email = cleanEmail(b.email), code = String(b.code || '').replace(/\D/g, '');
      if (!email || code.length !== 6) return json({ error: 'Enter the 6-digit code from the email' }, 400);
      const r = await acctCall(env, 'codeVerify', { email, hash: await codeHash(env, email, code) });
      if (!r.ok) return json({ error: r.error }, r.status || 400);
      return signedIn(r.account);
    }
    case 'me': case 'signout-all': case 'delete': {
      const account = await sessionAccount(env, b.session); if (!account) return json({ error: 'Please sign in again' }, 401);
      if (b.action === 'signout-all') { await acctCall(env, 'signOutAll', { account: account.id }); return json({ ok: true }); }
      if (b.action === 'delete') { await acctCall(env, 'remove', { account: account.id }); return json({ ok: true }); }
      return json(await me(env, account, await attach(env, account, b)));
    }
  }
  return json({ error: 'Unknown action' }, 400);
}
