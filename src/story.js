/* ---------- story-driven trip reel: edits the reel around what was captured ----------
   1. Reads each shot's scene from data import already has (3x3 colour layout, 12x12 brightness grid, faces, smiles,
      clip motion) and sums it up for the trip: beach, mountains, city, people, night, places, distance covered.
   2. Picks an editing approach that fits (cinematic reveal, quick beat-synced cuts, stop by stop chapters...), then
      adapts it: the strongest opener for that approach, standout moments held or hit on the beat, captions and
      transitions where the place or the light changes, and a natural closing shot.
   3. "Try another edit" makes a new cut beside the current one with a different approach, opener and order, and checks
      that at least two of opening, shot order, pacing and story structure really changed.
   Duplicate grouping and best-take picking (best.js, curate) run first: only the picks reach the reel. */

function sceneOf(it) {
  const m = it.m || {};
  if (it._sc && it._scM === m && it._scF === it.fa) return it._sc;
  const o = { beach: 0, mountain: 0, city: 0, nature: 0, water: 0, sky: 0, snow: 0, night: 0, golden: 0, people: 0, group: 0, smile: 0, wide: 0, energy: 0, food: 0 };
  const s = m.sig;
  if (s && s.length === 27) {
    const av = ks => [0, 1, 2].map(j => ks.reduce((a, k) => a + s[k * 3 + j], 0) / ks.length);
    const top = av([0, 1, 2]), mid = av([3, 4, 5]), bot = av([6, 7, 8]);
    const lum = q => 0.299 * q[0] + 0.587 * q[1] + 0.114 * q[2], sat = q => Math.max(...q) - Math.min(...q);
    const blue = q => q[2] > q[0] + 12 && q[2] >= q[1] - 8;
    const sea = q => q[2] > q[0] + 25 && q[2] >= q[1] - 10 && lum(q) > 60; // clearly blue, unlike bluish-grey buildings
    const skyish = q => (blue(q) && lum(q) > 105) || (lum(q) > 190 && sat(q) < 34);
    const sand = q => q[0] > q[2] + 15 && q[1] > q[2] + 5 && lum(q) > 120 && sat(q) < 120;
    const green = q => q[1] > q[0] + 3 && q[1] > q[2] + 3;
    const earth = q => green(q) || (q[0] >= q[2] - 4 && lum(q) < 160 && sat(q) < 80);
    const snow = q => lum(q) > 200 && sat(q) < 30;
    const gray = q => sat(q) < 28 && lum(q) > 40 && lum(q) < 205;
    // vertical edges (buildings) against horizontal ones (horizons, shorelines), from the 12x12 brightness grid
    let vr = 1; const g = m.tg;
    if (g && g.length === 144) { let vt = 0, hz = 0; for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) { if (x < 11) vt += Math.abs(g[y * 12 + x + 1] - g[y * 12 + x]); if (y < 11) hz += Math.abs(g[(y + 1) * 12 + x] - g[y * 12 + x]); } vr = vt / (hz + 1); }
    o.sky = skyish(top) ? 1 : 0;
    o.water = sea(mid) && lum(mid) < lum(top) + 10 ? 1 : sea(bot) && !skyish(bot) ? 0.6 : 0;
    o.snow = snow(mid) || (snow(top) && !blue(top) && earth(bot)) ? 1 : 0;
    o.beach = clamp(0.3 * o.sky + 0.35 * o.water + 0.35 * (sand(bot) ? 1 : 0) + (sand(mid) && o.water ? 0.15 : 0) - (vr > 1.3 ? 0.2 : 0), 0, 1);
    o.mountain = clamp(0.3 * o.sky + 0.3 * (earth(mid) && lum(top) - lum(mid) > 25 ? 1 : 0) + 0.2 * (earth(bot) ? 1 : 0) + 0.25 * o.snow - 0.35 * (o.water >= 1 ? 1 : 0) - (vr > 1.25 ? 0.25 : 0), 0, 1);
    o.nature = clamp(0.5 * (green(mid) ? 1 : 0) + 0.4 * (green(bot) ? 1 : 0), 0, 1);
    const lights = m.mean < 80 && m.p99 > 205;
    o.city = clamp(0.3 * (gray(mid) ? 1 : 0) + 0.2 * (gray(bot) ? 1 : 0) + 0.3 * clamp((vr - 1) / 0.5, 0, 1) + 0.15 * (m.color < 30 ? 1 : 0) + (lights ? 0.35 : 0) - 0.25 * o.water - 0.2 * (green(mid) ? 1 : 0), 0, 1);
    o.golden = top[0] - top[2] > 35 && lum(top) > 80 && lum(top) < 225 ? 1 : 0;
  }
  o.night = (m.mean ?? 120) < 62 ? 1 : 0;
  if (o.night) { o.beach *= 0.3; o.mountain *= 0.5; }
  const faces = it.fa ? Math.max(m.faces || 0, (it.fa.f || []).filter(x => x.lm || x.s >= 0.8).length) : m.faces || 0;
  o.people = faces > 0 || (m.skin || 0) > 0.015 ? 1 : 0;
  o.group = faces >= 3 ? 1 : 0;
  o.smile = clamp(Math.max(0, ...((it.fa?.f || []).map(x => x.sm || 0))), 0, 1);
  o.wide = (it.w || 1) > (it.h || 1) * 1.15 ? 1 : 0;
  const mo = it.type === 'video' ? clamp((it.motion || 0) * 14, 0, 1) : 0;
  o.food = foodScore(m, faces, o); // outing.js: a plate or a drink, a guess
  o.energy = clamp(0.25 * o.people + 0.2 * o.group + 0.25 * o.smile + 0.4 * mo + (o.night && o.city > 0.5 ? 0.1 : 0), 0, 1);
  it._sc = o; it._scM = m; it._scF = it.fa; return o;
}

/* the feel of one shot, for pacing: a scenic view or golden light is held longer with soft transitions; a lively street,
   a crowd or a clip with lots of movement gets quicker cuts. A guess from the same data as sceneOf. */
function moodOf(it) {
  const s = sceneOf(it), mo = it.type === 'video' ? clamp((it.motion || 0) * 14, 0, 1) : 0;
  const scenic = !s.people && ((s.golden && !s.night) || (s.wide || it.type === 'video') && s.city < 0.45 && (s.sky + s.water + s.mountain + s.beach + s.nature * 0.6 + s.snow >= 0.9));
  if (scenic && s.energy < 0.4 && mo < 0.45) return s.golden ? 'golden' : 'scenic';
  if (s.energy >= 0.55 || mo >= 0.6 || (s.city >= 0.5 && s.people && (mo >= 0.3 || s.night))) return 'lively';
  return '';
}
const SHOT_MOODS = { golden: ['Golden light', 'held longer, soft fades'], scenic: ['Scenic view', 'held longer, soft fades'], lively: ['Lively', 'quicker cuts'] };

/* the trip as a whole: what kind of place, how many people, how far it went */
function tripProfile(P) {
  const items = ready(P).filter(i => !i.excluded && i.m);
  const n = items.length || 1, f = k => items.reduce((a, i) => a + (sceneOf(i)[k] >= 0.55 ? 1 : 0), 0) / n;
  const pr = { n: items.length, beach: f('beach'), mountain: f('mountain'), city: f('city'), nature: f('nature'), night: f('night'), golden: f('golden'), people: f('people'), group: f('group'), smile: f('smile'), food: f('food') };
  pr.days = P._days?.length || 1; pr.places = P._dests?.length || 0;
  let km = 0; const ds = P._dests || []; for (const a of ds) for (const b of ds) km = Math.max(km, haversine(a.lat, a.lon, b.lat, b.lon)); pr.km = km;
  const vids = items.filter(i => i.type === 'video'); pr.clips = vids.length; pr.moving = vids.filter(v => (v.motion || 0) > 0.03).length;
  pr.photoOnly = !vids.length; pr.ev = P.event?.type || '';
  return pr;
}

/* editing approaches. fit = how well it suits the trip; the rest are the choices it makes */
const EDITS = {
  summit: { name: 'Cinematic reveal', open: 'reveal', end: 'wide', story: 'arc', pace: 'slow', bars: 1, music: pr => pr.golden > 0.3 ? 'nostalgia' : 'epic',
    fit: pr => 0.15 + 1.3 * pr.mountain + 0.35 * pr.nature + 0.2 * pr.golden - (pr.people > 0.6 ? 0.25 : 0),
    bias: s => 0.12 * Math.max(s.mountain, s.nature, s.sky * 0.6) + 0.05 * s.wide },
  laugh: { name: 'Quick cuts', open: 'laugh', end: 'group', story: 'energy', pace: 'beat', music: (pr, seed) => seed % 2 ? 'dropit' : 'bollypop',
    fit: pr => 0.1 + 0.8 * pr.people + 0.9 * pr.group + 0.4 * pr.smile + 0.25 * Math.min(1, pr.moving / 3),
    bias: s => 0.14 * s.people + 0.1 * s.smile + 0.1 * s.energy },
  stops: { name: 'Stop by stop', open: 'setoff', end: 'arrive', story: 'chapters', pace: 'medium', music: () => 'adventure',
    fit: pr => 0.05 + (pr.places >= 3 ? 0.9 : pr.places === 2 ? 0.35 : 0) + (pr.km > 120 ? 0.45 : pr.km > 40 ? 0.2 : 0) + (pr.days >= 3 ? 0.1 : 0),
    bias: s => 0.06 * s.wide },
  breeze: { name: 'Sun and sea', open: 'colour', end: 'sunset', story: 'days', pace: 'build', music: pr => pr.golden > 0.2 ? 'sunset' : 'sunny',
    fit: pr => 0.15 + 1.3 * pr.beach + 0.25 * pr.golden,
    bias: s => 0.12 * s.beach + 0.08 * s.golden + 0.04 * s.water },
  pulse: { name: 'City pulse', open: 'street', end: 'lights', story: 'daynight', pace: 'punchy', music: pr => pr.night > 0.35 ? 'lofi' : 'sunset',
    fit: pr => 0.15 + 1.3 * pr.city + 0.35 * pr.night,
    bias: s => 0.12 * s.city + 0.08 * s.night },
  memories: { name: 'Day by day', open: 'best', end: 'group', story: 'days', pace: 'steady', music: pr => pr.people > 0.5 ? 'gentle' : 'sunny',
    fit: pr => 0.5 + (pr.days >= 2 ? 0.1 : 0),
    bias: s => 0.1 * s.people },
  teaser: { name: 'Flash forward', open: 'peaks', end: 'golden', story: 'tease', pace: 'mixed', music: () => 'bollypop',
    fit: pr => 0.4 + (pr.n >= 20 ? 0.12 : 0),
    bias: () => 0 },
  // Friends trips: creative directions for the group reel (only offered there). Each changes the opening, structure,
  // pacing and ending, and all of them share screen time fairly between the people who added shots (see planReel).
  gRecap: { name: 'Cinematic recap', group: true, open: 'reveal', end: 'group', story: 'arc', pace: 'slow', bars: 1, music: pr => pr.golden > 0.3 ? 'nostalgia' : 'epic',
    fit: pr => 0.75 + 0.2 * Math.max(pr.mountain, pr.beach, pr.nature), bias: s => 0.08 * s.wide + 0.06 * s.group + 0.05 * s.golden },
  gFunny: { name: 'Funny friends edit', group: true, open: 'laugh', end: 'group', story: 'energy', pace: 'beat', music: (pr, seed) => seed % 2 ? 'dropit' : 'bollypop',
    fit: pr => 0.6 + 0.5 * pr.people + 0.3 * pr.smile, bias: s => 0.16 * s.smile + 0.12 * s.people + 0.12 * s.energy },
  gChrono: { name: 'Trip story', group: true, open: 'setoff', end: 'arrive', story: 'days', pace: 'steady', music: pr => pr.people > 0.5 ? 'gentle' : 'adventure',
    fit: pr => 0.55 + (pr.days >= 2 ? 0.15 : 0), bias: s => 0.04 * s.wide },
  gSocial: { name: 'Fast social reel', group: true, open: 'peaks', end: 'golden', story: 'tease', pace: 'punchy', len: 20, music: (pr, seed) => seed % 2 ? 'bollypop' : 'dropit',
    fit: pr => 0.5 + 0.2 * pr.people, bias: s => 0.1 * s.energy + 0.05 * s.smile },
};
const GROUP_EDITS = ['gRecap', 'gFunny', 'gChrono', 'gSocial'];
// story directions the person chooses (any trip that isn't a Friends trip). They never win the automatic pick, so the
// one-tap reel stays as it was; each sets its own opening, structure, pacing, transitions and ending (look = cut style).
Object.assign(EDITS, {
  dCine: { name: 'Cinematic travel film', dir: true, look: 'summit', open: 'reveal', end: 'wide', story: 'arc', pace: 'slow', bars: 1, music: pr => pr.golden > 0.3 ? 'nostalgia' : 'epic',
    fit: () => 0, bias: s => 0.12 * Math.max(s.mountain, s.nature, s.beach, s.city * 0.7, s.sky * 0.6) + 0.08 * s.wide + 0.06 * s.golden - 0.04 * s.people },
  dFunny: { name: 'Funny friends recap', dir: true, look: 'laugh', open: 'laugh', end: 'group', story: 'energy', pace: 'beat', clipShare: 0.8, music: (pr, seed) => seed % 2 ? 'dropit' : 'bollypop',
    fit: () => 0, bias: s => 0.16 * s.smile + 0.12 * s.people + 0.14 * s.energy - 0.06 * (1 - s.people) },
  dFamily: { name: 'Family keepsake', dir: true, look: 'family', open: 'family', end: 'group', story: 'days', pace: 'steady', music: () => 'gentle',
    fit: () => 0, bias: s => 0.14 * s.people + 0.1 * s.group + 0.08 * s.smile },
  dJournal: { name: 'Photo journal', dir: true, look: 'journal', open: 'setoff', end: 'arrive', story: 'journal', pace: 'journal', clipShare: 0.2, music: () => 'nostalgia',
    fit: () => 0, bias: (s, it) => (it.type === 'video' ? -0.12 : 0.04) + 0.05 * s.wide },
  dSocial: { name: 'Fast social reel', dir: true, look: 'social', open: 'peaks', end: 'golden', story: 'tease', pace: 'punchy', len: 18, music: (pr, seed) => seed % 2 ? 'bollypop' : 'dropit',
    fit: () => 0, bias: s => 0.12 * s.energy + 0.06 * s.smile + 0.04 * s.golden },
});
const DIRECTIONS = [['dCine', 'Slow reveals, held views, letterbox'], ['dFunny', 'Candid laughs, quick cuts on the beat'], ['dFamily', 'Everyone together, gentle, day by day'], ['dJournal', 'Photo by photo, with day and place titles'], ['dSocial', '18 seconds, hook first, fast cuts']];
// approaches named after a kind of place need enough of that place; the others suit any trip with what they need
const editSuits = (k, pr, P) => EDITS[k]?.event ? !!P?.event && (EVENT_SUITS[k]?.(pr) ?? true) : EDITS[k]?.outing ? !!P?.outing && (OUTING_SUITS[k]?.(pr) ?? true) : EDITS[k]?.group ? !!P?.group : ({ summit: pr.mountain + pr.nature * 0.5 >= 0.25, breeze: pr.beach >= 0.25, pulse: pr.city >= 0.25, laugh: pr.people >= 0.25, stops: pr.places >= 2 || pr.days >= 3 })[k] ?? true;
// a Friends trip ranks the group directions first; other trips never get them. Outings get only the outing edits (outing.js)
const rankEdits = (pr, P) => Object.entries(EDITS).filter(([, e]) => !e.dir && (P?.event ? e.event : P?.outing ? e.outing : !e.outing && !e.event && (!e.group || P?.group))).map(([k, e]) => ({ k, fit: e.fit(pr) + (e.group ? 1 : 0) })).sort((a, b) => b.fit - a.fit);

/* beats per shot: open, base, close; clip = min/max seconds for a clip */
const PACES = {
  slow: { open: 8, base: 4, close: 8, clip: [2.5, 5.2], label: 'slow, cinematic pace' },
  beat: { open: 4, base: 2, close: 6, clip: [1.2, 2.6], label: 'quick cuts on the beat' },
  medium: { open: 6, base: 3, close: 6, clip: [1.6, 3.4], label: 'brisk pace' },
  build: { open: 6, base: 4, close: 8, clip: [2, 4], label: 'relaxed, speeding up' },
  punchy: { open: 4, base: 2, close: 6, clip: [1.4, 3], label: 'punchy, on the beat' },
  steady: { open: 4, base: 4, close: 6, clip: [2, 3.6], label: 'steady pace' },
  mixed: { open: 4, base: 3, close: 6, clip: [1.6, 3.4], label: 'quick teaser, then steady' },
  journal: { open: 6, base: 5, close: 6, clip: [1.6, 2.8], label: 'unhurried, photo by photo' },
};
const STORIES = { arc: 'builds to the best moment', energy: 'grows in energy', chapters: 'one chapter per stop', days: 'day by day', daynight: 'day into night', tease: 'teaser, then the full trip', journal: 'a page for each day and place' };

function reelBpm(P, music) {
  const st = P.settings; if (st.style === 'own' && st.songBpm) return st.songBpm;
  return (STYLES[musicFor(P, music)] || STYLES.sunny).bpm;
}
// the creator's track choice wins; otherwise each edit brings the track that suits it
// older trips whose track was changed from the default count as the creator's choice
const musicAuto = P => !P.settings.styleUser && P.settings.style !== 'own' && (P.settings.styleAuto || P.settings.style === 'sunny');
const musicFor = (P, music) => musicAuto(P) && music ? music : P.settings.style;

/* what makes a good opener, closer, for each approach (s = scene, q = overall score) */
const OPENERS = {
  reveal: (s, it, q) => 0.5 * q + 0.35 * s.sky + 0.45 * Math.max(s.mountain, s.nature * 0.6) + 0.2 * s.wide + 0.1 * s.golden - 0.45 * s.people + (it.type === 'video' ? -0.1 : 0),
  laugh: (s, it, q) => 0.4 * q + 0.6 * s.smile + 0.3 * s.people + 0.2 * s.group + (it.type === 'video' ? 0.35 * s.people * clamp((it.motion || 0) * 14, 0, 1) : 0),
  setoff: (s, it, q, r) => 0.5 * q + 0.6 * (1 - r) + 0.15 * s.wide + 0.1 * s.sky,
  colour: (s, it, q) => 0.5 * q + 0.3 * (it._r?.co || 0) + 0.4 * s.beach + 0.15 * s.water + 0.1 * s.sky - 0.15 * s.people,
  street: (s, it, q) => 0.5 * q + 0.55 * s.city + 0.15 * s.night + (it.type === 'video' ? 0.1 * clamp((it.motion || 0) * 14, 0, 1) : 0) - 0.15 * s.people,
  best: (s, it, q) => q + (it.type === 'video' ? 0.06 : 0) + 0.05 * s.people,
  peaks: (s, it, q) => q + 0.05 * s.people,
  family: (s, it, q) => 0.4 * q + 0.5 * s.group + 0.35 * s.smile + 0.3 * s.people - (it.type === 'video' ? 0.05 : 0),
};
const ENDINGS = {
  wide: (s, it, q) => 0.4 * q + 0.35 * s.sky + 0.25 * s.golden + 0.2 * Math.max(s.mountain, s.nature) - 0.2 * s.people,
  group: (s, it, q) => 0.4 * q + 0.4 * s.group + 0.25 * s.smile + 0.2 * s.people + 0.15 * s.golden,
  arrive: (s, it, q) => 0.5 * q + 0.2 * s.wide + 0.2 * s.golden,
  sunset: (s, it, q) => 0.4 * q + 0.5 * s.golden + 0.2 * s.beach + 0.15 * s.night,
  lights: (s, it, q) => 0.4 * q + 0.45 * s.night + 0.25 * s.city + 0.15 * s.golden,
  golden: (s, it, q) => 0.4 * q + 0.35 * s.golden + 0.15 * s.night + 0.15 * s.group,
};
const OPEN_TEXT = { reveal: 'a slow reveal of the view', laugh: 'a candid moment', setoff: 'where the trip set off', colour: 'the brightest view', street: 'the city', best: 'the strongest shot', family: 'everyone together', peaks: 'a flash-forward of the best moments' };

const argmax = (list, f) => { let b = null, bs = -Infinity; for (const x of list) { const v = f(x); if (v > bs) { bs = v; b = x; } } return b; };
const phaseOf = it => { const s = sceneOf(it), h = new Date(it.time || 0).getUTCHours(); return s.night || h >= 20 || h < 4 ? 2 : s.golden || h >= 17 ? 1 : 0; };

function planReel(P, seed = 1, o = {}) {
  if (!P._days) regroup(P);
  const rnd = mulberry32(seed * 9973 + 7);
  const vids = ready(P).filter(i => i.type === 'video' && !i.excluded), photos = P._picks || [];
  const prof = tripProfile(P), key = EDITS[o.edit] ? o.edit : rankEdits(prof, P)[0].k, E = EDITS[key], pace = PACES[E.pace], L = E.len ? Math.min(E.len, P.settings.reelLen) : P.settings.reelLen;
  const music = E.music(prof, seed), B = 60 / reelBpm(P, music);
  const all = [...vids, ...photos].filter(i => i.m); const photoOnly = !vids.length;
  const base = { seed, segs: [], photoOnly, edit: key, name: E.name, story: E.story, pace: E.pace, music, bars: E.bars || 0, titleAt: 0 };
  if (!all.length) return base;
  // clips earn their place when motion or people (voices, laughter) add something a photo can't
  // a kept sound moment (laughter, a spoken line, a cheer, the sea) makes a clip worth more: a photo can't carry it
  const clipVal = v => { const s = sceneOf(v), e = sndKey(P, v); return 0.6 * clamp((v.motion || 0) * 14, 0, 1) + 0.35 * s.people + (P.settings.sound !== 'music' ? 0.15 : 0) + (e ? (e.k === 'nature' ? 0.15 : 0.3) : 0); };
  const sc = new Map(all.map(i => [i, (i._q || 0) + (i.locked ? 5 : 0) + E.bias(sceneOf(i), i) + (P.event ? evAiScore(i) : 0) + (i.type === 'video' ? 0.25 * clipVal(i) - (clipVal(i) < 0.2 ? 0.15 : 0) : 0) + rnd() * 0.14]));
  // Friends trip: share the screen between everyone who added shots. Each person's shots are ranked, and every further
  // shot from the same person counts a little less, so one prolific phone (or one burst) can't fill the reel.
  const who = i => i.byId || i.by || '', people = [...new Set(all.map(who).filter(Boolean))];
  if (P.group && people.length > 1) for (const p of people) all.filter(i => who(i) === p).sort((a, b) => sc.get(b) - sc.get(a)).forEach((i, k) => sc.set(i, sc.get(i) - 0.07 * k * Math.sqrt(people.length / 2)));
  // people in the photos: favourites earn more screen time; anyone else's 2nd, 3rd... shot counts a little less, so
  // one person can't fill the reel (favourites fade more slowly)
  const favs = pplFavs(P), known = pplShown(P).filter(o => !o.hide);
  for (const it of all) if (it._who?.some(p => favs.has(p))) sc.set(it, sc.get(it) + 0.28);
  if (known.length > 1) for (const o of known) all.filter(i => i._who?.includes(o.id)).sort((a, b) => sc.get(b) - sc.get(a)).forEach((i, k) => sc.set(i, sc.get(i) - (favs.has(o.id) ? 0.025 : 0.05) * k));
  const t0 = Math.min(...all.map(i => i.time || 0)), t1 = Math.max(...all.map(i => i.time || 0)), tr = i => t1 > t0 ? ((i.time || 0) - t0) / (t1 - t0) : 0;
  const avoidO = new Set(o.avoidOpen || []), avoidC = new Set(o.avoidClose || []);
  const open = E.open === 'peaks' ? 'best' : E.open;
  const opener = argmax(all, i => OPENERS[open](sceneOf(i), i, sc.get(i), tr(i)) - (avoidO.has(i.id) ? 3 : 0) - (i.locked ? 5 : 0) * 0);
  const lastDays = new Set(P._days.slice(-2).map(d => d.key));
  const closePool = all.filter(i => i !== opener);
  const closer = closePool.length ? argmax(closePool, i => ENDINGS[E.end](sceneOf(i), i, sc.get(i)) + (lastDays.has(i._day) ? 0.35 : 0) + 0.25 * tr(i) - (avoidC.has(i.id) ? 0.6 : 0)) : null;
  // standout moments: the top of the trip by score (excluding opener and closer)
  const rest0 = all.filter(i => i !== opener && i !== closer).sort((a, b) => sc.get(b) - sc.get(a));
  const standouts = new Set(rest0.slice(0, Math.max(1, Math.round(rest0.length * 0.15))));
  const teasers = E.story === 'tease' ? rest0.filter(i => !avoidO.has(i.id)).slice(0, 3).sort(() => rnd() - 0.5) : [];

  // ---- choose what goes in: every day (or stop) gets screen time, weighted by how much was shot
  const clipLen = it => { const [a, b] = pace.clip, e = !it.trim && sndKey(P, it), bb = e && e.k !== 'nature' ? Math.max(b, Math.min(e.d + 0.3, 6)) : b; return clamp(it.trim?.len ?? Math.max(it.seg?.len ?? 3, a, e && e.k !== 'nature' ? e.d + 0.2 : 0), a, Math.min(bb, it.dur || bb)); };
  const est = it => it.type === 'video' ? clipLen(it) : pace.base * B * (standouts.has(it) && E.pace === 'slow' ? 1.4 : 1);
  const used = new Set([opener, closer].filter(Boolean));
  const groupKey = i => E.story === 'chapters' && P._dests.length > 1 ? (i._dest || i._day) : i._day;
  const keys = [...new Set(all.map(groupKey))];
  const pools = keys.map(k => all.filter(i => !used.has(i) && groupKey(i) === k).sort((a, b) => sc.get(b) - sc.get(a)));
  let budget = L - est(opener) - (closer ? est(closer) : 0) - teasers.length * B * 1.5;
  const wsum = pools.reduce((s, l) => s + Math.sqrt(l.length), 0) || 1, chosen = new Set();
  pools.forEach(l => {
    const share = budget * Math.sqrt(l.length) / wsum; let t = 0, vt = 0;
    for (const it of l) {
      if (!it.locked && t >= share - 0.4) continue;
      if (!it.locked && it.type === 'video' && (vt > share * (E.clipShare ?? 0.6) || clipVal(it) < 0.15) && l.some(x => x.type === 'photo' && !chosen.has(x))) continue;
      chosen.add(it); t += est(it); if (it.type === 'video') vt += est(it);
    }
  });
  let total = [...chosen].reduce((s, i) => s + est(i), 0);
  const still = i => i.type === 'video' && clipVal(i) < 0.15; // a clip with no motion or people: only if nothing better is left
  const spare = all.filter(i => !used.has(i) && !chosen.has(i) && !still(i)).sort((a, b) => sc.get(b) - sc.get(a)), stills = all.filter(i => !used.has(i) && !chosen.has(i) && still(i));
  while (total < budget - 0.4 && spare.length) { const it = spare.shift(); chosen.add(it); total += est(it); }
  // quicker edits need more shots than the album picks: they also use good photos the album left out for variety
  // (never a duplicate or weaker take, a blurry or badly lit photo, or one the creator skipped)
  // an event's highlight film runs for minutes, so it also draws on them
  if (total < budget - 0.4 && E.pace !== 'slow' && (E.pace !== 'steady' || P.event)) {
    const takes = new Set((P._groups || []).flatMap(g => g.items.filter(i => i !== g.best && !g.keep.includes(i))));
    const extra = ready(P).filter(i => i.type === 'photo' && !i.excluded && !i._pick && !takes.has(i) && i.m && (i._q || 0) >= 0.3 && !/^(Blurry|Too dark|Overexposed)/.test(i._skip || '')).sort((a, b) => (b._q || 0) - (a._q || 0));
    for (const it of extra) { if (total >= budget - 0.4) break; if (!sc.has(it)) sc.set(it, (it._q || 0) - 0.1 + E.bias(sceneOf(it), it) + (P.event ? evAiScore(it) : 0) + rnd() * 0.14); chosen.add(it); total += est(it); }
  }
  while (total < budget - 0.4 && stills.length) { const it = stills.shift(); chosen.add(it); total += est(it); }
  if (P.group && people.length > 1) for (const p of people) {
    if ([...chosen, ...used].some(i => who(i) === p)) continue; // everyone who added something is in the reel at least once
    const best = argmax(all.filter(i => who(i) === p && !used.has(i) && !chosen.has(i)), i => sc.get(i)); if (best) { chosen.add(best); total += est(best); }
  }

  // ---- order: the story structure
  const byTime = (a, b) => (a.time || 0) - (b.time || 0);
  let mid = [...chosen].sort(byTime);
  if (E.story === 'arc') {
    // chronological, but the single biggest moment is held back to land late, just before the close
    const peak = argmax(mid.filter(i => standouts.has(i)), i => sc.get(i) + 0.3 * sceneOf(i).wide);
    if (peak && mid.length > 4) { mid = mid.filter(i => i !== peak); mid.splice(Math.max(0, Math.round(mid.length * 0.8)), 0, peak); }
  } else if (E.story === 'energy') {
    // calmer establishing shots first, rising to the liveliest moments; people and places alternate so it never drags
    const en = i => sceneOf(i).energy + 0.4 * (sc.get(i) - 0.5) + 0.25 * rnd();
    const ppl = mid.filter(i => sceneOf(i).people).sort((a, b) => en(a) - en(b)), oth = mid.filter(i => !sceneOf(i).people).sort((a, b) => en(a) - en(b));
    mid = []; let k = 0; while (ppl.length || oth.length) { const takeP = oth.length === 0 || (ppl.length && (k % 3 !== 0)); mid.push(takeP ? ppl.shift() : oth.shift()); k++; }
  } else if (E.story === 'chapters') {
    // stop by stop: each chapter opens on a wide establishing shot of the place
    const ch = []; for (const it of mid) { const k = groupKey(it); let c = ch.find(c => c.k === k); if (!c) ch.push(c = { k, items: [] }); c.items.push(it); }
    ch.sort((a, b) => byTime(a.items[0], b.items[0]));
    mid = ch.flatMap(c => { const est0 = argmax(c.items, i => 0.4 * sceneOf(i).wide + 0.3 * sceneOf(i).sky + 0.2 * (1 - sceneOf(i).people) + 0.2 * sc.get(i)); return [est0, ...c.items.filter(i => i !== est0)]; });
  } else if (E.story === 'meal') {
    // an outing around a table: people arriving first, then the food together in one run, then the rest of the evening
    const food = mid.filter(i => sceneOf(i).food >= 0.5), rest = mid.filter(i => sceneOf(i).food < 0.5);
    if (food.length && rest.length) { const at = Math.min(rest.length, Math.max(1, Math.round(rest.length * 0.3))); mid = [...rest.slice(0, at), ...food, ...rest.slice(at)]; }
  } else if (E.story === 'daynight') {
    mid.sort((a, b) => phaseOf(a) - phaseOf(b) || byTime(a, b));
  }
  // no run of near-identical shots back to back (same spot, same framing, minutes apart): move the repeat further on
  const simShot = (a, b) => { const x = a.m?.sig, y = b.m?.sig; if (!x || !y || x.length !== y.length || Math.abs((a.time || 0) - (b.time || 0)) > 6e5) return false; let d = 0; for (let k = 0; k < x.length; k++) d += Math.abs(x[k] - y[k]); return d / x.length < 14; };
  for (let k = 1; k < mid.length; k++) if (simShot(mid[k - 1], mid[k])) { const j = mid.findIndex((y, q) => q > k && !simShot(mid[k - 1], y) && !simShot(mid[k], y) && y._day === mid[k]._day); if (j > k) { const [y] = mid.splice(j, 1); mid.splice(k, 0, y); } }
  let seq = [...teasers.map(it => ({ it, tease: true })), { it: opener, open: true }, ...mid.map(it => ({ it })), ...(closer ? [{ it: closer, close: true }] : [])];

  // ---- durations in beats, so cuts land on the music
  const cueBeats = 16; // the track's lift (bar 4 of 'Drop it'): the quick cutting starts here
  const beatsOf = (x, k, n, tSoFar) => {
    const it = x.it; if (x.tease) return Math.max(1, Math.round(0.7 / B));
    if (it.type === 'video') return Math.max(1, Math.round(clipLen(it) / B));
    if (x.open) return pace.open; if (x.close) return pace.close;
    const pos = n > 1 ? k / (n - 1) : 0, st = standouts.has(it);
    switch (E.pace) {
      case 'slow': return pace.base + (st || sceneOf(it).wide ? 2 : 0);
      case 'beat': return tSoFar < cueBeats ? 4 : st ? 3 : (k % 5 === 3 ? 1 : 2);
      case 'medium': return x.chapter ? 5 : pace.base;
      case 'build': return pos < 0.75 ? Math.round(4 - 2 * pos / 0.75) : 3;
      case 'punchy': return k % 4 === 3 || st ? 4 : 2;
      case 'mixed': return pace.base;
      default: return pace.base + (photoOnly ? 1 : 0);
    }
  };
  // change points: a new place, a new day, or the light changing (day to golden hour to night)
  const changeOf = (a, b) => !a ? null : (a._dest && b._dest && a._dest !== b._dest) ? 'place' : a._day !== b._day ? 'day' : phaseOf(a) !== phaseOf(b) ? 'mood' : null;
  const build = list => {
    let prev = null, tb = 0, stop = 0; const n = list.length;
    return list.map((x, k) => {
      const it = x.it, ch = x.tease || x.open ? null : changeOf(prev, it); if (!x.tease) prev = it;
      if (E.story === 'chapters' && !x.tease && (x.open || ch === 'place' || (ch === 'day' && !(P._dests.length > 1)))) { x.chapter = true; stop++; }
      const beats = beatsOf(x, k, n, tb); tb += beats;
      const g = { id: it.id, dur: Math.round(beats * B * 100) / 100, in: 0 };
      if (it.type === 'video') {
        // the window holds the clip's sound moment when it has one (a laugh or a line isn't cut off), else its best-looking part
        const len = Math.min(g.dur, it.dur || g.dur), e = !it.trim && sndKey(P, it), mid = e ? e.t + e.d / 2 : (it.seg?.in ?? 0) + (it.seg?.len ?? 0) / 2;
        let c = it.trim ? it.trim.in : clamp(mid - len / 2, 0, Math.max(0, (it.dur || len) - len)); if (e && e.d <= len) c = clamp(Math.min(c, e.t), Math.max(0, e.t + e.d - len), Math.max(0, (it.dur || len) - len));
        g.in = Math.round(c * 100) / 100; if (it.trim) g.dur = Math.min(g.dur, it.trim.len);
      }
      look(g, x, k, ch, stop, it); if (P.settings.moodPace !== false && !x.tease) moodPace(g, x, k, it); g.why = whyOf(x, it); return g;
    });
  };
  // ---- the look of each cut: transition in, camera move, crop
  const look = (g, x, k, ch, stop, it) => {
    const s = sceneOf(it), wideP = it.type === 'photo' && s.wide, st = standouts.has(it);
    const set = (tr, trd, mv, extra) => Object.assign(g, { tr, trd, mv }, extra || {});
    switch (E.look || key) {
      case 'summit': set(ch === 'place' || ch === 'day' ? 'dip' : 'fade', it.type === 'video' ? 0.5 : 0.9, x.open ? 'reveal' : wideP ? (k % 2 ? 'panL' : 'panR') : (k % 2 ? 'in' : 'out'), { zm: 0.07 }); if (x.open) Object.assign(g, { tr: 'cut', fill: 1 }); break;
      case 'laugh': set(x.tease ? 'flash' : st || k % 6 === 5 ? 'flash' : 'cut', 0.28, s.people ? 'punch' : 'in', { fill: 1, z: s.people && !s.group ? 1.18 : 1, zm: 0.12 }); break;
      case 'stops': set(x.chapter && k > 0 ? 'whip' : 'cut', 0.32, wideP ? (stop % 2 ? 'panL' : 'panR') : 'in', { zm: 0.08 }); break;
      case 'breeze': set(ch === 'day' ? 'dipw' : 'fade', 0.6, wideP ? 'panR' : 'drift'); break;
      case 'pulse': set(k % 2 ? 'zoom' : 'cut', 0.28, s.people ? 'punch' : k % 2 ? 'in' : 'drift', { fill: 1, zm: 0.1 }); break;
      case 'teaser': set(x.tease ? 'flash' : x.open ? 'dip' : 'fade', x.tease ? 0.22 : 0.45, x.tease ? 'punch' : k % 2 ? 'in' : 'out', x.tease ? { fill: 1, z: 1.15 } : null); break;
      case 'family': set(ch === 'day' ? 'dipw' : 'fade', 0.7, wideP ? 'panR' : k % 2 ? 'in' : 'drift', { zm: 0.06 }); break;
      case 'journal': set(ch ? 'dip' : 'fade', 0.6, wideP ? (k % 2 ? 'panL' : 'panR') : 'in', { zm: 0.05 }); break;
      case 'social': set(x.tease || st ? 'flash' : k % 2 ? 'zoom' : 'cut', 0.24, s.people ? 'punch' : 'in', { fill: 1, zm: 0.12, z: s.people && !s.group ? 1.12 : 1 }); break;
      default: set('fade', 0.4, k % 2 ? 'out' : 'in');
    }
    if (k === 0 && g.tr !== 'cut') g.tr = 'cut';
    // captions where the story needs them (worked out when drawn, so renamed days and places show)
    if (E.story === 'days' && ch === 'day') g.cap = { k: 'day', day: it._day };
    if (E.story === 'journal' && !x.open && (ch === 'day' || ch === 'place')) g.cap = ch === 'place' && it._dest ? { k: 'place', dest: it._dest, day: it._day } : { k: 'day', day: it._day };
    if (E.story === 'chapters' && x.chapter && !x.open) g.cap = { k: 'stop', n: stop, dest: it._dest || null, day: it._day };
    if (E.story === 'arc' && ch === 'place') g.cap = { k: 'place', dest: it._dest, day: it._day };
    if (E.story === 'daynight' && ch === 'mood' && phaseOf(it) === 2 && !daynightCap) { g.cap = { k: 'text', t: 'After dark' }; daynightCap = true; }
    // an event's film names each big moment the AI found (varmala, pheras…), once, on its first shot
    if (P.event && !g.cap && !x.open && E.event && E.story === 'days') { const mk = evMoKey(it); if (mk && !momentCaps.has(mk)) { momentCaps.add(mk); g.cap = { k: 'text', t: MOMENT_NAMES[mk], s: evAi(it).cap || '' }; } }
  };
  // ---- match the moment: a sunset or a view breathes, a busy street or a lively clip moves on quickly
  const moodPace = (g, x, k, it) => {
    const md = moodOf(it); if (!md) return; g.mood = md;
    const room = it.type === 'video' ? Math.max(0, (it.dur || g.dur) - (g.in || 0)) : 9, calm = md !== 'lively', ends = x.open || x.close;
    if (calm) {
      if (!ends) g.dur = Math.round(Math.min(room, g.dur + Math.max(B, Math.round(g.dur * 0.4 / B) * B)) * 100) / 100;
      if (k > 0 && !['fade', 'dip', 'dipw'].includes(g.tr)) g.tr = 'fade';
      if (k > 0) g.trd = Math.max(g.trd || 0, 0.8);
      if (g.mv === 'punch') g.mv = 'in'; g.zm = Math.min(g.zm ?? 0.1, 0.07);
    } else {
      if (!ends && g.dur > 1.5 * B) g.dur = Math.round(Math.max(B, Math.round(g.dur * 0.7 / B) * B, it.type === 'video' ? Math.min(1.2, room) : 0) * 100) / 100;
      if (k > 0 && ['fade', 'dip', 'dipw'].includes(g.tr)) { g.tr = k % 2 ? 'zoom' : 'cut'; g.trd = Math.min(g.trd || 0.3, 0.3); }
    }
  };
  let daynightCap = false; const momentCaps = new Set();
  // a short reason for each shot, shown when the person taps it (worded as a guess where the app may be wrong)
  const whyOf = (x, it) => {
    const s = sceneOf(it), mo = it.type === 'video' && (it.motion || 0) > 0.03;
    if (it.locked) return 'You marked this must-include';
    const pw = pplWhy(P, it); if (pw && !x.open && !x.close) return pw;
    if (x.tease) return 'Flash-forward to a big moment';
    if (x.open) return 'Chosen to open this edit';
    if (x.close) return 'Chosen to end this edit';
    if (x.chapter) return 'Starts a new stop';
    const se = it.type === 'video' && sndKey(P, it);
    if (se && SND_WHY[se.k]) return SND_WHY[se.k];
    if (it.type === 'video') return s.people && mo ? 'Clip with people moving, adds life' : mo ? 'Clip with movement a photo can’t show' : 'Short clip from this moment';
    if (s.group) return 'Looks like the whole group is in it';
    if (s.smile > 0.5) return 'Looks like a natural smile';
    if (standouts.has(it)) return 'One of the strongest shots of the trip';
    if (s.wide && (s.sky || s.water)) return 'Wide view that sets the scene';
    return it._why || 'Sharp and well lit';
  };
  let segs = build(seq);
  // the group reel ends on who filmed it
  const credit = () => { const last = segs[segs.length - 1]; if (P.group && people.length > 1 && last && !last.cap) last.cap = { k: 'text', t: 'Filmed by', s: people.slice(0, 6).map(p => P.groupNames?.[p] || p).join(' · ') }; };
  // ---- fit the chosen length: drop the weakest middle shots when long, hold photos longer when short
  const sum = () => segs.reduce((s, g) => s + g.dur, 0), cap = P.event ? L + 2 : Math.min(62, L + 2); // an event's highlight film runs 1–5 minutes
  for (let guard = 0; sum() > cap && guard < 200; guard++) {
    const only = x => P.group && people.length > 1 && seq.filter(y => who(y.it) === who(x.it)).length === 1;
    const cands = seq.filter(x => !x.open && !x.close && !x.tease && !x.it.locked && !x.chapter && !only(x));
    if (!cands.length) break;
    const w = argmax(cands, x => -sc.get(x.it)); seq = seq.filter(x => x !== w); daynightCap = false; segs = build(seq);
  }
  const ph = segs.filter(g => itemById(g.id)?.type === 'photo' && g.tr !== 'flash');
  for (let guard = 0; sum() < Math.min(30, L) - B && ph.length && guard < 400; guard++) { const g = ph[guard % ph.length]; if (g.dur < 4.2) g.dur = Math.round((g.dur + B) * 100) / 100; else if (ph.every(x => x.dur >= 4.2)) break; }
  segs.forEach(g => g.dur = Math.round(g.dur * 100) / 100); credit();
  const ti = seq.findIndex(x => x.open);
  const sAv = segs.reduce((a, g) => a + g.dur, 0) / segs.length;
  const oit = opener, os = sceneOf(oit);
  let openTxt = OPEN_TEXT[E.open];
  if (E.open === 'laugh' && !os.people) openTxt = 'a lively moment';
  if (E.open === 'laugh' && oit.type === 'video' && os.people) openTxt = 'a candid clip';
  if ((E.open === 'best' || E.open === 'colour') && os.group) openTxt = 'everyone together';
  if (E.open === 'street' && os.night) openTxt = 'the city lights';
  if (E.open === 'reveal' && os.mountain > 0.5) openTxt = 'a slow reveal of the peaks';
  const cs = closer && sceneOf(closer);
  const endTxt = !closer ? 'the opener' : cs.group ? 'everyone together' : cs.night ? (cs.city > 0.5 ? 'the lights after dark' : 'the evening') : cs.golden ? 'golden light' : cs.people ? 'a candid moment' : cs.sky || cs.wide ? 'a wide, calm view' : E.end === 'arrive' ? 'the last stop' : 'one last look';
  const nBy = P.group ? new Set(segs.map(g => who(itemById(g.id) || {})).filter(Boolean)).size : 0;
  const nCalm = segs.filter(g => g.mood && g.mood !== 'lively').length, nLive = segs.filter(g => g.mood === 'lively').length;
  const moodTxt = nCalm || nLive ? ` · ${[nCalm ? `slows for ${plural(nCalm, 'scenic shot')}` : '', nLive ? `speeds up for ${plural(nLive, 'lively moment')}` : ''].filter(Boolean).join(', ')}` : '';
  const summary = `Opens on ${openTxt} · ${pace.label} · ${STORIES[E.story]}${moodTxt} · ends on ${endTxt}${nBy > 1 ? ` · shots from ${nBy} people` : ''}`;
  return { ...base, segs, titleAt: Math.max(0, ti), titleDelay: key === 'summit' ? 1.6 : 0, open: opener.id, close: closer?.id || null, avg: Math.round(sAv * 100) / 100, summary, profile: { beach: +prof.beach.toFixed(2), mountain: +prof.mountain.toFixed(2), city: +prof.city.toFixed(2), people: +prof.people.toFixed(2), places: prof.places } };
}

/* ---------- several cuts of one trip: P.reel is the one shown, saved and exported; P.cuts holds them all ---------- */
function reelCuts(P) {
  if (!P.reel) return [];
  if (!Array.isArray(P.cuts) || !P.cuts.length) { P.cuts = [P.reel]; P.cutAt = 0; }
  P.cutAt = clamp(P.cutAt | 0, 0, P.cuts.length - 1);
  if (P.cuts[P.cutAt] !== P.reel) P.cuts[P.cutAt] = P.reel; // after reopening they are separate copies; P.reel holds the latest changes
  return P.cuts;
}
const allCuts = P => P.reel ? reelCuts(P) : [];
/* which of opening, shot order, pacing and story structure differ between two cuts */
function cutChanges(a, b) {
  const out = [], A = a.segs.map(s => s.id), Bi = b.segs.map(s => s.id);
  if ((a.open || A[0]) !== (b.open || Bi[0]) || A[0] !== Bi[0]) out.push('opening');
  const common = A.filter(id => Bi.includes(id)), pb = new Map(Bi.map((id, i) => [id, i])); let inv = 0, pairs = 0;
  for (let i = 0; i < common.length; i++) for (let j = i + 1; j < common.length; j++) { pairs++; if (pb.get(common[i]) > pb.get(common[j])) inv++; }
  const jac = common.length / new Set([...A, ...Bi]).size;
  if ((pairs && inv / pairs > 0.12) || jac < 0.75) out.push('order');
  const av = r => r.segs.reduce((s, g) => s + g.dur, 0) / (r.segs.length || 1), da = av(a), db = av(b);
  if (Math.abs(da - db) / Math.max(da, db, 0.01) > 0.15 || (a.pace && b.pace && a.pace !== b.pace && Math.abs(da - db) / Math.max(da, db) > 0.08)) out.push('pacing');
  if ((a.story || 'days') !== (b.story || 'days')) out.push('structure');
  return out;
}
function tryAnotherEdit(P) {
  const cuts = reelCuts(P), cur = P.reel; if (!cur) return null;
  const pr = tripProfile(P), used = new Set(cuts.map(c => c.edit || 'memories')), ranked = rankEdits(pr, P).map(r => r.k).filter(k => editSuits(k, pr, P) || k === cur.edit);
  const order = [...ranked.filter(k => !used.has(k)), ...ranked.filter(k => used.has(k) && k !== cur.edit), cur.edit || 'memories'];
  const avoidOpen = cuts.flatMap(c => [c.open, c.segs[0]?.id]).filter(Boolean), avoidClose = cuts.map(c => c.close).filter(Boolean);
  const seed0 = Math.max(...cuts.map(c => c.seed || 1)) + 1;
  for (const k of order) for (let t = 0; t < 3; t++) {
    const r = planReel(P, seed0 + t * 31, { edit: k, avoidOpen, avoidClose });
    if (!r.segs.length) return null;
    const ch = cutChanges(cur, r); if (ch.length >= 2 && cuts.every(c => c === cur || cutChanges(c, r).length >= 2)) { Object.assign(r, { changes: ch, avoidOpen, avoidClose }); return r; }
  }
  return null;
}
const CHANGE_TEXT = { opening: 'opening', order: 'shot order', pacing: 'pacing', structure: 'story' };
/* rebuild a cut with the same approach and variation (after picks or length change) */
const replanCut = (P, c) => { const r = (c?.tpl && tplTripCut(P, c.tpl, c.seed || 1, c.edit)) || planReel(P, c?.seed || 1, c?.edit ? { edit: c.edit, avoidOpen: c.avoidOpen, avoidClose: c.avoidClose } : {}); if (c?.vo) r.vo = c.vo; // a template keeps its pattern; a voice-over stays with its version
  if (c?.avoidOpen) { r.avoidOpen = c.avoidOpen; r.avoidClose = c.avoidClose; } if (c?.changes) r.changes = c.changes; return r; };
function applyCutMusic(P) { if (musicAuto(P) && STYLES[P.reel?.music]) { P.settings.style = P.reel.music; P.settings.styleAuto = true; } }
function dropRendered() { if (S.out?.reel) { URL.revokeObjectURL(S.out.reel.url); S.out.reel = null; } }
function setReel(P, r, at) {
  const cuts = reelCuts(P);
  if (!cuts.length) { P.cuts = [r]; P.cutAt = 0; } else if (at == null) P.cuts[P.cutAt] = r; else P.cutAt = at;
  P.reel = P.cuts[P.cutAt]; P.reelStale = false; applyCutMusic(P); dropRendered();
}
// all edits follow new picks; each keeps its approach
function remakeReel(P) {
  const cuts = reelCuts(P);
  if (!cuts.length) return setReel(P, planReel(P, 1));
  // an approved version never changes by itself, and one edited by hand keeps the person's changes (left-out picks show under "Not in this version")
  const keepEdited = c => { const segs = c.segs.filter(g => { const it = itemById(g.id); return it && !it.excluded; }); return segs.length ? Object.assign(c, { segs }) : replanCut(P, c); };
  P.cuts = cuts.map(c => c.approved ? c : c.edited ? keepEdited(c) : replanCut(P, c)); P.reel = P.cuts[P.cutAt]; P.reelStale = false; applyCutMusic(P); dropRendered(); // an approved version never changes by itself
}
