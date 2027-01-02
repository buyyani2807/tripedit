/* ---------- AI avatars (Premium AI, Dec 14): family members as cartoon, travel-poster and other characters ----------
   Up to 4 photos (one per person, or one group photo) go to /api/ai/edit with op=avatar (functions/api/ai/edit.js: ByteDance's
   Seedream on the Comfy Router), which draws everyone together in one picture in the chosen style, faces kept recognisable.
   Takes 10 to 40 seconds, so it is one streamed call like the editor's AI edits (aiFetch in pay.js). Finished avatars are kept
   on this device (IndexedDB 'blobs', key avt:<id>; the list in localStorage). The photos picked stay on the form, so another
   style is one tap. Premium AI or bought credits only: invite credits don't pay for avatars. */
const AVT_STORE = 'tripedit:avatars', AVT_MAX = 4;
const AVT = { list: [], photos: [], style: 'cartoon', shape: 'portrait', place: '', busy: false, urls: new Map() };
try { AVT.list = JSON.parse(localStorage.getItem(AVT_STORE) || '[]').filter(a => a && a.id); } catch (e) { AVT.list = []; }
const avtSave = () => { try { localStorage.setItem(AVT_STORE, JSON.stringify(AVT.list.slice(0, 60))); } catch (e) { } };
const AVT_STYLES = {
  cartoon: ['3D cartoon', 'Like an animated family movie'],
  poster: ['Travel poster', 'Vintage poster with your place as the title'],
  anime: ['Anime', 'Hand-drawn, bright and clean'],
  storybook: ['Storybook', 'Soft watercolour, like a children’s book'],
  comic: ['Comic hero', 'Bold ink and a heroic pose'],
  filmy: ['Filmy poster', 'Retro hand-painted cinema poster'],
};
const AVT_SHAPES = { portrait: 'Portrait 3:4', square: 'Square', story: 'Story 9:16' };
const avtCost = () => S.cfg?.aiCost?.avatar ?? 1;
const avtCostLabel = () => aiCode() ? 'free for testers' : plural(avtCost(), 'credit');
const avtReady = () => !!S.cfg?.ai && (!!S.ent?.ai || S.ent?.extra > 0 || !!aiCode()); // not invite credits
function avtStatus() {
  if (avtReady()) return `<div class="ahst on"><span class="aii">${ico('face')}</span><div><b>Premium AI is on</b><p class="small muted">${aiCode() ? '' : `Each avatar uses ${plural(avtCost(), 'AI credit')}. `}${aiLeftLine()}${aiCodeOff()}</p></div></div>`;
  const buy = payMode() && planOn('ai');
  return `<div class="ahst"><span class="aii">${ico('face')}</span><div><b>${S.cfg?.ai ? 'AI avatars need Premium AI' : 'AI avatars are coming soon'}</b>
    <p class="small muted">${S.cfg?.ai ? `Each avatar uses ${plural(avtCost(), 'AI credit')} from Premium AI’s monthly credits or a credit top-up.` : 'They aren’t switched on for this site yet.'}</p>
    ${buy ? '<button class="btn primary sm" data-act="plans">Get Premium AI</button>' : ''}
    ${S.cfg?.ai && S.cfg?.aiTest ? '<div class="row" style="margin-top:8px"><input type="text" id="aiCodeIn" placeholder="Tester code" style="flex:1"><button class="btn sm" data-act="aiCode">Use code</button></div>' : ''}</div></div>`;
}
function avtPhotosHTML() {
  const n = AVT.photos.length;
  return `<div class="avtph">${AVT.photos.map((p, i) => `<span class="avtslot"><img src="${p.thumb}" alt="Photo ${i + 1}"><button class="avtx" data-act="avtDrop" data-i="${i}" aria-label="Remove photo ${i + 1}">✕</button></span>`).join('')}
    ${n < AVT_MAX ? `<button class="avtslot avtadd" data-act="avtPick">${ico('plus', 20)}<span class="small">${n ? 'Add a person' : 'Add a photo'}</span></button>` : ''}</div>
    <p class="small muted">${n > 1 ? `AI puts everyone from these ${n} photos together in one picture.` : 'One clear photo of a person or the whole family. Or add up to 4 photos, one for each person, and AI puts everyone together.'}</p>`;
}
function avtCard(a) {
  const when = new Date(a.created).toLocaleDateString([], { day: 'numeric', month: 'short' });
  return `<li class="avtc" data-id="${a.id}"><img data-avt="${a.id}" alt="${esc(AVT_STYLES[a.style]?.[0] || 'AI avatar')}"><div class="aivm"><b>${esc(AVT_STYLES[a.style]?.[0] || 'Avatar')}${a.place ? ' · ' + esc(a.place) : ''}</b><span class="small muted">${when} · ${plural(a.people || 1, 'photo')}</span>
    <div class="row"><button class="btn sm primary" data-act="avtShare" data-id="${a.id}">Share</button><button class="btn sm" data-act="avtDl" data-id="${a.id}">Save</button><button class="btn sm" data-act="avtEdit" data-id="${a.id}">Edit: text, stickers…</button><button class="btn sm" data-act="avtTrip" data-id="${a.id}">Add to a trip</button><button class="btn sm ghost" data-act="avtDel" data-id="${a.id}" aria-label="Delete this avatar">✕</button></div></div></li>`;
}
function avtPaintList() {
  const el = $('#avtlist'); if (!el) return;
  el.innerHTML = AVT.list.length ? `<h2 class="ahh">Your avatars</h2><p class="small muted ahs">Kept on this device. Share them, save them, or add them to a trip.</p><ul class="avtlist">${AVT.list.map(avtCard).join('')}</ul>` : '';
  for (const im of $$('img[data-avt]', el)) avtUrl(im.dataset.avt).then(u => { if (u) im.src = u; else im.closest('.avtc')?.classList.add('gone'); });
}
async function avtUrl(id) {
  if (AVT.urls.has(id)) return AVT.urls.get(id);
  const b = await DB.get('blobs', 'avt:' + id).catch(() => null); if (!b) return null;
  const u = URL.createObjectURL(b); AVT.urls.set(id, u); return u;
}
function viewAvatar() {
  const on = avtReady();
  main.innerHTML = `<section class="band aihub aivideo avatars"><div class="wrap">${dscBar('avatar')}
    <p class="kicker"><i></i>AI avatars · Premium AI</p>
    <h1 class="lh">Your family as <span class="grad-t">cartoon heroes.</span></h1>
    <p class="muted">Turn the people in your photos into 3D cartoon characters, a vintage travel poster of your trip, anime and more, with faces you’ll still recognise.</p>
    ${avtStatus()}
    <div class="aivform${on ? '' : ' off'}">
      <div class="aivl">Who’s in it</div>
      <div id="avtph">${avtPhotosHTML()}</div>
      <div class="aivl">Style</div>
      <div class="avtst" role="group" aria-label="Style">${Object.entries(AVT_STYLES).map(([k, [n, d]]) => `<button class="avts s-${k}" data-act="avtStyle" data-k="${k}" aria-pressed="${AVT.style === k}"><b>${n}</b><span class="small">${d}</span></button>`).join('')}</div>
      <label class="aivl" for="avtPlace">Where? <span class="small muted" style="font-weight:400">(optional)</span></label>
      <input type="text" id="avtPlace" maxlength="40" placeholder="e.g. Goa, Munnar, Jaipur, Kerala backwaters" value="${esc(AVT.place)}">
      <p class="small muted" id="avtPlaceHint" style="margin:-4px 0 0">${AVT.style === 'poster' ? 'Becomes the poster’s title and the view behind you.' : 'Used as the background.'}</p>
      <div class="aivl">Shape</div>
      <div class="chips colchips" role="group" aria-label="Shape">${Object.entries(AVT_SHAPES).map(([k, n]) => `<button data-act="avtShape" data-k="${k}" aria-pressed="${AVT.shape === k}">${n}</button>`).join('')}</div>
      <div class="aivgo"><button class="btn primary big" data-act="avtMake" ${AVT.busy ? 'disabled' : ''}>Make my avatar · ${avtCostLabel()}</button></div>
      <p class="avtwait small" id="avtWait" role="status" ${AVT.busy ? '' : 'hidden'}><i class="aivspin" aria-hidden="true"></i>Drawing your avatar… usually 10 to 40 seconds. Keep TripEdit open with the screen on.</p>
      <p class="small muted">Tips: faces turned to the camera, in good light, not too small. A photo per person works best for a family picture. Faces stay close to real, but AI can change small details; try again or pick another style if someone doesn’t look right.</p>
    </div>
    <div id="avtlist"></div>
    <p class="privacy">${LOCK.replace(/18/g, '20')}<span>Only the photos you pick are sent, resized and with location and other details removed, to TripEdit’s AI service (ByteDance’s Seedream image model, run by Comfy). Nothing is kept there after the picture is made; your avatars are kept only on this device.</span></p>
  </div></section>
  <input type="file" id="avtpick" accept="image/*,.heic" multiple hidden>`;
  $('#avtPlace').oninput = e => { AVT.place = e.target.value; };
  $('#avtpick').onchange = async e => { const fs = [...e.target.files]; e.target.value = ''; for (const f of fs.slice(0, AVT_MAX - AVT.photos.length)) await avtAddPhoto(f); if (fs.length > AVT_MAX - AVT.photos.length + 0 && AVT.photos.length >= AVT_MAX) toast(`Up to ${AVT_MAX} photos`); avtPaintPhotos(); };
  avtPaintList();
}
const avtPaintPhotos = () => { const el = $('#avtph'); if (el) el.innerHTML = avtPhotosHTML(); };
async function avtAddPhoto(f) {
  let im; try { im = await decodeImage(f); } catch (e) { return toast('That photo couldn’t be opened. Try a JPEG or PNG.'); }
  const w = srcW(im), h = srcH(im), ar = w / h;
  if (ar > 3 || ar < 1 / 3) { if (im.close) im.close(); return toast('That photo is too wide or tall for an avatar. Crop it first.'); }
  if (Math.min(w, h) < 256) { if (im.close) im.close(); return toast('That photo is too small for an avatar (at least 256 pixels a side).'); }
  const c = scaled(im, 1536), t = scaled(im, 200); if (im.close) im.close(); // re-drawing drops the location and other photo details
  AVT.photos.push({ blob: await toBlob(c, 'image/jpeg', 0.9), thumb: t.toDataURL('image/jpeg', 0.7) }); freeCanvas(c); freeCanvas(t);
}
A.avatar = () => { closeSheet(); $('#dlg').hidden = true; S.project = null; go('avatar'); };
A.avtPick = () => $('#avtpick').click();
A.avtDrop = d => { AVT.photos.splice(+d.i, 1); avtPaintPhotos(); };
A.avtStyle = d => {
  AVT.style = d.k; $$('[data-act=avtStyle]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === d.k));
  const h = $('#avtPlaceHint'); if (h) h.textContent = d.k === 'poster' ? 'Becomes the poster’s title and the view behind you.' : 'Used as the background.';
};
A.avtShape = d => { AVT.shape = d.k; $$('[data-act=avtShape]').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === d.k)); };
function avtConsent(n) {
  return new Promise(res => {
    const cost = aiCode() ? 'Tester access: no credits are used.' : `This uses ${plural(avtCost(), 'AI credit')}. ${aiLeftLine()} If the picture can’t be made, nothing is used.`;
    const d = dialog(`<h3>Make this avatar in the cloud?</h3><p>${n > 1 ? `These ${n} photos` : 'This photo'} (resized, with location and other details removed) ${n > 1 ? 'go' : 'goes'} to TripEdit’s AI service (ByteDance’s Seedream image model, run by Comfy). Nothing is kept there afterwards. ${cost}</p>
      <p class="small muted">Only use photos of people who are happy for you to do this. For children, that’s their parent or guardian.</p><div class="row"><button class="btn primary" id="aiOk">Make avatar</button><button class="btn" id="aiNo">Cancel</button></div>`);
    const end = v => { d.hidden = true; res(v); }; $('#aiOk').onclick = () => end(true); $('#aiNo').onclick = () => end(false);
  });
}
A.avtMake = async () => {
  if (AVT.busy) return;
  if (!avtReady()) { if (payMode() && planOn('ai')) return A.plans(); return toast(S.cfg?.ai ? 'AI avatars need Premium AI' : 'AI avatars are coming soon', 3500); }
  if (!AVT.photos.length) return toast('Add a photo of the people first');
  AVT.place = ($('#avtPlace')?.value || '').trim();
  if (!await avtConsent(AVT.photos.length)) return;
  AVT.busy = true; const btn = $('[data-act=avtMake]'); if (btn) { btn.disabled = true; btn.textContent = 'Drawing your avatar…'; }
  const wait = $('#avtWait'); if (wait) { wait.hidden = false; wait.scrollIntoView({ behavior: 'smooth', block: 'center' }); }
  let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch (x) { } // a locked screen would cut the connection
  try {
    const fd = new FormData(); if (aiCode()) fd.set('code', aiCode()); else if (tokenGet()) fd.set('token', tokenGet());
    fd.set('op', 'avatar'); fd.set('style', AVT.style); fd.set('shape', AVT.shape); if (AVT.place) fd.set('place', AVT.place);
    AVT.photos.forEach((p, i) => fd.set(i ? 'image' + (i + 1) : 'image', p.blob, `photo${i + 1}.jpg`));
    fd.set('stream', '1'); const { out, left, extra } = await aiFetch(fd); aiLeftSet(left, extra);
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
    await DB.put('blobs', 'avt:' + id, out.type.startsWith('image/') ? out : new Blob([out], { type: 'image/jpeg' }));
    AVT.list.unshift({ id, style: AVT.style, place: AVT.place, shape: AVT.shape, people: AVT.photos.length, created: Date.now() }); avtSave();
    toast('Your avatar is ready. Try another style with the same photos any time.', 5000);
  } catch (e) {
    if (e.status === 401 && aiCode()) { try { localStorage.removeItem('tripedit:aicode'); } catch (x) { } toast('That tester code isn’t valid'); }
    else if (e.status === 429) toast(e.message);
    else if (e.status === 422 && /declined/.test(e.message)) toast('The AI declined these photos. Try a different photo. No credits were used.', 7000);
    else if (e.dropped) toast('The connection to the AI dropped before the picture came back. Keep TripEdit open with the screen on, check your internet, and try again.', 9000);
    else toast(e.status === 501 ? 'Premium AI isn’t switched on yet' : 'The avatar couldn’t be made: ' + e.message, 7000);
  }
  try { await lock?.release(); } catch (x) { }
  AVT.busy = false;
  if (S.view === 'avatar') { viewAvatar(); if (AVT.list.length) setTimeout(() => $('#avtlist')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 100); }
};
const avtItem = id => AVT.list.find(a => a.id === id);
async function avtFile(id) {
  const a = avtItem(id), b = await DB.get('blobs', 'avt:' + id).catch(() => null); if (!b) { toast('This avatar isn’t on this device any more'); return null; }
  const d = new Date(a?.created || Date.now()), name = `tripedit-avatar-${a?.style || 'ai'}-${d.toISOString().slice(0, 10)}-${id.slice(-4)}.jpg`;
  return new File([b], name, { type: b.type || 'image/jpeg', lastModified: a?.created || Date.now() });
}
A.avtDl = async d => { const f = await avtFile(d.id); if (f) saveFile(f, f.name); };
A.avtShare = async d => {
  const f = await avtFile(d.id); if (!f) return;
  try { if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f], title: 'Our TripEdit avatar' }); } catch (e) { if (e.name === 'AbortError') return; }
  saveFile(f, f.name);
};
A.avtTrip = async d => {
  const f = await avtFile(d.id); if (!f) return;
  const trips = (await DB.all('projects').catch(() => [])).filter(p => p.kind !== 'photos' && !p.group && p.items?.length).sort((a, b) => (b.updated || b.created) - (a.updated || a.created)).slice(0, 8);
  const dl = dialog(`<h3>Add this avatar to a trip</h3><p class="small muted">It goes into the trip’s album and reel like your own photos.</p><div class="aivtrips">${trips.map(p => `<button class="btn" data-tid="${p.id}">${esc(p.title)} <span class="small muted">· ${plural(p.items.length, 'item')}</span></button>`).join('')}<button class="btn primary" data-tid="">New trip</button></div><div class="row"><button class="btn ghost" id="avtNo">Cancel</button></div>`);
  $('#avtNo').onclick = () => { dl.hidden = true; };
  for (const b of $$('[data-tid]', dl)) b.onclick = async () => {
    dl.hidden = true;
    if (b.dataset.tid) await openProject(b.dataset.tid, 'upload'); else await A.newTrip();
    await addFiles([f]); toast('Avatar added to the trip');
  };
};
A.avtDel = async d => {
  if (!confirm('Delete this avatar from this device?')) return;
  AVT.list = AVT.list.filter(a => a.id !== d.id); avtSave(); await DB.del('blobs', 'avt:' + d.id).catch(() => { });
  const u = AVT.urls.get(d.id); if (u) { URL.revokeObjectURL(u); AVT.urls.delete(d.id); } avtPaintList();
};
