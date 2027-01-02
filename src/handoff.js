/* ---------- from one tool to another (Jan 2027): reels, clips and pictures made elsewhere open in the full editors ----------
   - A.reelToEditor: a trip's (or friends' trip's) highlight reel in the Video editor, shot by shot: the same cuts, moves, transitions, filters,
     titles and song, as an edit of its own. The trip's reel stays as it is.
   - openInVideoEditor(files): finished videos (an AI clip, the developing video). openInPhotoEditor (phover.js): pictures. */
const R2V_TR = { cut: 'none', dipw: 'flash' }, R2V_KF = { in: 'in', out: 'out', reveal: 'out', panL: 'left', panR: 'right', punch: 'punch' };
/* the Video editor with nothing in it. An edit that is open is kept in "Your edits"; clips that were only picked are asked about */
async function vFreshEditor() {
  if (V.busy) { toast('Wait a moment, the Video editor is still working on something.'); return false; }
  if (V.plan) { await vdSave(); vdLeave(); }
  else if (V.clips.length && !await new Promise(r => { const d = dialog(`<h3>Replace the clips you picked?</h3><p>${plural(V.clips.length, 'clip')} waiting in the studio will be taken out. Your library isn’t touched.</p><div class="row"><button class="btn primary" id="hoY">Replace</button><button class="btn" id="hoN">Cancel</button></div>`); $('#hoY').onclick = () => { d.hidden = true; r(true); }; $('#hoN').onclick = () => { d.hidden = true; r(false); }; })) return false;
  A.vClear(); V.manual = false; vModeSet(true, true); Object.assign(V.opt, { music: 'none', hook: '' }); return true;
}
async function openInVideoEditor(files) { if (!await vFreshEditor()) return; await vAddFiles(files); S.project = null; go('vlog'); await A.vMake(); }
/* one trip photo as the Video editor needs it: with its edits, at a size that is sharp in Full HD with a zoom */
async function r2vPhoto(it, P, strip) {
  const im = await decodeImage(await getSource(it)), c = scaled(im, 2400); im.close?.(); await prepEdit(it); editPipeline(c, it, P, { opaque: true, strip }); const b = await toBlob(c, 'image/jpeg', 0.92); freeCanvas(c);
  return new File([b], it.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg', lastModified: it.time || Date.now() });
}
A.reelToEditor = async () => {
  const P = S.project, R = P?.reel; if (!R?.segs?.length) return toast('Make the reel first'); if (S.player) { S.player.stop(); S.player = null; }
  const ids = [...new Set(R.segs.map(s => s.id))].filter(id => itemById(id)), pw = needsPaywall(ids); let strip = false; if (pw.length) { const ch = await paywall(pw); if (!ch) return; strip = ch === 'strip'; }
  if (!await vFreshEditor() || S.project !== P) return; V.busy = true; const d = dialog(`<h3>Opening your reel in the Video editor</h3><p class="small muted" id="hoP">Getting your photos and clips ready…</p><div class="bar"><span id="hoB" style="width:0%"></span></div>`), made = [];
  try {
    const st = P.settings, F = fmtOf(S.fmt), wide = F.w > F.h, by = new Map(), lost = []; let n = 0; const tick = k => { const b = $('#hoB'); if (b) b.style.width = Math.round(k * 100) + '%'; };
    const tl = new ReelPlayer(canvasOf(F.w / 40, F.h / 40), P, { noMap: true }).tl; // the shots with their real lengths, on the beat
    for (const id of ids) {
      const it = itemById(id), vid = it.type === 'video'; const f = vid ? await getBlob(it) : await r2vPhoto(it, P, strip).catch(e => { console.warn(e); return null; }); tick(++n / ids.length * 0.6); if (!f) { lost.push(it.name); continue; }
      const c = { id: uid(), file: f instanceof File ? f : new File([f], it.name, { type: f.type }), name: it.name, kind: vid ? 'video' : 'photo', time: it.time || Date.now(), dated: true, status: 'new', role: 'broll' }; c.url = URL.createObjectURL(c.file); made.push(c); by.set(id, c);
    }
    n = 0; const lab = $('#hoP'); if (lab) lab.textContent = 'Reading them for the timeline…'; await vAnalyzeMany(made, () => tick(0.6 + ++n / made.length * 0.4)); for (const c of made) c.time = c.time || 0;
    const own = st.sound === 'clip' || st.sound === 'mix', segs = [], layers = []; let t = 0;
    for (const s of tl) {
      const c = by.get(s.id), it = itemById(s.id); if (!c || c.status !== 'done') continue; const vid = c.kind === 'video', at = vid ? Math.min(s.in || 0, Math.max(0, c.dur - 0.2)) : 0, dur = vid ? Math.min(s.dur, c.dur - at) : s.dur; if (!(dur > 0.05)) continue;
      const tr = R2V_TR[s.tr || 'fade'] || s.tr || 'fade', g = { kind: 'roll', clip: c.id, in: at, dur, still: !vid, sp: 1, start: t, vol: !vid ? 0 : own ? 1 : s.snd ? st.momVol ?? 1 : 0, crop: { fx: it.crop?.fx ?? it.m?.fx ?? 0.5, fy: it.crop?.fy ?? it.m?.fy ?? 0.5 } };
      if (segs.length && VTR[tr] && tr !== 'none') g.tr = tr; if (!vid && R2V_KF[s.mv]) g.kf = R2V_KF[s.mv]; const look = s.look || R.look; if (look && VFILT[look]) g.look = look; if (s.fx && VFX[s.fx]) g.fx = s.fx;
      if (st.titles) { const first = s.k === (R.titleAt ?? 0), cap = first ? null : s.cap ? capText(P, s.cap) : null, tx = first ? R.hook || P.title : cap?.t || segCapText(P, s, s.k); if (tx) { const sub = first ? (R.hook ? '' : tripRange(P)) : cap?.s || '', y = wide ? 0.78 : 0.7;
        for (const [text, yy, size] of [[tx, y, first ? 1 : 0.8], [sub, y + (wide ? 0.12 : 0.075), 0.55]]) if (text) layers.push({ id: 'L' + uid(), kind: 'text', text, style: 'shadow', font: 'sans', color: '#ffffff', x: 0.5, y: yy, size, rot: 0, anim: 'fade', t0: t, t1: t + Math.min(first ? 2.8 : 2.4, dur) }); } }
      segs.push(g); t += dur;
    }
    if (!segs.length) throw new Error('None of its photos and clips could be opened');
    V.clips = made.filter(c => c.status === 'done'); V.layers = layers; V.opt.preset = wide ? 'youtube' : 'reels'; V.opt.fit = false;
    if (st.sound === 'music' || st.sound === 'mix') { const b = st.style === 'own' && await DB.get('blobs', P.id + ':song').catch(() => null);
      if (b) { try { await vLoadSong(b instanceof File ? b : new File([b], st.songName || 'Song', { type: b.type })); V.music.name = st.songName || 'Song'; if (st.songLib) V.music.lib = st.songLib; V.opt.music = 'own'; V.opt.songAt = st.songAt || 0; } catch (e) { lost.push('the song'); } } else V.opt.music = STYLES[st.style] ? st.style : 'sunny'; }
    V.plan = vFlatten({ segs, notes: [], raw: t, montage: false, plain: true, ...vBeatGrid(), max: 0, story: null, tpl: '' }); V.cap = vCaptionTrack(V.plan); vCutsSync(); Object.assign(V, { manual: true, hist: [], fut: [], sel: -1, lsel: null, tool: null, bar: null, tlT: 0, out: null, ed: true }); made.length = 0;
    d.hidden = true; V.busy = false; vSaveOpt(); S.project = null; go('vlog'); const left = mapIntroOn(P) || splitOf(P) ? ' The map isn’t part of it.' : '', vo = voOf(P) ? ' Your voice-over isn’t part of it.' : '';
    toast(lost.length ? `Opened. ${plural(lost.length, 'item')} couldn’t be brought along.` : `Here is your reel, ready to change. The trip’s own reel stays as it was.${left}${vo}`, 6000);
  } catch (e) { console.warn(e); made.forEach(c => URL.revokeObjectURL(c.url)); A.vClear(); d.hidden = true; toast('Couldn’t open the reel in the Video editor: ' + e.message, 5000); } finally { V.busy = false; }
};
A.avtEdit = async d => { const f = await avtFile(d.id); if (f) openInPhotoEditor(f, f.name); };
A.aivEdit = async d => { const f = await aivFile(d.id); if (f) openInVideoEditor([f]); };
