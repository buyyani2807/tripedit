// Invite-a-friend rewards: free Premium AI credits for the person who invites and for the friend who joins.
// Stored in one Durable Object ("Referrals", SQLite) that Cloudflare creates on deploy from wrangler.toml, so it needs no setup
// and doesn't depend on the payments KV. It holds only: a 6-letter invite code, a hash of that device's secret key, a credit
// balance and invite counts, plus per-day counters keyed by a hashed IP address (kept 7 days, used only to limit abuse).
// No names, emails, phone numbers, photos or contacts are ever stored.
import { json } from './util.js';
import { dayKey } from './usage.js';

export const REF = {
  inviterReward: 5,       // credits for the person who invited, per friend who joins and exports something
  friendWelcome: 3,       // credits for the new friend
  maxRewardsPerMonth: 10, // invites that earn credits per inviter per 30 days (so at most 50 credits a month)
  maxBalance: 100,        // a wallet never holds more than this
  ipJoinsPerDay: 10,      // new invite codes per network per day
  ipClaimsPerDay: 3,      // joins through an invite per network per day
  dailyCredits: 40,       // referral credits that can be spent on AI across everyone per day (~$2); env REF_DAILY_CREDITS overrides
};
const ALPHA = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'; // no 0/O, 1/I/L, so codes read out loud cleanly
const KEEP_IP_DAYS = 7;
export const cleanCode = c => typeof c === 'string' && /^[A-Z2-9]{6}$/.test(c.trim().toUpperCase()) ? c.trim().toUpperCase() : null;

/* The logic, given a Durable Object SQL handle. Every method is synchronous, so two calls can't interleave. */
export class ReferralStore {
  constructor(sql, rand = n => crypto.getRandomValues(new Uint8Array(n))) {
    this.sql = sql; this.rand = rand;
    sql.exec(`CREATE TABLE IF NOT EXISTS wallet (code TEXT PRIMARY KEY, key_hash TEXT NOT NULL, credits INTEGER NOT NULL DEFAULT 0, invited INTEGER NOT NULL DEFAULT 0, earned INTEGER NOT NULL DEFAULT 0, window_start INTEGER NOT NULL DEFAULT 0, window_n INTEGER NOT NULL DEFAULT 0, referred_by TEXT, created INTEGER NOT NULL)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS ip_day (day TEXT NOT NULL, ip TEXT NOT NULL, joins INTEGER NOT NULL DEFAULT 0, claims INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, ip))`);
    sql.exec(`CREATE TABLE IF NOT EXISTS spend_day (day TEXT PRIMARY KEY, credits INTEGER NOT NULL DEFAULT 0)`);
  }
  rows(q, ...b) { return [...this.sql.exec(q, ...b)]; }
  wallet(code) { return this.rows(`SELECT * FROM wallet WHERE code = ?`, code)[0] || null; }
  ipRow(day, ip) { this.sql.exec(`INSERT OR IGNORE INTO ip_day (day, ip) VALUES (?, ?)`, day, ip); return this.rows(`SELECT * FROM ip_day WHERE day = ? AND ip = ?`, day, ip)[0]; }
  newCode() { for (;;) { const b = this.rand(6), c = [...b].map(x => ALPHA[x % ALPHA.length]).join(''); if (!this.wallet(c)) return c; } }
  view(w) { return { code: w.code, credits: w.credits, invited: w.invited, earned: w.earned }; }
  prune(day) { const old = dayKey(Date.parse(day + 'T12:00:00Z') - KEEP_IP_DAYS * 864e5); this.sql.exec(`DELETE FROM ip_day WHERE day < ?`, old); this.sql.exec(`DELETE FROM spend_day WHERE day < ?`, old); }

  /* A device gets its own invite code (and a secret key it keeps). keyHash is computed by the Worker, so the key itself never reaches storage. */
  join({ day, ip, keyHash, now, credits = 0, by = null }) {
    const r = this.ipRow(day, ip); if (r.joins >= REF.ipJoinsPerDay) return { ok: false, error: 'Too many new invite codes from this network today. Try again tomorrow.' };
    this.sql.exec(`UPDATE ip_day SET joins = joins + 1 WHERE day = ? AND ip = ?`, day, ip);
    const code = this.newCode();
    this.sql.exec(`INSERT INTO wallet (code, key_hash, credits, referred_by, created) VALUES (?, ?, ?, ?, ?)`, code, keyHash, credits, by, now);
    if (Math.random() < 0.05) this.prune(day);
    return { ok: true, ...this.view(this.wallet(code)) };
  }
  /* A friend who opened an invite link and made something: they get a wallet with welcome credits, the inviter earns a reward. */
  claim({ day, ip, keyHash, now, ref }) {
    const inv = this.wallet(ref); if (!inv) return { ok: false, error: 'That invite code wasn’t found' };
    const r = this.ipRow(day, ip); if (r.claims >= REF.ipClaimsPerDay) return { ok: false, error: 'Too many invites joined from this network today. Try again tomorrow.' };
    const j = this.join({ day, ip, keyHash, now, credits: REF.friendWelcome, by: ref }); if (!j.ok) return j;
    this.sql.exec(`UPDATE ip_day SET claims = claims + 1 WHERE day = ? AND ip = ?`, day, ip);
    const fresh = now - inv.window_start > 30 * 864e5, n = fresh ? 0 : inv.window_n, rewarded = n < REF.maxRewardsPerMonth;
    this.sql.exec(`UPDATE wallet SET invited = invited + 1, window_start = ?, window_n = ?, credits = MIN(?, credits + ?), earned = earned + ? WHERE code = ?`,
      fresh ? now : inv.window_start, n + (rewarded ? 1 : 0), REF.maxBalance, rewarded ? REF.inviterReward : 0, rewarded ? REF.inviterReward : 0, ref);
    return { ...j, inviterRewarded: rewarded };
  }
  check(code, keyHash) { const w = this.wallet(code); return w && w.key_hash === keyHash ? w : null; }
  status({ code, keyHash }) { const w = this.check(code, keyHash); return w ? { ok: true, ...this.view(w) } : { ok: false, error: 'Unknown invite code' }; }
  /* Take credits before an AI call (refund() gives them back if the call fails). */
  spend({ day, code, keyHash, cost, dailyCredits }) {
    const w = this.check(code, keyHash); if (!w) return { ok: false, error: 'Unknown invite code', status: 401 };
    if (w.credits < cost) return { ok: false, error: `Not enough free AI credits (this edit needs ${cost}, you have ${w.credits})`, status: 402 };
    this.sql.exec(`INSERT OR IGNORE INTO spend_day (day) VALUES (?)`, day);
    const spent = this.rows(`SELECT credits FROM spend_day WHERE day = ?`, day)[0].credits;
    if (spent + cost > (dailyCredits ?? REF.dailyCredits)) return { ok: false, error: 'Today’s free AI credits are used up across TripEdit. Please try again tomorrow. No credits were spent.', status: 429 };
    this.sql.exec(`UPDATE spend_day SET credits = credits + ? WHERE day = ?`, cost, day);
    this.sql.exec(`UPDATE wallet SET credits = credits - ? WHERE code = ?`, cost, code);
    return { ok: true, credits: w.credits - cost };
  }
  refund({ day, code, cost }) {
    this.sql.exec(`UPDATE wallet SET credits = MIN(?, credits + ?) WHERE code = ?`, REF.maxBalance, cost, code);
    this.sql.exec(`UPDATE spend_day SET credits = MAX(0, credits - ?) WHERE day = ?`, cost, day);
    return { ok: true };
  }
  /* for the /admin Invites card. Codes only: a wallet holds no name, email or contact. */
  stats({ day, now = Date.now() }) {
    const t = this.rows(`SELECT COUNT(*) AS wallets, COALESCE(SUM(invited), 0) AS invited, COALESCE(SUM(credits), 0) AS balance, COALESCE(SUM(earned), 0) AS earned FROM wallet`)[0];
    const since = ms => this.rows(`SELECT COUNT(*) AS n FROM wallet WHERE referred_by IS NOT NULL AND created >= ?`, ms)[0].n;
    const start = Date.parse(day + 'T00:00:00+05:30'); // the day runs midnight to midnight India time, like the rest of /admin
    const joins = { today: since(start), week: since(now - 7 * 864e5), month: since(now - 30 * 864e5), all: since(0) };
    const codes = { today: this.rows(`SELECT COUNT(*) AS n FROM wallet WHERE created >= ?`, start)[0].n, week: this.rows(`SELECT COUNT(*) AS n FROM wallet WHERE created >= ?`, now - 7 * 864e5)[0].n };
    const top = this.rows(`SELECT code, invited, earned, credits, created FROM wallet WHERE invited > 0 ORDER BY invited DESC, created ASC LIMIT 10`);
    const daily = this.rows(`SELECT created FROM wallet WHERE referred_by IS NOT NULL AND created >= ?`, now - 14 * 864e5).reduce((m, r) => { const k = new Date(r.created + 5.5 * 36e5).toISOString().slice(0, 10); m[k] = (m[k] || 0) + 1; return m; }, {});
    return { ...t, joins, codes, top, daily, spentToday: this.rows(`SELECT credits FROM spend_day WHERE day = ?`, day)[0]?.credits || 0 };
  }
}

export class Referrals {
  constructor(ctx) { this.store = new ReferralStore(ctx.storage.sql); }
  async fetch(request) {
    const path = new URL(request.url).pathname.slice(1), body = await request.json().catch(() => ({}));
    if (!['join', 'claim', 'status', 'spend', 'refund', 'stats'].includes(path)) return json({ error: 'not found' }, 404);
    return json(this.store[path](body));
  }
}

/* Worker-side helpers */
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export const ipHash = async request => (await sha('tripedit-ref-ip:' + (request.headers.get('cf-connecting-ip') || 'unknown'))).slice(0, 20);
export const keyHash = key => sha('tripedit-ref-key:' + key);
export async function refCall(env, path, body) {
  if (!env.REFERRALS) return null;
  const stub = env.REFERRALS.get(env.REFERRALS.idFromName('global'));
  const r = await stub.fetch('https://ref/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ day: dayKey(), now: Date.now(), ...body }) });
  return r.json();
}
