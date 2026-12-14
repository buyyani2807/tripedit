// TripEdit accounts: sign in with Google or a 6-digit email code, so Premium and AI credits follow the person to a new phone,
// and a credit history ("AI enhance 8 · Sky swap 1 · AI video 10", with dates) can be shown.
// Stored in one SQLite Durable Object ("Accounts") that Cloudflare creates on deploy. It holds: the email address (and Google's
// account number) of people who sign in, which purchase records belong to them, and one line per credit spent, refunded or
// granted (time, tool, credits, balance after). Never a photo, video, prompt or file name. Photos and projects stay on the phone.
import { json, signToken, readToken } from './util.js';

const SESSION_DAYS = 180;
const CODE_MINUTES = 10, CODE_TRIES = 5;
export const EMAIL_LIMITS = { perEmailGapSec: 60, perEmailDay: 5, perIpDay: 10, dailyDefault: 90 }; // Resend's free plan: 100 a day
const KEEP_LEDGER_DAYS = 400;
const IST = 5.5 * 3600e3;
const dayKey = (now = Date.now()) => new Date(now + IST).toISOString().slice(0, 10);
export const cleanEmail = e => { const s = String(e || '').trim().toLowerCase(); return s.length <= 254 && /^[^\s@<>()",;:]+@[^\s@<>()",;:]+\.[a-z]{2,}$/.test(s) ? s : null; };
const newId = () => 'acc_' + [...crypto.getRandomValues(new Uint8Array(12))].map(b => b.toString(16).padStart(2, '0')).join('');

/* The storage logic, given a Durable Object SQL handle. Every method is synchronous, so calls can't interleave. */
export class AccountStore {
  constructor(sql) {
    this.sql = sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS account (id TEXT PRIMARY KEY, email TEXT, google TEXT, name TEXT, ver INTEGER NOT NULL DEFAULT 1, created INTEGER NOT NULL, seen INTEGER NOT NULL)`);
    sql.exec(`CREATE UNIQUE INDEX IF NOT EXISTS account_email ON account (email)`);
    sql.exec(`CREATE UNIQUE INDEX IF NOT EXISTS account_google ON account (google)`);
    // owner: a purchase record ("cid", e.g. cus_... or rzp_sub_...) or an invite-credit wallet ("ref:CODE")
    sql.exec(`CREATE TABLE IF NOT EXISTS link (owner TEXT PRIMARY KEY, account TEXT NOT NULL, linked INTEGER NOT NULL)`);
    sql.exec(`CREATE INDEX IF NOT EXISTS link_account ON link (account)`);
    // credits: minus for a spend, plus for a refund or invite reward; op 'grant' sets the balance (a new month of Premium AI)
    sql.exec(`CREATE TABLE IF NOT EXISTS ledger (id INTEGER PRIMARY KEY AUTOINCREMENT, owner TEXT NOT NULL, ts INTEGER NOT NULL, op TEXT NOT NULL, credits INTEGER NOT NULL, left_after INTEGER, note TEXT)`);
    sql.exec(`CREATE INDEX IF NOT EXISTS ledger_owner ON ledger (owner, ts)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS code (email TEXT PRIMARY KEY, hash TEXT NOT NULL, exp INTEGER NOT NULL, tries INTEGER NOT NULL DEFAULT 0)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS sendlog (k TEXT NOT NULL, day TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, last INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (k, day))`);
  }
  rows(q, ...b) { return [...this.sql.exec(q, ...b)]; }
  get(id) { return this.rows(`SELECT * FROM account WHERE id = ?`, String(id))[0] || null; }

  /* Google: find by Google account number, else by the (Google-verified) email, else make a new account */
  signInGoogle({ sub, email, name, now = Date.now() }) {
    let a = this.rows(`SELECT * FROM account WHERE google = ?`, sub)[0] || (email && this.rows(`SELECT * FROM account WHERE email = ?`, email)[0]);
    if (a) this.sql.exec(`UPDATE account SET google = ?, email = COALESCE(?, email), name = COALESCE(?, name), seen = ? WHERE id = ?`, sub, email || null, name || null, now, a.id);
    else { const id = newId(); this.sql.exec(`INSERT INTO account (id, email, google, name, created, seen) VALUES (?, ?, ?, ?, ?, ?)`, id, email || null, sub, name || null, now, now); a = { id }; }
    return { account: this.get(a.id) };
  }
  /* Email codes: rate limits first (per address, per network, and across TripEdit), then remember the code's hash */
  codeStart({ email, hash, ip, now = Date.now(), dailyMax = EMAIL_LIMITS.dailyDefault }) {
    const day = dayKey(now), L = EMAIL_LIMITS, n = k => this.rows(`SELECT n, last FROM sendlog WHERE k = ? AND day = ?`, k, day)[0] || { n: 0, last: 0 };
    const e = n('e:' + email), i = n('i:' + ip), all = n('all');
    if (now - e.last < L.perEmailGapSec * 1000) return { ok: false, status: 429, error: 'A code was just sent. Please wait a minute and check your inbox (and spam).' };
    if (e.n >= L.perEmailDay || i.n >= L.perIpDay) return { ok: false, status: 429, error: 'Too many sign-in codes today. Please try again tomorrow, or sign in with Google.' };
    if (all.n >= dailyMax) return { ok: false, status: 429, error: 'Email sign-in is busy today. Please sign in with Google, or try again tomorrow.' };
    for (const k of ['e:' + email, 'i:' + ip, 'all']) this.sql.exec(`INSERT INTO sendlog (k, day, n, last) VALUES (?, ?, 1, ?) ON CONFLICT(k, day) DO UPDATE SET n = n + 1, last = excluded.last`, k, day, now);
    this.sql.exec(`INSERT INTO code (email, hash, exp, tries) VALUES (?, ?, ?, 0) ON CONFLICT(email) DO UPDATE SET hash = excluded.hash, exp = excluded.exp, tries = 0`, email, hash, now + CODE_MINUTES * 60e3);
    if (Math.random() < 0.05) this.prune(now);
    return { ok: true };
  }
  /* a failed send shouldn't use up the person's tries for the day */
  codeUnsend({ email, ip, now = Date.now() }) {
    const day = dayKey(now);
    for (const k of ['e:' + email, 'i:' + ip, 'all']) this.sql.exec(`UPDATE sendlog SET n = MAX(0, n - 1), last = 0 WHERE k = ? AND day = ?`, k, day);
    this.sql.exec(`DELETE FROM code WHERE email = ?`, email);
    return { ok: true };
  }
  codeVerify({ email, hash, now = Date.now() }) {
    const c = this.rows(`SELECT * FROM code WHERE email = ?`, email)[0];
    if (!c || c.exp < now) return { ok: false, status: 400, error: 'That code has expired. Ask for a new one.' };
    if (c.tries >= CODE_TRIES) return { ok: false, status: 429, error: 'Too many wrong codes. Ask for a new one.' };
    if (c.hash !== hash) { this.sql.exec(`UPDATE code SET tries = tries + 1 WHERE email = ?`, email); return { ok: false, status: 400, error: 'That code isn’t right. Check the latest email from TripEdit.' }; }
    this.sql.exec(`DELETE FROM code WHERE email = ?`, email);
    let a = this.rows(`SELECT * FROM account WHERE email = ?`, email)[0];
    if (a) this.sql.exec(`UPDATE account SET seen = ? WHERE id = ?`, now, a.id);
    else { const id = newId(); this.sql.exec(`INSERT INTO account (id, email, created, seen) VALUES (?, ?, ?, ?)`, id, email, now, now); a = { id }; }
    return { ok: true, account: this.get(a.id) };
  }
  /* A purchase record or invite wallet joins an account. The first account to claim it keeps it. */
  link({ account, owner, now = Date.now() }) {
    const cur = this.rows(`SELECT account FROM link WHERE owner = ?`, owner)[0];
    if (cur) return { ok: cur.account === account, mine: cur.account === account };
    this.sql.exec(`INSERT INTO link (owner, account, linked) VALUES (?, ?, ?)`, owner, account, now);
    return { ok: true, mine: true, added: true };
  }
  owners({ account }) { return { owners: this.rows(`SELECT owner FROM link WHERE account = ? ORDER BY linked`, account).map(r => r.owner) }; }
  log({ owner, op, credits, left = null, note = null, ts = Date.now() }) {
    this.sql.exec(`INSERT INTO ledger (owner, ts, op, credits, left_after, note) VALUES (?, ?, ?, ?, ?, ?)`, String(owner), ts, String(op).slice(0, 24), Math.round(+credits || 0), left == null ? null : Math.round(+left), note ? String(note).slice(0, 80) : null);
    return { ok: true };
  }
  history({ owners, limit = 200 }) {
    if (!owners?.length) return { items: [] };
    const q = owners.map(() => '?').join(',');
    return { items: this.rows(`SELECT owner, ts, op, credits, left_after AS left, note FROM ledger WHERE owner IN (${q}) ORDER BY ts DESC, id DESC LIMIT ?`, ...owners, Math.max(1, Math.min(500, +limit || 200))) };
  }
  /* For the owner's /admin page: how many people have signed up, and the latest sign-ups */
  stats({ now = Date.now(), recent = 25 } = {}) {
    const todayStart = Date.parse(dayKey(now) + 'T00:00:00Z') - IST;
    const c = this.rows(`SELECT COUNT(*) AS total,
      SUM(created >= ?) AS today, SUM(created >= ?) AS week, SUM(created >= ?) AS month,
      SUM(google IS NOT NULL) AS google, SUM(google IS NULL) AS email, SUM(seen >= ?) AS active7
      FROM account`, todayStart, todayStart - 6 * 864e5, todayStart - 29 * 864e5, now - 7 * 864e5)[0] || {};
    const paying = this.rows(`SELECT COUNT(DISTINCT account) AS n FROM link WHERE owner NOT LIKE 'ref:%'`)[0]?.n || 0;
    const list = this.rows(`SELECT a.email, a.google IS NOT NULL AS google, a.created, a.seen,
      EXISTS (SELECT 1 FROM link l WHERE l.account = a.id AND l.owner NOT LIKE 'ref:%') AS paying
      FROM account a ORDER BY a.created DESC LIMIT ?`, Math.max(1, Math.min(200, +recent || 25)));
    const n = v => +v || 0;
    return { total: n(c.total), today: n(c.today), week: n(c.week), month: n(c.month), google: n(c.google), email: n(c.email), active7: n(c.active7), paying: n(paying),
      recent: list.map(r => ({ email: r.email, method: r.google ? 'google' : 'email', created: r.created, seen: r.seen, paying: !!r.paying })) };
  }
  signOutAll({ account }) { this.sql.exec(`UPDATE account SET ver = ver + 1 WHERE id = ?`, account); return { ok: true }; }
  /* Delete the account: the email address and its links go. Purchases themselves stay with the payment provider and keep
     working on the phone that bought them; credit lines stay, but without anything that names a person. */
  remove({ account }) { this.sql.exec(`DELETE FROM link WHERE account = ?`, account); this.sql.exec(`DELETE FROM account WHERE id = ?`, account); return { ok: true }; }
  prune(now = Date.now()) {
    this.sql.exec(`DELETE FROM code WHERE exp < ?`, now - 3600e3);
    this.sql.exec(`DELETE FROM sendlog WHERE day < ?`, dayKey(now - 3 * 864e5));
    this.sql.exec(`DELETE FROM ledger WHERE ts < ?`, now - KEEP_LEDGER_DAYS * 864e5);
  }
}

const METHODS = ['get', 'signInGoogle', 'codeStart', 'codeUnsend', 'codeVerify', 'link', 'owners', 'log', 'history', 'stats', 'signOutAll', 'remove'];
export class Accounts {
  constructor(ctx) { this.store = new AccountStore(ctx.storage.sql); }
  async fetch(request) {
    const m = new URL(request.url).pathname.slice(1), body = await request.json().catch(() => ({}));
    if (!METHODS.includes(m)) return json({ error: 'not found' }, 404);
    return json(m === 'get' ? { account: this.store.get(body.id) } : this.store[m](body));
  }
}

/* Worker-side helpers */
export async function acctCall(env, method, body = {}) {
  if (!env.ACCOUNTS) return null;
  const stub = env.ACCOUNTS.get(env.ACCOUNTS.idFromName('global'));
  const r = await stub.fetch('https://accounts/' + method, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  return r.json();
}
/* One line in the credit history. Never blocks or breaks an AI edit: a failure is only logged. */
export async function logCredits(env, owner, op, credits, left, note) {
  if (!env.ACCOUNTS || !owner) return;
  try { await acctCall(env, 'log', { owner, op, credits, left, note, ts: Date.now() }); } catch (e) { console.error('credit history write failed', e); }
}
/* Sessions: a signed token {aid, v, iat}. "Sign out everywhere" raises the account's ver, which ends older tokens. */
export const sessionFor = (env, a) => signToken(env.TOKEN_SECRET, { aid: a.id, v: a.ver, iat: Date.now() });
export async function sessionAccount(env, token) {
  const t = await readToken(env.TOKEN_SECRET, token);
  if (!t?.aid || !t.iat || Date.now() - t.iat > SESSION_DAYS * 864e5) return null;
  const a = (await acctCall(env, 'get', { id: t.aid }))?.account;
  return a && a.ver === t.v ? a : null;
}

/* Google sign-in: check the ID token Google hands the page (RS256, Google's published keys, this site's client id). */
const GOOGLE_CERTS = 'https://www.googleapis.com/oauth2/v3/certs';
let certCache = null;
const fromB64url = s => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((s.length + 3) % 4)), c => c.charCodeAt(0));
async function googleKeys(force) {
  if (!force && certCache && certCache.exp > Date.now()) return certCache.keys;
  const r = await fetch(GOOGLE_CERTS); if (!r.ok) throw new Error('Google keys ' + r.status);
  const age = +(/max-age=(\d+)/.exec(r.headers.get('cache-control') || '')?.[1] || 3600);
  certCache = { keys: (await r.json()).keys || [], exp: Date.now() + Math.min(age, 86400) * 1000 };
  return certCache.keys;
}
export function _resetGoogleKeys() { certCache = null; } // tests
export async function verifyGoogle(env, credential, now = Date.now()) {
  if (!env.GOOGLE_CLIENT_ID || typeof credential !== 'string') return null;
  const parts = credential.split('.'); if (parts.length !== 3) return null;
  let head, claims; try { head = JSON.parse(new TextDecoder().decode(fromB64url(parts[0]))); claims = JSON.parse(new TextDecoder().decode(fromB64url(parts[1]))); } catch { return null; }
  if (head.alg !== 'RS256') return null;
  let jwk = (await googleKeys()).find(k => k.kid === head.kid);
  if (!jwk) jwk = (await googleKeys(true)).find(k => k.kid === head.kid); // Google rotates keys
  if (!jwk) return null;
  const key = await crypto.subtle.importKey('jwk', { kty: jwk.kty, n: jwk.n, e: jwk.e, alg: 'RS256', ext: true }, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']);
  const ok = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, fromB64url(parts[2]), new TextEncoder().encode(parts[0] + '.' + parts[1]));
  if (!ok) return null;
  const auds = String(env.GOOGLE_CLIENT_ID).split(',').map(s => s.trim());
  if (!['accounts.google.com', 'https://accounts.google.com'].includes(claims.iss) || !auds.includes(claims.aud) || !(claims.exp * 1000 > now - 60e3) || !claims.sub) return null;
  return { sub: String(claims.sub), email: claims.email_verified === true || claims.email_verified === 'true' ? cleanEmail(claims.email) : null, name: claims.name ? String(claims.name).slice(0, 80) : null };
}

/* Sending the code: Resend (free plan: 3,000 a month, 100 a day) when RESEND_API_KEY is set, otherwise Cloudflare's own
   email sending (binding EMAIL, needs the Workers Paid plan to reach any address). */
export const emailReady = env => !!(env.RESEND_API_KEY || env.EMAIL);
const FROM = env => env.EMAIL_FROM || 'TripEdit <login@mytripedit.com>';
export async function sendCode(env, to, code) {
  const subject = `${code} is your TripEdit sign-in code`;
  const text = `Your TripEdit sign-in code is ${code}\n\nIt works for ${CODE_MINUTES} minutes. If you didn't ask for it, you can ignore this email.\n\nTripEdit · mytripedit.com`;
  const html = `<div style="font-family:system-ui,sans-serif;font-size:16px;color:#111"><p>Your TripEdit sign-in code is</p><p style="font-size:32px;font-weight:700;letter-spacing:6px;margin:8px 0">${code}</p><p>It works for ${CODE_MINUTES} minutes. If you didn't ask for it, you can ignore this email.</p><p style="color:#777;font-size:13px">TripEdit · mytripedit.com</p></div>`;
  if (env.RESEND_API_KEY) {
    const r = await fetch((env.RESEND_BASE || 'https://api.resend.com') + '/emails', { method: 'POST', headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' }, body: JSON.stringify({ from: FROM(env), to: [to], subject, text, html }) });
    if (!r.ok) throw new Error('Resend ' + r.status + ' ' + (await r.text().catch(() => '')).slice(0, 200));
    return;
  }
  if (env.EMAIL) { await env.EMAIL.send({ to, from: FROM(env), subject, text, html }); return; }
  throw new Error('No email sender');
}
