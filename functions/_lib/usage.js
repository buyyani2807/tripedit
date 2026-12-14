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
const VIDEO_OPS = ['video'];
const isVideo = op => VIDEO_OPS.includes(op);
const KEEP_DAYS = 120;
const IST = 5.5 * 3600e3; // a "day" runs midnight to midnight India time

export const dayKey = (now = Date.now()) => new Date(now + IST).toISOString().slice(0, 10);
const num = v => (v === null || v === undefined || v === '' || !Number.isFinite(+v) || +v < 0) ? null : +v;
const r2 = v => Math.round(v * 1e4) / 1e4;

/* The counting logic, given a Durable Object SQL handle (ctx.storage.sql). Every method is synchronous, so a call can't interleave with another. */
export class UsageStore {
  constructor(sql) {
    this.sql = sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS day (day TEXT PRIMARY KEY, calls INTEGER NOT NULL DEFAULT 0, ok INTEGER NOT NULL DEFAULT 0, failed INTEGER NOT NULL DEFAULT 0, blocked INTEGER NOT NULL DEFAULT 0, credits INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS user_day (day TEXT NOT NULL, user TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, credits INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0, PRIMARY KEY (day, user))`);
    sql.exec(`CREATE TABLE IF NOT EXISTS op_day (day TEXT NOT NULL, op TEXT NOT NULL, calls INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0, PRIMARY KEY (day, op))`);
    sql.exec(`CREATE TABLE IF NOT EXISTS setting (k TEXT PRIMARY KEY, v TEXT)`);
    // AI video jobs: what was booked for each clip, so a failed clip is refunded exactly once however often the app asks
    sql.exec(`CREATE TABLE IF NOT EXISTS vjob (id TEXT PRIMARY KEY, rid TEXT, day TEXT NOT NULL, user TEXT NOT NULL, op TEXT NOT NULL, credits INTEGER NOT NULL DEFAULT 0, cost REAL NOT NULL DEFAULT 0, payer TEXT, state TEXT NOT NULL DEFAULT 'running', created INTEGER NOT NULL)`);
  }
  rows(q, ...b) { return [...this.sql.exec(q, ...b)]; }
  capOverride(k = 'cap') { const r = this.rows(`SELECT v FROM setting WHERE k = ?`, k)[0]; return r ? num(r.v) : null; }
  setCap(v, k = 'cap') { const c = num(v); if (c === null) this.sql.exec(`DELETE FROM setting WHERE k = ?`, k); else this.sql.exec(`INSERT INTO setting (k, v) VALUES (?, ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, k, String(c)); return c; }
  videoCap(envVideoCap) { return this.capOverride('vcap') ?? num(envVideoCap) ?? DEFAULT_VIDEO_CAP_USD; }
  videoSpent(day) { return this.rows(`SELECT SUM(cost) AS c FROM op_day WHERE day = ? AND op IN (${VIDEO_OPS.map(() => '?').join(',')})`, day, ...VIDEO_OPS)[0]?.c || 0; }
  /* trend template changes made on the dashboard: {featured, hidden, add}, stored as JSON */
  templates() { const r = this.rows(`SELECT v FROM setting WHERE k = 'templates'`)[0]; try { return r ? JSON.parse(r.v) : null; } catch (e) { return null; } }
  setTemplates(v) { if (v == null) this.sql.exec(`DELETE FROM setting WHERE k = 'templates'`); else this.sql.exec(`INSERT INTO setting (k, v) VALUES ('templates', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, JSON.stringify(v)); return this.templates(); }
  cap(envCap) { return this.capOverride() ?? num(envCap) ?? DEFAULT_DAILY_CAP_USD; }
  spent(day) { return this.rows(`SELECT cost FROM day WHERE day = ?`, day)[0]?.cost || 0; }
  ensure(day) { this.sql.exec(`INSERT OR IGNORE INTO day (day) VALUES (?)`, day); }

  /* Before calling the AI: book the estimated cost if it fits under today's cap, else count a blocked call. */
  reserve({ day, user, op, credits = 0, cost = 0, envCap, envVideoCap }) {
    // photo edits and AI videos each have their own cap; the day's totals (and the dashboard chart) include both
    const video = isVideo(op), vs = this.videoSpent(day);
    const cap = video ? this.videoCap(envVideoCap) : this.cap(envCap), spent = video ? vs : Math.max(0, this.spent(day) - vs);
    this.ensure(day);
    if (spent + cost > cap + 1e-9) { this.sql.exec(`UPDATE day SET blocked = blocked + 1 WHERE day = ?`, day); return { ok: false, cap, spent: r2(spent) }; }
    this.sql.exec(`UPDATE day SET calls = calls + 1, credits = credits + ?, cost = cost + ? WHERE day = ?`, credits, cost, day);
    this.sql.exec(`INSERT INTO user_day (day, user, calls, credits, cost) VALUES (?, ?, 1, ?, ?) ON CONFLICT(day, user) DO UPDATE SET calls = calls + 1, credits = credits + excluded.credits, cost = cost + excluded.cost`, day, user, credits, cost);
    this.sql.exec(`INSERT INTO op_day (day, op, calls, cost) VALUES (?, ?, 1, ?) ON CONFLICT(day, op) DO UPDATE SET calls = calls + 1, cost = cost + excluded.cost`, day, op, cost);
    if (Math.random() < 0.02) this.prune(day);
    return { ok: true, cap, spent: r2(spent + cost) };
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
  stats({ today, days = 30, envCap, envVideoCap }) {
    const from = dayKey(Date.parse(today + 'T12:00:00Z') - (days - 1) * 864e5);
    const daily = this.rows(`SELECT * FROM day WHERE day >= ? ORDER BY day`, from).map(d => ({ ...d, cost: r2(d.cost) }));
    const usersToday = this.rows(`SELECT user, calls, credits, cost FROM user_day WHERE day = ? ORDER BY cost DESC, calls DESC LIMIT 20`, today).map(u => ({ ...u, cost: r2(u.cost) }));
    const usersPeriod = this.rows(`SELECT user, SUM(calls) AS calls, SUM(credits) AS credits, SUM(cost) AS cost, COUNT(*) AS days FROM user_day WHERE day >= ? GROUP BY user ORDER BY cost DESC, calls DESC LIMIT 20`, from).map(u => ({ ...u, cost: r2(u.cost) }));
    const ops = this.rows(`SELECT op, SUM(calls) AS calls, SUM(cost) AS cost FROM op_day WHERE day >= ? GROUP BY op ORDER BY calls DESC`, from).map(o => ({ ...o, cost: r2(o.cost) }));
    const activeUsers = this.rows(`SELECT COUNT(DISTINCT user) AS n FROM user_day WHERE day >= ?`, from)[0]?.n || 0;
    const video = { cap: this.videoCap(envVideoCap), capOverride: this.capOverride('vcap'), envCap: num(envVideoCap), defaultCap: DEFAULT_VIDEO_CAP_USD, spentToday: r2(this.videoSpent(today)),
      clipsToday: this.rows(`SELECT calls FROM op_day WHERE day = ? AND op = 'video'`, today)[0]?.calls || 0 };
    return { today, days, from, cap: this.cap(envCap), capOverride: this.capOverride(), envCap: num(envCap), defaultCap: DEFAULT_DAILY_CAP_USD, daily, usersToday, usersPeriod, ops, activeUsers, video };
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
    const r = await call(env, '/reserve', { ...entry, envCap: env.AI_DAILY_CAP_USD, envVideoCap: env.AI_VIDEO_DAILY_CAP_USD });
    return { ok: r ? r.ok : true, entry: r ? entry : null };
  } catch (e) { console.error('usage reserve failed', e); return { ok: true, entry: null }; }
}
export async function settleAI(env, entry, success) {
  if (!entry) return;
  try { await call(env, '/settle', { ...entry, success }); } catch (e) { console.error('usage settle failed', e); }
}
export async function usageStats(env, days = 30) {
  return call(env, '/stats', { today: dayKey(), days: Math.max(1, Math.min(KEEP_DAYS, Math.round(+days) || 30)), envCap: env.AI_DAILY_CAP_USD, envVideoCap: env.AI_VIDEO_DAILY_CAP_USD });
}
export async function setCap(env, cap, video = false) { return call(env, '/cap', { cap, video }); }
export const CAP_MESSAGE = 'Today’s AI edits are all used up. Please try again tomorrow. No credits were spent.';
export const VIDEO_CAP_MESSAGE = 'Today’s AI videos are all used up. Please try again tomorrow. No credits were spent.';
/* AI video jobs (these need the USAGE binding: without it a failed clip couldn't be refunded safely, so video stays off) */
export const jobPut = (env, j) => call(env, '/job/put', j).then(r => r?.job || null);
export const jobGet = (env, id) => call(env, '/job/get', { id }).then(r => r?.job || null);
export const jobFinish = (env, id, success) => call(env, '/job/finish', { id, success });
export async function getTemplateChanges(env) { try { return (await call(env, '/templates', {}))?.templates ?? null; } catch (e) { console.error('templates read failed', e); return null; } }
export async function setTemplateChanges(env, set) { return call(env, '/templates', { set }); }
