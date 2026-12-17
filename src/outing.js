/* ---------- Outings: dinners, lunches, pub and club nights, a few hours with friends or family ----------
   An outing is a trip project with P.outing = true, so import, Best shots, Review, Share, backups and cuts all work as
   they do for trips. What changes: a short 15–30s reel with its own edits, picks that favour group shots and keep only
   the best couple of food shots, a night fix for dark restaurant and bar photos, and names like "Friday at Toit · 12 Dec"
   made from the place (typed, or a named place from location data) and the time. All on this device. */

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const OUTING_LENS = [15, 20, 30];
// a photo dark enough for the night fix (restaurant, bar, club lighting)
const nightFixOn = it => (it?.m?.mean ?? 120) < 80;

/* does this look like a plate of food or a drink? From the 3x3 colour layout and sharpness, so a guess: a colourful,
   warm centre that stands out from its surroundings, sharp in the middle, no faces, no sky or landscape */
function foodScore(m, faces, o) {
  const s = m?.sig; if (!s || s.length !== 27 || faces > 0) return 0;
  const cell = k => [s[k * 3], s[k * 3 + 1], s[k * 3 + 2]], lum = q => 0.299 * q[0] + 0.587 * q[1] + 0.114 * q[2], sat = q => Math.max(...q) - Math.min(...q);
  const c = cell(4), ring = [0, 1, 2, 3, 5, 6, 7, 8].map(cell), ringSat = ring.reduce((a, q) => a + sat(q), 0) / ring.length;
  let f = 0;
  if (sat(c) > 38 && lum(c) > 45 && lum(c) < 220) f += 0.35;
  if (c[0] >= c[2] + 6) f += 0.15; // warm: curries, breads, desserts, beer
  if (sat(c) > ringSat + 10) f += 0.2; // the plate stands out from the table
  if ((m.sharpC || 0) > 1.3 * ((m.sharpE || 0) + 1)) f += 0.2; // a close-up: sharp middle, soft edges
  f -= 0.5 * o.sky + 0.3 * o.mountain + 0.4 * o.beach + 0.3 * o.water;
  if ((m.skin || 0) > 0.12) f -= 0.25;
  return clamp(f, 0, 1);
}

/* the hour an outing happened at (wall clock), counting after midnight as late night */
const hourOf = t => { const d = new Date(t || 0), h = d.getUTCHours() + d.getUTCMinutes() / 60; return h < 4 ? h + 24 : h; };
const weekdayOf = key => new Date(key + 'T12:00:00Z').getUTCDay();
/* "dinner", "lunch", "night out"... from the middle of the outing and what the photos show */
function outingPart(items, wd, pr) {
  if (!items.length) return 'outing';
  const ts = items.map(i => i.time || 0).sort((a, b) => a - b), h = hourOf(ts[ts.length >> 1]), weekend = wd === 0 || wd === 6;
  if (h < 11) return weekend && h >= 9 ? 'brunch' : 'breakfast';
  if (h < 12.5) return weekend ? 'brunch' : 'lunch';
  if (h < 16) return 'lunch';
  if (h < 19) return 'evening';
  if (h < 22.5) return pr.food >= 0.12 || pr.night < 0.5 ? 'dinner' : 'night out';
  return pr.food >= 0.25 ? 'late dinner' : 'night out';
}
/* the main named place: what the person typed, or a place they named, or the city from location data */
function outingPlace(P) {
  const main = [...(P._dests || [])].sort((a, b) => b.n - a.n)[0];
  const venue = (P.venue || '').trim() || (main && P.names.dest[main.id]) || '';
  return { venue, city: main?.place?.name || '' };
}
/* "Friday at Toit · 12 Dec", "Sunday lunch in Hyderabad · 7 Dec", "Saturday night out · 13 Dec" */
function outingTitle(P) {
  const items = ready(P); if (!items.length) return P.title;
  const key = P._days?.[0]?.key || dayKeyOf(Math.min(...items.map(i => i.time || 0))), wd = weekdayOf(key);
  const part = outingPart(items, wd, tripProfile(P)), { venue, city } = outingPlace(P), d = new Date(key + 'T12:00:00Z');
  const what = venue ? `${WEEKDAYS[wd]} at ${venue}` : city ? `${WEEKDAYS[wd]} ${part} in ${city}` : `${WEEKDAYS[wd]} ${part}`;
  return `${what} · ${d.getUTCDate()} ${MONTHS3[d.getUTCMonth()]}`;
}
/* section and caption name for an outing's day: "Friday dinner" (an outing that ran past 3am keeps one name per day) */
function outingDayLabel(P, key) {
  const c = P._odl || (P._odl = new Map()); if (c.has(key)) return c.get(key);
  const d = P._dayOf?.get(key), wd = weekdayOf(key), part = outingPart(d?.items || [], wd, P._oprof || (P._oprof = tripProfile(P)));
  const v = `${WEEKDAYS[wd]} ${part}`; c.set(key, v); return v;
}
/* photos all from a few hours of one day: probably an outing, not a trip */
function looksLikeOuting(P) {
  const items = ready(P); if (items.length < 4 || P._days?.length > 1) return false;
  const ts = items.map(i => i.time || 0); return Math.max(...ts) - Math.min(...ts) <= 12 * H;
}
function setOuting(P, on) {
  P.outing = !!on; P.kindChosen = true;
  P.settings.reelLen = on ? 20 : 45;
  P._odl = null; P._oprof = null;
  if (!P.titleEdited && !ready(P).length) P.title = on ? 'New outing' : 'New trip';
  if (P.cuts?.length || P.reel) { P.cuts = []; P.reel = null; P.cutAt = 0; } // trip edits don't suit an outing, and the other way round
  if (ready(P).length) { if (P.highlights) curate(P); else regroup(P); if (P.highlights) remakeReel(P); }
}

/* outing edits: short, people-first. Only offered to outings, and outings get only these (plus the story directions) */
Object.assign(EDITS, {
  oNight: { name: 'Night out', outing: true, look: 'pulse', open: 'cheers', end: 'lights', story: 'energy', pace: 'punchy', music: (pr, seed) => seed % 2 ? 'dropit' : 'bollypop',
    fit: pr => 0.2 + 1.1 * pr.night + 0.3 * pr.group + 0.15 * pr.city, bias: s => 0.1 * s.night + 0.1 * s.energy + 0.08 * s.smile + 0.06 * s.group },
  oTable: { name: 'Around the table', outing: true, look: 'family', open: 'food', end: 'group', story: 'meal', pace: 'steady', music: pr => pr.night > 0.4 ? 'lofi' : 'sunny',
    fit: pr => 0.2 + 1.4 * pr.food + 0.3 * pr.people, bias: s => 0.08 * s.food + 0.12 * s.people + 0.06 * s.group },
  oLaughs: { name: 'Candid laughs', outing: true, look: 'laugh', open: 'laugh', end: 'group', story: 'energy', pace: 'beat', clipShare: 0.8, music: (pr, seed) => seed % 2 ? 'bollypop' : 'dropit',
    fit: pr => 0.15 + 0.7 * pr.people + 0.5 * pr.smile + 0.2 * Math.min(1, pr.moving / 2), bias: s => 0.14 * s.smile + 0.12 * s.people + 0.1 * s.energy },
  oQuick: { name: '15-second recap', outing: true, look: 'social', open: 'peaks', end: 'group', story: 'tease', pace: 'beat', len: 15, music: (pr, seed) => seed % 2 ? 'bollypop' : 'dropit',
    fit: () => 0.45, bias: s => 0.1 * s.energy + 0.06 * s.smile + 0.05 * s.group },
});
Object.assign(OPENERS, {
  food: (s, it, q) => 0.4 * q + 0.9 * s.food - 0.2 * s.people + (it.type === 'video' ? -0.1 : 0),
  cheers: (s, it, q) => 0.4 * q + 0.45 * s.group + 0.35 * s.smile + 0.2 * s.people + 0.15 * s.night + (it.type === 'video' ? 0.25 * s.people * clamp((it.motion || 0) * 14, 0, 1) : 0),
});
Object.assign(OPEN_TEXT, { food: 'the food', cheers: 'the group' });
STORIES.meal = 'people, then the food, then the rest of the evening';
const OUTING_SUITS = { oNight: pr => pr.night >= 0.25, oTable: pr => pr.food >= 0.12, oLaughs: pr => pr.people >= 0.25 };
// outings skip the travel-film and photo-journal directions
const directionsFor = P => P?.event ? DIRECTIONS.filter(([k]) => ['dCine', 'dFamily', 'dSocial'].includes(k)) : P?.outing ? DIRECTIONS.filter(([k]) => ['dFunny', 'dFamily', 'dSocial'].includes(k)) : DIRECTIONS;

/* night fix for dark photos (on top of the one-tap enhance): lifts shadows more, keeps the mood of the lights,
   and smooths the grain that brightening brings out in the dark areas, leaving edges sharp */
function nightPass(c) {
  const r = Math.max(2, Math.round(Math.max(c.width, c.height) / 500)), bl = blurCopy(c, r), [, bi] = px(bl), bd = bi.data, [x, im] = px(c), d = im.data;
  for (let i = 0; i < d.length; i += 4) {
    const l = (d[i] + d[i + 1] + d[i + 2]) / 765, diff = Math.abs(d[i] - bd[i]) + Math.abs(d[i + 1] - bd[i + 1]) + Math.abs(d[i + 2] - bd[i + 2]);
    const k = 0.75 * (1 - l) ** 2 * clamp(1 - (diff - 12) / 36, 0, 1);
    for (let ch = 0; ch < 3; ch++) d[i + ch] += (bd[i + ch] - d[i + ch]) * k;
  }
  x.putImageData(im, 0, 0);
}
