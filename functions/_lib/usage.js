// Premium AI spending cap and usage log, for the owner's private dashboard (/admin).
// Stored in one Durable Object ("UsageMeter", SQLite) that Cloudflare creates on deploy from wrangler.toml.
// It keeps counts only: day, operation, credits, estimated dollars, and the Stripe customer id (or "tester") per call.
// No photo or prompt is ever stored. Data older than KEEP_DAYS is pruned. The same storage also keeps Send feedback messages (feedback.js), which may hold an email the sender typed.
import { json } from './util.js';
import { FeedbackStore, feedbackRoute } from './feedback.js';
import { BuzzStore, buzzRoute } from './buzz.js';

// Estimated price per call in US dollars (Stability list prices, 1 credit = $0.01; unchanged since the move to Comfy). Rounded up so the cap errs safe.
// avatar: one Seedream 5.0 Flash picture on the Comfy Router, $0.018 (reference photos free), booked as $0.02.
// video: one 5-second 720p clip from Seedance 1.0 Pro Fast on Comfy ($1 per million video tokens; 720x1280 x 24 fps x 5 s / 1024
// = 108,000 tokens = $0.108), booked as $0.12.
export const AI_PRICE_USD = { remove: 0.05, replace: 0.05, background: 0.05, expand: 0.04, upscale: 0.02, restore: 0.40, aistyle: 0.05, sky: 0.05, avatar: 0.02, video: 0.12, moments: 0.02, story: 0.01 }; // moments, story: Claude Haiku via Comfy, ~$0.01 a call
export const DEFAULT_DAILY_CAP_USD = 5;
// AI videos have their own daily limit, so a few clips can't use up the photo edits' budget (and the other way round).
export const DEFAULT_VIDEO_CAP_USD = 3;
// Paying users are never capped (Dec 14, Sudheer): an AI use paid for with credits (Premium AI's monthly credits or a top-up
// pack) always runs, because the money is already in. The two caps above and the one-account limit below apply only to
// unpaid use: the tester code and free invite credits.
// For paid use there is only a high emergency brake, against a bug that calls the AI in a loop: by default the dollar value of
// every credit sold in the last 30 days (at most $0.05 per credit), so customers could spend everything they bought in one day
// without reaching it, and never less than $25. It can be set on /admin or with AI_BRAKE_USD.
export const CREDIT_USD = 0.05;                 // the most one credit can cost us (restore: 8 credits = $0.40)
export const BRAKE_MIN_USD = 25;
// No single unpaid account ("tester", which everyone with the tester code shares, or an invite wallet) can spend more than
// this a day on photo edits and videos together. 0 turns it off.
export const DEFAULT_USER_CAP_USD = 3;          // AI_USER_DAILY_CAP_USD
export const ALERT_AT = 0.8;                    // warn the owner when a cap is 80% used
export const DEFAULT_COMFY_LOW_USD = 5;         // warn when the estimated Comfy balance falls under this
const VIDEO_OPS = ['video'];
const isVideo = op => VIDEO_OPS.includes(op);
const KEEP_DAYS = 120;
const IST = 5.5 * 3600e3; // a "day" runs midnight to midnight India time

export const dayKey = (now = Date.now()) => new Date(now + IST).toISOString().slice(0, 10);
const num = v => (v === null || v === undefined || v === '' || !Number.isFinite(+v) || +v < 0) ? null : +v;
const r2 = v => Math.round(v * 1e4) / 1e4;
const cents = v => Math.round(v * 100) / 100;
/* The Worker variables the meter reads, in one object (the DO can't see env itself). */
export const capVars = env => ({ envCap: env.AI_DAILY_CAP_USD, envVideoCap: env.AI_VIDEO_DAILY_CAP_USD, envUserCap: env.AI_USER_DAILY_CAP_USD, envBrake: env.AI_BRAKE_USD });

/* The counting logic, given a Durable Object SQL handle (ctx.storage.sql). Every method is synchronous, so a call can't interleave with another. */
export class UsageStore {
  constructor(sql) {
    this.sql = sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS day (day TEXT PRIMARY KEY, calls INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0, credits INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS user_day (day TEXT NOT NULL, user TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, credits INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0, PRIMARY KEY (day, user))`);
    sql.exec(`CREATE TABLE IF NOT EXISTS op_day (day TEXT NOT NULL, op TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0, PRIMARY KEY (day, op))`);
    sql.exec(`CREATE TABLE IF NOT EXISTS setting (k TEXT PRIMARY KEY, v TEXT)`);
    // Active Premium AI subscribers (purchase id -> paid-until time, null = until cancelled), kept in step by putRecord.
    sql.exec(`CREATE TABLE IF NOT EXISTS sub (id TEXT PRIMARY KEY, until INTEGER, updated INTEGER NOT NULL)`);
    // AI credits sold per day (Premium AI months and top-up packs): sizes the emergency brake
    sql.exec(`CREATE TABLE IF NOT EXISTS sold (day TEXT PRIMARY KEY, credits INTEGER NOT NULL DEFAULT 0)`);
    // ublocked: calls stopped by the one-account limit; pcost/pvcost: spend paid for with credits (all, and videos only)
    for (const c of ['ublocked INTEGER NOT NULL DEFAULT 0', 'pcost REAL NOT NULL DEFAULT 0', 'pvcost REAL NOT NULL DEFAULT 0', 'bblocked INTEGER NOT NULL DEFAULT 0'])
      try { sql.exec(`ALTER TABLE day ADD COLUMN ${c}`); } catch (e) { } // already there
    // AI video jobs: what was booked for each clip, so a failed clip is refunded exactly once however often the app asks
    sql.exec(`CREATE TABLE IF NOT EXISTS vjob (id TEXT PRIMARY KEY, rid TEXT, day TEXT NOT NULL, user TEXT NOT NULL, op TEXT NOT NULL, credits INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0, payer TEXT, state TEXT NOT NULL DEFAULT 'running', created INTEGER NOT NULL)`);
  }
  rows(q, ...b) { return [...this.sql.exec(q, ...b)]; }
  capOverride(k = 'cap') { const r = this.rows(`SELECT v FROM setting WHERE k = ?`, k)[0]; return r ? num(r.v) : null; }
  setting(k) { return this.capOverride(k); }
  setCap(v, k = 'cap') { const c = num(v); if (c === null) this.sql.exec(`DELETE FROM setting WHERE k = ?`, k); else this.sql.exec(`INSERT INTO setting (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, k, String(c)); return c; }
  /* Today's cap for unpaid photo edits or videos. $0 pauses that kind of unpaid AI. */
  capInfo(video, v = {}) {
    const k = video ? 'vcap' : 'cap', envV = num(video ? v.envVideoCap : v.envCap);
    const cap = this.capOverride(k) ?? envV ?? (video ? DEFAULT_VIDEO_CAP_USD : DEFAULT_DAILY_CAP_USD);
    return { cap, paused: cap === 0, from: this.capOverride(k) !== null ? 'admin' : envV !== null ? 'env' : 'default' };
  }
  userCap(v = {}) { return this.capOverride('ucap') ?? num(v.envUserCap) ?? DEFAULT_USER_CAP_USD; }
  cap(envCap, v = {}) { return this.capInfo(false, { ...v, envCap }).cap; }
  videoCap(envVideoCap, v = {}) { return this.capInfo(true, { ...v, envVideoCap }).cap; }
  /* the emergency brake on paid AI: set on /admin, else AI_BRAKE_USD, else the value of the credits sold in the last 30 days */
  soldSince(day) { return this.rows(`SELECT SUM(credits) AS n FROM sold WHERE day > ?`, day)[0]?.n || 0; }
  addSold(day, credits) { if (credits > 0) this.sql.exec(`INSERT INTO sold (day, credits) VALUES (?, ?) ON CONFLICT(day) DO UPDATE SET credits = credits + excluded.credits`, day, Math.round(credits)); }
  brakeInfo(day, v = {}) {
    const sold30 = this.soldSince(dayKey(Date.parse(day + 'T12:00:00Z') - 30 * 864e5)), auto = Math.max(BRAKE_MIN_USD, cents(sold30 * CREDIT_USD));
    const set = this.capOverride('brake'), envB = num(v.envBrake);
    return { cap: set ?? envB ?? auto, auto, sold30, from: set !== null ? 'admin' : envB !== null ? 'env' : 'auto' };
  }
  /* subscribers */
  subSet(id, active, until = null) {
    if (!id) return; id = String(id);
    if (active) this.sql.exec(`INSERT INTO sub (id, until, updated) VALUES (?, ?, ?) ON CONFLICT(id) DO UPDATE SET until = excluded.until, updated = excluded.updated`, id, until || null, Date.now());
    else this.sql.exec(`DELETE FROM sub WHERE id = ?`, id);
  }
  subReplace(list) { this.sql.exec(`DELETE FROM sub`); for (const s of list) this.subSet(s.id, true, s.until); return this.subCount(); }
  subCount(now = Date.now()) { return this.rows(`SELECT COUNT(*) AS n FROM sub WHERE until IS NULL OR until > ?`, now)[0]?.n || 0; }
  userSpent(day, user) { return this.rows(`SELECT cost FROM user_day WHERE day = ? AND user = ?`, day, user)[0]?.cost || 0; }
  /* Owner alerts: each kind is raised once a day; the Worker emails new ones. */
  alertOnce(day, key) {
    const k = `alert:${day}:${key}`; if (this.rows(`SELECT 1 FROM setting WHERE k = ?`, k).length) return false;
    this.sql.exec(`INSERT INTO setting (k, v) VALUES (?, ?)`, k, String(Date.now())); return true;
  }
  alertsOn(day) { return this.rows(`SELECT k, v FROM setting WHERE k LIKE ? ORDER BY v`, `alert:${day}:%`).map(r => ({ kind: r.k.split(':').slice(2).join(':'), at: +r.v })); }
  /* Comfy balance: Comfy has no API to read it, so the owner types it in after a top-up and the meter counts estimated spend since. */
  comfy() {
    const bal = this.capOverride('comfy_bal'); if (bal === null) return null;
    const used = this.capOverride('comfy_used') || 0, low = this.capOverride('comfy_low') ?? DEFAULT_COMFY_LOW_USD;
    return { balance: bal, used: cents(used), left: cents(bal - used), low, at: this.capOverride('comfy_at') };
  }
  setComfy(balance, low) {
    if (balance === null) { for (const k of ['comfy_bal', 'comfy_used', 'comfy_at', 'comfy_low']) this.setCap(null, k); return null; }
    if (num(balance) !== null) { this.setCap(balance, 'comfy_bal'); this.setCap(0, 'comfy_used'); this.setCap(Date.now(), 'comfy_at'); }
    if (low !== undefined) this.setCap(low, 'comfy_low');
    return this.comfy();
  }
  comfyUse(delta) { if (this.capOverride('comfy_bal') !== null) this.sql.exec(`UPDATE setting SET v = CAST(MAX(0, CAST(v AS REAL) + ?) AS TEXT) WHERE k = 'comfy_used'`, delta); }
  videoSpent(day) { return this.rows(`SELECT SUM(cost) AS c FROM op_day WHERE day = ? AND op IN (${VIDEO_OPS.map(() => '?').join(',')})`, day, ...VIDEO_OPS)[0]?.c || 0; }
  /* trend template changes made on the dashboard: {featured, hidden, add}, stored as JSON */
  templates() { const r = this.rows(`SELECT v FROM setting WHERE k = 'templates'`)[0]; try { return r ? JSON.parse(r.v) : null; } catch (e) { return null; } }
  setTemplates(v) { if (v == null) this.sql.exec(`DELETE FROM setting WHERE k = 'templates'`); else this.sql.exec(`INSERT INTO setting (k, v) VALUES ('templates', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, JSON.stringify(v)); return this.templates(); }
  dayRow(day) { return this.rows(`SELECT * FROM day WHERE day = ?`, day)[0] || { cost: 0, pcost: 0, pvcost: 0, ublocked: 0, bblocked: 0, blocked: 0 }; }
  spent(day) { return this.dayRow(day).cost || 0; }
  /* spend today by kind: all, paid, and unpaid photo edits / videos (the part the caps apply to) */
  pools(day) {
    const d = this.dayRow(day), vs = this.videoSpent(day);
    return { all: d.cost || 0, paid: d.pcost || 0, photo: Math.max(0, (d.cost || 0) - vs - ((d.pcost || 0) - (d.pvcost || 0))), video: Math.max(0, vs - (d.pvcost || 0)) };
  }
  ensure(day) { this.sql.exec(`INSERT OR IGNORE INTO day (day) VALUES (?)`, day); }

  /* Before calling the AI: book the estimated cost if it is allowed, else count a blocked call.
     paid (credits bought): only the emergency brake applies. Unpaid (tester, invite credits): the photo or video cap and the one-account limit. */
  reserve({ day, user, op, credits = 0, cost = 0, paid = false, ...v }) {
    const video = isVideo(op), pools = this.pools(day), alerts = [];
    const raise = (kind, extra) => { if (this.alertOnce(day, kind)) alerts.push({ kind, ...extra }); };
    this.ensure(day);
    let cap, spent, pool;
    if (paid) {
      pool = 'brake'; cap = this.brakeInfo(day, v).cap; spent = pools.all;
      if (spent + cost > cap + 1e-9) {
        this.sql.exec(`UPDATE day SET blocked = blocked + 1, bblocked = bblocked + 1 WHERE day = ?`, day);
        raise('brake:hit', { pool, cap: cents(cap), spent: cents(spent) });
        return { ok: false, brake: true, cap, spent: r2(spent), alerts };
      }
    } else {
      pool = video ? 'video' : 'photo'; cap = this.capInfo(video, v).cap; spent = pools[pool];
      if (spent + cost > cap + 1e-9) {
        this.sql.exec(`UPDATE day SET blocked = blocked + 1 WHERE day = ?`, day);
        if (cap > 0) raise(pool + ':hit', { pool, cap: cents(cap), spent: cents(spent) });
        return { ok: false, cap, spent: r2(spent), alerts };
      }
      // one unpaid account's own daily limit (photo edits and videos together)
      const ucap = this.userCap(v), uspent = this.userSpent(day, user);
      if (ucap > 0 && uspent + cost > ucap + 1e-9) {
        this.sql.exec(`UPDATE day SET blocked = blocked + 1, ublocked = ublocked + 1 WHERE day = ?`, day);
        raise('user', { pool, user, spent: cents(uspent), cap: cents(ucap) });
        return { ok: false, user: true, cap: ucap, spent: r2(uspent), alerts };
      }
    }
    this.sql.exec(`UPDATE day SET calls = calls + 1, credits = credits + ?, cost = cost + ?, pcost = pcost + ?, pvcost = pvcost + ? WHERE day = ?`, credits, cost, paid ? cost : 0, paid && video ? cost : 0, day);
    this.sql.exec(`INSERT INTO user_day (day, user, calls, credits, cost) VALUES (?, ?, 1, ?, ?) ON CONFLICT(day, user) DO UPDATE SET calls = calls + 1, credits = credits + excluded.credits, cost = cost + excluded.cost`, day, user, credits, cost);
    this.sql.exec(`INSERT INTO op_day (day, op, calls, cost) VALUES (?, ?, 1, ?) ON CONFLICT(day, op) DO UPDATE SET calls = calls + 1, cost = cost + excluded.cost`, day, op, cost);
    this.comfyUse(cost);
    if (Math.random() < 0.02) this.prune(day);
    if (cap > 0 && spent + cost >= cap * ALERT_AT - 1e-9) raise(pool + ':80', { pool, cap: cents(cap), spent: cents(spent + cost) });
    const c = this.comfy(); if (c && c.left < c.low) raise('comfy:low', { pool: 'comfy', left: c.left, cap: c.balance });
    return { ok: true, cap, spent: r2(spent + cost), alerts };
  }
  /* After the AI answers: a success is counted; a failure gives the booked cost and credits back (the provider doesn't charge for errors). */
  settle({ day, user, op, credits = 0, cost = 0, paid = false, success }) {
    if (success) { this.sql.exec(`UPDATE day SET ok = ok + 1 WHERE day = ?`, day); return; }
    const pc = paid ? cost : 0, pvc = paid && isVideo(op) ? cost : 0;
    this.sql.exec(`UPDATE day SET failed = failed + 1, credits = MAX(0, credits - ?), cost = MAX(0, cost - ?), pcost = MAX(0, pcost - ?), pvcost = MAX(0, pvcost - ?) WHERE day = ?`, credits, cost, pc, pvc, day);
    this.sql.exec(`UPDATE user_day SET credits = MAX(0, credits - ?), cost = MAX(0, cost - ?) WHERE day = ? AND user = ?`, credits, cost, day, user);
    this.sql.exec(`UPDATE op_day SET cost = MAX(0, cost - ?) WHERE day = ? AND op = ?`, cost, day, op);
    this.comfyUse(-cost);
  }
  /* an owner alert raised outside reserve (e.g. Comfy refused a call for lack of credit) */
  alert(day, kind, extra = {}) { return this.alertOnce(day, kind) ? [{ kind, ...extra }] : []; }
  prune(day) {
    const old = dayKey(Date.parse(day + 'T12:00:00Z') - KEEP_DAYS * 864e5);
    for (const t of ['day', 'user_day', 'op_day', 'sold']) this.sql.exec(`DELETE FROM ${t} WHERE day < ?`, old);
    this.sql.exec(`DELETE FROM vjob WHERE created < ?`, Date.now() - 7 * 864e5);
    this.sql.exec(`DELETE FROM setting WHERE k LIKE 'alert:%' AND k < ?`, 'alert:' + dayKey(Date.parse(day + 'T12:00:00Z') - 7 * 864e5));
    this.sql.exec(`DELETE FROM sub WHERE until IS NOT NULL AND until < ?`, Date.now() - 30 * 864e5);
  }
  /* AI video jobs */
  jobPut(j) { this.sql.exec(`INSERT OR REPLACE INTO vjob (id, rid, day, user, op, credits, cost, payer, state, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'running', ?)`, j.id, j.rid || null, j.day, j.user, j.op, j.credits || 0, j.cost || 0, j.payer || null, Date.now()); return this.jobGet(j.id); }
  jobGet(id) { return this.rows(`SELECT * FROM vjob WHERE id = ?`, String(id))[0] || null; }
  /* running -> done or failed, once: the first call settles the spend (a failure gives it back) and says changed */
  jobFinish(id, success) {
    const j = this.jobGet(id); if (!j || j.state !== 'running') return { changed: false, job: j };
    this.sql.exec(`UPDATE vjob SET state = ? WHERE id = ?`, success ? 'done' : 'failed', j.id);
    this.settle({ day: j.day, user: j.user, op: j.op, credits: j.credits, cost: j.cost, paid: !!j.payer?.startsWith('plan:'), success });
    return { changed: true, job: this.jobGet(id) };
  }
  stats({ today, days = 30, ...v }) {
    const from = dayKey(Date.parse(today + 'T12:00:00Z') - (days - 1) * 864e5);
    const daily = this.rows(`SELECT * FROM day WHERE day >= ? ORDER BY day`, from).map(d => ({ ...d, cost: r2(d.cost) }));
    const usersToday = this.rows(`SELECT user, calls, credits, cost FROM user_day WHERE day = ? ORDER BY cost DESC, calls DESC LIMIT 20`, today).map(u => ({ ...u, cost: r2(u.cost) }));
    const usersPeriod = this.rows(`SELECT user, SUM(calls) AS calls, SUM(credits) AS credits, SUM(cost) AS cost, COUNT(*) AS days FROM user_day WHERE day >= ? GROUP BY user ORDER BY cost DESC, calls DESC LIMIT 20`, from).map(u => ({ ...u, cost: r2(u.cost) }));
    const ops = this.rows(`SELECT op, SUM(calls) AS calls, SUM(cost) AS cost FROM op_day WHERE day >= ? GROUP BY op ORDER BY calls DESC`, from).map(o => ({ ...o, cost: r2(o.cost) }));
    const activeUsers = this.rows(`SELECT COUNT(DISTINCT user) AS n FROM user_day WHERE day >= ?`, from)[0]?.n || 0;
    const pi = this.capInfo(false, v), vi = this.capInfo(true, v), pools = this.pools(today), dt = this.dayRow(today);
    const video = { cap: vi.cap, paused: vi.paused, from: vi.from, capOverride: this.capOverride('vcap'), envCap: num(v.envVideoCap), defaultCap: DEFAULT_VIDEO_CAP_USD,
      spentToday: r2(pools.video), allToday: r2(this.videoSpent(today)), clipsToday: this.rows(`SELECT calls FROM op_day WHERE day = ? AND op = 'video'`, today)[0]?.calls || 0 };
    const photo = { ...pi, spentToday: r2(pools.photo), defaultCap: DEFAULT_DAILY_CAP_USD };
    const brake = { ...this.brakeInfo(today, v), spentToday: r2(pools.all), paidToday: r2(pools.paid), blockedToday: dt.bblocked || 0, min: BRAKE_MIN_USD, creditUsd: CREDIT_USD };
    const user = { cap: this.userCap(v), override: this.capOverride('ucap'), env: num(v.envUserCap), defaultCap: DEFAULT_USER_CAP_USD, blockedToday: dt.ublocked || 0 };
    return { today, days, from, cap: pi.cap, capOverride: this.capOverride(), envCap: num(v.envCap), defaultCap: DEFAULT_DAILY_CAP_USD, daily, usersToday, usersPeriod, ops, activeUsers, video,
      photo, user, brake, comfy: this.comfy(), subs: this.subCount(), alertAt: ALERT_AT, alerts: this.alertsOn(today) };
  }
}

/* The Durable Object itself: a tiny JSON-over-fetch wrapper around UsageStore. */
export class UsageMeter {
  constructor(ctx) { this.store = new UsageStore(ctx.storage.sql); this.fb = new FeedbackStore(ctx.storage.sql); this.buzz = new BuzzStore(ctx.storage.sql); }
  async fetch(request) {
    const path = new URL(request.url).pathname, body = request.method === 'POST' ? await request.json() : {};
    if (path.startsWith('/feedback/')) return feedbackRoute(this.fb, path, body) || json({ error: 'not found' }, 404); // Send feedback messages (see feedback.js)
    if (path.startsWith('/buzz/')) return buzzRoute(this.buzz, path, body) || json({ error: 'not found' }, 404); // Wrapped and remix-link counts (see buzz.js)
    if (path === '/reserve') return json(this.store.reserve(body));
    if (path === '/settle') { this.store.settle(body); return json({ ok: true }); }
    if (path === '/stats') return json(this.store.stats(body.today ? body : Object.fromEntries(new URL(request.url).searchParams)));
    if (path === '/cap') return json({ cap: this.store.setCap(body.cap, body.video ? 'vcap' : 'cap') });
    if (path === '/setting') return json({ value: this.store.setCap(body.value, body.key) }); // ucap, brake
    if (path === '/comfy') return json({ comfy: this.store.setComfy(body.balance, body.low) });
    if (path === '/sold') { this.store.addSold(body.day, +body.credits || 0); return json({ ok: true }); }
    if (path === '/alert') return json({ alerts: this.store.alert(body.day, body.kind, body.extra) });
    if (path === '/sub') { this.store.subSet(body.id, !!body.active, body.until); return json({ subs: this.store.subCount() }); }
    if (path === '/subs') return json({ subs: this.store.subReplace(body.list || []) });
    if (path === '/job/put') return json({ job: this.store.jobPut(body) });
    if (path === '/job/get') return json({ job: this.store.jobGet(body.id) });
    if (path === '/job/finish') return json(this.store.jobFinish(body.id, !!body.success));
    if (path === '/templates') return json({ templates: 'set' in body ? this.store.setTemplates(body.set) : this.store.templates() });
    return json({ error: 'not found' }, 404);
  }
}

/* Worker-side helpers. If the USAGE binding is missing or the meter errors, AI keeps working (logged), so an outage never blocks paying users. */
const meter = env => env.USAGE ? env.USAGE.get(env.USAGE.idFromName('global')) : null;
async function call(env, path, body) {
  const m = meter(env); if (!m) return null;
  const r = await m.fetch('https://usage' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('usage meter ' + r.status);
  return r.json();
}
/* paid: the use is paid for with bought credits (only the emergency brake applies); otherwise tester or invite credits */
export async function reserveAI(env, { user, op, credits, paid = false }) {
  const entry = { day: dayKey(), user, op, credits, cost: AI_PRICE_USD[op] ?? 0.05, paid: !!paid };
  try {
    const r = await call(env, '/reserve', { ...entry, ...capVars(env) });
    if (r?.alerts?.length) await emailOwner(env, r.alerts).catch(e => console.error('cap alert email failed', e));
    return { ok: r ? r.ok : true, user: !!r?.user, brake: !!r?.brake, entry: r ? entry : null };
  } catch (e) { console.error('usage reserve failed', e); return { ok: true, entry: null }; }
}
export async function settleAI(env, entry, success) {
  if (!entry) return;
  try { await call(env, '/settle', { ...entry, success }); } catch (e) { console.error('usage settle failed', e); }
}
export async function usageStats(env, days = 30) {
  return call(env, '/stats', { today: dayKey(), days: Math.max(1, Math.min(KEEP_DAYS, Math.round(+days) || 30)), ...capVars(env) });
}
export async function setCap(env, cap, video = false) { return call(env, '/cap', { cap, video }); }
export async function setSetting(env, key, value) { return call(env, '/setting', { key, value }); }
export async function setComfy(env, balance, low) { return call(env, '/comfy', { balance, low }); }
/* AI credits sold (a Premium AI month or a top-up pack): the emergency brake grows with them */
export async function noteSold(env, credits) { try { await call(env, '/sold', { day: dayKey(), credits }); } catch (e) { console.error('credits sold count failed', e); } }
/* The AI service refused a call for lack of Comfy credit: tell the owner (once a day) */
export async function providerOutOfCredit(env, status) {
  try { const r = await call(env, '/alert', { day: dayKey(), kind: 'comfy:out', extra: { pool: 'comfy', status } }); if (r?.alerts?.length) await emailOwner(env, r.alerts); }
  catch (e) { console.error('out-of-credit alert failed', e); }
}
/* Comfy answers 402 (or an error that mentions credit/balance) when the account has run out */
export const isOutOfCredit = (status, text = '') => status === 402 || /insufficient|credit|balance/i.test(text) && (status === 400 || status === 403 || status === 429);
/* Is this purchase record an active Premium AI subscription? Called on every record write (see putRecord in util.js). */
export async function syncSub(env, cid, rec) {
  const active = !!rec && rec.tier === 'ai' && rec.status === 'active' && (!rec.until || rec.until > Date.now());
  try { await call(env, '/sub', { id: cid, active, until: rec?.until || null }); } catch (e) { console.error('subscriber count update failed', e); }
}
export async function replaceSubs(env, list) { return call(env, '/subs', { list }); }

/* Email the owner about a cap (Resend, same key as sign-in codes). Needs ADMIN_EMAIL (a Worker variable); without it the
   alerts only show on /admin. Each kind of alert is sent at most once a day. */
const POOL = { photo: 'Unpaid AI photo edits (tester and invite credits)', video: 'Unpaid AI videos (tester)' };
export function alertText(a) {
  const usd = v => '$' + (+v).toFixed(2);
  if (a.kind === 'comfy:out') return `Comfy refused an AI call because your Comfy balance has run out. AI edits fail (customers' credits are given back) until you top up at platform.comfy.org. Turning on auto top-up there prevents this.`;
  if (a.kind === 'comfy:low') return `Your Comfy balance is getting low: about ${usd(a.left)} left by TripEdit's estimate. Top up at platform.comfy.org (or turn on auto top-up), then enter the new balance on /admin.`;
  if (a.kind === 'brake:hit') return `Paid AI use reached the emergency brake of ${usd(a.cap)} for today. This is far more than customers normally use, so it may be a bug. Paying customers are now refused until midnight India time; raise the brake on /admin if this is real use.`;
  if (a.kind === 'brake:80') return `Total AI spend today is ${usd(a.spent)}, 80% of the ${usd(a.cap)} emergency brake. Check /admin for anything unusual.`;
  if (a.kind === 'user') return `One account reached its own daily AI limit of ${usd(a.cap)} (${a.user}). Its further AI calls are refused until midnight India time. If this is the tester code, someone may be sharing it.`;
  if (a.kind.endsWith(':hit')) return `${POOL[a.pool]} hit today's cap of ${usd(a.cap)}. New ${a.pool === 'video' ? 'videos' : 'edits'} are refused until midnight India time. Raise the cap on /admin if this is real use.`;
  return `${POOL[a.pool]} have used ${usd(a.spent)} of today's ${usd(a.cap)} cap (80% or more).`;
}
async function emailOwner(env, alerts) {
  if (!env.ADMIN_EMAIL || !env.RESEND_API_KEY) return false;
  const lines = alerts.map(alertText), home = 'https://mytripedit.com';
  const k = alerts.map(a => a.kind);
  const subject = 'TripEdit AI: ' + (k.includes('comfy:out') ? 'Comfy balance ran out' : k.includes('brake:hit') ? 'emergency brake hit' : k.includes('comfy:low') ? 'Comfy balance low'
    : k.some(x => x.endsWith(':hit')) ? 'a daily cap was hit' : k.includes('user') ? 'an account hit its limit' : '80% of a daily limit used');
  const text = lines.join('\n\n') + `\n\nDashboard: ${home}/admin`;
  const r = await fetch((env.RESEND_BASE || 'https://api.resend.com') + '/emails', { method: 'POST', headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM || 'TripEdit <login@mytripedit.com>', to: String(env.ADMIN_EMAIL).split(',').map(s => s.trim()).filter(Boolean), subject, text }) });
  if (!r.ok) throw new Error('Resend ' + r.status);
  return true;
}
export const CAP_MESSAGE = 'Today’s AI edits are all used up. Please try again tomorrow. No credits were spent.';
export const BRAKE_MESSAGE = 'AI is unusually busy right now. Please try again later. No credits were spent.';
export const OUT_OF_CREDIT_MESSAGE = 'Premium AI is paused for a short while. Please try again later. No credits were spent.';
export const USER_CAP_MESSAGE = 'You’ve reached today’s AI limit for one account. Please try again tomorrow. No credits were spent.';
export const VIDEO_CAP_MESSAGE = 'Today’s AI videos are all used up. Please try again tomorrow. No credits were spent.';
/* AI video jobs (these need the USAGE binding: without it a failed clip couldn't be refunded safely, so video stays off) */
export const jobPut = (env, j) => call(env, '/job/put', j).then(r => r?.job || null);
export const jobGet = (env, id) => call(env, '/job/get', { id }).then(r => r?.job || null);
export const jobFinish = (env, id, success) => call(env, '/job/finish', { id, success });
export async function getTemplateChanges(env) { try { return (await call(env, '/templates', {}))?.templates ?? null; } catch (e) { console.error('templates read failed', e); return null; } }
export async function setTemplateChanges(env, set) { return call(env, '/templates', { set }); }
