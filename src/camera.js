/* ---------- Camera with a teleprompter ----------
   Record yourself inside TripEdit while your script scrolls next to the lens, in as many takes as you like, then open the
   takes in the Video editor (or add them to Reel Studio). Nothing is uploaded.
   - The camera is always asked for a landscape 1920x1080 picture: an iPhone then turns it to match how the phone is held.
     Asking for a portrait size gives sideways files from the front camera (WebKit bug 323550).
   - The camera stream goes straight into MediaRecorder, never through a canvas (Safari froze canvas recordings at 10 s).
   - The front camera's preview is mirrored like a mirror; the recording isn't, so signs and T-shirts read the right way.
   - Each take is saved on the phone (DB 'blobs', camtake:<id>) until an edit that uses it has been saved, so a closed page
     loses nothing. Used takes are cleared the next time the page loads, not at once: on iPhones a file read from the
     database may stop being readable when its record goes. */
const CAM = { open: false, run: 0, stream: null, face: 'user', takes: [], rec: null, count: 0, cd: 3, pos: 0, play: false, raf: 0, loaded: false, torch: false };
const CAM_MAX = IOS ? 180 : 600; // seconds per take: the whole file sits in memory while it is saved
const CAM_TXT = (() => { const d = { text: '', wpm: 130, size: 28 }; try { return { ...d, ...JSON.parse(localStorage.getItem('tripedit:script') || '{}') }; } catch (e) { return d; } })();
const camTxtSave = () => { try { localStorage.setItem('tripedit:script', JSON.stringify(CAM_TXT)); } catch (e) { } };
const camWords = () => (CAM_TXT.text.match(/\S+/g) || []).length;
const camEst = () => fmtDur(camWords() / CAM_TXT.wpm * 60);

/* ----- takes kept on the phone ----- */
const camUsedList = () => { try { return JSON.parse(localStorage.getItem('tripedit:camused') || '[]'); } catch (e) { return []; } };
function camUsed(ids) { ids = ids.filter(Boolean); if (!ids.length) return; try { localStorage.setItem('tripedit:camused', JSON.stringify([...new Set([...camUsedList(), ...ids])])); } catch (e) { } CAM.takes = CAM.takes.filter(t => !ids.includes(t.id)); }
// cleared at the start of a visit, before any take is read
const camPurge = (async () => { const l = camUsedList(); for (const id of l) await DB.del('blobs', 'camtake:' + id); if (l.length) try { localStorage.setItem('tripedit:camused', JSON.stringify(camUsedList().filter(x => !l.includes(x)))); } catch (e) { } })().catch(() => { });
async function camLoad() {
  if (CAM.loaded) return; CAM.loaded = true; await camPurge; const used = camUsedList();
  try { const l = (await DB.entries('blobs', 'camtake:')).map(e => e[1]).filter(t => t?.file && !used.includes(t.id) && !CAM.takes.some(x => x.id === t.id)); CAM.takes = [...l, ...CAM.takes].sort((a, b) => a.t - b.t); }
  catch (e) { CAM.loaded = false; console.warn('takes not read', e); }
}
// takes that aren't in the open edit already
const camFree = () => CAM.takes.filter(t => !V.clips.some(c => c.cam === t.id));

/* ----- opening and closing ----- */
const camBtn = (cls = 'btn') => `<button class="${cls}" data-act="camOpen">${ico('cam', cls === 'vpadd' ? 24 : 20)}<span>Record with teleprompter</span></button>`;
A.camOpen = async () => {
  if (CAM.open) return; if (V.busy) return toast('Wait a moment, it’s still working on this.');
  if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) return toast('This browser can’t use the camera. Open mytripedit.com in Safari or Chrome.', 5000);
  if (V.player) { V.player.stop(); V.player = null; vPlayIcon(false); }
  closeSheet(); CAM.open = true; CAM.from = S.view; CAM.awake = keepAwake(); CAM.pos = 0; CAM.play = false;
  let el = $('#cam'); if (!el) { el = document.createElement('div'); el.id = 'cam'; el.className = 'cam'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Camera'); document.body.appendChild(el); }
  el.innerHTML = `<div class="camst"><video id="camv" playsinline muted autoplay></video><div class="cammsg" id="camMsg" role="status"></div><div class="camcd" id="camCd" aria-live="assertive" data-noi18n></div>
      <div class="camtop"><button class="camb" data-act="camClose" aria-label="Close the camera">${VEI.x}</button><span class="camt" id="camT" data-noi18n>0:00</span>
        <span class="camr"><button class="camb" id="camTorch" data-act="camTorch" aria-label="Light" aria-pressed="false" hidden>${ico('torch')}</button><button class="camb" data-act="camCd" id="camCdB" aria-label="Countdown before recording"></button><button class="camb" id="camFlip" data-act="camFlip" aria-label="Switch camera">${ico('flip')}</button></span></div>
      <div class="tp" id="tp"></div></div>
    <div class="cambar"><div class="camtk" id="camTk"></div>
      <div class="camgo"><button class="camsc" data-act="camScript">${ico('script')}<span>Script</span></button><button class="camrec" id="camRec" data-act="camRec" aria-label="Record"><i></i></button><button class="camuse btn primary" id="camUse" data-act="camUse"></button></div></div>
    <div class="camsh" id="camSh" hidden></div>`;
  el.hidden = false; document.documentElement.classList.add('qk-on', 'cam-on');
  if (!history.state?.cam) history.pushState({ ...(history.state || {}), cam: 1 }, '', location.href); // phone Back closes the camera
  camPaint(); tpPaint(); camLoad().then(() => { if (CAM.open) camPaint(); }); await camStart();
};
function camStop() { const s = CAM.stream; CAM.stream = null; CAM.torch = false; s?.getTracks().forEach(t => { t.onended = null; t.stop(); }); const v = $('#camv'); if (v) v.srcObject = null; }
const camMsg = h => { const m = $('#camMsg'); if (m) m.innerHTML = h; };
async function camStart() {
  const run = ++CAM.run; camStop(); camMsg('<span class="qk-spin" aria-hidden="true"></span>'); camPaint();
  const video = { facingMode: CAM.face, width: { ideal: 1920 }, height: { ideal: 1080 }, frameRate: { ideal: 30 } }; // landscape on purpose, see the top of this file
  let s; try { s = await navigator.mediaDevices.getUserMedia({ video, audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true } }); }
  catch (e) {
    if (run !== CAM.run || !CAM.open) return; console.warn('camera', e);
    const t = /NotAllowed|Security/.test(e?.name) ? 'TripEdit needs your camera and microphone. Allow both for this site in your browser’s settings, then try again.' : /NotFound|Overconstrained/.test(e?.name) ? 'No camera and microphone were found on this device.' : 'The camera couldn’t be opened. Close other apps that use it, then try again.';
    return camMsg(`<p>${t}</p><button class="btn" data-act="camRetry">Try again</button>`);
  }
  if (run !== CAM.run || !CAM.open) return s.getTracks().forEach(t => t.stop()); // closed or switched while it was opening
  CAM.stream = s; const tr = s.getVideoTracks()[0], v = $('#camv'), real = tr.getSettings?.().facingMode;
  v.classList.toggle('mir', (real || CAM.face) === 'user'); v.muted = true; v.srcObject = s;
  for (const t of s.getTracks()) t.onended = () => { if (CAM.stream !== s) return; camEnd(); camStop(); camMsg('<p>Another app took the camera.</p><button class="btn" data-act="camRetry">Try again</button>'); camPaint(); };
  await v.play().catch(() => { });
  if (!v.videoWidth) await once(v, 'loadedmetadata', 8000).catch(() => { });
  if (run !== CAM.run) return; camMsg(''); let caps = {}; try { caps = tr.getCapabilities?.() || {}; } catch (e) { }
  const to = $('#camTorch'); if (to) { to.hidden = !caps.torch; to.setAttribute('aria-pressed', 'false'); }
  navigator.mediaDevices.enumerateDevices?.().then(l => { const f = $('#camFlip'); if (f) f.hidden = l.filter(d => d.kind === 'videoinput').length < 2; }).catch(() => { });
  camPaint();
}
A.camRetry = () => camStart();
A.camFlip = () => { if (CAM.rec || CAM.count) return; CAM.face = CAM.face === 'user' ? 'environment' : 'user'; camStart(); };
A.camCd = () => { if (CAM.rec || CAM.count) return; CAM.cd = { 3: 10, 10: 0, 0: 3 }[CAM.cd]; camPaint(); };
A.camTorch = async (d, el) => { const t = CAM.stream?.getVideoTracks()[0]; if (!t) return; try { await t.applyConstraints({ advanced: [{ torch: !CAM.torch }] }); CAM.torch = !CAM.torch; el.setAttribute('aria-pressed', CAM.torch); } catch (e) { toast('The light couldn’t be turned on.'); } };
A.camClose = () => camClose();
/* closes the camera; a take being recorded is kept. Resolves once the history entry is gone too, so the next screen can open. */
async function camClose(fromBack, quiet) {
  if (!CAM.open) return; CAM.open = false; CAM.run++; CAM.count = 0; const saving = camEnd(); tpStop();
  await saving; camStop(); CAM.awake?.release(); CAM.awake = null; camShow(null);
  const el = $('#cam'); if (el) { el.hidden = true; el.innerHTML = ''; } document.documentElement.classList.remove('qk-on', 'cam-on');
  const n = camFree().length; if (n && !quiet) toast(n > 1 ? `Your ${n} takes are kept. Open the camera again to use them.` : 'Your take is kept. Open the camera again to use it.', 4000);
  if (!fromBack && history.state?.cam) await new Promise(res => { const t = setTimeout(res, 1000); addEventListener('popstate', () => { clearTimeout(t); setTimeout(res, 0); }, { once: true }); history.back(); });
}
addEventListener('popstate', () => { if (CAM.open) camClose(true); });
document.addEventListener('visibilitychange', () => {
  if (!CAM.open) return;
  if (document.hidden) { if (CAM.count) { CAM.count = 0; camPaint(); } camEnd(); } // an iPhone cuts the camera in the background: keep what was filmed
  else if (CAM.stream?.getVideoTracks()[0]?.readyState === 'ended') camStart(); else $('#camv')?.play().catch(() => { });
});

/* ----- recording ----- */
function camPaint() {
  const el = $('#cam'); if (!el || !CAM.open) return; const on = !!CAM.rec || CAM.count > 0, l = camFree();
  el.classList.toggle('rec', on); const r = $('#camRec'); r.classList.toggle('on', on); r.disabled = !CAM.stream || !!CAM.rec?.ending; r.setAttribute('aria-label', on ? 'Stop' : 'Record');
  const c = $('#camCdB'); c.innerHTML = `<b data-noi18n>${CAM.cd}s</b>`; c.setAttribute('aria-pressed', !!CAM.cd);
  $('#camCd').textContent = CAM.count || '';
  $('#camTk').innerHTML = l.map((t, i) => `<button data-act="camPlay" data-id="${t.id}" aria-label="Play take ${i + 1}"${t.thumb ? ` style="background-image:url('${t.thumb}')"` : ''}><b data-noi18n>${fmtDur(t.dur)}</b></button>`).join('');
  const u = $('#camUse'); u.hidden = !l.length; u.innerHTML = `<span>${l.length > 1 ? `Use ${l.length} takes` : 'Use take'}</span>`;
}
A.camRec = async () => {
  if (CAM.rec) return camEnd(); if (CAM.count) { CAM.count = 0; return camPaint(); } if (!CAM.stream) return;
  const run = CAM.run; $('#camSh').hidden = true;
  if (CAM.cd) { CAM.count = CAM.cd; camPaint(); while (CAM.count) { await sleep(1000); if (!CAM.count || run !== CAM.run) return; CAM.count--; if (CAM.count) $('#camCd').textContent = CAM.count; } }
  if (!CAM.stream || run !== CAM.run) return;
  const mime = pickMime(true), v = $('#camv'), chunks = [], R = { pos: CAM.pos, tall: v.videoHeight > v.videoWidth }; let rec;
  try {
    rec = R.rec = makeRecorder(CAM.stream, mime, { videoBitsPerSecond: 8e6, audioBitsPerSecond: 160e3 });
    rec.ondataavailable = e => e.data.size && chunks.push(e.data); R.done = new Promise(res => { rec.onstop = res; }); rec.onerror = e => { console.warn('camera recorder', e.error || e); camEnd(); };
    R.t0 = performance.now(); recStart(rec); // whole file at the end on iPhones
  } catch (e) { console.warn(e); return toast('Recording couldn’t start. Close the camera and open it again.', 5000); }
  CAM.rec = R; R.mime = recType(rec, mime); R.chunks = chunks;
  try { const k = 240 / Math.max(v.videoWidth, v.videoHeight), c = canvasOf(Math.round(v.videoWidth * k), Math.round(v.videoHeight * k)); c.getContext('2d').drawImage(v, 0, 0, c.width, c.height); R.thumb = c.toDataURL('image/jpeg', 0.7); freeCanvas(c); } catch (e) { }
  R.tick = setInterval(() => { const s = (performance.now() - R.t0) / 1000, t = $('#camT'); if (t) t.textContent = fmtDur(s); if (s >= CAM_MAX) { camEnd(); toast(`A take can be up to ${CAM_MAX / 60} minutes. This one is kept; tap record to go on.`, 5000); } }, 250);
  CAM.play = true; camPaint(); tpRoll();
};
/* stops the recording and keeps it as a take */
function camEnd() {
  const R = CAM.rec; if (!R) return Promise.resolve(); if (R.ending) return R.ending;
  CAM.play = false; clearInterval(R.tick); const secs = (performance.now() - R.t0) / 1000;
  R.ending = (async () => {
    try {
      if (R.rec.state !== 'inactive') R.rec.stop(); await Promise.race([R.done, sleep(document.hidden ? 60000 : 15000)]);
      let blob = new Blob(R.chunks, { type: R.mime }); if (blob.size < 4096) { toast('Nothing was recorded. Check the camera and try again.', 4000); return; }
      if (/webm/.test(R.mime)) blob = await webmLength(blob, secs).catch(() => blob);
      const now = Date.now(), t = { id: uid(), t: now, dur: secs, thumb: R.thumb, pos: R.pos }; t.file = new File([blob], `Take ${new Date(now).toTimeString().slice(0, 5).replace(':', '.')}.${/mp4/.test(R.mime) ? 'mp4' : 'webm'}`, { type: R.mime, lastModified: now });
      CAM.takes.push(t); requestPersist();
      await DB.put('blobs', 'camtake:' + t.id, t).catch(e => { console.warn(e); toast('Your phone is short of space, so this take is lost if you close the page. Tap it and save it to your phone.', 6000); });
      if (!DB.ok) toast('This browser can’t keep takes after you close the page. Tap a take to save it to your phone.', 6000);
      camSideways(t.file, R.tall);
    } finally { CAM.rec = null; const el = $('#camT'); if (el) el.textContent = '0:00'; camPaint(); tpUI(); }
  })();
  camPaint(); tpUI(); return R.ending;
}
/* some phones write the front camera lying on its side: say so at the first take, not after the last */
async function camSideways(file, tall) {
  const url = URL.createObjectURL(file); let v;
  try { v = await openVideo(url, 8000); if (v.videoWidth && v.videoWidth !== v.videoHeight && (v.videoHeight > v.videoWidth) !== tall) toast('Your phone saved this take sideways. You can turn it in the editor: tap the clip, Crop, Rotate.', 7000); }
  catch (e) { } finally { shutVideo(v); URL.revokeObjectURL(url); }
}
/* WebM files from a browser's recorder don't say how long they are, and the editor can't work with an endless clip:
   writes the length into the file's Info block (a Duration element, in milliseconds) */
async function webmLength(blob, secs) {
  const b = new Uint8Array(await blob.slice(0, 4096).arrayBuffer()); let i = 0;
  for (; i < b.length - 12; i++) if (b[i] === 0x15 && b[i + 1] === 0x49 && b[i + 2] === 0xA9 && b[i + 3] === 0x66) break;
  if (i >= b.length - 12) return blob;
  const n = Math.clz32(b[i + 4]) - 23, at = i + 4 + n; if (n > 8) return blob; let len = b[i + 4] & (0xFF >> n); for (let k = 1; k < n; k++) len = len * 256 + b[i + 4 + k];
  if (at + len > b.length) return blob; for (let k = at; k < at + len - 2; k++) if (b[k] === 0x44 && b[k + 1] === 0x89 && b[k + 2] === 0x88) return blob; // it has one
  const dur = new Uint8Array(11); dur.set([0x44, 0x89, 0x88]); new DataView(dur.buffer).setFloat64(3, secs * 1000);
  const size = new Uint8Array(8); size[0] = 1; new DataView(size.buffer).setUint32(4, len + 11); // length written in its 8-byte form
  return new Blob([b.slice(0, i + 4), size, b.slice(at, at + len), dur, blob.slice(at + len)], { type: blob.type });
}

/* ----- one take: watch, save, delete ----- */
function camShow(t) {
  const o = $('#camPv'); if (o) { const v = o.querySelector('video'); v.pause(); v.removeAttribute('src'); v.load(); o.remove(); } if (CAM.url) { URL.revokeObjectURL(CAM.url); CAM.url = null; } if (!t) return;
  CAM.url = URL.createObjectURL(t.file);
  $('#cam').insertAdjacentHTML('beforeend', `<div class="campv" id="camPv"><video src="${CAM.url}" controls playsinline autoplay></video><div class="row"><button class="btn sm" data-act="camPvX">Back</button><button class="btn sm" data-act="camSave" data-id="${t.id}">${ico('down', 16)}<span>Save to phone</span></button><button class="btn sm ghost" data-act="camDel" data-id="${t.id}">${ico('trash', 16)}<span>Delete</span></button></div></div>`);
}
const camTake = id => CAM.takes.find(t => t.id === id);
A.camPlay = d => { if (!CAM.rec && !CAM.count) camShow(camTake(d.id)); };
A.camPvX = () => camShow(null);
A.camSave = d => { const t = camTake(d.id); if (t) saveFile(t.file, t.file.name); };
A.camDel = async d => {
  if (!await confirmDlg('Delete this take?', 'It is only kept in TripEdit, so it can’t be brought back.', 'Delete')) return;
  const t = camTake(d.id); camShow(null); if (!t) return; CAM.takes = CAM.takes.filter(x => x !== t); DB.del('blobs', 'camtake:' + t.id).catch(() => { });
  if (!camFree().some(x => x.t > t.t)) { CAM.pos = t.pos || 0; tpMove(); } // doing the last take again: the script goes back to where it began
  camPaint();
};

/* ----- into the editor ----- */
A.camUse = async () => {
  if (CAM.rec) await camEnd(); const takes = camFree(); if (!takes.length) return; const home = CAM.from !== 'vlog', plain = home || vIsPlain();
  await camClose(false, true);
  if (home) { S.project = null; if (V.plan) { await vdSave(); A.vClear(); } vSwitch(true); } // another edit that was open stays under "Unfinished videos"
  const n = V.clips.length, old = plain && V.plan?.plain ? V.plan : null; await vAddFiles(takes.map(t => t.file));
  const add = takes.map(t => { const c = V.clips.find(c => c.file === t.file); if (c) c.cam = t.id; return c; }).filter(Boolean);
  if (S.view !== 'vlog') go('vlog'); else vPaintClips();
  if (!plain) { vNote('Adding your takes…'); await vReadAhead(); if (!V.busy) vNote('Your takes are added. Tap “Make my reel”.'); return; }
  if (!old) return A.vMake();
  // an edit is open: the takes go to its end, and nothing already cut is touched
  toast('Adding your takes…', 20000); await vAnalyzeMany(add); const ok = add.filter(c => c.status === 'done'); vPaintClips();
  if (V.plan !== old || !ok.length) return toast(ok.length ? 'Your takes are with your clips.' : 'That take couldn’t be read here.');
  const at = old.total; V.ed = true; vEdit(P => { P.segs.push(...vPlainPlan(ok).segs); }); V.sel = -1; V.tool = null; V.tlT = Math.min(at + 0.01, V.plan.total - 0.01); vPaintRight(); toast('Added at the end');
};

/* ----- teleprompter ----- */
function tpPaint() {
  const el = $('#tp'); if (!el) return; const has = !!CAM_TXT.text.trim(); el.hidden = false; el.classList.toggle('none', !has);
  el.innerHTML = has ? `<div class="tpbox" id="tpBox"><div class="tptx" id="tpTx" data-noi18n style="font-size:${CAM_TXT.size}px">${esc(CAM_TXT.text.trim())}</div><i class="tpln" aria-hidden="true"></i><span class="tpps" id="tpPs">Paused · tap to go on</span></div>
      <div class="tpctl"><button data-act="tpTop">Back to top</button><label><span>Speed</span><input type="range" min="60" max="240" step="5" value="${CAM_TXT.wpm}" id="tpSp" aria-label="Scrolling speed"></label><button data-act="tpTry" id="tpTry">Try</button></div>`
    : `<button class="tpadd" data-act="camScript">${ico('script')}<span>Add a script to read while you film</span></button>`;
  if (!has) return; const box = $('#tpBox');
  $('#tpSp').oninput = e => { CAM_TXT.wpm = +e.target.value; camTxtSave(); };
  // a tap pauses or goes on while filming; a drag moves the text by hand
  let d = null; box.onpointerdown = e => { d = { y: e.clientY, pos: CAM.pos, moved: false }; try { box.setPointerCapture(e.pointerId); } catch (x) { } };
  box.onpointermove = e => { if (!d) return; const dy = d.y - e.clientY; if (!d.moved && Math.abs(dy) < 8) return; d.moved = true; CAM.pos = clamp(d.pos + dy / tpH(), 0, 1); tpMove(); };
  box.onpointerup = () => { const k = d; d = null; if (!k || k.moved) return; if (CAM.play) CAM.play = false; else if (CAM.rec || CAM.trying) { CAM.play = true; tpRoll(); } tpUI(); };
  box.onpointercancel = () => { d = null; };
  tpMove(); tpUI();
}
// CAM.pos is how much of the script has been read, 0 to 1, so it survives a new text size or a turned phone
const tpH = () => Math.max(1, $('#tpTx')?.offsetHeight || 1);
function tpMove() { const t = $('#tpTx'); if (t) t.style.transform = `translateY(${(-CAM.pos * tpH()).toFixed(1)}px)`; }
function tpUI() { $('#tpPs')?.classList.toggle('on', !CAM.play && !!(CAM.trying || (CAM.rec && !CAM.rec.ending)) && CAM.pos < 1); const b = $('#tpTry'); if (b) b.textContent = CAM.trying ? 'Stop' : 'Try'; }
function tpRoll() {
  cancelAnimationFrame(CAM.raf); let last = 0; if (CAM.rec) CAM.trying = false; tpUI();
  const step = now => {
    if (!CAM.play || !CAM.open || !$('#tpTx')) return;
    if (last) CAM.pos = Math.min(1, CAM.pos + Math.min(0.1, (now - last) / 1000) * CAM_TXT.wpm / 60 / Math.max(1, camWords())); last = now; tpMove();
    if (CAM.pos >= 1) { CAM.play = false; if (CAM.trying) { CAM.trying = false; CAM.pos = 0; tpMove(); } return tpUI(); }
    CAM.raf = requestAnimationFrame(step);
  };
  CAM.raf = requestAnimationFrame(step);
}
function tpStop() { CAM.play = CAM.trying = false; cancelAnimationFrame(CAM.raf); }
A.tpTop = () => { CAM.pos = 0; tpMove(); tpUI(); };
A.tpTry = () => { if (CAM.rec) return; if (CAM.trying) { tpStop(); return tpUI(); } CAM.trying = CAM.play = true; if (CAM.pos >= 1) CAM.pos = 0; tpRoll(); };
A.camScript = () => {
  if (CAM.rec || CAM.count) return; tpStop(); tpUI(); const sh = $('#camSh'), est = () => { const n = camWords(); $('#camEst').textContent = n ? `About ${camEst()} at this speed` : ''; };
  sh.innerHTML = `<div class="vshd"><b>Your script</b><button class="vsok" data-act="camScriptOk" aria-label="Done">${ico('check', 20)}</button></div><textarea id="camTa" maxlength="12000" placeholder="Type or paste what you want to say. It scrolls near the camera while you film, and is never in the video.">${esc(CAM_TXT.text)}</textarea>
    <label class="sld"><span>Scrolling speed</span><input type="range" min="60" max="240" step="5" value="${CAM_TXT.wpm}" id="camWpm"></label><label class="sld"><span>Text size</span><input type="range" min="18" max="48" step="2" value="${CAM_TXT.size}" id="camSz"></label><p class="small muted" id="camEst"></p>`;
  sh.hidden = false; est(); $('#camTa').oninput = e => { CAM_TXT.text = e.target.value; CAM.pos = 0; camTxtSave(); est(); }; $('#camWpm').oninput = e => { CAM_TXT.wpm = +e.target.value; camTxtSave(); est(); }; $('#camSz').oninput = e => { CAM_TXT.size = +e.target.value; camTxtSave(); tpPaint(); };
  if (!CAM_TXT.text) $('#camTa').focus();
};
A.camScriptOk = () => { $('#camSh').hidden = true; tpPaint(); };
addEventListener('resize', () => { if (CAM.open) tpMove(); });
document.addEventListener('keydown', e => {
  if (!CAM.open || $('#dlg')?.hidden === false || e.target.matches?.('textarea,input')) return;
  if (e.key === 'Escape') { if ($('#camPv')) camShow(null); else if (!$('#camSh').hidden) A.camScriptOk(); else camClose(); } else if (e.key === ' ' && !e.target.closest?.('button') && !$('#camPv')) { e.preventDefault(); A.camRec(); }
});
Object.assign(window.TripEdit, { CAM, CAM_TXT, webmLength }); // handy for testing
