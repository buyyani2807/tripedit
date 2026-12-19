/* ---------- Events: weddings, engagements, birthdays, corporate events, pujas ----------
   An event is a trip project with P.event = { type, names }, so import, Best shots, Review, Share, backups, print and
   cuts all work as they do for trips. Meant for the thousands of photos and clips a photographer hands over (plus the
   family's own phones): TripEdit makes the album and the film, so the photographer is only needed to shoot.
   What changes:
   - chapters: each ceremony or part of the event becomes its own chapter (a gap of a few hours, or a new day, starts
     the next one). Wedding chapters are named with a guess (Haldi, Mehendi, Sangeet, Wedding, Reception) from colours
     and the time of day; any chapter can be renamed with one tap.
   - album: bigger (up to 300 photos), candid moments first, a few posed group photos per chapter instead of every stage
     photo, a couple of detail shots (decor, hands, jewellery), and the couple (or birthday star) in every chapter.
     The stars are the people in most photos (people.js), or the ones the person starred.
   - film: a highlight film of 1 to 5 minutes with chapter titles, a 60s teaser, a dance edit and a 30s reel.
   - print: a wedding album style (ivory and gold, chapter pages) and bigger books.
   All on this device. */

const EVENT_LENS = [60, 120, 180, 300];
const EVENT_GAP = 2.5 * H; // a break this long between photos starts the next chapter (Haldi in the morning, Mehendi at 4)
const EVENT_TYPES = {
  wedding: { name: 'Wedding', icon: 'rings', stars: 2, hint: 'Haldi, Mehendi, Sangeet, the wedding, reception' },
  engagement: { name: 'Engagement', icon: 'rings', stars: 2, hint: 'Ring ceremony, roka, the party' },
  birthday: { name: 'Birthday', icon: 'cake', stars: 1, hint: 'Cake cutting, games, the party' },
  corporate: { name: 'Corporate event', icon: 'mic', stars: 0, hint: 'Conference, offsite, annual day, awards' },
  other: { name: 'Celebration', icon: 'cheers', stars: 0, hint: 'Puja, housewarming, baby shower, anniversary' },
};
// quick names for a chapter, offered while typing one (any name can be typed)
const EVENT_CHAPTERS = {
  wedding: ['Getting ready', 'Haldi', 'Mehendi', 'Sangeet', 'Cocktail night', 'Baraat', 'Wedding', 'Pheras', 'Vidaai', 'Reception', 'Engagement', 'Puja', 'Pre-wedding shoot'],
  engagement: ['Getting ready', 'Ring ceremony', 'Roka', 'Party', 'Family dinner'],
  birthday: ['Cake cutting', 'Party', 'Games', 'Dinner', 'Return gifts'],
  corporate: ['Registration', 'Keynote', 'Sessions', 'Panel', 'Team activity', 'Awards', 'Gala dinner', 'Offsite'],
  other: ['Puja', 'Housewarming', 'Naming ceremony', 'Baby shower', 'Anniversary', 'Get-together', 'Dinner'],
};
const evType = P => EVENT_TYPES[P?.event?.type] ? P.event.type : 'other';
const evName = P => EVENT_TYPES[evType(P)].name;

/* ---------- chapters ---------- */
/* each photo's chapter key: the day ("2026-12-12") for a day's first part, "2026-12-12~2" for its next one */
function eventSessions(items) {
  const out = new Map(), list = items.filter(i => !i.dayOverride).sort((a, b) => a.time - b.time), used = new Map();
  let key = null, last = -Infinity, day = null;
  for (const it of list) {
    const d = dayKeyOf(it.time);
    if (d !== day || it.time - last >= EVENT_GAP) { const n = (used.get(d) || 0) + 1; used.set(d, n); key = n === 1 ? d : `${d}~${n}`; day = d; }
    out.set(it, key); last = it.time;
  }
  return out;
}
/* colours of one photo from its 3x3 colour layout: haldi yellow, mehendi green, bridal red */
function evColours(m) {
  const s = m?.sig, o = { y: 0, g: 0, r: 0 }; if (!s || s.length !== 27) return o;
  for (let k = 0; k < 9; k++) {
    const R = s[k * 3], G = s[k * 3 + 1], B = s[k * 3 + 2], sat = Math.max(R, G, B) - Math.min(R, G, B);
    if (R > 140 && G > 105 && B < G - 40 && R - B > 75) o.y++;
    else if (G > R + 8 && G > B + 6 && sat > 24) o.g++;
    else if (R > G + 55 && R > B + 35 && R > 100) o.r++;
  }
  o.y /= 9; o.g /= 9; o.r /= 9; return o;
}
/* what a chapter looks like: colours, how much of it is at night, its middle hour, how lively the clips are */
function evChapterTraits(d, idx, n) {
  const its = d.items.filter(i => i.m), k = its.length || 1, c = { y: 0, g: 0, r: 0 };
  for (const it of its) { const o = evColours(it.m); c.y += o.y / k; c.g += o.g / k; c.r += o.r / k; }
  const ts = d.items.map(i => i.time || 0).sort((a, b) => a - b), h = hourOf(ts[ts.length >> 1]);
  const night = its.filter(i => (i.m.mean ?? 120) < 70 || hourOf(i.time) >= 19).length / k;
  const vids = its.filter(i => i.type === 'video'), energy = vids.length ? vids.filter(v => (v.motion || 0) > 0.03).length / vids.length : 0;
  return { ...c, night, h, energy, pos: n > 1 ? idx / (n - 1) : 0, last: idx === n - 1 && n > 1 };
}
const WED_GUESS = {
  Haldi: t => 2.4 * t.y + (t.h < 15 ? 0.3 : -0.3) - 0.6 * t.night,
  Mehendi: t => 2 * t.g + (t.h >= 11 && t.h < 20 ? 0.25 : 0) - 0.4 * t.night,
  Sangeet: t => 0.85 * t.night + 0.4 * t.energy + (t.last ? -0.35 : 0.15) - t.y,
  Wedding: t => 1.6 * t.r + 0.25 + (t.pos >= 0.4 ? 0.15 : 0) - 0.8 * t.y,
  Reception: t => 0.8 * t.night + (t.last ? 0.6 : -0.25),
};
const timeWord = h => h < 12 ? 'Morning' : h < 16.5 ? 'Afternoon' : h < 20 ? 'Evening' : 'Night';
/* a guessed name for every chapter (worked out together, so two chapters don't get the same name) */
function eventChapterNames(P) {
  if (P._edl) return P._edl;
  const days = P._days || [], n = days.length, out = new Map(), type = evType(P);
  const traits = days.map((d, i) => evChapterTraits(d, i, n));
  { const took = new Set(); days.forEach(d => { const nm = evAiChapterName(d); if (nm && !took.has(nm)) { out.set(d.key, nm); took.add(nm); } }); } // ceremonies the AI recognised
  if (type === 'wedding' && n > 1) {
    const pairs = []; traits.forEach((t, i) => { for (const [nm, f] of Object.entries(WED_GUESS)) pairs.push({ i, nm, s: f(t) }); });
    pairs.sort((a, b) => b.s - a.s); const took = new Set();
    for (const v of out.values()) took.add(v);
    for (const p of pairs) if (p.s >= 0.35 && !out.has(days[p.i].key) && !took.has(p.nm)) { out.set(days[p.i].key, p.nm); took.add(p.nm); }
  }
  const single = { wedding: 'The wedding', engagement: 'Engagement', birthday: 'The party', corporate: 'The event', other: 'The celebration' }[type];
  const multiDay = new Set(days.map(d => d.key.slice(0, 10))).size > 1;
  days.forEach((d, i) => {
    if (out.has(d.key)) return;
    if (n === 1) { out.set(d.key, single); return; }
    const w = timeWord(traits[i].h); out.set(d.key, multiDay ? `${WEEKDAYS[weekdayOf(d.key.slice(0, 10))]} ${w.toLowerCase()}` : w);
  });
  // two chapters with the same time name get numbered
  const seen = new Map(); for (const [k, v] of out) { const c = (seen.get(v) || 0) + 1; seen.set(v, c); if (c > 1) out.set(k, `${v} ${c}`); }
  P._edl = out; return out;
}
const eventDayLabel = (P, key) => eventChapterNames(P).get(key) || 'Chapter';
const dayDate = key => key.slice(0, 10); // a chapter key's date

/* "Priya & Rahul · Wedding", or "Wedding · 12–14 Dec" with no names yet */
function eventTitle(P) {
  const names = (P.event?.names || '').trim(), type = evName(P);
  if (names) return `${names} · ${type}`;
  const days = P._days || []; if (!days.length) return `New ${type.toLowerCase()}`;
  const a = new Date(dayDate(days[0].key) + 'T12:00:00Z'), b = new Date(dayDate(days[days.length - 1].key) + 'T12:00:00Z');
  const fd = d => `${d.getUTCDate()} ${MONTHS3[d.getUTCMonth()]}`;
  return `${type} · ${dayDate(days[0].key) === dayDate(days[days.length - 1].key) ? fd(a) : a.getUTCMonth() === b.getUTCMonth() ? `${a.getUTCDate()}–${fd(b)}` : `${fd(a)} – ${fd(b)}`}`;
}
function setEvent(P, type) {
  const was = !!P.event;
  P.event = { ...(P.event || {}), type: EVENT_TYPES[type] ? type : 'wedding' }; P.outing = false; P.kindChosen = true;
  if (!was) P.settings.reelLen = 180;
  P._edl = null;
  if (!P.titleEdited && !ready(P).length) P.title = `New ${evName(P).toLowerCase()}`;
  if (!was && (P.cuts?.length || P.reel)) { P.cuts = []; P.reel = null; P.cutAt = 0; } // trip edits don't suit an event
  if (ready(P).length) { if (P.highlights) curate(P); else regroup(P); if (P.highlights) remakeReel(P); }
}
function unsetEvent(P) { if (!P.event) return; delete P.event; P._edl = null; P.settings.reelLen = 45; P.cuts = []; P.reel = null; P.cutAt = 0; }

/* ---------- the stars: the couple, the birthday girl or boy ---------- */
// the people the person starred, or else the one or two people in the most photos (a guess, said as one)
function eventStars(P) {
  const L = pplShown(P), mine = L.filter(o => o.fav);
  if (mine.length) return { ids: new Set(mine.map(o => o.id)), auto: false };
  const want = EVENT_TYPES[evType(P)].stars; if (!want || !L.length) return { ids: new Set(), auto: true };
  const withFaces = ready(P).filter(i => i._who?.length).length, min = Math.max(3, Math.round(withFaces * 0.08));
  const top = L.filter(o => o.n >= min).sort((a, b) => b.n - a.n).slice(0, want);
  return { ids: new Set(top.map(o => o.id)), auto: true };
}
const starsIn = (P, it) => { const st = P._stars?.ids; return st?.size ? (it._who || []).filter(p => st.has(p)).length : 0; };
const allStars = (P, it) => { const st = P._stars?.ids; return !!st?.size && starsIn(P, it) === st.size; };
function starWord(P, all) {
  const t = evType(P), names = pplShown(P).filter(o => P._stars?.ids.has(o.id) && o.name).map(o => o.name);
  if (all && names.length === P._stars.ids.size && names.length) return joinNames(names);
  if (t === 'birthday') return names[0] || 'the birthday star';
  return all ? 'the couple' : names[0] || 'one of the couple';
}

/* ---------- candid or posed, from the faces found on this device (best.js) ---------- */
// posed: three or more people, nearly all looking straight at the camera. candid: faces turned away, or a big laugh
function evShot(it) {
  if (it.type !== 'photo') return '';
  const f = mainFaces(it.fa).filter(x => x.lm); if (!f.length) return it._cat === 'detail' ? 'detail' : '';
  const looking = f.filter(x => (x.yaw ?? 1) < 0.22 && (x.gz ?? 1) < 0.55).length / f.length;
  const laugh = Math.max(0, ...f.map(x => (x.sm || 0) > 0.45 && (x.jaw || 0) > 0.22 ? 1 : 0));
  if (f.length >= 3 && looking >= 0.75 && !laugh) return 'posed';
  if (looking < 0.5 || laugh) return 'candid';
  return '';
}
/* an extra nudge for an event photo while the album is picked; sel = already chosen in this chapter */
function evPickScore(P, c, sel, quota) {
  const k = evShot(c); let s = 0;
  if (k === 'candid') s += 0.14;
  if (k === 'posed') { const n = sel.filter(x => evShot(x) === 'posed').length; s += n === 0 ? 0.12 : n >= Math.max(2, Math.round(quota * 0.22)) ? -0.45 : -0.04; }
  if (k === 'detail' || c._cat === 'detail') { const n = sel.filter(x => x._cat === 'detail').length; s += n === 0 ? 0.14 : n >= Math.max(2, Math.round(quota * 0.12)) ? -0.35 : 0; }
  if (allStars(P, c)) s += sel.some(x => allStars(P, x)) ? 0.08 : 0.25;
  return s;
}
function evSkipWhy(P, c, chosen, dl) {
  const k = evShot(c);
  if (k === 'posed' && chosen.filter(x => evShot(x) === 'posed').length >= 2) return `${dl} already has its best posed group photos`;
  if (c._cat === 'detail' && chosen.filter(x => x._cat === 'detail').length >= 2) return `${dl} already has its best detail shots`;
  return '';
}
function evWhy(P, p, dayPicks, dl) {
  if (allStars(P, p) && !dayPicks.some(x => x !== p && allStars(P, x) && x._q > p._q)) return `Best photo of ${starWord(P, true)} at ${dl}`;
  const k = evShot(p);
  if (k === 'candid') return (mainFaces(p.fa).some(x => (x.sm || 0) > 0.45 && (x.jaw || 0) > 0.22) ? 'Candid laugh' : 'Candid moment, nobody posing') + (starsIn(P, p) ? ` · with ${starWord(P, allStars(P, p))}` : '');
  if (k === 'posed') return `Best posed group photo from ${dl}`;
  if (p._cat === 'detail') return 'Detail shot: decor, hands, jewellery';
  if (starsIn(P, p)) return `Has ${starWord(P, allStars(P, p))}`;
  return '';
}
/* after the picks: every chapter gets a photo of the stars together, when there is one */
function evEnsureStars(P, picks, cands) {
  if ((P._stars?.ids.size || 0) < 1) return;
  for (const d of P._days) {
    if (picks.some(p => p._day === d.key && allStars(P, p))) continue;
    const c = cands.filter(c => c._day === d.key && !picks.includes(c) && allStars(P, c) && (c._q || 0) >= 0.18).sort((a, b) => b._q - a._q)[0];
    if (c) { picks.push(c); c._evStar = true; }
  }
}

/* ---------- film edits: only offered to events, and events get only these (plus three story directions) ---------- */
Object.assign(EDITS, {
  eFilm: { name: 'Highlight film', event: true, look: 'family', open: 'detail', end: 'stars', story: 'days', pace: 'steady', bars: 1,
    music: pr => pr.ev === 'corporate' ? 'epic' : pr.ev === 'birthday' ? 'sunny' : pr.night > 0.55 ? 'sufi' : 'romantic',
    fit: pr => 0.85 + (pr.days >= 2 ? 0.1 : 0), bias: s => 0.1 * s.people + 0.08 * s.smile + 0.04 * s.wide },
  eTeaser: { name: 'Teaser', event: true, look: 'teaser', open: 'peaks', end: 'stars', story: 'tease', pace: 'mixed', len: 60, music: () => 'epic',
    fit: pr => 0.55 + (pr.n >= 60 ? 0.1 : 0), bias: s => 0.1 * s.energy + 0.08 * s.smile },
  eDance: { name: 'Dance and celebration', event: true, look: 'laugh', open: 'laugh', end: 'lights', story: 'energy', pace: 'beat', clipShare: 0.8,
    music: (pr, seed) => pr.ev === 'corporate' ? 'dropit' : seed % 2 ? 'bhangra' : 'festive',
    fit: pr => 0.2 + 0.6 * pr.night + 0.35 * Math.min(1, pr.moving / 4), bias: s => 0.14 * s.energy + 0.1 * s.smile + 0.06 * s.night },
  eRecap: { name: 'Event recap', event: true, look: 'stops', open: 'setoff', end: 'group', story: 'days', pace: 'medium', music: () => 'adventure',
    fit: pr => pr.ev === 'corporate' ? 1.2 : 0.3, bias: s => 0.08 * s.group + 0.05 * s.wide },
  eReel: { name: '30-second reel', event: true, look: 'social', open: 'peaks', end: 'golden', story: 'tease', pace: 'punchy', len: 30, music: (pr, seed) => seed % 2 ? 'bollypop' : 'dropit',
    fit: () => 0.35, bias: s => 0.12 * s.energy + 0.08 * s.smile },
});
const EVENT_SUITS = { eDance: pr => pr.night >= 0.2 || pr.moving >= 3, eRecap: pr => pr.ev === 'corporate' || pr.days >= 2 };
Object.assign(OPENERS, {
  // the classic wedding-film opening: the decor, the mehendi, the jewellery, before any faces
  detail: (s, it, q) => 0.4 * q + (it._cat === 'detail' ? 0.7 : 0) + 0.25 * s.golden + 0.15 * s.wide - 0.3 * s.people + (it.type === 'video' ? -0.05 : 0),
});
Object.assign(ENDINGS, {
  stars: (s, it, q) => 0.4 * q + (S.project && allStars(S.project, it) ? 0.6 : 0) + 0.25 * s.smile + 0.15 * s.golden + 0.1 * s.night,
});
Object.assign(OPEN_TEXT, { detail: 'the details: decor, hands, jewellery' });

/* ---------- screens ---------- */
function eventSetupHTML(P) {
  const t = evType(P);
  return `<div class="evset"><div class="chips" role="group" aria-label="What kind of event">${Object.entries(EVENT_TYPES).map(([k, v]) => `<button class="chip" data-act="evType" data-v="${k}" aria-pressed="${t === k}">${ico(v.icon, 15)} ${v.name}</button>`).join('')}</div>
    <p class="small muted">${EVENT_TYPES[t].hint}</p>
    <label class="small muted venue">${t === 'corporate' ? 'Name of the event' : t === 'birthday' ? 'Whose birthday?' : t === 'other' ? 'What was it?' : 'Whose ' + EVENT_TYPES[t].name.toLowerCase() + '?'} <span>(optional, names the album and the film)</span><input data-chg="evNames" value="${esc(P.event?.names || '')}" placeholder="${{ wedding: 'Priya & Rahul', engagement: 'Priya & Rahul', birthday: 'Aarav’s 5th', corporate: 'Annual day 2026', other: 'Griha pravesh' }[t]}" maxlength="40" autocomplete="off"></label></div>${evWallHTML(P)}`;
}
const evChapterList = P => `<datalist id="evChaps">${EVENT_CHAPTERS[evType(P)].map(n => `<option value="${esc(n)}">`).join('')}</datalist>`;
function evReviewHTML(P) {
  const picks = P._picks || [], n = k => picks.filter(p => evShot(p) === k).length, det = picks.filter(p => p._cat === 'detail').length;
  const st = P._stars, want = EVENT_TYPES[evType(P)].stars;
  const who = st?.ids.size ? `<p class="small">In every chapter: <b>${esc(starWord(P, true))}</b>. <span class="muted">${st.auto ? 'A guess: the people in the most photos. Star the right people under People to change it.' : 'The people you starred.'}</span></p>`
    : want ? `<p class="small muted">${S.pplRun?.P === P ? 'Finding who is who in the photos, to keep the couple in every chapter…' : 'Star the couple under People and every chapter will have them.'}</p>` : '';
  return `${evChapterList(P)}<div class="card evcard"><p class="small"><b>${plural(n('candid'), 'candid moment')}</b>, ${plural(n('posed'), 'posed group photo')} and ${plural(det, 'detail shot')} in the album. <span class="muted">Stage photos with every guest stay out of the album but are kept under Skipped photos, so nothing is lost.</span></p>${who}
    <div class="row"><button class="btn sm teal" data-act="go" data-v="print">${ico('book', 16)} Design the printed album</button><button class="btn sm" data-act="go" data-v="share">${ico('down', 16)} Download film and photos</button></div></div>${evAiHTML(P)}`;
}
A.evType = d => { const P = S.project; if (!P?.event || P.event.type === d.v) return; stopPreview(); setEvent(P, d.v); P.cuts = []; P.reel = null; if (P.highlights) remakeReel(P); if (!P.titleEdited) P.title = ready(P).length ? eventTitle(P) : `New ${evName(P).toLowerCase()}`; saveProject(); refresh(); };
A.evNames = (d, el) => { const P = S.project; if (!P?.event) return; P.event.names = el.value.trim().slice(0, 40); if (!P.titleEdited) { P.title = eventTitle(P); if (P.print && !P.print.titleEdited) P.print.title = P.title; } saveProject(); if (ready(P).length) paintDays(); };
