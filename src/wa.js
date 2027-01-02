/* ---------- WhatsApp-ready reel: one small 9:16 copy (720p, up to 90 s, the WhatsApp Status limit) that sends quickly on
   mobile data, shared with the trip's album link when there is one (Friends trips) or a short caption. It is made on the
   device by playing the reel once, like Create video; nothing is uploaded. The same card makes the "On this day" throwback
   reel (memories.js): the same reel with "N years ago" in its title. ---------- */
const WA = { p: 720, vb: 2e6, max: 90, mb: 16 }; // 2 Mbps ≈ 15 MB a minute; WhatsApp compresses bigger files itself, and slowly
const WA_HINT = {
  status: 'Pick WhatsApp, then “My status” at the top.',
  chat: 'Pick WhatsApp, then the family chat or group.',
};
/* the view-only album link of a Friends trip, when the organiser turned it on (Friends trip → People and privacy) */
function waAlbumLink(P) {
  if (!P?.group) return '';
  const r = ftAll()[P.group];
  return r?.album ? `${location.origin}/album#${r.id}.${r.album}` : '';
}
const waBack = P => S.throwback?.id === P?.id ? S.throwback : null;
const yearsAgo = n => n === 1 ? '1 year ago' : `${n} years ago`;
/* the reel's title: on a throwback it says how long ago */
const waTitle = P => { const tb = waBack(P); return tb ? `${yearsAgo(tb.years)} · ${P.title}` : P.title; };
function waText(P) {
  const tb = waBack(P), link = waAlbumLink(P), t = P.title || 'Our trip';
  const head = tb ? `${yearsAgo(tb.years)} ${tb.today ? 'today' : 'this week'}: ${t} ✨` : `${t} ✨`;
  return link ? `${head} All our photos and clips: ${link}` : `${head} Made with TripEdit: ${inviteUrl()}`;
}
/* what the WhatsApp copy was made from: if any of it changes, the copy is made again */
const waSig = P => JSON.stringify([P.id, P.cutAt, (P.reel?.segs || []).map(g => [g.id, g.dur, g.in || 0]), P.settings.sound, P.settings.style, P.settings.musVol, S.reelMus || 'full', markOn(), waTitle(P)]);
const waReady = P => (S.out.wa && S.out.wa.sig === waSig(P) ? S.out.wa : null) || waReuse(P);
function waDrop() { if (S.out?.wa) { URL.revokeObjectURL(S.out.wa.url); S.out.wa = null; } }
/* a video already made on the Share screen can go as it is when it is small, 9:16, MP4 and short enough for Status */
function waReuse(P) {
  const r = S.out?.reel; if (!r || waBack(P)) return null;
  return r.blob.size <= WA.mb * 1048576 && r.blob.type.includes('mp4') && !expDims().wide && Math.min(reelLength(P), fmtOf(expFmt()).max) <= WA.max ? r : null;
}
const waLen = P => Math.round(Math.min(reelLength(P), WA.max));
const waMB = P => Math.max(1, Math.round((WA.vb + 128e3) * waLen(P) / 8 / 1048576));

function waCardHTML(P) {
  const tb = waBack(P), link = waAlbumLink(P), o = waReady(P), long = reelLength(P) > WA.max;
  const head = `<h2 class="wah"><span class="waic" aria-hidden="true">${waLogo()}</span>${tb ? `Throwback · ${yearsAgo(tb.years)}` : 'Send on WhatsApp'}</h2>`;
  const lead = tb ? `<p class="small">Your <b>${esc(P.title)}</b> reel, with “${yearsAgo(tb.years)}” in the title. Send it to the family group or put it on your Status.</p>` : '';
  const albumLine = link ? `<p class="small waln">${ico('album', 16)} The album link goes with it, so everyone can see all the photos.</p>`
    : P.group ? `<p class="small muted">Want the album link in the message too? Turn it on in the Friends trip under People and privacy.</p>` : '';
  if (S.waBusy) return `${head}${lead}<div class="player wap" id="waPlayer"></div><div class="prog"><div class="bar"><span id="wabar" style="width:0%"></span></div><span class="small muted" id="watxt">Making the WhatsApp video. Keep this screen open.</span></div>`;
  if (!o) return `${head}${lead}<p class="small muted">A small video for WhatsApp Status and family groups: 720p, ${waLen(P)} s, under ${waMB(P)} MB, so it sends quickly on mobile data.${long ? ` Status shows up to ${WA.max} s, so it stops there.` : ''}</p>${albumLine}
    <button class="btn wa big" data-act="waMake" id="waMake">${ico('studio', 18)} ${tb ? 'Make the throwback reel' : 'Make WhatsApp video'}</button>
    ${recordsH264() || canRecordMp4() ? '' : '<p class="small"><b>This browser can only make WebM videos, which WhatsApp won’t take.</b> Open TripEdit in Chrome or Safari.</p>'}
    ${tb ? '<p class="small muted">It plays once while it’s made, so it takes as long as the reel.</p>' : ''}`;
  const phone = onPhone();
  return `${head}${lead}<video class="out wav" controls playsinline preload="metadata" src="${o.url}#t=0.5"></video>
    <p class="small muted">${(o.blob.size / 1048576).toFixed(1)} MB · ready for WhatsApp${o === S.out.reel ? ' (your video is already small enough)' : ''}</p>${albumLine}
    <div class="row wabtns">${phone
      ? `<button class="btn wa" data-act="waSend" data-p="chat">${ico('send', 18)} Send to a chat</button><button class="btn wa2" data-act="waSend" data-p="status">${ico('status', 18)} Post to Status</button>`
      : `<button class="btn wa" data-act="waSend" data-p="web">${ico('send', 18)} Save and open WhatsApp Web</button>`}
      <button class="btn ghost" data-act="waSave">Save video</button></div>
    <p class="small muted">${phone ? 'Opens your phone’s share list with the video. The message is copied too, so you can paste it if WhatsApp leaves it out.' : 'Statuses are posted from the phone app. On a computer, attach the saved video in a chat; the message is copied for you.'}</p>`;
}
function waLogo() { return '<svg viewBox="0 0 24 24" width="18" height="18"><path fill="currentColor" d="M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2zm0 18.2c-1.5 0-3-.4-4.3-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8s-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.2-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.7 11.8 11.8 0 0 0 4.5 4c1.7.7 2.3.8 3.2.6a2.7 2.7 0 0 0 1.7-1.2c.2-.6.2-1.1.2-1.2l-.5-.3z"/></svg>'; }
function waPaint() { const c = $('#waCard'); if (c) c.innerHTML = waCardHTML(S.project); }

A.waMake = async () => { const awake = keepAwake(); try { return await waMake0(); } finally { awake.release(); } };
async function waMake0() {
  const P = S.project; if (!P?.reel?.segs?.length) return toast('The reel is empty');
  if (S.waBusy || S.rendering) return;
  const pw = needsPaywall(P.reel.segs.map(s => s.id)); let strip = false;
  if (pw.length) { const ch = await paywall(pw); if (!ch) return; strip = ch === 'strip'; }
  stopPreview(); waDrop(); S.waBusy = true; S.rendering = true; S.renderHidden = false; waPaint();
  const F = fmtOf('story'), k = WA.p / Math.min(F.w, F.h), c = canvasOf(Math.round(F.w * k / 2) * 2, Math.round(F.h * k / 2) * 2);
  $('#waPlayer')?.appendChild(c);
  $('#waCard')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  const sig = waSig(P);
  try {
    // a throwback is the same reel with "N years ago" in its opening title; the saved trip is not changed
    const src = waBack(P) ? { ...P, title: waTitle(P) } : P;
    const { blob, timed } = await tripVideo(src, [{ w: c.width, h: c.height, p: WA.p, fps: 30, vb: WA.vb }], { strip, musicLevel: MUSLVL[S.reelMus || 'full'], mark: markOn(), ty: F.ty, maxLen: WA.max }, { near: c, onTick: p => { const b = $('#wabar'); if (b) b.style.width = Math.round(p * 100) + '%'; const t = $('#watxt'); if (t) t.textContent = `Making the WhatsApp video ${Math.round(p * 100)}% · keep this screen open`; } });
    if (S.renderHidden && !timed) throw new Error('The screen locked or TripEdit went to the background, so the video stopped. Tap the button again and keep this screen open until it finishes.');
    const ext = blob.type.includes('mp4') ? 'mp4' : 'webm', tb = waBack(P);
    S.out.wa = { blob, url: URL.createObjectURL(blob), sig, name: `${slug(P.title)}-${tb ? tb.years + 'y-throwback' : 'whatsapp'}.${ext}` };
    if (tb) memoMark(P.id);
    toast('Ready for WhatsApp. Tap Send.'); growAfterExport();
  } catch (e) { toast(S.renderHidden ? e.message : 'Couldn’t make the video: ' + e.message, 8000); console.warn(e); }
  finally { S.waBusy = false; S.rendering = false; }
  if (S.view === 'share') waPaint();
};
A.waSave = () => { const o = waReady(S.project); if (o) saveFile(o.blob, o.name); };
A.waSend = async d => {
  const P = S.project, o = waReady(P); if (!o) return;
  const text = waText(P); try { await navigator.clipboard.writeText(text); } catch (e) { }
  if (d.p === 'web') { // computer: save the file, open WhatsApp Web, the message is on the clipboard
    await saveFile(o.blob, o.name);
    const w = window.open('https://web.whatsapp.com/', '_blank'); if (w) w.opener = null;
    return toast('Video saved and message copied. In WhatsApp Web, open the chat, attach the video and paste.', 7000);
  }
  toast(WA_HINT[d.p] + ' Message copied.', 5000);
  const f = new File([o.blob], o.name, { type: o.blob.type || 'video/mp4' });
  try {
    // WhatsApp keeps the text as the video's caption on Android; on iPhone it may send it on its own or drop it (it's copied)
    await navigator.share({ files: [f], text, title: P.title });
    growAfterShare();
  } catch (e) {
    if (e.name === 'AbortError') return;
    // no file sharing here (some in-app browsers): send the message, then the saved video
    await saveFile(o.blob, o.name); location.href = 'https://wa.me/?text=' + encodeURIComponent(text);
  }
};
