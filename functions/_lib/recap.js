// Trip recap drops: a "year in review"-style story for one Friends trip, made from what the group shared. The organiser
// drops it once the trip is done (and can update it later); everyone in the trip gets it the next time they open the trip,
// and anyone can share a view-only recap link that shows only the numbers, the awards and a few chosen moments.
// Worked out here on the server from the trip's own records, so nobody can make up their stats. Photo times are the
// camera's wall-clock time stored as if it were UTC (see utcToWall in the app), so getUTCHours() is the local hour.
export const RECAP = {
  minItems: 4,     // a recap needs at least this much to say anything
  topMax: 9,       // "best moments" grid
  awardsMax: 7,
};
const H = 3600e3;
const pl = (n, w, p) => `${n} ${n === 1 ? w : p || w + 's'}`;
const dayOf = ms => new Date(ms - 3 * H).toISOString().slice(0, 10); // a photo at 1am still belongs to the evening before (as the app does)
const hourOf = ms => new Date(ms).getUTCHours();

/* The awards, in the order they're handed out. Each goes to the person with the highest score who has no award yet, so
   in a small group most people get one. score(person stats) -> number; 0 means "doesn't qualify". */
export const AWARDS = [
  { k: 'photographer', e: '📸', t: 'Official photographer', d: n => `${pl(n, 'photo')} shared`, score: p => p.photos },
  { k: 'fav', e: '⭐', t: 'Crowd favourite', d: n => `${pl(n, 'star')} from the group`, score: p => p.starsGot },
  { k: 'director', e: '🎬', t: 'The director', d: n => `${n} s of video`, score: p => Math.round(p.clipSec) },
  { k: 'night', e: '🦉', t: 'Night owl', d: n => `${pl(n, 'shot')} after 10 pm`, score: p => p.night },
  { k: 'early', e: '🌅', t: 'Early riser', d: n => `${pl(n, 'shot')} before 9 am`, score: p => p.early },
  { k: 'story', e: '✍️', t: 'Storyteller', d: n => `${pl(n, 'note')} written`, score: p => p.notes },
  { k: 'hype', e: '🔥', t: 'Hype squad', d: n => `${n} ${n === 1 ? 'star or reaction' : 'stars and reactions'} given`, score: p => p.gave },
  { k: 'first', e: '⚡', t: 'First to share', d: () => 'added the first photo', score: p => p.first ? 1 : 0 },
];

/* trip: the trip row; members: every member row (including people who were removed: their photos may still be in);
   items: committed items; votes, fb: the vote and feedback rows. */
export function buildRecap({ trip, members, items, votes, fb, now, by, names = true }) {
  items = items.filter(i => i.ok !== 0);
  const kept = items.filter(i => i.pick !== 'out');
  const starsOf = new Map(); for (const v of votes) starsOf.set(v.item, (starsOf.get(v.item) || 0) + 1);
  const P = new Map(members.map(m => [m.id, { id: m.id, nick: m.nick, gone: !!m.gone, n: 0, photos: 0, clips: 0, clipSec: 0, starsGot: 0, gave: 0, notes: 0, night: 0, early: 0, first: false }]));
  const first = items.slice().sort((a, b) => a.added - b.added)[0];
  for (const i of items) {
    const p = P.get(i.member); if (!p) continue;
    p.n++; if (i.kind === 'video') { p.clips++; p.clipSec += i.dur || 0; } else p.photos++;
    p.starsGot += starsOf.get(i.id) || 0; if (i.caption) p.notes++;
    if (i.time) { const h = hourOf(i.time); if (h >= 22 || h < 4) p.night++; else if (h >= 4 && h < 9) p.early++; }
  }
  if (first && P.get(first.member)) P.get(first.member).first = true;
  for (const v of votes) { const p = P.get(v.member); if (p) p.gave++; }
  for (const f of fb) { const p = P.get(f.member); if (p && f.kind === 'react') p.gave++; }
  // awards: only among people still in the trip who added something or took part
  const people = [...P.values()].filter(p => !p.gone && (p.n || p.gave));
  const awards = [], has = new Set();
  if (people.length >= 2) {
    for (const a of AWARDS) {
      if (awards.length >= RECAP.awardsMax) break;
      const c = people.filter(p => !has.has(p.id) && a.score(p) > 0).sort((x, y) => a.score(y) - a.score(x) || x.nick.localeCompare(y.nick))[0];
      if (!c) continue;
      has.add(c.id); awards.push({ k: a.k, e: a.e, t: a.t, d: a.d(a.score(c)), m: c.id, nick: c.nick });
    }
  }
  // days, busiest day and the hour the group took the most photos
  const timed = items.filter(i => i.time), byDay = new Map(), byHour = new Array(24).fill(0);
  for (const i of timed) { const d = dayOf(i.time); byDay.set(d, (byDay.get(d) || 0) + 1); byHour[hourOf(i.time)]++; }
  let days = byDay.size;
  if (trip.start_day && trip.end_day) days = Math.round((Date.parse(trip.end_day) - Date.parse(trip.start_day)) / 864e5) + 1;
  else if (trip.start_day && !days) days = 1;
  const busiest = [...byDay.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0];
  const peakH = timed.length ? byHour.indexOf(Math.max(...byHour)) : null;
  // shot of the trip: the photo with the most stars (ties: the organiser's pick, then the earliest); else the cover
  const photos = kept.filter(i => i.kind === 'photo');
  const rank = i => (starsOf.get(i.id) || 0) * 10 + (i.pick === 'in' ? 3 : 0);
  const starred = photos.slice().sort((a, b) => rank(b) - rank(a) || (a.time || a.added) - (b.time || b.added));
  const shot = (starred[0] && starsOf.get(starred[0].id) ? starred[0] : photos.find(i => i.id === trip.cover) || starred[0]) || null;
  // best moments: starred and organiser-picked first, then spread evenly across the trip so every day shows up
  const order = kept.slice().sort((a, b) => (a.time || a.added) - (b.time || b.added));
  const top = [], take = i => { if (i && !top.includes(i) && i !== shot && top.length < RECAP.topMax) top.push(i); };
  kept.filter(i => rank(i) > 0).sort((a, b) => rank(b) - rank(a)).slice(0, 5).forEach(take);
  const rest = order.filter(i => !top.includes(i) && i !== shot), need = RECAP.topMax - top.length;
  for (let k = 0; k < need && rest.length; k++) take(rest[Math.min(rest.length - 1, Math.floor((k + 0.5) * rest.length / need))]);
  top.sort((a, b) => (a.time || a.added) - (b.time || b.added));
  const nick = id => P.get(id)?.nick || '';
  const card = i => ({ id: i.id, kind: i.kind, w: i.w || null, h: i.h || null, dur: i.dur || null, time: i.time || null, by: i.member, nick: nick(i.member), caption: i.caption || '', stars: starsOf.get(i.id) || 0 });
  const cover = photos.find(i => i.id === trip.cover) || shot;
  const approved = trip.reel_ok ? JSON.parse(trip.reel_ok) : null;
  return {
    v: 1, at: now, by, names: !!names,
    title: trip.title, start: trip.start_day || null, end: trip.end_day || null, place: trip.place || '',
    cover: cover ? cover.id : null,
    n: {
      photos: items.filter(i => i.kind === 'photo').length, clips: items.filter(i => i.kind === 'video').length,
      people: [...P.values()].filter(p => !p.gone).length, days: Math.max(days, 0), clipSec: Math.round(items.reduce((a, i) => a + (i.kind === 'video' ? i.dur || 0 : 0), 0)),
      stars: votes.length, notes: items.filter(i => i.caption).length, reactions: fb.filter(f => f.kind === 'react').length,
    },
    busiest: busiest ? { day: busiest[0], n: busiest[1] } : null,
    peak: peakH === null ? null : { hour: peakH, n: byHour[peakH] },
    shot: shot ? card(shot) : null,
    top: top.map(card),
    awards,
    people: [...P.values()].filter(p => !p.gone).map(p => ({ id: p.id, nick: p.nick, n: p.n, photos: p.photos, clips: p.clips, clipSec: Math.round(p.clipSec), stars: p.starsGot, gave: p.gave, notes: p.notes })),
    reel: approved ? { name: approved.name, len: approved.len } : null,
  };
}

/* the recap as a view-only link shows it: with first names, or with them hidden if the organiser chose that */
export function publicRecap(R) {
  const alias = new Map(); let k = 0;
  const who = (id, n) => R.names ? n : (alias.has(id) ? alias.get(id) : (alias.set(id, `Friend ${++k}`), alias.get(id)));
  // keep aliases in a stable order: the order people appear in the recap's people list
  if (!R.names) for (const p of R.people) who(p.id, p.nick);
  const card = c => c && { ...c, by: undefined, nick: who(c.by, c.nick) };
  return {
    ...R, by: undefined,
    shot: card(R.shot), top: R.top.map(card),
    awards: R.awards.map(a => ({ ...a, m: undefined, nick: who(a.m, a.nick) })),
    people: undefined, // per-person numbers stay inside the trip
  };
}
/* the item ids a recap link may show */
export const recapItems = R => new Set([R.cover, R.shot?.id, ...R.top.map(c => c.id)].filter(Boolean));
