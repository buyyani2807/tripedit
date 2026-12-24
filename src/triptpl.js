/* ---------- trend templates for Trip highlights: the same looks as Reel Studio (tpl.js), on the trip reel ----------
   A template keeps the trip's story (planReel picks and orders the shots) and restyles it: the template's beat pattern
   sets each shot's length, transition, camera move and effect, its look colours every shot, its text sits on the shots,
   its hook opens the reel and its track plays (unless the creator picked their own music). Each template makes a new
   version beside the others, so it can be previewed and compared like any other edit. */
const TT_TR = { fade: 'fade', dip: 'dip', zoom: 'zoom', whip: 'whip', slide: 'whip', swipeup: 'swipeup', swipedown: 'swipedown', zoomblur: 'zoomblur', flash: 'flash', glitch: 'glitch', spin: 'spin', none: 'cut' };
const TT_KF = { in: 'in', out: 'out', punch: 'punch', left: 'panL', right: 'panR', up: 'in', down: 'out' };
const tripTpl = id => (id && V.tplData.list.find(t => t.id === id && !(V.tplData.hidden || []).includes(t.id))) || null;
/* {place}, {year}, {month} and {n} filled from the trip */
function tripTplFill(P, s) {
  if (!s || !s.includes('{')) return s || '';
  const items = ready(P), t = items.length ? Math.min(...items.map(i => i.time || Date.now())) : Date.now(), d = new Date(t);
  const rg = new Set((P._dests || []).map(d => d.place?.region)), wide = (P._dests || []).length >= 3 && rg.size === 1 && [...rg][0]; // three or more stops in one state: name the state, as the trip's title does
  const place = wide ? STATE_SHORT[wide] || wide : [...(P._dests || [])].sort((a, b) => (b.n || 0) - (a.n || 0)).map(x => P._destName?.get(x.id) || x.name).find(n => n && !/^Place \d/.test(n)) || '';
  let out = s.replace(/\{year\}/g, d.getUTCFullYear()).replace(/\{n\}/g, items.filter(i => !i.excluded).length || '').replace(/\{days\}/g, () => tvDaysText(tripShotInfo(P, null).ts)).replace(/\{month\}/g, () => { try { return d.toLocaleString(I18N.lang === 'hi' ? 'hi-IN' : 'en-IN', { month: 'long', timeZone: 'UTC' }); } catch (e) { return ''; } });
  out = place ? out.replace(/\{place\}/g, place) : out.replace(/\s*\b(from|to|in|at|the)?\s*\{place\}/gi, '');
  return out.replace(/\s{2,}/g, ' ').trim();
}
/* a new cut of the trip in this template's pattern. base: the edit whose story order is kept */
function tplTripCut(P, id, seed = 1, edit) {
  const t = tripTpl(id); if (!t) return null;
  const base = planReel(P, seed, edit ? { edit } : {}); if (!base.segs.length) return base;
  const st = P.settings, music = STYLES[t.music] ? t.music : base.music, bpm = st.style === 'own' && st.songBpm ? st.songBpm : (STYLES[musicAuto(P) ? music : st.style] || STYLES.sunny).bpm, B = 60 / bpm;
  const seq = t.seq?.length ? t.seq : [{ b: 2, tr: 'fade' }], loop = clamp(t.loop | 0, 0, seq.length - 1);
  const L = t.once ? seq.reduce((s, x) => s + x.b * B, 0) : st.reelLen;
  // the slots: the pattern, repeated from its loop point, until the reel is long enough
  const slots = []; let tot = 0;
  for (let k = 0; tot < L - 0.05 && slots.length < 400; k++) { const x = k < seq.length ? seq[k] : t.once ? null : seq[loop + (k - seq.length) % (seq.length - loop)]; if (!x) break; slots.push(x); tot += x.b * B; }
  // the shots, in the story's order. Fast patterns need more shots than the story picked: good picks it left out are
  // added where they happened in time; a photo dump shows every pick once, in the order taken
  let ids = base.segs.map(g => g.id);
  const pool = [...(P._picks || []), ...ready(P).filter(i => i.type === 'video' && !i.excluded)].filter(i => i.m && !ids.includes(i.id));
  if (t.dump || t.all) ids = [...new Set([...ids, ...pool.map(i => i.id)])].sort((a, b) => (itemById(a).time || 0) - (itemById(b).time || 0));
  else if (slots.length > ids.length) {
    const extra = pool.sort((a, b) => (b._q || 0) - (a._q || 0)).slice(0, slots.length - ids.length);
    for (const it of extra.sort((a, b) => (a.time || 0) - (b.time || 0))) { const at = ids.findIndex((x, k) => k > 0 && (itemById(x).time || 0) > (it.time || 0)); ids.splice(at < 0 ? Math.max(1, ids.length - 1) : at, 0, it.id); }
  }
  // more shots than slots: keep the opener and the closer, drop the weakest from the middle
  const every = t.dump || t.all;
  if (!every && ids.length > slots.length && slots.length >= 2) {
    const sc = id => itemById(id)?._q || 0, keep = new Set([ids[0], ids[ids.length - 1], ...ids.slice(1, -1).sort((a, b) => sc(b) - sc(a)).slice(0, slots.length - 2)]);
    ids = ids.filter(id => keep.has(id));
  }
  const byId = new Map(base.segs.map(g => [g.id, g]));
  // fewer shots than the pattern needs: the reel ends when the shots run out, as long as it still runs the template's
  // own length; otherwise each shot takes a run of slots (still whole beats) to reach that length
  if (!every && ids.length < slots.length) {
    const end = k => slots.slice(0, k).reduce((s, y) => s + y.b * B, 0), want = Math.min(L, t.len || 15);
    if (end(ids.length) >= want - 0.05) slots.length = ids.length; else { let k = 0; while (k < slots.length && end(k) < want - 0.05) k++; slots.length = Math.max(k, 1); }
  }
  // fewer shots than the pattern needs: each shot takes a run of slots (still whole beats), so the reel keeps its length
  if (t.order === 'time') ids.sort((a, b) => (itemById(a).time || 0) - (itemById(b).time || 0)); // travel templates run in the order it happened
  const n = every ? ids.length : Math.min(ids.length, slots.length), per = !every && ids.length < slots.length ? slots.length / ids.length : 1, segs = [], stamps = t.mark === 'stamp'; let said = '', stamped = null, ns = 0;
  for (let k = 0; k < n; k++) {
    const id = ids[k], it = itemById(id), a0 = Math.floor(k * per), a1 = Math.max(a0 + 1, Math.floor((k + 1) * per)), run = per > 1 ? slots.slice(a0, a1) : [slots[k % slots.length]];
    const x = run[0], g0 = byId.get(id) || {}, dur = Math.round(run.reduce((s, y) => s + y.b, 0) * B * 100) / 100;
    const g = { id, dur, in: 0, tr: k ? TT_TR[x.tr] || 'cut' : 'cut', trd: Math.min(0.4, dur * 0.45), mv: TT_KF[x.kf] || (dur > 1.2 ? (k % 2 ? 'out' : 'in') : 'drift'), zm: 0.1, fill: 1 };
    if (it.type === 'video') { const len = it.trim?.len ?? it.dur ?? dur; g.in = g0.in ?? it.trim?.in ?? it.seg?.in ?? 0; g.in = Math.round(clamp(g.in, 0, Math.max(0, (it.dur || len) - dur)) * 100) / 100; }
    if (x.fx && x.fx !== 'none') g.fx = x.fx;
    if (x.look) g.look = x.look;
    const info = x.t || stamps ? tripShotInfo(P, it) : null;
    if (x.t) { const tt = tripTplFill(P, tvFill(x.t, info)), own = tt !== x.t && /\{(day|clock|date|spot)\}/.test(x.t); if (tt && !(own && tt === said)) g.cap = { k: 'text', t: tt }; said = tt; } // a day or place is named when it changes
    if (stamps) { const nm = info.spot || tvFill('{day}', info); if (nm && nm !== stamped && ns < 8) { g.stamp = { text: nm, date: info.t ? tvDate(info.t) : '', x: ns % 2 ? 0.3 : 0.7, y: 0.3, rot: ns % 2 ? -11 : 9, ink: ns % 3 }; ns++; } stamped = nm || stamped; }
    g.why = g0.why || 'Added for this template’s beat pattern';
    segs.push(g);
  }
  // text layers from the template land on the shot playing at that time
  let at = 0; const starts = segs.map(g => { const s = at; at += g.dur; return s; }), total = at;
  for (const l of t.text || []) { const tt = tripTplFill(P, l.t); if (!tt) continue; const t0 = l.at < 0 ? total + l.at : l.at || 0, k = starts.findLastIndex(s => s <= t0 + 0.01); if (k >= 0 && !segs[k].cap) segs[k].cap = { k: 'text', t: tt }; }
  const name = `${t.emoji || ''} ${tplName(t)}`.trim();
  // the opening scene, over the first shot. The trip reel has its own route map, so that one is not drawn twice
  let scene = null;
  if (t.open && t.open.k !== 'map') { const { ts } = tripShotInfo(P, null), d = Math.min(t.open.b * B, total * 0.5), dest = tripTplFill(P, '{place}'); if (d > 0.8) scene = { k: t.open.k, d, text: t.open.k === 'pass' ? dest || 'Somewhere new' : tripTplFill(P, t.open.t || '') || 'Here we go', date: tvRange(ts), days: tvDays(ts), n: ready(P).filter(i => !i.excluded).length }; }
  return { ...base, segs, tpl: t.id, name, story: 'tpl:' + t.id, pace: 'tpl', music, look: t.look || '', hook: tripTplFill(P, t.hook) || '', bars: t.bars ? 1 : 0, scene, stamps, titleAt: 0, titleDelay: 0, open: segs[0]?.id, close: segs[segs.length - 1]?.id,
    avg: Math.round(total / (segs.length || 1) * 100) / 100, summary: `Template: ${tplDesc(t) || tplName(t)} · ${segs.length} shots cut on the beat · your trip’s story order` };
}

/* ---------- the picker on the review screen ---------- */
const TT_TABS = { week: 'This week', travel: 'Travel', trend: 'Trends', fest: 'Festivals', college: 'College', dump: 'Photo dump' };
function tripTplHTML(P) {
  const a = tplArr(), tab = S.ttTab || 'week', list = (tab === 'week' ? a.week : a.packs[tab] || []).slice(0, 24), cur = P.reel?.tpl;
  return `<details class="dirmore" id="ttmore"><summary class="small"><b>Trending templates</b> <span class="muted">· the same beat patterns and looks as Reel Studio</span></summary>
    <div class="ftdir"><p class="small muted">Each template makes a new version with your trip’s shots, cut on the beat. Your other versions stay.</p>
    <div class="ttabs" role="tablist">${Object.entries(TT_TABS).map(([k, l]) => `<button role="tab" data-act="ttTab" data-t="${k}" aria-selected="${tab === k}">${l}</button>`).join('')}</div>
    <div class="tgrid">${list.map(t => { const b = tplBadge(t); return `<button class="tcard" data-act="tripTpl" data-id="${esc(t.id)}" aria-pressed="${cur === t.id}"><i aria-hidden="true">${esc(t.emoji)}</i><b data-noi18n>${esc(tplName(t))}</b><span data-noi18n>${esc(tplDesc(t))}</span>${b ? `<em>${b}</em>` : ''}</button>`; }).join('') || '<p class="small muted">Nothing here right now.</p>'}</div></div></details>`;
}
A.ttTab = d => { S.ttTab = d.t; refreshKeep(); };
A.tripTpl = d => {
  const P = S.project, t = tripTpl(d.id); if (!P?.reel || !t) return; stopPreview();
  const cuts = reelCuts(P), mine = cuts.find(c => c.tpl === t.id);
  if (mine) { if (mine !== P.reel) { setReel(P, mine, cuts.indexOf(mine)); saveProject(); refreshKeep(); } return toast(`Showing your ${tplName(t)} version`); }
  if (cutsFull(P)) return;
  const r = tplTripCut(P, t.id, Math.max(...cuts.map(c => c.seed || 1)) + 1, P.reel.edit);
  if (!r?.segs.length) return toast('Add more photos or clips first');
  cuts.push(r); setReel(P, r, cuts.indexOf(r)); saveProject(); refreshKeep(); toast(`New version: ${tplName(t)} · tap Play preview`);
};
// templates refreshed from the server reach the trip screen too
async function tripTplLoad() { if (V.tplLoaded) return; await vLoadTemplates(); if (S.view === 'review' && $('#ttmore') && !S.player) refreshKeep(); }

/* ---------- effects and looks on a template cut, drawn by ReelPlayer over each shot ---------- */
const lookOf = k => (k && VFILT[k] && k !== 'auto' && k !== 'none') ? VFILT[k] : null;
function reelFx(ctx, W, H, fx, lt, dur, B, it) {
  const u = Math.min(W, H), ph = B ? (lt % B) / B : 0;
  if (fx === 'strobe') { ctx.globalAlpha = 0.5 * Math.max(0, 1 - ph * 6); ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
  else if (fx === 'glow' || fx === 'prism') { ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.22; const g = ctx.createRadialGradient(W / 2, H * 0.4, 0, W / 2, H * 0.4, Math.max(W, H) * 0.7); g.addColorStop(0, fx === 'prism' ? '#c8a2ff' : '#fff2d6'); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  else if (fx === 'leak') { ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.35 * (0.6 + 0.4 * Math.sin(lt * 2.1)); const g = ctx.createLinearGradient(0, 0, W, H * 0.6); g.addColorStop(0, '#ff8a3c'); g.addColorStop(0.45, 'rgba(255,80,60,0)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  else if (fx === 'vignette' || fx === 'vhs' || fx === 'grain' || fx === 'dust') { const g = ctx.createRadialGradient(W / 2, H / 2, u * 0.35, W / 2, H / 2, Math.max(W, H) * 0.75); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.5)'); ctx.fillStyle = g; ctx.fillRect(0, 0, W, H); }
  else if (fx === 'rgb' || fx === 'glitch') { const a = Math.max(0, 1 - ph * 4); if (a > 0) { ctx.globalCompositeOperation = 'screen'; ctx.globalAlpha = 0.18 * a; ctx.fillStyle = '#ff0040'; ctx.fillRect(u * 0.012, 0, W, H); ctx.fillStyle = '#00e5ff'; ctx.fillRect(-u * 0.012, 0, W, H); } }
  else if (fx === 'date' && it?.time) { const d = new Date(it.time), p2 = n => String(n).padStart(2, '0'); ctx.font = `700 ${u * 0.045}px ui-monospace,Menlo,Consolas,monospace`; ctx.fillStyle = '#ffb347'; ctx.shadowColor = 'rgba(255,120,0,.8)'; ctx.shadowBlur = u * 0.01; ctx.textAlign = 'right'; ctx.fillText(`'${p2(d.getUTCFullYear() % 100)} ${p2(d.getUTCMonth() + 1)} ${p2(d.getUTCDate())}`, W * 0.92, H * 0.1); ctx.textAlign = 'start'; ctx.shadowBlur = 0; }
  ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
}
