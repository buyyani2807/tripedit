/* ---------- Wedding guest wall: every guest becomes a photographer ----------
   The family turns it on for a wedding and gets a QR code, a short link (mytripedit.com/w/priya-rahul) and printable table
   cards. Guests scan, type their name and send photos, clips and a wish from the browser: no app, no sign-up. Photos are
   made small on the guest's phone first (2048 px, no location), so it works on weak venue Wi-Fi. Nothing reaches the hall
   screen (mytripedit.com/wall#...) or the album until the family approves it, unless they switch on auto-approve.
   After the wedding, the approved photos come into the wedding project on the family's phone, where the capture times sort
   them into the ceremony chapters (Haldi, Mehendi, Sangeet, Pheras...) for the album, the highlight film and the printed book.
   Under the hood a guest wall is a Friends trip (same server storage), with guest-only access and bigger limits. */
const wlAll = () => { try { return JSON.parse(localStorage.getItem('tripedit:walls') || '{}'); } catch (e) { return {}; } };
const wlPut = rec => { try { const o = wlAll(); o[rec.id] = rec; localStorage.setItem('tripedit:walls', JSON.stringify(o)); } catch (e) { } };
const wlDel = id => { try { const o = wlAll(); delete o[id]; localStorage.setItem('tripedit:walls', JSON.stringify(o)); } catch (e) { } };
const wgAll = () => { try { return JSON.parse(localStorage.getItem('tripedit:wguest') || '{}'); } catch (e) { return {}; } };
const wgPut = (slug, rec) => { try { const o = wgAll(); o[slug] = rec; localStorage.setItem('tripedit:wguest', JSON.stringify(o)); } catch (e) { } };
const wlHost = () => /^https?:$/.test(location.protocol) && !/^(localhost|127\.|0\.0\.0\.0|\[)/.test(location.hostname) ? location.origin : 'https://mytripedit.com';
const wlGuestUrl = slug => `${wlHost()}/w/${slug}`;
const wlShort = slug => wlGuestUrl(slug).replace(/^https?:\/\//, '');
const wlScreenUrl = rec => `${location.origin}/wall#${rec.id}.${rec.skey || S.wl?.G?.trip.wall?.skey}`;
const wlHelpUrl = rec => `${wlHost()}/family#${rec.id}.${rec.key}`;
const wlFam = rec => ({ trip: rec.id, key: rec.key, member: rec.member, token: rec.token });
const wlRange = (a, b) => { if (!a) return ''; const f = d => new Date(d + 'T12:00:00Z').toLocaleDateString(undefined, { day: 'numeric', month: 'short', timeZone: 'UTC' }); return b && b !== a ? `${f(a)} – ${f(b)}` : f(a); };
const WL_EMOJI = ['🙏', '❤️', '🎉', '✨', '💐', '🥳'];
S.wl = null; S.wg = null;

/* ---------- the switch on a wedding: upload screen of a wedding or engagement ---------- */
function evWallHTML(P) {
  if (!['wedding', 'engagement'].includes(evType(P))) return '';
  const rec = Object.values(wlAll()).find(r => r.project === P.id || (P.wallId && r.id === P.wallId));
  return `<div class="card wlcard"><div class="wlsw"><span class="wlic">${ico('qr', 22)}</span><div><b>Guest wall</b><p class="small muted">Guests scan a QR code to send their photos and wishes. No app needed. They play live on the hall screen after you approve them, and join this album later.</p></div>
    ${rec ? `<button class="btn sm teal" data-act="wallOpen" data-id="${rec.id}">Open</button>` : `<button class="btn sm primary" data-act="wallNew">Turn on</button>`}</div></div>`;
}
function wallHomeHTML() {
  const list = Object.values(wlAll()).filter(r => !r.expires || r.expires > Date.now()).sort((a, b) => (b.seen || 0) - (a.seen || 0));
  if (!list.length) return '';
  return `<section class="band" style="padding-top:0"><div class="wrap"><h2>Guest walls</h2><div class="cards">${list.map(r => `<div class="card"><h3 data-noi18n>${esc(r.names)}</h3><p class="muted small">Wedding guest wall · <span data-noi18n>${esc(wlShort(r.slug))}</span>${r.expires ? ' · until ' + fmtDate(r.expires) : ''}</p><div class="row"><button class="btn teal sm" data-act="wallOpen" data-id="${r.id}">Open</button></div></div>`).join('')}</div></div></section>`;
}

A.wallNew = async () => {
  await ftCfg();
  if (!ftOn()) return toast(navigator.onLine === false ? 'You’re offline. Connect to turn on the guest wall.' : 'Guest walls aren’t switched on yet. Please try again soon.', 5000);
  const P = S.project, names = P?.event?.names || '', d0 = (P?._days || [])[0]?.key?.slice(0, 10) || '';
  const dl = dialog(`<h3>Turn on the guest wall</h3><p class="small muted">You get a QR code and table cards for the venue. Guests scan, type their name and send photos and a wish. Nothing shows on the hall screen until you approve it.</p>
    <label class="small muted">The couple<input type="text" id="wlN" maxlength="40" value="${esc(names)}" placeholder="Priya & Rahul" autocomplete="off"></label>
    <div class="row wldates"><label class="small muted">From<input type="date" id="wlS" value="${esc(d0)}"></label><label class="small muted">To <span>(optional)</span><input type="date" id="wlE"></label></div>
    <label class="small muted">Venue or city <span>(optional)</span><input type="text" id="wlP" maxlength="60" placeholder="Hyderabad" autocomplete="off"></label>
    <p class="small">Guest link: <b id="wlL" data-noi18n></b></p>
    <label class="sw small"><input type="checkbox" id="wlA" checked> Show guests’ photos straight away <span class="muted">(you can hide any later; turn off to approve each one first)</span></label>
    <div class="row"><button class="btn primary" id="wlGo">Make our QR code</button><button class="btn" id="wlNo">Cancel</button></div>`);
  const nIn = $('#wlN'), link = () => { $('#wlL').textContent = wlShort(slugOf(nIn.value) || 'your-names'); };
  const slugOf = s => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/&/g, '-').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 32).replace(/-+$/, '');
  nIn.oninput = link; link(); nIn.focus();
  $('#wlNo').onclick = () => { dl.hidden = true; };
  $('#wlGo').onclick = async () => {
    const n = nIn.value.trim(); if (!n) return nIn.focus(); $('#wlGo').disabled = true;
    try {
      const r = await ftApi({ action: 'wallCreate', names: n, start: $('#wlS').value || undefined, end: $('#wlE').value || undefined, place: $('#wlP').value.trim(), auto: $('#wlA').checked });
      const rec = { id: r.id, key: r.key, member: r.member, token: r.token, skey: r.skey, slug: r.slug, names: r.trip.wall.names, expires: r.trip.expires, seen: Date.now(), project: P?.event ? P.id : null };
      wlPut(rec); dl.hidden = true;
      if (P?.event) { P.wallId = rec.id; if (!P.event.names) { P.event.names = rec.names; if (!P.titleEdited) P.title = eventTitle(P); } saveProject(); }
      S.wl = { rec, G: r }; go('wall'); toast('Your guest wall is ready. Print the table cards or send the link.', 4000);
    } catch (e) { $('#wlGo').disabled = false; toast(e.message, 5000); }
  };
};
A.wallOpen = d => { const rec = wlAll()[d.id]; if (!rec) return; rec.seen = Date.now(); wlPut(rec); S.wl = { rec, G: null, tab: 'wait' }; go('wall'); };

/* ---------- the family's screen ---------- */
async function wlLoad(quiet) {
  const W = S.wl; if (!W) return;
  try { const G = await ftApi({ action: 'list', ...wlFam(W.rec) }); if (S.wl !== W) return; W.G = G; Object.assign(W.rec, { names: G.trip.wall?.names || W.rec.names, expires: G.trip.expires, skey: G.trip.wall?.skey || W.rec.skey }); wlPut(W.rec); if (S.view === 'wall') wlPaint(); }
  catch (e) { if (e.status === 404 || e.status === 403) { if (!quiet) toast('This guest wall has ended.'); } else if (!quiet) toast(e.message); }
}
function viewWall() {
  if (!S.wl) return go('home');
  main.innerHTML = `<section class="band"><div class="wrap" style="max-width:980px" id="wlWrap"></div></section>`; wlPaint(); wlLoad();
  clearInterval(S.wlPoll); S.wlPoll = setInterval(() => { if (S.view !== 'wall') return clearInterval(S.wlPoll); if (!document.hidden && !$('#dlg:not([hidden])')) wlLoad(true); }, 15000);
}
function wlPaint() {
  const el = $('#wlWrap'), W = S.wl; if (!el || !W) return;
  const { rec, G } = W, T = G?.trip, when = T ? [wlRange(T.start, T.end), T.place].filter(Boolean).join(' · ') : '';
  const items = G?.items || [], st = i => i.wall || 'wait', cnt = k => items.filter(i => st(i) === k).length;
  const wishes = (G?.members || []).filter(m => m.wish), helpers = (G?.members || []).filter(m => m.helper), guests = (G?.members || []).filter(m => m.id !== T?.owner && !m.helper).length;
  const tab = W.tab || (cnt('wait') ? 'wait' : 'show'), shown = items.filter(i => st(i) === tab).sort((a, b) => b.added - a.added);
  const nick = id => G ? ftNick(G, id) : '', wishOf = id => G?.members.find(m => m.id === id)?.wish || '';
  const proj = rec.project || null;
  el.innerHTML = `<div class="ftcover wlcover"><div><p class="kicker"><i></i>Wedding guest wall</p><h1 data-noi18n>${esc(rec.names)}</h1>${when ? `<p class="ftwhen" data-noi18n>${esc(when)}</p>` : ''}</div></div>
    <p class="muted">${G ? `${plural(guests, 'guest')} · ${plural(items.length, 'photo or clip', 'photos and clips')} · ${plural(cnt('show'), 'on the wall', 'on the wall')}${T?.expires ? ' · kept until ' + fmtDate(T.expires) : ''}` : 'Loading…'}</p>
    ${T?.wall && !T.wall.paid ? `<div class="note wlfree"><span><b>Free guest wall: ${items.length} of ${T.wall.max} photos used.</b> The wedding pack (${price('wedding')}) unlocks up to 2,000 photos and clips from every guest, plus AI credits for the album and film.${wedOpen() ? '' : ' ' + soonTag()}</span>${wedOpen() ? `<button class="btn sm primary" data-act="wallUnlock">Unlock</button>` : ''}</div>` : ''}
    <div class="ftgrid2">
      <div class="card wlqr"><h2>Your guest QR code</h2><div class="wlqrrow"><canvas id="wlQR" width="400" height="400" aria-label="QR code for ${esc(wlShort(rec.slug))}"></canvas>
        <div><p class="small muted">Guests scan it with their phone camera, or open</p><p class="wllink" data-noi18n>${esc(wlShort(rec.slug))}</p><p class="small muted">Put a card on every table, at the entrance and the photo booth, and send the link in the family WhatsApp group.</p></div></div>
        <div class="row"><button class="btn primary" data-act="wallCards">${ico('down', 16)} Print table cards</button><button class="btn" data-act="wallCard">Card image</button><button class="btn teal" data-act="wallSend" data-p="whatsapp" style="--c:#25d366">Send on WhatsApp</button><button class="btn ghost" data-act="wallSend" data-p="copy">Copy link</button></div></div>
      <div class="card"><h2>Hall screen</h2><p class="small muted">Open this link on the laptop or smart TV connected to the hall screen or projector. It plays approved photos live, with each guest’s name and wish, and a QR code in the corner that brings in more guests.</p>
        <div class="row"><button class="btn primary" data-act="wallTv">${ico('studio', 16)} Open the hall screen</button><button class="btn" data-act="wallTvLink">Copy screen link</button></div>
        <p class="small muted">Keep the screen link to the family: anyone with it can watch the approved photos. <button class="linkbtn" data-act="wallTvNew">Make a new screen link</button></p></div>
    </div>
    <div class="card wlmod"><div class="wlmodh"><h2>Approve or hide photos</h2><label class="sw small"><input type="checkbox" data-chg="wallAuto" ${T?.wall?.auto ? 'checked' : ''}> Auto-approve new photos</label></div>
      <p class="small muted">${T?.wall?.auto ? 'New photos go straight to the hall screen. Hide anything you don’t want shown; it stays out of the album too.' : 'New photos wait here until you show them. Hidden photos stay off the hall screen and out of the album.'}</p>
      <div class="row" role="tablist" aria-label="Photos">${[['wait', 'Waiting'], ['show', 'On the wall'], ['hide', 'Hidden']].map(([k, l]) => `<button class="chip" role="tab" data-act="wallTab" data-v="${k}" aria-selected="${tab === k}">${l} · ${cnt(k)}</button>`).join('')}${tab === 'wait' && cnt('wait') > 1 ? `<button class="btn sm teal" data-act="wallModAll" data-v="show">Show all ${cnt('wait')}</button>` : ''}</div>
      ${shown.length ? `<div class="wlgrid">${shown.slice(0, W.more ? 2000 : 120).map(i => `<div class="wli"><button class="fti" data-act="wallView" data-id="${i.id}" aria-label="Open"><img src="${ftUrl(rec, i.id, 'thumb')}" alt="" loading="lazy" decoding="async">${i.kind === 'video' ? `<span class="v">${i.dur ? Math.round(i.dur) + 's' : 'clip'}</span>` : ''}</button>
        ${i.flag && i.wall === 'hide' ? `<p class="small wlauto">Auto-hidden: ${WQ[i.flag] || 'low quality'}</p>` : ''}<p class="small" data-noi18n><b>${esc(nick(i.member))}</b>${wishOf(i.member) ? `<br><span class="muted">${esc(wishOf(i.member).slice(0, 60))}</span>` : ''}</p>
        <div class="row">${tab !== 'show' ? `<button class="btn sm teal" data-act="wallMod" data-id="${i.id}" data-v="show">✓ Show</button>` : ''}${tab !== 'hide' ? `<button class="btn sm ghost" data-act="wallMod" data-id="${i.id}" data-v="hide">Hide</button>` : ''}</div></div>`).join('')}</div>${shown.length > 120 && !W.more ? '<button class="btn sm" data-act="wallMore">Show all</button>' : ''}` : `<p class="empty">${tab === 'wait' ? (items.length ? 'Nothing waiting. New photos from guests show up here.' : 'No photos yet. They arrive here as guests scan the QR code.') : tab === 'show' ? 'Nothing on the wall yet.' : 'Nothing hidden.'}</p>`}
      ${wishes.length ? `<h3 style="margin-top:16px">Wishes · ${wishes.length}</h3><div class="wlwishes">${wishes.sort((a, b) => (b.wish_at || 0) - (a.wish_at || 0)).map(m => `<div class="wlwish ${m.wish_ok === 0 ? 'off' : ''}"><p data-noi18n>“${esc(m.wish)}”</p><p class="small muted" data-noi18n>${esc(m.nick)}${m.wish_ok === 1 ? ' · on the wall' : m.wish_ok === 0 ? ' · hidden' : ' · waiting'}</p><div class="row">${m.wish_ok !== 1 ? `<button class="btn sm teal" data-act="wallWishMod" data-id="${m.id}" data-v="show">✓ Show</button>` : ''}${m.wish_ok !== 0 ? `<button class="btn sm ghost" data-act="wallWishMod" data-id="${m.id}" data-v="hide">Hide</button>` : ''}</div></div>`).join('')}</div>` : ''}
    </div>
    <div class="card"><h2>Helpers</h2><p class="small muted">Busy on the day? Send the helper link to a cousin or friend. They type their name and can approve or hide photos from their own phone. Keep this link inside the family: it isn’t for guests.</p>
      ${helpers.length ? `<p class="small">Helping: <b data-noi18n>${esc(helpers.map(h => h.nick).join(', '))}</b></p>` : ''}
      <div class="row"><button class="btn teal" data-act="wallHelp" data-p="whatsapp" style="--c:#25d366">Send helper link on WhatsApp</button><button class="btn ghost" data-act="wallHelp" data-p="copy">Copy helper link</button></div></div>
    <div class="card wlafter"><h2>After the wedding</h2>
      <p class="small muted">Bring the approved guest photos and clips into your wedding album. TripEdit sorts them into the ceremonies (Haldi, Mehendi, Sangeet, Pheras…) by the time each was taken, next to the photographer’s photos, for the album, the highlight film and the printed book.</p>
      <div class="row"><button class="btn primary" data-act="wallBring" ${cnt('show') ? '' : 'disabled'}>${ico('album', 16)} Add ${plural(cnt('show'), 'approved photo', 'approved photos')} to the wedding album</button></div>
      <h3 style="margin-top:16px">Send the album to every guest</h3>
      <p class="small muted">A link to the approved photos and the wishes book, for the guests to see and save. Guests also find it on the page they used to send photos.</p>
      ${T?.album ? `<div class="row"><button class="btn teal" data-act="wallAlbumSend" data-p="whatsapp" style="--c:#25d366">Send thank-you on WhatsApp</button><button class="btn ghost" data-act="wallAlbumSend" data-p="copy">Copy album link</button><button class="btn ghost danger" data-act="wallAlbumOff">Turn off</button></div>` : `<button class="btn" data-act="wallAlbumOn" ${cnt('show') ? '' : 'disabled'}>Make the album link</button>`}
    </div>
    <p class="small muted">Guests’ photos are made smaller on their phones and sent without location. Guests can’t see each other’s photos: only the ones you approve, on the hall screen and in the album. The guest wall and its photos are deleted on ${T?.expires ? fmtDate(T.expires) : 'its end date'}, so bring them into your album before then. ${rec.helper ? '' : '<button class="linkbtn danger" data-act="wallDrop">Delete the guest wall now</button>'}</p>`;
  const c = $('#wlQR'); if (c) qrDraw(c.getContext('2d'), wlGuestUrl(rec.slug), 0, 0, 400);
}
/* the wedding pack unlocks this wall: buy it first (the purchase comes back to this screen), then the pack is tied to this wall */
A.wallUnlock = async () => {
  const W = S.wl; if (!W) return;
  if (S.ent?.plan !== 'wedding' || !tokenGet()) { toast('Get the wedding pack, then tap Unlock again', 4000); return buy('wedding'); }
  try { const G = await ftApi({ action: 'wallUnlock', ...wlFam(W.rec), ent: tokenGet() }); W.G = G; wlPaint(); toast('Guest wall unlocked: up to 2,000 photos and clips'); } catch (e) { toast(e.message, 5000); }
};
A.wallTab = d => { if (S.wl) { S.wl.tab = d.v; S.wl.more = false; wlPaint(); } };
A.wallMore = () => { if (S.wl) { S.wl.more = true; wlPaint(); } };
async function wlMod(body) {
  const W = S.wl; if (!W?.G) return;
  try { const G = await ftApi({ action: 'wallMod', ...wlFam(W.rec), ...body }); if (S.wl === W) { W.G = G; wlPaint(); } } catch (e) { toast(e.message); }
}
A.wallMod = d => { const W = S.wl, i = W?.G?.items.find(x => x.id === d.id); if (i) { i.wall = d.v; wlPaint(); } wlMod({ items: [d.id], state: d.v }); };
A.wallModAll = d => { const W = S.wl; if (!W?.G) return; const ids = W.G.items.filter(i => !i.wall).map(i => i.id); for (const i of W.G.items) if (!i.wall) i.wall = d.v; wlPaint(); wlMod({ items: ids, state: d.v }); };
A.wallWishMod = d => wlMod({ wishes: [d.id], state: d.v });
A.wallAuto = async (d, el) => {
  const W = S.wl; if (!W) return;
  try { const G = await ftApi({ action: 'wallSet', ...wlFam(W.rec), auto: el.checked }); W.G = G; wlPaint(); toast(el.checked ? 'New photos now go straight to the wall' : 'New photos wait for your OK'); } catch (e) { el.checked = !el.checked; toast(e.message); }
};
A.wallView = async d => {
  const W = S.wl, i = W?.G?.items.find(x => x.id === d.id); if (!i) return;
  const url = ftUrl(W.rec, i.id, 'file'), m = W.G.members.find(x => x.id === i.member);
  const dl = dialog(`<div class="ftview">${i.kind === 'video' ? `<video controls playsinline autoplay muted poster="${ftUrl(W.rec, i.id, 'thumb')}"></video>` : `<img src="${url}" alt="">`}</div>
    <p class="small muted">From <b data-noi18n>${esc(m?.nick || 'a guest')}</b>${i.time ? ' · ' + fmtTime(i.time) : ''}</p>${m?.wish ? `<p class="ftcap" data-noi18n>“${esc(m.wish)}”</p>` : ''}
    <div class="row">${i.wall !== 'show' ? '<button class="btn teal" id="wvS">✓ Show</button>' : ''}${i.wall !== 'hide' ? '<button class="btn" id="wvH">Hide</button>' : ''}<button class="btn ghost" id="wvC">Close</button></div>`);
  let blobUrl = null;
  if (i.kind === 'video') { try { blobUrl = URL.createObjectURL(await (await fetch(url)).blob()); const v = $('.ftview video', dl); if (v) v.src = blobUrl; } catch (e) { toast('Couldn’t load the clip'); } }
  const close = () => { dl.hidden = true; const v = $('.ftview video', dl); if (v) v.pause(); if (blobUrl) URL.revokeObjectURL(blobUrl); };
  $('#wvC').onclick = close;
  if ($('#wvS')) $('#wvS').onclick = () => { close(); A.wallMod({ id: i.id, v: 'show' }); };
  if ($('#wvH')) $('#wvH').onclick = () => { close(); A.wallMod({ id: i.id, v: 'hide' }); };
};
async function wlShare(p, url, msg, title) {
  if (p === 'whatsapp') { open('https://wa.me/?text=' + encodeURIComponent(msg), '_blank', 'noopener'); return; }
  if (p === 'share' && navigator.share) { try { await navigator.share({ title, text: msg, url }); return; } catch (e) { if (e.name === 'AbortError') return; } }
  try { await navigator.clipboard.writeText(url); toast('Link copied'); } catch (e) { toast(url, 8000); }
}
A.wallSend = d => { const r = S.wl?.rec; if (r) wlShare(d.p, wlGuestUrl(r.slug), `📸 ${r.names}’s wedding: please share your photos and wishes with us! Open ${wlGuestUrl(r.slug)} , type your name and add your photos. No app needed. They’ll play on the big screen in the hall 🎉`, r.names); };
A.wallHelp = d => { const r = S.wl?.rec; if (r) wlShare(d.p, wlHelpUrl(r), `Can you help us approve guests’ photos for ${r.names}’s wedding? Open this on your phone and type your name: ${wlHelpUrl(r)} (family only, please don’t forward to guests)`, r.names); };
A.wallTv = () => { const r = S.wl?.rec; if (r) open(wlScreenUrl(r), '_blank'); };
A.wallTvLink = () => { const r = S.wl?.rec; if (r) wlShare('copy', wlScreenUrl(r)); };
A.wallTvNew = async () => {
  const W = S.wl; if (!W || !await confirmDlg('Make a new screen link?', 'The old hall screen link stops working. Open the new one on the hall screen.', 'Make new link')) return;
  try { const r = await ftApi({ action: 'wallSet', ...wlFam(W.rec), newScreen: true }); W.rec.skey = r.skey; wlPut(W.rec); W.G = r; wlPaint(); toast('New screen link made'); } catch (e) { toast(e.message); }
};
A.wallAlbumOn = async () => {
  const W = S.wl; if (!W) return;
  try { const r = await ftApi({ action: 'album', ...wlFam(W.rec), on: true }); W.rec.akey = r.akey; wlPut(W.rec); W.G = r; wlPaint(); toast('Album link ready. Guests see it on their page too.'); } catch (e) { toast(e.message); }
};
A.wallAlbumOff = async () => {
  const W = S.wl; if (!W || !await confirmDlg('Turn off the album link?', 'Guests who open it will see that it was turned off. You can make a new one later.', 'Turn off')) return;
  try { const r = await ftApi({ action: 'album', ...wlFam(W.rec), on: false }); W.rec.akey = null; wlPut(W.rec); W.G = r; wlPaint(); } catch (e) { toast(e.message); }
};
A.wallAlbumSend = d => {
  const W = S.wl, ak = W?.G?.trip.wall?.album || W?.rec.akey; if (!ak) return;
  const url = `${wlHost()}/album#${W.rec.id}.${ak}`;
  wlShare(d.p, url, `Thank you for being part of our wedding and for all the photos and blessings 🙏❤️ Here are all of them, in one album: ${url}`, W.rec.names);
};
A.wallDrop = async () => {
  const W = S.wl; if (!W || !await confirmDlg('Delete the guest wall?', 'Every guest photo and wish on the server is deleted, the QR code stops working and the hall screen goes blank. Photos already in your wedding album on this phone stay.', 'Delete')) return;
  try { await ftApi({ action: 'drop', ...wlFam(W.rec) }); wlDel(W.rec.id); S.wl = null; go('home'); toast('Guest wall deleted'); } catch (e) { toast(e.message); }
};

/* ---------- table cards: a card image, and an A4 PDF with four cards to print and cut ---------- */
function wlCardDraw(x, rec, X, Y, W, H) {
  const k = W / 1240, f = (wt, px, fam = FONT_UI) => `${wt} ${Math.round(px * k)}px ${fam}`, serif = 'Georgia,"Times New Roman","Indic",serif';
  x.save(); x.translate(X, Y);
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#fffaf0'); g.addColorStop(1, '#f7ead2'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  x.strokeStyle = '#b8862b'; x.lineWidth = 6 * k; x.strokeRect(40 * k, 40 * k, W - 80 * k, H - 80 * k); x.lineWidth = 2 * k; x.strokeRect(58 * k, 58 * k, W - 116 * k, H - 116 * k);
  // corner marigolds
  for (const [cx, cy] of [[58, 58], [1182, 58], [58, H / k - 58], [1182, H / k - 58]]) { x.fillStyle = '#e8941a'; for (let a = 0; a < 8; a++) { x.beginPath(); x.ellipse((cx + 16 * Math.cos(a * Math.PI / 4)) * k, (cy + 16 * Math.sin(a * Math.PI / 4)) * k, 11 * k, 11 * k, 0, 0, 7); x.fill(); } x.fillStyle = '#b8401a'; x.beginPath(); x.arc(cx * k, cy * k, 9 * k, 0, 7); x.fill(); }
  x.textAlign = 'center'; x.textBaseline = 'alphabetic'; x.fillStyle = '#9a2b2b';
  x.font = f('600', 40); x.fillText('✿  W E L C O M E  ✿', W / 2, 190 * k);
  const names = rec.names || 'Our wedding'; let size = 112; x.font = f('700', size, serif); while (x.measureText(names).width > 1000 * k && size > 56) { size -= 4; x.font = f('700', size, serif); }
  x.fillStyle = '#6b1d2a'; x.fillText(names, W / 2, 320 * k);
  x.fillStyle = '#7a5a3a'; x.font = f('500', 44); x.fillText('Share your photos & blessings with us!', W / 2, 400 * k);
  const q = 720 * k, qx = (W - q) / 2, qy = 470 * k;
  x.fillStyle = '#fff'; x.fillRect(qx - 18 * k, qy - 18 * k, q + 36 * k, q + 36 * k); x.strokeStyle = '#d9b26b'; x.lineWidth = 3 * k; x.strokeRect(qx - 18 * k, qy - 18 * k, q + 36 * k, q + 36 * k);
  qrDraw(x, wlGuestUrl(rec.slug), qx, qy, q, '#2b1212');
  x.fillStyle = '#3d2a1a'; x.font = f('700', 48); x.fillText('Scan with your phone camera', W / 2, 1330 * k);
  x.fillStyle = '#7a5a3a'; x.font = f('500', 38); x.fillText('No app needed · just type your name', W / 2, 1390 * k);
  x.fillStyle = '#9a2b2b'; let ls = 44; x.font = f('700', ls); while (x.measureText(wlShort(rec.slug)).width > 1000 * k && ls > 24) { ls -= 2; x.font = f('700', ls); } x.fillText(wlShort(rec.slug), W / 2, 1480 * k);
  x.fillStyle = '#a08a6a'; x.font = f('500', 28); x.fillText('Your photos may show on the hall screen after the family approves them', W / 2, 1560 * k);
  x.font = f('600', 26); x.fillText('Made with TripEdit', W / 2, H - 90 * k);
  x.restore();
}
A.wallCard = async () => {
  const r = S.wl?.rec; if (!r) return; const c = canvasOf(1240, 1748); wlCardDraw(c.getContext('2d'), r, 0, 0, 1240, 1748);
  const b = await toBlob(c, 'image/png'); freeCanvas(c); const name = `${slug(r.names)}-guest-wall-card.png`;
  try { const f = new File([b], name, { type: 'image/png' }); if (navigator.canShare?.({ files: [f] })) return await navigator.share({ files: [f], title: r.names }); } catch (e) { if (e.name === 'AbortError') return; }
  saveFile(b, name);
};
A.wallCards = async () => {
  const r = S.wl?.rec; if (!r) return; toast('Making the print file…');
  const c = canvasOf(2480, 3508), x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height);
  for (let i = 0; i < 4; i++) wlCardDraw(x, r, (i % 2) * 1240, Math.floor(i / 2) * 1754, 1240, 1754);
  x.strokeStyle = '#bbb'; x.lineWidth = 2; x.setLineDash([18, 14]); x.beginPath(); x.moveTo(1240, 0); x.lineTo(1240, 3508); x.moveTo(0, 1754); x.lineTo(2480, 1754); x.stroke();
  const jpeg = new Uint8Array(await (await toBlob(c, 'image/jpeg', 0.93)).arrayBuffer()); freeCanvas(c);
  saveFile(pdfFromJpegs([{ w: 595.28, h: 841.89, bleed: 0, px: 2480, py: 3508, jpeg }]), `${slug(r.names)}-table-cards-A4.pdf`);
  toast('A4 PDF with 4 cards: print on thick paper and cut along the lines', 5000);
};

/* ---------- after the wedding: the approved guest photos come into the wedding project ---------- */
A.wallBring = async () => {
  const W = S.wl, G = W?.G; if (!G) return;
  const want = G.items.filter(i => i.wall === 'show'); if (!want.length) return;
  const all = await DB.all('projects'); let P = all.find(p => p.id === W.rec.project) || all.find(p => p.wallId === W.rec.id);
  if (!P) { P = newProject({ event: 'wedding' }); P.event.names = W.rec.names; P.title = eventTitle(P); }
  P.wallId = W.rec.id; W.rec.project = P.id; wlPut(W.rec);
  S.project = P; S.thumbs.clear(); S.files.clear(); S.out = { reel: null, photos: null };
  if (P.items.length) { await openProject(P.id, 'upload'); P = S.project; } else { await saveProject(true); go('upload'); }
  const have = new Set(P.items.map(i => i.wallItem).filter(Boolean)), todo = want.filter(i => !have.has(i.id));
  if (!todo.length) { toast('All approved guest photos are already in this album'); return; }
  toast(`Downloading ${plural(todo.length, 'guest photo and clip', 'guest photos and clips')}…`, 4000);
  const meta = new Map(); let n = 0;
  for (let k = 0; k < todo.length; k += 4) {
    const got = await Promise.all(todo.slice(k, k + 4).map(async i => { try { const b = await (await fetch(ftUrl(W.rec, i.id, 'file'))).blob(); return { i, b }; } catch (e) { return null; } }));
    if (S.project !== P) return;
    const files = [];
    for (const g of got) { if (!g?.b.size) continue; const ext = g.i.kind === 'video' ? (g.b.type.includes('mp4') ? 'mp4' : 'webm') : 'jpg'; const f = new File([g.b], `guest-${slug(ftNick(G, g.i.member))}-${g.i.id}.${ext}`, { type: g.b.type, lastModified: g.i.time || g.i.added }); files.push(f); meta.set(f.name, g.i); }
    n += files.length; if (files.length) await addFiles(files);
    for (const it of P.items) { const g = meta.get(it.name); if (g && !it.wallItem) { it.wallItem = g.id; it.by = ftNick(G, g.member); it.groupTime = g.time || null; } }
    saveProject();
  }
  toast(n < todo.length ? `${todo.length - n} couldn’t be downloaded. Tap the button again to retry.` : `${plural(n, 'guest photo')} added. They sort into the ceremonies by time.`, 5000);
};

/* ---------- guests: mytripedit.com/w/<couple> ---------- */
function wallBoot() {
  const m = /^\/w\/([a-z0-9-]{3,40})\/?$/i.exec(location.pathname);
  if (m) { const slug = m[1].toLowerCase(); history.replaceState(null, '', '/w/' + slug); S.wg = { slug, rec: wgAll()[slug] || null }; go('wguest'); return true; }
  if (location.pathname === '/family') {
    const k = /^#([a-z2-9]{10})\.([0-9a-f]{36})$/.exec(location.hash); history.replaceState(null, '', '/');
    if (!k) { toast('This helper link looks incomplete. Ask the family to send it again.', 6000); return false; }
    if (wlAll()[k[1]]) { A.wallOpen({ id: k[1] }); return true; }
    S.wfam = { id: k[1], key: k[2] }; go('wfam'); return true;
  }
  if (location.pathname === '/wall') {
    const k = /^#([a-z2-9]{10})\.([0-9a-f]{36})$/.exec(location.hash);
    if (!k) { toast('This screen link looks incomplete. Copy it again from the family’s phone.', 6000); history.replaceState(null, '', '/'); return false; }
    S.wtv = { id: k[1], key: k[2] }; go('wtv'); return true;
  }
  return false;
}
function viewWGuest() {
  const W = S.wg; if (!W) return go('home');
  document.body.classList.add('guestmode');
  main.innerHTML = `<section class="band wgband"><div class="wrap" style="max-width:520px" id="wgWrap"><p class="muted">Loading…</p></div></section>`;
  (async () => {
    try { W.peek = W.rec ? await api('trip', { action: 'wallMine', trip: W.rec.trip, member: W.rec.member, token: W.rec.token }) : await api('trip', { action: 'wallPeek', slug: W.slug }); }
    catch (e) {
      if (W.rec && (e.status === 404 || e.status === 403)) { W.rec = null; wgPut(W.slug, null); try { W.peek = await api('trip', { action: 'wallPeek', slug: W.slug }); } catch (e2) { e = e2; } }
      if (!W.peek) { const el = $('#wgWrap'); if (el) el.innerHTML = `<h1>This link doesn’t work</h1><p class="muted">${esc(e.status === 501 ? 'Guest walls aren’t switched on yet.' : e.message)}</p>`; return; }
    }
    if (S.wg === W) wgPaint();
  })();
}
function wgHead(w) {
  const when = [wlRange(w.start, w.end), w.place].filter(Boolean).join(' · ');
  return `<div class="wghead"><p class="wginv">You’re invited to share</p><h1 data-noi18n>${esc(w.names)}’s Wedding</h1>${when ? `<p class="wgwhen" data-noi18n>${esc(when)}</p>` : ''}<div class="wgstrip" aria-hidden="true"><i></i><i></i><i></i></div></div>`;
}
function wgPaint() {
  const W = S.wg, el = $('#wgWrap'); if (!el || !W?.peek) return;
  const w = W.peek.wall, q = S.wgq || [], busy = q.some(x => ['wait', 'prep', 'up'].includes(x.st)), sent = q.filter(x => x.st === 'done').length;
  const album = w.album && w.trip ? `<div class="card wgalb"><b>📖 The wedding album is ready</b><p class="small muted">All the approved photos and wishes, from every guest.</p><a class="btn primary" href="/album#${w.trip}.${w.album}">See the album</a></div>` : '';
  const foot = `<p class="wgfoot small muted">Photos are made smaller on your phone and sent without your location. Only the family sees them until they approve them for the hall screen and the album.<br><a href="/">Made with <b>TripEdit</b></a> · make your own wedding album free</p>`;
  if (!W.rec) {
    el.innerHTML = `${wgHead(w)}${album}<label class="wglab">Your name<input type="text" id="wgN" maxlength="24" value="${esc(ftMyNick())}" placeholder="e.g. Ravi uncle" autocomplete="name"></label><p class="small muted">So the couple knows who sent each photo. No sign-up, no app.</p>
      <button class="btn primary big wgbtn" id="wgGo">Next: add photos →</button>${foot}`;
    const go_ = async () => {
      const nick = $('#wgN').value.trim(); if (!nick) return $('#wgN').focus(); $('#wgGo').disabled = true;
      try { const r = await api('trip', { action: 'wallJoin', slug: W.slug, nick }); ftMyNick(nick); W.rec = { trip: r.trip, member: r.member, token: r.token, nick }; wgPut(W.slug, W.rec); W.peek = { ...r, nick, wish: '', sent: 0, shown: 0 }; wgPaint(); }
      catch (e) { $('#wgGo').disabled = false; toast(e.message, 5000); }
    };
    $('#wgGo').onclick = go_; $('#wgN').onkeydown = e => { if (e.key === 'Enter') go_(); };
    return;
  }
  const mine = W.peek, total = (mine.sent || 0);
  const done = !busy && sent > 0;
  el.innerHTML = `${wgHead(w)}${album}
    ${done ? `<div class="card wgdone"><div class="wgpop" aria-hidden="true">🎉</div><h2>Thank you, <span data-noi18n>${esc(W.rec.nick)}</span>!</h2><p class="muted">Your ${plural(sent, 'photo')}${mine.wish ? ' and wish' : ''} were sent to <span data-noi18n>${esc(w.names)}</span>. Look for them on the screen in the hall!</p></div>` : `<h2 class="wghi">Hi <span data-noi18n>${esc(W.rec.nick)}</span> 👋</h2>`}
    <div class="card"><h3>${done ? 'Add more photos' : 'Pick photos and videos'}</h3><p class="small muted">From your phone’s gallery or the camera. Videos are trimmed to their best ${FT_MAX_CLIP} seconds.${total ? ` You’ve sent ${total}${mine.shown ? `, ${mine.shown} on the wall` : ''}.` : ''}</p>
      <button class="btn primary big wgbtn" data-act="wgPick" ${busy ? 'disabled' : ''}>${ico('plus', 18)} ${busy ? 'Sending…' : 'Choose photos'}</button><button class="btn wgbtn" data-act="wgCam" ${busy ? 'disabled' : ''}>📷 Take a photo</button>
      <div id="wgq">${wgQueueHTML()}</div></div>
    <div class="card"><h3>Write a blessing</h3><p class="small muted">It shows with your photos on the hall screen and goes in the couple’s wishes book.</p>
      <textarea id="wgW" maxlength="200" rows="3" placeholder="Wishing you a lifetime of happiness!">${esc(mine.wish || '')}</textarea>
      <div class="row wgemo">${WL_EMOJI.map(e => `<button class="chip" data-act="wgEmoji" data-v="${e}" aria-label="Add ${e}">${e}</button>`).join('')}</div>
      <button class="btn primary wgbtn" data-act="wgWish">${mine.wish ? 'Update my wish' : 'Send my wish'}</button></div>
    ${foot}`;
}
function wgQueueHTML() {
  const q = S.wgq || []; if (!q.length) return '';
  const done = q.filter(x => x.st === 'done').length, bad = q.filter(x => x.st === 'error' || x.st === 'bad'), cur = q.find(x => x.st === 'prep' || x.st === 'up'), fin = done + bad.length + q.filter(x => x.st === 'skip').length;
  const pct = Math.round((fin + (cur ? (cur.st === 'up' ? 0.5 + cur.p / 2 : cur.p / 2) : 0)) / q.length * 100);
  return `<div class="prog" aria-live="polite" style="margin-top:12px"><strong>${cur ? `Sending ${fin + 1} of ${q.length}…` : `${plural(done, 'photo')} sent`}</strong><div class="bar"><span style="width:${pct}%"></span></div>
    ${cur ? '<p class="small muted">Keep this page open until it finishes.</p>' : ''}${bad.length ? `<p class="small" style="color:var(--warn)">${plural(bad.length, 'file')} not sent: ${esc(bad[0].err || '')}</p>${bad.some(x => x.f) ? '<button class="btn sm" data-act="wgRetry">Try again</button>' : ''}` : ''}</div>`;
}
const wgPaintQ = () => { const el = $('#wgq'); if (el) el.innerHTML = wgQueueHTML(); };
function wgAdd(files) {
  S.wgq = (S.wgq || []).filter(x => ['wait', 'prep', 'up', 'done'].includes(x.st));
  for (const f of files) {
    if (!isMediaFile(f) || /\.gif$/i.test(f.name)) S.wgq.push({ name: f.name, st: 'bad', err: 'only photos and videos can be sent' });
    else S.wgq.push({ f, name: f.name, kind: isVideoFile(f) ? 'video' : 'photo', st: 'wait', p: 0 });
  }
  wgPaint(); wgRun();
}
A.wgPick = () => { const p = $('#wgPicker') || Object.assign(document.body.appendChild(document.createElement('input')), { type: 'file', id: 'wgPicker', multiple: true, accept: MEDIA_ACCEPT, hidden: true }); p.onchange = () => { wgAdd([...p.files]); p.value = ''; }; p.click(); };
A.wgCam = () => { const p = $('#wgCamIn') || Object.assign(document.body.appendChild(document.createElement('input')), { type: 'file', id: 'wgCamIn', accept: 'image/*', capture: 'environment', hidden: true }); p.onchange = () => { wgAdd([...p.files]); p.value = ''; }; p.click(); };
A.wgRetry = () => { for (const x of S.wgq || []) if (x.st === 'error' && x.f) { x.st = 'wait'; x.err = null; } wgPaint(); wgRun(); };
/* ---------- picking the good ones on the guest's phone ----------
   Each photo is checked before it is sent: a blurry, very dark or blown-out photo, or a near-copy of one this guest just sent
   (a burst), still goes to the family but is kept off the hall screen and the guests' album. The family can bring one back. */
const WQ = { blur: 'Blurry', dark: 'Too dark', bright: 'Too bright', dup: 'Near-copy of another photo' };
async function wgQuality(thumbBlob) {
  const bmp = await decodeImage(thumbBlob), c = scaled(bmp, 256); if (bmp.close) bmp.close();
  try { return analyzeCanvas(c); } finally { freeCanvas(c); }
}
function wgFlag(m, time, seen) {
  if (!m) return '';
  // thresholds from real phone photos (Dec 19): in focus ~2,000+, slightly soft ~170, clearly blurred ~25–30; kept loose so only obvious misses go
  if (m.mean < 35 || (m.lo > 0.55 && m.mean < 55)) return 'dark';
  if (m.hi > 0.33) return 'bright';
  if (m.sharp < WQ_SHARP) return 'blur';
  // a burst: taken within 20 s of another photo from this guest and looks almost the same (12x12 brightness grid)
  for (const s of seen) if (Math.abs(s.time - time) < 20e3 && s.tg && m.tg && gridDiff(s.tg, m.tg) < 0.035) return 'dup';
  return '';
}
const WQ_SHARP = 50;
const gridDiff = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d / a.length / 255; };
async function wgRun() {
  const W = S.wg; if (S.wgRunning || !W?.rec) return; S.wgRunning = true; let lock = null;
  try { lock = await navigator.wakeLock?.request('screen'); } catch (e) { }
  const rec = { id: W.rec.trip, key: '', member: W.rec.member, token: W.rec.token };
  try {
    for (let x; (x = S.wgq.find(q => q.st === 'wait')) && S.wg === W;) {
      try {
        x.st = 'prep'; wgPaintQ();
        x.fp = await ftFp(x.f);
        const prep = await ftLimit(x.kind === 'video' ? ftClip(x.f, p => { x.p = p; wgPaintQ(); }) : ftPhoto(x.f), x.kind === 'video' ? 120e3 : 45e3, x.kind);
        let flag = '';
        if (x.kind === 'photo') { try { const m = await wgQuality(prep.thumb); flag = wgFlag(m, prep.time, S.wgSeen = S.wgSeen || []); if (!flag) S.wgSeen.push({ time: prep.time, tg: m.tg }); } catch (e) { } }
        x.st = 'up'; x.p = 0; wgPaintQ();
        await ftUpload(rec, x.kind, { ...prep, fp: x.fp, flag }, p => { x.p = p; wgPaintQ(); });
        x.st = 'done'; x.f = null;
      } catch (e) {
        if (e.dup) { x.st = 'skip'; x.f = null; continue; }
        x.st = 'error'; x.err = e.message || String(e); if (e.status && e.status !== 502 && e.status !== 0) x.f = null;
        if (e.status === 409 || e.status === 507 || e.status === 404) for (const y of S.wgq) if (y.st === 'wait') { y.st = 'error'; y.err = x.err; y.f = null; }
      } finally { wgPaintQ(); }
    }
  } finally { S.wgRunning = false; try { lock?.release(); } catch (e) { } }
  try { W.peek = await api('trip', { action: 'wallMine', trip: W.rec.trip, member: W.rec.member, token: W.rec.token }); } catch (e) { }
  if (S.wg === W && S.view === 'wguest') { const t = $('#wgW')?.value; wgPaint(); if (t != null && $('#wgW')) $('#wgW').value = t; }
}
A.wgEmoji = d => { const t = $('#wgW'); if (!t) return; t.value = (t.value + (t.value && !/\s$/.test(t.value) ? ' ' : '') + d.v).slice(0, 200); t.focus(); };
A.wgWish = async () => {
  const W = S.wg, t = $('#wgW'); if (!W?.rec || !t) return; const text = t.value.trim(); if (!text) return t.focus();
  try { const r = await api('trip', { action: 'wallWish', trip: W.rec.trip, member: W.rec.member, token: W.rec.token, text }); W.peek.wish = r.wish; toast('Your wish was sent 🙏'); wgPaint(); } catch (e) { toast(e.message, 5000); }
};

/* ---------- a family helper joins from the helper link (/family#<trip>.<key>) ---------- */
function viewWFam() {
  const J = S.wfam; if (!J) return go('home');
  main.innerHTML = `<section class="band"><div class="wrap" style="max-width:520px" id="wfWrap"><p class="kicker"><i></i>Wedding guest wall</p><p class="muted">Loading…</p></div></section>`;
  (async () => {
    let p; try { p = await ftApi({ action: 'peek', trip: J.id, key: J.key }); } catch (e) { const el = $('#wfWrap'); if (el) el.innerHTML = `<h1>This link doesn’t work</h1><p class="muted">${esc(e.message)}</p>`; return; }
    const el = $('#wfWrap'); if (!el || S.wfam !== J) return;
    el.innerHTML = `<p class="kicker"><i></i>Wedding guest wall</p><h1>Help with “<span data-noi18n>${esc(p.trip.title)}</span>”</h1><p class="muted">The family asked you to help approve guests’ photos and wishes for the hall screen and the album. You can show or hide them from this phone.</p>
      <label class="small muted">Your name<input type="text" id="wfN" maxlength="24" value="${esc(ftMyNick())}" placeholder="Your name"></label>
      <div class="row" style="margin-top:12px"><button class="btn primary big" id="wfGo">Start helping</button></div>`;
    $('#wfGo').onclick = async () => {
      const nick = $('#wfN').value.trim(); if (!nick) return $('#wfN').focus(); $('#wfGo').disabled = true;
      try {
        const r = await ftApi({ action: 'join', trip: J.id, key: J.key, nick }); ftMyNick(nick);
        const rec = { id: J.id, key: J.key, member: r.member, token: r.token, skey: r.trip.wall?.skey || null, slug: r.trip.wall?.slug, names: r.trip.wall?.names || p.trip.title, expires: r.trip.expires, seen: Date.now(), project: null, helper: true };
        wlPut(rec); S.wfam = null; S.wl = { rec, G: r }; go('wall'); toast('You’re helping. New photos show up here.');
      } catch (e) { $('#wfGo').disabled = false; toast(e.message, 5000); }
    };
  })();
}

/* ---------- the hall screen: mytripedit.com/wall#<trip>.<screen key> ---------- */
function viewWTv() {
  const T = S.wtv; if (!T) return go('home');
  document.body.classList.add('tvmode');
  main.innerHTML = `<div class="wtv" id="wtv"><div class="wtvbg" id="wtvBg"></div><div class="wtvstage" id="wtvStage"></div>
    <div class="wtvtop"><span id="wtvTitle" data-noi18n></span><span id="wtvCount"></span></div>
    <div class="wtvqr"><canvas id="wtvQR" width="240" height="240"></canvas><span>Scan to add your photos</span><b id="wtvLink" data-noi18n></b></div>
    <button class="wtvfs" data-act="wtvFull" aria-label="Full screen">⛶ Full screen</button></div>`;
  T.q = T.q || []; T.shown = T.shown || new Set(); T.i = T.i || 0;
  clearInterval(T.poll); clearTimeout(T.next);
  const poll = async () => {
    if (S.view !== 'wtv') { clearInterval(T.poll); clearTimeout(T.next); return; }
    try {
      const r = await api('trip', { action: 'wallScreen', trip: T.id, skey: T.key }); if (S.view !== 'wtv') return;
      const first = !T.r; T.r = r;
      $('#wtvTitle').textContent = `${r.wall.names} · Guest wall`; $('#wtvCount').textContent = `${r.items.length} on the wall${r.guests ? ' · ' + plural(r.guests, 'guest') : ''}`;
      if (first) { qrDraw($('#wtvQR').getContext('2d'), wlGuestUrl(r.wall.slug), 0, 0, 240, '#1a0d12'); $('#wtvLink').textContent = wlShort(r.wall.slug); }
      // new arrivals jump the queue, so a guest sees their photo within a minute
      for (const it of r.items.slice().reverse()) if (!T.shown.has(it.id) && !T.q.some(q => q.id === it.id)) T.q.unshift(it);
      if (first) wtvNext();
    } catch (e) { if (e.status === 404) { $('#wtvStage').innerHTML = `<div class="wtvmsg"><h1>This screen link was changed</h1><p>Open the new one from the family’s phone.</p></div>`; clearInterval(T.poll); } }
  };
  T.poll = setInterval(poll, 12000); poll();
  try { navigator.wakeLock?.request('screen').then(l => { T.lock = l; }, () => { }); } catch (e) { }
}
A.wtvFull = () => { const el = $('#wtv'); try { (el.requestFullscreen || el.webkitRequestFullscreen).call(el); } catch (e) { } };
addEventListener('keydown', e => { if (S.view === 'wtv' && (e.key === 'f' || e.key === 'F')) A.wtvFull(); });
const WTV_FRAMES = ['haldi', 'mehendi', 'sangeet', 'pheras'];
async function wtvNext() {
  const T = S.wtv; if (!T || S.view !== 'wtv') return; clearTimeout(T.next);
  const r = T.r, stage = $('#wtvStage'); if (!r || !stage) return;
  if (!r.items.length && !r.wishes.length) {
    stage.innerHTML = `<div class="wtvmsg"><h1 data-noi18n>${esc(r.wall.names)}</h1><p>Be the first! Scan the code and share your photos and wishes.</p></div>`;
    T.next = setTimeout(wtvNext, 8000); return;
  }
  T.n = (T.n || 0) + 1;
  // every 6th slide is a wish on its own, if there are wishes
  if (r.wishes.length && (T.n % 6 === 0 || !r.items.length)) {
    const w = r.wishes[(T.wi = ((T.wi ?? -1) + 1) % r.wishes.length)];
    wtvShow(`<div class="wtvslide wtvwish frame-${WTV_FRAMES[T.n % 4]}"><p class="q" data-noi18n>“${esc(w.wish)}”</p><p class="by" data-noi18n>— ${esc(w.by)}</p></div>`, null);
    T.next = setTimeout(wtvNext, 7000); return;
  }
  let it = T.q.shift();
  if (!it) { const live = r.items; it = live[T.i++ % live.length]; }
  T.shown.add(it.id);
  const url = `/api/trip/file?t=${T.id}&w=${T.key}&i=${it.id}&p=file`;
  const cap = it.by || it.wish ? `<div class="wtvcap">${it.by ? `<b data-noi18n>${esc(it.by)}</b>` : ''}${it.wish ? `<p data-noi18n>“${esc(it.wish)}”</p>` : ''}</div>` : '';
  if (it.kind === 'video') {
    let blob = null; try { blob = URL.createObjectURL(await (await fetch(url)).blob()); } catch (e) { }
    if (!blob || S.view !== 'wtv') { T.next = setTimeout(wtvNext, 500); return; }
    wtvShow(`<div class="wtvslide frame-${WTV_FRAMES[T.n % 4]}"><video src="${blob}" muted playsinline autoplay></video>${cap}</div>`, null, blob);
    const v = $('#wtvStage .wtvslide:last-child video'); let done = false; const go_ = () => { if (!done) { done = true; wtvNext(); } };
    if (v) { v.onended = go_; v.onerror = go_; } T.next = setTimeout(go_, Math.min(16, (it.dur || 10) + 1) * 1000);
    return;
  }
  const img = new Image(); img.decoding = 'async'; img.src = url;
  try { await img.decode(); } catch (e) { T.next = setTimeout(wtvNext, 300); return; }
  if (S.view !== 'wtv') return;
  wtvShow(`<div class="wtvslide frame-${WTV_FRAMES[T.n % 4]}"><img src="${url}" alt="">${cap}</div>`, url);
  T.next = setTimeout(wtvNext, T.q.length ? 5000 : 7000);
}
function wtvShow(html, bg, blob) {
  const stage = $('#wtvStage'); if (!stage) return;
  const old = [...stage.children]; stage.insertAdjacentHTML('beforeend', html);
  const el = stage.lastElementChild; requestAnimationFrame(() => el.classList.add('on'));
  if (bg) $('#wtvBg').style.backgroundImage = `url('${bg}')`;
  setTimeout(() => { for (const o of old) { const v = $('video', o); if (v) { v.pause(); if (v.src.startsWith('blob:')) URL.revokeObjectURL(v.src); } o.remove(); } }, 1400);
}
Object.assign(window.TripEdit, { wlAll, wgAll, qrMatrix, wgQuality, wgFlag });
