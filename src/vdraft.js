/* ---------- unfinished video edits (Video editor and Reel Studio) are kept on the phone ----------
   Once a video is open in the editor, a copy of the edit and of the clips it uses is saved on this device: within two seconds
   of a change, and when the page goes to the background. Closing or reloading the page no longer loses it: Home and
   the empty Studio list it under "Unfinished videos" with Continue and Delete.
   IndexedDB 'blobs': vdraft:<id> = the edit (cuts, text, stickers, settings, what was read from each clip),
   vdf:<id>:c:<clip> / :a:<sound> / :p:<overlay> / :m = the files it needs. Discard, "Clear all", deleting the reel and
   starting a new one after it delete the copy; nothing else does, so work is never dropped without being asked. */
const VD = { id: null, key: '', kept: new Set(), saving: null, gone: new Set(), warned: false, pcm: null };
const VD_CLIP = ['id', 'name', 'kind', 'time', 'dated', 'lat', 'lon', 'w', 'h', 'dur', 'thumb', 'm', 'wins', 'role', 'motion', 'exposure', 'blind', 'note', 'speech', 'stab', 'shut', 'useShut', 'reel', 'cam'];
const vdPlan = () => { const { shots, ...p } = V.plan; return p; };
// what a change is measured by: everything the creator can edit, without the bulky parts read from the clips
const vdKey = () => JSON.stringify([V.opt, V.plan.segs, V.layers, V.audio, V.edits, V.words.size, V.music?.name, V.tripPlace, V.clips.map(c => [c.id, c.role, c.stab?.t1]), PSN.run ? '' : [...V.clips, ...V.pipSrc.values()].map(o => o.psn?.n || 0)]);
function vdMusicFile() { return V.opt.music === 'own' ? V.music?.file : null; }
/* a sound kept as 16-bit samples: half the size of what it is played from */
function vdPack(ab) { return { sr: ab.sampleRate, ch: Array.from({ length: ab.numberOfChannels }, (_, c) => Int16Array.from(ab.getChannelData(c), x => Math.round(clamp(x, -1, 1) * 32767))) }; }
function vdUnpack(o) { const ab = new AudioBuffer({ length: Math.max(1, o.ch[0].length), numberOfChannels: o.ch.length, sampleRate: o.sr }); o.ch.forEach((a, c) => { const d = ab.getChannelData(c); for (let i = 0; i < a.length; i++) d[i] = a[i] / 32767; }); return ab; }
/* saves the open edit if it changed; one save at a time */
function vdSave() {
  if (VD.saving) return VD.saving;
  if (!V.plan?.segs?.length || !V.clips.length || !DB.ok) return Promise.resolve();
  const key = vdKey(); if (key === VD.key) return Promise.resolve();
  return VD.saving = vdWrite(key).then(() => { VD.warned = false; }, e => {
    console.warn('edit not saved', e); if (!VD.warned) { VD.warned = true; toast(/quota|full/i.test((e.name || '') + e.message) ? 'Your phone is short of space, so this edit can’t be kept if you close the page. Export it before you leave.' : 'This edit couldn’t be saved on the phone yet. Keep the page open.', 5000); }
  }).finally(() => { VD.saving = null; });
}
async function vdWrite(key) {
  const fresh = !VD.id, id = VD.id = VD.id || uid(), kept = VD.kept, base = 'vdf:' + id + ':', clips = V.clips.filter(c => c.status === 'done');
  // the edit as it is at this moment; the files can take a while to copy
  const st = { ...JSON.parse(JSON.stringify({ v: 1, id, t: Date.now(), plain: vIsPlain(), total: V.plan.total, tlT: V.tlT || 0, manual: !!V.manual, opt: V.opt, plan: vdPlan(), layers: V.layers, audio: V.audio, edits: V.edits, words: [...V.words], subs: [...V.subs], tripPlace: V.tripPlace || '', tplHook: V.tplHook, luts: vLutsUsed() })),
    clips: clips.map(c => Object.fromEntries(VD_CLIP.map(k => [k, c[k]]).concat([['snd', !!c.pcm]]))), pips: [...V.pipSrc].filter(([k]) => V.layers.some(L => L.src === k) || V.plan.segs.some(s => s.cbp === k)).map(([k, m]) => [k, { kind: m.kind, dur: m.dur }]),
    music: vdMusicFile() ? { name: V.music.name, lib: V.music.lib || null, file: V.music.file.name } : null };
  const files = clips.map(c => ['c:' + c.id, c.file]);
  for (const a of V.audio) { const b = V.abuf.get(a.id); if (b) files.push(['a:' + a.id, b]); }
  for (const [k] of st.pips) { const f = V.pipSrc.get(k).file; if (f) files.push(['p:' + k, f]); }
  // who is in the clips (vperson.js); saved again when more of a clip has been looked at
  for (const [k, o] of [...clips.map(c => ['k:' + c.id, c]), ...st.pips.map(([k]) => ['q:' + k, V.pipSrc.get(k)])]) if (o.psn?.n && !PSN.run) { if (o.psn.saved !== o.psn.n) kept.delete(k); files.push([k, psnBlob(o.psn)]); o.psn.saved = o.psn.n; }
  if (vdMusicFile()) files.push(['m:' + st.music.name, V.music.file]);
  if (fresh) requestPersist();
  for (const [k, f] of files) {
    if (kept.has(k)) continue; if (VD.gone.has(id)) break;
    await DB.put('blobs', base + k, f instanceof Blob ? f : vdPack(f)); kept.add(k);
  }
  st.bytes = files.reduce((n, [, f]) => n + (f.size || (f.length || 0) * (f.numberOfChannels || 1) * 2), 0);
  if (!VD.gone.has(id)) await DB.put('blobs', 'vdraft:' + id, st);
  if (VD.gone.has(id)) return vdErase(id); // thrown away while it was being saved
  if (VD.id === id) VD.key = key;
  camUsed(clips.map(c => c.cam)); // takes from the camera (camera.js) are safe in this edit now
  for (const k of [...kept]) if (k[0] === 'c' && !clips.some(c => 'c:' + c.id === k)) { DB.del('blobs', base + 'k' + k.slice(1)).catch(() => { }); kept.delete(k); DB.del('blobs', base + k).catch(() => { }); } // clips taken out of the edit
}
async function vdErase(id) { VD.gone.add(id); await DB.del('blobs', 'vdraft:' + id).catch(() => { }); await DB.delPrefix('blobs', 'vdf:' + id + ':').catch(() => { }); }
// the Studio moves on to something else and the saved edit stays / the open edit was thrown away on purpose
function vdLeave() { VD.id = null; VD.key = ''; VD.kept = new Set(); }
function vdForget() { const id = VD.id; vdLeave(); if (id) vdErase(id); }
const vdDue = () => V.plan && (VD.id || S.view === 'vlog') && !V.busy && !V.recording;
setInterval(() => { if (vdDue()) vdSave(); }, 1500);
document.addEventListener('visibilitychange', () => { if (document.hidden && vdDue()) vdSave(); });
addEventListener('pagehide', () => { if (vdDue()) vdSave(); });

async function vdList() { try { return (await DB.entries('blobs', 'vdraft:')).map(e => e[1]).filter(d => d?.clips?.length && !VD.gone.has(d.id)).sort((a, b) => b.t - a.t); } catch (e) { return []; } }
const vdWhen = t => new Date(t).toLocaleString(undefined, { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
function vdHTML(list) {
  if (!list.length) return '';
  return `<div class="vdl"><h2>Unfinished videos</h2>${list.map(d => { const c = d.clips.find(c => c.id === d.plan.segs[0]?.clip) || d.clips[0]; return `<div class="vdr">${c.thumb ? `<img src="${c.thumb}" alt="">` : '<i></i>'}
    <div class="vdm"><b>${d.plain ? 'Video edit' : 'Reel'}</b> <span class="small muted" data-noi18n>· ${fmtDur(d.total)}</span><br><span class="small muted" data-noi18n>${esc(vdWhen(d.t))}${d.bytes ? ' · ' + fmtSize(d.bytes) : ''}</span></div>
    <button class="btn sm primary" data-act="vdOpen" data-id="${d.id}">Continue</button><button class="btn sm ghost" data-act="vdDel" data-id="${d.id}" aria-label="Delete this unfinished video">${ico('trash', 16)}</button></div>`; }).join('')}</div>`;
}
/* fills the list on Home and in the Studio before any clip is picked */
async function vdPaint() {
  const el = $('#vdrafts'); if (!el) return; if (S.view === 'vlog' && V.clips.length) { el.hidden = true; return; } const list = await vdList(); if (!el.isConnected) return;
  el.innerHTML = vdHTML(list.filter(d => d.id !== VD.id || !V.plan)); el.hidden = !el.innerHTML;
}
A.vdDel = async d => {
  const own = (await DB.get('blobs', 'vdraft:' + d.id).catch(() => null))?.clips?.some(c => c.cam);
  if (!await confirmDlg('Delete this unfinished video?', own ? 'Its cuts, text and stickers are removed, and so are the takes you recorded in TripEdit, unless you saved them to your phone.' : 'Its cuts, text, stickers and the copies of its clips in TripEdit are removed. Videos in your photo library stay.', 'Delete')) return;
  if (VD.id === d.id) vdLeave(); await vdErase(d.id); vdPaint(); toast('Deleted');
};
A.vdOpen = async d => {
  if (V.busy) return toast('Wait a moment, it’s still working on this.');
  if (VD.id === d.id && V.plan) { V.ed = true; S.project = null; return go('vlog'); } // still open: just go back to it
  V.busy = true; toast('Opening your edit…', 20000); const clips = [], pips = [], abuf = [];
  try {
    if (V.plan) await vdSave(); // the edit that is open now is kept first
    const st = await DB.get('blobs', 'vdraft:' + d.id); if (!st) throw new Error('It’s no longer on this phone');
    const file = k => DB.get('blobs', 'vdf:' + d.id + ':' + k), kept = new Set(), lost = [];
    for (const m of st.clips) {
      const f = await file('c:' + m.id); if (!f) throw new Error(`“${m.name}” is missing`);
      const { snd, ...c } = m; Object.assign(c, { file: f, url: URL.createObjectURL(f), status: 'done', _snd: snd }); clips.push(c);
      if (c.kind === 'photo') { const im = await decodeImage(f); c.still = await vStillOf(im); im.close?.(); }
      const pk = await file('k:' + m.id).catch(() => null); if (pk) { c.psn = await psnLoad(pk).catch(() => null); kept.add('k:' + m.id); }
      kept.add('c:' + m.id);
    }
    for (const a of st.audio) { const o = await file('a:' + a.id).catch(() => null); if (o) { abuf.push([a.id, vdUnpack(o)]); kept.add('a:' + a.id); } else lost.push(a.name); }
    for (const [k, m] of st.pips) { const f = await file('p:' + k).catch(() => null); if (!f) { lost.push('overlay'); continue; } const p = { ...m, file: f, url: URL.createObjectURL(f) }; if (m.kind === 'photo') { p.img = new Image(); p.img.src = p.url; await p.img.decode(); } const pk = await file('q:' + k).catch(() => null); if (pk) { p.psn = await psnLoad(pk).catch(() => null); kept.add('q:' + k); } pips.push([k, p]); kept.add('p:' + k); }
    const song = st.music && await file('m:' + st.music.name).catch(() => null);
    A.vClear(); // empties the Studio; the edit that was open stays saved
    vLutsKeep(st.luts); Object.assign(V, { clips, layers: st.layers, audio: st.audio.filter(a => abuf.some(b => b[0] === a.id)), edits: st.edits || {}, tripPlace: st.tripPlace, tplHook: st.tplHook, opt: { ...vDefaults(), ...st.opt }, words: new Map(st.words), subs: new Map(st.subs), manual: st.manual, hist: [], fut: [], sel: -1, tool: null, bar: null });
    V.abuf = new Map(abuf); for (const [k, p] of pips) V.pipSrc.set(k, p);
    if (V.opt.music === 'own') {
      try { await vLoadSong(song instanceof File ? song : new File([song], st.music.file, { type: song.type })); V.music.name = st.music.name; if (st.music.lib) V.music.lib = st.music.lib; kept.add('m:' + st.music.name); }
      catch (e) { V.opt.music = 'none'; lost.push('song'); }
    }
    V.plan = vFlatten(st.plan); V.cap = vCaptionTrack(V.plan); vCutsSync(); V.tlT = clamp(st.tlT, 0, Math.max(0, V.plan.total - 0.01)); V.ed = true;
    Object.assign(VD, { id: d.id, kept, key: vdKey() }); vSaveOpt(); vdSound(); S.project = null; go('vlog');
    toast(lost.length ? 'Opened, but a sound, song or overlay couldn’t be brought back.' : 'Your edit is back where you left it.', lost.length ? 5000 : 2600);
  } catch (e) { clips.forEach(c => V.clips.includes(c) || URL.revokeObjectURL(c.url)); console.warn(e); toast('Couldn’t open that edit: ' + e.message, 5000); }
  finally { V.busy = false; }
};
/* the clips' speech track (for new captions and new auto-edits) isn't saved, as it is quick to read again; vMake waits for it */
function vdSound() {
  const list = V.clips.filter(c => c._snd); if (!list.length) return;
  const p = VD.pcm = (async () => { for (const c of list) if (V.clips.includes(c) && !c.pcm) c.pcm = await vDecodePcm(c.file).catch(() => null); })().finally(() => { if (VD.pcm === p) VD.pcm = null; });
}
