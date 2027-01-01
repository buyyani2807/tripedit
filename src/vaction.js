/* ---------- Reel Studio: the cut for reels made mostly of videos ----------
   The trend templates' beat patterns were drawn for photos: a new picture every beat or two, each with its own transition.
   With videos that is over before anything happens on screen, and the reel looks like a slideshow. Here the template keeps
   its music, look, text and transitions, and the cut is made for moving pictures, in phrases of 8 beats:
   - the strongest moment opens the reel, a close-up of it first, then the same action wide
   - shots last 2 to 4 beats, with one quick 1-beat run before the peak
   - a wide shot often carries on into a close-up around whatever is moving, like a second camera
   - one shot in some phrases speeds up and slows down (Ramp); the peak and the last shot are in gentle slow motion
   - transitions only where a phrase starts; inside a phrase, plain cuts on the beat
   Moments come from the whole of every video, and none is shown twice while there is unseen footage. ---------- */
function vActionFits(tp, roll, beat) {
  const vids = roll.filter(c => c.kind === 'video' && c.dur > 1), seq = tp?.seq || [];
  if (!seq.length || STYLES[tp.music]?.drop || tp.once || tp.dump || tp.all || tp.order === 'time' || seq.some(e => e.t || e.lay || (e.sp && e.sp !== 1))) return false; // patterns that carry words, boxes, a countdown, their own speeds or a music drop to land on stay as drawn
  if (vids.length < roll.length / 2 || vids.reduce((a, c) => a + c.dur, 0) < 6) return false;
  return seq.reduce((a, e) => a + e.b, 0) / seq.length * beat < 1.4; // slow templates already let a clip play
}
/* one phrase: b = beats, same = carries on the shot before it, near = close-up, ramp/slow = speed, mv = camera move */
const VPHRASE = {
  hook: [{ b: 2, near: 1, top: 1, mv: 'punch' }, { b: 2, same: 1 }, { b: 2 }, { b: 2, near: 1 }],
  flow: [{ b: 4, mv: 'in' }, { b: 2, same: 1, near: 1 }, { b: 2 }],
  ramp: [{ b: 2 }, { b: 2, near: 1 }, { b: 4, ramp: 1 }],
  drop: [{ b: 1 }, { b: 1, near: 1 }, { b: 1 }, { b: 1, near: 1 }, { b: 4, top: 1, slow: 0.7, hit: 1 }],
  end: [{ b: 2 }, { b: 2, same: 1, near: 1 }, { b: 4, top: 1, slow: 0.75, mv: 'out' }],
};
function vActionCut(roll, tp, { beat, target, max, seed }) {
  const rnd = mulberry32(seed * 7919 + 211), B = beat > 0.62 ? beat / 2 : beat, P = 8 * B; // slow songs: cut on half beats too
  const vids = roll.filter(c => c.kind === 'video' && c.dur > 1), have = vids.reduce((a, c) => a + c.dur, 0);
  // no more phrases than there is different footage for: a shorter reel beats one that repeats itself
  let n = Math.max(1, Math.round(target / P)); if (max) n = Math.min(n, Math.max(1, Math.floor((max + 0.01) / P)));
  const most = Math.max(2, Math.round(have * 0.9 / P)), short = most < n; n = Math.min(n, most);
  const kinds = Array.from({ length: n }, (_, k) => k === 0 ? 'hook' : k === n - 1 ? 'end' : n >= 4 && k === Math.round((n - 1) * 0.65) ? 'drop' : k % 2 ? 'flow' : 'ramp');
  // every moment that could start a shot, scored by its nearest read frame: sharp, well lit and, above all, moving
  const top = Math.max(0.01, ...vids.flatMap(c => (c.wins || []).map(w => w.mot || 0)));
  const winAt = (c, t) => (c.wins || []).reduce((a, w) => !a || Math.abs(w.t - t) < Math.abs(a.t - t) ? w : a, null) || { t, score: 0.5 };
  const t0 = Math.min(...roll.map(c => c.time || 0)), t1 = Math.max(...roll.map(c => c.time || 0)), when = c => t1 > t0 ? ((c.time || 0) - t0) / (t1 - t0) : 0.5;
  const shown = new Map(), hits = (c, a, b) => (shown.get(c.id) || []).some(r => a < r[1] && b > r[0]), mark = (c, a, b) => shown.set(c.id, [...(shown.get(c.id) || []), [a, b]]);
  const usedS = c => (shown.get(c.id) || []).reduce((s, r) => s + r[1] - r[0], 0);
  const photos = new Set(roll.filter(c => c.kind === 'photo'));
  function pick(span, x, pos, last) {
    let best = null, bs = -1e9;
    for (const c of vids) {
      const room = c.dur - span; if (room < -0.02) continue;
      const step = Math.max(0.4, room / 80), share = usedS(c) / c.dur;
      for (let a = room > 2 ? 0.6 : 0; /* the first moment of a video is often the phone being raised, and the player needs a run-up */ a <= Math.max(0, room) + 1e-6; a += step) {
        if (hits(c, a, a + span)) continue;
        const w = winAt(c, a + span * 0.45), s = w.score + 0.6 * (w.mot || 0) / top * (x.top ? 1.6 : 1) - 0.9 * share - (c === last ? 0.7 : 0) - (x.top ? 0 : 0.3 * Math.abs(pos - when(c))) + rnd() * 0.12;
        if (s > bs) { bs = s; best = { c, a, w }; }
      }
    }
    return best;
  }
  const trs = [...new Set(tp.seq.map(e => e.tr).filter(x => x && x !== 'none'))], fxs = [...new Set(tp.seq.map(e => e.fx).filter(x => x && x !== 'none'))];
  const segs = []; let t = 0, last = null, prev = null, side = 0;
  kinds.forEach((kind, k) => VPHRASE[kind].forEach((x, j) => {
    const d = x.b * B, pos = n > 1 ? k / (n - 1) : 0, sp = x.slow || 1, span = d * sp; let m = null, cont = false;
    // the next part of the same action, if the video goes on long enough and that part is still unseen
    if (x.same && prev?.c.kind === 'video') { const a = prev.a + prev.span; if (a + span <= prev.c.dur && !hits(prev.c, a + 0.01, a + span)) { m = { c: prev.c, a, w: winAt(prev.c, a + span / 2) }; cont = true; } }
    if (!m && photos.size && x.b === 2 && !x.near && !x.top && !x.same && k > 0) { const c = photos.values().next().value; photos.delete(c); m = { c, a: 0, w: {} }; }
    if (!m) m = pick(span, x, pos, last);
    if (!m) { shown.clear(); m = pick(span, x, pos, last); } // all seen: start again rather than stop short
    let speed = sp; if (!m) { const c = vids.reduce((a, b) => b.dur > a.dur ? b : a); speed = Math.max(0.5, Math.min(1, c.dur / d)); m = { c, a: 0, w: winAt(c, c.dur / 2) }; } // only very short clips
    const still = m.c.kind === 'photo', g = { kind: 'roll', clip: m.c.id, in: still ? 0 : m.a, dur: still ? d : Math.min(d, (m.c.dur - m.a) / speed), still, sp: still ? 1 : speed, start: t, look: tp.look };
    if (still) g.kf = 'in';
    else {
      mark(m.c, m.a, m.a + g.dur * speed);
      if (x.near) { const wide = m.c.w > m.c.h; g.crop = { z: wide ? 1.2 : 1.32, fx: clamp(m.w.x ?? 0.5, 0.3, 0.7), fy: clamp((m.w.y ?? 0.45) - 0.06, 0.34, 0.46) }; } // a little above the movement keeps heads in
      else if (m.c.w > m.c.h * 1.15) g.crop = { z: 1, fx: clamp(m.w.x ?? 0.5, 0.25, 0.75), fy: 0.5 }; // a sideways video in an upright reel: show the side where things happen
      if (x.mv) g.kf = x.mv; else if (!cont && !x.near && x.b >= 2 && side++ % 2) g.kf = 'in';
      if (x.ramp && m.c.dur >= 2) g.cv = 'ramp';
    }
    if (j === 0 && k > 0 && trs.length) g.tr = trs[(k - 1) % trs.length];
    if (x.hit) { g.tr = trs.includes('flash') || !trs.length ? 'flash' : trs[0]; if (fxs.length) g.fx = fxs[0]; }
    else if (kind === 'drop' && fxs.includes('pulse')) g.fx = 'pulse';
    segs.push(g); t += g.dur; last = m.c; prev = still ? null : { c: m.c, a: m.a, span: g.dur * speed };
  }));
  return { segs, total: t, note: short && target - t > 2 ? `Your videos have about ${Math.round(t)} seconds of different moments, so the reel stops there instead of repeating.` : '' };
}
