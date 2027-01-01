/* ---------- Reel Studio: edits built around the footage, and "Try another edit" versions ----------
   A montage (no talking clips, no trend template) is cut by the same story engine as trip reels (story.js): each clip's
   scene (beach, mountains, city, people, night, golden light, motion) picks an approach, its opener, order, pacing in
   beats, transitions, camera moves and closing shot. Talking reels keep their speech-led cut; their versions change
   the cold open, pace, punch-ins and B-roll choice. Every version is kept (V.cuts) until the creator keeps one. */

/* the shape sceneOf() reads, made once per clip */
function vItem(c) {
  if (!c._it || c._it.m !== c.m) c._it = { id: c.id, m: c.m || null, w: c.w, h: c.h, type: c.kind === 'photo' ? 'photo' : 'video', motion: c.motion || 0, time: c.time, dur: c.dur };
  return c._it;
}
const vScene = c => sceneOf(vItem(c));
function vProfile(clips) {
  const n = clips.length || 1, f = k => clips.reduce((a, c) => a + (vScene(c)[k] >= 0.55 ? 1 : 0), 0) / n;
  const pr = { n: clips.length, beach: f('beach'), mountain: f('mountain'), city: f('city'), nature: f('nature'), night: f('night'), golden: f('golden'), people: f('people'), group: f('group'), smile: 0 };
  const geo = clips.filter(c => c.lat != null), places = [];
  for (const c of geo) if (!places.some(p => haversine(p.lat, p.lon, c.lat, c.lon) < 30)) places.push(c);
  let km = 0; for (const a of places) for (const b of places) km = Math.max(km, haversine(a.lat, a.lon, b.lat, b.lon));
  pr.places = places.length; pr.km = km; pr.days = new Set(clips.map(c => dayKeyOf(c.time))).size;
  const vids = clips.filter(c => c.kind === 'video'); pr.clips = vids.length; pr.moving = vids.filter(c => (c.motion || 0) > 0.03).length; pr.photoOnly = !vids.length;
  return pr;
}
const VTR_OF = { cut: 'none', fade: 'fade', dip: 'fade', dipw: 'fade', flash: 'flash', whip: 'whip', zoom: 'zoom' };
const VKF_OF = { in: 'in', out: 'out', reveal: 'out', punch: 'punch', panL: 'left', panR: 'right', drift: 'right' };

/* a montage cut around the footage. Returns Reel Studio segments laid from t0, plus what the edit chose */
function vStoryMontage(roll, o) {
  const { beat: B, off, target, seed } = o, rnd = mulberry32(seed * 7919 + 101);
  const pr = vProfile(roll), ranked = rankEdits(pr).filter(r => editSuits(r.k, pr));
  const key = EDITS[o.edit] ? o.edit : o.prefer && ranked.some(r => r.k === o.prefer) ? o.prefer : (ranked[0] || { k: 'memories' }).k, E = EDITS[key], pace = PACES[E.pace];
  // candidate shots: each photo once; each video gives its best moments, at least 2.5 s apart
  const shots = [];
  for (const c of roll) {
    const it = vItem(c);
    if (c.kind === 'photo') { shots.push({ c, it, t: 0, q: 0.55, time: c.time }); continue; }
    const want = clamp(Math.round((c.dur || 3) / 3), 1, 6), got = [];
    for (const w of c.wins || []) { if (got.length >= want) break; if (got.every(g => Math.abs(g.t - w.t) >= 2.5)) got.push(w); }
    got.forEach(w => shots.push({ c, it, t: w.t, q: clamp(w.score, 0, 1.2), time: c.time + w.t * 1000 }));
  }
  if (!shots.length) return null;
  const sc = new Map(shots.map(s => [s, s.q * 0.8 + E.bias(sceneOf(s.it), s.it) + (s.c.kind === 'video' ? 0.15 * clamp((s.c.motion || 0) * 14, 0, 1) : 0) + rnd() * 0.15]));
  const t0 = Math.min(...shots.map(s => s.time)), t1 = Math.max(...shots.map(s => s.time)), tr = s => t1 > t0 ? (s.time - t0) / (t1 - t0) : 0;
  const avoidO = new Set(o.avoidOpen || []), key0 = s => s.c.id + '@' + Math.round(s.t);
  const open = E.open === 'peaks' ? 'best' : E.open;
  const opener = argmax(shots, s => OPENERS[open](sceneOf(s.it), s.it, sc.get(s), tr(s)) - (avoidO.has(key0(s)) || avoidO.has(s.c.id) ? 3 : 0));
  const pool = shots.filter(s => s !== opener && s.c !== opener.c);
  const closer = (pool.length ? argmax(pool, s => ENDINGS[E.end](sceneOf(s.it), s.it, sc.get(s)) + 0.35 * tr(s)) : null);
  const rest = shots.filter(s => s !== opener && s !== closer).sort((a, b) => sc.get(b) - sc.get(a));
  const standouts = new Set(rest.slice(0, Math.max(1, Math.round(rest.length * 0.2))));
  const teasers = E.story === 'tease' ? rest.slice(0, 3) : [];
  const clipBeats = s => s.c.kind === 'photo' ? null : Math.max(1, Math.min(Math.round(pace.clip[1] / B), Math.floor((s.c.dur || 1) / B)));
  const est = s => (s.c.kind === 'photo' ? pace.base : Math.min(pace.base + 1, clipBeats(s))) * B;
  // pick enough shots for the length, spread over the footage; reuse moments only when the footage runs out
  let budget = target + (o.extra || 0) - est(opener) - (closer ? est(closer) : 0) - teasers.length * B;
  const chosen = []; let total = 0;
  for (const s of rest) { if (total >= budget - B * 0.5) break; chosen.push(s); total += est(s); }
  for (let k = 0; total < budget - B * 0.5 && rest.length && k < 60; k++) { const s = rest[k % rest.length]; const again = { ...s, again: true, t: s.c.kind === 'video' ? clamp(s.t + (k % 2 ? 1.2 : -1.2), 0, Math.max(0, (s.c.dur || 0) - 1)) : 0 }; sc.set(again, sc.get(s) - 0.2); chosen.push(again); total += est(again); }
  // order: the story
  const byTime = (a, b) => a.time - b.time; let mid = [...chosen].sort(byTime);
  if (E.story === 'arc') { const peak = argmax(mid.filter(s => standouts.has(s)), s => sc.get(s)); if (peak && mid.length > 4) { mid = mid.filter(s => s !== peak); mid.splice(Math.round(mid.length * 0.8), 0, peak); } }
  else if (E.story === 'energy') { const en = s => sceneOf(s.it).energy + 0.3 * sc.get(s) + 0.25 * rnd(); mid.sort((a, b) => en(a) - en(b)); }
  else if (E.story === 'daynight') mid.sort((a, b) => phaseOf(a.it) - phaseOf(b.it) || byTime(a, b));
  // never the same clip twice in a row
  for (let i = 1; i < mid.length; i++) if (mid[i].c === mid[i - 1].c) { const j = mid.findIndex((s, k) => k > i && s.c !== mid[i].c); if (j > 0) [mid[i], mid[j]] = [mid[j], mid[i]]; }
  const seq = [...teasers.map(s => ({ s, tease: true })), { s: opener, open: true }, ...mid.map(s => ({ s })), ...(closer ? [{ s: closer, close: true }] : [])];
  // durations, transitions, moves
  const segs = []; let t = 0, prev = null, tb = 0, stop = 0;
  seq.forEach((x, k) => {
    const s = x.s, sn = sceneOf(s.it), n = seq.length, pos = n > 1 ? k / (n - 1) : 0, st = standouts.has(s);
    const ch = x.tease || !prev ? null : prev.c.lat != null && s.c.lat != null && haversine(prev.c.lat, prev.c.lon, s.c.lat, s.c.lon) > 30 ? 'place' : dayKeyOf(prev.time) !== dayKeyOf(s.time) ? 'day' : phaseOf(prev.it) !== phaseOf(s.it) ? 'mood' : null;
    if (!x.tease) prev = s;
    if (E.story === 'chapters' && (x.open || ch === 'place' || ch === 'day')) { x.chapter = true; stop++; }
    let beats = x.tease ? 1 : x.open ? pace.open : x.close ? pace.close : ({ slow: pace.base + (st ? 2 : 0), beat: tb < 16 ? 4 : st ? 3 : k % 5 === 3 ? 1 : 2, medium: x.chapter ? 5 : pace.base, build: pos < 0.75 ? Math.round(4 - 2 * pos / 0.75) : 3, punchy: k % 4 === 3 || st ? 4 : 2 })[E.pace] ?? pace.base;
    if (s.c.kind === 'video') beats = Math.max(1, Math.min(beats, Math.floor((s.c.dur || 1) / B) || 1));
    tb += beats; const d = beats * B, inn = s.c.kind === 'photo' ? 0 : clamp(s.t - d / 2, 0, Math.max(0, (s.c.dur || d) - d));
    const g = { kind: 'roll', clip: s.c.id, in: inn, dur: s.c.kind === 'photo' ? d : Math.min(d, (s.c.dur || d) - inn), still: s.c.kind === 'photo', start: t };
    // the same look choices as trip reels, in Reel Studio's transition and zoom names
    const wide = (s.c.w || 1) > (s.c.h || 1) * 1.15;
    let trk = 'fade', mv = k % 2 ? 'in' : 'out';
    switch (key) {
      case 'summit': trk = ch === 'place' || ch === 'day' ? 'dip' : 'fade'; mv = x.open ? 'reveal' : wide ? (k % 2 ? 'panL' : 'panR') : (k % 2 ? 'in' : 'out'); break;
      case 'laugh': trk = x.tease || st || k % 6 === 5 ? 'flash' : 'cut'; mv = sn.people ? 'punch' : 'in'; break;
      case 'stops': trk = x.chapter && k > 0 ? 'whip' : 'cut'; mv = wide ? (stop % 2 ? 'panL' : 'panR') : 'in'; break;
      case 'breeze': trk = 'fade'; mv = wide ? 'panR' : 'drift'; break;
      case 'pulse': trk = k % 2 ? 'zoom' : 'cut'; mv = sn.people ? 'punch' : k % 2 ? 'in' : 'drift'; break;
      case 'teaser': trk = x.tease ? 'flash' : x.open ? 'fade' : 'fade'; mv = x.tease ? 'punch' : k % 2 ? 'in' : 'out'; break;
    }
    if (k > 0) g.tr = VTR_OF[trk]; g.kf = VKF_OF[mv];
    if (E.story === 'chapters' && x.chapter && !x.open) g.txt = `Stop ${stop}`;
    if (E.story === 'days' && ch === 'day') g.txt = `Day ${new Set(seq.slice(0, k + 1).filter(y => !y.tease).map(y => dayKeyOf(y.s.time))).size}`;
    if (E.story === 'daynight' && ch === 'mood' && phaseOf(s.it) === 2 && !segs.some(z => z.txt)) g.txt = 'After dark';
    segs.push(g); t += g.dur;
  });
  const os = sceneOf(opener.it), cs = closer && sceneOf(closer.it);
  const openTxt = E.open === 'peaks' ? 'a flash-forward of the best moments' : os.mountain > 0.5 && E.open === 'reveal' ? 'a slow reveal of the peaks' : os.night && os.city > 0.5 ? 'the city lights' : os.group ? 'everyone together' : opener.c.kind === 'video' && os.people ? 'a candid clip' : OPEN_TEXT[E.open];
  const endTxt = !closer ? 'the opener' : cs.group ? 'everyone together' : cs.night ? 'the evening' : cs.golden ? 'golden light' : cs.people ? 'a candid moment' : cs.sky || cs.wide ? 'a wide, calm view' : 'one last look';
  // the beats each shot really got differ from the estimate: one more pass when the montage came out short
  if (!o.extra && t < target - 2 * B) return vStoryMontage(roll, { ...o, extra: target - t });
  return { segs, total: t, meta: { edit: key, name: E.name, story: E.story, pace: E.pace, open: key0(opener), openClip: opener.c.id, summary: `Opens on ${openTxt} · ${pace.label} · ${STORIES[E.story]} · ends on ${endTxt}` } };
}

/* chapter/day captions of a story montage become text layers (removed and remade with each plan) */
function vStoryLayers(plan) {
  V.layers = V.layers.filter(L => !L.story); if (!plan?.story) return;
  const id = () => 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  for (const s of plan.segs) if (s.txt && !plan.tpl) V.layers.push({ id: id(), story: 1, kind: 'text', text: s.txt, t0: s.start, t1: Math.min(plan.total, s.start + Math.min(s.dur, 2.2)), x: 0.5, y: 0.78, size: 0.9, rot: 0, anim: 'pop', style: 'box', font: 'sans', color: '#ffffff' });
}

/* ---------- versions ---------- */
const VCUT_KEYS = ['edit', 'seed', 'intro', 'pace', 'punch', 'cut', 'tpl', 'avoid'];
function vCutOf(plan) {
  const o = {}; VCUT_KEYS.forEach(k => o[k] = V.opt[k]);
  const talkName = () => `${plan.segs[0]?.kind === 'roll' ? 'Cold open' : 'Straight in'} · ${(VPACE[V.opt.pace] || VPACE.normal).name}`;
  return { plan, opt: o, name: plan.story?.name || (plan.montage ? (vTpl(V.opt.tpl) ? tplName(vTpl(V.opt.tpl)) : 'Montage') : talkName()), summary: plan.story?.summary || vTalkSummary(plan) };
}
function vTalkSummary(plan) {
  const first = plan.shots[0]; const cold = first?.roll && plan.segs[0]?.kind === 'roll';
  return `Opens on ${cold ? 'B-roll before you speak' : 'you talking'} · ${(VPACE[V.opt.pace] || VPACE.normal).name.toLowerCase()} cuts${V.opt.punch ? ' with punch-ins' : ''}${V.opt.cut ? ' · B-roll over long lines' : ''}`;
}
/* which of opening, shot order, pacing and structure differ between two Reel Studio plans */
function vCutChanges(a, b) {
  const out = [], A = a.shots, Bs = b.shots; if (!A.length || !Bs.length) return out;
  const k = s => s.clip + '@' + Math.round(s.in), ka = A.map(k), kb = Bs.map(k);
  if (ka[0] !== kb[0] || (a.story?.open && b.story?.open && a.story.open !== b.story.open)) out.push('opening');
  const ca = A.map(s => s.clip), cb = Bs.map(s => s.clip); let diff = 0; const n = Math.min(ca.length, cb.length); for (let i = 0; i < n; i++) if (ca[i] !== cb[i]) diff++;
  const jac = ka.filter(x => kb.includes(x)).length / new Set([...ka, ...kb]).size;
  if (diff / Math.max(1, n) > 0.35 || jac < 0.6) out.push('order');
  const av = p => p.total / p.shots.length, da = av(a), db = av(b); if (Math.abs(da - db) / Math.max(da, db) > 0.15) out.push('pacing');
  const sa = a.story?.story || (a.montage ? 'tpl' : (a.segs[0]?.kind === 'roll' ? 'cold' : 'talk')), sb = b.story?.story || (b.montage ? 'tpl' : (b.segs[0]?.kind === 'roll' ? 'cold' : 'talk'));
  if (sa !== sb) out.push('structure');
  return out;
}
function vCutsSync() {
  if (!V.plan) { V.cuts = []; V.cutAt = 0; return; }
  if (!V.cuts?.length) { V.cuts = [vCutOf(V.plan)]; V.cutAt = 0; return; }
  V.cutAt = clamp(V.cutAt | 0, 0, V.cuts.length - 1);
  if (V.cuts[V.cutAt].plan !== V.plan) V.cuts[V.cutAt] = vCutOf(V.plan);
}
/* plan a variant without touching the creator's settings */
function vPlanWith(over) { const keep = {}; for (const k of Object.keys(over)) keep[k] = V.opt[k]; Object.assign(V.opt, over); try { return vPlan(); } finally { Object.assign(V.opt, keep); } }
function vNextCut() {
  vCutsSync(); const cuts = V.cuts, ok = V.clips.filter(c => c.status === 'done');
  const talk = ok.filter(c => c.role === 'talk' && c.kind === 'video'), roll = ok.filter(c => c.role !== 'talk');
  const seed0 = Math.max(...cuts.map(c => c.opt.seed || 1)) + 1, avoidOpen = cuts.map(c => c.plan.story?.open).filter(Boolean).concat(cuts.map(c => c.plan.story?.openClip).filter(Boolean));
  const tries = [];
  if (!talk.length && vTakesFit(roll)) for (let k = 0; k < 12; k++) tries.push({ edit: null, seed: seed0 + k * 17, tpl: '', avoid: avoidOpen.length ? avoidOpen : [cuts[0].plan.segs[0]?.clip] });
  else if (!talk.length) {
    const pr = vProfile(roll), used = new Set(cuts.map(c => c.plan.story?.edit).filter(Boolean)), ranked = rankEdits(pr).map(r => r.k).filter(k => editSuits(k, pr));
    for (const k of [...ranked.filter(k => !used.has(k)), ...ranked.filter(k => used.has(k))]) for (let s = 0; s < 2; s++) tries.push({ edit: k, seed: seed0 + s * 17, tpl: '', avoid: avoidOpen });
  } else {
    const paces = ['relaxed', 'normal', 'fast'], cur = V.opt;
    for (const p of paces.filter(p => p !== cur.pace).concat(cur.pace)) for (const intro of [!cur.intro, cur.intro]) for (const punch of [!cur.punch, cur.punch]) tries.push({ pace: p, intro, punch, seed: seed0 + tries.length });
  }
  for (const over of tries) {
    const plan = vPlanWith(over);
    if (!plan.shots?.length) continue;
    const ch = vCutChanges(V.plan, plan);
    if (ch.length >= 2 && cuts.every(c => vCutChanges(c.plan, plan).length >= 2)) return { plan, over, changes: ch };
  }
  return null;
}
