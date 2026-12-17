/* ---------- Trip recap drops: a "trip wrapped" story for a Friends trip ----------
   The organiser drops the recap when the trip is done; the server works it out from what the group shared (numbers, busiest
   day, awards, shot of the trip, best moments) and keeps it as it is. Everyone in the trip gets it the next time they open
   the trip (it plays by itself once), can share their own Story card, and can send a view-only recap link to anyone.
   The recap link (/recap#<trip>.<key>) shows only the story and its few moments, never anyone's own numbers, and it carries
   the sharer's invite code, so friends who start their own trip from it bring both of them free AI credits. */
const RC_SLIDE_MS = 5600;
const RC_BG = ['linear-gradient(150deg,#ff4f7b,#6b2bd9)', 'linear-gradient(150deg,#ffb03a,#ff4f7b)', 'linear-gradient(150deg,#2fe0c2,#1b3b9b)', 'linear-gradient(150deg,#8b5cf6,#1b2b6b)', 'linear-gradient(150deg,#ff8a4c,#b8236b)', 'linear-gradient(150deg,#4aa8ff,#5b2bd9)', 'linear-gradient(150deg,#7bd389,#106a6a)'];
const rc$$ = (q, r = document) => [...r.querySelectorAll(q)];
const rcSeenKey = id => 'tripedit:rcseen:' + id;
const rcSeen = (id, at) => { try { if (at) localStorage.setItem(rcSeenKey(id), String(at)); return +localStorage.getItem(rcSeenKey(id)) || 0; } catch (e) { return at || 0; } };
const rcHour = h => new Date(Date.UTC(2000, 0, 1, h)).toLocaleTimeString(undefined, { hour: 'numeric', timeZone: 'UTC' });
const rcWhen = R => [ftRange(R), R.place].filter(Boolean).join(' · ');
const rcLink = (id, rkey) => `${location.origin}/recap${S.ref?.code ? '?ref=' + S.ref.code : ''}#${id}.${rkey}`;
/* is there a recap this phone hasn't watched yet? (for the trip page and the Home list) */
const rcNew = rec => !!(rec.recapAt && rec.recapAt > rcSeen(rec.id));

/* ---- in the trip: the organiser's card, and everyone's "it dropped" banner ---- */
function rcTripHTML(G, F, isOwner) {
  const R = G.trip.recap, n = G.items.length;
  if (!R) {
    if (!isOwner) return n >= 4 ? `<div class="card rccard soon"><div><h2>🎁 Trip recap</h2><p class="small muted">When the trip’s done, <b data-noi18n>${esc(ftNick(G, G.trip.owner))}</b> drops the recap for everyone: the numbers, an award for each of you and the shot of the trip. Keep adding and starring.</p></div></div>` : '';
    return `<div class="card rccard"><div><h2>🎁 Drop the trip recap</h2><p class="small muted">Your trip, wrapped: the numbers, the busiest day, an award for each friend (Night owl, Official photographer…), the shot of the trip by stars, and the best moments. Everyone in the trip gets it, and each of you can post your own Story card.</p>
      ${n < 4 ? `<p class="small">Add at least 4 photos or clips first (${n} so far).</p>` : `<p class="small muted">Best once everyone has added and starred their favourites. You can update it later.</p>`}</div>
      <button class="btn primary big" data-act="rcDrop" ${n < 4 ? 'disabled' : ''}>🎁 Drop the recap</button></div>`;
  }
  const fresh = !isOwner && rcNew(F.rec), newer = isOwner && G.items.some(i => i.added > R.at);
  return `<div class="card rccard on ${fresh ? 'ftpulse' : ''}"><div><h2>🎁 ${fresh ? 'Your trip recap just dropped' : 'Trip recap'}</h2><p class="small muted">Dropped ${fmtDate(R.at)}${isOwner ? '' : ` by <b data-noi18n>${esc(ftNick(G, R.by))}</b>`} · ${plural(R.awards.length, 'award')} · ${R.n.photos + R.n.clips} moments${newer ? ` · <b>${plural(G.items.filter(i => i.added > R.at).length, 'new item')} since</b>` : ''}</p></div>
    <div class="row"><button class="btn primary" data-act="rcPlay">${fresh ? 'Watch it' : 'Watch again'}</button><button class="btn" data-act="rcCard">My Story card</button><button class="btn" data-act="rcShare">Send the recap</button>${isOwner ? `<button class="btn ghost sm" data-act="rcDrop">Update</button>` : ''}</div>
    ${isOwner ? `<p class="small muted" style="margin:8px 0 0">Recap link: ${G.trip.recapKey ? `on, ${R.names ? 'with first names' : 'names hidden'}. Anyone with it sees the story and its ${plural(rcItemCount(R), 'photo')}, not the rest of the trip. <button class="btn ghost sm" data-act="rcLinkOff">Turn off</button>` : 'off. <button class="btn ghost sm" data-act="rcLinkOn">Turn on</button>'}</p>` : ''}</div>`;
}
const rcItemCount = R => new Set([R.cover, R.shot?.id, ...R.top.map(c => c.id)].filter(Boolean)).size;
/* plays the drop by itself, once, the first time someone opens the trip after it dropped */
function rcAuto(F) {
  const G = F.G, R = G?.trip.recap; if (!R || S.view !== 'friends' || S.rcp || $('#dlg:not([hidden])')) return;
  if (G.trip.owner === G.me || !rcNew(F.rec) || F.rcAutoDone) return;
  F.rcAutoDone = true; setTimeout(() => { if (S.ft === F && S.view === 'friends') rcOpen(rcCtxTrip(F)); }, 400);
}
const rcCtxTrip = F => ({ R: F.G.trip.recap, me: F.G.me, img: (i, p) => ftUrl(F.rec, i, p), id: F.rec.id, rkey: F.G.trip.recapKey, title: F.G.trip.title, F });

A.rcDrop = async () => {
  const F = S.ft, G = F.G, again = !!G.trip.recap;
  const dl = dialog(`<h3>${again ? 'Update the recap?' : 'Drop the trip recap?'}</h3>
    <p class="small muted">${again ? 'It’s worked out again from everything in the trip now (new photos, stars and notes). Everyone sees the new version, and the recap link stays the same.' : `Everyone in the trip (${plural(G.members.length, 'person', 'people')}) gets it the next time they open the trip. It’s worked out from what the group shared: who added what, the stars and the notes. Photo locations are never used.`}</p>
    <label class="sw"><input type="checkbox" id="rcNames" ${G.trip.recap?.names === false ? '' : 'checked'}> Show first names on the recap link</label>
    <p class="small muted" style="margin-top:0">The recap link is for sharing outside the trip. It shows the story and a few photos, not the rest of the trip or anyone’s own numbers. Turn names off to show “Friend 1, Friend 2…” there instead.</p>
    <div class="row"><button class="btn primary" id="rcGo">${again ? 'Update' : '🎁 Drop it'}</button><button class="btn" id="rcNo">Cancel</button></div>`);
  $('#rcNo').onclick = () => { dl.hidden = true; };
  $('#rcGo').onclick = async () => {
    $('#rcGo').disabled = true;
    try { const r = await ftApi({ action: 'dropRecap', ...ftWho(F.rec), names: $('#rcNames').checked }); dl.hidden = true; ftGot(F, r); rcSeen(F.rec.id, r.trip.recap.at); rcOpen({ ...rcCtxTrip(F), dropped: !again }); }
    catch (e) { $('#rcGo').disabled = false; toast(e.message); }
  };
};
A.rcPlay = () => { const F = S.ft; if (F?.G?.trip.recap) rcOpen(rcCtxTrip(F)); };
A.rcLinkOff = async () => {
  if (!await confirmDlg('Turn off the recap link?', 'People with the link can’t open the recap any more. Everyone in the trip still has it. You can make a new link later.', 'Turn off')) return;
  const F = S.ft; try { ftGot(F, await ftApi({ action: 'recapLink', ...ftWho(F.rec), on: false })); toast('Recap link turned off'); } catch (e) { toast(e.message); }
};
A.rcLinkOn = async () => { const F = S.ft; try { ftGot(F, await ftApi({ action: 'recapLink', ...ftWho(F.rec), on: true })); toast('New recap link made'); } catch (e) { toast(e.message); } };

/* send the recap: to the group chat (the trip's own link, so people who haven't joined yet can join and watch), or the
   view-only recap link to anyone else */
A.rcShare = async d => {
  const F = S.ft, G = F?.G; if (!G?.trip.recap) return;
  const isOwner = G.trip.owner === G.me, canInvite = isOwner || !G.linkOld;
  const dl = dialog(`<h3>Send the recap</h3>
    ${canInvite ? `<p class="small muted"><b>To the trip’s group chat:</b> the trip link. Friends in the trip watch the recap; anyone who hasn’t joined yet can join with their name and get their award.</p>
    <div class="row"><button class="btn teal" id="rcSG" style="--c:#25d366">Send to the group on WhatsApp</button></div>` : ''}
    ${G.trip.recapKey ? `<p class="small muted"><b>To anyone else:</b> the recap link shows the story and its best moments only. They can make one for their own trip.</p>
    <div class="row"><button class="btn" id="rcSL">${navigator.share ? 'Share recap link…' : 'Copy recap link'}</button><button class="btn ghost" id="rcSW">WhatsApp</button></div>` : isOwner ? '<p class="small muted">The recap link is off. Turn it on in the recap card to share it outside the trip.</p>' : ''}
    <div class="row"><button class="btn ghost" id="rcSX">Close</button></div>`);
  $('#rcSX').onclick = () => { dl.hidden = true; };
  const wa = msg => { const href = 'https://wa.me/?text=' + encodeURIComponent(msg); if (onPhone()) location.href = href; else { const w = window.open(href, '_blank'); if (w) w.opener = null; } };
  const t = G.trip.title;
  if ($('#rcSG')) $('#rcSG').onclick = () => { dl.hidden = true; wa(`🎁 Our “${t}” recap just dropped! Awards for everyone, the shot of the trip and the numbers. Open the trip to watch it (not in it yet? join with your name): ${ftLink(F.rec)}`); };
  const pub = async () => { if (S.cfg?.invites) { try { await refEnsure(); } catch (e) { } } return rcLink(F.rec.id, G.trip.recapKey); };
  if ($('#rcSL')) $('#rcSL').onclick = async () => { const url = await pub(), msg = `Our trip “${t}”, wrapped 🎁 ${url}`; dl.hidden = true; if (navigator.share) { try { await navigator.share({ title: t, text: msg, url }); return; } catch (e) { if (e.name === 'AbortError') return; } } try { await navigator.clipboard.writeText(url); toast('Recap link copied'); } catch (e) { toast(url, 8000); } };
  if ($('#rcSW')) $('#rcSW').onclick = async () => { const url = await pub(); dl.hidden = true; wa(`Our trip “${t}”, wrapped 🎁 The awards, the numbers and the shot of the trip: ${url}`); };
};
A.rcCard = () => { const F = S.ft; if (F?.G?.trip.recap) rcStoryCard(rcCtxTrip(F)); };

/* ---- the story player (full screen; tap right/left, hold to pause, swipe down or ✕ to close) ---- */
function rcSlides(C) {
  const R = C.R, img = C.img, s = [], when = rcWhen(R), me = C.me && R.people?.find(p => p.id === C.me), n = R.n;
  const bgImg = (id, p = 'file') => id ? `style="background-image:url('${img(id, p)}')"` : '';
  s.push({ k: 'intro', bg: R.cover, html: `<div class="rcin"><p class="rck">🎁 Trip recap</p><h1 data-noi18n>${esc(R.title)}</h1>${when ? `<p data-noi18n>${esc(when)}</p>` : ''}<p class="rcbig">${plural(n.people, 'friend')}${n.days ? ` · ${plural(n.days, 'day')}` : ''}</p><p class="rchint">Tap to start</p></div>` });
  const stat = (v, l) => v ? `<div class="rcst"><b data-count="${v}">${v}</b><span>${l}</span></div>` : '';
  s.push({ k: 'nums', html: `<div class="rcin"><p class="rck">Together you shared</p><h2>${n.photos + n.clips} moments</h2><div class="rcsts">${stat(n.photos, n.photos === 1 ? 'photo' : 'photos')}${stat(n.clips, n.clips === 1 ? 'clip' : 'clips')}${n.clipSec >= 60 ? stat(Math.round(n.clipSec / 60), 'min of video') : stat(n.clipSec, 's of video')}${stat(n.stars, n.stars === 1 ? 'star' : 'stars')}${stat(n.notes, n.notes === 1 ? 'note' : 'notes')}${stat(n.reactions, n.reactions === 1 ? 'reaction' : 'reactions')}</div></div>` });
  if (R.busiest || R.peak) {
    const golden = R.peak && (R.peak.hour === 17 || R.peak.hour === 18), late = R.peak && (R.peak.hour >= 22 || R.peak.hour < 4);
    s.push({ k: 'when', html: `<div class="rcin">${R.busiest && R.busiest.n > 1 ? `<p class="rck">The busiest day</p><h2>${esc(fmtDay(R.busiest.day))}</h2><p class="rcbig">${R.busiest.n} shots in one day</p>` : ''}${R.peak && R.peak.n > 1 ? `<p class="rck" style="margin-top:28px">Peak camera hour</p><h2>${esc(rcHour(R.peak.hour))}</h2><p>${golden ? 'Golden-hour people 🌇' : late ? 'Nobody slept 🌙' : R.peak.hour < 9 ? 'Up with the sun ☀️' : 'Peak chaos ⚡'}</p>` : ''}</div>` });
  }
  R.awards.forEach((a, k) => s.push({ k: 'award', grad: RC_BG[k % RC_BG.length], html: `<div class="rcin rcaw"><p class="rck">${k === 0 ? 'And the awards go to…' : 'Award ' + (k + 1) + ' of ' + R.awards.length}</p><div class="rce">${a.e}</div><h2>${esc(a.t)}</h2><p class="rcbig" data-noi18n>${esc(a.nick)}</p><p>${esc(a.d)}</p>${a.m && a.m === C.me ? '<p class="rcyou">That’s you!</p>' : ''}</div>` }));
  if (R.shot) s.push({ k: 'shot', html: `<div class="rcshot"><p class="rck">⭐ Shot of the trip</p><div class="rcph" ${bgImg(R.shot.id)}></div><p>${R.shot.nick ? `by <b data-noi18n>${esc(R.shot.nick)}</b>` : ''}${R.shot.stars ? ` · ${plural(R.shot.stars, 'star')}` : ''}</p>${R.shot.caption ? `<p class="rccap" data-noi18n>“${esc(R.shot.caption)}”</p>` : ''}</div>` });
  if (R.top.length >= 3) s.push({ k: 'top', html: `<div class="rcin"><p class="rck">The best moments</p><div class="rcgrid n${Math.min(9, R.top.length)}">${R.top.slice(0, 9).map((c, k) => `<div style="--d:${k * 0.09}s;background-image:url('${img(c.id, 'thumb')}')">${c.kind === 'video' ? '<span>▶</span>' : ''}</div>`).join('')}</div></div>` });
  if (me) {
    const mine = R.awards.filter(a => a.m === me.id);
    s.push({ k: 'you', grad: RC_BG[2], html: `<div class="rcin"><p class="rck">Your trip</p><h2 data-noi18n>${esc(me.nick)}</h2><div class="rcsts">${stat(me.photos, me.photos === 1 ? 'photo added' : 'photos added')}${stat(me.clips, me.clips === 1 ? 'clip added' : 'clips added')}${stat(me.stars, me.stars === 1 ? 'star from friends' : 'stars from friends')}${stat(me.gave, me.gave === 1 ? 'star or reaction given' : 'stars and reactions given')}${stat(me.notes, me.notes === 1 ? 'note' : 'notes')}</div>${mine.length ? `<p class="rcbig">${mine.map(a => `${a.e} ${esc(a.t)}`).join(' · ')}</p>` : me.n ? '<p>Every photo counts. Thanks for adding yours!</p>' : '<p>Add your photos next time and get an award 😉</p>'}</div>` });
  }
  s.push({ k: 'end', end: true, bg: R.cover, html: C.pub ? `<div class="rcin"><p class="rck">Made with TripEdit</p><h2>Wrap your own trip</h2><p>Start a Friends trip, everyone adds their photos and clips, and TripEdit makes one reel and a recap like this. Free, no account.</p>
      <div class="rcbtns"><button class="btn primary big" data-act="rcStart">Start a Friends trip</button><button class="btn" data-act="rcShareCard">Share a Story card</button><button class="btn ghost" data-act="rcClose">Close</button></div></div>`
    : `<div class="rcin"><p class="rck">That’s a wrap 🎬</p><h2 data-noi18n>${esc(R.title)}</h2>${R.reel ? `<p>The film: <b data-noi18n>${esc(R.reel.name)}</b> · ${R.reel.len} s</p>` : '<p>Now make the reel from everyone’s clips.</p>'}
      <div class="rcbtns"><button class="btn primary big" data-act="rcShareCard">Post my Story card</button><button class="btn" data-act="rcSendFromPlayer">Send the recap</button><button class="btn" data-act="rcReel">Make our reel</button><button class="btn ghost" data-act="rcClose">Close</button></div></div>` });
  return s;
}
function rcOpen(C) {
  rcClose(); const slides = rcSlides(C);
  const el = document.createElement('div'); el.id = 'rcp'; el.className = 'rcp'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Trip recap');
  el.innerHTML = `<div class="rcbars">${slides.map(() => '<i><b></b></i>').join('')}</div><button class="rcx" data-act="rcClose" aria-label="Close"><svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg></button>
    <div class="rcstage">${slides.map((sl, k) => `<section class="rcs rc-${sl.k}" data-k="${k}" ${sl.bg ? `style="--img:url('${C.img(sl.bg, 'file')}')"` : sl.grad ? `style="--grad:${sl.grad}"` : ''}>${sl.html}</section>`).join('')}</div>`;
  document.body.appendChild(el); document.documentElement.classList.add('rcopen');
  const P = S.rcp = { C, el, slides, k: 0, t0: 0, left: RC_SLIDE_MS, paused: false };
  if (C.F) rcSeen(C.id, C.R.at); // watched: the banner and the Home badge go away
  if (C.dropped) toast('Dropped! Everyone in the trip gets it. Send it to the group at the end.', 5000);
  // tap: left third goes back, the rest goes forward; hold pauses; swipe down closes
  let down = null;
  el.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; down = { x: e.clientX, y: e.clientY, t: performance.now() }; rcPause(true); });
  el.addEventListener('pointerup', e => {
    if (!down || e.target.closest('button')) { down = null; return; }
    const dy = e.clientY - down.y, held = performance.now() - down.t > 350, d0 = down; down = null; rcPause(false);
    if (dy > 90 && Math.abs(e.clientX - d0.x) < 80) return rcClose();
    if (held) return;
    rcGo(P.k + (e.clientX < innerWidth / 3 ? -1 : 1));
  });
  el.addEventListener('pointercancel', () => { down = null; rcPause(false); });
  P.key = e => { if (e.key === 'Escape') rcClose(); else if (e.key === 'ArrowRight' || e.key === ' ') { e.preventDefault(); rcGo(P.k + 1); } else if (e.key === 'ArrowLeft') rcGo(P.k - 1); };
  P.vis = () => rcPause(document.hidden);
  addEventListener('keydown', P.key); document.addEventListener('visibilitychange', P.vis);
  rcGo(0); $('.rcx', el).focus();
}
function rcGo(k) {
  const P = S.rcp; if (!P) return; k = Math.max(0, Math.min(P.slides.length - 1, k)); P.k = k;
  rc$$('.rcs', P.el).forEach((s, j) => s.classList.toggle('on', j === k));
  rc$$('.rcbars i', P.el).forEach((b, j) => { b.className = j < k ? 'done' : ''; });
  const cur = rc$$('.rcs', P.el)[k]; rc$$('[data-count]', cur).forEach(rcCount);
  P.left = P.slides[k].end ? Infinity : RC_SLIDE_MS; P.paused = false; rcTick();
}
function rcTick() {
  const P = S.rcp; if (!P) return; cancelAnimationFrame(P.raf); clearTimeout(P.to);
  const bar = rc$$('.rcbars i', P.el)[P.k]?.firstChild; if (!bar) return;
  if (P.left === Infinity) { bar.style.transition = 'none'; bar.style.width = '100%'; return; }
  const total = RC_SLIDE_MS, from = 1 - P.left / total;
  bar.style.transition = 'none'; bar.style.width = (from * 100) + '%'; void bar.offsetWidth;
  bar.style.transition = `width ${P.left}ms linear`; bar.style.width = '100%';
  P.t0 = performance.now(); P.to = setTimeout(() => rcGo(P.k + 1), P.left);
}
function rcPause(on) {
  const P = S.rcp; if (!P || P.left === Infinity || P.paused === on) return; P.paused = on;
  const bar = rc$$('.rcbars i', P.el)[P.k]?.firstChild;
  if (on) { clearTimeout(P.to); P.left = Math.max(200, P.left - (performance.now() - P.t0)); if (bar) { bar.style.width = getComputedStyle(bar).width; bar.style.transition = 'none'; } }
  else rcTick();
}
function rcCount(el) {
  const v = +el.dataset.count; if (!(v > 1) || matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const t0 = performance.now(), dur = 900; const step = t => { const p = Math.min(1, (t - t0) / dur); el.textContent = Math.round(v * (1 - Math.pow(1 - p, 3))); if (p < 1 && el.isConnected) requestAnimationFrame(step); }; requestAnimationFrame(step);
}
function rcClose() {
  const P = S.rcp; if (!P) return; S.rcp = null; clearTimeout(P.to);
  removeEventListener('keydown', P.key); document.removeEventListener('visibilitychange', P.vis);
  P.el.remove(); document.documentElement.classList.remove('rcopen');
  if (P.C.F && S.view === 'friends') ftRepaint();
}
A.rcClose = () => rcClose();
A.rcReel = () => { rcClose(); A.ftReel(); };
A.rcSendFromPlayer = () => { rcClose(); A.rcShare({}); };
A.rcShareCard = () => { const P = S.rcp; if (P) rcStoryCard(P.C); };
A.rcStart = () => { rcClose(); A.ftNew(); };

/* ---- the Story card: 1080 × 1920, the shot of the trip, the numbers and the awards (with "you" marked) ---- */
async function rcImage(url) {
  const b = await (await fetch(url)).blob(); return decodeImage(b);
}
async function rcStoryCard(C) {
  const R = C.R, W = 1080, H = 1920, c = canvasOf(W, H), x = c.getContext('2d');
  toast('Making your card…', 2500);
  try {
    let im = null; try { const id = R.shot?.id || R.cover; if (id) im = await rcImage(C.img(id, 'file')); } catch (e) { }
    // backdrop: the photo blurred (shrink and scale up), darkened; else the app's gradient
    if (im) { const r = cropRect(im.width, im.height, W / H, { fx: .5, fy: .5 }), t = canvasOf(18, 32); t.getContext('2d').drawImage(im, r.x, r.y, r.w, r.h, 0, 0, 18, 32); x.imageSmoothingEnabled = true; x.drawImage(t, 0, 0, W, H); }
    else { const g = x.createLinearGradient(0, 0, W, H); g.addColorStop(0, '#ff4f7b'); g.addColorStop(1, '#6b2bd9'); x.fillStyle = g; x.fillRect(0, 0, W, H); }
    const sh = x.createLinearGradient(0, 0, 0, H); sh.addColorStop(0, 'rgba(8,9,16,.35)'); sh.addColorStop(.5, 'rgba(8,9,16,.55)'); sh.addColorStop(1, 'rgba(8,9,16,.92)'); x.fillStyle = sh; x.fillRect(0, 0, W, H);
    // the photo, framed, top half
    let y = 120;
    x.textAlign = 'left'; x.fillStyle = '#ffd2c7'; x.font = `800 38px ${FONT_UI}`; x.fillText('🎁 TRIP RECAP', 80, y); y += 30;
    if (im) {
      const bw = W - 160, bh = 760, r = cropRect(im.width, im.height, bw / bh, { fx: .5, fy: .45 });
      x.save(); x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 40; x.shadowOffsetY = 14; x.beginPath(); x.roundRect ? x.roundRect(80, y + 20, bw, bh, 36) : x.rect(80, y + 20, bw, bh); x.fillStyle = '#000'; x.fill(); x.restore();
      x.save(); x.beginPath(); x.roundRect ? x.roundRect(80, y + 20, bw, bh, 36) : x.rect(80, y + 20, bw, bh); x.clip(); x.drawImage(im, r.x, r.y, r.w, r.h, 80, y + 20, bw, bh); x.restore();
      if (R.shot) { x.font = `700 30px ${FONT_UI}`; const lab = `⭐ Shot of the trip${R.shot.nick ? ' · ' + R.shot.nick : ''}`, tw = x.measureText(lab).width; x.fillStyle = 'rgba(8,9,16,.66)'; x.beginPath(); x.roundRect ? x.roundRect(104, y + 44, tw + 40, 54, 27) : x.rect(104, y + 44, tw + 40, 54); x.fill(); x.fillStyle = '#fff'; x.fillText(lab, 124, y + 82); }
      y += bh + 20;
    }
    // title, when
    y += 96; x.fillStyle = '#fff'; x.font = `800 ${R.title.length > 22 ? 64 : 80}px ${FONT_DISPLAY}`; x.fillText(rcFit(x, R.title, W - 160), 80, y);
    const when = rcWhen(R); if (when) { y += 56; x.fillStyle = 'rgba(255,255,255,.78)'; x.font = `600 36px ${FONT_UI}`; x.fillText(rcFit(x, when, W - 160), 80, y); }
    // numbers row
    y += 56; const nums = [[R.n.photos, 'photo'], [R.n.clips, 'clip'], [R.n.people, 'friend'], [R.n.days, 'day']].map(([v, l]) => [v, v === 1 ? l : l + 's']).filter(v => v[0]).slice(0, 4), cw = (W - 160) / Math.max(1, nums.length);
    nums.forEach(([v, l], k) => { const cx = 80 + k * cw; x.fillStyle = 'rgba(255,255,255,.1)'; x.beginPath(); x.roundRect ? x.roundRect(cx, y, cw - 16, 150, 24) : x.rect(cx, y, cw - 16, 150); x.fill(); x.fillStyle = '#fff'; x.font = `800 64px ${FONT_DISPLAY}`; x.fillText(String(v), cx + 26, y + 80); x.fillStyle = 'rgba(255,255,255,.72)'; x.font = `600 30px ${FONT_UI}`; x.fillText(l, cx + 26, y + 124); });
    y += 150 + 64;
    // awards, "you" first
    const aw = R.awards.slice().sort((a, b) => (b.m === C.me) - (a.m === C.me)).slice(0, Math.max(2, Math.floor((H - 150 - y) / 74)));
    for (const a of aw) {
      if (y > H - 210) break; const mine = C.me && a.m === C.me;
      if (mine) { x.fillStyle = 'rgba(255,176,58,.22)'; x.beginPath(); x.roundRect ? x.roundRect(64, y - 50, W - 128, 70, 20) : x.rect(64, y - 50, W - 128, 70); x.fill(); }
      x.fillStyle = '#fff'; x.font = `700 38px ${FONT_UI}`; x.fillText(`${a.e}  ${a.t}`, 84, y); x.textAlign = 'right'; x.fillStyle = mine ? '#ffb03a' : 'rgba(255,255,255,.8)'; x.font = `700 36px ${FONT_UI}`; x.fillText(rcFit(x, mine ? `${a.nick} (me)` : a.nick, 380), W - 84, y); x.textAlign = 'left';
      y += 74;
    }
    if (markOn()) { x.fillStyle = 'rgba(255,255,255,.7)'; x.font = `600 30px ${FONT_UI}`; x.fillText(`Wrap your own trip at ${location.host.replace(/^www\./, '')}`, 80, H - 150); drawMark(x, W, H, 'br'); }
    const blob = await toBlob(c, 'image/jpeg', 0.9), name = `${slug(R.title)}-recap.jpg`;
    if (canShareFiles() && onPhone()) {
      try { await navigator.share({ files: [new File([blob], name, { type: 'image/jpeg' })], title: R.title }); growAfterShare(); return; } catch (e) { if (e.name === 'AbortError') return; }
    }
    await saveFile(blob, name); toast('Saved. Post it to your Story or WhatsApp Status.', 4000);
  } catch (e) { console.error(e); toast('Couldn’t make the card: ' + e.message); }
}
function rcFit(x, s, w) { if (x.measureText(s).width <= w) return s; while (s.length > 1 && x.measureText(s + '…').width > w) s = s.slice(0, -1); return s + '…'; }

/* ---- the recap link (/recap#<trip>.<key>): for people outside the trip ---- */
function viewRecap() {
  const Q = S.recapLink; if (!Q) return go('home');
  main.innerHTML = `<section class="band"><div class="wrap" style="max-width:640px" id="rcPub"><p class="kicker"><i></i>Trip recap</p><p class="muted">Loading the recap…</p></div></section>`;
  (async () => {
    let r; try { r = await api('trip', { action: 'recapView', trip: Q.id, rkey: Q.key }); }
    catch (e) { const el = $('#rcPub'); if (el) el.innerHTML = `<h1>This recap isn’t available</h1><p class="muted">${esc(e.status === 501 ? 'Friends trips aren’t switched on yet.' : e.message)}</p><div class="card" style="margin-top:18px"><h2>Wrap your own trip</h2><p class="small muted">Start a Friends trip, everyone adds their photos, and TripEdit makes the reel and the recap.</p><button class="btn primary" data-act="ftNew">Start a Friends trip</button></div>`; return; }
    const el = $('#rcPub'); if (!el || S.recapLink !== Q) return;
    const R = r.recap, img = (i, p) => `/api/trip/file?t=${Q.id}&r=${Q.key}&i=${i}&p=${p}`, when = rcWhen(R);
    Q.C = { R, img, pub: true, id: Q.id };
    el.innerHTML = `<div class="ftcover ${R.cover ? 'img' : ''}" ${R.cover ? `style="background-image:url('${img(R.cover, 'file')}')"` : ''}><div><p class="kicker"><i></i>🎁 Trip recap</p><h1 data-noi18n>${esc(R.title)}</h1>${when ? `<p class="ftwhen" data-noi18n>${esc(when)}</p>` : ''}</div></div>
      <p class="muted">${plural(R.n.people, 'friend')} · ${plural(R.n.photos, 'photo')} · ${plural(R.n.clips, 'clip')}${R.n.days ? ' · ' + plural(R.n.days, 'day') : ''}</p>
      <div class="row"><button class="btn primary big" data-act="rcPubPlay">▶ Watch the recap</button></div>
      ${R.awards.length ? `<div class="card" style="margin-top:16px"><h2>The awards</h2><ul class="rcawl">${R.awards.map(a => `<li><span>${a.e}</span><b>${esc(a.t)}</b><i data-noi18n>${esc(a.nick)}</i></li>`).join('')}</ul></div>` : ''}
      <div class="card rccta" style="margin-top:16px"><h2>Wrap your own trip</h2><p class="small muted">Start a Friends trip and send the link to your group. Everyone adds their photos and clips with just their name, TripEdit picks the best, makes one reel from everyone’s videos, and drops a recap like this one. Free, no account, photos shared without their location.</p>
        <div class="row"><button class="btn primary" data-act="ftNew">Start a Friends trip</button><button class="btn" data-act="home">See what TripEdit does</button></div></div>
      <p class="small muted">Shared by the group until ${fmtDate(r.expires)}.</p>`;
    if (!Q.played) { Q.played = true; rcOpen(Q.C); }
  })();
}
A.rcPubPlay = () => { if (S.recapLink?.C) rcOpen(S.recapLink.C); };
Object.assign(window.TripEdit, { rcOpen, rcClose }); // handy for testing
