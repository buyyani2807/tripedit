/* ---------- UI ---------- */
const A = {}; const main = $('#main');
const LOCK = '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" aria-hidden="true"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/></svg>';
const STAR = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/></svg>';
const PRIV = `<p class="privacy">${LOCK.replace('18', '20').replace('18', '20')}<span>Private by default. Photos and videos are edited in this browser and stored only on this device. The one exception is Premium AI: when you choose an AI edit and agree, just that photo is sent to a cloud AI model, without its location. Originals are never changed. Invite links carry only an anonymous code.</span></p>`;
const thumb = id => S.thumbs.get(id) || '';
const img = (id, alt = '') => `<img src="${thumb(id)}" alt="${esc(alt)}" loading="lazy" decoding="async">`;

const ICON = {
  trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3"/>',
  grid: '<rect x="3" y="3" width="8" height="10" rx="2"/><rect x="13" y="3" width="8" height="6" rx="2"/><rect x="13" y="11" width="8" height="10" rx="2"/><rect x="3" y="15" width="8" height="6" rx="2"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  qr: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM20 14v.01M14 20h.01M17 20h4v-3"/>',
  check: '<path d="M5 12.5l4.5 4.5L19 7"/>',
  down: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6h-6v6H4a1 1 0 0 1-1-1z"/>',
  trip: '<rect x="3" y="5" width="18" height="15" rx="3"/><path d="M3 10h18M8 3v4M16 3v4"/>',
  studio: '<path d="M8 5.5v13l11-6.5z"/>',
  star: '<path d="M12 3l2.7 5.6 6.1.9-4.4 4.3 1 6.1L12 17l-5.4 2.9 1-6.1L3.2 9.5l6.1-.9z"/>',
  cc: '<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M10 10.5a2 2 0 1 0 0 3M16 10.5a2 2 0 1 0 0 3"/>',
  cut: '<circle cx="6" cy="6" r="2.5"/><circle cx="6" cy="18" r="2.5"/><path d="M8 7.5L20 18M8 16.5L20 6"/>',
  beat: '<path d="M3 12h3l2-6 4 12 3-9 2 3h4"/>',
  tag: '<path d="M5 9h14M5 15h14M10 4L8 20M16 4l-2 16"/>',
  album: '<rect x="3" y="3" width="8" height="8" rx="2"/><rect x="13" y="3" width="8" height="8" rx="2"/><rect x="3" y="13" width="8" height="8" rx="2"/><rect x="13" y="13" width="8" height="8" rx="2"/>',
  wand: '<path d="M4 20L16 8M14 4v2M18 8h2M17 5l1.5-1.5M19 11l1 1M11 3l1 1"/>',
  erase: '<path d="M7 21h12M5 15l8-8 6 6-6 6H9z"/>',
  bg: '<rect x="3" y="4" width="18" height="16" rx="3"/><circle cx="12" cy="11" r="3"/><path d="M6 20c1-3 3.5-4.5 6-4.5s5 1.5 6 4.5"/>',
  send: '<path d="M21 3L10 14M21 3l-7 18-4-7-7-4z"/>',
  status: '<circle cx="12" cy="12" r="9" stroke-dasharray="4 2.2"/><circle cx="12" cy="12" r="4"/>',
  memory: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/><path d="M3 5l2 2M21 5l-2 2"/>',
  cheers: '<path d="M5 3h5l-.6 6a1.9 1.9 0 0 1-3.8 0zM14 3h5l-.6 6a1.9 1.9 0 0 1-3.8 0zM7.5 11v8M16.5 11v8M5 21h5M14 21h5"/>',
  rings: '<circle cx="9" cy="14" r="5.5"/><circle cx="15" cy="14" r="5.5"/><path d="M7.5 5.5 9 3h6l1.5 2.5L12 8z"/>',
  cake: '<path d="M4 21h16v-8H4zM4 16c2 1.4 4 1.4 6 0s4-1.4 6 0 3 1.4 4 0M12 13V9M12 6.5c-.8-.9-.8-2 0-3 .8 1 .8 2.1 0 3z"/>',
  instant: '<rect x="5" y="2.5" width="14" height="19" rx="1.5"/><rect x="7.5" y="5" width="9" height="9.5" rx=".5"/><path d="M9 18h6"/>',
  cam: '<rect x="2.5" y="6" width="13" height="12" rx="3"/><path d="M15.5 10.5l6-3.5v10l-6-3.5"/>',
  flip: '<path d="M4 9a8.5 8.5 0 0 1 15-2M20 15a8.5 8.5 0 0 1-15 2"/><path d="M19.5 3v4.5H15M4.5 21v-4.5H9"/>',
  torch: '<path d="M13 2L5 14h6l-1 8 8-12h-6z"/>',
  script: '<path d="M6 3h12v18H6z"/><path d="M9 8h6M9 12h6M9 16h3"/>',
  mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8"/>',
};
const ico = (k, w = 22) => `<svg width="${w}" height="${w}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
function tabbar() {
  const el = $('#tabbar'); if (!el) return; const v = S.view, P = S.project;
  const tabs = [['home', 'Home', 'home', v === 'home' && !P], ['trip', P ? (P.kind === 'photos' ? 'Photos' : P.event ? 'Event' : P.outing ? 'Outing' : 'Trip') : 'New trip', 'trip', ['upload', 'best', 'review', 'share', 'edit', 'photos', 'collage', 'print'].includes(v)], ['studio', 'Studio', 'studio', v === 'vlog' && !vIsPlain()], ['ai', 'AI', 'ai', v === 'ai' || v === 'aivideo' || v === 'avatar'], ['plans', 'Premium', 'star', v === 'plans']];
  el.innerHTML = tabs.map(([a, l, i, on]) => `<button data-act="tab" data-v="${a}" ${on ? 'aria-current="page"' : ''} ${a === 'studio' ? 'class="mid"' : ''}>${a === 'studio' ? `<span>${ico(i, 18)}</span>` : ico(i)}${l}</button>`).join('');
}
A.tab = d => { if (d.v === 'home') return A.home(); if (d.v === 'studio') return A.studio(); if (d.v === 'plans') return A.plans(); if (d.v === 'ai') return A.aiHub(); if (S.project) return go(S.project.lastView && S.project.lastView !== 'edit' ? S.project.lastView : S.project.kind === 'photos' ? 'photos' : S.project.highlights ? 'review' : 'upload'); A.newTrip(); };
function steps() {
  tabbar();
  const P = S.project, el = $('#steps');
  if (!P || S.view === 'home' || P.kind === 'photos' || S.view === 'collage') { el.innerHTML = ''; return; }
  const st = [['upload', 'Upload'], ['best', 'Best<span class="wide"> shots</span>'], ['review', 'Review'], ['share', 'Share']], cur = st.findIndex(s => s[0] === S.view);
  el.innerHTML = st.map(([v, l], i) => `<button data-act="go" data-v="${v}" ${i === cur ? 'aria-current="step"' : ''} class="${i < cur ? 'done' : ''}" ${i > 0 && !P.highlights ? 'disabled' : ''}><i>${i < cur ? '✓' : i + 1}</i>${l}</button>`).join('');
}
function refresh(partial) {
  if (partial && S.view === 'upload' && $('#prog')) { paintProgress(); return; }
  if (partial && S.view === 'review' && !S.running) return;
  if (partial && S.view === 'review') { const r = $('#bgprog'); if (r) r.innerHTML = bgProgress(); return; }
  if (partial && S.view === 'photos') { paintPhotoGrid(); return; }
  if (partial && S.view === 'best') { paintBestProg(); return; }
  if (partial) return;
  document.body.classList.toggle('guestmode', S.view === 'wguest'); document.body.classList.toggle('tvmode', S.view === 'wtv'); // a guest's upload page and the hall screen hide the app's menus
  steps(); ({ home: viewHome, upload: viewUpload, best: viewBest, review: viewReview, share: viewShare, edit: viewEdit, plans: viewPlans, vlog: viewVlog, photos: viewPhotos, collage: viewCollage, ai: viewAiHub, aivideo: viewAiVideo, avatar: viewAvatar, instant: viewInstant, print: viewPrint, account: viewAccount, friends: viewFriends, ftpick: viewFtPick, join: viewJoin, album: viewAlbum, recap: viewRecap, wall: viewWall, wguest: viewWGuest, wtv: viewWTv, wfam: viewWFam })[S.view]();
}
function go(v) { document.body.classList.remove('ved', 'phv'); if (S.rcp) rcClose(); if (S.player) { S.player.stop(); S.player = null; } if (V.player) { V.player.stop(); V.player = null; } const prev = S.view; S.view = v; refresh(); scrollTo(0, 0); navRecord(v, prev); if (S.project) { S.project.lastView = v; saveProject(); } }
A.go = d => go(d.v);
/* browser and phone Back move between screens: each screen change adds a history entry */
let navPop = false, navInit = false;
function navRecord(v, prev) {
  if (navPop) return;
  const pl = v === 'vlog' && vIsPlain(), st = { v, p: S.project?.id || null, g: v === 'friends' || v === 'ftpick' ? S.ft?.rec.id : null, pl }, url = v === 'home' ? location.pathname + location.search : v === 'vlog' ? (pl ? '#video' : '#studio') : '#' + v;
  if (v === 'join' || v === 'album' || v === 'recap' || v === 'wguest' || v === 'wtv' || v === 'wfam') return;
  const same = history.state && history.state.v === v && history.state.p === st.p && !!history.state.pl === pl;
  if (!navInit || same) history.replaceState(st, '', url); else history.pushState(st, '', url);
  navInit = true;
}
addEventListener('popstate', async e => {
  const st = e.state; navPop = true;
  try {
    closeSheet(); $('#dlg').hidden = true;
    if (!st || st.v === 'home') { S.project = null; go('home'); }
    else if (st.v === 'vlog') { S.project = null; vSwitch(!!st.pl); go('vlog'); }
    else if (st.v === 'plans') go('plans');
    else if (st.v === 'account') go('account');
    else if (st.v === 'ai') { S.project = null; go('ai'); }
    else if (st.v === 'aivideo') { S.project = null; go('aivideo'); }
    else if (st.v === 'avatar') { S.project = null; go('avatar'); }
    else if (st.v === 'instant') { S.project = null; go('instant'); }
    else if (st.v === 'friends' && st.g) { if (S.ft?.rec.id === st.g) { S.project = null; go('friends'); } else await openFriends(st.g); }
    else if (st.v === 'ftpick' && st.g) { if (S.ft?.rec.id === st.g && S.ft.G) { S.project = null; go('ftpick'); } else await openFriends(st.g); }
    else if (st.p && st.p !== S.project?.id) await openProject(st.p, st.v === 'edit' ? 'review' : st.v);
    else if (S.project) go(st.v === 'edit' && !S.edit ? 'review' : st.v);
    else go('home');
  } finally { navPop = false; }
});
A.home = () => { closeSheet(); S.project = null; go('home'); };

/* ---------- dialogs (built in, since system prompts may be blocked) ---------- */
function dialog(html) { const d = $('#dlg'); d.innerHTML = `<div class="panel" role="dialog" aria-modal="true">${html}</div>`; d.hidden = false; return d; }
function askText(title, value) {
  return new Promise(res => {
    const d = dialog(`<h3>${esc(title)}</h3><input type="text" id="dlgIn" value="${esc(value)}"><div class="row"><button class="btn teal" id="dlgOk">Save</button><button class="btn" id="dlgNo">Cancel</button></div>`);
    const inp = $('#dlgIn'); inp.focus(); inp.select();
    const end = v => { d.hidden = true; res(v); };
    $('#dlgOk').onclick = () => end(inp.value.trim()); $('#dlgNo').onclick = () => end(null); inp.onkeydown = e => { if (e.key === 'Enter') end(inp.value.trim()); if (e.key === 'Escape') end(null); };
  });
}
function confirmDlg(title, body, yes) {
  return new Promise(res => { const d = dialog(`<h3>${esc(title)}</h3><p>${esc(body)}</p><div class="row"><button class="btn danger" id="dlgOk">${esc(yes)}</button><button class="btn" id="dlgNo">Cancel</button></div>`); const end = v => { d.hidden = true; res(v); }; $('#dlgOk').onclick = () => end(true); $('#dlgNo').onclick = () => end(false); $('#dlgNo').focus(); });
}

/* ---------- home ---------- */
async function viewHome() {
  // projects that never got a photo or video aren't kept (older versions saved one on every tap of New trip, Edit photos or Collage)
  const all = await DB.all('projects'), list = all.filter(p => p.items?.length).sort((a, b) => b.created - a.created);
  if (S.view !== 'home') return; // another screen opened while the list loaded (e.g. photos just picked): don't cover it with Home
  for (const p of all) if (!p.items?.length && p.id !== S.project?.id) dropProject(p.id);
  list.forEach(fixPhotoTitle);
  const keep = await keepNoteHTML(list); if (S.view !== 'home') return;
  const copies = projectCopies(list), extra = copies.reduce((n, g) => n + g.length - 1, 0);
  const memo = memoHTML(list), drafts = await vdList(); if (S.view !== 'home') return;
  main.innerHTML = `${remixHTML()}${memo}
  ${inviteWelcomeHTML()}
  ${wrappedHTML()}
  ${qBannerHTML()}
  <section class="band hero"><div class="wrap" style="max-width:620px;margin:0">
    <p class="kicker"><i></i>On-device AI editor · made in India</p>
    <h1>Shoot it. <span class="grad-t">We’ll edit it.</span></h1>
    <p>Drop raw vlog clips or a whole trip. TripEdit cuts the pauses, writes captions in 12 Indian languages, syncs music to the beat and exports ready-to-post Reels, Shorts and Status in minutes.</p>
    <div class="row"><button class="btn primary big" data-act="studio">${ico('studio', 20)} Make a reel</button><button class="btn big onteal" data-act="newTrip">Trip highlights</button></div>
    <p class="small muted" style="margin-top:14px">Free · works in your browser · your videos stay on your phone</p></div>
    ${heroStageHTML()}
  </section>
  ${marqueeHTML()}
  <section class="band" style="padding-top:0"><div class="wrap">
    <div id="vdrafts" ${vdHTML(drafts) ? '' : 'hidden'}>${vdHTML(drafts)}</div>${createHTML()}
  </div></section>
  ${tplHomeHTML()}
  <section class="band" style="padding-top:0"><div class="wrap">
    <h2 style="margin:0 0 10px;font-size:18px">Tools</h2>
    <div class="toolrow">${[['ai', 'All AI tools', 'aiHub'], ['cut', 'Edit video', 'vPlainOpen'], ['cam', 'Teleprompter', 'camOpen'], ['cc', 'Captions', 'studio'], ['cut', 'Cut silences', 'studio'], ['beat', 'Beat sync', 'studio'], ['tag', 'Hashtags', 'studio'], ['wand', 'Enhance', 'photoEdit'], ['erase', 'Remove', 'photoEdit'], ['bg', 'Background', 'photoEdit'], ['instant', 'Instant photo', 'instant']].map(([i, l, a]) => `<button data-act="${a}"><span>${ico(i)}</span>${l}</button>`).join('')}</div>
  </div></section>
  ${ftHomeHTML()}${wallHomeHTML()}
  ${spotHTML()}
  ${aiHTML()}
  ${list.length ? '' : landingHTML()}
  <section class="band" ${list.length || !DB.ok ? '' : 'hidden'}><div class="wrap">
    <div class="row" style="justify-content:space-between;align-items:center"><h2>Your projects</h2>${DB.ok ? '<button class="btn sm ghost" data-act="bkRestore">Restore a backup</button>' : ''}</div>
    ${keep}
    ${extra ? `<div class="note dupn"><span>${copies.length === 1 ? `${plural(copies[0].length, 'project')} on Home are the same ${copies[0][0].collage ? 'collage' : copies[0][0].kind === 'photos' ? 'photo set' : 'trip'} (same photos).` : `${plural(extra, 'project')} on Home are copies of another one (same photos).`} The one you worked on last is kept.</span><button class="btn sm" data-act="delCopies">Remove ${plural(extra, 'copy', 'copies')}</button></div>` : ''}
    ${list.length ? `<div class="cards">${list.map(p => `<div class="card"><h3>${esc(p.title)}</h3><p class="muted small">${p.kind === 'photos' ? (p.collage ? 'Collage · ' : 'Photo edits · ') : p.event ? 'Event · ' : p.outing ? 'Outing · ' : ''}${plural(p.items.filter(i => i.type === 'photo').length, 'photo')}${p.kind === 'photos' ? '' : ' · ' + plural(p.items.filter(i => i.type === 'video').length, 'video')} · started ${new Date(p.created).toLocaleDateString()}</p>${bkLine(p)}<div class="row"><button class="btn teal sm" data-act="open" data-id="${p.id}">Open</button><button class="btn sm" data-act="bkMake" data-id="${p.id}">Back up</button><button class="btn danger sm" data-act="delProject" data-id="${p.id}">Delete</button></div></div>`).join('')}</div>` : '<p class="muted">No trips yet. Your trips stay on this device until you delete them.</p>'}
    ${!DB.ok ? '<p class="note warn">This browser blocks on-device storage here, so progress won’t be kept if you close the page.</p>' : ''}
    ${PRIV}</div></section>
  ${!list.length && DB.ok ? `<section class="band" style="padding-top:0"><div class="wrap"><div class="note dupn"><span>New phone, or TripEdit was cleared? Bring back a project you backed up.</span><button class="btn sm" data-act="bkRestore">Restore a backup</button></div></div></section>` : ''}
  ${list.length ? landingHTML() : ''}`;
  homeFx(); createFx();
  tplHome();
  memoPaint();
}
/* the AI section on home: only what the app really does */
function aiHTML() {
  const f = (i, t, d, tag) => `<div class="aif"><span class="aii">${ico(i)}</span><div><h3>${t}${tag ? ` <em>${tag}</em>` : ''}</h3><p>${d}</p></div></div>`;
  const t = (i, c, h, d) => `<div class="aitile" style="--c:${c}"><span class="aii">${ico(i, 20)}</span><h3>${h}</h3><p>${d}</p></div>`;
  return `<section class="band aisec"><div class="wrap">
    <div class="aihead"><p class="kicker"><i></i>AI inside</p><h2 class="lh">AI does the boring part of editing. <span class="grad-t">You keep the fun part.</span></h2>
    <p class="muted">Most of it runs on your phone, so your videos never leave it. For the heavy edits a phone can’t do well, Premium AI uses a cloud model, and it asks before sending each photo.</p></div>
    <div class="aigrid">
      <div class="aicol free">
        <div class="aitop"><div class="aitag"><span class="dot"></span>On your phone · free · private</div>
          <div class="aichips"><span>${ico('check', 14)}No upload</span><span>${ico('check', 14)}Works offline</span><span>${ico('check', 14)}${price0()}</span></div></div>
        <div class="aicap" aria-hidden="true"><div class="aicap-wave">${'<i></i>'.repeat(14)}</div>
          <div class="aicap-txt"><p class="aicap-l1"><b style="--i:0">चलो</b> <b style="--i:1">Goa</b> <b style="--i:2">चलते</b> <b style="--i:3">हैं!</b></p><p class="aicap-l2">Let’s go to Goa!</p></div>
          <span class="aicap-tag">Live captions · on device</span></div>
        <div class="aitiles">
        ${t('cc', '#2fe0c2', 'Captions in 12 Indian languages', 'Word-by-word captions in Hindi, Hinglish, Tamil, Telugu, Bengali, Marathi and more, plus English subtitles.')}
        ${t('cut', '#ffb03a', 'Cuts pauses and “umm”s', 'Finds silences and filler words in talking clips and cuts them, with punch-in zooms on the jump cuts.')}
        ${t('album', '#5bb8ff', 'Picks your best shots', 'Scores sharpness, faces and duplicates, then builds a balanced album and says why it picked each one.')}
        ${t('beat', '#ff6f9c', 'Edits to the beat', 'Finds the tempo of the music, even your own song, and lands every cut on the beat.')}
        ${t('bg', '#a98bff', 'Cut-outs and backgrounds', 'Separates people from the background on the device, for blur, swaps and tap-to-select.')}
        ${t('tag', '#5fd39a', 'Captions and hashtags to post', 'Writes the post caption from what you said and picks trending hashtags for Instagram, YouTube and Facebook.')}
        </div>
        <div class="row aifoot"><button class="btn teal" data-act="studio">Try Reel Studio free</button><span class="small muted">No sign-in needed. Your videos stay on your phone.</span></div>
      </div>
      <div class="aicol pro"><div class="aitag pro"><span class="dot"></span>Premium AI · cloud · asks first</div>
        ${f('wand', 'New background from a sentence', 'Type “sunset beach in Goa” and AI paints it in behind you.')}
        ${f('erase', 'Remove or replace big objects', 'Strangers, cars, bins: gone, or swapped for something you describe.')}
        ${f('trip', 'Expand the frame', 'Turns a tight shot into a wide one by painting in matching scenery.')}
        ${f('star', 'Restore faces and upscale 4×', 'Brings back detail in old, blurry or heavily cropped photos.')}
        <div class="aidemo" aria-hidden="true"><div class="aiph"><i class="sun"></i><i class="person"></i><span class="scan"></span></div><p class="small muted">“a sunset beach in Goa”</p></div>
        <div class="row"><button class="btn primary" data-act="aiHub">All AI tools</button><button class="btn" data-act="plans">See Premium AI</button></div>
      </div>
    </div></div></section>`;
}
A.newOuting = () => A.newTrip({ outing: true });
A.newEvent = () => A.newTrip({ event: 'wedding' });
A.newTrip = async (d) => { const P = newProject({ outing: !!d?.outing, event: d?.event || null }); S.project = P; S.thumbs.clear(); S.files.clear(); S.out = { reel: null, photos: null }; await saveProject(true); requestPersist(); go('upload'); };
A.open = async d => openProject(d.id);
async function openProject(id, view) {
  const P = await DB.get('projects', id); if (!P) return toast('Trip not found');
  requestPersist();
  fixPhotoTitle(P); S.project = P; S.files.clear(); S.out = { reel: null, photos: null };
  for (const u of S.thumbs.values()) URL.revokeObjectURL(u); S.thumbs.clear();
  for (const u of S.orig.values()) URL.revokeObjectURL(u); S.orig.clear();
  const ents = await DB.entries('thumbs', P.id + ':');
  for (const [k, b] of ents) if (!k.endsWith(':e')) S.thumbs.set(k.slice(P.id.length + 1), URL.createObjectURL(b));
  for (const [k, b] of ents) if (k.endsWith(':e')) { const id = k.slice(P.id.length + 1, -2); if (S.thumbs.has(id)) S.orig.set(id, S.thumbs.get(id)); S.thumbs.set(id, URL.createObjectURL(b)); }
  // a file saved just after this project was left is there, though the project's own record doesn't say so yet
  for (const it of P.items) if (!it.stored && (it.status === 'working' || it.status === 'queued') && await DB.has('blobs', P.id + ':' + it.id).catch(() => false)) it.stored = true;
  for (const it of P.items) if (it.status === 'working' || it.status === 'queued') { it.status = it.stored ? 'queued' : 'error'; if (!it.stored) { it.needsFile = true; it.error = 'Import was interrupted before this file was saved. Add it again to retry.'; } }
  if (P.highlights) curate(P); else regroup(P);
  go(view || (P.lastView === 'edit' && P.kind === 'photos' ? 'photos' : P.lastView) || (P.kind === 'photos' ? 'photos' : P.highlights ? 'review' : 'upload'));
  if (P.items.some(i => i.status === 'queued')) runQueue();
}
A.delCopies = async () => {
  const list = (await DB.all('projects')).filter(p => p.items?.length), copies = projectCopies(list), drop = copies.flatMap(g => g.slice(1));
  if (!drop.length) return go('home');
  if (!await confirmDlg(`Remove ${plural(drop.length, 'copy', 'copies')}?`, `These projects use exactly the same photos as another one. For each, the one you worked on last stays on Home; the ${plural(drop.length, 'copy', 'copies')} and ${drop.length > 1 ? 'their' : 'its'} edits are removed from this device. Files in your photo library aren’t affected.`, 'Remove copies')) return;
  for (const p of drop) { await dropProject(p.id); if (S.project?.id === p.id) { S.project = null; S.files.clear(); } }
  toast(`Removed ${plural(drop.length, 'copy', 'copies')}`); homeStay();
};
A.delProject = async d => {
  const P = await DB.get('projects', d.id); if (!P) return;
  if (!await confirmDlg('Delete this trip?', `“${P.title}” and its ${P.items.length} imported files, edits and exports will be removed from this device. Files in your photo library aren’t affected.`, 'Delete trip')) return;
  await dropProject(d.id);
  if (S.project?.id === d.id) { S.project = null; S.files.clear(); }
  toast('Trip deleted from this device'); homeStay();
};
// after a delete on Home, redraw the list but stay where the person was scrolled (go('home') jumps to the top);
// from a trip's own screen it still goes to Home at the top
async function homeStay() {
  if (S.view !== 'home') return go('home');
  const y = scrollY; await viewHome(); if (S.view === 'home') scrollTo(0, Math.min(y, document.documentElement.scrollHeight - innerHeight));
}
async function dropProject(id) { await DB.delPrefix('blobs', id + ':').catch(() => { }); await DB.delPrefix('thumbs', id + ':').catch(() => { }); await DB.del('projects', id).catch(() => { }); }
async function requestPersist() { try { if (navigator.storage?.persist) S.persist = await navigator.storage.persist(); } catch (e) { } }

/* ---------- upload ---------- */
function counts(P) {
  const c = { total: P.items.length, done: 0, err: 0, queued: 0, photos: 0, videos: 0 };
  for (const i of P.items) { if (i.status === 'done') { c.done++; i.type === 'photo' ? c.photos++ : c.videos++; } else if (i.status === 'error') c.err++; else c.queued++; }
  return c;
}
function viewUpload() {
  const P = S.project;
  const O = !!P.outing, E = !!P.event;
  main.innerHTML = `<section class="band"><div class="wrap" style="max-width:900px">${dscBar('trip')}
    <div class="seg3 kindsw" role="group" aria-label="What is this?"><button data-act="setKind" data-v="trip" aria-pressed="${!O && !E}">${ico('trip', 16)} Trip</button><button data-act="setKind" data-v="outing" aria-pressed="${O}">${ico('cheers', 16)} Outing</button><button data-act="setKind" data-v="event" aria-pressed="${E}">${ico('rings', 16)} Event</button></div>
    <h1>${E ? `Add your ${evName(P).toLowerCase()}` : O ? 'Add your outing' : 'Add your trip'}</h1>
    ${E ? eventSetupHTML(P) : ''}
    <p class="muted upintro"${P.items.length ? ' hidden' : ''}>${E ? 'Select everything: the photographer’s photos and videos (from the pen drive or Drive link) and the family’s phone photos. Thousands are fine. TripEdit splits them into chapters, keeps the best candid moments and makes the album and a highlight film, all on this device.' : O ? 'A dinner, lunch, pub or club night, a few hours with friends or family. Select the photos and clips from it: TripEdit picks the best group and food shots, brightens the dark ones and makes a short 15–30s reel.' : (SPLIT_PICK ? 'Hundreds of photos and videos are fine. TripEdit sorts them by day and place using the time and location saved in each file.' : 'Select everything from the trip at once: hundreds of photos and videos are fine. TripEdit sorts them by day and place using the time and location saved in each file.')}</p>
    ${O ? `<label class="small muted venue">Where was it? <span>(optional, names the album, e.g. “Friday at Toit”)</span><input data-chg="venue" value="${esc(P.venue || '')}" placeholder="Restaurant, pub, someone’s home…" maxlength="40" autocomplete="off"></label>` : ''}
    <div id="pickNote" aria-live="polite">${pickNoteHTML()}</div>
    <div class="prog" id="prog" aria-live="polite"></div>
    <div class="drop${P.items.length ? ' more' : ''}" id="drop">
      ${pickButtons(!P.items.length)}
      ${P.items.length ? '' : SPLIT_PICK ? '' : `<p class="muted small">Or drop files here. You can add more later. Duplicates are ignored.</p>${pickTip()}`}${SPLIT_PICK ? BATCH_TIP : ''}
    </div>

    <div id="days"></div>
    <div class="cta"${P.items.length ? '' : ' hidden'}><button class="btn primary big" data-act="create" id="createBtn">Create my highlights</button><span class="muted small" id="ctaNote"></span></div>
    ${PRIV}</div></section>`;
  const dz = $('#drop');
  dz.ondragover = e => { e.preventDefault(); dz.classList.add('over'); }; dz.ondragleave = () => dz.classList.remove('over');
  dz.ondrop = e => { e.preventDefault(); dz.classList.remove('over'); addFiles([...e.dataTransfer.files]); };
  paintProgress();
}
function paintProgress() {
  const P = S.project, c = counts(P), pct = c.total ? Math.round((c.done + c.err) / c.total * 100) : 0;
  const fails = P.items.filter(i => i.status === 'error');
  $('#prog').innerHTML = c.total ? `
    <div class="row" style="justify-content:space-between"><strong>${c.queued ? `Importing ${c.done + c.err + 1} of ${c.total}…` : `${plural(c.done, 'file')} ready`}</strong><span class="muted small">${plural(c.photos, 'photo')} · ${plural(c.videos, 'video')}${c.err ? ` · <span style="color:var(--warn)">${c.err} need attention</span>` : ''}</span></div>
    <div class="bar" role="progressbar" aria-valuenow="${pct}" aria-valuemin="0" aria-valuemax="100"><span style="width:${pct}%"></span></div>
    ${c.done ? `<div class="strip progstrip">${ready(P).slice(-10).reverse().map(i => img(i.id)).join('')}</div>` : ''}
    ${c.queued ? '<p class="muted small">You can leave this page; progress is saved on this device and picks up when you come back.</p>' : ''}
    ${fails.length ? `<div class="fails">${fails.slice(0, 30).map(i => `<div class="fail"><span><strong>${esc(i.name)}</strong><br><span class="small muted">${esc(i.error)}</span></span>${i.needsFile ? `<button class="btn sm" data-act="repick">Add again</button>` : `<button class="btn sm" data-act="retry" data-id="${i.id}">Retry</button>`}</div>`).join('')}${fails.length > 1 ? `<div class="row"><button class="btn sm" data-act="retryAll">Retry all</button><button class="btn sm ghost" data-act="dropFailed">Remove failed files</button></div>` : ''}</div>` : ''}` : '';
  const btn = $('#createBtn'); btn.disabled = !c.done; $('#ctaNote').textContent = c.queued && c.done ? 'You can start now; the rest join as they finish.' : '';
  if (c.done) { regroup(P); paintDays(); } else $('#days').innerHTML = '';
}
function paintDays() {
  const P = S.project, est = ready(P).filter(i => i.timeSrc === 'file' || i.timeSrc === 'neighbor').length;
  // everything from a few hours of one day: offer the outing version (short reel, night fix) once, unless they chose already
  const hint = !P.outing && !P.event && !P.kindChosen && looksLikeOuting(P) ? `<div class="note dupn"><span>These look like one outing (a few hours on one day). Make it an <b>Outing</b> for a short 20s reel, group and food picks, and brighter night shots?</span><button class="btn sm teal" data-act="setKind" data-v="outing">Make it an outing</button></div>` : '';
  $('#days').innerHTML = `${hint}<h2 style="margin-top:12px">${P.event ? plural(P._days.length, 'chapter') : P.outing && P._days.length === 1 ? esc(P.title) : plural(P._days.length, 'day')}${P._dests.length ? ` · ${plural(P._dests.length, 'place')}` : ''}</h2>
  ${est ? `<p class="note warn">${plural(est, 'file')} had no capture time, so TripEdit estimated it from neighbouring files or the file date. Check the days below and move any strays in Review.</p>` : ''}
  ${P._dests.length ? `<p class="small muted">Places are found from location data in the files. Tap a place to name it (no online lookup is used).</p><div class="row" style="margin-bottom:10px">${P._dests.map(d => `<button class="chip" data-act="renameDest" data-id="${d.id}">${esc(d.name)} · ${d.n}</button>`).join('')}</div>` : '<p class="small muted">No location data found, so the album is organised by day.</p>'}
  ${P.event ? `<p class="small muted">Each ceremony is its own chapter, split where the photos pause for a few hours. Names are a guess from the colours and the time of day: tap one to rename it.</p>${evChapterList(P)}` : ''}
  <div class="days">${P._days.map(d => `<div class="day"><div><strong>${P.event ? `<input class="chapin" data-chg="dayName" data-key="${d.key}" value="${esc(dayLabel(P, d.key))}" list="evChaps" aria-label="Chapter name">` : esc(dayLabel(P, d.key))}</strong><br><span class="small muted">${fmtDay(d.key)}</span></div><div class="strip">${d.items.slice(0, 8).map(i => img(i.id)).join('')}</div><div class="small muted" style="text-align:right">${plural(d.items.length, 'file')}<br>${esc(destLine(P, d))}</div></div>`).join('')}</div>`;
}
/* On iPhone photos and videos are picked separately. WebKit loads the picked files one by one with the Photos screen still open and
   no progress, and drops them all if one fails (WebKit bug 325067: sites see it with 40 to 150 photos). Asking for photos and videos
   together also makes it convert every HEIC photo to JPEG first; asking for "image/*" alone takes them as they are, which is far quicker. */
const pickButtons = first => !SPLIT_PICK ? `<button class="btn ${first ? 'primary big' : ''}" data-act="pick">${first ? 'Choose photos and videos' : 'Add more photos and videos'}</button>`
  : `<div class="row pick2"><button class="btn ${first ? 'primary big' : ''}" data-act="pickPhotos">${first ? 'Choose photos' : 'Add photos'}</button><button class="btn ${first ? 'big' : ''}" data-act="pickVideos">${first ? 'Choose videos' : 'Add videos'}</button></div>`;
const BATCH_TIP = '<p class="small muted pick-tip"><b>Lots of photos?</b> Pick about 30 at a time; each batch joins the same trip. Tap ✓ or Add <b>once</b> and wait: the Photos screen stays open until every photo is ready.</p>';
A.pickVideos = () => $('#picker3').click();
A.pick = () => $('#picker').click(); A.repick = () => $('#repicker').click();
/* ---------- waiting for the phone's photo picker ----------
   After ✓ in the iPhone Photos sheet, iOS gets each video ready (it re-saves it in a format the browser can read) before the page
   receives anything, and the sheet just stays open meanwhile: long videos can take many seconds, and people thought the app had frozen.
   So on phones a "Getting your photos and videos…" bar shows from the tap until the files arrive (or the sheet is cancelled),
   and the Choose buttons say what to expect. */
const PICKW = { el: null, t: null, inp: null };
const phonePick = () => IOS || matchMedia('(pointer:coarse)').matches;
function pickWaitOn(inp) {
  if (!phonePick()) return;
  let el = PICKW.el; if (!el) { el = PICKW.el = document.createElement('div'); el.className = 'pickw'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.appendChild(el); }
  el.innerHTML = `<span class="qk-spin" aria-hidden="true"></span><span><b>Getting your photos and videos from your phone…</b><span class="small">After you tap ✓, long videos take a few seconds each to come through. No need to tap again.</span></span><button class="pickw-x" aria-label="Hide">✕</button>`;
  el.querySelector('.pickw-x').onclick = pickWaitOff; el.hidden = false;
  clearTimeout(PICKW.t); PICKW.t = setTimeout(pickWaitOff, 10 * 60e3);
  PICKW.inp = inp;
}
// listened for on the document in the capture phase, so the file count is read before the picker's own handler clears it
/* ---------- when nothing arrives from the photo picker ----------
   On an iPhone a pick can come to nothing without a word: iOS drops the whole selection when it can't hand over one of the files
   (an iCloud photo that won't download, a video it can't convert), or closes the page to free memory while Photos is open, and the
   reload lands on Home with an empty trip gone. So each trip pick is followed from tap to files: if none come, the trip screen says so,
   offers photos only (a lighter request that skips the video step), and shows a short trail that tells us what happened. */
const PICK = { note: null, t0: 0, trail: [] };
const PICK_KEY = 'tripedit:picking'; // sessionStorage: still there after a reload of this tab
const pickStep = s => { PICK.trail.push(`${s} ${PICK.t0 ? Math.round((Date.now() - PICK.t0) / 1000) + 's' : ''}`.trim()); };
const isTripPick = i => /^(picker[23]?|repicker)$/.test(i.id);
function pickBegin(inp) {
  if (!isTripPick(inp)) return; const P = S.project; PICK.t0 = Date.now(); PICK.trail = []; pickStep(inp.id === 'picker2' ? 'open photos' : inp.id === 'picker3' ? 'open videos' : 'open'); PICK.note = null; paintPickNote();
  try { sessionStorage.setItem(PICK_KEY, JSON.stringify({ t: PICK.t0, outing: !!P?.outing, event: P?.event || null })); } catch { }
}
function pickEnd(inp, n) {
  if (!isTripPick(inp)) return; try { sessionStorage.removeItem(PICK_KEY); } catch { }
  pickStep(n ? `got ${n}` : 'none'); PICK.note = n || !phonePick() || Date.now() - PICK.t0 < 2500 ? null : 'none'; paintPickNote(); // a quick close is someone changing their mind
}
const pickNoteHTML = () => !PICK.note ? '' : `<div class="note warn"><p><b>${PICK.note === 'closed' ? 'Your phone closed TripEdit while Photos was open.' : PICK.note === 'error' ? 'Those files couldn’t be added.' : 'No photos came through from your phone.'}</b></p>
  <p class="small">${PICK.note === 'closed' ? 'That happens when it runs low on memory. Pick again with fewer at a time, about 20.' : 'If you did pick some, the phone dropped them all, usually because one is still in iCloud or the phone is nearly full.'} ${PICK.note === 'none' ? 'Pick about 20 at a time, and tap ✓ or Add only once.' : ''}</p>
  ${PICK.note === 'none' && IOS ? '<p class="small muted">Still nothing? Check free space in Settings › General › iPhone Storage.</p>' : ''}
  <div class="row"><button class="btn sm primary" data-act="pickPhotos">Choose photos only</button><button class="btn sm" data-act="${SPLIT_PICK ? 'pickVideos' : 'pick'}">${SPLIT_PICK ? 'Choose videos' : 'Try again'}</button></div>
  <p class="small muted" data-noi18n>${esc(PICK.trail.join(' · '))} · v__BUILD__</p></div>`;
function paintPickNote() { const el = $('#pickNote'); if (el) el.innerHTML = pickNoteHTML(); }
A.pickPhotos = () => $('#picker2').click();
/* after a reload: was the page closed with the picker open? Then bring the trip screen back and say what happened */
async function pickRecover() {
  let k = null; try { k = JSON.parse(sessionStorage.getItem(PICK_KEY)); sessionStorage.removeItem(PICK_KEY); } catch { }
  if (!k || Date.now() - k.t > 20 * 60e3) return;
  if (S.view === 'home') await A.newTrip({ outing: k.outing, event: k.event });
  PICK.t0 = k.t; PICK.trail = ['open']; pickStep('page reloaded'); PICK.note = 'closed';
  if (S.view === 'upload') paintPickNote(); else if (S.project && S.project.kind !== 'photos') go('upload');
}
async function pickedFiles(e) {
  const inp = e.target, files = [...inp.files]; inp.value = '';
  if (!files.length) return;
  try { if (!S.project) await A.newTrip(); await addFiles(files); if (S.view === 'upload') $('#prog')?.scrollIntoView({ block: 'center' }); } // on a phone the added photos must be on screen, not under the Create button
  catch (x) { console.error(x); pickStep(String(x?.message || x).slice(0, 80)); PICK.note = 'error'; paintPickNote(); }
}
const pickWaitDone = e => {
  if (e.target instanceof HTMLInputElement && e.target.type === 'file') pickEnd(e.target, e.type === 'change' ? e.target.files?.length || 0 : 0);
  if (e.target !== PICKW.inp) return; PICKW.inp = null; const n = e.type === 'change' ? e.target.files?.length : 0;
  if (n && PICKW.el) { PICKW.el.querySelector('b').textContent = `Adding ${plural(n, 'file')}…`; PICKW.el.querySelector('.small').textContent = 'You’ll see each one appear as it’s read.'; clearTimeout(PICKW.t); PICKW.t = setTimeout(pickWaitOff, 1500); } else pickWaitOff();
};
document.addEventListener('change', pickWaitDone, true); document.addEventListener('cancel', pickWaitDone, true);
function pickWaitOff() { clearTimeout(PICKW.t); if (PICKW.el) PICKW.el.hidden = true; }
document.addEventListener('click', e => {
  const i = e.target; if (!(i instanceof HTMLInputElement && i.type === 'file' && /image|video/.test(i.accept || ''))) return;
  if (fmtTipDue(i)) { e.preventDefault(); e.stopImmediatePropagation(); fmtTip(i); return; }
  pickBegin(i); pickWaitOn(i);
}, true);
/* ---------- iPhone: "Format: Current" before the Photos sheet ----------
   For a page that takes videos, Safari opens the Photos sheet in its "most compatible" format, so iOS converts every video it
   thinks the browser can't play (HEVC/HDR -> H.264), one at a time, before the page gets anything: 12 clips took 92 s on Wi-Fi
   (Dec 19). The person can switch that off inside the sheet (⋯ > Options > Format: Current), which made the same pick near-instant;
   a web page can't set it (asking for image/* gets "current" but then WebKit re-saves every video itself, see MEDIA_ACCEPT).
   So the first time an iPhone user opens a picker that takes videos, a card shows how, and its button opens the sheet.
   After that the line under the Choose buttons (pickTip) keeps the tip, with "Show me how" to see the card again. */
const FMT_TIP = 'tripedit:fmtTip';
let fmtPass = null; // the input the card itself is opening: let that click through
const fmtSeen = () => { try { return !!localStorage.getItem(FMT_TIP); } catch { return true; } };
// the Photos sheet has its Format option from iOS 17 (iOS 17: "Options" at the bottom left; later ones: a ⋯ or options button
// at the bottom). Safari 26 freezes the OS number in its user agent at 18_x, so its own Version/ number counts too; iPads
// say they are Macs and are taken as new.
const IOS_VER = (() => { const u = navigator.userAgent, os = /OS (\d+)_/.exec(u), sv = /Version\/(\d+)/.exec(u); return Math.max(os ? +os[1] : 0, sv ? +sv[1] : 0) || 99; })();
const FMT_OPT = IOS && IOS_VER >= 17;
const SPLIT_PICK = FMT_OPT; // from iOS 17, which also reads HEIC photos; older iPhones keep the one button and get JPEG
const fmtTipDue = i => FMT_OPT && i !== fmtPass && /video/.test(i.accept || '') && !fmtSeen();
function fmtTip(inp) {
  const d = dialog(`<div class="fmt-tip"><h3>Add videos in seconds</h3>
    <p class="small">Change one setting in the iPhone Photos screen <b>before you tap ✓ or Add</b>. Without it, your iPhone converts every video first, which can take a minute or more.</p>
    <ol class="fmt-steps">
      <li><span class="fmt-vis" aria-hidden="true"><i class="fv-dot on">⋯</i><i class="fv-pill"></i><i class="fv-dot">⌕</i></span><span><b>1.</b> Tap <b>⋯</b> or <b>Options</b> at the bottom of the screen</span></li>
      <li><span class="fmt-vis" aria-hidden="true"><i class="fv-menu on">Options <em>›</em></i></span><span><b>2.</b> If you see a menu, tap <b>Options</b></span></li>
      <li><span class="fmt-vis fv-list" aria-hidden="true"><i>Automatic</i><i class="on">Current ✓</i><i>Most Compatible</i></span><span><b>3.</b> Under Format, choose <b>Current</b></span></li>
    </ol>
    <p class="small muted">Then pick your photos and videos as usual. They keep their full quality. If adding gets slow again, check it’s still on Current.</p>
    <div class="row">${inp ? '<button class="btn primary" id="fmtGo">Open Photos</button><button class="btn ghost" id="fmtNo">Not now</button>' : '<button class="btn primary" id="fmtGo">Got it</button>'}</div></div>`);
  try { localStorage.setItem(FMT_TIP, String(Date.now())); } catch { }
  const shut = () => { d.hidden = true; };
  $('#fmtGo').onclick = () => { shut(); if (!inp) return; blessVideos(); fmtPass = inp; try { inp.click(); } finally { fmtPass = null; } };
  const no = $('#fmtNo'); if (no) no.onclick = shut;
  $('#fmtGo').focus();
}
A.fmtTip = () => fmtTip(null);
const pickTip = () => !IOS ? '' : FMT_OPT ? '<p class="small muted pick-tip">iPhone tip: videos come in much faster if you set <b>⋯ › Options › Format</b> to <b>Current</b> in the Photos screen, before you tap ✓ or Add. <button class="linkish" data-act="fmtTip">Show me how</button></p>'
  : '<p class="small muted pick-tip">On iPhone, the Photos screen stays open for a moment after you tap Add or ✓ while it gets videos ready. That’s normal: just wait for it to close.</p>';
$('#picker').onchange = pickedFiles; $('#picker2').onchange = pickedFiles; $('#picker3').onchange = pickedFiles;
$('#repicker').onchange = pickedFiles;
A.retry = d => { const it = itemById(d.id); it.status = 'queued'; it.error = null; runQueue(); refresh(); };
A.retryAll = () => { S.project.items.forEach(i => { if (i.status === 'error' && !i.needsFile) { i.status = 'queued'; i.error = null; } }); runQueue(); refresh(); };
A.dropFailed = () => { const P = S.project; const gone = P.items.filter(i => i.status === 'error'); P.items = P.items.filter(i => i.status !== 'error'); gone.forEach(i => { DB.del('blobs', P.id + ':' + i.id); }); saveProject(); refresh(); };
/* Trip or Outing: the same steps, a different album and reel (outing.js) */
A.setKind = d => {
  const P = S.project; if (!P) return;
  if (d.v === 'event') { if (!P.event) { stopPreview(); setEvent(P, 'wedding'); saveProject(); refresh(); if (P.highlights) toast('Now an event: chapters, candid picks and a highlight film'); } return; }
  const on = d.v === 'outing', wasEv = !!P.event; unsetEvent(P);
  if (!!P.outing !== on || !P.kindChosen || wasEv) { stopPreview(); setOuting(P, on); saveProject(); refresh(); if (P.highlights) toast(on ? 'Now an outing: short reel, group and food picks, night fix' : 'Now a trip: day-by-day album and a 45s reel'); }
};
A.venue = (d, el) => { const P = S.project; P.venue = el.value.trim().slice(0, 40); if (!P.titleEdited && ready(P).length) { regroup(P); paintDays(); } saveProject(); };
A.renameDest = async d => { const P = S.project, cur = P._destName.get(d.id); const v = await askText('Name this place', cur); if (v) { P.names.dest[d.id] = v; saveProject(); if (P.highlights) curate(P); else regroup(P); refresh(); } };
A.create = () => {
  const P = S.project; P.highlights = true; curate(P);
  // duplicates or repeated takes to sort out first: show the Best shots step, then make the reel from the picks
  if (P._groups.length || needFaces(P).length) { saveProject(true); go('best'); return; }
  remakeReel(P); saveProject(true); go('review');
  toast(`Picked ${P._picks.length} photos${P._picks.length ? ` and planned a ${Math.round(reelLength(P))}s reel` : ''}`);
};

/* ---------- review: album and reel together ---------- */
function bgProgress() { const c = counts(S.project); return c.queued ? `<div class="note">Still importing ${c.queued} more files… picks update when they finish. <div class="bar" style="margin-top:6px"><span style="width:${Math.round(c.done / c.total * 100)}%"></span></div></div>` : ''; }
function viewReview() {
  const P = S.project; if (!P._picks) curate(P);
  if (!P.reel) { remakeReel(P); saveProject(); } // e.g. opened from the steps bar before Best shots made one
  reelCuts(P);
  const ph = ready(P).filter(i => i.type === 'photo').length, vd = ready(P).filter(i => i.type === 'video').length;
  const secs = albumSections(P), skipped = ready(P).filter(i => i.type === 'photo' && !i._pick);
  main.innerHTML = `<section class="band"><div class="wrap">${dscBar('trip')}
    <div id="bgprog">${bgProgress()}</div>
    <input class="titleIn" data-inp="title" value="${esc(P.title)}" aria-label="Album title">
    <p class="muted">${tripRange(P)} · ${plural(P._picks.length, 'photo')} picked from ${ph}${vd ? `, ${plural(vd, 'clip')}` : ''} · ${plural(P._days.length, P.event ? 'chapter' : 'day')}${P._dests.length ? `, ${plural(P._dests.length, 'place')}` : ''}. Tap any photo to swap, lock, enhance or crop it.</p>
    ${P.event ? evReviewHTML(P) : ''}
    ${P._groups?.length ? `<p><button class="btn sm" data-act="go" data-v="best">${STAR} Best shots · ${plural(P._groups.length, 'group')} of similar photos</button></p>` : ''}
    <div class="review">
      <div class="reelcol">${reelPanel(P)}</div>
      <div>
        ${pplHTML(P)}
        <div class="cover">${P._cover ? `<button class="open" data-act="sheet" data-id="${P._cover}" style="border:0;padding:0;width:100%;cursor:pointer;background:none">${img(P._cover, 'Album cover')}</button><span class="chip lbl">Cover · tap a photo and choose “Make cover” to change</span>` : '<p class="empty">No photos picked yet.</p>'}</div>
        <h2>Carousel <span class="muted small">(${P._carousel.length} for social posts)</span></h2>
        <div class="carousel">${P._carousel.map(id => `<button data-act="sheet" data-id="${id}">${img(id)}</button>`).join('')}</div>
        ${secs.map(s => `<section class="sec"><div class="sechead"><input data-chg="dayName" data-key="${s.day.key}" value="${esc(dayLabel(P, s.day.key))}" aria-label="Section name"${P.event ? ' list="evChaps"' : ''}><span class="small muted">${fmtDay(s.day.key)}${s.day.dests.length ? ' · ' : ''}${s.day.dests.map(id => `<button class="chip" data-act="renameDest" data-id="${id}">${esc(P._destName.get(id))}</button>`).join(' ')} · ${plural(s.items.length, 'pick')} of ${s.day.items.filter(i => i.type === 'photo').length}</span></div>
          <div class="grid">${s.items.map(i => tile(i)).join('')}</div></section>`).join('')}
        <details class="skipped"><summary>Skipped photos (${skipped.length}) — tap one to restore it</summary>
          <div class="grid" style="margin-top:10px">${skipped.sort((a, b) => a.time - b.time).map(i => tile(i, true)).join('')}</div></details>
      </div>
    </div>
    <div class="cta"><button class="btn primary big" data-act="go" data-v="share">Continue to Share</button></div>
  </div></section>`;
  bindPlayer(); mountSongTrim(P); runSoundCheck(P); runStab(P); tripTplLoad(); paintFaces(main); runPeopleCheck(P);
}
function tile(i, dim) {
  return `<div class="tile ${dim ? 'dim' : ''}"><button class="open" data-act="sheet" data-id="${i.id}" aria-label="Open ${esc(i.name)}">${img(i.id, i.name)}</button>
  <span class="why">${esc(dim ? i._skip : i._why)}</span>
  ${i.timeSrc === 'file' || i.timeSrc === 'neighbor' ? '<span class="chip warn est">Time estimated</span>' : ''}
  <span class="tb">${dim ? `<button data-act="restore" data-id="${i.id}" aria-label="Restore" title="Restore">↺</button>` : `<button data-act="lock" data-id="${i.id}" aria-pressed="${!!i.locked}" aria-label="Must include" title="Must include">${STAR}</button>`}</span></div>`;
}
function reelPanel(P) {
  const segs = P.reel?.segs || [], len = reelLength(P), st = P.settings;
  const opt = (k, v, l) => `<button data-act="set" data-k="${k}" data-v="${v}" aria-pressed="${String(st[k]) === String(v)}">${l}</button>`;
  const cuts = reelCuts(P), R = P.reel || {}, from = R.changes ? `Changed from the other edit${cuts.length > 2 ? 's' : ''}: ${R.changes.map(c => CHANGE_TEXT[c]).join(', ')}.` : '';
  const mt = mapTime(P);
  return `<h2>Highlight reel <span class="muted small">${Math.round(len)}s${mt ? ` + ${Math.round(mt)}s map` : ''} · ${segs.length} shots${R.photoOnly ? ' · slideshow' : ''}</span></h2>
  ${P.reelStale ? '<p class="note">Your picks changed. Tap Update to rebuild your edits with them; locked picks are kept.</p>' : ''}
  ${fmtPreviewHTML(P)}
  <div class="cuts" role="tablist" aria-label="Edits of this reel">${cuts.map((c, i) => `<button role="tab" class="chip" data-act="cutPick" data-i="${i}" aria-selected="${i === P.cutAt}">${c.approved ? '✓ ' : ''}${cuts.length > 1 ? `${i + 1} · ` : ''}${esc(c.name || 'Classic')}</button>`).join('')}<button class="btn sm teal" data-act="tryEdit" id="tryEdit">↻ Try another edit</button></div>
  ${R.summary ? `<p class="small muted cutsum">${esc(R.summary)}.${from ? ' ' + from : ''}</p>` : ''}
  ${cuts.length > 1 ? `<p class="small cutkeep"><span class="muted">Preview each edit; the one selected is the one exported.</span> <button class="btn sm" data-act="cutDel">Remove this version</button> <button class="btn sm" data-act="cutKeep">Keep only this edit</button></p>` : ''}
  ${P.outing ? '' : tripTplHTML(P)}
  ${P.group ? ftDirHTML(P) : `<details class="dirmore"><summary class="small"><b>Pick a story direction</b> <span class="muted">· ${directionsFor(P).map(([k]) => EDITS[k].name).join(", ")}</span></summary>${dirHTML(P)}</details>`}
  <div class="seglabel" style="margin-top:8px"><span>Tap a shot to trim, move or remove it</span><span>${segs.filter(s => itemById(s.id)?.type === 'video').length} clips</span></div>
  ${(() => { const inR = new Set(segs.map(s => s.id)), out = [...(P._picks || []), ...ready(P).filter(i => i.type === 'video' && !i.excluded)].filter(i => !inR.has(i.id)); return out.length ? `<details class="notin"><summary class="small">Not in this version (${out.length}) · tap one to add it</summary><div class="seg">${out.sort((a, b) => a.time - b.time).map(i => `<button data-act="sheet" data-id="${i.id}" aria-label="Add ${esc(i.name)}">${img(i.id)}${i.type === 'video' ? '<span class="v">clip</span>' : ''}</button>`).join('')}</div></details>` : ''; })()}
  <div class="seg" id="segs">${segs.map((s, k) => { const it = itemById(s.id); return it ? `<button data-act="sheet" data-id="${s.id}" data-seg="${k}" aria-label="Shot ${k + 1}">${img(s.id)}${it.type === 'video' ? '<span class="v">clip</span>' : ''}${it.locked ? '<span class="lk">★</span>' : ''}<small>${s.dur.toFixed(1)}s</small></button>` : ''; }).join('')}</div>
  <button class="btn teal reeled" data-act="reelToEditor">${ico('cut', 18)} Open in Video editor</button><p class="small muted" style="margin:6px 0 0">Same reel, with every tool: stickers, text, effects, drawing, sound. This one stays as it is.</p>
  ${timelineHTML(P)}
  ${smartHTML(P)}
  ${stopsHTML(P)}
  ${sndHTML(P)}
  ${voHTML(P)}
  <div class="opts">
    <div class="seg3" role="group" aria-label="Length">${(P.event ? EVENT_LENS : P.outing ? OUTING_LENS : [30, 45, 60]).map(n => opt('reelLen', n, n >= 60 ? n / 60 + ' min' : n + 's')).join('')}</div>${P.event && st.reelLen > 180 ? '<p class="small muted">Over 3 minutes: export it in Landscape for TV, YouTube or WhatsApp. Reels and Shorts stop at 3 minutes.</p>' : ''}
    <label class="small muted">Sound<select data-chg="sound"><option value="music" ${st.sound === 'music' ? 'selected' : ''}>Music</option><option value="mix" ${st.sound === 'mix' ? 'selected' : ''}>Music + clip sound</option><option value="clip" ${st.sound === 'clip' ? 'selected' : ''}>Original clip sound only</option><option value="none" ${st.sound === 'none' ? 'selected' : ''}>No sound</option></select></label>
    ${st.sound === 'music' || st.sound === 'mix' ? `<label class="small muted">Track (${Object.keys(STYLES).length} originals made on this device, free songs, or your own song)<select data-chg="style">${trackOptions(st.style, `<optgroup label="Your music"><option value="own" ${st.style === 'own' ? 'selected' : ''}>${st.songName ? (st.songLib ? 'Free song: ' : 'My song: ') + esc(st.songName) : 'Song from my phone…'}</option>${st.songName ? '<option value="newsong">Choose a different song…</option>' : ''}${songLibOn() ? '<option value="lib">Free song library…</option>' : ''}</optgroup>`)}</select></label>${st.style === 'own' ? (st.songLib ? `<p class="small muted">${esc(songCredit(st.songLib))}. Free to post anywhere; this line goes in your caption. Cuts are timed to its beat.</p>` : '<p class="small muted">Use only songs you own or have a licence for. Cuts are timed to its beat.</p>') : ''}<p class="small muted"><button class="linkish" data-act="mySongs">🎵 Use a song from my phone</button>${songLibOn() ? ' or <button class="linkish" data-act="songLib">browse free songs</button> you can post anywhere' : ''}.</p>${st.style === 'own' && st.songName ? '<div class="songpart"><span class="small muted">Part of the song to use</span><div id="songTrim"></div><div class="row" style="justify-content:space-between"><span class="small muted">Drag the yellow box along the song.</span><button class="btn sm ghost" data-act="songHear">▶ Hear this part</button></div></div>' : ''}` : ''}
    ${mapIntroHTML(P)}
    <label class="sw"><input type="checkbox" data-chg="titles" ${st.titles ? 'checked' : ''}> ${P.event ? 'Show the event’s name and chapter titles' : P.outing ? 'Show the outing’s name and place' : 'Show trip, day and place titles'}</label>
    ${P.reelStale ? '<button class="btn teal" data-act="regen">Update with new picks</button>' : ''}
  </div>`;
}
function bindPlayer() {
  const P = S.project; if (S.fmt === 'carousel') return paintCrops(P._carousel || [], 4 / 5);
  const c = $('#pv'); if (!c) return;
  const it = P.reel?.segs[0] && itemById(P.reel.segs[0].id);
  const ctx = c.getContext('2d'); ctx.fillStyle = '#141722'; ctx.fillRect(0, 0, c.width, c.height);
  if (it) { const im = new Image(); im.onload = () => { const cr = it.crop || { fx: it.m.fx, fy: it.m.fy }, r = cropRect(im.naturalWidth, im.naturalHeight, c.width / c.height, cr); ctx.drawImage(im, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height); }; im.src = thumb(it.id); }
}
A.playPv = async () => {
  const b = $('#ppBtn'); if (S.player) { S.player.stop(); S.player = null; b.textContent = 'Play preview'; return; }
  const P = S.project; if (!P.reel?.segs.length) return toast('Nothing to play yet');
  sndStop(); const pl = S.player = new ReelPlayer($('#pv'), P, { ty: fmtOf(S.fmt).ty }); b.textContent = 'Stop';
  const segBtns = $$('#segs button');
  await pl.play({ onSeg: i => segBtns.forEach((x, k) => x.classList.toggle('on', k === i)) }).catch(e => toast('Preview failed: ' + e.message));
  if (S.player === pl) { S.player = null; b.textContent = 'Play preview'; }
};
A.set = d => { const P = S.project; P.settings[d.k] = isNaN(+d.v) ? d.v : +d.v; if (d.k === 'reelLen') remakeReel(P); saveProject(); refresh(); };
A.sound = (d, el) => { S.project.settings.sound = el.value; saveProject(); refresh(); };
A.style = (d, el) => {
  const P = S.project, v = el.value;
  if (v === 'lib') { el.value = P.settings.style; return A.songLib(); }
  if (v === 'newsong' || (v === 'own' && !P.settings.songName)) { el.value = P.settings.style; return A.mySongs(); }
  P.settings.style = v; P.settings.styleUser = true; saveProject(); refresh();
};
/* the creator's own song for the trip reel: kept on this device with the trip, beat found so cuts land on it */
async function useSong(f, lib, buf) {
  if (!f) return; const P = S.project; toast('Reading the song…');
  try {
    const ab = buf || await mySongDecode(f), bt = vDetectBeat(ab);
    let saved = true; try { await mySongWait(DB.put('blobs', P.id + ':song', f)); } catch (e) { saved = false; } // storage trouble: the song still works until the page is closed
    S.song = { id: P.id, buf: ab };
    Object.assign(P.settings, { style: 'own', songName: lib ? lib.t : f.name, songLib: lib || null, songBpm: bt.bpm, songPhase: bt.phase, songStart: 0 }); saveProject(); refresh();
    toast(saved ? `Song ready · about ${Math.round(bt.bpm)} BPM` : 'Song ready, but this phone couldn’t save it. Make your reel before closing TripEdit.', saved ? 2600 : 6000);
  } catch (e) { toast('That audio file couldn’t be read here.'); }
}
/* a free song from the library (src/songs.js) */
/* a song already on the phone (src/mysongs.js) */
A.mySongs = async () => { const P = S.project, r = await mySongsOpen(); if (r && S.project === P) await useSong(r.file, null, r.buf); };
A.songLib = async () => { const P = S.project, r = await songLibOpen(); if (r && S.project === P) await useSong(r.file, r.lib); };
// which part of your own song the trip reel uses: a reel-long box slid along the song's waveform (settings.songStart).
// Playback starts on the beat nearest that point so cuts still land on the beat.
const tripReelLen = P => Math.max(3, (P.reel?.segs || []).reduce((t, s) => t + (s.dur || 0), 0) || P.settings.reelLen || 30);
function songStartAt(P, buf) {
  const st = P.settings, ph = st.songPhase || 0, want = st.songStart || 0; if (!want) return ph;
  const b = st.songBpm ? 60 / st.songBpm : 0, at = b ? ph + Math.round((want - ph) / b) * b : want;
  return clamp(at, 0, Math.max(0, (buf?.duration || at + 1) - 1));
}
async function mountSongTrim(P) {
  const host = $('#songTrim'); if (!host) return; const buf = await songBuffer(P).catch(() => null); if (!buf || !host.isConnected) return;
  const len = Math.min(tripReelLen(P), buf.duration), a0 = Math.min(P.settings.songStart || 0, Math.max(0, buf.duration - len));
  trimBar(host, { total: buf.duration, a: a0, b: a0 + len, min: len, max: len, fixed: true, label: 'Part of the song', draw: cv => trimWave(cv, buf),
    onChange: a => { a = +a.toFixed(2); if (Math.abs(a - (P.settings.songStart || 0)) < 0.01) return; P.settings.songStart = a; saveProject(); songHearPart(buf, songStartAt(P, buf), Math.min(4, len)); } });
}
let songHearSrc = null;
function songHearPart(buf, at, len) { try { songHearSrc?.stop(); } catch (e) { } const ac = new AudioContext(), s = ac.createBufferSource(); s.buffer = buf; s.connect(ac.destination); s.start(0, at, len); s.onended = () => { ac.close(); if (songHearSrc === s) songHearSrc = null; }; songHearSrc = s; }
A.songHear = async () => { const P = S.project, buf = await songBuffer(P).catch(() => null); if (buf) songHearPart(buf, songStartAt(P, buf), Math.min(8, tripReelLen(P), buf.duration)); };
async function songBuffer(P) {
  if (S.song?.id === P.id) return S.song.buf;
  const b = await DB.get('blobs', P.id + ':song'); if (!b) return null;
  const buf = await mySongDecode(b); S.song = { id: P.id, buf }; return buf;
}
A.titles = (d, el) => { S.project.settings.titles = el.checked; saveProject(); };
A.title = (d, el) => { S.project.title = el.value; S.project.titleEdited = true; saveProject(); };
A.dayName = (d, el) => { const P = S.project; const v = el.value.trim(); if (v) P.names.day[d.key] = v; else delete P.names.day[d.key]; saveProject(); };
A.regen = () => { const P = S.project; stopPreview(); remakeReel(P); saveProject(); refresh(); toast('Edits updated · locked picks kept'); };
/* another cut of the same trip, beside the current one: different opener, order, pacing or story */
const MAX_CUTS = 8;
/* story directions the person picks: each makes its own version beside the saved ones */
function dirHTML(P) {
  const cur = P.reel || {};
  return `<div class="ftdir"><p class="small"><b>Story direction</b> <span class="muted">· each one makes a new version; your saved versions stay</span></p>
    <div class="ftdirs">${directionsFor(P).map(([k, d]) => `<button class="ftd ${cur.edit === k ? 'on' : ''}" data-act="dirPick" data-k="${k}" aria-pressed="${cur.edit === k}"><b>${EDITS[k].name}</b><span class="small muted">${d}</span></button>`).join('')}</div></div>`;
}
const cutsFull = P => { if (reelCuts(P).length < MAX_CUTS) return false; toast(`You have ${MAX_CUTS} versions. Remove one you don’t need to make another.`); return true; };
A.dirPick = d => {
  const P = S.project; if (!P?.reel || !EDITS[d.k]) return; stopPreview();
  const cuts = reelCuts(P), mine = cuts.filter(c => c.edit === d.k);
  if (mine.length && P.reel.edit !== d.k) { const c = mine[mine.length - 1]; setReel(P, c, cuts.indexOf(c)); saveProject(); refreshKeep(); return toast(`Showing your ${EDITS[d.k].name} version. Tap it again for another take.`); }
  if (cutsFull(P)) return;
  // a new opener every time, and at least two of opening, order, pacing and structure different from every saved version
  const seed0 = Math.max(...cuts.map(c => c.seed || 1)) + 1;
  const avoidOpen = cuts.flatMap(c => [c.open, c.segs[0]?.id]).filter(Boolean), avoidClose = cuts.map(c => c.close).filter(Boolean);
  let r = null, best = -1;
  for (let t = 0; t < 6; t++) {
    const q = planReel(P, seed0 + t * 37, { edit: d.k, avoidOpen, avoidClose }); if (!q.segs.length) return toast('Add more photos or clips first');
    const m = Math.min(...cuts.map(c => cutChanges(c, q).length)); if (m > best) { best = m; r = q; } if (m >= 2) break;
  }
  if (best < (mine.length ? 2 : 1)) return toast('This trip has no other clearly different take in this direction yet.');
  Object.assign(r, { changes: cutChanges(P.reel, r), avoidOpen, avoidClose }); cuts.push(r);
  setReel(P, r, cuts.indexOf(r)); saveProject(); refreshKeep(); toast(`New version: ${r.name}`);
};
A.cutDel = async () => {
  const P = S.project, cuts = reelCuts(P), cur = P.reel; if (cuts.length < 2) return;
  if (cur.approved && !(await confirmDlg('Remove the approved version?', 'This is the approved reel. Your other versions stay.', 'Remove'))) return;
  stopPreview(); cuts.splice(P.cutAt, 1); setReel(P, cuts[Math.max(0, P.cutAt - 1)], Math.max(0, P.cutAt - 1)); saveProject(); refreshKeep(); toast('Version removed');
};
function stopPreview() { if (S.player) { S.player.stop(); S.player = null; } }
A.tryEdit = () => {
  const P = S.project; stopPreview(); const r = tryAnotherEdit(P);
  if (cutsFull(P)) return;
  if (!r) return toast('These photos have no more clearly different edits. Add more photos or clips, or change the length.');
  const cuts = reelCuts(P); cuts.push(r);
  setReel(P, r, cuts.indexOf(r)); saveProject(); refreshKeep();
  toast(`New edit: ${r.name} · new ${r.changes.map(c => CHANGE_TEXT[c]).join(', ')}`);
};
A.cutPick = d => { const P = S.project, cuts = reelCuts(P), i = +d.i; if (!cuts[i] || i === P.cutAt) return; stopPreview(); setReel(P, cuts[i], i); saveProject(); refreshKeep(); };
A.cutKeep = () => { const P = S.project; stopPreview(); const ap = P.cuts?.find(c => c.approved && c !== P.reel); P.cuts = ap ? [ap, P.reel] : [P.reel]; P.cutAt = P.cuts.indexOf(P.reel); saveProject(); refreshKeep(); toast(ap ? 'Kept this edit and the approved one' : 'Kept this edit'); };
function changed(msg) { const P = S.project; curate(P); P.reelStale = true; saveProject(); if (msg) toast(msg); }
A.lock = d => { const it = itemById(d.id); it.locked = !it.locked; if (it.locked) it.excluded = false; changed(it.locked ? 'Marked must-include' : 'No longer must-include'); refreshKeep(); };
A.restore = d => { const it = itemById(d.id); it.excluded = false; it.locked = true; it.restored = true; changed('Restored and marked must-include'); refreshKeep(); };
A.skip = d => { const it = itemById(d.id); it.excluded = true; it.locked = false; it.restored = false; changed('Skipped'); refreshKeep(); closeSheet(); };
A.swap = d => {
  const P = S.project, cur = itemById(d.id), alt = itemById(d.alt), g = P._groups?.find(x => x.items.includes(cur));
  if (g && !g.keep.includes(cur)) useTake(P, g, alt);
  else { // a take kept in addition to the pick: hand its place to the other take
    alt.gkeep = true; alt.excluded = false; cur.gkeep = false; if (cur.locked) { alt.locked = true; cur.locked = false; }
    allCuts(P).forEach(c => c.segs.forEach(s => { if (s.id === cur.id) s.id = alt.id; }));
  }
  changed('Swapped · your choice is kept'); closeSheet(); refreshKeep();
};
A.cover = d => { S.project.coverId = d.id; curate(S.project); saveProject(); toast('Cover updated'); closeSheet(); refreshKeep(); };
A.carousel = d => { const P = S.project; const l = [...P._carousel]; const i = l.indexOf(d.id); if (i >= 0) l.splice(i, 1); else l.push(d.id); P.carouselIds = l; curate(P); saveProject(); openSheet(d.id); refreshKeep(); };
A.move = d => {
  const P = S.project; const sec = albumSections(P).find(s => s.items.some(i => i.id === d.id)); if (!sec) return;
  const ids = sec.items.map(i => i.id), i = ids.indexOf(d.id), j = i + (+d.dir); if (j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  const all = albumSections(P).flatMap(s => s.day.key === sec.day.key ? ids : s.items.map(x => x.id)); P.albumOrder = all; saveProject(); openSheet(d.id); refreshKeep();
};
A.moveDay = (d, el) => { const it = itemById(d.id); it.dayOverride = el.value || null; changed('Moved to ' + (el.value ? dayLabel(S.project, el.value) : 'its original day')); openSheet(d.id); refreshKeep(); };
A.enh = (d, el) => { const it = itemById(d.id); it.enhOff = !el.checked; saveProject(); };
A.cc = (d, el) => { const it = itemById(d.id); it.ccOff = !el.checked; saveProject(); };
A.segMove = d => { const P = S.project, k = +d.seg, j = k + (+d.dir), s = P.reel.segs; if (j < 0 || j >= s.length) return; tlSnap(P); [s[k], s[j]] = [s[j], s[k]]; saveProject(); closeSheet(); refreshKeep(); };
A.segDel = d => { const P = S.project; tlSnap(P); P.reel.segs.splice(+d.seg, 1); saveProject(); closeSheet(); refreshKeep(); toast('Removed from reel'); };
A.segAdd = d => { const P = S.project, it = itemById(d.id); tlSnap(P); const at = P.reel.segs.findIndex(s => itemById(s.id)?.time > it.time); const g = { id: it.id, dur: it.type === 'video' ? (it.trim?.len ?? it.seg.len) : 2, in: it.type === 'video' ? (it.trim?.in ?? it.seg.in) : 0, title: false }; if (at < 0) P.reel.segs.push(g); else P.reel.segs.splice(Math.max(1, at), 0, g); saveProject(); closeSheet(); refreshKeep(); toast('Added to reel'); };
function setTrim(it, tin, tl) {
  const P = S.project; tl = +tl.toFixed(2);
  it.trim = { in: +Math.min(tin, Math.max(0, it.dur - tl)).toFixed(2), len: tl }; if (P.reel) P.reel.edited = true;
  P.reel?.segs.forEach(s => { if (s.id === it.id) { s.in = it.trim.in; s.dur = it.trim.len; } });
  const v = $('#sheetVid'); if (v) v.currentTime = it.trim.in; saveProject();
}
// re-render in place: keeps the scroll position and any section the person has open (a background check, like People
// finishing, can refresh the screen while they're reading another panel)
function refreshKeep() {
  const y = scrollY, key = d => d.id || d.className, open = new Set([...document.querySelectorAll('#main details[open]')].map(key));
  refresh(); for (const d of document.querySelectorAll('#main details')) if (open.has(key(d))) d.open = true; scrollTo(0, y);
}

/* ---------- item sheet ---------- */
function closeSheet() { const s = $('#sheet'); s.hidden = true; s.innerHTML = ''; vqClosed(); }
A.closeSheet = closeSheet;
$('#sheet').addEventListener('click', e => { if (e.target.id === 'sheet') closeSheet(); });
document.addEventListener('keydown', e => { if (e.key === 'Escape') { closeSheet(); $('#dlg').hidden = true; } });
A.sheet = d => openSheet(d.id, d.seg);
function openSheet(id, seg) {
  const P = S.project, it = itemById(id); if (!it) return; const s = $('#sheet');
  const alts = it._cl ? ready(P).filter(x => x._cl === it._cl && x.id !== it.id) : [];
  const inReel = (P.reel?.segs || []).findIndex(g => g.id === id); const sk = seg != null ? +seg : inReel;
  const dayOpts = P._days.map(d => `<option value="${d.key}" ${d.key === it._day ? 'selected' : ''}>${esc(dayLabel(P, d.key))} · ${fmtDay(d.key)}</option>`).join('');
  const est = it.timeSrc === 'file' || it.timeSrc === 'neighbor';
  const status = it._pick ? `<span class="chip">${it.type === 'video' ? 'In reel pool' : 'Picked'}</span> ${esc(it._why)}` : `<span class="chip warn">Skipped</span> ${esc(it._skip)}`;
  s.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-label="Photo details">
    <div class="row" style="justify-content:space-between;margin-bottom:8px"><strong>${esc(dayLabel(P, it._day))} · ${fmtTime(it.time)}${est ? ' <span class="chip warn">time estimated</span>' : ''}</strong><button class="btn ghost sm" data-act="closeSheet" aria-label="Close">Close</button></div>
    ${it.type === 'photo' ? `<div class="cmp" id="cmp"><img id="cmpA" src="${S.orig.get(id) || thumb(id)}" alt=""><canvas class="after" id="cmpB"></canvas><span class="split" id="cmpS"></span><span class="tag" style="left:8px">Original</span><span class="tag" style="right:8px">${it.edit ? 'Edited' : 'Enhanced'}</span></div>
      <input type="range" min="0" max="100" value="50" id="cmpR" aria-label="Compare original and enhanced">` : `<video id="sheetVid" class="out" controls playsinline muted preload="metadata"></video>`}
    <p style="margin-top:10px">${status}</p>
    ${sk >= 0 && P.reel.segs[sk]?.why ? `<p class="small"><b>Why it’s in this edit:</b> <span>${esc(P.reel.segs[sk].why)}</span></p>` : ''}
    ${alts.length ? `<h3>Similar shots (${alts.length})</h3><p class="small muted">Prefer another one? Tap it to swap. Your choice is locked in when the reel regenerates.</p><div class="alts">${alts.sort((a, b) => a.time - b.time).map(a => `<button data-act="swap" data-id="${id}" data-alt="${a.id}" aria-label="Use this shot instead">${img(a.id)}</button>`).join('')}</div>` : ''}
    <div class="acts">
      ${it._pick || it.locked ? `<button class="btn ${it.locked ? 'primary' : ''}" data-act="lockS" data-id="${id}" aria-pressed="${!!it.locked}">${STAR} ${it.locked ? 'Must-include (on)' : 'Must include'}</button>` : `<button class="btn primary" data-act="restoreS" data-id="${id}">↺ Restore this ${it.type}</button>`}
      ${it._pick ? `<button class="btn" data-act="skip" data-id="${id}">Skip ${it.type === 'video' ? 'clip' : 'photo'}</button>` : ''}
      ${it.type === 'photo' && it._pick ? `<button class="btn" data-act="cover" data-id="${id}">Make cover</button><button class="btn" data-act="carousel" data-id="${id}">${P._carousel.includes(id) ? 'Remove from carousel' : 'Add to carousel'}</button><button class="btn" data-act="move" data-id="${id}" data-dir="-1">Move earlier</button><button class="btn" data-act="move" data-id="${id}" data-dir="1">Move later</button>` : ''}
      ${it.type === 'photo' ? `<button class="btn teal" data-act="edit" data-id="${id}">Edit photo${premiumUsed(it.edit).length && !isPremium() ? ' ★' : ''}</button><button class="btn" data-act="cropEdit" data-id="${id}">Adjust crop</button>` : ''}
      ${sk >= 0 ? `<button class="btn" data-act="segMove" data-seg="${sk}" data-dir="-1">Earlier in reel</button><button class="btn" data-act="segMove" data-seg="${sk}" data-dir="1">Later in reel</button><button class="btn" data-act="segDel" data-seg="${sk}">Remove from reel</button>` : (it._pick || it.locked) && P.reel ? `<button class="btn" data-act="segAdd" data-id="${id}">Add to reel</button>` : ''}
    </div>
    ${it.type === 'photo' ? `<label class="sw"><input type="checkbox" data-chg="enh" data-id="${id}" ${it.enhOff ? '' : 'checked'}> One-tap enhance (exposure, white balance, colour; skin tones protected)</label>` :
      `<h3>Trim</h3><p class="small muted" id="trTxt">${(it.trim?.in ?? it.seg.in).toFixed(1)}s – ${((it.trim?.in ?? it.seg.in) + (it.trim?.len ?? it.seg.len)).toFixed(1)}s of ${it.dur.toFixed(1)}s</p>
       <div id="trBar"></div><p class="small muted" style="margin:0 0 8px">Drag the yellow ends to trim (up to ${Math.min(8, it.dur).toFixed(0)}s), or drag the middle to use another part.</p>
       <label class="sw"><input type="checkbox" data-chg="cc" data-id="${id}" ${it.ccOff ? '' : 'checked'}> Light colour correction</label>
       <label class="sw"><input type="checkbox" data-chg="stabOne" data-id="${id}" ${it.stabOff ? '' : 'checked'}> Steady this clip if it shakes${it.stab?.v === STAB_V && !it.stab.err ? ` <span class="small muted">· ${it.stab.shake >= STAB_MIN ? 'shake found, steadied in the reel' : 'already steady'}</span>` : ''}</label>`}
    <label class="small muted">Day<select data-chg="moveDay" data-id="${id}">${dayOpts}<option value="">Use capture time</option></select></label>
    <p class="small muted" style="margin-top:8px">${esc(it.name)} · ${it.w}×${it.h}${it.lat != null ? ' · has location' : ''}</p>
  </div>`;
  s.hidden = false;
  if (it.type === 'photo') {
    const a = $('#cmpA'); const draw = () => { const b = $('#cmpB'); if (!b) return; b.width = a.naturalWidth; b.height = a.naturalHeight; b.getContext('2d').drawImage(a, 0, 0); editPipeline(b, it, P, { opaque: true }); setSplit(); };
    const setSplit = () => { const v = +$('#cmpR').value; $('#cmpB').style.clipPath = `inset(0 0 0 ${v}%)`; $('#cmpS').style.left = v + '%'; };
    prepEdit(it).catch(() => { }).then(() => { if (a.complete && a.naturalWidth) draw(); else a.onload = draw; }); $('#cmpR').oninput = setSplit;
  } else getBlob(it).then(b => {
    const v = $('#sheetVid'); if (!v || !b) return; const u = URL.createObjectURL(b); v.src = u; v.onloadedmetadata = () => { v.currentTime = it.trim?.in ?? it.seg.in; };
    const a0 = it.trim?.in ?? it.seg.in, l0 = it.trim?.len ?? it.seg.len;
    trimBar($('#trBar'), { total: it.dur, a: a0, b: a0 + l0, min: Math.min(1.2, it.dur), max: Math.min(8, it.dur), label: 'Trim clip',
      draw: cv => trimFilm(cv, 'i:' + it.id, u, it.dur, thumb(it.id)),
      onInput: (a, b2, edge) => { const t = edge === 'b' ? b2 - 0.05 : a; if (v.readyState >= 1) { v.pause(); v.currentTime = t; } $('#trTxt').textContent = `${a.toFixed(1)}s – ${b2.toFixed(1)}s of ${it.dur.toFixed(1)}s`; },
      onChange: (a, b2) => setTrim(it, a, b2 - a) });
  });
}
A.lockS = d => { A.lock(d); openSheet(d.id); };
A.restoreS = d => { A.restore(d); openSheet(d.id); };

/* ---------- crop editor ---------- */
A.cropEdit = d => cropEditor(d.id, S.cropAspect || 4 / 5);
function cropEditor(id, aspect) {
  const it = itemById(id); const s = $('#sheet');
  const asp = [[4 / 5, '4:5'], [1, '1:1'], [9 / 16, '9:16 reel'], [16 / 9, '16:9 wide'], [0, 'Original']];
  s.innerHTML = `<div class="panel" role="dialog" aria-modal="true" aria-label="Adjust crop"><div class="row" style="justify-content:space-between"><h3>Adjust crop</h3><button class="btn ghost sm" data-act="sheet" data-id="${id}">Done</button></div>
    <p class="small muted">Drag the photo to move the frame. The same focus point is used for every shape.</p>
    <div class="seg3" role="group" style="margin-bottom:10px">${asp.map(([a, l]) => `<button data-act="cropAsp" data-id="${id}" data-a="${a}" aria-pressed="${a === aspect}">${l}</button>`).join('')}</div>
    <div class="cropper"><canvas id="crc"></canvas></div>
    <label class="small muted">Zoom<input type="range" id="crz" min="1" max="2.5" step="0.05" value="${it.crop?.z || 1}"></label>
    <button class="btn sm" data-act="cropReset" data-id="${id}">Reset to suggested crop</button></div>`;
  s.hidden = false;
  const c = $('#crc'), im = new Image(); im.src = thumb(id);
  const cr = () => it.crop || { fx: it.m.fx, fy: it.m.fy, z: 1 };
  const draw = () => {
    const W = im.naturalWidth, Hh = im.naturalHeight; c.width = W; c.height = Hh; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    if (!aspect) return; const r = cropRect(W, Hh, aspect, cr());
    x.fillStyle = 'rgba(0,0,0,.55)'; x.beginPath(); x.rect(0, 0, W, Hh); x.rect(r.x, r.y + r.h, r.w, -r.h); x.fill('evenodd');
    x.strokeStyle = '#fff'; x.lineWidth = 3; x.strokeRect(r.x, r.y, r.w, r.h);
    x.strokeStyle = 'rgba(255,255,255,.4)'; x.lineWidth = 1; for (let k = 1; k < 3; k++) { x.beginPath(); x.moveTo(r.x + r.w * k / 3, r.y); x.lineTo(r.x + r.w * k / 3, r.y + r.h); x.moveTo(r.x, r.y + r.h * k / 3); x.lineTo(r.x + r.w, r.y + r.h * k / 3); x.stroke(); }
  };
  im.onload = draw;
  let drag = null;
  c.onpointerdown = e => { c.setPointerCapture(e.pointerId); drag = { x: e.clientX, y: e.clientY, c: { ...cr() } }; };
  c.onpointermove = e => { if (!drag) return; const b = c.getBoundingClientRect(); it.crop = { ...drag.c, fx: clamp(drag.c.fx + (e.clientX - drag.x) / b.width, 0, 1), fy: clamp(drag.c.fy + (e.clientY - drag.y) / b.height, 0, 1) }; draw(); };
  c.onpointerup = () => { drag = null; saveProject(); };
  $('#crz').oninput = e => { it.crop = { ...cr(), z: +e.target.value }; draw(); saveProject(); };
}
A.cropAsp = d => { S.cropAspect = +d.a; cropEditor(d.id, +d.a); };
A.cropReset = d => { delete itemById(d.id).crop; saveProject(); cropEditor(d.id, S.cropAspect ?? 4 / 5); };

/* ---------- songs: Instagram's own music library can't be put inside a file made outside the app, so we export without it and show how to add one there ---------- */
const MUSLVL = { full: 1, quiet: 0.3, none: 0 };
function musChoice(act, cur, voice) {
  const L = [['full', 'With music'], ['quiet', voice ? 'Quiet under voice' : 'Quiet music'], ['none', 'No music']];
  return `<p class="small muted" style="margin:10px 0 4px">Music in the video</p><div class="seg3 mus" role="group" aria-label="Music in the video">${L.map(([k, l]) => `<button data-act="${act}" data-v="${k}" aria-pressed="${cur === k}">${l}</button>`).join('')}</div>${cur !== 'full' ? `<p class="small muted">${cur === 'none' ? 'Your voice and clip sound stay. Add a trending song in Instagram after you upload.' : 'Our music stays very low, so a song you add in Instagram sits on top.'}</p>` : ''}`;
}
function songTip(open) {
  return `<details class="songtip" ${open ? 'open' : ''}><summary>How to add a trending song in Instagram</summary><ol class="small">
    <li>Open Instagram, tap <b>+</b>, then <b>Reel</b>, and pick this video.</li>
    <li>Tap <b>Audio</b> (the music note) and search a song, or pick one from <b>Trending</b>.</li>
    <li>Slide to the part of the song you want, then tap <b>Done</b>.</li>
    <li>To keep your voice clear, tap <b>Audio</b> again and lower the song or raise the original audio.</li>
    <li>Paste the caption from TripEdit and post.</li></ol>
    <p class="small muted">YouTube Shorts: after you choose the video, tap <b>Add sound</b> at the top. Business accounts on Instagram only get songs from the royalty-free library.</p></details>`;
}
/* ---------- share ---------- */
function viewShare() {
  const P = S.project; if (!P._picks) curate(P); const o = S.out, st = P.settings;
  const withMus = st.sound === 'music' || st.sound === 'mix', mus = withMus ? S.reelMus || 'full' : 'none', rcS = expSize(Math.min(1080, EXPQ[S.expQ || 'best'].p));
  const scope = S.scope || 'album', aspect = S.aspect ?? 4 / 5;
  const ids = scope === 'carousel' ? P._carousel : scope === 'cover' ? [P._cover].filter(Boolean) : albumSections(P).flatMap(s => s.items.map(i => i.id));
  const asp = [[4 / 5, 'Portrait 4:5'], [1, 'Square 1:1'], [STORY, 'Story 9:16'], [0, 'Original']];
  main.innerHTML = `<section class="band"><div class="wrap">${dscBar('trip')}
  <h1>Share</h1><p class="muted">Files are created on this device. Nothing is shared until you tap Save or Share.</p>
  <div class="share">
   ${P.reel?.segs?.length ? `<div class="card wacard${waBack(P) ? ' tb' : ''}" id="waCard">${waCardHTML(P)}</div>` : ''}
   <div class="card"><h2>Highlight reel</h2>${(P.cuts?.length || 0) > 1 ? `<div class="cuts" role="tablist" aria-label="Edit to export">${reelCuts(P).map((c, i) => `<button role="tab" class="chip" data-act="cutPick" data-i="${i}" aria-selected="${i === P.cutAt}">${i + 1} · ${esc(c.name || 'Classic')}</button>`).join('')}</div>` : ''}
     ${expChoiceHTML(P)}
     <p class="small muted">${expDims().w}×${expDims().h}, ${expFps() > 30 ? '60 frames a second, ' : ''}${Math.round(reelLength(P))} seconds, ${st.sound !== 'none' && st.moments !== false && (P.reel?.segs || []).some(g => sndLevelAt(P, g.id, g.in || 0, (g.in || 0) + g.dur)) ? 'sound moments kept, ' : ''}${mus === 'quiet' ? (st.sound === 'mix' ? 'clip sound with quiet music' : 'quiet music') : withMus && mus === 'none' ? (st.sound === 'mix' ? 'clip sound, no music' : 'no music') : { music: 'music', mix: 'music and clip sound', clip: 'original clip sound', none: 'no sound' }[st.sound]}. ${recordsH264() ? 'Exports as MP4 (H.264).' : canRecordMp4() ? 'Exports as MP4, but this browser can’t encode H.264, so some phones may not play it. Chrome, Edge or Safari give the most compatible file.' : '<strong>This browser can only record WebM, not MP4.</strong> Use Chrome, Edge or Safari for MP4.'}</p>
     ${o.reel ? `<video class="out" controls playsinline preload="metadata" src="${o.reel.url}#t=0.5"></video><div class="row" style="margin-top:10px"><button class="btn primary" data-act="saveReel">Save video</button>${IOS && !bkStandalone() && o.reel.blob.size <= SHARE_MAX ? '<button class="btn ghost" data-act="saveReelFiles">Save to Files</button>' : ''}<button class="btn" data-act="makeReel">Render again</button></div><p class="small muted">${(o.reel.blob.size / 1048576).toFixed(1)} MB · ${esc(o.reel.name)}</p>${o.reel.note ? `<p class="small">${esc(o.reel.note)}</p>` : ''}${postRow('reel')}${markToggle()}${withMus ? musChoice('reelMus', mus, st.sound === 'mix') : ''}${songTip(mus !== 'full')}`
      : `${(P.renderAt && !S.rendering) || o.reelInt ? '<p class="note">Your last video didn’t finish because the screen locked or TripEdit was closed. Your edit is safe. Tap Create video and keep this screen open until it’s done.</p>' : ''}<div class="player ${expDims().wide ? 'wide' : ''}" style="max-height:52vh"><canvas id="rc" width="${rcS.w}" height="${rcS.h}"></canvas></div><div class="prog"><div class="bar coral"><span id="rbar" style="width:0%"></span></div><span class="small muted" id="rtxt">Keep this screen open until your video is ready.</span></div>${withMus ? musChoice('reelMus', mus, st.sound === 'mix') : ''}${markToggle()}<button class="btn primary big" data-act="makeReel" id="mkReel" style="margin-top:10px" ${S.waBusy ? 'disabled' : ''}>Create video</button>${songTip(false)}`}
   </div>
   <div class="card"><h2>Photo book or calendar</h2><p class="small muted">Lay out this trip’s album as a hardcover photo book or a 12-month wall calendar, then download a print-ready PDF.</p><button class="btn teal" data-act="printOpen">${ico('book', 18)} Make a book or calendar</button></div>
   <div class="card"><h2>Instant prints</h2><p class="small muted">This trip’s best photos as retro instant-film prints with handwritten captions, a photo dump, or a video of them developing.</p><button class="btn teal" data-act="tripInstant">${ico('instant', 18)} Make instant prints</button></div>
   <div class="card"><h2>Collage</h2><p class="small muted">Put your favourite shots from this trip into one image, with modern layouts, borders and a title.</p><button class="btn teal" data-act="tripCollage">${ico('grid', 18)} Make a collage</button></div>
   <div class="card"><h2>Photos</h2>
     <div class="seg3" role="group" aria-label="Which photos" style="margin-bottom:8px">${[['album', `Album (${P._picks.length})`], ['carousel', `Carousel (${P._carousel.length})`], ['cover', 'Cover']].map(([k, l]) => `<button data-act="scope" data-v="${k}" aria-pressed="${scope === k}">${l}</button>`).join('')}</div>
     <div class="seg3" role="group" aria-label="Shape" style="margin-bottom:8px">${asp.map(([a, l]) => `<button data-act="aspect" data-v="${a}" aria-pressed="${aspect === a}">${l}</button>`).join('')}</div>
     <p class="small muted">${aspect === STORY ? 'Story and Status shape: the whole photo on a soft backdrop, 1080 × 1920.' : 'Crop preview — tap any photo to adjust its crop.'}</p>${aspect === STORY ? markToggle() : ''}
     <div class="crops" id="crops">${ids.map(id => `<button data-act="cropFromShare" data-id="${id}" aria-label="Adjust crop"><canvas data-id="${id}"></canvas></button>`).join('')}</div>
     <label class="sw"><input type="checkbox" data-chg="enhAll" ${st.enhance ? 'checked' : ''}> Apply one-tap enhancements (you can turn them off per photo)</label>
     <label class="sw"><input type="checkbox" data-chg="gps" ${st.gps ? 'checked' : ''}> Keep location (GPS) in exported photos</label>
     <p class="small muted">${st.gps ? 'Location will be included where the original had it.' : 'Location is removed from exports. Capture date is kept so galleries sort correctly.'}</p>
     ${o.photos ? `<p><strong>${plural(o.photos.files.length, 'photo')} ready</strong> · ${(o.photos.files.reduce((s, f) => s + f.blob.size, 0) / 1048576).toFixed(1)} MB</p><div class="row"><button class="btn primary" data-act="savePhotos">${o.photos.files.length > 1 ? 'Save all as ZIP' : 'Save photo'}</button><button class="btn" data-act="makePhotos">Create again</button></div>${postRow('photos')}`
      : `<div class="prog"><div class="bar"><span id="pbar" style="width:0%"></span></div></div><button class="btn primary big" data-act="makePhotos" ${ids.length ? '' : 'disabled'}>Create ${plural(ids.length, 'photo')}</button>`}
   </div>
  </div>
  ${o.reel || o.photos ? nextCard('trip') : ''}
  ${inviteCard()}
  <div class="card" style="margin-top:18px"><h2>Privacy and data</h2>${PRIV}<p class="small muted">This trip uses ${S.persist ? 'persistent ' : ''}storage on this device only.</p><p class="small muted">Back up this trip to iCloud Drive, Google Drive or Files, so you can get it back on another phone or if the browser clears it.</p><div class="row"><button class="btn" data-act="bkMake" data-id="${P.id}">Back up this trip</button><button class="btn danger" data-act="delProject" data-id="${P.id}">Delete this trip from this device</button></div></div>
  </div></section>`;
  paintCrops(ids, aspect); setTimeout(expQCheck, 0);
  if (!o.reel && $('#rc')) { const c = $('#rc'), x = c.getContext('2d'), u = Math.min(c.width, c.height); x.fillStyle = '#141722'; x.fillRect(0, 0, c.width, c.height); x.fillStyle = '#fff'; x.font = `700 ${Math.round(u * 0.06)}px ` + FONT_DISPLAY; x.fillText('Ready to render', u * 0.08, c.height / 2); }
}
function paintCrops(ids, aspect) {
  for (const c of $$('#crops canvas')) {
    const it = itemById(c.dataset.id), im = new Image(); im.onload = () => { if (aspect === STORY) { const s = storyCanvas(im, 220, 391); c.width = 220; c.height = 391; c.getContext('2d').drawImage(s, 0, 0); if (markOn()) drawMark(c.getContext('2d'), 220, 391); return; } const r = cropRect(im.naturalWidth, im.naturalHeight, aspect || 0, it.crop || { fx: it.m.fx, fy: it.m.fy }); c.width = 220; c.height = Math.round(220 * r.h / r.w); c.getContext('2d').drawImage(im, r.x, r.y, r.w, r.h, 0, 0, c.width, c.height); }; im.src = thumb(it.id);
  }
}
A.reelMus = d => { S.reelMus = d.v; if (S.out.reel) { URL.revokeObjectURL(S.out.reel.url); S.out.reel = null; } refresh(); };
A.scope = d => { S.scope = d.v; S.out.photos = null; refresh(); };
A.aspect = d => { S.aspect = +d.v; S.out.photos = null; refresh(); };
A.cropFromShare = d => { S.cropAspect = S.aspect ?? 4 / 5; cropEditor(d.id, S.cropAspect); S.out.photos = null; $('#sheet').onclickclose = true; };
A.enhAll = (d, el) => { S.project.settings.enhance = el.checked; S.out.photos = null; saveProject(); refresh(); };
A.gps = (d, el) => { S.project.settings.gps = el.checked; S.out.photos = null; saveProject(); refresh(); };
const slug = s => (s || 'trip').toLowerCase().normalize('NFKD').replace(/[^\w]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'trip';
A.makeReel = async () => { const awake = keepAwake(); try { return await makeReel0(); } finally { awake.release(); } };
async function makeReel0() {
  if (S.waBusy) return toast('Wait for the WhatsApp video to finish');
  const P = S.project; if (!P.reel?.segs.length) return toast('The reel is empty'); S.out.reelInt = false;
  if (P.group) { // a group reel: say so before saving a version that isn't the one the group approved
    const cuts = reelCuts(P), ap = cuts.find(c => c.approved);
    if (ap && ap !== P.reel) {
      const ch = await new Promise(res => { const d = dialog(`<h3>This isn’t the approved reel</h3><p>The group’s approved reel is version ${cuts.indexOf(ap) + 1} (${esc(ap.name || 'Classic')}). Which one do you want to save?</p><div class="row"><button class="btn primary" id="apY">Save the approved reel</button><button class="btn" id="apN">Save this version</button></div>`); $('#apY').onclick = () => { d.hidden = true; res('ap'); }; $('#apN').onclick = () => { d.hidden = true; res('this'); }; });
      if (ch === 'ap') { stopPreview(); setReel(P, ap, cuts.indexOf(ap)); saveProject(); refresh(); }
    }
  }
  if (S.out.reel) { URL.revokeObjectURL(S.out.reel.url); S.out.reel = null; refresh(); }
  const pw = needsPaywall(P.reel.segs.map(s => s.id)); let strip = false;
  if (pw.length) { const ch = await paywall(pw); if (!ch) return; strip = ch === 'strip'; }
  const btn = $('#mkReel'); btn.disabled = true; btn.textContent = 'Rendering…';
  // the video is recorded in real time: leaving TripEdit freezes the picture, so such a take is thrown away and the
  // person is told; a take cut short by the app being closed is noticed on the next visit (P.renderAt)
  S.rendering = true; S.renderHidden = false; P.renderAt = Date.now(); saveProject(true);
  try {
    const xf = expFmt(), tries = await expTries(), ask = EXPQ[S.expQ || 'best'].p, askF = expFps();
    const { blob, q, timed, deaf } = await tripVideo(P, tries, { strip, musicLevel: MUSLVL[S.reelMus || 'full'], mark: markOn(), ty: fmtOf(xf).ty, maxLen: fmtOf(xf).max }, { near: $('#rc'), note: m => { const t = $('#rtxt'); if (t) t.textContent = m; }, onTick: p => { const b = $('#rbar'); if (b) b.style.width = Math.round(p * 100) + '%'; const t = $('#rtxt'); if (t) t.textContent = `Rendering ${Math.round(p * 100)}% · keep this screen open`; } });
    if (S.renderHidden && !timed) { S.out.reelInt = true; throw new Error('The screen locked or TripEdit went to the background, so the video stopped. Your edit is saved: tap Create video and keep this screen open until it finishes.'); }
    const ext = blob.type.includes('mp4') ? 'mp4' : 'webm';
    const note = [q.p < ask || q.fps < askF ? `Made in ${q.p > 1440 ? '4K' : q.p > 1080 ? '2K' : q.p + 'p'} at ${q.fps} frames a second. This phone couldn’t make the quality you picked.` : '', deaf.length ? vDeafMsg(deaf.length) : ''].filter(Boolean).join(' ');
    S.out.reel = { blob, note, url: URL.createObjectURL(blob), name: `${slug(P.title)}-${xf === 'land' ? 'landscape' : xf}${q.p !== 1080 ? '-' + q.p + 'p' : ''}${q.fps > 30 ? '-60fps' : ''}${(S.reelMus || 'full') === 'none' && (P.settings.sound === 'music' || P.settings.sound === 'mix') ? '-no-music' : ''}.${ext}` };
    toast('Video ready'); growAfterExport();
  } catch (e) { if (S.renderHidden && S.out.reelInt) { toast(e.message, 9000); console.warn(e); } else { toast('Rendering failed: ' + e.message); console.error(e); } }
  finally { S.rendering = false; delete P.renderAt; saveProject(true); }
  refresh();
}
A.makePhotos = async () => {
  const P = S.project, scope = S.scope || 'album', aspect = S.aspect ?? 4 / 5;
  const ids = scope === 'carousel' ? P._carousel : scope === 'cover' ? [P._cover] : albumSections(P).flatMap(s => s.items.map(i => i.id));
  S.out.photos = null; refresh(); const pw = needsPaywall(ids); let strip = false;
  if (pw.length) { const ch = await paywall(pw); if (!ch) return; strip = ch === 'strip'; }
  const files = []; const tag = aspect === STORY ? '9x16' : aspect === 1 ? '1x1' : aspect ? '4x5' : 'original', story = aspect === STORY;
  for (let k = 0; k < ids.length; k++) {
    const it = itemById(ids[k]); try {
      const bmp = await decodeImage(await getSource(it)); const e = strip ? stripEdit(it.edit) : it.edit, up = e?.up?.scale || 1;
      const full = scaled(bmp, up > 1 ? Math.max(srcW(bmp), srcH(bmp)) : 4096); if (bmp.close) bmp.close();
      await prepEdit(it); editPipeline(full, it, P, { strip, sharpen: up === 1 }); const png = !strip && e?.bg?.mode === 'remove' && e.bg.mask;
      const r = story ? { x: 0, y: 0, w: full.width, h: full.height } : cropRect(full.width, full.height, aspect || 0, it.crop || { fx: it.m.fx, fy: it.m.fy });
      let c = canvasOf(r.w, r.h); c.getContext('2d').drawImage(full, r.x, r.y, r.w, r.h, 0, 0, r.w, r.h);
      if (up > 1) { const k2 = Math.min(up, Math.sqrt(16e6 / (r.w * r.h))); if (k2 > 1.05) { const big = upscaleCanvas(c, Math.pow(2, Math.ceil(Math.log2(k2)))); c = canvasOf(r.w * k2, r.h * k2); const cx = c.getContext('2d'); cx.imageSmoothingQuality = 'high'; cx.drawImage(big, 0, 0, c.width, c.height); } sharpenPass(c, Math.max(e.up.sharp, 0.35)); }
      else if (Math.max(c.width, c.height) > 4096) { const sc = 4096 / Math.max(c.width, c.height); const c2 = canvasOf(c.width * sc, c.height * sc); c2.getContext('2d').drawImage(c, 0, 0, c2.width, c2.height); c = c2; }
      if (story) { c = storyCanvas(c); if (markOn()) drawMark(c.getContext('2d'), c.width, c.height); } // Story / Status: 1080 × 1920 with the whole photo
      let b; if (png && !story) b = await toBlob(c, 'image/png'); else { b = await toBlob(c, 'image/jpeg', 0.92); b = await withExif(b, it.time, P.settings.gps && it.lat != null ? { lat: it.lat, lon: it.lon } : null); }
      files.push({ name: `${slug(P.title)}-${String(k + 1).padStart(3, '0')}-${slug(dayLabel(P, it._day))}-${tag}.${png ? 'png' : 'jpg'}`, blob: b });
    } catch (e) { console.warn(e); }
    const pb = $('#pbar'); if (pb) pb.style.width = Math.round((k + 1) / ids.length * 100) + '%';
  }
  S.out.photos = { files, tag, scope }; refresh(); toast(`${plural(files.length, 'photo')} ready to save`); if (files.length) growAfterExport();
};
const canShareFiles = () => { try { return !!navigator.canShare && navigator.canShare({ files: [new File([new Blob(['x'], { type: 'image/jpeg' })], 'x.jpg', { type: 'image/jpeg' })] }); } catch (e) { return false; } };
let dl = null; (async () => { try { if (window.claude?.use) dl = await window.claude.use('downloads'); } catch (e) { } })();
async function saveFile(blob, name) {
  // iPhones and iPads: Safari's downloads don't reach Photos, and in the home-screen app they don't work at all, so use the share sheet ("Save Video")
  const video = blob.type.startsWith('video');
  if (IOS && navigator.canShare && blob.type !== 'application/x-subrip' && (blob.size <= SHARE_MAX || bkStandalone())) {
    const f = new File([blob], name, { type: blob.type || 'application/octet-stream' });
    if (navigator.canShare({ files: [f] })) {
      try { toast(!video ? 'Tap “Save to Files” or “Save Image”' : blob.size > 30e6 ? 'Getting your video ready. In the list that opens, tap “Save Video”.' : 'Tap “Save Video” to put it in Photos', blob.size > 30e6 ? 9000 : 4000); await navigator.share({ files: [f] }); return; }
      catch (e) { if (e.name === 'AbortError') return; if (e.name === 'InvalidStateError') return toast('The list is still opening. Give it a few seconds.', 4000); console.warn('share failed', e); if (bkStandalone()) return toast('Your iPhone couldn’t open the list for this video. Open mytripedit.com in Safari, or export it smaller.', 7000); }
    }
  }
  if (dl) { try { await dl.save({ filename: name, data: blob }); toast('Saved'); return; } catch (e) { if (e?.code === 'declined') return; } }
  saveDownload(blob, name);
}
/* a plain browser download. On an iPhone it lands in the Files app, so say how it gets from there to Photos */
function saveDownload(blob, name) {
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), IOS ? 600e3 : 60e3);
  if (IOS && blob.type.startsWith('video')) toast('Tap Download. Then open the Files app, Downloads, hold the video, and tap Share, Save Video.', 9000);
}
async function shareFiles(files, title) { try { await navigator.share({ files: files.map(f => new File([f.blob], f.name, { type: f.blob.type })), title }); } catch (e) { if (e.name !== 'AbortError') toast('Sharing isn’t available for these files here. Use Save instead.'); } }
A.saveReel = () => saveFile(S.out.reel.blob, S.out.reel.name);
A.saveReelFiles = () => saveDownload(S.out.reel.blob, S.out.reel.name);
A.shareReel = () => shareFiles([{ blob: S.out.reel.blob, name: S.out.reel.name }], S.project.title);
A.savePhotos = async () => { const f = S.out.photos.files; if (f.length === 1) return saveFile(f[0].blob, f[0].name); toast('Packing ZIP…'); saveFile(await makeZip(f), `${slug(S.project.title)}-${S.out.photos.scope}-${S.out.photos.tag}.zip`); };
A.sharePhotos = () => shareFiles(S.out.photos.files, S.project.title);

/* ---------- event wiring ---------- */
const MEDIA_ACTS = new Set(['wgPick', 'wgCam', 'quick', 'qNext', 'qNone', 'playPv', 'voRec', 'makeReel', 'sndPlay', 'vPlay', 'vExport', 'vRec', 'ftPick', 'ftRetry', 'insFilm']); // Friends trip: clips are re-recorded with their sound, which needs the tap's unlock on iPhone
// picking and making taps bless a few video elements, so an iPhone lets the clips be opened and read right after (openVideo)
const PICK_ACTS = new Set(['pick', 'pickPhotos', 'pickVideos', 'repick', 'vPick', 'vMake', 'camUse', 'retry', 'retryAll']);
document.addEventListener('click', e => { const el = e.target.closest('[data-act]'); if (!el || el.disabled) return; if (MEDIA_ACTS.has(el.dataset.act)) mediaUnlock(); else if (IOS && PICK_ACTS.has(el.dataset.act)) blessVideos(); const f = A[el.dataset.act]; if (f) { e.preventDefault(); f(el.dataset, el, e); } });
document.addEventListener('change', e => { const el = e.target.closest('[data-chg]'); if (el && A[el.dataset.chg]) A[el.dataset.chg](el.dataset, el, e); });
document.addEventListener('input', e => { const el = e.target.closest('[data-inp]'); if (el && A[el.dataset.inp]) A[el.dataset.inp](el.dataset, el, e); });
window.TripEdit = { S, A, startRec, curate, planReel, editPipeline, outingTitle, looksLikeOuting, setOuting, eventTitle, eventChapterNames, setEvent, eventStars, evShot, evColours, evAiScore, evAiChapterName, evAiTodo, dayLabel, EDITS, itemById, reelLength, albumSections, tryAnotherEdit, cutChanges, sceneOf, tripProfile, rankEdits, reelCuts, placeAt, autoTitle, regroup, renderEdit, viewEdit, renderPhoto, fitPass, artPass, beautyPass, skinPass, finishPass, parseCube, lookPass, lookStats, matchPass, proTonePass, proLightPass, litePass, bwPass, fabPass, debPass, edgeBlur, nrPass, noiseProfile, moveSkinMap, stampWords, readMovMeta, readHeicMeta }; // handy for testing
(async () => {
  /* a fresh visit (new tab, app relaunch) opens on Home; only a reload of the same tab returns to the open project.
     sessionStorage lives only as long as the tab, so closing it forgets the screen but keeps every saved project. */
  await DB.open(); let last = null; try { last = sessionStorage.getItem('tripedit:last'); localStorage.removeItem('tripedit:last'); } catch (e) { }
  fontsFor();
  if (remixBoot() || ftBoot() || wallBoot()) { } else if (/studio/.test(location.hash)) A.studio(); else if (location.hash === '#video') { vSwitch(true); go('vlog'); } else if (location.hash === '#ai') go('ai'); else if (location.hash === '#avatar') go('avatar'); else if (location.hash === '#instant') go('instant'); else if (location.hash === '#account') go('account'); else if (location.hash === '#invite') { go('home'); A.inviteOpen(); } else if (location.hash === '#feedback') { go('home'); A.feedback({ page: 'link' }); } else if (last && await DB.get('projects', last) && (!CRASH.crashed || CRASH.culprit)) openProject(last); else go('home');
  await pickRecover();
  // the phone closed TripEdit last time (out of memory): say what was done about it, so the reload isn't a mystery
  if (CRASH.culprit) toast('Your phone closed TripEdit while it checked a big clip. That check is now skipped for that clip, and your trip is safe.', 8000);
  else if (CRASH.crashed && last) toast('Your phone closed TripEdit last time. Your trip is saved: open it from Home.', 8000);
})();
setInterval(() => { try { if (S.project) sessionStorage.setItem('tripedit:last', S.project.id); else sessionStorage.removeItem('tripedit:last'); } catch (e) { } }, 1000);
