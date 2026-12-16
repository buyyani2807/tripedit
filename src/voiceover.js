/* ---------- voice-over: the creator talks over the trip reel while it plays; the music dips under the voice ----------
   Recorded on this device with the phone's own echo and noise suppression, kept with the trip (DB 'blobs', key
   <trip>:vo:<id>, so Back up / Restore carry it) and never uploaded. Each version of the reel has its own voice-over,
   because the timing belongs to that cut. Where the voice speaks is measured once after recording (50 ms loudness
   frames) and ReelPlayer dips the music and clip sound there, like sound moments do (sound.js). */
const VO_KEY = (P, vo) => `${P.id}:vo:${vo.id}`;
const voOf = P => { const v = P?.reel?.vo; return v && v.id ? v : null; };
/* stretches where someone speaks, [[from, to], ...] in seconds */
function voRegions(pcm, sr = 16000) {
  const hop = Math.round(sr * 0.05), n = Math.floor(pcm.length / hop), db = new Float32Array(n);
  for (let f = 0; f < n; f++) { let e = 0; for (let i = f * hop; i < (f + 1) * hop; i++) e += pcm[i] * pcm[i]; db[f] = 10 * Math.log10(e / hop + 1e-10); }
  const srt = [...db].sort((a, b) => a - b), floor = srt[Math.floor(srt.length * 0.15)] ?? -80, peak = srt[Math.floor(srt.length * 0.98)] ?? -80;
  const thr = Math.max(-50, floor + Math.max(8, (peak - floor) * 0.3)), out = [];
  let s = -1, gap = 0;
  for (let f = 0; f <= n; f++) {
    const on = f < n && db[f] > thr;
    if (on) { if (s < 0) s = f; gap = 0; } else if (s >= 0 && (++gap * 0.05 > 0.45 || f === n)) { const a = s * 0.05, b = (f - gap + 1) * 0.05; if (b - a >= 0.2) out.push([Math.max(0, +(a - 0.12).toFixed(2)), +(b + 0.2).toFixed(2)]); s = -1; gap = 0; }
  }
  return out;
}
async function voBuffer(P, vo, ac) {
  const b = await DB.get('blobs', VO_KEY(P, vo)); if (!b) return null;
  return ac.decodeAudioData(await b.arrayBuffer());
}
/* wires the voice-over into a playing reel: voice to the output, a gain on everything else that dips while it speaks */
function voWire(pl, buf, vo, t0) {
  const ac = pl.ac, st = pl.P.settings, src = ac.createBufferSource(), g = ac.createGain();
  src.buffer = buf; g.gain.value = st.voVol ?? 1; voiceChain(ac, src, true).connect(g); g.connect(pl.out);
  const duck = st.voDuck ?? 0.2, bus = pl.bus.gain;
  for (const [a, b] of vo.r || []) { if (a >= pl.total) break; bus.setTargetAtTime(duck, t0 + Math.max(0, a - 0.1), 0.06); bus.setTargetAtTime(1, t0 + Math.min(pl.total, b), 0.3); }
  src.start(t0); pl.vo = src;
}

/* ---------- the panel on the review screen ---------- */
function voHTML(P) {
  if (!P.reel?.segs?.length) return '';
  const vo = voOf(P), st = P.settings, R = S.voRec;
  if (R) return `<div class="card vo" id="voCard"><h3>🎙 Recording voice-over</h3><p class="small"><b id="voTime">${R.count ? `Starting in ${R.count}…` : 'Talk now. The reel is playing without sound.'}</b></p><div class="row"><button class="btn primary" data-act="voStop">Stop and keep</button><button class="btn ghost" data-act="voCancel">Cancel</button></div></div>`;
  const fmt = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
  return `<details class="dirmore vo" id="voCard" ${vo ? 'open' : ''}><summary class="small"><b>🎙 Voice-over</b> <span class="muted">· ${vo ? `${fmt(vo.d)} recorded for this version` : 'tell the story in your own voice'}</span></summary>
    <div class="ftdir">${vo ? `<label class="sw"><input type="checkbox" data-chg="voOn" ${vo.on !== false ? 'checked' : ''}> Use my voice-over</label>
      <label class="small muted">Music while you speak <input type="range" min="0" max="0.6" step="0.05" value="${st.voDuck ?? 0.2}" data-chg="voDuck" aria-label="Music level while you speak"></label>
      <label class="small muted">Voice volume <input type="range" min="0.4" max="2" step="0.1" value="${st.voVol ?? 1}" data-chg="voVol" aria-label="Voice volume"></label>
      <div class="row"><button class="btn sm" data-act="voRec">Record again</button><button class="btn sm ghost" data-act="voDel">Delete voice-over</button></div>`
      : `<p class="small muted">Tap record: after a 3-second countdown the reel plays without sound while you talk. The music dips by itself whenever you speak. Your voice stays on this phone.</p><div class="row"><button class="btn teal" data-act="voRec">Record voice-over</button></div>`}
      <p class="small muted">Each version of the reel keeps its own voice-over. Headphones with a mic give the clearest sound.</p></div></details>`;
}
const voPaint = () => { const el = $('#voCard'); if (el) el.outerHTML = voHTML(S.project); };
A.voOn = (d, el) => { const vo = voOf(S.project); if (!vo) return; vo.on = el.checked; dropRendered(); saveProject(); };
A.voDuck = (d, el) => { S.project.settings.voDuck = +el.value; dropRendered(); saveProject(); };
A.voVol = (d, el) => { S.project.settings.voVol = +el.value; dropRendered(); saveProject(); };
A.voDel = async () => {
  const P = S.project, vo = voOf(P); if (!vo) return;
  if (!(await confirmDlg('Delete the voice-over?', 'The recording for this version is removed from this phone.', 'Delete'))) return;
  await DB.del('blobs', VO_KEY(P, vo)).catch(() => { }); delete P.reel.vo; dropRendered(); saveProject(); refreshKeep(); toast('Voice-over deleted');
};
A.voRec = async () => {
  const P = S.project; if (!P?.reel?.segs.length || S.voRec) return; stopPreview(); sndStop();
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('This browser can’t record sound. Try Chrome or Safari on your phone.');
  let mic; try { mic = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) { return toast(e?.name === 'NotAllowedError' ? 'Allow the microphone for TripEdit to record a voice-over.' : 'The microphone couldn’t be opened.', 5000); }
  const R = S.voRec = { mic, count: 3, chunks: [] }; voPaint(); $('#pv')?.scrollIntoView({ block: 'center', behavior: 'smooth' });
  for (; R.count > 0; R.count--) { voPaint(); await sleep(1000); if (S.voRec !== R) return mic.getTracks().forEach(t => t.stop()); }
  voPaint();
  const mime = ['audio/mp4', 'audio/webm;codecs=opus', 'audio/webm'].find(m => MediaRecorder.isTypeSupported(m)) || '';
  const rec = R.rec = makeRecorder(mic, mime, { audioBitsPerSecond: 96e3 }); rec.ondataavailable = e => e.data.size && R.chunks.push(e.data);
  // the picture runs in real time, never waiting for a slow shot, so the voice stays in step with it
  const pl = R.pl = S.player = new ReelPlayer($('#pv'), P, { ty: fmtOf(S.fmt).ty, silent: true, noWait: true });
  R.t0 = performance.now(); rec.start(250);
  pl.play({ onTick: p => { const el = $('#voTime'); if (el) el.textContent = `Recording · ${Math.round(p * pl.total)} of ${Math.round(pl.total)} s`; } }).then(() => voFinish(R, true), e => { toast('Preview failed: ' + e.message); voFinish(R, false); });
};
A.voStop = () => { const R = S.voRec; if (R?.pl) { R.pl.stop(); voFinish(R, true); } };
A.voCancel = () => { const R = S.voRec; if (!R) return; R.pl?.stop(); voFinish(R, false); };
async function voFinish(R, keep) {
  if (R.done) return; R.done = true; if (S.player === R.pl) S.player = null;
  if (R.rec && R.rec.state !== 'inactive') await new Promise(res => { R.rec.onstop = res; R.rec.stop(); });
  R.mic.getTracks().forEach(t => t.stop()); S.voRec = null;
  const P = S.project, blob = new Blob(R.chunks, { type: R.rec?.mimeType || 'audio/webm' });
  if (!keep || !R.rec || blob.size < 1000 || !P?.reel) { voPaint(); return keep && R.rec ? toast('Nothing was recorded. Check the microphone and try again.') : null; }
  try {
    const pcm = await vDecodePcm(blob), old = voOf(P), vo = { id: Date.now().toString(36), d: Math.round(pcm.length / 16000 * 10) / 10, r: voRegions(pcm), on: true };
    await DB.put('blobs', VO_KEY(P, vo), blob); if (old) DB.del('blobs', VO_KEY(P, old)).catch(() => { });
    P.reel.vo = vo; dropRendered(); saveProject(); refreshKeep();
    toast(vo.r.length ? 'Voice-over saved · tap Play preview to hear it with the music' : 'Saved, but it sounds very quiet. Record again closer to the mic if you can.', 5000);
  } catch (e) { toast('The recording couldn’t be read: ' + e.message); voPaint(); }
}
/* the trip map intro switch (tripmap.js loads before the action table exists) */
A.mapIntro = (d, el) => { const P = S.project; P.settings.mapIntro = el.checked; dropRendered(); saveProject(); refreshKeep(); };
Object.assign(window.TripEdit, { mapRoute, mapIntroOn, mapDur, ReelPlayer, remakeReel, tplTripCut, voRegions }); // handy for testing
