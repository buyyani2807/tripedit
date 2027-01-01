/* ---------- Reel Studio: reels made from videos play like a video ----------
   Sudheer's rule (Jan 2027): a reel made from videos must look like a video, never like a slideshow. So whatever the template
   or edit, when most of the picks are videos the beat patterns drawn for photos are not used. Instead:
   - each video plays in long, unbroken stretches (about 3 to 9 s) at its real speed, in the order they were filmed
   - plain cuts on the beat: no flashes, whips, slides, zooms or frozen old shot between them
   - nothing is shown twice; with little footage the reel is shorter
   The template still gives its music, look, title, words and stickers. ---------- */
const VTAKE_MIN = 2.8, VTAKE_MAX = 9, VTAKE_FX = ['vhs', 'grain', 'vignette', 'dust', 'date']; // steady film looks may stay on; effects that hit on a beat may not
function vTakesFit(roll) {
  const vids = roll.filter(c => c.kind === 'video' && c.dur > 0.8);
  return vids.length > 0 && vids.length >= roll.length / 2 && vids.reduce((a, c) => a + c.dur, 0) >= 3;
}
/* lead: time before the music's first beat, added to the first shot. alt: another version (other moments, another video first) */
function vTakes(roll, tp, { beat: B, target, lead = 0, seed = 1, alt = false, avoid = [] }) {
  const rnd = mulberry32(seed * 7919 + 307), vids = roll.filter(c => c.kind === 'video' && c.dur > 0.8);
  const even = s => Math.max(2, Math.ceil(s / B / 2) * 2), least = even(VTAKE_MIN), cap = c => Math.max(1, Math.floor((c.dur - 0.05) / B));
  const worth = c => { const w = c.wins || []; return w.length ? w.reduce((a, x) => a + x.score + 2 * (x.mot || 0), 0) / w.length : 0.5; };
  // a few photos among the videos are shown for a moment each, for a quarter of the reel at most
  const pb = even(1.4), photos = roll.filter(c => c.kind === 'photo').slice(0, Math.floor(target * 0.25 / (pb * B)));
  const beats = Math.max(2, Math.round(target / B)) - photos.length * pb;
  // enough time for each video to be watched: when the reel is too short for all of them, the best ones are kept
  const room = Math.max(1, Math.floor(beats / least)), use = vids.length > room ? [...vids].sort((a, b) => worth(b) - worth(a)).slice(0, room) : vids;
  const got = new Map(use.map(c => [c, Math.min(least, cap(c))]));
  let left = beats - [...got.values()].reduce((a, b) => a + b, 0);
  while (left > 0) { const c = use.filter(c => got.get(c) < cap(c)).sort((a, b) => got.get(a) / Math.sqrt(a.dur) - got.get(b) / Math.sqrt(b.dur))[0]; if (!c) break; const n = Math.min(2, left, cap(c) - got.get(c)); got.set(c, got.get(c) + n); left -= n; }
  let order = roll.filter(c => got.has(c) || photos.includes(c)).sort((a, b) => (a.time || 0) - (b.time || 0));
  if (alt && use.length > 1) { const first = use.filter(c => !avoid.includes(c.id)).sort((a, b) => worth(b) - worth(a))[0] || use[Math.floor(rnd() * use.length)]; order = [first, ...order.filter(c => c !== first)]; }
  const fx = (tp?.seq || []).map(e => e.fx).find(f => VTAKE_FX.includes(f)), segs = []; let t = 0;
  const put = g => { if (!segs.length) g.dur += lead; segs.push({ kind: 'roll', sp: 1, ...g, start: t, look: tp?.look, fx }); t += segs[segs.length - 1].dur; };
  for (const c of order) {
    if (c.kind === 'photo') { put({ clip: c.id, in: 0, dur: pb * B, still: true, kf: 'in' }); continue; }
    // one unbroken stretch, or a few from different parts of a long video
    const n0 = got.get(c), n = n0 * B > VTAKE_MAX && n0 * B < c.dur * 0.7 ? Math.min(Math.ceil(n0 * B / VTAKE_MAX), Math.floor(n0 / least)) || 1 : 1, zone = c.dur / n; let rest = n0;
    for (let k = 0; k < n; k++) {
      const b = k === n - 1 ? rest : Math.round(n0 / n / 2) * 2; rest -= b; const extra = segs.length ? 0 : lead, d = Math.min(b * B + extra, c.dur), z0 = k * zone, z1 = Math.max(z0, Math.min((k + 1) * zone, c.dur) - d);
      let best = Math.min(z0, c.dur - d), bs = -1e9;
      for (let a = z0 + (z1 - z0 > 1 && k === 0 ? 0.5 : 0); a <= z1 + 1e-6; a += Math.max(0.25, (z1 - z0) / 40)) { // the liveliest, clearest stretch of this part; the first half second is often the phone being raised
        const ws = (c.wins || []).filter(w => w.t >= a && w.t <= a + d), s = (ws.length ? ws.reduce((x, w) => x + w.score + 2 * (w.mot || 0), 0) / ws.length : 0) + rnd() * (alt ? 0.5 : 0.05);
        if (s > bs) { bs = s; best = a; }
      }
      put({ clip: c.id, in: Math.max(0, best), dur: d - extra, still: false });
    }
  }
  // the template's words keep their own timing, over the takes
  let words = null;
  if (tp?.seq?.some(e => e.t)) {
    const seq = tp.seq, loop = tp.loop || 0; words = [];
    for (let q = 0, at = lead; at < t - 0.3 && !(tp.once && q >= seq.length); q++) { const e = seq[q < seq.length ? q : loop + (q - seq.length) % (seq.length - loop)], s = segs.find(g => at < g.start + g.dur) || segs[segs.length - 1]; words.push({ start: at, dur: Math.min(e.b * B, t - at), txt: tvFill(e.t, vShotInfo(vClip(s.clip))) }); at += e.b * B; }
  }
  const o = segs[0], oc = o && vClip(o.clip);
  return { segs, total: t, words, note: target - t > 3 ? `Your videos are ${Math.round(t)} seconds long in all, so the reel stops there instead of repeating.` : '',
    story: tp ? null : { edit: 'takes', name: alt ? 'Another take' : 'Real video', story: 'takes', pace: 'takes', open: o ? o.clip + '@' + Math.round(o.in) : '', openClip: oc?.id, summary: `Long, unbroken stretches of your ${vids.length === 1 ? 'video' : 'videos'} · plain cuts on the beat` } };
}
Object.assign(window.TripEdit, { vPlan, vNextCut }); // handy for testing
