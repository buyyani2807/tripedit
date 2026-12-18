/* ---------- sharing and growth: post to Reels / Stories / WhatsApp Status, the "Made with TripEdit" tag, invite-a-friend rewards ---------- */
/* Privacy: files only leave the device through the phone's own share list, when the person taps a button. Invites store an
   anonymous 6-letter code and a credit balance on the server; no names, contacts or photos. */

/* --- the small "Made with TripEdit" tag: on free exports (videos, collages, Story images); Premium can switch it off --- */
const markPref = () => { try { return localStorage.getItem('tripedit:mark'); } catch (e) { return null; } };
const markOn = () => !isPremium() || markPref() === 'on';
function drawMark(ctx, W, H, place = 'br') {
  const s = Math.min(W, H), fs = Math.max(11, Math.round(s * 0.026)), pad = fs * 0.6, dot = fs * 0.78, label = 'Made with TripEdit';
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.globalAlpha = 0.9; ctx.filter = 'none'; ctx.shadowColor = 'transparent';
  ctx.font = `700 ${fs}px ${FONT_UI}`; ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  const tw = ctx.measureText(label).width, w = pad * 2 + dot + fs * 0.45 + tw, h = fs * 1.9, m = s * 0.035;
  // videos: top-left, under the app's top bar and clear of the buttons and caption at the bottom and right
  const x = place === 'tl' ? m : W - m - w, y = place === 'tl' ? H * 0.085 : H - m - h;
  ctx.fillStyle = 'rgba(12,14,22,.5)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, h / 2); else ctx.rect(x, y, w, h); ctx.fill();
  const g = ctx.createLinearGradient(x + pad, y, x + pad + dot, y + h); g.addColorStop(0, '#ffb347'); g.addColorStop(0.5, '#ff5f7e'); g.addColorStop(1, '#8b5cf6');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x + pad + dot / 2, y + h / 2, dot / 2, 0, 7); ctx.fill();
  ctx.fillStyle = '#fff'; ctx.fillText(label, x + pad + dot + fs * 0.45, y + h / 2 + fs * 0.05);
  ctx.restore();
}
/* --- the last 1.6 s of a free reel: a small "Made with TripEdit · mytripedit.com" card low on the frame, so people who see the reel
       can find the app (a corner tag alone doesn't say where). It sits over the final shot, so the reel keeps its length and its sound. --- */
const OUTRO = 1.6, SITE = 'mytripedit.com';
const outroOn = (t, total) => total >= 6 && t > total - OUTRO;
function drawOutro(ctx, W, H, t, total) {
  const k = clamp((t - (total - OUTRO)) / 0.35, 0, 1), e = 1 - (1 - k) ** 3; if (k <= 0) return;
  const s = Math.min(W, H), big = Math.round(s * 0.062), sm = Math.round(s * 0.034), dot = big * 0.9;
  ctx.save(); ctx.setTransform(1, 0, 0, 1, 0, 0); ctx.filter = 'none'; ctx.shadowColor = 'transparent'; ctx.globalAlpha = e;
  ctx.textBaseline = 'middle'; ctx.textAlign = 'left';
  ctx.font = `800 ${big}px ${FONT_UI}`; const bw = ctx.measureText(SITE).width; ctx.font = `600 ${sm}px ${FONT_UI}`; const top = 'Made with TripEdit', tw = ctx.measureText(top).width, sub = 'Make yours free', uw = ctx.measureText(sub).width;
  const pad = s * 0.045, w = Math.max(dot + big * 0.4 + bw, tw, uw) + pad * 2, h = sm * 1.5 + big * 1.35 + sm * 1.5 + pad, x = (W - w) / 2, y = H * (W > H ? 0.6 : 0.68) + (1 - e) * s * 0.04;
  ctx.fillStyle = 'rgba(12,14,22,.66)'; ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, s * 0.035); else ctx.rect(x, y, w, h); ctx.fill();
  ctx.textAlign = 'center'; ctx.fillStyle = 'rgba(255,255,255,.82)'; ctx.fillText(top, W / 2, y + pad * 0.5 + sm * 0.75);
  const ry = y + pad * 0.5 + sm * 1.5 + big * 0.68, rx = W / 2 - (dot + big * 0.4 + bw) / 2;
  const g = ctx.createLinearGradient(rx, ry - dot / 2, rx + dot, ry + dot / 2); g.addColorStop(0, '#ffb347'); g.addColorStop(0.5, '#ff5f7e'); g.addColorStop(1, '#8b5cf6');
  ctx.fillStyle = g; ctx.beginPath(); ctx.arc(rx + dot / 2, ry, dot / 2, 0, 7); ctx.fill();
  ctx.textAlign = 'left'; ctx.font = `800 ${big}px ${FONT_UI}`; ctx.fillStyle = '#fff'; ctx.fillText(SITE, rx + dot + big * 0.4, ry + big * 0.04);
  ctx.textAlign = 'center'; ctx.font = `600 ${sm}px ${FONT_UI}`; ctx.fillStyle = '#ffd27a'; ctx.fillText(sub, W / 2, ry + big * 0.68 + sm * 0.95);
  ctx.restore();
}
/* what the reel players call on every frame when the tag is on: the corner tag, then the ending card */
function drawReelMark(ctx, W, H, t, total) { if (outroOn(t, total)) drawOutro(ctx, W, H, t, total); else drawMark(ctx, W, H, 'tl'); }
function markToggle() {
  return `<label class="sw"><input type="checkbox" data-chg="markTog" ${markOn() ? 'checked' : ''}> Small “Made with TripEdit” tag</label>${isPremium() ? '' : '<p class="small muted" style="margin-top:0">Free videos, collages and Story images carry it, and free reels end with a small mytripedit.com card. Premium can turn both off.</p>'}`;
}
A.markTog = (d, el) => {
  if (!isPremium()) {
    el.checked = true;
    const dl2 = dialog(`<h3>Remove the tag with Premium</h3><p>Free exports carry a small “Made with TripEdit” tag, and free reels end with a small mytripedit.com card. It helps friends find the app. Premium lets you turn it off, along with all the pro styles and tools.</p><div class="row"><button class="btn primary" id="mkPlans">See Premium</button><button class="btn" id="mkKeep">Keep the tag</button></div>`);
    $('#mkPlans').onclick = () => { dl2.hidden = true; A.plans(); }; $('#mkKeep').onclick = () => { dl2.hidden = true; };
    return;
  }
  try { localStorage.setItem('tripedit:mark', el.checked ? 'on' : 'off'); } catch (e) { }
  toast(el.checked ? 'The tag will be on your next export' : 'No tag on your next export');
};

/* --- Story / Status images: the whole photo on a soft blurred backdrop, 1080 × 1920 --- */
const STORY = 9 / 16;
function storyCanvas(img, W = 1080, H = 1920) {
  const c = canvasOf(W, H), x = c.getContext('2d'), iw = img.width || img.naturalWidth, ih = img.height || img.naturalHeight;
  // blur by shrinking to a few pixels and scaling back up: works in every browser, unlike ctx.filter
  const r = cropRect(iw, ih, W / H, { fx: 0.5, fy: 0.5 }), t = canvasOf(18, 32); t.getContext('2d').drawImage(img, r.x, r.y, r.w, r.h, 0, 0, 18, 32);
  x.imageSmoothingEnabled = true; x.imageSmoothingQuality = 'high'; x.drawImage(t, 0, 0, W, H); x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(0, 0, W, H);
  const k = Math.min(W * 0.9 / iw, H * 0.74 / ih), w = iw * k, h = ih * k, px = (W - w) / 2, py = H * 0.46 - h / 2;
  x.save(); x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = W * 0.04; x.shadowOffsetY = W * 0.012; x.fillStyle = '#000'; x.fillRect(px, py, w, h); x.restore();
  x.drawImage(img, px, py, w, h); return c;
}

/* --- one tap to Reels, Stories, WhatsApp Status. Browsers can't post into these apps directly: on phones the system share list
       hands the file to the app (the hint says which entry to pick); on computers we save it and say how to get it to the phone. --- */
const POST = {
  reels: { n: 'Reels', c: '#e1306c', hint: 'Pick Instagram (“Reels” if it shows) in the list.' },
  story: { n: 'Story', c: '#f77737', hint: 'Pick Instagram “Stories” in the list.' },
  status: { n: 'WhatsApp Status', c: '#25d366', hint: 'Pick WhatsApp, then “My status” at the top.' },
  whatsapp: { n: 'WhatsApp chat', c: '#128c7e', hint: 'Pick WhatsApp and choose a chat or group.' },
  shorts: { n: 'Shorts', c: '#ff0000', hint: 'Pick YouTube, then “Short”.' },
  post: { n: 'Instagram post', c: '#c13584', hint: 'Pick Instagram “Feed” in the list.' },
};
const POST_FOR = { reel: ['reels', 'story', 'status', 'whatsapp', 'shorts'], photos: ['post', 'story', 'status', 'whatsapp'], collage: ['post', 'story', 'status', 'whatsapp'] };
const onPhone = () => matchMedia('(pointer:coarse)').matches && canShareFiles();
function postRow(kind) {
  return `<p class="small muted" style="margin:12px 0 4px">Post to</p><div class="row vshare">${POST_FOR[kind].map(k => `<button class="btn sm" data-act="postTo" data-k="${kind}" data-p="${k}" style="--c:${POST[k].c}"><i aria-hidden="true"></i>${POST[k].n}</button>`).join('')}${canShareFiles() ? `<button class="btn sm ghost" data-act="postTo" data-k="${kind}" data-p="more">More…</button>` : ''}</div>
    <p class="small muted">${onPhone() ? 'Opens your phone’s share list with the file. A caption is copied, so you can paste it.' : 'On a computer this saves the file. Send it to your phone to post it in the app.'}</p>`;
}
/* after a reel, collage or photo is saved: start the next one in one tap (the kind just made comes first) */
const NEXT = { reel: ['vNewReel', 'studio', 'New reel'], collage: ['collageNew', 'grid', 'New collage'], photos: ['photoEdit', 'wand', 'Edit new photos'], trip: ['newTrip', 'trip', 'New trip'] };
function nextCard(kind) {
  const order = [kind, ...Object.keys(NEXT).filter(k => k !== kind)];
  return `<div class="nextc" data-next="${kind}"><b>${ico('check', 18)} Done. Make another?</b><div class="row">${order.map((k, i) => `<button class="btn ${i ? 'sm' : 'primary'}" data-act="${NEXT[k][0]}">${ico(NEXT[k][1], i ? 16 : 18)} ${NEXT[k][2]}</button>`).join('')}</div></div>`;
}
/* show it in a page's #doneNext slot (collage, photo editor) */
function showNext(kind) { const el = $('#doneNext'); if (!el) return; el.innerHTML = nextCard(kind); el.hidden = false; }
A.vNewReel = () => { if (S.view !== 'vlog') A.studio(); A.vClear(); scrollTo({ top: 0, behavior: 'smooth' }); };
const inviteUrl = () => location.origin + '/' + (S.ref?.code ? '?ref=' + S.ref.code : '');
function postCaption(p) {
  const t = S.project?.title || 'Our trip', st = S.project?.settings || {};
  const credit = st.style === 'own' && (st.sound === 'music' || st.sound === 'mix') ? songCredit(st.songLib) : '';
  return (p === 'status' || p === 'whatsapp' ? `${t} ✨ Made with TripEdit: ${inviteUrl()}` : `${t} ✨ Made with TripEdit · ${SITE}`) + (credit ? '\n' + credit : '');
}
A.postTo = async d => {
  const p = d.p, files = d.k === 'reel' ? (S.out.reel ? [{ blob: S.out.reel.blob, name: S.out.reel.name }] : []) : d.k === 'photos' ? S.out.photos?.files || [] : [];
  if (d.k === 'photos' && (p === 'story' || p === 'status') && (S.aspect ?? 4 / 5) !== STORY) { S.aspect = STORY; S.out.photos = null; refresh(); return toast('Switched to Story 9:16, the shape Stories and Status use. Tap Create, then post.', 5000); }
  if (d.k === 'collage') { const b = await collageRender(); if (!b) return; files.push({ blob: b, name: `${slug(S.project.title)}-collage.jpg` }); }
  if (!files.length) return;
  const text = postCaption(p); try { await navigator.clipboard.writeText(text); } catch (e) { }
  if (p === 'more' || onPhone()) {
    if (p !== 'more') toast(POST[p].hint + ' Caption copied.', 5000);
    try { await navigator.share({ files: files.map(f => new File([f.blob], f.name, { type: f.blob.type })), title: S.project?.title || 'TripEdit', ...(p === 'status' || p === 'whatsapp' ? { text } : {}) }); growAfterShare(); }
    catch (e) { if (e.name !== 'AbortError') toast('Sharing didn’t work here. Use Save instead.'); }
    return;
  }
  if (files.length > 1) await saveFile(await makeZip(files), `${slug(S.project.title)}-${p}.zip`); else await saveFile(files[0].blob, files[0].name);
  if (p === 'whatsapp') { const w = window.open('https://web.whatsapp.com/', '_blank'); if (w) w.opener = null; }
  toast(p === 'whatsapp' ? 'Saved and caption copied. Attach it in the WhatsApp tab.' : `Saved and caption copied. ${POST[p].n} posts are made in the phone app, so send the file to your phone (or open TripEdit there).`, 6000);
};

/* --- invite a friend, both get free AI credits. A friend's reward unlocks once they make their first album, collage or video. --- */
const refLoad = () => { try { return JSON.parse(localStorage.getItem('tripedit:ref') || 'null'); } catch (e) { return null; } };
const refSave = () => { try { localStorage.setItem('tripedit:ref', JSON.stringify(S.ref)); } catch (e) { } };
const refCredits = () => S.ref?.credits || 0;
S.ref = refLoad();
(() => { // ?ref=CODE in an invite link: remember it (only on a device that has no invite code of its own yet) and tidy the address bar
  const q = new URLSearchParams(location.search), c = (q.get('ref') || '').trim().toUpperCase(); if (!c) return;
  q.delete('ref'); history.replaceState(null, '', location.pathname + (q.toString() ? '?' + q : '') + location.hash);
  if (/^[A-Z2-9]{6}$/.test(c) && !S.ref && c !== S.ref?.code) { try { localStorage.setItem('tripedit:invitedBy', c); } catch (e) { } S.invitedNew = true; }
})();
const invitedBy = () => { try { return localStorage.getItem('tripedit:invitedBy'); } catch (e) { return null; } };
async function growInit() { // called once the server says what it supports
  if (!S.cfg?.invites) return;
  if (S.ref?.key) { try { const r = await api('ref', { action: 'status', code: S.ref.code, key: S.ref.key }); Object.assign(S.ref, { credits: r.credits, invited: r.invited, earned: r.earned }); S.reward = r.reward; refSave(); } catch (e) { if (e.status === 404) { S.ref = null; try { localStorage.removeItem('tripedit:ref'); } catch (x) { } } } }
  if (S.invitedNew) toast('A friend invited you to TripEdit. Make your first album, collage or reel to get free AI edits.', 6000);
}
async function growAfterExport() { // a friend who came through an invite makes something: both of you get credits (once per device)
  const by = invitedBy(); if (!by || S.ref || !S.cfg?.invites) return;
  try { localStorage.removeItem('tripedit:invitedBy'); } catch (e) { }
  try { const r = await api('ref', { action: 'claim', ref: by }); S.ref = { code: r.code, key: r.key, credits: r.credits, invited: 0, earned: 0 }; S.reward = r.reward; refSave(); toast(`Welcome gift: ${plural(r.credits, 'free AI credit')}. Try them in Edit → AI.`, 6000); }
  catch (e) { console.warn('invite claim', e.message); }
}
function growAfterShare() { if (S.cfg?.invites && !S.sharedOnce) { S.sharedOnce = true; setTimeout(() => toast('Friends liked it? Invite them and you both get free AI edits. Tap Invite on the Share screen.', 5000), 2500); } }
async function refEnsure() {
  if (S.ref?.key) return S.ref;
  const r = await api('ref', { action: 'join' }); S.ref = { code: r.code, key: r.key, credits: r.credits, invited: 0, earned: 0 }; S.reward = r.reward; refSave(); return S.ref;
}
const RW = () => S.reward || { inviterReward: 5, friendWelcome: 3, maxRewardsPerMonth: 10 };
function inviteCard() {
  if (!S.cfg?.invites) return '';
  const w = RW(), r = S.ref;
  return `<div class="card invite" style="margin-top:18px"><h2>Invite friends, get free AI edits</h2>
    <p class="small muted">You get ${plural(w.inviterReward, 'AI credit')} for each friend who joins and makes their first album, collage or reel (up to ${w.maxRewardsPerMonth} friends a month). They get ${w.friendWelcome}. One credit = one AI edit like removing an object or a new background.</p>
    ${r ? `<p class="small"><b>Your code: ${esc(r.code)}</b> · ${plural(r.invited || 0, 'friend')} joined · ${plural(r.credits || 0, 'free credit')} left</p>` : ''}
    <div class="row"><button class="btn teal" data-act="invite" data-p="whatsapp" style="--c:#25d366">Invite on WhatsApp</button>${navigator.share ? '<button class="btn" data-act="invite" data-p="share">Share invite…</button>' : ''}<button class="btn ghost" data-act="invite" data-p="copy">Copy link</button></div>
    <p class="small muted">Only the link is shared. Your photos stay on this device.${!r && !invitedBy() ? ' Got a code from a friend? <button class="btn sm ghost" data-act="refEnter">Enter it</button>' : ''}</p></div>`;
}
A.invite = async d => {
  // open the WhatsApp window now, while the tap still counts as a tap (pop-up blockers), then point it at the message
  const wa = d.p === 'whatsapp' && !onPhone() ? window.open('about:blank', '_blank') : null;
  try { await refEnsure(); } catch (e) { wa?.close(); return toast('Couldn’t make an invite link: ' + e.message); }
  const url = inviteUrl(), msg = `I make our trip albums and reels with TripEdit: free, and the photos stay on your phone. Join with my link and we both get free AI edits: ${url}`;
  if (d.p === 'whatsapp') { const href = 'https://wa.me/?text=' + encodeURIComponent(msg); if (wa) { wa.opener = null; wa.location.href = href; } else location.href = href; }
  else if (d.p === 'share') { try { await navigator.share({ title: 'TripEdit', text: msg, url }); } catch (e) { if (e.name !== 'AbortError') toast('Sharing didn’t work here. Use Copy link.'); } }
  else { try { await navigator.clipboard.writeText(msg); toast('Invite copied. Paste it to a friend.'); } catch (e) { toast(url); } }
  if (S.view === 'share') refresh(); else if (S.view === 'edit') refreshPanel(); else if (S.view === 'vlog') vPaintOut();
};
/* mytripedit.com/#invite (linked from the /creators page): your invite link and code in one place, no project needed */
A.inviteOpen = async () => {
  await ftCfg();
  if (!S.cfg?.invites) return toast('Invites aren’t switched on yet. Check back soon.');
  try { await refEnsure(); } catch (e) { return toast('Couldn’t make an invite link: ' + e.message); }
  const d = dialog(`${inviteCard().replace('class="card invite" style="margin-top:18px"', 'class="invite"')}<p class="small">Your link: <b data-noi18n>${esc(inviteUrl())}</b></p><div class="row"><button class="btn" id="invClose">Close</button></div>`);
  $('#invClose').onclick = () => { d.hidden = true; };
};
/* Home, for someone who arrived through a friend's link: what they get and the fastest way to make something */
function inviteWelcomeHTML() {
  if (!invitedBy() || S.ref) return '';
  let hide = false; try { hide = !!sessionStorage.getItem('tripedit:welcomeHide'); } catch (e) { } if (hide) return '';
  const w = RW();
  return `<section class="band welc-band"><div class="wrap"><div class="welc" id="welcCard"><span class="welc-gift" aria-hidden="true">🎁</span>
    <div><p class="kicker"><i></i>A friend invited you</p><h2>Make your own reel in 1 tap</h2>
    <p class="small muted">Pick your photos and clips and TripEdit edits them into this week’s trend reel, free and on your phone.${S.cfg?.invites !== false ? ` When you save your first reel, album or collage you get ${plural(w.friendWelcome, 'free AI edit')}, and so does your friend.` : ''}</p>
    <div class="row"><button class="btn primary" data-act="quick">${ico('studio', 18)} 1-tap trend reel</button><button class="btn" data-act="newTrip">Trip highlights</button><button class="btn ghost sm" data-act="welcHide">Later</button></div></div></div></div></section>`;
}
A.welcHide = () => { try { sessionStorage.setItem('tripedit:welcomeHide', '1'); } catch (e) { } $('#welcCard')?.closest('.welc-band')?.remove(); };
/* a friend's code typed in by hand (shared by voice or in a chat without the link) */
A.refEnter = async () => {
  const c = ((await askText('Friend’s invite code', '')) || '').trim().toUpperCase(); if (!c) return;
  if (!/^[A-Z2-9]{6}$/.test(c)) return toast('Invite codes are 6 letters and numbers, like K7MPQ4.');
  if (S.ref) return toast('This device already has its own invite code, so a friend’s code can’t be added.');
  try { localStorage.setItem('tripedit:invitedBy', c); } catch (e) { }
  toast('Code saved. Make your first album, collage or reel and you both get free AI edits.', 6000);
  if (S.view === 'share') refresh(); else if (S.view === 'edit') refreshPanel(); else if (S.view === 'vlog') vPaintOut();
};
function aiLeftLine() {
  if (aiCode()) return 'Tester access: no credits are used.';
  const parts = []; if (S.ent?.ai) parts.push(`${S.ent.credits} AI credits left this month`); if (S.ent?.extra > 0) parts.push(`${plural(S.ent.extra, 'bought AI credit')} left`); if (refCredits()) parts.push(`${plural(refCredits(), 'free invite credit')} left`);
  return (parts.join(' · ') || 'No AI credits left') + '.';
}
function inviteNudge() { return S.cfg?.invites ? `<p class="small">Or get free AI edits: invite friends and you both get credits. <button class="btn sm teal" data-act="invite" data-p="${onPhone() ? 'share' : 'whatsapp'}">Invite a friend</button></p>` : ''; }
Object.assign(window.TripEdit, { nextCard, drawMark, drawOutro, drawReelMark, inviteWelcomeHTML, VlogPlayer, storyCanvas, markOn, postCaption, growAfterExport }); // handy for testing
