// Premium AI spending cap and usage log, for the owner's private dashboard (/admin).
// Stored in one Durable Object ("UsageMeter", SQLite) that Cloudflare creates on deploy from wrangler.toml.
// It keeps counts only: day, operation, credits, estimated dollars, and the Stripe customer id (or "tester") per call.
// No photo, prompt or email is ever stored. Data older than KEEP_DAYS is pruned.
import { json } from './util.js';

// Estimated price per call in US dollars (Stability list prices, 1 credit = $0.01; unchanged since the move to Comfy). Rounded up so the cap errs safe.
// video: one 5-second 720p clip from Seedance 1.0 Pro Fast on Comfy ($1 per million video tokens; 720x1280 x 24 fps x 5 s / 1024
// = 108,000 tokens = $0.108), booked as $0.12.
export const AI_PRICE_USD = { remove: 0.05, replace: 0.05, background: 0.05, expand: 0.04, upscale: 0.02, restore: 0.40, aistyle: 0.05, sky: 0.05, video: 0.12 };
export const DEFAULT_DAILY_CAP_USD = 5;
// AI videos have their own daily limit, so a few clips can't use up the photo edits' budget (and the other way round).
export const DEFAULT_VIDEO_CAP_USD = 3;
// Launch safety (Dec 14): each cap grows with the number of active Premium AI subscribers. The amounts above become the floor,
// and the cap is max(floor, per-subscriber amount x subscribers). A Premium AI user can spend at most 60 credits a month
// (~$3 of photo edits, ~$0.10 a day on average), so $0.20 a day each leaves 2x room for busy days; videos (10 credits, $0.12
// a clip) average under $0.03 a day each, so $0.05. Both can be changed on /admin or with the Worker variables below.
export const DEFAULT_PER_SUB_USD = 0.20;        // AI_CAP_PER_SUB_USD
export const DEFAULT_VIDEO_PER_SUB_USD = 0.05;  // AI_VIDEO_CAP_PER_SUB_USD
// No single account (a subscriber, an invite wallet, or "tester", which everyone with the tester code shares) can spend more
// than this a day on photo edits and videos together, so one account can't drain the pool. 0 turns it off.
export const DEFAULT_USER_CAP_USD = 3;          // AI_USER_DAILY_CAP_USD
export const ALERT_AT = 0.8;                    // warn the owner when a cap is 80% used
const VIDEO_OPS = ['video'];
const isVideo = op => VIDEO_OPS.includes(op);
const KEEP_DAYS = 120;
const IST = 5.5 * 3600e3; // a "day" runs midnight to midnight India time

export const dayKey = (now = Date.now()) => new Date(now + IST).toISOString().slice(0, 10);
const num = v => (v === null || v === undefined || v === '' || !Number.isFinite(+v) || +v < 0) ? null : +v;
const r2 = v => Math.round(v * 1e4) / 1e4;
const cents = v => Math.round(v * 100) / 100;
/* The Worker variables the meter reads, in one object (the DO can't see env itself). */
export const capVars = env => ({ envCap: env.AI_DAILY_CAP_USD, envVideoCap: env.AI_VIDEO_DAILY_CAP_USD, envPerSub: env.AI_CAP_PER_SUB_USD,
  envVideoPerSub: env.AI_VIDEO_CAP_PER_SUB_USD, envUserCap: env.AI_USER_DAILY_CAP_USD });

/* The counting logic, given a Durable Object SQL handle (ctx.storage.sql). Every method is synchronous, so a call can't interleave with another. */
export class UsageStore {
  constructor(sql) {
    this.sql = sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS day (day TEXT PRIMARY KEY, calls INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0, credits INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS user_day (day TEXT NOT NULL, user TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, credits INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0, PRIMARY KEY (day, user))`);
    sql.exec(`CREATE TABLE IF NOT EXISTS op_day (day TEXT NOT NULL, op TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0, PRIMARY KEY (day, op))`);
    sql.exec(`CREATE TABLE IF NOT EXISTS setting (k TEXT PRIMARY KEY, v TEXT)`);
    // AI video jobs: what was booked for each clip, so a failed clip is refunded exactly once however often the app asks
    // Active Premium AI subscribers (purchase id -> paid-until time, null = until cancelled), kept in step by putRecord.
    sql.exec(`CREATE TABLE IF NOT EXISTS sub (id TEXT PRIMARY KEY, until INTEGER, updated INTEGER NOT NULL)`);
    try { sql.exec(`ALTER TABLE day ADD COLUMN ublocked INTEGER NOT NULL DEFAULT 0`); } catch (e) { } // calls stopped by the per-account limit
    sql.exec(`CREATE TABLE IF NOT EXISTS vjob (id TEXT PRIMARY KEY, rid TEXT, day TEXT NOT NULL, user TEXT NOT NULL, op TEXT NOT NULL, credits INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0, payer TEXT, state TEXT NOT NULL DEFAULT 'running', created INTEGER NOT NULL)`);
  }
  rows(q, ...b) { return [...this.sql.exec(q, ...b)]; }
  capOverride(k = 'cap') { const r = this.rows(`SELECT v FROM setting WHERE k = ?`, k)[0]; return r ? num(r.v) : null; }
  setting(k) { return this.capOverride(k); }
  setCap(v, k = 'cap') { const c = num(v); if (c === null) this.sql.exec(`DELETE FROM setting WHERE k = ?`, k); else this.sql.exec(`INSERT INTO setting (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, k, String(c)); return c; }
  /* Today's cap for photo edits or videos: max(floor, per-subscriber x subscribers). A floor of $0 pauses that kind of AI. */
  capInfo(video, v = {}, now = Date.now()) {
    const k = video ? 'vcap' : 'cap', pk = video ? 'vpsub' : 'psub';
    const floor = this.capOverride(k) ?? num(video ? v.envVideoCap : v.envCap) ?? (video ? DEFAULT_VIDEO_CAP_USD : DEFAULT_DAILY_CAP_USD);
    const perSub = this.capOverride(pk) ?? num(video ? v.envVideoPerSub : v.envPerSub) ?? (video ? DEFAULT_VIDEO_PER_SUB_USD : DEFAULT_PER_SUB_USD);
    const subs = this.subCount(now), scaled = cents(perSub * subs);
    return { cap: floor === 0 ? 0 : Math.max(floor, scaled), floor, perSub, subs, scaled, paused: floor === 0,
      floorFrom: this.capOverride(k) !== null ? 'admin' : num(video ? v.envVideoCap : v.envCap) !== null ? 'env' : 'default',
      perSubFrom: this.capOverride(pk) !== null ? 'admin' : num(video ? v.envVideoPerSub : v.envPerSub) !== null ? 'env' : 'default' };
  }
  userCap(v = {}) { return this.capOverride('ucap') ?? num(v.envUserCap) ?? DEFAULT_USER_CAP_USD; }
  videoCap(envVideoCap, v = {}) { return this.capInfo(true, { ...v, envVideoCap }).cap; }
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
  videoSpent(day) { return this.rows(`SELECT SUM(cost) AS c FROM op_day WHERE day = ? AND op IN (${VIDEO_OPS.map(() => '?').join(',')})`, day, ...VIDEO_OPS)[0]?.c || 0; }
  /* trend template changes made on the dashboard: {featured, hidden, add}, stored as JSON */
  templates() { const r = this.rows(`SELECT v FROM setting WHERE k = 'templates'`)[0]; try { return r ? JSON.parse(r.v) : null; } catch (e) { return null; } }
  setTemplates(v) { if (v == null) this.sql.exec(`DELETE FROM setting WHERE k = 'templates'`); else this.sql.exec(`INSERT INTO setting (k, v) VALUES ('templates', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, JSON.stringify(v)); return this.templates(); }
  cap(envCap, v = {}) { return this.capInfo(false, { ...v, envCap }).cap; }
  spent(day) { return this.rows(`SELECT cost FROM day WHERE day = ?`, day)[0]?.cost || 0; }
  ensure(day) { this.sql.exec(`INSERT OR IGNORE INTO day (day) VALUES (?)`, day); }

  /* Before calling the AI: book the estimated cost if it fits under today's cap, else count a blocked call. */
  reserve({ day, user, op, credits = 0, cost = 0, ...v }) {
    // photo edits and AI videos each have their own cap; the day's totals (and the dashboard chart) include both
    const video = isVideo(op), vs = this.videoSpent(day), pool = video ? 'video' : 'photo';
    const cap = this.capInfo(video, v).cap, spent = video ? vs : Math.max(0, this.spent(day) - vs);
    const alerts = [], raise = (kind, extra) => { if (this.alertOnce(day, kind)) alerts.push({ kind, pool, cap: cents(cap), ...extra }); };
    this.ensure(day);
    if (spent + cost > cap + 1e-9) {
      this.sql.exec(`UPDATE day SET blocked = blocked + 1 WHERE day = ?`, day);
      if (cap > 0) raise(pool + ':hit', { spent: cents(spent) });
      return { ok: false, cap, spent: r2(spent), alerts };
    }
    // one account's own daily limit (photo edits and videos together)
    const ucap = this.userCap(v), uspent = this.userSpent(day, user);
    if (ucap > 0 && uspent + cost > ucap + 1e-9) {
      this.sql.exec(`UPDATE day SET blocked = blocked + 1, ublocked = ublocked + 1 WHERE day = ?`, day);
      raise('user', { user, spent: cents(uspent), cap: cents(ucap) });
      return { ok: false, user: true, cap: ucap, spent: r2(uspent), alerts };
    }
    this.sql.exec(`UPDATE day SET calls = calls + 1, credits = credits + ?, cost = cost + ? WHERE day = ?`, credits, cost, day);
    this.sql.exec(`INSERT INTO user_day (day, user, calls, credits, cost) VALUES (?, ?, 1, ?, ?) ON CONFLICT(day, user) DO UPDATE SET calls = calls + 1, credits = credits + excluded.credits, cost = cost + excluded.cost`, day, user, credits, cost);
    this.sql.exec(`INSERT INTO op_day (day, op, calls, cost) VALUES (?, ?, 1, ?) ON CONFLICT(day, op) DO UPDATE SET calls = calls + 1, cost = cost + excluded.cost`, day, op, cost);
    if (Math.random() < 0.02) this.prune(day);
    if (cap > 0 && spent + cost >= cap * ALERT_AT - 1e-9) raise(pool + ':80', { spent: cents(spent + cost) });
    return { ok: true, cap, spent: r2(spent + cost), alerts };
  }
  /* After the AI answers: a success is counted; a failure gives the booked cost and credits back (the provider doesn't charge for errors). */
  settle({ day, user, op, credits = 0, cost = 0, success }) {
    if (success) { this.sql.exec(`UPDATE day SET ok = ok + 1 WHERE day = ?`, day); return; }
    this.sql.exec(`UPDATE day SET failed = failed + 1, credits = MAX(0, credits - ?), cost = MAX(0, cost - ?) WHERE day = ?`, credits, cost, day);
    this.sql.exec(`UPDATE user_day SET credits = MAX(0, credits - ?), cost = MAX(0, cost - ?) WHERE day = ? AND user = ?`, credits, cost, day, user);
    this.sql.exec(`UPDATE op_day SET cost = MAX(0, cost - ?) WHERE day = ? AND op = ?`, cost, day, op);
  }
  prune(day) {
    const old = dayKey(Date.parse(day + 'T12:00:00Z') - KEEP_DAYS * 864e5);
    for (const t of ['day', 'user_day', 'op_day']) this.sql.exec(`DELETE FROM ${t} WHERE day < ?`, old);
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
    this.settle({ day: j.day, user: j.user, op: j.op, credits: j.credits, cost: j.cost, success });
    return { changed: true, job: this.jobGet(id) };
  }
  stats({ today, days = 30, ...v }) {
    const from = dayKey(Date.parse(today + 'T12:00:00Z') - (days - 1) * 864e5);
    const daily = this.rows(`SELECT * FROM day WHERE day >= ? ORDER BY day`, from).map(d => ({ ...d, cost: r2(d.cost) }));
    const usersToday = this.rows(`SELECT user, calls, credits, cost FROM user_day WHERE day = ? ORDER BY cost DESC, calls DESC LIMIT 20`, today).map(u => ({ ...u, cost: r2(u.cost) }));
    const usersPeriod = this.rows(`SELECT user, SUM(calls) AS calls, SUM(credits) AS credits, SUM(cost) AS cost, COUNT(*) AS days FROM user_day WHERE day >= ? GROUP BY user ORDER BY cost DESC, calls DESC LIMIT 20`, from).map(u => ({ ...u, cost: r2(u.cost) }));
    const ops = this.rows(`SELECT op, SUM(calls) AS calls, SUM(cost) AS cost FROM op_day WHERE day >= ? GROUP BY op ORDER BY calls DESC`, from).map(o => ({ ...o, cost: r2(o.cost) }));
    const activeUsers = this.rows(`SELECT COUNT(DISTINCT user) AS n FROM user_day WHERE day >= ?`, from)[0]?.n || 0;
    const pi = this.capInfo(false, v), vi = this.capInfo(true, v), vs = this.videoSpent(today), dt = this.rows(`SELECT cost, ublocked FROM day WHERE day = ?`, today)[0] || { cost: 0, ublocked: 0 };
    const video = { cap: vi.cap, capOverride: this.capOverride('vcap'), envCap: num(v.envVideoCap), defaultCap: DEFAULT_VIDEO_CAP_USD, spentToday: r2(vs),
      clipsToday: this.rows(`SELECT calls FROM op_day WHERE day = ? AND op = 'video'`, today)[0]?.calls || 0, ...vi, defaultPerSub: DEFAULT_VIDEO_PER_SUB_USD };
    const photo = { ...pi, spentToday: r2(Math.max(0, dt.cost - vs)), defaultCap: DEFAULT_DAILY_CAP_USD, defaultPerSub: DEFAULT_PER_SUB_USD };
    const user = { cap: this.userCap(v), override: this.capOverride('ucap'), env: num(v.envUserCap), defaultCap: DEFAULT_USER_CAP_USD, blockedToday: dt.ublocked || 0 };
    return { today, days, from, cap: pi.cap, capOverride: this.capOverride(), envCap: num(v.envCap), defaultCap: DEFAULT_DAILY_CAP_USD, daily, usersToday, usersPeriod, ops, activeUsers, video,
      photo, user, subs: pi.subs, alertAt: ALERT_AT, alerts: this.alertsOn(today) };
  }
}

/* The Durable Object itself: a tiny JSON-over-fetch wrapper around UsageStore. */
export class UsageMeter {
  constructor(ctx) { this.store = new UsageStore(ctx.storage.sql); }
  async fetch(request) {
    const path = new URL(request.url).pathname, body = request.method === 'POST' ? await request.json() : {};
    if (path === '/reserve') return json(this.store.reserve(body));
    if (path === '/settle') { this.store.settle(body); return json({ ok: true }); }
    if (path === '/stats') return json(this.store.stats(body.today ? body : Object.fromEntries(new URL(request.url).searchParams)));
    if (path === '/cap') return json({ cap: this.store.setCap(body.cap, body.video ? 'vcap' : 'cap') });
    if (path === '/setting') return json({ value: this.store.setCap(body.value, body.key) }); // psub, vpsub, ucap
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
export async function reserveAI(env, { user, op, credits }) {
  const entry = { day: dayKey(), user, op, credits, cost: AI_PRICE_USD[op] ?? 0.05 };
  try {
    const r = await call(env, '/reserve', { ...entry, ...capVars(env) });
    if (r?.alerts?.length) await emailOwner(env, r.alerts).catch(e => console.error('cap alert email failed', e));
    return { ok: r ? r.ok : true, user: !!r?.user, entry: r ? entry : null };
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
/* Is this purchase record an active Premium AI subscription? Called on every record write (see putRecord in util.js). */
export async function syncSub(env, cid, rec) {
  const active = !!rec && rec.tier === 'ai' && rec.status === 'active' && (!rec.until || rec.until > Date.now());
  try { await call(env, '/sub', { id: cid, active, until: rec?.until || null }); } catch (e) { console.error('subscriber count update failed', e); }
}
export async function replaceSubs(env, list) { return call(env, '/subs', { list }); }

/* Email the owner about a cap (Resend, same key as sign-in codes). Needs ADMIN_EMAIL (a Worker variable); without it the
   alerts only show on /admin. Each kind of alert is sent at most once a day. */
const POOL = { photo: 'AI photo edits', video: 'AI videos' };
export function alertText(a) {
  const usd = v => '$' + (+v).toFixed(2);
  if (a.kind === 'user') return `One account reached its own daily AI limit of ${usd(a.cap)} (${a.user}). Its further AI calls are refused until midnight India time. If this is the tester code, someone may be sharing it.`;
  if (a.kind.endsWith(':hit')) return `${POOL[a.pool]} hit today's cap of ${usd(a.cap)}. New ${a.pool === 'video' ? 'videos' : 'edits'} are refused until midnight India time. Raise the cap on /admin if this is real use.`;
  return `${POOL[a.pool]} have used ${usd(a.spent)} of today's ${usd(a.cap)} cap (80% or more).`;
}
async function emailOwner(env, alerts) {
  if (!env.ADMIN_EMAIL || !env.RESEND_API_KEY) return false;
  const lines = alerts.map(alertText), home = 'https://mytripedit.com';
  const subject = 'TripEdit AI spending: ' + (alerts.some(a => a.kind !== 'user' && a.kind.endsWith(':hit')) ? 'a daily cap was hit' : alerts.some(a => a.kind === 'user') ? 'an account hit its limit' : '80% of a daily cap used');
  const text = lines.join('\n\n') + `\n\nDashboard: ${home}/admin`;
  const r = await fetch((env.RESEND_BASE || 'https://api.resend.com') + '/emails', { method: 'POST', headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM || 'TripEdit <login@mytripedit.com>', to: String(env.ADMIN_EMAIL).split(',').map(s => s.trim()).filter(Boolean), subject, text }) });
  if (!r.ok) throw new Error('Resend ' + r.status);
  return true;
}
export const CAP_MESSAGE = 'Today’s AI edits are all used up. Please try again tomorrow. No credits were spent.';
export const USER_CAP_MESSAGE = 'You’ve reached today’s AI limit for one account. Please try again tomorrow. No credits were spent.';
export const VIDEO_CAP_MESSAGE = 'Today’s AI videos are all used up. Please try again tomorrow. No credits were spent.';
/* AI video jobs (these need the USAGE binding: without it a failed clip couldn't be refunded safely, so video stays off) */
export const jobPut = (env, j) => call(env, '/job/put', j).then(r => r?.job || null);
export const jobGet = (env, id) => call(env, '/job/get', { id }).then(r => r?.job || null);
export const jobFinish = (env, id, success) => call(env, '/job/finish', { id, success });
export async function getTemplateChanges(env) { try { return (await call(env, '/templates', {}))?.templates ?? null; } catch (e) { console.error('templates read failed', e); return null; } }
export async function setTemplateChanges(env, set) { return call(env, '/templates', { set }); }
