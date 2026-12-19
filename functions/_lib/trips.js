// Friends trips: one shared album per group. Everyone with the invite link adds photos and clips, and anyone can make
// the group reel from all of it on their own phone. No login: a trip has a secret link key, and each person who joins
// gets a nickname and a secret member token kept on their device. Only hashes of the key and tokens are stored.
// Files live in R2 (binding TRIPS) under t/<trip>/<item>/{file,thumb}; the list of trips, members and items lives in
// one SQLite Durable Object ("Trips"), which also deletes everything when a trip expires.
// Photos arrive already resized and re-encoded on the phone (no GPS, capture time kept); clips arrive re-encoded (no GPS).
import { json } from './util.js';
import { dayKey } from './usage.js';
import { RECAP, buildRecap, publicRecap, recapItems } from './recap.js';

export const TRIP = {
  days: 30,                    // a shared trip is deleted this many days after it was made
  maxMembers: 30,
  maxItems: 400,               // per trip
  maxItemsPerMember: 120,
  maxPhotoBytes: 4 * 1048576,  // the app sends ~0.4–1 MB photos (2048 px JPEG)
  maxVideoBytes: 16 * 1048576, // the app sends up to 15 s of 720p (~3–6 MB)
  maxThumbBytes: 300 * 1024,
  maxTripBytes: 1024 * 1048576,
  totalGB: 8,                  // across all trips, to stay inside R2's 10 GB free tier; env TRIPS_MAX_GB overrides
  ipCreatesPerDay: 6,
  ipJoinsPerDay: 40,
  pendingMs: 60 * 60e3,
  maxDrafts: 6,                // shared reel drafts kept per trip (newest)
  maxFeedback: 400,            // reactions and suggestions per trip
};
/* A wedding guest wall is a shared trip too, with bigger limits: about 200 guests scan a QR code at the venue, type their name
   and add photos and a wish. Guests only ever add (they never see each other's photos until the family approves them for the
   hall screen or the album). The family's phone holds the trip's own key and approves or hides what arrives. */
export const WALL = {
  days: 60,                    // kept two months, so the family has time to make the album and film
  maxMembers: 400,
  maxItems: 2000,              // with the wedding pack
  freeItems: 100,              // a free guest wall: enough for guests to try it (and see TripEdit); the wedding pack unlocks the rest
  maxItemsPerMember: 60,
  maxTripBytes: 2048 * 1048576,
  ipJoinsPerDay: 500,          // the whole venue shares one Wi-Fi address
  maxWish: 200,
};
const lim = t => t && t.wall_slug ? { ...TRIP, ...WALL, maxItems: t.wall_paid ? WALL.maxItems : WALL.freeItems } : TRIP;
const ALPHA = 'abcdefghjkmnpqrstuvwxyz23456789';
const KEEP_IP_DAYS = 3;
export const cleanId = s => typeof s === 'string' && /^[a-z2-9]{10}$/.test(s) ? s : null;
export const cleanItemId = s => typeof s === 'string' && /^[a-z2-9]{12}$/.test(s) ? s : null;
export const cleanNick = s => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 24) : '';
export const cleanDay = s => typeof s === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(s) && !isNaN(Date.parse(s)) ? s : null;
export const cleanPlace = s => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) : '';
export const cleanCaption = s => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 140) : '';
export const cleanFp = s => typeof s === 'string' && /^[0-9a-f]{16,64}$/.test(s) ? s : null;
export const cleanWish = s => typeof s === 'string' ? s.replace(/[\u0000-\u0009\u000b-\u001f\u007f<>]/g, '').replace(/[ \t]+/g, ' ').replace(/\n{3,}/g, '\n\n').trim().slice(0, WALL.maxWish) : '';
/* the short link: mytripedit.com/w/priya-rahul */
export const cleanSlug = s => { s = typeof s === 'string' ? s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '') : ''; return s.length >= 3 ? s : null; };
export const cleanTitle = s => typeof s === 'string' ? s.replace(/[\u0000-\u001f\u007f<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, 60) : '';
const num = (v, max) => { const n = Number(v); return Number.isFinite(n) && n >= 0 ? Math.min(n, max) : 0; };
export const objKey = (trip, item, part) => `t/${trip}/${item}/${part}`;

/* trip dates: both optional, end never before start, at most a year apart */
export function tripDays(start, end) {
  let a = cleanDay(start), b = cleanDay(end); if (!a && b) [a, b] = [b, null];
  if (a && b && b < a) [a, b] = [b, a];
  if (a && b && Date.parse(b) - Date.parse(a) > 366 * 864e5) b = null;
  return { start: a, end: b };
}
/* The logic, given a Durable Object SQL handle. Every method is synchronous, so two calls can't interleave. */
export class TripStore {
  constructor(sql, rand = n => crypto.getRandomValues(new Uint8Array(n))) {
    this.sql = sql; this.rand = rand;
    sql.exec(`CREATE TABLE IF NOT EXISTS trip (id TEXT PRIMARY KEY, key_hash TEXT NOT NULL, title TEXT NOT NULL, owner TEXT NOT NULL, created INTEGER NOT NULL, expires INTEGER NOT NULL, bytes INTEGER NOT NULL DEFAULT 0)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS member (trip TEXT NOT NULL, id TEXT NOT NULL, nick TEXT NOT NULL, token_hash TEXT NOT NULL, joined INTEGER NOT NULL, PRIMARY KEY (trip, id))`);
    sql.exec(`CREATE TABLE IF NOT EXISTS item (trip TEXT NOT NULL, id TEXT NOT NULL, member TEXT NOT NULL, kind TEXT NOT NULL, bytes INTEGER NOT NULL, w INTEGER, h INTEGER, dur REAL, time INTEGER, added INTEGER NOT NULL, ok INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (trip, id))`);
    // Dec 13 additions (older trips get the columns empty): trip dates, place and cover; a note on each item; a fingerprint
    // of the original file so the same photo isn't shared twice
    for (const [tb, col] of [['trip', 'start_day TEXT'], ['trip', 'end_day TEXT'], ['trip', 'place TEXT'], ['trip', 'cover TEXT'], ['item', 'caption TEXT'], ['item', 'fp TEXT'], ['item', 'pick TEXT'], ['item', 'meta TEXT'], ['trip', 'sel_at INTEGER'], ['trip', 'reel_ok TEXT'], ['trip', 'album_hash TEXT'], ['member', 'gone INTEGER'], ['trip', 'recap TEXT'], ['trip', 'recap_key TEXT'],
      // Dec 19: wedding guest walls (wall_slug set): the short link, the hall screen's key (hashed), auto-approve, the couple's
      // names and date, and the album key guests can open. Each photo waits (wall NULL) until the family shows or hides it.
      ['trip', 'wall_slug TEXT'], ['trip', 'wall_hash TEXT'], ['trip', 'wall_auto INTEGER'], ['trip', 'wall_names TEXT'], ['trip', 'wall_album TEXT'], ['trip', 'wall_paid INTEGER'], ['trip', 'wall_skey TEXT'], ['member', 'helper INTEGER'], ['item', 'flag TEXT'],
      ['item', 'wall TEXT'], ['member', 'wish TEXT'], ['member', 'wish_ok INTEGER'], ['member', 'wish_at INTEGER']]) {
      try { sql.exec(`ALTER TABLE ${tb} ADD COLUMN ${col}`); } catch (e) { } // already there
    }
    sql.exec(`CREATE UNIQUE INDEX IF NOT EXISTS trip_wall_slug ON trip (wall_slug)`);
    sql.exec(`CREATE TABLE IF NOT EXISTS vote (trip TEXT NOT NULL, item TEXT NOT NULL, member TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (trip, item, member))`);
    // reel drafts the organiser shares for the group to look at (the shot list, not a video), and reactions/suggestions on them
    sql.exec(`CREATE TABLE IF NOT EXISTS draft (trip TEXT NOT NULL, id TEXT NOT NULL, n INTEGER NOT NULL, name TEXT NOT NULL, summary TEXT, plan TEXT NOT NULL, at INTEGER NOT NULL, PRIMARY KEY (trip, id))`);
    sql.exec(`CREATE TABLE IF NOT EXISTS fb (trip TEXT NOT NULL, id TEXT NOT NULL, draft TEXT NOT NULL, member TEXT NOT NULL, kind TEXT NOT NULL, item TEXT, emoji TEXT, text TEXT, state TEXT NOT NULL DEFAULT 'open', at INTEGER NOT NULL, PRIMARY KEY (trip, id))`);
    sql.exec(`CREATE TABLE IF NOT EXISTS ip_day (day TEXT NOT NULL, ip TEXT NOT NULL, creates INTEGER NOT NULL DEFAULT 0, joins INTEGER NOT NULL DEFAULT 0, PRIMARY KEY (day, ip))`);
  }
  rows(q, ...b) { return [...this.sql.exec(q, ...b)]; }
  code(n) { return [...this.rand(n)].map(x => ALPHA[x % ALPHA.length]).join(''); }
  ipRow(day, ip) { this.sql.exec(`INSERT OR IGNORE INTO ip_day (day, ip) VALUES (?, ?)`, day, ip); return this.rows(`SELECT * FROM ip_day WHERE day = ? AND ip = ?`, day, ip)[0]; }
  /* a live trip, for someone with its current invite link, or for someone already in it (their member token still works
     after the organiser turns the old link off) */
  trip(id, keyHash, now, member, tokenHash) {
    const t = this.rows(`SELECT * FROM trip WHERE id = ?`, id)[0]; if (!t || t.expires <= now) return null;
    return t.key_hash === keyHash || (member && tokenHash && this.member(id, member, tokenHash)) ? t : null;
  }
  member(trip, id, tokenHash) { const m = this.rows(`SELECT * FROM member WHERE trip = ? AND id = ?`, trip, id)[0]; return m && m.token_hash === tokenHash ? m : null; }
  totalBytes() { return this.rows(`SELECT COALESCE(SUM(bytes), 0) AS b FROM item`)[0].b; }
  newMember(trip, nick, tokenHash, now) {
    let id; do id = this.code(6); while (this.rows(`SELECT 1 FROM member WHERE trip = ? AND id = ?`, trip, id).length);
    this.sql.exec(`INSERT INTO member (trip, id, nick, token_hash, joined) VALUES (?, ?, ?, ?, ?)`, trip, id, nick, tokenHash, now);
    return id;
  }
  view(t, me) {
    const all = this.rows(`SELECT id, nick, joined, gone, wish, wish_ok, wish_at, helper FROM member WHERE trip = ? ORDER BY joined`, t.id).map(m => { if (!t.wall_slug || !m.wish) { delete m.wish; delete m.wish_ok; delete m.wish_at; } if (m.helper) m.helper = true; else delete m.helper; return m; });
    const members = all.filter(m => !m.gone).map(({ gone, ...m }) => m), past = all.filter(m => m.gone).map(m => ({ id: m.id, nick: m.nick }));
    const items = this.rows(`SELECT id, member, kind, bytes, w, h, dur, time, added, caption, fp, pick, wall, flag, meta IS NOT NULL AS hasMeta FROM item WHERE trip = ? AND ok = 1 ORDER BY COALESCE(time, added), added`, t.id);
    const votes = new Map(); for (const v of this.rows(`SELECT item, member FROM vote WHERE trip = ? ORDER BY at`, t.id)) { if (!votes.has(v.item)) votes.set(v.item, []); votes.get(v.item).push(v.member); }
    for (const i of items) { i.votes = votes.get(i.id) || []; i.hasMeta = !!i.hasMeta; }
    const drafts = this.rows(`SELECT id, n, name, summary, plan, at FROM draft WHERE trip = ? ORDER BY at DESC LIMIT ?`, t.id, TRIP.maxDrafts).map(d => ({ ...d, plan: JSON.parse(d.plan) }));
    const feedback = this.rows(`SELECT id, draft, member, kind, item, emoji, text, state, at FROM fb WHERE trip = ? ORDER BY at`, t.id);
    return { ok: true, past, trip: { id: t.id, title: t.title, owner: t.owner, created: t.created, expires: t.expires, bytes: t.bytes, start: t.start_day || null, end: t.end_day || null, place: t.place || '', cover: t.cover || null, selAt: t.sel_at || null, approved: t.reel_ok ? JSON.parse(t.reel_ok) : null, album: !!t.album_hash, recap: t.recap ? JSON.parse(t.recap) : null, recapKey: t.recap_key || null, wall: t.wall_slug ? { slug: t.wall_slug, auto: !!t.wall_auto, names: t.wall_names || '', album: t.wall_album || null, paid: !!t.wall_paid, max: lim(t).maxItems, skey: t.wall_skey || null } : null }, members, items, drafts, feedback, me: me || null, limits: { maxItems: lim(t).maxItems, maxItemsPerMember: lim(t).maxItemsPerMember, maxMembers: lim(t).maxMembers } };
  }

  /* make a trip; the person who makes it is its first member and its owner */
  create({ day, ip, now, keyHash, tokenHash, title, nick, start, end, place }) {
    title = cleanTitle(title) || 'Our trip'; nick = cleanNick(nick); if (!nick) return { ok: false, error: 'Add your name first', status: 400 };
    const r = this.ipRow(day, ip); if (r.creates >= TRIP.ipCreatesPerDay) return { ok: false, error: 'Too many new trips from this network today. Try again tomorrow.', status: 429 };
    this.sql.exec(`UPDATE ip_day SET creates = creates + 1 WHERE day = ? AND ip = ?`, day, ip);
    let id; do id = this.code(10); while (this.rows(`SELECT 1 FROM trip WHERE id = ?`, id).length);
    const member = this.code(6);
    const d = tripDays(start, end);
    this.sql.exec(`INSERT INTO trip (id, key_hash, title, owner, created, expires, start_day, end_day, place) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, id, keyHash, title, member, now, now + TRIP.days * 864e5, d.start, d.end, cleanPlace(place) || null);
    this.sql.exec(`INSERT INTO member (trip, id, nick, token_hash, joined) VALUES (?, ?, ?, ?, ?)`, id, member, nick, tokenHash, now);
    this.sql.exec(`DELETE FROM ip_day WHERE day < ?`, dayKey(now - KEEP_IP_DAYS * 864e5));
    return { ...this.view(this.trip(id, keyHash, now), member), id, member };
  }
  /* what an invite link shows before joining */
  peek({ trip, keyHash, now }) {
    const t = this.trip(trip, keyHash, now); if (!t) return { ok: false, error: 'This trip link has expired or isn’t valid. Ask your friend for a new one.', status: 404 };
    const v = this.view(t), { recap, recapKey, ...tv } = v.trip; return { ok: true, trip: { ...tv, recapAt: recap ? recap.at : null }, organiser: v.members.find(m => m.id === t.owner)?.nick || '', members: v.members.map(m => ({ nick: m.nick })), photos: v.items.filter(i => i.kind === 'photo').length, clips: v.items.filter(i => i.kind === 'video').length };
  }
  join({ day, ip, now, trip, keyHash, tokenHash, nick, guest }) {
    const t = this.trip(trip, keyHash, now); if (!t) return this.peek({ trip, keyHash, now });
    nick = cleanNick(nick); if (!nick) return { ok: false, error: 'Add your name first', status: 400 };
    const n = this.rows(`SELECT COUNT(*) AS n FROM member WHERE trip = ? AND gone IS NULL`, trip)[0].n; if (n >= lim(t).maxMembers) return { ok: false, error: `This trip already has ${lim(t).maxMembers} people, the most it can have.`, status: 409 };
    const r = this.ipRow(day, ip); if (r.joins >= lim(t).ipJoinsPerDay) return { ok: false, error: 'Too many joins from this network today. Try again tomorrow.', status: 429 };
    this.sql.exec(`UPDATE ip_day SET joins = joins + 1 WHERE day = ? AND ip = ?`, day, ip);
    const member = this.newMember(trip, nick, tokenHash, now);
    // on a guest wall, someone who joins with the trip's own key (the family's helper link) helps approve; guests come by the short link
    if (t.wall_slug && !guest) this.sql.exec(`UPDATE member SET helper = 1 WHERE trip = ? AND id = ?`, trip, member);
    return { ...this.view(t, member), member };
  }
  list({ trip, keyHash, now, member, tokenHash }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash);
    if (!t) { const x = member && this.rows(`SELECT expires FROM trip WHERE id = ?`, trip)[0]; return { ok: false, gone: true, error: x && x.expires > now ? 'You’re no longer in this trip. Ask the organiser for a new invite link.' : 'This trip has ended or was deleted.', status: x && x.expires > now ? 403 : 404 }; }
    const m = member && this.member(trip, member, tokenHash); return { ...this.view(t, m ? m.id : null), linkOld: t.key_hash !== keyHash };
  }
  /* the organiser turns the invite link off: a new key, so the old link stops working. People already in keep access. */
  relink({ trip, keyHash, now, member, tokenHash, newKeyHash }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (t.owner !== member || !this.member(trip, member, tokenHash)) return { ok: false, error: 'Only the organiser can change the invite link', status: 403 };
    this.sql.exec(`UPDATE trip SET key_hash = ? WHERE id = ?`, newKeyHash, trip);
    return { ...this.view(this.trip(trip, newKeyHash, now), member), linkOld: false };
  }
  /* the organiser removes someone from the trip, and either keeps or removes what they added. The invite link changes
     too, so the person can't come back with the old link. Returns the files to delete. */
  kick({ trip, keyHash, now, member, tokenHash, who, drop, newKeyHash }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (t.owner !== member || !this.member(trip, member, tokenHash)) return { ok: false, error: 'Only the organiser can remove people', status: 403 };
    if (who === t.owner) return { ok: false, error: 'The organiser can’t be removed', status: 400 };
    if (!this.rows(`SELECT 1 FROM member WHERE trip = ? AND id = ? AND gone IS NULL`, trip, who).length) return { ok: false, error: 'They’re not in this trip any more', status: 404 };
    let keys = [];
    if (drop) {
      const items = this.rows(`SELECT id, bytes FROM item WHERE trip = ? AND member = ?`, trip, who);
      for (const it of items) {
        this.sql.exec(`DELETE FROM vote WHERE trip = ? AND item = ?`, trip, it.id); this.sql.exec(`DELETE FROM fb WHERE trip = ? AND item = ?`, trip, it.id);
        keys.push(objKey(trip, it.id, 'file'), objKey(trip, it.id, 'thumb'));
      }
      this.sql.exec(`DELETE FROM item WHERE trip = ? AND member = ?`, trip, who);
      this.sql.exec(`UPDATE trip SET bytes = MAX(0, bytes - ?) WHERE id = ?`, items.reduce((a, i) => a + i.bytes, 0), trip);
      if (items.some(i => i.id === t.cover)) this.sql.exec(`UPDATE trip SET cover = NULL WHERE id = ?`, trip);
    }
    // the person keeps their name on what stays, but their member token stops working
    this.sql.exec(`UPDATE member SET token_hash = 'removed', gone = ? WHERE trip = ? AND id = ?`, now, trip, who); this.sql.exec(`DELETE FROM vote WHERE trip = ? AND member = ?`, trip, who); this.sql.exec(`DELETE FROM fb WHERE trip = ? AND member = ?`, trip, who);
    if (newKeyHash) this.sql.exec(`UPDATE trip SET key_hash = ? WHERE id = ?`, newKeyHash, trip);
    return { ...this.view(this.trip(trip, newKeyHash || t.key_hash, now), member), linkOld: false, keys };
  }
  /* a view-only album link of the trip's chosen photos and clips (organiser); albumHash null turns it off */
  album({ trip, keyHash, now, member, tokenHash, albumHash, albumKey }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (!(t.wall_slug ? this.owner(trip, keyHash, now, member, tokenHash) : t.owner === member && this.member(trip, member, tokenHash))) return { ok: false, error: 'Only the organiser can share the album', status: 403 };
    this.sql.exec(`UPDATE trip SET album_hash = ? WHERE id = ?`, albumHash || null, trip);
    // a guest wall's album is for every guest: its key is kept as it is, so the guest page (/w/<name>) can link to it
    if (t.wall_slug) this.sql.exec(`UPDATE trip SET wall_album = ? WHERE id = ?`, albumHash && typeof albumKey === 'string' && /^[0-9a-f]{36}$/.test(albumKey) ? albumKey : null, trip);
    return { ok: true, ...this.view(this.trip(trip, keyHash, now, member, tokenHash), member) };
  }
  /* what an album link shows: the photos and clips the group kept (not the ones left out), with notes and who added them */
  albumView({ trip, albumHash, now }) {
    const t = this.rows(`SELECT * FROM trip WHERE id = ?`, trip)[0];
    if (!t || t.expires <= now || !t.album_hash || t.album_hash !== albumHash) return { ok: false, error: 'This album link has expired or was turned off.', status: 404 };
    const v = this.view(t), nick = id => [...v.members, ...v.past].find(m => m.id === id)?.nick || '';
    const items = v.items.filter(i => i.pick !== 'out' && (!t.wall_slug || i.wall === 'show')).map(i => ({ id: i.id, kind: i.kind, w: i.w, h: i.h, dur: i.dur, time: i.time, caption: i.caption || '', by: nick(i.member) }));
    const { title, start, end, place, cover, expires } = v.trip;
    const wishes = t.wall_slug ? v.members.filter(m => m.wish && m.wish_ok === 1).sort((a, b) => a.wish_at - b.wish_at).map(m => ({ by: m.nick, wish: m.wish })) : undefined;
    return { ok: true, trip: { title, start, end, place, cover: items.some(i => i.id === cover) ? cover : null, expires, wall: !!t.wall_slug }, items, wishes };
  }
  /* ---------- wedding guest wall ---------- */
  /* the family turns on the guest wall: a shared trip with a short link (/w/<slug>) for guests and a key for the hall screen.
     The family's phone is the trip's owner ("Family"). */
  wallCreate({ day, ip, now, keyHash, tokenHash, screenHash, screenKey, names, slug, start, end, place, auto }) {
    names = cleanTitle(names).slice(0, 40); if (!names) return { ok: false, error: 'Add the couple’s names first', status: 400 };
    const base = cleanSlug(slug) || cleanSlug(names) || 'wedding'; let s = base;
    for (let n = 2; this.rows(`SELECT 1 FROM trip WHERE wall_slug = ?`, s).length; n++) s = n < 10 ? `${base.slice(0, 29)}-${n}` : `${base.slice(0, 26)}-${this.code(5)}`;
    const r = this.create({ day, ip, now, keyHash, tokenHash, title: `${names} · Wedding`, nick: 'Family', start, end, place }); if (!r.ok) return r;
    this.sql.exec(`UPDATE trip SET wall_slug = ?, wall_hash = ?, wall_skey = ?, wall_auto = ?, wall_names = ?, expires = ? WHERE id = ?`, s, screenHash, typeof screenKey === 'string' && /^[0-9a-f]{36}$/.test(screenKey) ? screenKey : null, auto ? 1 : 0, names, now + WALL.days * 864e5, r.id);
    return { ...this.view(this.trip(r.id, keyHash, now), r.member), id: r.id, member: r.member, slug: s };
  }
  wallRow(slug, now) { const t = cleanSlug(slug) && this.rows(`SELECT * FROM trip WHERE wall_slug = ?`, cleanSlug(slug))[0]; return t && t.expires > now ? t : null; }
  /* what a guest sees before typing their name */
  wallPeek({ slug, now }) {
    const t = this.wallRow(slug, now); if (!t) return { ok: false, error: 'This guest wall has ended or the link isn’t right. Check the card on your table.', status: 404 };
    const n = this.rows(`SELECT COUNT(*) AS n FROM item WHERE trip = ? AND ok = 1`, t.id)[0].n;
    return { ok: true, wall: { names: t.wall_names, start: t.start_day || null, end: t.end_day || null, place: t.place || '', expires: t.expires, album: t.wall_album || null, trip: t.album_hash && t.wall_album ? t.id : null, count: n } };
  }
  /* a guest joins with just their name: they get a member token for this phone, and can only add photos and a wish */
  wallJoin({ day, ip, now, slug, tokenHash, nick }) {
    const t = this.wallRow(slug, now); if (!t) return this.wallPeek({ slug, now });
    const r = this.join({ day, ip, now, trip: t.id, keyHash: t.key_hash, tokenHash, nick, guest: true }); if (!r.ok) return r;
    return { ok: true, trip: t.id, member: r.member, ...this.wallPeek({ slug, now }) };
  }
  guest(trip, member, tokenHash, now) { const t = this.rows(`SELECT * FROM trip WHERE id = ?`, trip)[0]; return t && t.wall_slug && t.expires > now && this.member(trip, member, tokenHash) && !this.rows(`SELECT 1 FROM member WHERE trip = ? AND id = ? AND gone IS NOT NULL`, trip, member).length ? t : null; }
  /* a guest's own corner: how many they've sent, their wish, and the album once the family shares it */
  wallMine({ trip, member, tokenHash, now }) {
    const t = this.guest(trip, member, tokenHash, now); if (!t) return { ok: false, error: 'This guest wall has ended, or the family removed you from it.', status: 404 };
    const m = this.rows(`SELECT nick, wish FROM member WHERE trip = ? AND id = ?`, trip, member)[0], c = this.rows(`SELECT COUNT(*) AS n, COALESCE(SUM(wall = 'show'), 0) AS shown FROM item WHERE trip = ? AND member = ? AND ok = 1`, trip, member)[0];
    return { ok: true, nick: m.nick, wish: m.wish || '', sent: c.n, shown: c.shown, left: Math.max(0, WALL.maxItemsPerMember - c.n), ...this.wallPeek({ slug: t.wall_slug, now }) };
  }
  wallWish({ trip, member, tokenHash, now, text }) {
    const t = this.guest(trip, member, tokenHash, now); if (!t) return { ok: false, error: 'This guest wall has ended, or the family removed you from it.', status: 404 };
    text = cleanWish(text);
    this.sql.exec(`UPDATE member SET wish = ?, wish_ok = ?, wish_at = ? WHERE trip = ? AND id = ?`, text || null, text && (t.wall_auto || member === t.owner) ? 1 : null, now, trip, member);
    return { ok: true, wish: text };
  }
  /* the family: the phone that turned the wall on, or a helper who joined with the family's helper link */
  owner(trip, keyHash, now, member, tokenHash) { const t = this.trip(trip, keyHash, now, member, tokenHash), m = t && this.member(trip, member, tokenHash); return t && t.wall_slug && t.key_hash === keyHash && m && !m.gone && (t.owner === member || m.helper) ? t : null; }
  /* the family shows or hides photos and wishes. 'show' puts them on the hall screen and in the album; 'hide' keeps them off both. */
  wallMod({ trip, keyHash, now, member, tokenHash, items, wishes, state }) {
    const t = this.owner(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'Only the family’s phone can approve photos', status: 403 };
    if (!['show', 'hide', null].includes(state ?? null)) return { ok: false, error: 'Unknown choice', status: 400 };
    for (const id of [].concat(items || []).slice(0, WALL.maxItems)) this.sql.exec(`UPDATE item SET wall = ? WHERE trip = ? AND id = ?`, state ?? null, trip, String(id));
    for (const id of [].concat(wishes || []).slice(0, WALL.maxMembers)) this.sql.exec(`UPDATE member SET wish_ok = ? WHERE trip = ? AND id = ? AND wish IS NOT NULL`, state === 'show' ? 1 : state === 'hide' ? 0 : null, trip, String(id));
    return { ok: true, ...this.view(t, member) };
  }
  /* the family's settings: auto-approve, names, dates, place; a new hall-screen key (the old screen link stops) */
  wallSet({ trip, keyHash, now, member, tokenHash, auto, names, start, end, place, screenHash, screenKey }) {
    const t = this.owner(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'Only the family’s phone can change the guest wall', status: 403 };
    if (auto !== undefined) this.sql.exec(`UPDATE trip SET wall_auto = ? WHERE id = ?`, auto ? 1 : 0, trip);
    if (names !== undefined) { const n = cleanTitle(names).slice(0, 40); if (n) this.sql.exec(`UPDATE trip SET wall_names = ?, title = ? WHERE id = ?`, n, `${n} · Wedding`, trip); }
    if (start !== undefined || end !== undefined) { const d = tripDays(start, end); this.sql.exec(`UPDATE trip SET start_day = ?, end_day = ? WHERE id = ?`, d.start, d.end, trip); }
    if (place !== undefined) this.sql.exec(`UPDATE trip SET place = ? WHERE id = ?`, cleanPlace(place) || null, trip);
    if (screenHash) this.sql.exec(`UPDATE trip SET wall_hash = ?, wall_skey = ? WHERE id = ?`, screenHash, typeof screenKey === 'string' && /^[0-9a-f]{36}$/.test(screenKey) ? screenKey : null, trip);
    return { ok: true, ...this.view(this.trip(trip, keyHash, now, member, tokenHash), member) };
  }
  /* the wedding pack unlocks the full guest wall (2,000 photos and clips); the Worker checks the purchase first */
  wallUnlock({ trip, keyHash, now, member, tokenHash }) {
    const t = this.owner(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'Only the family’s phone can unlock the guest wall', status: 403 };
    this.sql.exec(`UPDATE trip SET wall_paid = 1 WHERE id = ?`, trip);
    return { ok: true, ...this.view(this.trip(trip, keyHash, now, member, tokenHash), member) };
  }
  /* what the hall screen shows: approved photos and clips with each guest's name and wish (newest first), and approved wishes */
  wallScreen({ trip, screenHash, now }) {
    const t = this.rows(`SELECT * FROM trip WHERE id = ?`, trip)[0];
    if (!t || !t.wall_slug || t.expires <= now || !screenHash || t.wall_hash !== screenHash) return { ok: false, error: 'This screen link has expired or was changed. Open the new one from the family’s phone.', status: 404 };
    const ms = new Map(this.rows(`SELECT id, nick, wish, wish_ok, gone FROM member WHERE trip = ?`, trip).map(m => [m.id, m]));
    const items = this.rows(`SELECT id, member, kind, w, h, dur, added FROM item WHERE trip = ? AND ok = 1 AND wall = 'show' ORDER BY added DESC LIMIT 400`, trip)
      .map(i => { const m = ms.get(i.member) || {}; return { id: i.id, kind: i.kind, w: i.w, h: i.h, dur: i.dur, at: i.added, by: m.id === t.owner ? '' : m.nick || '', wish: m.wish_ok === 1 ? m.wish : '' }; });
    const wishes = [...ms.values()].filter(m => m.wish && m.wish_ok === 1 && !m.gone).map(m => ({ by: m.nick, wish: m.wish }));
    const total = this.rows(`SELECT COUNT(*) AS n FROM item WHERE trip = ? AND ok = 1`, trip)[0].n;
    return { ok: true, wall: { names: t.wall_names, slug: t.wall_slug, start: t.start_day || null, end: t.end_day || null, place: t.place || '' }, items, wishes, total, guests: ms.size - 1 };
  }
  /* ---------- the trip recap drop ---------- */
  /* the organiser drops (or updates) the recap: worked out from the trip's records now and kept as it is, so everyone sees
     the same story. The first drop also makes the view-only recap link's key. names: show first names on that link. */
  dropRecap({ trip, keyHash, now, member, tokenHash, names, recapKey }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (!this.member(trip, member, tokenHash) || t.owner !== member) return { ok: false, error: 'Only the organiser drops the recap', status: 403 };
    const items = this.rows(`SELECT * FROM item WHERE trip = ? AND ok = 1`, trip);
    if (items.length < RECAP.minItems) return { ok: false, error: `Add at least ${RECAP.minItems} photos or clips first. A recap needs a bit to work with.`, status: 400 };
    const R = buildRecap({ trip: t, members: this.rows(`SELECT id, nick, gone FROM member WHERE trip = ?`, trip), items, votes: this.rows(`SELECT item, member FROM vote WHERE trip = ?`, trip), fb: this.rows(`SELECT member, kind FROM fb WHERE trip = ?`, trip), now, by: member, names: names !== false });
    // the link key is kept as it is (not a hash) so everyone in the trip can share the same link; it only ever shows the recap
    const rk = t.recap_key || (typeof recapKey === 'string' && /^[0-9a-f]{36}$/.test(recapKey) ? recapKey : null);
    this.sql.exec(`UPDATE trip SET recap = ?, recap_key = ? WHERE id = ?`, JSON.stringify(R), rk, trip);
    return { ok: true, ...this.view(this.trip(trip, keyHash, now, member, tokenHash), member) };
  }
  /* the organiser turns the recap link off (on: a new key, so the old link stays off) */
  recapLink({ trip, keyHash, now, member, tokenHash, recapKey }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (!this.member(trip, member, tokenHash) || t.owner !== member) return { ok: false, error: 'Only the organiser can change the recap link', status: 403 };
    if (!t.recap) return { ok: false, error: 'Drop the recap first', status: 400 };
    this.sql.exec(`UPDATE trip SET recap_key = ? WHERE id = ?`, typeof recapKey === 'string' && /^[0-9a-f]{36}$/.test(recapKey) ? recapKey : null, trip);
    return { ok: true, ...this.view(this.trip(trip, keyHash, now, member, tokenHash), member) };
  }
  /* what a recap link shows: the story, without anyone's per-person numbers (and without names if the organiser said so) */
  recapView({ trip, recapKey, now }) {
    const t = this.rows(`SELECT expires, recap, recap_key FROM trip WHERE id = ?`, trip)[0];
    if (!t || t.expires <= now || !t.recap || !t.recap_key || t.recap_key !== recapKey) return { ok: false, error: 'This recap link has expired or was turned off.', status: 404 };
    return { ok: true, recap: publicRecap(JSON.parse(t.recap)), expires: t.expires };
  }
  /* may this person (link key, member token, album key or recap key) fetch this file? */
  access({ trip, keyHash, now, member, tokenHash, albumHash, recapKey, screenHash, item }) {
    if (screenHash) { const t = this.rows(`SELECT wall_hash, expires FROM trip WHERE id = ?`, trip)[0]; return { ok: !!(t && t.expires > now && t.wall_hash === screenHash && this.rows(`SELECT 1 FROM item WHERE trip = ? AND id = ? AND ok = 1 AND wall = 'show'`, trip, item).length) }; }
    if (recapKey) { const t = this.rows(`SELECT recap, recap_key, expires FROM trip WHERE id = ?`, trip)[0]; return { ok: !!(t && t.expires > now && t.recap && t.recap_key === recapKey && recapItems(JSON.parse(t.recap)).has(item) && this.rows(`SELECT 1 FROM item WHERE trip = ? AND id = ? AND ok = 1`, trip, item).length) }; }
    if (albumHash) { const t = this.rows(`SELECT album_hash, expires FROM trip WHERE id = ?`, trip)[0]; return { ok: !!(t && t.expires > now && t.album_hash === albumHash && this.rows(`SELECT 1 FROM item i JOIN trip t ON t.id = i.trip WHERE i.trip = ? AND i.id = ? AND i.ok = 1 AND (i.pick IS NULL OR i.pick != 'out') AND (t.wall_slug IS NULL OR i.wall = 'show')`, trip, item).length) }; }
    return { ok: !!this.trip(trip, keyHash, now, member, tokenHash) };
  }
  /* before an upload: check the limits and hold space for it */
  reserve({ trip, keyHash, now, member, tokenHash, kind, bytes, thumbBytes, w, h, dur, time, totalGB, fp, flag }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (!this.member(trip, member, tokenHash)) return { ok: false, error: 'Join this trip first', status: 403 };
    if (kind !== 'photo' && kind !== 'video') return { ok: false, error: 'Only photos and clips can be added', status: 400 };
    const max = kind === 'photo' ? TRIP.maxPhotoBytes : TRIP.maxVideoBytes;
    if (!(bytes > 0) || bytes > max || !(thumbBytes > 0) || thumbBytes > TRIP.maxThumbBytes) return { ok: false, error: 'This file is too big to share', status: 413 };
    fp = cleanFp(fp);
    if (fp) { const d = this.rows(`SELECT id, member FROM item WHERE trip = ? AND fp = ?`, trip, fp)[0]; if (d) return { ok: false, error: 'Already in the trip', status: 409, dup: d.id, by: d.member }; }
    const L = lim(t), all = this.rows(`SELECT COUNT(*) AS n, COALESCE(SUM(member = ?), 0) AS mine FROM item WHERE trip = ?`, member, trip)[0];
    if (all.n >= L.maxItems) return { ok: false, error: t.wall_slug && !t.wall_paid ? `This guest wall has reached its ${L.maxItems} free photos. The family can unlock more with the wedding pack.` : `This ${t.wall_slug ? 'guest wall' : 'trip'} is full (${L.maxItems} photos and clips).`, status: 409, full: true };
    if (all.mine >= L.maxItemsPerMember && !(t.wall_slug && member === t.owner)) return { ok: false, error: `You’ve added ${L.maxItemsPerMember}, the most one person can add.`, status: 409 };
    const size = bytes + thumbBytes;
    if (t.bytes + size > L.maxTripBytes) return { ok: false, error: `This ${t.wall_slug ? 'guest wall' : 'trip'} is out of space (${Math.round(L.maxTripBytes / 1073741824)} GB).`, status: 409 };
    if (this.totalBytes() + size > (totalGB || TRIP.totalGB) * 1073741824) return { ok: false, error: 'Shared trips are out of space right now. Please try again in a few days.', status: 507 };
    let id; do id = this.code(12); while (this.rows(`SELECT 1 FROM item WHERE trip = ? AND id = ?`, trip, id).length);
    // on a guest wall, the family's own photos (and everything, with auto-approve on) go straight on the wall
    // the guest's phone flags a photo that is blurry, too dark or bright, or a near-copy: it stays off the wall until the family shows it
    flag = t.wall_slug && ['blur', 'dark', 'bright', 'dup'].includes(flag) ? flag : null;
    const wall = !t.wall_slug ? null : flag ? 'hide' : t.wall_auto || member === t.owner ? 'show' : null;
    this.sql.exec(`INSERT INTO item (trip, id, member, kind, bytes, w, h, dur, time, added, fp, wall, flag) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`, trip, id, member, kind, size,
      Math.round(num(w, 1e5)) || null, Math.round(num(h, 1e5)) || null, num(dur, 3600) || null, Math.round(num(time, 4e12)) || null, now, fp, wall, flag);
    this.sql.exec(`UPDATE trip SET bytes = bytes + ? WHERE id = ?`, size, trip);
    return { ok: true, item: id };
  }
  commit({ trip, item }) { this.sql.exec(`UPDATE item SET ok = 1 WHERE trip = ? AND id = ?`, trip, item); return { ok: true }; }
  cancel({ trip, item }) { const it = this.rows(`SELECT bytes FROM item WHERE trip = ? AND id = ? AND ok = 0`, trip, item)[0]; if (it) { this.sql.exec(`DELETE FROM item WHERE trip = ? AND id = ?`, trip, item); this.sql.exec(`UPDATE trip SET bytes = MAX(0, bytes - ?) WHERE id = ?`, it.bytes, trip); } return { ok: true }; }
  /* the person who added something, or the trip's owner, can take it out */
  remove({ trip, keyHash, now, member, tokenHash, item }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    const m = this.member(trip, member, tokenHash); if (!m) return { ok: false, error: 'Join this trip first', status: 403 };
    const it = this.rows(`SELECT * FROM item WHERE trip = ? AND id = ?`, trip, item)[0]; if (!it) return { ok: true, keys: [] };
    if (it.member !== m.id && t.owner !== m.id) return { ok: false, error: 'Only the person who added it, or the trip’s owner, can remove it', status: 403 };
    this.sql.exec(`DELETE FROM item WHERE trip = ? AND id = ?`, trip, item); this.sql.exec(`UPDATE trip SET bytes = MAX(0, bytes - ?) WHERE id = ?`, it.bytes, trip);
    if (t.cover === item) this.sql.exec(`UPDATE trip SET cover = NULL WHERE id = ?`, trip);
    this.sql.exec(`DELETE FROM vote WHERE trip = ? AND item = ?`, trip, item); this.sql.exec(`DELETE FROM fb WHERE trip = ? AND item = ?`, trip, item);
    return { ok: true, keys: [objKey(trip, item, 'file'), objKey(trip, item, 'thumb')] };
  }
  /* the trip's name, dates, place and cover: only the person who made it changes them */
  details({ trip, keyHash, now, member, tokenHash, title, start, end, place, cover }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (!this.member(trip, member, tokenHash)) return { ok: false, error: 'Join this trip first', status: 403 };
    if (t.owner !== member) return { ok: false, error: 'Only the person who made this trip can change its details', status: 403 };
    title = cleanTitle(title); if (title) this.sql.exec(`UPDATE trip SET title = ? WHERE id = ?`, title, trip);
    if (start !== undefined || end !== undefined) { const d = tripDays(start, end); this.sql.exec(`UPDATE trip SET start_day = ?, end_day = ? WHERE id = ?`, d.start, d.end, trip); }
    if (place !== undefined) this.sql.exec(`UPDATE trip SET place = ? WHERE id = ?`, cleanPlace(place) || null, trip);
    if (cover !== undefined) {
      const c = cover === null || cover === '' ? null : this.rows(`SELECT id FROM item WHERE trip = ? AND id = ? AND ok = 1 AND kind = 'photo'`, trip, String(cover))[0]?.id;
      if (cover && !c) return { ok: false, error: 'That photo isn’t in the trip any more', status: 404 };
      this.sql.exec(`UPDATE trip SET cover = ? WHERE id = ?`, c || null, trip);
    }
    return { ok: true, ...this.view(this.trip(trip, keyHash, now, member, tokenHash), member) };
  }
  rename(b) { return this.details({ ...b, start: undefined, end: undefined, place: undefined, cover: undefined }); }
  /* a short caption or moment note on a photo or clip: by the person who added it (or the trip's owner) */
  caption({ trip, keyHash, now, member, tokenHash, item, caption }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    const m = this.member(trip, member, tokenHash); if (!m) return { ok: false, error: 'Join this trip first', status: 403 };
    const it = this.rows(`SELECT member FROM item WHERE trip = ? AND id = ? AND ok = 1`, trip, item)[0]; if (!it) return { ok: false, error: 'That photo isn’t in the trip any more', status: 404 };
    if (it.member !== m.id && t.owner !== m.id) return { ok: false, error: 'Only the person who added it can write its note', status: 403 };
    caption = cleanCaption(caption); this.sql.exec(`UPDATE item SET caption = ? WHERE trip = ? AND id = ?`, caption || null, trip, item);
    return { ok: true, caption };
  }
  /* ---------- picking together ---------- */
  /* anyone in the trip can mark a photo or clip as a favourite for the reel (one vote each), or take their vote back */
  vote({ trip, keyHash, now, member, tokenHash, item, on }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (!this.member(trip, member, tokenHash)) return { ok: false, error: 'Join this trip first', status: 403 };
    if (!this.rows(`SELECT 1 FROM item WHERE trip = ? AND id = ? AND ok = 1`, trip, item).length) return { ok: false, error: 'That photo isn’t in the trip any more', status: 404 };
    if (on) this.sql.exec(`INSERT OR IGNORE INTO vote (trip, item, member, at) VALUES (?, ?, ?, ?)`, trip, item, member, now);
    else this.sql.exec(`DELETE FROM vote WHERE trip = ? AND item = ? AND member = ?`, trip, item, member);
    return { ok: true, votes: this.rows(`SELECT member FROM vote WHERE trip = ? AND item = ? ORDER BY at`, trip, item).map(r => r.member) };
  }
  /* the organiser decides: 'in' (goes in the reel), 'out' (left out; the file stays in the trip) or null (let TripEdit choose) */
  pick({ trip, keyHash, now, member, tokenHash, items, pick }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (!this.member(trip, member, tokenHash)) return { ok: false, error: 'Join this trip first', status: 403 };
    if (t.owner !== member) return { ok: false, error: 'Only the organiser decides what goes in the reel. Vote for your favourites instead.', status: 403 };
    if (!['in', 'out', null].includes(pick ?? null)) return { ok: false, error: 'Unknown choice', status: 400 };
    for (const id of [].concat(items || []).slice(0, TRIP.maxItems)) this.sql.exec(`UPDATE item SET pick = ? WHERE trip = ? AND id = ?`, pick ?? null, trip, String(id));
    return { ok: true };
  }
  /* the organiser has reviewed the picks: anything added after this shows as new until the next review */
  approve({ trip, keyHash, now, member, tokenHash }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (!this.member(trip, member, tokenHash) || t.owner !== member) return { ok: false, error: 'Only the organiser approves the picks', status: 403 };
    this.sql.exec(`UPDATE trip SET sel_at = ? WHERE id = ?`, now, trip); return { ok: true, selAt: now };
  }
  /* the organiser marks which version of the group reel is the approved one (its name and a short summary) */
  approveReel({ trip, keyHash, now, member, tokenHash, reel }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (!this.member(trip, member, tokenHash) || t.owner !== member) return { ok: false, error: 'Only the organiser approves the reel', status: 403 };
    const r = reel && typeof reel === 'object' ? reel : {}, txt = (v, n) => cleanCaption(String(v ?? '')).slice(0, n);
    const ok = { name: txt(r.name, 40) || 'Reel', n: Math.round(num(r.n, 99)) || 1, summary: txt(r.summary, 140), len: Math.round(num(r.len, 600)), shots: Math.round(num(r.shots, 999)), at: now, by: member, draft: typeof r.draft === 'string' && /^[a-z2-9]{8}$/.test(r.draft) ? r.draft : null };
    this.sql.exec(`UPDATE trip SET reel_ok = ? WHERE id = ?`, JSON.stringify(ok), trip); return { ok: true, approved: ok };
  }
  /* the organiser shares a draft of the reel with the group: its shot list (items, seconds, captions), not a video */
  shareDraft({ trip, keyHash, now, member, tokenHash, draft }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (!this.member(trip, member, tokenHash) || t.owner !== member) return { ok: false, error: 'Only the organiser shares drafts', status: 403 };
    const d = draft && typeof draft === 'object' ? draft : {}, have = new Set(this.rows(`SELECT id FROM item WHERE trip = ? AND ok = 1`, trip).map(r => r.id));
    const segs = (Array.isArray(d.segs) ? d.segs : []).slice(0, 120).filter(g => g && have.has(String(g.i))).map(g => ({ i: String(g.i), d: Math.round(num(g.d, 60) * 100) / 100, ...(g.c ? { c: cleanCaption(String(g.c)).slice(0, 60) } : {}) }));
    if (!segs.length) return { ok: false, error: 'This draft has no shots', status: 400 };
    let id; do id = this.code(8); while (this.rows(`SELECT 1 FROM draft WHERE trip = ? AND id = ?`, trip, id).length);
    this.sql.exec(`INSERT INTO draft (trip, id, n, name, summary, plan, at) VALUES (?, ?, ?, ?, ?, ?, ?)`, trip, id, Math.round(num(d.n, 99)) || 1, cleanCaption(String(d.name || '')).slice(0, 40) || 'Draft', cleanCaption(String(d.summary || '')), JSON.stringify({ segs, len: Math.round(segs.reduce((a, g) => a + g.d, 0)), music: cleanTitle(String(d.music || '')).slice(0, 20) }), now);
    const old = this.rows(`SELECT id FROM draft WHERE trip = ? ORDER BY at DESC LIMIT -1 OFFSET ?`, trip, TRIP.maxDrafts).map(r => r.id);
    for (const o of old) { this.sql.exec(`DELETE FROM draft WHERE trip = ? AND id = ?`, trip, o); this.sql.exec(`DELETE FROM fb WHERE trip = ? AND draft = ?`, trip, o); }
    return { ok: true, id };
  }
  /* anyone reacts to a shot (emoji) or suggests something: cut a shot, add a moment from the trip, or a short note */
  feedback({ trip, keyHash, now, member, tokenHash, draft, kind, item, emoji, text }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (!this.member(trip, member, tokenHash)) return { ok: false, error: 'Join this trip first', status: 403 };
    if (!this.rows(`SELECT 1 FROM draft WHERE trip = ? AND id = ?`, trip, String(draft)).length) return { ok: false, error: 'That draft was replaced by a newer one', status: 404 };
    if (!['react', 'cut', 'add', 'note'].includes(kind)) return { ok: false, error: 'Unknown suggestion', status: 400 };
    if (this.rows(`SELECT COUNT(*) AS n FROM fb WHERE trip = ?`, trip)[0].n >= TRIP.maxFeedback) return { ok: false, error: 'This trip has too many reactions already', status: 409 };
    item = item ? String(item) : null; if (item && !this.rows(`SELECT 1 FROM item WHERE trip = ? AND id = ?`, trip, item).length) return { ok: false, error: 'That photo isn’t in the trip any more', status: 404 };
    if ((kind === 'cut' || kind === 'add' || kind === 'react') && !item) return { ok: false, error: 'Pick a shot first', status: 400 };
    emoji = kind === 'react' ? (['😂', '❤️', '🔥', '😮', '👏'].includes(emoji) ? emoji : null) : null; if (kind === 'react' && !emoji) return { ok: false, error: 'Unknown reaction', status: 400 };
    text = cleanCaption(text || ''); if (kind === 'note' && !text) return { ok: false, error: 'Write your suggestion first', status: 400 };
    if (kind === 'react') { // one reaction per person per shot: tapping another replaces it, the same one takes it back
      const had = this.rows(`SELECT id, emoji FROM fb WHERE trip = ? AND draft = ? AND member = ? AND kind = 'react' AND item = ?`, trip, String(draft), member, item)[0];
      if (had) { this.sql.exec(`DELETE FROM fb WHERE trip = ? AND id = ?`, trip, had.id); if (had.emoji === emoji) return { ok: true, removed: true }; }
    }
    let id; do id = this.code(10); while (this.rows(`SELECT 1 FROM fb WHERE trip = ? AND id = ?`, trip, id).length);
    this.sql.exec(`INSERT INTO fb (trip, id, draft, member, kind, item, emoji, text, at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`, trip, id, String(draft), member, kind, item, emoji, text || null, now);
    return { ok: true, id };
  }
  /* the organiser accepts or ignores a suggestion (or opens it again); the person who made it can take it back */
  settle({ trip, keyHash, now, member, tokenHash, id, state }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (!this.member(trip, member, tokenHash)) return { ok: false, error: 'Join this trip first', status: 403 };
    const f = this.rows(`SELECT * FROM fb WHERE trip = ? AND id = ?`, trip, String(id))[0]; if (!f) return { ok: true };
    if (state === 'delete') { if (f.member !== member && t.owner !== member) return { ok: false, error: 'Only the person who wrote it can take it back', status: 403 }; this.sql.exec(`DELETE FROM fb WHERE trip = ? AND id = ?`, trip, f.id); return { ok: true }; }
    if (t.owner !== member) return { ok: false, error: 'Only the organiser accepts suggestions', status: 403 };
    if (!['open', 'accepted', 'ignored'].includes(state)) return { ok: false, error: 'Unknown choice', status: 400 };
    this.sql.exec(`UPDATE fb SET state = ? WHERE trip = ? AND id = ?`, state, trip, f.id); return { ok: true };
  }
  /* what each photo looks like to the picking code (brightness grid, sharpness, faces...), worked out once on whichever
     phone first needs it and shared, so nobody else has to download the photos to compare them */
  meta({ trip, keyHash, now, member, tokenHash, metas }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    if (!this.member(trip, member, tokenHash)) return { ok: false, error: 'Join this trip first', status: 403 };
    let n = 0;
    for (const [id, m] of Object.entries(metas || {}).slice(0, 100)) {
      if (typeof m !== 'string' || m.length > 8192) continue; try { if (typeof JSON.parse(m) !== 'object') continue; } catch (e) { continue; }
      if (!this.rows(`SELECT 1 FROM item WHERE trip = ? AND id = ?`, trip, id).length) continue;
      this.sql.exec(`UPDATE item SET meta = ? WHERE trip = ? AND id = ?`, m, trip, id); n++;
    }
    return { ok: true, saved: n };
  }
  metas({ trip, keyHash, now, member, tokenHash }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: false, error: 'This trip has ended or was deleted.', status: 404 };
    const out = {}; for (const r of this.rows(`SELECT id, meta FROM item WHERE trip = ? AND ok = 1 AND meta IS NOT NULL`, trip)) out[r.id] = r.meta;
    return { ok: true, metas: out };
  }
  /* the owner deletes the whole trip; the Worker then deletes the files */
  drop({ trip, keyHash, now, member, tokenHash }) {
    const t = this.trip(trip, keyHash, now, member, tokenHash); if (!t) return { ok: true };
    if (t.owner !== member || !this.member(trip, member, tokenHash)) return { ok: false, error: 'Only the person who made this trip can delete it', status: 403 };
    this.forget(trip); return { ok: true };
  }
  forget(trip) { for (const tb of ['item', 'member', 'vote', 'draft', 'fb']) this.sql.exec(`DELETE FROM ${tb} WHERE trip = ?`, trip); this.sql.exec(`DELETE FROM trip WHERE id = ?`, trip); }
  /* housekeeping: trips past their end date and uploads that never finished. Returns what to delete from R2. */
  sweep({ now }) {
    const trips = this.rows(`SELECT id FROM trip WHERE expires <= ?`, now).map(r => r.id);
    for (const id of trips) this.forget(id);
    const stale = this.rows(`SELECT trip, id FROM item WHERE ok = 0 AND added < ?`, now - TRIP.pendingMs);
    for (const s of stale) this.cancel({ trip: s.trip, item: s.id });
    return { ok: true, trips, keys: stale.flatMap(s => [objKey(s.trip, s.id, 'file'), objKey(s.trip, s.id, 'thumb')]) };
  }
  stats() { const t = this.rows(`SELECT COUNT(*) AS trips, COALESCE(SUM(bytes), 0) AS bytes FROM trip`)[0]; return { ...t, items: this.rows(`SELECT COUNT(*) AS n FROM item WHERE ok = 1`)[0].n, members: this.rows(`SELECT COUNT(*) AS n FROM member`)[0].n }; }
}

/* deletes every file of a trip from R2 */
export async function dropFiles(bucket, trip) {
  if (!bucket) return; let cursor;
  do { const l = await bucket.list({ prefix: `t/${trip}/`, cursor, limit: 1000 }); if (l.objects.length) await bucket.delete(l.objects.map(o => o.key)); cursor = l.truncated ? l.cursor : null; } while (cursor);
}

const ACTIONS = ['create', 'peek', 'join', 'list', 'reserve', 'commit', 'cancel', 'remove', 'rename', 'details', 'caption', 'vote', 'pick', 'approve', 'approveReel', 'shareDraft', 'feedback', 'settle', 'meta', 'metas', 'drop', 'stats', 'relink', 'kick', 'album', 'albumView', 'access', 'dropRecap', 'recapLink', 'recapView', 'wallCreate', 'wallPeek', 'wallJoin', 'wallMine', 'wallWish', 'wallMod', 'wallSet', 'wallScreen', 'wallUnlock'];
/* On a guest wall, guests only add: they can't list, vote or download what other guests sent (those wait for the family). */
const GUEST_OK = ['reserve', 'commit', 'cancel', 'remove', 'wallMine', 'wallWish'];
export class Trips {
  constructor(ctx, env) { this.ctx = ctx; this.env = env || {}; this.store = new TripStore(ctx.storage.sql); }
  async fetch(request) {
    const path = new URL(request.url).pathname.slice(1), body = await request.json().catch(() => ({}));
    if (!ACTIONS.includes(path)) return json({ error: 'not found' }, 404);
    if (typeof body.trip === 'string' && !GUEST_OK.includes(path) && !path.startsWith('wall') && body.keyHash !== undefined) {
      const t = this.store.rows(`SELECT key_hash, wall_slug FROM trip WHERE id = ?`, body.trip)[0];
      if (t && t.wall_slug && t.key_hash !== body.keyHash) return json({ ok: false, error: 'Guests can add photos and a wish. The family approves what shows.', status: 403 });
    }
    const r = this.store[path](body);
    if ((path === 'create' || path === 'wallCreate') && this.ctx.storage.getAlarm && !(await this.ctx.storage.getAlarm())) await this.ctx.storage.setAlarm(Date.now() + 6 * 3600e3);
    return json(r);
  }
  /* every 6 hours while any trip exists: delete expired trips and unfinished uploads */
  async alarm() {
    const r = this.store.sweep({ now: Date.now() });
    for (const id of r.trips) await dropFiles(this.env.TRIPS, id);
    if (r.keys.length && this.env.TRIPS) await this.env.TRIPS.delete(r.keys);
    if (this.store.stats().trips) await this.ctx.storage.setAlarm(Date.now() + 6 * 3600e3);
  }
}

/* Worker-side helpers */
const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
export const sha = async s => hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
export const tripKeyHash = key => sha('tripedit-trip-key:' + key);
export const albumKeyHash = key => sha('tripedit-trip-album:' + key);
export const screenKeyHash = key => sha('tripedit-wall-screen:' + key);
export const memberHash = token => sha('tripedit-trip-member:' + token);
export const tripIp = async request => (await sha('tripedit-trip-ip:' + (request.headers.get('cf-connecting-ip') || 'unknown'))).slice(0, 20);
export const newSecret = () => [...crypto.getRandomValues(new Uint8Array(18))].map(b => b.toString(16).padStart(2, '0')).join('');
export const cleanKey = k => typeof k === 'string' && /^[0-9a-f]{36}$/.test(k) ? k : null;
export async function tripCall(env, path, body) {
  const stub = env.TRIPS_DB.get(env.TRIPS_DB.idFromName('global'));
  const r = await stub.fetch('https://trips/' + path, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ day: dayKey(), now: Date.now(), ...body }) });
  return r.json();
}
