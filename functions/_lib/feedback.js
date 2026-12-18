// Send feedback (in the app and on /contact): a 1-5 rating, a short message and, only if the person types it, an email to reply to.
// Stored in the USAGE Durable Object's SQLite (a "feedback" table), so there is nothing new to set up in Cloudflare. Shown on /admin.
// If ADMIN_EMAIL and RESEND_API_KEY are set, each message is also emailed to the owner (reply-to = the sender's email, if given).
// No photos, no device ids. The sender's IP is only kept as a salted hash for the daily limit, and dropped after 7 days.
import { json } from './util.js';

export const FEEDBACK = { maxText: 2000, maxEmail: 120, perIpDay: 8, perDay: 400, keep: 3000 };
const KINDS = ['idea', 'bug', 'love', 'other', 'contact'];
const IST = 5.5 * 3600e3;
const dayKey = (now = Date.now()) => new Date(now + IST).toISOString().slice(0, 10);
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '').trim().slice(0, n);
const EMAIL = /^[^\s@<>"',;]{1,64}@[^\s@<>"',;]{1,63}\.[^\s@<>"',;]{2,}$/;

/* What the browser sent, checked and trimmed. Returns { error } if it can't be saved. */
export function parseFeedback(b = {}) {
  const rating = Math.round(+b.rating) || 0, text = clean(b.text, FEEDBACK.maxText), email = clean(b.email, FEEDBACK.maxEmail).toLowerCase();
  if (rating && !(rating >= 1 && rating <= 5)) return { error: 'Ratings are 1 to 5.' };
  if (!(rating >= 1 && rating <= 5) && text.length < 2) return { error: 'Pick a rating or write a few words.' };
  if (email && !EMAIL.test(email)) return { error: 'That email doesn’t look right. Leave it empty if you don’t want a reply.' };
  return {
    rating: rating >= 1 && rating <= 5 ? rating : null, text, email: email || null,
    kind: KINDS.includes(b.kind) ? b.kind : 'other', page: clean(b.page, 40) || null, lang: clean(b.lang, 8) || null, build: clean(b.build, 16) || null,
    phone: b.phone ? 1 : 0,
  };
}

/* The storage, given a Durable Object SQL handle. Every method is synchronous. */
export class FeedbackStore {
  constructor(sql) {
    this.sql = sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS feedback (id INTEGER PRIMARY KEY AUTOINCREMENT, at INTEGER NOT NULL, day TEXT NOT NULL, rating INTEGER, kind TEXT NOT NULL, text TEXT NOT NULL, email TEXT, page TEXT, lang TEXT, build TEXT, phone INTEGER NOT NULL DEFAULT 0, done INTEGER NOT NULL DEFAULT 0)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS feedback_ip (day TEXT NOT NULL, ip TEXT NOT NULL, n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, ip))`);
  }
  rows(q, ...b) { return [...this.sql.exec(q, ...b)]; }
  add(f, ip, now = Date.now()) {
    const day = dayKey(now);
    if ((this.rows(`SELECT n FROM feedback_ip WHERE day = ? AND ip = ?`, day, ip)[0]?.n || 0) >= FEEDBACK.perIpDay) return { ok: false, limit: true };
    if ((this.rows(`SELECT COUNT(*) AS n FROM feedback WHERE day = ?`, day)[0]?.n || 0) >= FEEDBACK.perDay) return { ok: false, limit: true };
    this.sql.exec(`INSERT INTO feedback_ip (day, ip, n) VALUES (?, ?, 1) ON CONFLICT(day, ip) DO UPDATE SET n = n + 1`, day, ip);
    this.sql.exec(`INSERT INTO feedback (at, day, rating, kind, text, email, page, lang, build, phone) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      now, day, f.rating, f.kind, f.text, f.email, f.page, f.lang, f.build, f.phone);
    const id = this.rows(`SELECT MAX(id) AS id FROM feedback`)[0].id;
    this.sql.exec(`DELETE FROM feedback WHERE id <= ?`, id - FEEDBACK.keep);
    this.sql.exec(`DELETE FROM feedback_ip WHERE day < ?`, dayKey(now - 7 * 864e5));
    return { ok: true, id };
  }
  list({ limit = 100, today = dayKey() } = {}) {
    const items = this.rows(`SELECT id, at, rating, kind, text, email, page, lang, build, phone, done FROM feedback ORDER BY id DESC LIMIT ?`, Math.max(1, Math.min(500, +limit || 100)));
    const since = d => this.rows(`SELECT COUNT(*) AS n, AVG(rating) AS avg, COUNT(rating) AS rated FROM feedback WHERE day >= ?`, d)[0];
    const weekAgo = dayKey(Date.parse(today + 'T12:00:00Z') - 6 * 864e5), all = since('0000'), week = since(weekAgo);
    const stars = Object.fromEntries([1, 2, 3, 4, 5].map(s => [s, this.rows(`SELECT COUNT(*) AS n FROM feedback WHERE rating = ?`, s)[0].n]));
    const r1 = v => v == null ? null : Math.round(v * 10) / 10;
    return { items, total: all.n, avg: r1(all.avg), rated: all.rated, week: week.n, weekAvg: r1(week.avg), today: this.rows(`SELECT COUNT(*) AS n FROM feedback WHERE day = ?`, today)[0].n,
      open: this.rows(`SELECT COUNT(*) AS n FROM feedback WHERE done = 0`)[0].n, stars };
  }
  mark(id, done) { this.sql.exec(`UPDATE feedback SET done = ? WHERE id = ?`, done ? 1 : 0, +id); return { ok: true }; }
  remove(id) { this.sql.exec(`DELETE FROM feedback WHERE id = ?`, +id); return { ok: true }; }
}

/* Inside the Durable Object (see UsageMeter.fetch): /feedback/add, /feedback/list, /feedback/mark, /feedback/remove */
export function feedbackRoute(store, path, body) {
  if (path === '/feedback/add') return json(store.add(body.f, body.ip, body.now));
  if (path === '/feedback/list') return json(store.list(body));
  if (path === '/feedback/mark') return json(store.mark(body.id, body.done));
  if (path === '/feedback/remove') return json(store.remove(body.id));
  return null;
}

/* Worker side */
export async function feedbackCall(env, path, body) {
  const m = env.USAGE.get(env.USAGE.idFromName('global'));
  const r = await m.fetch('https://usage/feedback/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('feedback store ' + r.status);
  return r.json();
}
const STARS = n => n ? '★'.repeat(n) + '☆'.repeat(5 - n) : 'no rating';
const KIND_NAME = { idea: 'Idea', bug: 'Something broke', love: 'Love it', other: 'Other / partnership', contact: 'Question' };
export function feedbackEmail(f) {
  const subject = `TripEdit ${KIND_NAME[f.kind] || 'Feedback'}: ${STARS(f.rating)}${f.text ? ' · ' + f.text.replace(/\s+/g, ' ').slice(0, 60) : ''}`;
  const text = [`Rating: ${STARS(f.rating)}`, `Type: ${KIND_NAME[f.kind] || f.kind}`, '', f.text || '(no message)', '',
    `Reply to: ${f.email || 'no email given'}`, `Where: ${f.page || '?'} · ${f.phone ? 'phone' : 'computer'} · language ${f.lang || 'en'} · build ${f.build || '?'}`, '', 'All feedback: https://mytripedit.com/admin'].join('\n');
  return { subject, text };
}
export async function emailFeedback(env, f) {
  if (!env.ADMIN_EMAIL || !env.RESEND_API_KEY) return false;
  const { subject, text } = feedbackEmail(f);
  const r = await fetch((env.RESEND_BASE || 'https://api.resend.com') + '/emails', { method: 'POST', headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, 'content-type': 'application/json' },
    body: JSON.stringify({ from: env.EMAIL_FROM || 'TripEdit <login@mytripedit.com>', to: String(env.ADMIN_EMAIL).split(',').map(s => s.trim()).filter(Boolean), subject, text, ...(f.email ? { reply_to: f.email } : {}) }) });
  if (!r.ok) throw new Error('Resend ' + r.status);
  return true;
}
