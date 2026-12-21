// Counts for the share loops: 2026 Wrapped and remix links. A remix link (/r/<template>) lets a friend make the same reel
// with their own photos. Only counts are kept, per day (India time), event and template id: no device ids, no photos,
// no IPs. Stored in the USAGE Durable Object's SQLite (a "buzz" table), so there is nothing new to set up in Cloudflare.
import { json } from './util.js';

// made: a Wrapped video finished · shared: a Wrapped sent from the share sheet · link: a remix link sent
// open: a remix link opened · start: photos picked from a remix link · done: a reel finished from a remix link
export const BUZZ_EVENTS = ['wrapped:made', 'wrapped:shared', 'remix:link', 'remix:open', 'remix:start', 'remix:done'];
export const BUZZ = { perDay: 50000, keepDays: 400 };
const IST = 5.5 * 3600e3;
const dayKey = (now = Date.now()) => new Date(now + IST).toISOString().slice(0, 10);
export const cleanId = s => /^[a-z0-9][a-z0-9-]{0,39}$/.test(String(s || '')) ? String(s) : '';

export class BuzzStore {
  constructor(sql) {
    this.sql = sql;
    sql.exec(`CREATE TABLE IF NOT EXISTS buzz (day TEXT NOT NULL, ev TEXT NOT NULL, id TEXT NOT NULL DEFAULT '', n INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, ev, id))`);
  }
  rows(q, ...b) { return [...this.sql.exec(q, ...b)]; }
  add(ev, id = '', now = Date.now()) {
    if (!BUZZ_EVENTS.includes(ev)) return { ok: false };
    const day = dayKey(now);
    if ((this.rows(`SELECT SUM(n) AS n FROM buzz WHERE day = ?`, day)[0]?.n || 0) >= BUZZ.perDay) return { ok: false, limit: true };
    this.sql.exec(`INSERT INTO buzz (day, ev, id, n) VALUES (?, ?, ?, 1) ON CONFLICT(day, ev, id) DO UPDATE SET n = n + 1`, day, ev, cleanId(id));
    if (Math.random() < 0.01) this.sql.exec(`DELETE FROM buzz WHERE day < ?`, dayKey(now - BUZZ.keepDays * 864e5));
    return { ok: true };
  }
  stats({ today = dayKey() } = {}) {
    const week = dayKey(Date.parse(today + 'T12:00:00Z') - 6 * 864e5);
    const sum = (ev, from = '0000') => this.rows(`SELECT SUM(n) AS n FROM buzz WHERE ev = ? AND day >= ?`, ev, from)[0]?.n || 0;
    const totals = Object.fromEntries(BUZZ_EVENTS.map(e => [e, { today: sum(e, today), week: sum(e, week), all: sum(e) }]));
    // templates people remix most: links opened, reels finished
    const top = this.rows(`SELECT id, SUM(CASE WHEN ev = 'remix:open' THEN n ELSE 0 END) AS opens, SUM(CASE WHEN ev = 'remix:done' THEN n ELSE 0 END) AS done,
      SUM(CASE WHEN ev = 'remix:link' THEN n ELSE 0 END) AS links FROM buzz WHERE ev LIKE 'remix:%' AND id != '' GROUP BY id ORDER BY opens DESC, done DESC LIMIT 10`);
    const daily = this.rows(`SELECT day, ev, SUM(n) AS n FROM buzz WHERE day >= ? GROUP BY day, ev ORDER BY day`, week);
    return { today, totals, top, daily };
  }
}

/* Inside the Durable Object (see UsageMeter.fetch): /buzz/add, /buzz/stats */
export function buzzRoute(store, path, body) {
  if (path === '/buzz/add') return json(store.add(body.ev, body.id, body.now));
  if (path === '/buzz/stats') return json(store.stats(body));
  return null;
}
export async function buzzCall(env, path, body) {
  const m = env.USAGE.get(env.USAGE.idFromName('global'));
  const r = await m.fetch('https://usage/buzz/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  if (!r.ok) throw new Error('buzz store ' + r.status);
  return r.json();
}
