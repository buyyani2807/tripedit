/* ---------- Friends trips: one shared album for the whole group, and one reel from everyone's photos and clips ----------
   No login. Making a trip gives a secret invite link (/join#<trip>.<key>); friends open it, type a name and add their photos
   and clips. Before anything leaves a phone it is made small and private on the device: photos become 2048 px JPEGs with
   only the capture time (no GPS), clips become up to 15 s of 720p video (no GPS). Shared trips are deleted after 30 days.
   The group reel is made on the phone of whoever taps "Make our reel": it downloads everything into a normal trip there. */
const FT_MAX_CLIP = 15, FT_PHOTO_SIDE = 2048, FT_THUMB_SIDE = 480, FT_CLIP_SIDE = 720;
const ftAll = () => { try { return JSON.parse(localStorage.getItem('tripedit:friends') || '{}'); } catch (e) { return {}; } };
const ftSaveAll = o => { try { localStorage.setItem('tripedit:friends', JSON.stringify(o)); } catch (e) { } };
const ftPut = rec => { const o = ftAll(); o[rec.id] = rec; ftSaveAll(o); };
const ftDel = id => { const o = ftAll(); delete o[id]; ftSaveAll(o); };
const ftOn = () => !!S.cfg?.trips;
/* a server call that gives up after `ms`, so a weak connection shows a message instead of a button that never answers */
const ftApi = (body, ms = 20000) => Promise.race([api('trip', body), sleep(ms).then(() => { throw Object.assign(new Error('The connection is too slow right now. Check your signal and try again.'), { status: 0 }); })]);
async function ftCfg() { if (S.cfg) return; try { const c = await Promise.race([api('config'), sleep(8000).then(() => null)]); if (c) S.cfg = c; } catch (e) { } }
const ftLink = rec => `${location.origin}/join#${rec.id}.${rec.key}`;
const ftWho = rec => ({ trip: rec.id, key: rec.key, member: rec.member, token: rec.token });
// the member token goes along so files still load after the organiser turns the old invite link off
const ftUrl = (rec, item, part) => `/api/trip/file?t=${rec.id}&k=${rec.key}&m=${rec.member}&s=${rec.token}&i=${item}&p=${part}`;
const FT_COLORS = ['#ff5f7e', '#2fe0c2', '#ffb347', '#8b5cf6', '#4aa8ff', '#7bd389', '#ff8a4c', '#f06bd0'];
const ftColor = (G, id) => FT_COLORS[Math.max(0, G.members.findIndex(m => m.id === id)) % FT_COLORS.length];
const ftNick = (G, id) => G.members.find(m => m.id === id)?.nick || G.past?.find(m => m.id === id)?.nick || 'Someone';
const fmtDate = ms => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });
S.ft = null; S.ftq = []; S.ftFilter = '';

/* home: the create tile and the trips this phone has joined */
function ftHomeHTML() {
  const list = Object.values(ftAll()).sort((a, b) => (b.seen || 0) - (a.seen || 0));
  if (!list.length) return '';
  return `<section class="band" style="padding-top:0"><div class="wrap"><h2>Friends trips</h2><div class="cards">${list.map(r => `<div class="card"><h3 data-noi18n>${esc(r.title)}</h3><p class="muted small">${rcNew(r) ? '<b class="rcbadge">🎁 Recap dropped</b> ' : ''}Shared album${r.owner ? ' · you made it' : ''}${r.expires ? ' · until ' + fmtDate(r.expires) : ''}</p><div class="row"><button class="btn teal sm" data-act="ftOpen" data-id="${r.id}">Open</button></div></div>`).join('')}</div></div></section>`;
}
const FT_HOW = `<div class="note fthow"><b>How a Friends trip works</b><ul>
  <li><b>You organise it.</b> Only you change the trip’s details and cover, decide which photos go in, approve the reel, remove people, turn the invite link off and delete the trip.</li>
  <li><b>Friends with the invite link</b> join with just their name (no app or account). They can see everything in the trip, add their own photos and clips with notes, star favourites, and react to reel drafts.</li>
  <li><b>Private by default.</b> Each phone makes photos smaller and removes their location before anything is uploaded. Nobody can see the trip without the link.</li>
  <li><b>30 days.</b> Shared photos, clips and drafts are deleted 30 days after the trip is made. Save what you want to keep.</li></ul></div>`;
A.ftNew = async () => {
  if (!S.cfg) { toast('One moment…', 1500); await ftCfg(); }
  if (!ftOn()) return dialog(`<h3>Friends trips are coming soon</h3><p>Soon your whole group can add photos and clips to one shared trip, and TripEdit makes one reel from everyone’s videos.</p><div class="row"><button class="btn primary" id="ftSoon">OK</button></div>`) && ($('#ftSoon').onclick = () => { $('#dlg').hidden = true; });
  let cover = null;
  const d = dialog(`<h3>Start a Friends trip</h3><p class="small muted">Everyone adds their photos and clips to one shared trip. You pick the best together and make one reel.</p>
    <label class="small muted">Trip name<input type="text" id="ftT" maxlength="60" placeholder="Goa with the gang"></label>
    <label class="small muted">Your name (friends see it next to what you add)<input type="text" id="ftN" maxlength="24" placeholder="Riya" value="${esc(ftMyNick())}"></label>
    <details class="ftopt"><summary>Optional: dates, place and cover</summary>
      <div class="row ftdates"><label class="small muted">From<input type="date" id="ftD1"></label><label class="small muted">To<input type="date" id="ftD2"></label></div>
      <label class="small muted">Destination<input type="text" id="ftP" maxlength="60" placeholder="North Goa"></label>
      <p class="small muted" style="margin:8px 0 4px">Cover photo</p><div class="row" style="align-items:center"><button class="btn sm" id="ftCv">Choose a photo</button><span class="small muted" id="ftCvN">or pick one from the trip later</span></div>
      <p class="small muted">The place is only what you type here. Photo locations are never shared.</p></details>
    ${FT_HOW}
    <div class="row"><button class="btn primary" id="ftGo">Create trip</button><button class="btn" id="ftNo">Cancel</button></div>`);
  $('#ftT').focus(); $('#ftNo').onclick = () => { d.hidden = true; };
  $('#ftCv').onclick = () => { const i = Object.assign(document.createElement('input'), { type: 'file', accept: 'image/*,.heic,.heif' }); i.onchange = () => { cover = i.files[0] || null; $('#ftCvN').textContent = cover ? cover.name : 'or pick one from the trip later'; }; i.click(); };
  $('#ftGo').onclick = async () => {
    const title = $('#ftT').value.trim() || 'Our trip', nick = $('#ftN').value.trim(); if (!nick) return $('#ftN').focus();
    $('#ftGo').disabled = true;
    try {
      const r = await ftApi({ action: 'create', title, nick, start: $('#ftD1').value || null, end: $('#ftD2').value || null, place: $('#ftP').value }); ftMyNick(nick);
      const rec = { id: r.id, key: r.key, member: r.member, token: r.token, nick, title: r.trip.title, owner: true, expires: r.trip.expires, seen: Date.now() };
      ftPut(rec); d.hidden = true; S.ft = { rec, G: r }; S.project = null; go('friends'); toast('Trip made. Now invite your friends.');
      if (cover) ftAdd([cover], { cover: true });
    } catch (e) { $('#ftGo').disabled = false; toast(e.message); }
  };
};
/* the organiser changes the name, dates, place or cover */
A.ftDetails = () => {
  const F = S.ft, t = F.G?.trip; if (!t) return;
  const d = dialog(`<h3>Trip details</h3>
    <label class="small muted">Trip name<input type="text" id="ftT" maxlength="60" value="${esc(t.title)}"></label>
    <div class="row ftdates"><label class="small muted">From (optional)<input type="date" id="ftD1" value="${t.start || ''}"></label><label class="small muted">To (optional)<input type="date" id="ftD2" value="${t.end || ''}"></label></div>
    <label class="small muted">Destination (optional)<input type="text" id="ftP" maxlength="60" value="${esc(t.place)}" placeholder="North Goa"></label>
    <p class="small muted">To change the cover, open any photo in the trip and tap “Use as cover”.</p>${t.cover ? '<button class="btn sm ghost" id="ftCvX">Remove the cover photo</button>' : ''}
    <div class="row"><button class="btn primary" id="ftGo">Save</button><button class="btn" id="ftNo">Cancel</button></div>`);
  $('#ftNo').onclick = () => { d.hidden = true; };
  const save = async extra => {
    $('#ftGo').disabled = true;
    try { const r = await ftApi({ action: 'details', ...ftWho(F.rec), title: $('#ftT').value, start: $('#ftD1').value || null, end: $('#ftD2').value || null, place: $('#ftP').value, ...extra }); d.hidden = true; ftGot(F, r); toast('Saved'); }
    catch (e) { $('#ftGo').disabled = false; toast(e.message); }
  };
  $('#ftGo').onclick = () => save({}); if ($('#ftCvX')) $('#ftCvX').onclick = () => save({ cover: null });
};
function ftGot(F, G) { if (G.linkOld === undefined) G.linkOld = !!F.G?.linkOld; F.G = G; Object.assign(F.rec, { title: G.trip.title, expires: G.trip.expires, seen: Date.now(), recapAt: G.trip.recap?.at || null }); ftPut(F.rec); if (S.ft === F) { ftRepaint(); rcAuto(F); } }
/* "18–20 Dec 2026" or "Dec 18 – 20, 2026", as the phone's language writes date ranges */
function ftRange(t) {
  if (!t.start) return '';
  const d = k => new Date(k + 'T12:00:00'), fmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
  if (!t.end || t.end === t.start) return fmt.format(d(t.start));
  try { return fmt.formatRange(d(t.start), d(t.end)); } catch (e) { return fmt.format(d(t.start)) + ' – ' + fmt.format(d(t.end)); }
}
function ftMyNick(set) { try { if (set) localStorage.setItem('tripedit:nick', set); return localStorage.getItem('tripedit:nick') || ''; } catch (e) { return set || ''; } }
A.ftOpen = d => openFriends(d.id);
async function openFriends(id) {
  const rec = ftAll()[id]; if (!rec) return go('home');
  S.project = null; S.ft = { rec, G: S.ft?.rec.id === id ? S.ft.G : null }; S.ftFilter = ''; go('friends'); ftLoad();
}
async function ftLoad(quiet) {
  const F = S.ft; if (!F) return;
  try {
    const G = await ftApi({ action: 'list', ...ftWho(F.rec) }); if (S.ft !== F) return;
    ftGot(F, G);
  } catch (e) {
    if (e.status === 404 || e.status === 403) { ftDel(F.rec.id); if (S.ft === F) { S.ft = null; toast(e.status === 403 ? e.message : 'This Friends trip has ended or was deleted.', 6000); go('home'); } return; }
    if (!quiet) toast('Couldn’t load the trip: ' + e.message);
  }
}
/* the shared album */
function viewFriends() {
  if (!S.ft) return go('home');
  main.innerHTML = `<section class="band"><div class="wrap" style="max-width:980px" id="ftWrap"></div></section>`; ftPaint();
  clearInterval(S.ftPoll); S.ftPoll = setInterval(() => { if (S.view !== 'friends') return clearInterval(S.ftPoll); if (!document.hidden && !S.ftq.some(q => q.st === 'up') && !S.ftDraft?.playing && !$('#dlg:not([hidden])')) ftLoad(true); }, 20000);
}
function ftPaint() {
  const el = $('#ftWrap'), F = S.ft; if (!el || !F) return;
  const { rec } = F, G = F.G;
  if (!G) { el.innerHTML = `<p class="kicker"><i></i>Friends trip</p><h1>${esc(rec.title)}</h1><p class="muted">Loading…</p>`; return; }
  const ph = G.items.filter(i => i.kind === 'photo').length, cl = G.items.length - ph, mine = G.items.filter(i => i.member === G.me).length;
  const items = S.ftFilter ? G.items.filter(i => i.member === S.ftFilter) : G.items, isOwner = G.trip.owner === G.me;
  const mb = G.items.reduce((s, i) => s + i.bytes, 0) / 1048576, alone = G.members.length < 2;
  const T = G.trip, when = [ftRange(T), T.place].filter(Boolean), count = id => G.items.filter(i => i.member === id).length;
  el.innerHTML = `<div class="ftcover ${T.cover ? 'img' : ''}" ${T.cover ? `style="background-image:url('${ftUrl(rec, T.cover, 'file')}')"` : ''}><div>
      <p class="kicker"><i></i>Friends trip</p>
      <h1 data-noi18n>${esc(T.title)}</h1>${when.length ? `<p class="ftwhen" data-noi18n>${esc(when.join(' · '))}</p>` : ''}
      ${isOwner ? `<button class="btn sm" data-act="ftDetails">${T.start || T.place || T.cover ? 'Edit details' : 'Add dates, place or cover'}</button>` : ''}</div></div>
    <p class="muted">${plural(G.members.length, 'person', 'people')} · ${plural(ph, 'photo')} · ${plural(cl, 'clip')} · shared until ${fmtDate(G.trip.expires)}</p>
    <div class="row ftmembers">${G.members.map(m => `<span class="chip ftm" style="--c:${ftColor(G, m.id)}"><i data-noi18n>${esc((m.nick[0] || '?').toUpperCase())}</i><b data-noi18n style="font-weight:600">${esc(m.nick)}</b>${m.id === T.owner ? ' <span>· organiser</span>' : ''}${m.id === G.me ? ' <span>(you)</span>' : ''}<span class="ftn">${count(m.id)}</span></span>`).join('')}</div>
    ${G.trip.recap ? rcTripHTML(G, F, isOwner) : ''}
    <div class="ftgrid2">
      <div class="card ${alone ? 'ftpulse' : ''}"><h2>Invite the group</h2><p class="small muted">${alone ? 'It’s just you so far. Send the link to the group chat, so everyone can add their photos and clips.' : 'Anyone with the link can join with their name. No app or account needed.'}</p>
        ${G.linkOld && !isOwner ? `<p class="note">The organiser turned off the old invite link. Ask <b data-noi18n>${esc(ftNick(G, T.owner))}</b> for the new one to invite more people.</p>` : `<div class="row"><button class="btn teal" data-act="ftInvite" data-p="whatsapp" style="--c:#25d366">Invite on WhatsApp</button>${navigator.share ? '<button class="btn" data-act="ftInvite" data-p="share">Share link…</button>' : ''}<button class="btn ghost" data-act="ftInvite" data-p="copy">Copy link</button></div>`}</div>
      <div class="card"><h2>Add your photos and clips</h2><p class="small muted">Photos are resized and clips trimmed to their best ${FT_MAX_CLIP} seconds on your phone first, so uploads stay small on mobile data. Location is removed. Your name shows on everything you add, and you can tap any of yours to add a note.</p>
        <button class="btn primary" data-act="ftPick">${ico('plus', 18)} Add photos and clips</button>${mine ? `<span class="small muted" style="margin-left:8px">You added ${mine}</span>` : ''}
        <div id="ftq">${ftQueueHTML()}</div></div>
    </div>
    ${G.items.length > 1 ? `<div class="card ftpickc"><div><h2>Pick the best together</h2><p class="small muted">Compare similar shots from everyone side by side and star your favourites.${isOwner ? ' You decide what goes in the reel.' : ` <b data-noi18n>${esc(ftNick(G, G.trip.owner))}</b> decides what goes in the reel.`}</p>
      <p class="small">${plural(G.items.reduce((s, i) => s + i.votes.length, 0), 'star')} so far${isOwner && G.items.some(i => i.pick) ? ` · ${G.items.filter(i => i.pick === 'in').length} in, ${G.items.filter(i => i.pick === 'out').length} out` : ''}${isOwner && G.trip.selAt && G.items.some(i => i.added > G.trip.selAt) ? ` · <b>${plural(G.items.filter(i => i.added > G.trip.selAt).length, 'new item')} to review</b>` : ''}</p></div>
      <button class="btn" data-act="ftPicks">${STAR} ${isOwner ? 'Review picks' : 'Pick favourites'}</button></div>` : ''}
    <div class="card ftreel"><div><h2>Make our reel</h2>${G.trip.approved ? `<p class="ftok">✓ Approved reel: <b data-noi18n>${esc(G.trip.approved.name)}</b> (version ${G.trip.approved.n}) · ${G.trip.approved.len} s · approved ${fmtDate(G.trip.approved.at)} by <span data-noi18n>${esc(ftNick(G, G.trip.approved.by))}</span></p>` : ''}<p class="small muted">${G.items.length ? `Everyone’s ${plural(ph, 'photo')} and ${plural(cl, 'clip')} go into one highlight reel and album, made on your phone. It downloads about ${Math.max(1, Math.round(mb))} MB.` : 'Once people add photos and clips, anyone can make one reel from all of it.'}</p></div>
      <button class="btn primary big" data-act="ftReel" ${G.items.length ? '' : 'disabled'}>${ico('studio', 20)} Make our reel</button></div>
    ${G.trip.recap ? '' : rcTripHTML(G, F, isOwner)}
    ${ftDraftsHTML(G, F)}
    ${G.members.length > 1 && G.items.length ? `<div class="row" style="margin:16px 0 8px" role="group" aria-label="Show"><button class="chip" data-act="ftFilter" data-v="" aria-pressed="${!S.ftFilter}">Everyone</button>${G.members.filter(m => G.items.some(i => i.member === m.id)).map(m => `<button class="chip" data-act="ftFilter" data-v="${m.id}" aria-pressed="${S.ftFilter === m.id}" data-noi18n>${esc(m.nick)}</button>`).join('')}</div>` : ''}
    ${items.length ? `<div class="grid ftg">${items.map(i => `<button class="fti" data-act="ftView" data-id="${i.id}" aria-label="Open"><img src="${ftUrl(rec, i.id, 'thumb')}" alt="" loading="lazy" decoding="async">${i.kind === 'video' ? `<span class="v">${i.dur ? Math.round(i.dur) + 's' : 'clip'}</span>` : ''}<span class="by" data-noi18n style="--c:${ftColor(G, i.member)}">${esc(ftNick(G, i.member))}</span>${i.caption ? '<span class="cap" aria-label="Has a note">✎</span>' : ''}${i.votes?.length ? `<span class="stars">★ ${i.votes.length}</span>` : ''}</button>`).join('')}</div>` : `<p class="empty">No photos or clips yet. Add yours, and invite the group.</p>`}
    ${ftAccessHTML(G, rec, isOwner)}`;
  ftDraftMedia();
}
/* who can see, add and manage; the organiser removes people, turns the link off and shares a view-only album */
function ftAccessHTML(G, rec, isOwner) {
  const T = G.trip, org = ftNick(G, T.owner), others = G.members.filter(m => m.id !== T.owner);
  return `<div class="card ftacc" style="margin-top:18px"><h2>People and privacy</h2>
    <ul class="ftrules">
      <li><b>Who can see the trip:</b> the ${plural(G.members.length, 'person', 'people')} in it, and anyone who opens the invite link${T.album ? ', plus anyone with the album link (the kept photos and clips only, view only)' : ''}.</li>
      <li><b>Who can add:</b> everyone in the trip adds photos, clips and notes, stars favourites, reacts and suggests changes to reels.</li>
      <li><b>Who manages it:</b> <span data-noi18n>${esc(org)}</span>${isOwner ? ' (you)' : ''}, the organiser: trip details, which photos go in, the approved reel, removing people, the invite link and deleting the trip.</li>
      <li><b>Location:</b> photos and clips are shared without their GPS location. The only place shown is what the organiser types.</li>
      <li><b>How long:</b> everything shared here is deleted on ${fmtDate(T.expires)}. Save the reel and the photos you want to keep.</li>
      <li><b>AI:</b> nothing in a Friends trip is sent to AI services. Making the reel happens on your phone. Premium AI edits in the photo editor always ask first.</li></ul>
    ${isOwner ? `${others.length ? `<h3>People</h3><div class="ftpeople">${others.map(m => `<div class="ftpr"><span class="chip ftm" style="--c:${ftColor(G, m.id)}"><i data-noi18n>${esc((m.nick[0] || '?').toUpperCase())}</i><b data-noi18n style="font-weight:600">${esc(m.nick)}</b><span class="ftn">${G.items.filter(i => i.member === m.id).length}</span></span><button class="btn sm ghost" data-act="ftKick" data-id="${m.id}">Remove</button></div>`).join('')}</div>` : ''}
      <h3>Invite link</h3><p class="small muted">If the link went to the wrong chat, turn it off. People already in the trip stay in, and you get a new link to share.</p>
      <div class="row"><button class="btn sm" data-act="ftRelink">Turn off this link and make a new one</button></div>
      <h3>Album link</h3><p class="small muted">A view-only album of the photos and clips the group kept (not the ones left out), for family or anyone not in the trip. They can’t add or change anything. Ends with the trip.</p>
      <div class="row">${T.album ? `${rec.album ? '<button class="btn sm teal" data-act="ftAlbum" data-p="share">Share album link</button><button class="btn sm ghost" data-act="ftAlbum" data-p="copy">Copy</button>' : '<button class="btn sm teal" data-act="ftAlbum" data-p="new">Get the album link</button>'}<button class="btn sm ghost" data-act="ftAlbum" data-p="off">Turn off</button>` : '<button class="btn sm teal" data-act="ftAlbum" data-p="new">Make an album link</button>'}</div>` : ''}
    <div class="row" style="margin-top:12px">${isOwner ? '<button class="btn danger" data-act="ftDrop">Delete this trip for everyone</button>' : '<button class="btn" data-act="ftLeave">Leave this trip</button>'}</div></div>`;
}
A.ftKick = async d => {
  const F = S.ft, G = F.G, nick = ftNick(G, d.id), n = G.items.filter(i => i.member === d.id).length;
  const dl = dialog(`<h3>Remove ${esc(nick)} from the trip?</h3><p>They won’t be able to open the trip any more. The invite link changes too, so they can’t join again with it. You’ll get the new link to share with anyone else.</p>
    ${n ? `<label class="sw"><input type="checkbox" id="ftKd"> Also delete the ${plural(n, 'photo or clip', 'photos and clips')} they added</label><p class="small muted">If you keep them, they stay in the trip with ${esc(nick)}’s name.</p>` : ''}
    <div class="row"><button class="btn danger" id="ftKy">Remove</button><button class="btn" id="ftKn">Cancel</button></div>`);
  $('#ftKn').onclick = () => { dl.hidden = true; };
  $('#ftKy').onclick = async () => {
    $('#ftKy').disabled = true;
    try { const r = await ftApi({ action: 'kick', ...ftWho(F.rec), who: d.id, drop: !!$('#ftKd')?.checked }); F.rec.key = r.key; dl.hidden = true; ftGot(F, r); toast(`${nick} was removed. Share the new invite link with anyone else.`, 5000); }
    catch (e) { $('#ftKy').disabled = false; toast(e.message); }
  };
};
A.ftRelink = async () => {
  if (!await confirmDlg('Turn off this invite link?', 'Anyone with the old link can no longer join or see the trip. People already in it stay in. You get a new link to share.', 'Turn off and make new')) return;
  const F = S.ft; try { const r = await ftApi({ action: 'relink', ...ftWho(F.rec) }); F.rec.key = r.key; ftGot(F, r); toast('Done. The old link no longer works.'); } catch (e) { toast(e.message); }
};
A.ftAlbum = async d => {
  const F = S.ft, G = F.G, t = G.trip.title;
  if (d.p === 'off') {
    if (!await confirmDlg('Turn off the album link?', 'People with the album link can’t see the photos any more. You can make a new link later.', 'Turn off')) return;
    try { ftGot(F, await ftApi({ action: 'album', ...ftWho(F.rec), on: false })); delete F.rec.album; ftPut(F.rec); ftRepaint(); toast('Album link turned off'); } catch (e) { toast(e.message); }
    return;
  }
  if (d.p === 'new') {
    if (G.trip.album && !await confirmDlg('Make a new album link?', 'The album link you shared before stops working.', 'Make new link')) return;
    try { const r = await ftApi({ action: 'album', ...ftWho(F.rec), on: true }); F.rec.album = r.akey; ftGot(F, r); } catch (e) { return toast(e.message); }
  }
  const url = `${location.origin}/album#${F.rec.id}.${F.rec.album}`, msg = `Our trip “${t}”: the photos and clips we picked, in one album. ${url}`;
  if (d.p !== 'copy' && navigator.share) { try { await navigator.share({ title: t, text: msg, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Album link copied'); } catch (e) { toast(url, 8000); }
};
A.ftFilter = d => { S.ftFilter = d.v; ftPaint(); };
A.ftInvite = async d => {
  const F = S.ft, url = ftLink(F.rec), t = F.G?.trip.title || F.rec.title;
  const msg = `Add your photos and clips to our trip “${t}” on TripEdit. It makes one reel from everyone’s videos. Join here: ${url}`;
  if (d.p === 'whatsapp') { const href = 'https://wa.me/?text=' + encodeURIComponent(msg); if (onPhone()) location.href = href; else { const w = window.open(href, '_blank'); if (w) w.opener = null; } }
  else if (d.p === 'share') { try { await navigator.share({ title: t, text: msg, url }); } catch (e) { if (e.name !== 'AbortError') toast('Sharing didn’t work here. Use Copy link.'); } }
  else { try { await navigator.clipboard.writeText(msg); toast('Invite copied. Paste it in the group chat.'); } catch (e) { toast(url, 8000); } }
};
A.ftLeave = async () => {
  if (!await confirmDlg('Leave this trip?', 'It will be removed from this phone. Photos you added stay in the shared album until the trip ends. You can join again with the invite link.', 'Leave')) return;
  ftDel(S.ft.rec.id); S.ft = null; go('home');
};
A.ftDrop = async () => {
  if (!await confirmDlg('Delete this trip for everyone?', 'All shared photos and clips are deleted from TripEdit’s storage now, for everyone. Photos on people’s phones aren’t affected.', 'Delete trip')) return;
  try { await ftApi({ action: 'drop', ...ftWho(S.ft.rec) }); ftDel(S.ft.rec.id); S.ft = null; toast('Trip deleted'); go('home'); } catch (e) { toast(e.message); }
};

/* view one shared photo or clip */
A.ftView = async d => {
  const F = S.ft, G = F.G, i = G.items.find(x => x.id === d.id); if (!i) return;
  const can = i.member === G.me || G.trip.owner === G.me, url = ftUrl(F.rec, i.id, 'file');
  const dl2 = dialog(`<div class="ftview">${i.kind === 'video' ? `<video controls playsinline autoplay poster="${ftUrl(F.rec, i.id, 'thumb')}"></video>` : `<img src="${url}" alt="">`}</div>
    <p class="small muted">Added by <b data-noi18n style="color:${ftColor(G, i.member)}">${esc(ftNick(G, i.member))}</b>${i.time ? ' · ' + fmtDay(dayKeyOf(i.time)) + ' ' + fmtTime(i.time) : ''}</p>
    ${can ? `<label class="small muted">Note on this moment (optional)<input type="text" id="ftCap" maxlength="140" value="${esc(i.caption || '')}" placeholder="${i.kind === 'video' ? 'Aman finally jumps in!' : 'Sunrise at the fort'}"></label>` : i.caption ? `<p class="ftcap" data-noi18n>“${esc(i.caption)}”</p>` : ''}
    <div class="row"><button class="btn" id="ftSave">Save</button>${G.trip.owner === G.me && i.kind === 'photo' && G.trip.cover !== i.id ? '<button class="btn" id="ftCover">Use as cover</button>' : ''}${can ? '<button class="btn danger" id="ftRm">Remove</button>' : ''}<button class="btn ghost" id="ftClose">Close</button></div>`);
  let blobUrl = null;
  if (i.kind === 'video') { try { const b = await (await fetch(url)).blob(); blobUrl = URL.createObjectURL(b); const v = $('.ftview video', dl2); if (v) v.src = blobUrl; } catch (e) { toast('Couldn’t load the clip'); } }
  const close = () => {
    dl2.hidden = true; if (blobUrl) URL.revokeObjectURL(blobUrl);
    const c = $('#ftCap')?.value.trim(); // a changed note is saved on close
    if (can && c != null && c !== (i.caption || '')) ftApi({ action: 'caption', ...ftWho(F.rec), item: i.id, caption: c }).then(r => { i.caption = r.caption; ftRepaint(); toast('Note saved'); }, e => toast(e.message));
  };
  if ($('#ftCap')) $('#ftCap').onkeydown = e => { if (e.key === 'Enter') close(); };
  if ($('#ftCover')) $('#ftCover').onclick = async () => { try { ftGot(F, await ftApi({ action: 'details', ...ftWho(F.rec), cover: i.id })); close(); toast('Cover updated'); } catch (e) { toast(e.message); } };
  $('#ftClose').onclick = close;
  $('#ftSave').onclick = async () => { try { const b = await (await fetch(url)).blob(); saveFile(b, `${slug(G.trip.title)}-${i.id}.${i.kind === 'video' ? (b.type.includes('mp4') ? 'mp4' : 'webm') : 'jpg'}`); } catch (e) { toast('Couldn’t download it'); } };
  if (can) $('#ftRm').onclick = async () => { try { await ftApi({ action: 'remove', ...ftWho(F.rec), item: i.id }); G.items = G.items.filter(x => x.id !== i.id); close(); ftRepaint(); toast('Removed'); } catch (e) { toast(e.message); } };
};

/* ---------- adding photos and clips: made small and private on the phone, then uploaded one by one ---------- */
A.ftPick = () => { const p = $('#ftPicker') || Object.assign(document.body.appendChild(document.createElement('input')), { type: 'file', id: 'ftPicker', multiple: true, accept: MEDIA_ACCEPT, hidden: true }); p.onchange = () => { ftAdd([...p.files]); p.value = ''; }; p.click(); };
/* the upload list: what is being prepared and sent, what was skipped and why, and what failed (with Try again) */
function ftQueueHTML() {
  const q = S.ftq, F = S.ft; if (!q.length) return ftPendingHTML();
  const n = st => q.filter(x => x.st === st).length, done = n('done'), skip = q.filter(x => x.st === 'skip'), bad = q.filter(x => x.st === 'error' || x.st === 'bad'), cur = q.find(x => x.st === 'prep' || x.st === 'up');
  const fin = done + skip.length + bad.length, pct = Math.round((fin + (cur ? (cur.st === 'up' ? 0.5 + cur.p / 2 : cur.p / 2) : 0)) / q.length * 100);
  const head = cur ? `${cur.st === 'prep' ? (cur.kind === 'video' ? 'Preparing clip' : 'Preparing photo') : 'Uploading'} ${fin + 1} of ${q.length}…` : `${plural(done, 'file')} added`;
  return `<div class="prog" aria-live="polite" style="margin-top:12px"><div class="row" style="justify-content:space-between"><strong>${head}</strong><span class="small muted">${(q.reduce((s, x) => s + (x.sent || 0), 0) / 1048576).toFixed(1)} MB sent</span></div>
    <div class="bar"><span style="width:${pct}%"></span></div>
    <p class="small muted ftqsum">${[done && `${done} added`, skip.length && `${skip.length} already in the trip`, bad.length && `${bad.length} not added`, n('wait') && `${n('wait')} waiting`].filter(Boolean).join(' · ')}</p>
    ${cur?.kind === 'video' && cur.st === 'prep' ? '<p class="small muted">Clips are prepared in real time, so keep this screen open.</p>' : ''}
    ${skip.length ? `<details class="small muted"><summary>Skipped ${plural(skip.length, 'duplicate')}</summary>${skip.slice(0, 20).map(x => `<div data-noi18n>${esc(x.name)}: <span>${esc(x.err)}</span></div>`).join('')}</details>` : ''}
    ${bad.length ? `<div class="fails">${bad.slice(0, 8).map(x => `<div class="fail"><span><strong data-noi18n>${esc(x.name)}</strong><br><span class="small muted">${esc(x.err)}</span></span></div>`).join('')}${bad.length > 8 ? `<p class="small muted">and ${bad.length - 8} more</p>` : ''}${bad.some(x => x.st === 'error' && x.f) ? '<button class="btn sm" data-act="ftRetry">Try again</button>' : ''}</div>` : ''}</div>`;
}
/* adding stopped last time (page closed, phone locked...): the files can't be re-read, so ask to pick them again; ones already in are skipped */
const ftPendKey = id => 'tripedit:ftpend:' + id;
function ftPending(id, n) { try { if (n) localStorage.setItem(ftPendKey(id), String(n)); else if (n === 0) localStorage.removeItem(ftPendKey(id)); return +localStorage.getItem(ftPendKey(id)) || 0; } catch (e) { return 0; } }
function ftPendingHTML() {
  const F = S.ft, n = F && ftPending(F.rec.id); if (!n) return '';
  return `<div class="note" style="margin-top:12px">${plural(n, 'file')} didn’t finish adding last time. Tap Add photos and clips and pick them again: anything already in the trip is skipped automatically. <button class="btn sm ghost" data-act="ftPendX">Dismiss</button></div>`;
}
A.ftPendX = () => { ftPending(S.ft.rec.id, 0); ftPaintQ(true); };
let ftQT = 0;
const ftPaintQ = now => { if (!now && ftQT) return; ftQT = setTimeout(() => { ftQT = 0; const el = $('#ftq'); if (el) el.innerHTML = ftQueueHTML(); }, now ? 0 : 200); };
const FT_BAD_TYPES = { pdf: 'a document', doc: 'a document', docx: 'a document', txt: 'a text file', zip: 'a zip file', mp3: 'a sound file', m4a: 'a sound file', wav: 'a sound file', aac: 'a sound file', opus: 'a voice note', gif: 'an animation' };
function ftAdd(files, o = {}) {
  if (S.ftq.length && S.ftq.every(x => !['wait', 'prep', 'up'].includes(x.st))) S.ftq = [];
  for (const f of files) {
    const ext = (/\.([a-z0-9]+)$/i.exec(f.name)?.[1] || '').toLowerCase();
    if (!isMediaFile(f) || ext === 'gif') S.ftq.push({ name: f.name, st: 'bad', err: `Not added: ${FT_BAD_TYPES[ext] ? 'this is ' + FT_BAD_TYPES[ext] : 'only photos and videos can be added'}.` });
    else if (f.size > 4 * 1073741824) S.ftq.push({ name: f.name, st: 'bad', err: 'Not added: this file is over 4 GB.' });
    else S.ftq.push({ f, name: f.name, kind: isVideoFile(f) ? 'video' : 'photo', st: 'wait', p: 0, cover: !!o.cover });
  }
  if (S.ft) ftPending(S.ft.rec.id, S.ftq.filter(x => x.st === 'wait').length || null);
  ftPaintQ(true); ftRun();
}
A.ftRetry = () => { for (const x of S.ftq) if (x.st === 'error' && x.f) { x.st = 'wait'; x.err = null; } ftPaintQ(true); ftRun(); };
/* a fingerprint of the original file (size + its first and last bytes), so the same photo picked twice, or already shared by a friend, is skipped */
async function ftFp(f) {
  try {
    const head = await f.slice(0, 262144).arrayBuffer(), tail = await f.slice(Math.max(0, f.size - 65536)).arrayBuffer(), sz = new TextEncoder().encode(String(f.size) + ':');
    const all = new Uint8Array(sz.length + head.byteLength + tail.byteLength); all.set(sz); all.set(new Uint8Array(head), sz.length); all.set(new Uint8Array(tail), sz.length + head.byteLength);
    return [...new Uint8Array(await crypto.subtle.digest('SHA-256', all))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join('');
  } catch (e) { return null; }
}
async function ftRun() {
  if (S.ftRunning) return; S.ftRunning = true; const F = S.ft; let lock = null;
  try { lock = await navigator.wakeLock?.request('screen'); } catch (e) { }
  try {
    for (let x; (x = S.ftq.find(q => q.st === 'wait')) && S.ft === F;) {
      try {
        x.st = 'prep'; ftPaintQ();
        x.fp = x.fp || await ftFp(x.f);
        const had = x.fp && (F.G?.items.find(i => i.fp === x.fp) || S.ftq.find(y => y !== x && y.fp === x.fp && (y.st === 'done' || y.st === 'up' || y.st === 'prep')));
        if (had) { x.st = 'skip'; x.err = had.member ? `already added by ${had.member === F.G.me ? 'you' : ftNick(F.G, had.member)}` : 'picked twice'; x.f = null; continue; }
        const prep = await ftLimit(x.kind === 'video' ? ftClip(x.f, p => { x.p = p; ftPaintQ(); }) : ftPhoto(x.f), x.kind === 'video' ? 120e3 : 45e3, x.kind);
        x.st = 'up'; x.p = 0; ftPaintQ();
        const r = await ftUpload(F.rec, x.kind, { ...prep, fp: x.fp }, p => { x.p = p; ftPaintQ(); });
        x.sent = prep.file.size + prep.thumb.size; x.st = 'done'; x.f = null; x.item = r.item;
        if (x.cover && r.item) ftApi({ action: 'details', ...ftWho(F.rec), cover: r.item }).then(G => ftGot(F, G), () => { });
      } catch (e) {
        if (e.dup) { x.st = 'skip'; x.err = `already added by ${e.by === F.G?.me ? 'you' : ftNick(F.G, e.by)}`; x.f = null; continue; }
        x.st = 'error'; x.err = e.message || String(e); if (e.status && e.status !== 502 && e.status !== 0) x.f = null;
        if (e.status === 409 || e.status === 507 || e.status === 404) { for (const y of S.ftq) if (y.st === 'wait') { y.st = 'error'; y.err = x.err; y.f = null; } }
      } finally { ftPending(F.rec.id, S.ftq.filter(q => q.st === 'wait' || q.st === 'prep' || q.st === 'up').length || 0); ftPaintQ(); }
    }
  } finally { S.ftRunning = false; try { lock?.release(); } catch (e) { } }
  const n = S.ftq.filter(q => q.st === 'done').length; if (n && S.ft === F) { toast(`${plural(n, 'file')} added to the trip`); ftLoad(true); }
  ftPaintQ(true);
}
async function ftPhoto(f) {
  const meta = /jpe?g$/i.test(f.name) || /jpeg/.test(f.type) ? await readJpegMeta(f) : {};
  const bmp = await decodeImage(f), c = scaled(bmp, FT_PHOTO_SIDE); if (bmp.close) bmp.close();
  const time = meta.time || utcToWall(f.lastModified || Date.now());
  const file = await withExif(await toBlob(c, 'image/jpeg', 0.85), time, null); // capture time only: never GPS
  return { file, thumb: await toBlob(scaled(c, FT_THUMB_SIDE), 'image/jpeg', 0.72), w: c.width, h: c.height, time };
}
/* every file gets a time limit, so one photo or clip the phone can't read never stalls the rest of the queue */
function ftLimit(job, ms, kind) {
  let t; return Promise.race([job, new Promise((_, rej) => { t = setTimeout(() => rej(Object.assign(new Error(kind === 'video' ? 'This clip took too long to prepare. Keep this screen open and tap Try again.' : 'This photo couldn’t be read on this phone.'), { status: 502 })), ms); })]).finally(() => clearTimeout(t));
}
/* a clip: its best part (up to 15 s), re-recorded at 720p. That drops the location stored in phone videos and keeps uploads small. */
async function ftClip(f, onP) {
  const meta = await readMovMeta(f), tmp = { name: f.name };
  const thumb720 = await analyzeVideo(tmp, f); // finds the best moment (tmp.seg) and gives a frame for the thumbnail
  const dur = tmp.dur, len = Math.min(FT_MAX_CLIP, dur), mid = tmp.seg ? tmp.seg.in + tmp.seg.len / 2 : dur / 2, t0 = clamp(mid - len / 2, 0, Math.max(0, dur - len));
  const k = Math.min(1, FT_CLIP_SIDE / Math.min(tmp.w, tmp.h)), W = Math.round(tmp.w * k / 2) * 2, Hh = Math.round(tmp.h * k / 2) * 2;
  const v = takeVideo(), url = URL.createObjectURL(f); v.src = url;
  const c = canvasOf(W, Hh), x = c.getContext('2d'); let ac = null, src = null, rec = null, raf = 0;
  try {
    await once(v, 'loadedmetadata', 15000); v.currentTime = t0; await once(v, 'seeked', 8000);
    const stream = c.captureStream(30);
    // iPhone: the sound context unlocked by the tap on "Add photos and clips" (mediaUnlock). A context that won't start
    // (no tap, or Safari says no) would wait forever, so after 1.5 s the clip is prepared without sound instead.
    try { if (!S.ftAC || S.ftAC.state === 'closed') S.ftAC = takeAC(); ac = S.ftAC; if (ac.state !== 'running') await Promise.race([ac.resume(), sleep(1500)]); if (ac.state !== 'running') throw new Error('no sound'); v._wired = true; v.muted = false; src = ac.createMediaElementSource(v); const dest = ac.createMediaStreamDestination(); src.connect(dest); stream.addTrack(dest.stream.getAudioTracks()[0]); } catch (e) { ac = null; }
    const mime = pickMime(!!ac); rec = makeRecorder(stream, mime, { videoBitsPerSecond: 2.5e6, ...(mime ? { audioBitsPerSecond: 96e3 } : {}) });
    const chunks = []; rec.ondataavailable = e => e.data.size && chunks.push(e.data);
    const stopped = new Promise(r => { rec.onstop = r; });
    const draw = () => { x.drawImage(v, 0, 0, W, Hh); onP(clamp((v.currentTime - t0) / len, 0, 1)); if (v.currentTime >= t0 + len || v.ended) { rec.state !== 'inactive' && rec.stop(); v.pause(); return; } raf = requestAnimationFrame(draw); };
    x.drawImage(v, 0, 0, W, Hh); rec.start(1000);
    try { await v.play(); } catch (e) { v.muted = true; await v.play(); } // no sound if the browser blocks it (without a sound context the clip plays muted)
    raf = requestAnimationFrame(draw);
    await Promise.race([stopped, sleep((len + 20) * 1000).then(() => { throw new Error('Preparing this clip took too long. Keep the screen open and try again.'); })]);
    const type = (rec.mimeType || mime || 'video/webm').split(';')[0], file = new Blob(chunks, { type });
    if (!file.size) throw new Error('This clip couldn’t be prepared in this browser.');
    return { file, thumb: await toBlob(scaled(await decodeImage(thumb720), FT_THUMB_SIDE), 'image/jpeg', 0.72), w: W, h: Hh, dur: Math.round(len * 10) / 10, time: meta.time ? meta.time + t0 * 1000 : utcToWall(f.lastModified || Date.now()) };
  } finally { cancelAnimationFrame(raf); try { rec?.state !== 'inactive' && rec?.stop(); } catch (e) { } try { src?.disconnect(); } catch (e) { } giveVideo(v); freeCanvas(c); URL.revokeObjectURL(url); }
}
function ftUpload(rec, kind, p, onP) {
  const fd = new FormData(); for (const [k, v] of Object.entries({ ...ftWho(rec), kind, w: p.w, h: p.h, dur: p.dur || '', time: p.time || '', fp: p.fp || '', ...(p.flag ? { flag: p.flag } : {}) })) fd.set(k, String(v));
  fd.set('thumb', p.thumb, 'thumb.jpg'); fd.set('file', p.file, kind === 'photo' ? 'photo.jpg' : 'clip');
  return new Promise((res, rej) => {
    const r = new XMLHttpRequest(); r.open('POST', '/api/trip/upload'); r.timeout = 180000; r.ontimeout = () => rej(Object.assign(new Error('The upload stalled. Tap Try again when the connection is better.'), { status: 0 })); r.upload.onprogress = e => e.lengthComputable && onP(e.loaded / e.total);
    r.onload = () => { let j = {}; try { j = JSON.parse(r.responseText); } catch (e) { } r.status === 200 ? res(j) : rej(Object.assign(new Error(j.error || 'Upload failed (' + r.status + ')'), { status: r.status, dup: j.dup, by: j.by })); };
    r.onerror = () => rej(Object.assign(new Error('No connection. Tap Try again when you’re back online.'), { status: 0 })); r.send(fd);
  });
}

/* ---------- make our reel: everything goes into a normal trip on this phone, then the usual album + reel steps ---------- */
A.ftReel = async () => {
  const F = S.ft, G = F.G; if (!G?.items.length) return;
  // the organiser sees new arrivals before they can reach the reel
  const fresh = G.trip.owner === G.me && G.trip.selAt ? G.items.filter(i => i.added > G.trip.selAt).length : 0;
  if (fresh && await confirmDlg(`${plural(fresh, 'new photo or clip', 'new photos and clips')} since you approved the picks`, 'Review them first? Otherwise TripEdit treats them like everything you haven’t decided on.', 'Review first')) { S.ftp && (S.ftp.filter = 'new'); return go('ftpick'); }
  const eff = await ftpForReel(); // what the group's picks put in or leave out
  const all = await DB.all('projects'); let P = all.find(p => p.group === F.rec.id);
  if (!P) { P = newProject(); Object.assign(P, { group: F.rec.id, title: G.trip.title, titleEdited: true }); P.settings.sound = 'mix'; } // friends' clips keep their laughs and ambient sound under the music
  P.groupNames = Object.fromEntries(G.members.map(m => [m.id, m.nick]));
  S.project = P; S.thumbs.clear(); S.files.clear(); S.out = { reel: null, photos: null };
  if (P.items.length) { await openProject(P.id, 'upload'); P = S.project; P.groupNames = Object.fromEntries(G.members.map(m => [m.id, m.nick])); } else { await saveProject(true); go('upload'); } // reopening loads a fresh copy
  const sync = () => ftSyncPicks(P, G, eff); sync();
  const have = new Set(P.items.map(i => i.groupItem)), todo = G.items.filter(i => !have.has(i.id) && eff.get(i.id) !== 'out');
  if (!todo.length) { saveProject(); toast('Your copy is up to date with the group’s picks'); if (P.items.some(i => i.status === 'done')) go(P.highlights ? 'review' : 'upload'); return; }
  toast(`Downloading ${plural(todo.length, 'photo and clip', 'photos and clips')}…`, 4000);
  let n = 0;
  for (let k = 0; k < todo.length; k += 4) { // a few at a time: fast on Wi-Fi, gentle on a weak connection
    const got = await Promise.all(todo.slice(k, k + 4).map(async i => { try { const b = await (await fetch(ftUrl(F.rec, i.id, 'file'))).blob(); return { i, b }; } catch (e) { return null; } }));
    if (S.project !== P) return;
    const files = [];
    for (const g of got) { if (!g || !g.b.size) continue; const ext = g.i.kind === 'video' ? (g.b.type.includes('mp4') ? 'mp4' : 'webm') : 'jpg'; const f = new File([g.b], `${slug(ftNick(G, g.i.member))}-${g.i.id}.${ext}`, { type: g.b.type, lastModified: g.i.time || g.i.added }); files.push(f); S.ftMeta = S.ftMeta || new Map(); S.ftMeta.set(f.name, g.i); }
    n += files.length; if (files.length) await addFiles(files);
    for (const it of P.items) { const g = S.ftMeta?.get(it.name); if (g && !it.groupItem) { it.groupItem = g.id; it.by = ftNick(G, g.member); it.byId = g.member; it.groupTime = g.time || null; } }
    sync(); saveProject();
  }
  if (n < todo.length) toast(`${todo.length - n} couldn’t be downloaded. Tap Make our reel again to retry.`, 5000);
  else toast('All downloaded. Tap “Create my highlights” when the import finishes.', 5000);
};

/* the group's decisions on this phone's copy: In = must include, Out (or another take of a group, or removed from the
   shared trip) = skipped, stars kept for the reel. The originals in the copy are never deleted, so nothing is lost. */
function ftSyncPicks(P, G, eff) {
  const byId = new Map(G.items.map(i => [i.id, i])); let changed = false;
  for (const it of P.items) {
    if (!it.groupItem) continue;
    const g = byId.get(it.groupItem), want = !g ? 'out' : g.pick === 'in' ? 'in' : eff.get(g.id) === 'out' ? 'out' : null;
    const before = [!!it.excluded, !!it.locked];
    if (want) Object.assign(it, { excluded: want === 'out', locked: want === 'in', ftSet: true });
    else if (it.ftSet) Object.assign(it, { excluded: false, locked: false, ftSet: false }); // the group undecided it: back to TripEdit's choice (this phone's own choices stay)
    if (before[0] !== !!it.excluded || before[1] !== !!it.locked) changed = true;
    it.votes = g?.votes.length || 0; it.byId = g?.member || it.byId;
  }
  if (changed && P.reel) P.reelStale = true;
  return changed;
}

/* ---------- joining from an invite link ---------- */
function ftBoot() {
  if (location.pathname === '/recap') {
    const m = /^#([a-z2-9]{10})\.([0-9a-f]{36})$/.exec(location.hash); history.replaceState(null, '', '/');
    if (!m) { toast('This recap link looks incomplete. Ask for it again.', 6000); return false; }
    S.recapLink = { id: m[1], key: m[2] }; go('recap'); return true;
  }
  if (location.pathname === '/album') {
    const m = /^#([a-z2-9]{10})\.([0-9a-f]{36})$/.exec(location.hash); history.replaceState(null, '', '/');
    if (!m) { toast('This album link looks incomplete. Ask for it again.', 6000); return false; }
    S.album = { id: m[1], key: m[2] }; go('album'); return true;
  }
  if (location.pathname !== '/join') return false;
  const m = /^#([a-z2-9]{10})\.([0-9a-f]{36})$/.exec(location.hash); history.replaceState(null, '', '/');
  if (!m) { toast('This invite link looks incomplete. Ask your friend to send it again.', 6000); return false; }
  const [, id, key] = m; if (ftAll()[id]) { openFriends(id); return true; }
  S.join = { id, key }; go('join'); return true;
}
function viewJoin() {
  const J = S.join; if (!J) return go('home');
  main.innerHTML = `<section class="band"><div class="wrap" style="max-width:560px"><p class="kicker"><i></i>Friends trip</p><div id="ftJoin"><h1>You’re invited</h1><p class="muted">Loading the trip…</p></div></div></section>`;
  (async () => {
    let p; try { p = await ftPeek(J); } catch (e) { const el = $('#ftJoin'); if (el) el.innerHTML = `<h1>This link doesn’t work</h1><p class="muted">${esc(e.status === 501 ? 'Friends trips aren’t switched on yet.' : e.message)}</p><button class="btn primary" data-act="home">Go to TripEdit</button>`; return; }
    const el = $('#ftJoin'); if (!el || S.join !== J) return; const names = p.members.map(m => m.nick);
    el.innerHTML = `<h1>Join “${esc(p.trip.title)}”</h1>${[ftRange(p.trip), p.trip.place].filter(Boolean).length ? `<p class="muted" data-noi18n>${esc([ftRange(p.trip), p.trip.place].filter(Boolean).join(' · '))}</p>` : ''}
      <p class="muted"><b data-noi18n>${esc(names.slice(0, 4).join(', '))}${names.length > 4 ? ` +${names.length - 4}` : ''}</b> · <span>${p.photos + p.clips ? `${plural(p.photos, 'photo')} · ${plural(p.clips, 'clip')} so far` : 'Nothing added yet'}</span></p>
      ${p.trip.recapAt ? '<p class="note">🎁 <b>The trip recap has dropped.</b> Join to watch it and see the awards.</p>' : ''}
      <label class="small muted">Your name (so friends know who added what)<input type="text" id="ftJN" maxlength="24" value="${esc(ftMyNick())}" placeholder="Your name"></label>
      <div class="row" style="margin-top:12px"><button class="btn primary big" id="ftJGo">Join the trip</button></div>
      <div class="note fthow"><b>What you can do</b><ul><li>See everything the group adds, and add your own photos and clips with a short note.</li><li>Star your favourites and react to reel drafts.</li><li><b data-noi18n>${esc(p.organiser || 'The organiser')}</b> organises the trip: they set the details, decide which photos go in, approve the reel, and can remove things or people.</li></ul></div>
      <p class="small muted">No account needed. Photos you add are made smaller on your phone, shared without their location with everyone in the trip, and deleted on ${fmtDate(p.trip.expires)}.</p>`;
    $('#ftJN').focus();
    $('#ftJGo').onclick = async () => {
      const nick = $('#ftJN').value.trim(); if (!nick) return $('#ftJN').focus(); $('#ftJGo').disabled = true;
      try {
        const r = await ftApi({ action: 'join', trip: J.id, key: J.key, nick }); ftMyNick(nick);
        const rec = { id: J.id, key: J.key, member: r.member, token: r.token, nick, title: r.trip.title, owner: false, expires: r.trip.expires, seen: Date.now() };
        ftPut(rec); S.join = null; S.ft = { rec, G: r }; go('friends'); toast(`You joined ${r.trip.title}. Add your photos and clips.`);
      } catch (e) { $('#ftJGo').disabled = false; toast(e.message); }
    };
  })();
}
/* ---------- a view-only album link: the photos and clips the group kept, for people who aren't in the trip ---------- */
function viewAlbum() {
  const A0 = S.album; if (!A0) return go('home');
  main.innerHTML = `<section class="band"><div class="wrap" style="max-width:980px" id="ftAlb"><p class="kicker"><i></i>Trip album</p><p class="muted">Loading the album…</p></div></section>`;
  (async () => {
    let r; try { r = await api('trip', { action: 'albumView', trip: A0.id, akey: A0.key }); } catch (e) { const el = $('#ftAlb'); if (el) el.innerHTML = `<h1>This album isn’t available</h1><p class="muted">${esc(e.status === 501 ? 'Friends trips aren’t switched on yet.' : e.message)}</p><button class="btn primary" data-act="home">Go to TripEdit</button>`; return; }
    const el = $('#ftAlb'); if (!el || S.album !== A0) return; A0.r = r;
    const T = r.trip, u = (i, p) => `/api/trip/file?t=${A0.id}&a=${A0.key}&i=${i}&p=${p}`, when = [ftRange(T), T.place].filter(Boolean);
    el.innerHTML = `<div class="ftcover ${T.cover ? 'img' : ''} ${T.wall ? 'wlcover' : ''}" ${T.cover ? `style="background-image:url('${u(T.cover, 'file')}')"` : ''}><div><p class="kicker"><i></i>${T.wall ? 'Wedding album' : 'Trip album'}</p><h1 data-noi18n>${esc(T.title)}</h1>${when.length ? `<p class="ftwhen" data-noi18n>${esc(when.join(' · '))}</p>` : ''}</div></div>
      <p class="muted">${[[r.items.filter(i => i.kind === 'photo').length, 'photo'], [r.items.filter(i => i.kind === 'video').length, 'clip']].filter(x => x[0]).map(x => plural(...x)).concat((T.wall ? 'from the guests, until ' : 'shared by the group until ') + fmtDate(T.expires)).join(' · ')}</p>
      ${r.items.length ? `<div class="grid ftg">${r.items.map(i => `<button class="fti" data-act="albView" data-id="${i.id}" aria-label="Open"><img src="${u(i.id, 'thumb')}" alt="" loading="lazy" decoding="async">${i.kind === 'video' ? `<span class="v">${i.dur ? Math.round(i.dur) + 's' : 'clip'}</span>` : ''}${i.by ? `<span class="by" data-noi18n>${esc(i.by)}</span>` : ''}${i.caption ? '<span class="cap" aria-label="Has a note">✎</span>' : ''}</button>`).join('')}</div>` : '<p class="empty">Nothing here yet.</p>'}
      ${r.wishes?.length ? `<h2 style="margin-top:22px">Wishes book · ${r.wishes.length}</h2><div class="wlwishes">${r.wishes.map(w => `<div class="wlwish"><p data-noi18n>“${esc(w.wish)}”</p><p class="small muted" data-noi18n>${esc(w.by)}</p></div>`).join('')}</div>` : ''}
      <p class="mwtag"><a href="/" data-act="home">Made with <b>TripEdit</b></a></p>
      <div class="card" style="margin-top:18px"><h2>Make your own</h2><p class="small muted">${T.wall ? 'TripEdit turns wedding photos into an album by ceremony, a highlight film and a printed book, with a guest QR wall for the hall. Free, no account.' : 'TripEdit turns a trip’s photos and clips into an album and a reel, right on your phone. Free, no account.'}</p><button class="btn primary" data-act="home">Try TripEdit</button></div>`;
  })();
}
A.albView = async d => {
  const A0 = S.album, i = A0?.r?.items.find(x => x.id === d.id); if (!i) return;
  const url = `/api/trip/file?t=${A0.id}&a=${A0.key}&i=${i.id}&p=file`;
  const dl = dialog(`<div class="ftview">${i.kind === 'video' ? `<video controls playsinline autoplay poster="${url.replace('p=file', 'p=thumb')}"></video>` : `<img src="${url}" alt="">`}</div>
    <p class="small muted">${i.by ? `Added by <b data-noi18n>${esc(i.by)}</b>` : ''}${i.time ? ' · ' + fmtDay(dayKeyOf(i.time)) + ' ' + fmtTime(i.time) : ''}</p>${i.caption ? `<p class="ftcap" data-noi18n>“${esc(i.caption)}”</p>` : ''}
    <div class="row"><button class="btn" id="alSave">Save</button><button class="btn ghost" id="alClose">Close</button></div>`);
  let blobUrl = null; // a blob, because iPhone won't play a clip from a server that doesn't do range requests
  if (i.kind === 'video') { try { blobUrl = URL.createObjectURL(await (await fetch(url)).blob()); const v = $('.ftview video', dl); if (v) v.src = blobUrl; } catch (e) { toast('Couldn’t load the clip'); } }
  $('#alClose').onclick = () => { dl.hidden = true; const v = $('.ftview video', dl); if (v) v.pause(); if (blobUrl) URL.revokeObjectURL(blobUrl); };
  $('#alSave').onclick = async () => { try { const b = await (await fetch(url)).blob(); saveFile(b, `${slug(A0.r.trip.title)}-${i.id}.${i.kind === 'video' ? (b.type.includes('mp4') ? 'mp4' : 'webm') : 'jpg'}`); } catch (e) { toast('Couldn’t download it'); } };
};
const ftPeek = J => api('trip', { action: 'peek', trip: J.id, key: J.key });
Object.assign(window.TripEdit, { ftAll, ftPhoto, ftClip, openFriends, readJpegMeta }); // handy for testing
