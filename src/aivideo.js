/* ---------- AI video (Premium AI, trial since Dec 14): a 5-second clip from words, or a trip photo brought to life ----------
   The clip is made in the cloud (functions/api/ai/video.js: Seedance on Comfy) and takes 1 to 3 minutes, so it is a job:
   the app starts it, keeps a list of jobs on this device (localStorage), asks every few seconds while TripEdit is open, and when a
   clip is ready saves it on the device (IndexedDB 'blobs', key aiv:<job>) and says so. Comfy keeps a finished clip for 24 hours,
   so a clip finished while TripEdit was closed is picked up the next time it opens. Finished clips can be saved, added to Reel
   Studio, or added to a trip, where they go into the album and trip reel like any other video. */
const AIV_STORE = 'tripedit:aivideos';
const AIV = { list: [], img: null, imgThumb: '', ratio: '9:16', prompt: '', real: true, timer: 0, urls: new Map(), busy: false };
try { AIV.list = JSON.parse(localStorage.getItem(AIV_STORE) || '[]').filter(j => j && j.job); } catch (e) { AIV.list = []; }
const aivSave = () => { try { localStorage.setItem(AIV_STORE, JSON.stringify(AIV.list.slice(0, 30))); } catch (e) { } };
const AIV_RATIOS = { '9:16': 'Reel 9:16', '16:9': 'Wide 16:9', '1:1': 'Square', adaptive: 'Same as photo' };
const AIV_IDEAS = [
  ['Beach sunset', 'Waves rolling onto a golden beach at sunset, palm trees swaying, slow drone shot moving forward'],
  ['Mountain road', 'A winding mountain road through misty green hills in the monsoon, car driving away, cinematic'],
  ['Temple at dawn', 'An ancient stone temple at dawn, oil lamps flickering, soft mist, camera slowly rising'],
  ['Houseboat', 'A wooden houseboat gliding along calm backwaters lined with coconut trees, warm evening light'],
  ['Snowfall', 'Gentle snowfall over pine trees and a small wooden cottage, smoke from the chimney, calm and cosy'],
  ['City lights', 'Busy city street at night with glowing lights and traffic trails, timelapse feel'],
];
const AIV_PHOTO_IDEAS = [
  ['Gentle breeze', 'Gentle breeze, hair and clothes moving softly, people smiling, slow camera push-in'],
  ['Waves and clouds', 'Water rippling and clouds drifting slowly, natural movement, the people stay still and natural'],
  ['Walk together', 'The family walks slowly forward together, holding hands, camera gently following'],
  ['Cinematic zoom', 'Slow cinematic zoom out revealing the scene, soft light, natural motion'],
  ['Wave hello', 'The people turn to the camera and wave happily, natural movement'],
];
const aivCost = () => S.cfg?.aiCost?.video ?? 10;
const aivReady = () => !!S.cfg?.aiVideo && (!!S.ent?.ai || S.ent?.extra > 0 || !!aiCode());
const aivPending = j => j.state === 'waiting' || j.state === 'working';
function aivStatus() {
  if (aivReady()) return `<div class="ahst on"><span class="aii">${ico('studio')}</span><div><b>Premium AI is on</b><p class="small muted">Each clip uses ${plural(aivCost(), 'AI credit')}. ${aiLeftLine()}${aiCodeOff()}</p></div></div>`;
  const buy = payMode() && planOn('ai');
  return `<div class="ahst"><span class="aii">${ico('studio')}</span><div><b>${S.cfg?.aiVideo ? 'AI video needs Premium AI' : 'AI video is coming soon'}</b>
    <p class="small muted">${S.cfg?.aiVideo ? `Each 5-second clip uses ${plural(aivCost(), 'AI credit')} from Premium AI’s monthly credits or a credit top-up.` : 'It isn’t switched on for this site yet.'}</p>
    ${buy ? '<button class="btn primary sm" data-act="plans">Get Premium AI</button>' : ''}
    ${S.cfg?.aiVideo && S.cfg?.aiTest ? '<div class="row" style="margin-top:8px"><input type="text" id="aiCodeIn" placeholder="Tester code" style="flex:1"><button class="btn sm" data-act="aiCode">Use code</button></div>' : ''}</div></div>`;
}
function aivCard(j) {
  const when = new Date(j.created).toLocaleString([], { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
  const title = `<b class="aivp">${esc(j.prompt || 'Photo brought to life')}</b><span class="small muted">${when} · ${AIV_RATIOS[j.ratio] || j.ratio} · 5 s${j.real === true ? ' · Kept real' : j.real === false ? ' · Creative' : ''}</span>`;
  if (j.state === 'ready') return `<li class="aivc ready" data-job="${j.job}"><video class="aivv" data-aiv="${j.job}" playsinline muted loop controls preload="metadata"></video><div class="aivm">${title}
    <div class="row"><button class="btn sm primary" data-act="aivStudio" data-id="${j.job}">Add to Reel Studio</button><button class="btn sm" data-act="aivEdit" data-id="${j.job}">Open in Video editor</button><button class="btn sm" data-act="aivTrip" data-id="${j.job}">Add to a trip</button><button class="btn sm" data-act="aivDl" data-id="${j.job}">Save</button><button class="btn sm ghost" data-act="aivDel" data-id="${j.job}" aria-label="Delete this clip">✕</button></div></div></li>`;
  if (aivPending(j)) return `<li class="aivc wait" data-job="${j.job}"><span class="aivth">${j.thumb ? `<img src="${j.thumb}" alt="">` : ''}<i class="aivspin" aria-hidden="true"></i></span><div class="aivm">${title}
    <span class="small" role="status">${j.state === 'waiting' ? 'In the queue…' : 'Making your clip…'} Usually 1 to 3 minutes. You can leave this screen or close TripEdit; we’ll tell you when it’s ready.</span></div></li>`;
  return `<li class="aivc bad" data-job="${j.job}"><span class="aivth">${j.thumb ? `<img src="${j.thumb}" alt="">` : ''}</span><div class="aivm">${title}<span class="small">${esc(j.error || 'This clip is no longer available.')}</span>
    <div class="row">${j.prompt || j.thumb ? `<button class="btn sm" data-act="aivAgain" data-id="${j.job}">Use these words again</button>` : ''}<button class="btn sm ghost" data-act="aivDel" data-id="${j.job}">Remove</button></div></div></li>`;
}
function aivPaintList() {
  const el = $('#aivlist'); if (!el) return;
  el.innerHTML = AIV.list.length ? `<h2 class="ahh">Your AI clips</h2><p class="small muted ahs">Kept on this device. Add them to a reel, or save them to your phone.</p><ul class="aivlist">${AIV.list.map(aivCard).join('')}</ul>` : '';
  for (const v of $$('video[data-aiv]', el)) aivUrl(v.dataset.aiv).then(u => { if (u) v.src = u + '#t=0.1'; }); // #t: shows the first frame instead of black (iPhone)
}
async function aivUrl(job) {
  if (AIV.urls.has(job)) return AIV.urls.get(job);
  const b = await DB.get('blobs', 'aiv:' + job).catch(() => null); if (!b) return null;
  const u = URL.createObjectURL(b); AIV.urls.set(job, u); return u;
}
function aivIdeas() {
  const list = AIV.img ? AIV_PHOTO_IDEAS : AIV_IDEAS;
  return list.map(([n, p]) => `<button data-act="aivIdea" data-p="${esc(p)}">${n}</button>`).join('');
}
function viewAiVideo() {
  const on = aivReady();
  main.innerHTML = `<section class="band aihub aivideo"><div class="wrap">${dscBar('aivideo')}
    <p class="kicker"><i></i>AI video · Premium AI</p>
    <h1 class="lh">Type it, or bring a photo <span class="grad-t">to life.</span></h1>
    <p class="muted">Describe a moment, or start from one of your trip photos, and AI makes a 5-second moving clip (720p) for your reel.</p>
    ${aivStatus()}
    <div class="aivform${on ? '' : ' off'}">
      <div class="aivphoto">${AIV.img ? `<img src="${AIV.imgThumb}" alt="Start photo"><div><b>Start photo</b><p class="small muted">The clip starts from this photo and moves it.</p><div class="row"><button class="btn sm" data-act="aivPick">Change</button><button class="btn sm ghost" data-act="aivNoPhoto">Use words only</button></div></div>`
        : `<button class="btn" data-act="aivPick">${ico('plus', 18)} Start from a photo</button><span class="small muted">Optional. Without a photo, AI makes the whole scene from your words.</span>`}</div>
      ${AIV.img ? `<label class="aivreal"><input type="checkbox" id="aivReal" ${AIV.real ? 'checked' : ''}><span><b>Keep it real</b><span class="small muted">Same place and people, only gentle natural movement. Turn off to let AI change the scene (new places, sunsets, effects).</span></span></label>` : ''}
      <label class="aivl" for="aivPrompt">${AIV.img ? 'How should it move? (optional)' : 'Describe the video'}</label>
      <textarea id="aivPrompt" rows="3" maxlength="800" placeholder="${AIV.img ? 'e.g. gentle breeze, waves moving, slow camera push-in' : 'e.g. a houseboat on the Kerala backwaters at sunset, slow drone shot'}">${esc(AIV.prompt)}</textarea>
      <div class="chips colchips aivideas" aria-label="Ideas">${aivIdeas()}</div>
      <div class="aivl">Shape</div>
      <div class="chips colchips" role="group" aria-label="Shape">${Object.entries(AIV_RATIOS).filter(([k]) => k !== 'adaptive' || AIV.img).map(([k, n]) => `<button data-act="aivRatio" data-k="${k}" aria-pressed="${AIV.ratio === k}">${n}</button>`).join('')}</div>
      <div class="aivgo"><button class="btn primary big" data-act="aivMake" ${AIV.busy ? 'disabled' : ''}>Make my video · ${plural(aivCost(), 'credit')}</button></div>
      <p class="small muted">Tips: say what moves and how the camera moves. Faces can change a little; a clip with no people or with people far away looks most natural.</p>
    </div>
    <div id="aivlist"></div>
    <p class="privacy">${LOCK.replace(/18/g, '20')}<span>Only your words and the one photo you pick are sent, resized and with its location removed, to TripEdit’s AI service (ByteDance’s Seedance video model, run by Comfy). Nothing is kept there after the clip is made; your clips are kept only on this device.</span></p>
  </div></section>
  <input type="file" id="aivpick" accept="image/*,.heic" hidden>`;
  $('#aivPrompt').oninput = e => { AIV.prompt = e.target.value; };
  if ($('#aivReal')) $('#aivReal').onchange = e => { AIV.real = e.target.checked; };
  $('#aivpick').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await aivSetPhoto(f); };
  aivPaintList(); aivKick();
}
async function aivSetPhoto(f) {
  let im; try { im = await decodeImage(f); } catch (e) { return toast('That photo couldn’t be opened. Try a JPEG or PNG.'); }
  const w = srcW(im), h = srcH(im), ar = w / h;
  if (ar > 2.5 || ar < 0.4) { if (im.close) im.close(); return toast('AI video needs a photo no wider or taller than 2.5 to 1. Crop it first.'); }
  if (Math.min(w, h) < 300) { if (im.close) im.close(); return toast('That photo is too small for AI video (at least 300 pixels a side).'); }
  const c = scaled(im, 1280), t = scaled(im, 200); if (im.close) im.close(); // re-drawing drops the location and other photo details
  AIV.img = await toBlob(c, 'image/jpeg', 0.9); AIV.imgThumb = t.toDataURL('image/jpeg', 0.7); freeCanvas(c); freeCanvas(t);
  AIV.ratio = 'adaptive'; viewAiVideo();
}
A.aiVideo = () => { closeSheet(); $('#dlg').hidden = true; S.project = null; go('aivideo'); };
A.aivPick = () => $('#aivpick').click();
A.aivNoPhoto = () => { AIV.img = null; AIV.imgThumb = ''; if (AIV.ratio === 'adaptive') AIV.ratio = '9:16'; viewAiVideo(); };
A.aivRatio = d => { AIV.ratio = d.k; $$('[data-act=aivRatio]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === d.k)); };
A.aivIdea = d => { AIV.prompt = d.p; const t = $('#aivPrompt'); if (t) { t.value = d.p; t.focus(); } };
function aivConsent() {
  return new Promise(res => {
    const cost = aiCode() ? 'Tester access: no credits are used.' : `This uses ${plural(aivCost(), 'AI credit')}. ${aiLeftLine()} If the clip can’t be made, the credits come back.`;
    const d = dialog(`<h3>Make this video in the cloud?</h3><p>Your words${AIV.img ? ' and this one photo (resized, with its location removed)' : ''} go to TripEdit’s AI service (ByteDance’s Seedance video model, run by Comfy). Nothing is kept there afterwards. It takes about 1 to 3 minutes. ${cost}</p><div class="row"><button class="btn primary" id="aiOk">Make video</button><button class="btn" id="aiNo">Cancel</button></div>`);
    const end = v => { d.hidden = true; res(v); }; $('#aiOk').onclick = () => end(true); $('#aiNo').onclick = () => end(false);
  });
}
A.aivMake = async () => {
  if (AIV.busy) return;
  if (!aivReady()) { if (payMode() && planOn('ai')) return A.plans(); return toast(S.cfg?.aiVideo ? 'AI video needs Premium AI' : 'AI video is coming soon', 3500); }
  const prompt = ($('#aivPrompt')?.value || '').trim(); AIV.prompt = prompt;
  if (!prompt && !AIV.img) return toast('Describe the video, or start from a photo');
  if (!AIV.img && prompt.length < 8) return toast('Say a little more about the video, like the place, what moves and the light');
  if (!await aivConsent()) return;
  AIV.busy = true; const btn = $('[data-act=aivMake]'); if (btn) { btn.disabled = true; btn.textContent = 'Starting…'; }
  try {
    const fd = new FormData(); if (aiCode()) fd.set('code', aiCode()); else if (tokenGet()) fd.set('token', tokenGet());
    fd.set('prompt', prompt); fd.set('ratio', AIV.ratio); if (AIV.img) { fd.set('image', AIV.img, 'photo.jpg'); fd.set('real', AIV.real ? '1' : '0'); }
    const r = await api('ai/video', fd);
    aiLeftSet(r.left, r.extra);
    AIV.list.unshift({ job: r.job, prompt, ratio: AIV.ratio, real: AIV.img ? AIV.real : undefined, thumb: AIV.imgThumb || '', created: Date.now(), state: 'waiting' }); aivSave();
    AIV.prompt = ''; AIV.img = null; AIV.imgThumb = ''; if (AIV.ratio === 'adaptive') AIV.ratio = '9:16';
    toast('Started. Your clip will be ready in about 1 to 3 minutes.', 4000);
    try { if (window.Notification && Notification.permission === 'default') Notification.requestPermission(); } catch (e) { } // so we can say when it's ready
  } catch (e) { toast(e.status === 429 ? e.message : 'The video couldn’t start: ' + e.message, 6000); }
  AIV.busy = false; if (S.view === 'aivideo') viewAiVideo(); aivKick();
};
/* ask about unfinished clips every few seconds while TripEdit is open */
function aivKick(ms = 4000) { clearTimeout(AIV.timer); if (AIV.list.some(aivPending)) AIV.timer = setTimeout(aivPoll, ms); }
async function aivPoll() {
  let changed = false;
  for (const j of AIV.list.filter(aivPending)) {
    if (Date.now() - j.created > 24 * 3600e3) { j.state = 'failed'; j.error = 'This clip took too long and was dropped. If credits were used they were given back.'; changed = true; continue; }
    let r; try { r = await api('ai/video?job=' + encodeURIComponent(j.job)); } catch (e) { if (e.status === 404) { j.state = 'failed'; j.error = 'This clip is no longer available.'; changed = true; } continue; }
    if (r.state === 'done') {
      try {
        const res = await fetch('/api/ai/video?job=' + encodeURIComponent(j.job) + '&file=1'); if (!res.ok) throw new Error('HTTP ' + res.status);
        const b = await res.blob(); await DB.put('blobs', 'aiv:' + j.job, b.type.startsWith('video/') ? b : new Blob([b], { type: 'video/mp4' }));
        j.state = 'ready'; changed = true; aivTell(j);
      } catch (e) { console.warn('AI video download', e); }
    } else if (r.state === 'failed') { j.state = 'failed'; j.error = r.error; changed = true; toast(r.error, 6000); refreshAiCredits(); }
    else if (r.state !== j.state) { j.state = r.state; changed = true; }
  }
  if (changed) { aivSave(); if (S.view === 'aivideo') aivPaintList(); }
  aivKick(document.hidden ? 15000 : 7000);
}
function aivTell(j) {
  const msg = 'Your AI video is ready' + (j.prompt ? ': ' + j.prompt.slice(0, 40) + (j.prompt.length > 40 ? '…' : '') : '');
  if (S.view !== 'aivideo') toast(msg + '. Open the AI tab to see it.', 6000); else toast('Your AI video is ready');
  try { if (document.hidden && window.Notification && Notification.permission === 'granted') new Notification('TripEdit', { body: msg, icon: '/icons/icon-192.png', tag: 'aiv-' + j.job }); } catch (e) { }
}
async function refreshAiCredits() { try { if (tokenGet()) S.ent = await api('entitlement', { token: tokenGet() }); } catch (e) { } }
const aivJob = id => AIV.list.find(j => j.job === id);
async function aivFile(id) {
  const j = aivJob(id), b = await DB.get('blobs', 'aiv:' + id).catch(() => null); if (!b) { toast('This clip isn’t on this device any more'); return null; }
  const d = new Date(j?.created || Date.now()), name = `tripedit-ai-video-${d.toISOString().slice(0, 10)}-${id.slice(0, 4)}.mp4`;
  return new File([b], name, { type: b.type || 'video/mp4', lastModified: j?.created || Date.now() });
}
A.aivDl = async d => { const f = await aivFile(d.id); if (f) saveFile(f, f.name); };
A.aivStudio = async d => {
  const f = await aivFile(d.id); if (!f) return;
  await vAddFiles([f]); S.project = null; vSwitch(false); go('vlog'); vPaintClips(); vNote(`AI clip added (${plural(V.clips.length, 'clip')} in all). Add your own clips too, then tap “Make my reel”.`);
};
A.aivTrip = async d => {
  const f = await aivFile(d.id); if (!f) return;
  const trips = (await DB.all('projects').catch(() => [])).filter(p => p.kind !== 'photos' && !p.group && p.items?.length).sort((a, b) => (b.updated || b.created) - (a.updated || a.created)).slice(0, 8);
  const dl = dialog(`<h3>Add this clip to a trip</h3><p class="small muted">It goes into the trip’s album and reel like your own videos.</p><div class="aivtrips">${trips.map(p => `<button class="btn" data-tid="${p.id}">${esc(p.title)} <span class="small muted">· ${plural(p.items.length, 'item')}</span></button>`).join('')}<button class="btn primary" data-tid="">New trip</button></div><div class="row"><button class="btn ghost" id="aivNo">Cancel</button></div>`);
  $('#aivNo').onclick = () => { dl.hidden = true; };
  for (const b of $$('[data-tid]', dl)) b.onclick = async () => {
    dl.hidden = true;
    if (b.dataset.tid) await openProject(b.dataset.tid, 'upload'); else await A.newTrip();
    await addFiles([f]); toast('AI clip added to the trip');
  };
};
A.aivDel = async d => {
  const j = aivJob(d.id); if (!j) return;
  if (j.state === 'ready' && !confirm('Delete this AI clip from this device?')) return;
  AIV.list = AIV.list.filter(x => x !== j); aivSave(); await DB.del('blobs', 'aiv:' + d.id).catch(() => { });
  const u = AIV.urls.get(d.id); if (u) { URL.revokeObjectURL(u); AIV.urls.delete(d.id); } aivPaintList();
};
A.aivAgain = d => { const j = aivJob(d.id); if (!j) return; AIV.prompt = j.prompt || ''; viewAiVideo(); scrollTo({ top: 0, behavior: 'smooth' }); };
setTimeout(() => aivKick(1500), 0); // clips started earlier (maybe finished while TripEdit was closed)
