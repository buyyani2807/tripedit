// Premium AI spending cap and usage log, for the owner's private dashboard (/admin).
// Stored in one Durable Object ("UsageMeter", SQLite) that Cloudflare creates on deploy from wrangler.toml.
// It keeps counts only: day, operation, credits, estimated dollars, and the Stripe customer id (or "tester") per call.
// No photo, prompt or email is ever stored. Data older than KEEP_DAYS is pruned.
import { json } from './util.js';

// Estimated price per call in US dollars (Stability list prices, 1 credit = $0.01; unchanged since the move to Comfy). Rounded up so the cap errs safe.
export const AI_PRICE_USD = { remove: 0.05, replace: 0.05, background: 0.05, expand: 0.04, upscale: 0.02, restore: 0.40, aistyle: 0.05, sky: 0.05 };
export const DEFAULT_DAILY_CAP_USD = 5;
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
  }
  rows(q, ...b) { return [...this.sql.exec(q, ...b)]; }
  capOverride() { const r = this.rows(`SELECT v FROM setting WHERE k = 'cap'`)[0]; return r ? num(r.v) : null; }
  setCap(v) { const c = num(v); if (c === null) this.sql.exec(`DELETE FROM setting WHERE k = 'cap'`); else this.sql.exec(`INSERT INTO setting (k, v) VALUES ('cap', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, String(c)); return c; }
  /* trend template changes made on the dashboard: {featured, hidden, add}, stored as JSON */
  templates() { const r = this.rows(`SELECT v FROM setting WHERE k = 'templates'`)[0]; try { return r ? JSON.parse(r.v) : null; } catch (e) { return null; } }
  setTemplates(v) { if (v == null) this.sql.exec(`DELETE FROM setting WHERE k = 'templates'`); else this.sql.exec(`INSERT INTO setting (k, v) VALUES ('templates', ?) ON CONFLICT(k) DO UPDATE SET v = excluded.v`, JSON.stringify(v)); return this.templates(); }
  cap(envCap) { return this.capOverride() ?? num(envCap) ?? DEFAULT_DAILY_CAP_USD; }
  spent(day) { return this.rows(`SELECT cost FROM day WHERE day = ?`, day)[0]?.cost || 0; }
  ensure(day) { this.sql.exec(`INSERT OR IGNORE INTO day (day) VALUES (?)`, day); }

  /* Before calling the AI: book the estimated cost if it fits under today's cap, else count a blocked call. */
  reserve({ day, user, op, credits = 0, cost = 0, envCap }) {
    const cap = this.cap(envCap), spent = this.spent(day);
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
  }
  stats({ today, days = 30, envCap }) {
    const from = dayKey(Date.parse(today + 'T12:00:00Z') - (days - 1) * 864e5);
    const daily = this.rows(`SELECT * FROM day WHERE day >= ? ORDER BY day`, from).map(d => ({ ...d, cost: r2(d.cost) }));
    const usersToday = this.rows(`SELECT user, calls, credits, cost FROM user_day WHERE day = ? ORDER BY cost DESC, calls DESC LIMIT 20`, today).map(u => ({ ...u, cost: r2(u.cost) }));
    const usersPeriod = this.rows(`SELECT user, SUM(calls) AS calls, SUM(credits) AS credits, SUM(cost) AS cost, COUNT(*) AS days FROM user_day WHERE day >= ? GROUP BY user ORDER BY cost DESC, calls DESC LIMIT 20`, from).map(u => ({ ...u, cost: r2(u.cost) }));
    const ops = this.rows(`SELECT op, SUM(calls) AS calls, SUM(cost) AS cost FROM op_day WHERE day >= ? GROUP BY op ORDER BY calls DESC`, from).map(o => ({ ...o, cost: r2(o.cost) }));
    const activeUsers = this.rows(`SELECT COUNT(DISTINCT user) AS n FROM user_day WHERE day >= ?`, from)[0]?.n || 0;
    return { today, days, from, cap: this.cap(envCap), capOverride: this.capOverride(), envCap: num(envCap), defaultCap: DEFAULT_DAILY_CAP_USD, daily, usersToday, usersPeriod, ops, activeUsers };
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
    if (path === '/cap') return json({ cap: this.store.setCap(body.cap) });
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
    const r = await call(env, '/reserve', { ...entry, envCap: env.AI_DAILY_CAP_USD });
    return { ok: r ? r.ok : true, entry: r ? entry : null };
  } catch (e) { console.error('usage reserve failed', e); return { ok: true, entry: null }; }
}
export async function settleAI(env, entry, success) {
  if (!entry) return;
  try { await call(env, '/settle', { ...entry, success }); } catch (e) { console.error('usage settle failed', e); }
}
export async function usageStats(env, days = 30) {
  return call(env, '/stats', { today: dayKey(), days: Math.max(1, Math.min(KEEP_DAYS, Math.round(+days) || 30)), envCap: env.AI_DAILY_CAP_USD });
}
export async function setCap(env, cap) { return call(env, '/cap', { cap }); }
export const CAP_MESSAGE = 'Today’s AI edits are all used up. Please try again tomorrow. No credits were spent.';
export async function getTemplateChanges(env) { try { return (await call(env, '/templates', {}))?.templates ?? null; } catch (e) { console.error('templates read failed', e); return null; } }
export async function setTemplateChanges(env, set) { return call(env, '/templates', { set }); }
