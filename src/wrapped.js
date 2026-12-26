/* ---------- Remix links and the year's Wrapped ----------
   Remix link: mytripedit.com/r/<template>. A friend who opens it sees which template the reel used and gets the same reel
   with their own photos in one tap (the 1-tap reel, quick.js, with that template first). /r/wrapped opens the Wrapped.
   The link carries the sender's invite code when they have one, so the usual invite rewards apply. Only the template id
   travels: never a photo.
   Wrapped: the person picks their favourite photos of the year; TripEdit reads them on the phone (date, place when the
   photo has one, light and colours, what is in it) and makes a 20-second Story: how many moments, the busiest month, the
   places, their aesthetic, their colours, the shot of the year and their year in 9. Nothing is uploaded.
   Counts (a Wrapped made or shared, remix links sent, opened, turned into reels) go to /api/buzz for /admin: counts only. */

/* --- counting (never in the way: no waiting, no errors shown) --- */
function buzz(ev, id = '') {
  if (!/^https?:$/.test(location.protocol)) return;
  try { fetch('/api/buzz', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ ev, id }), keepalive: true }).catch(() => { }); } catch (e) { }
}

/* ===================== remix links ===================== */
const RMX_ID = /^[a-z0-9][a-z0-9-]{0,39}$/;
const remixUrl = id => `${location.origin}/r/${id}${S.ref?.code ? '?ref=' + S.ref.code : ''}`;
const tplById = id => (V.tplData.list || []).find(t => t.id === id && !(V.tplData.hidden || []).includes(t.id)) || null;
/* a template a remix link can carry: any the 1-tap reel can make (not photo dumps, which need the carousel step) */
const remixable = t => !!t && !t.dump;

/* /r/<id>: remember it, tidy the address bar and show the card on Home */
function remixBoot() {
  const m = /^\/r\/([a-z0-9][a-z0-9-]{0,39})\/?$/.exec(location.pathname); if (!m) return false;
  history.replaceState(null, '', '/' + location.search + location.hash);
  S.remix = { id: m[1] }; buzz('remix:open', m[1]); go('home'); return true;
}
function remixHTML() {
  const r = S.remix; if (!r) return '';
  if (r.id === 'wrapped') return `<section class="band rmxband"><div class="wrap"><div class="rmx" id="rmxCard">
    <div class="rmx-ico" aria-hidden="true">🎁</div>
    <div class="rmx-tx"><p class="kicker">A friend shared their ${wrYear()} Wrapped</p><h2>Now make yours.</h2>
    <p class="small muted">Pick your favourite photos of the year. TripEdit finds your places, your busiest month, your aesthetic and your shot of the year, and makes a Story to post. Your photos stay on your phone.</p>
    <div class="row"><button class="btn primary" data-act="wrapped">${ico('studio', 18)} Make my Wrapped</button><button class="btn ghost sm" data-act="remixHide">Not now</button></div></div></div></div></section>`;
  const t = tplById(r.id), ok = remixable(t);
  return `<section class="band rmxband"><div class="wrap"><div class="rmx" id="rmxCard">
    <div class="rmx-ico" aria-hidden="true">${esc(ok ? t.emoji : '🔁')}</div>
    <div class="rmx-tx"><p class="kicker">A friend sent you a reel to remix</p>
    <h2>${ok ? `<span data-noi18n>${esc(tplName(t))}</span>` : 'Make this reel with your photos'}</h2>
    <p class="small muted">${ok ? `<span data-noi18n>${esc(tplDesc(t))}</span>. ` : ''}Pick your photos or clips and you get the same reel in seconds: same cuts, same beat, your moments. Nothing is uploaded.</p>
    <div class="row"><button class="btn primary" data-act="remixGo">${ico('studio', 18)} Make it with my photos</button><button class="btn ghost sm" data-act="remixHide">Not now</button></div></div></div></div></section>`;
}
A.remixHide = () => { S.remix = null; $('#rmxCard')?.closest('.rmxband')?.remove(); };
A.remixGo = () => { const r = S.remix; Q.force = r && remixable(tplById(r.id)) ? r.id : null; Q.fromLink = r?.id || null; A.quick(); };
/* the 1-tap reel (quick.js) asks: the template a remix link wants first, if it suits these picks */
function remixFirst(list, n) {
  const id = Q.force; Q.force = null; if (!id) return list;
  const t = tplById(id); if (!remixable(t) || (t.once && n < (t.seq?.length || 0))) return list;
  return [t, ...list.filter(x => x.id !== id)];
}

/* "Send the remix link" under a finished reel */
function remixRowHTML(t, where = '') {
  if (!remixable(t)) return '';
  return `<div class="rmxrow${where ? ' ' + where : ''}"><span aria-hidden="true">🔁</span><span class="small"><b>Friends can remix this.</b> They get the same ${esc(t.emoji)} template with their own photos.</span><button class="btn sm" data-act="remixShare" data-id="${esc(t.id)}">Send remix link</button></div>`;
}
A.remixShare = d => {
  const id = d.id; if (!RMX_ID.test(id || '')) return;
  const t = id === 'wrapped' ? null : tplById(id), url = remixUrl(id);
  const text = id === 'wrapped' ? `My ${wrYear()} Wrapped is out 🎁 Make yours with your own photos, it takes a minute:` : `${t ? t.emoji + ' ' + tplName(t) + ': ' : ''}I made this reel on TripEdit. Make the same one with your photos:`;
  buzz('remix:link', id);
  if (navigator.share && matchMedia('(pointer:coarse)').matches) {
    navigator.share({ text: `${text} ${url}` }).then(growAfterShare, e => { if (e.name !== 'AbortError') remixCopy(text, url); });
    return;
  }
  remixCopy(text, url);
};
function remixCopy(text, url) {
  const done = () => toast('Remix link copied. Paste it in WhatsApp, Instagram or Snapchat.', 4500);
  if (navigator.clipboard?.writeText) navigator.clipboard.writeText(`${text} ${url}`).then(done, () => toast(url, 8000)); else toast(url, 8000);
}
/* so a remix link made right after a reel carries this phone's invite code (invite rewards) */
function remixWarm() { if (S.cfg?.invites && !S.ref?.key) refEnsure().catch(() => { }); }

/* ===================== Wrapped ===================== */
/* December: this year. January: last year. Other months: no Wrapped on Home (a remix link still opens it). */
function wrYear(now = new Date()) { return now.getMonth() === 0 ? now.getFullYear() - 1 : now.getFullYear(); }
const wrSeason = (now = new Date()) => now.getMonth() === 11 || now.getMonth() === 0;
const WR_MAX = 200, WR_MIN = 3; // more only makes the reading longer: each photo is kept as a small thumbnail
const WR = { open: false, busy: false, run: 0, url: '', blob: null, name: '' };
const WR_SEEN = () => { try { return localStorage.getItem('tripedit:wrapped') === String(wrYear()); } catch (e) { return false; } };

function wrappedHTML() {
  if (!wrSeason() || S.remix?.id === 'wrapped') return '';
  const y = wrYear(), made = WR_SEEN();
  return `<section class="band wrband"><div class="wrap"><div class="wrcard">
    <div class="wr-vis" aria-hidden="true"><b>${y}</b><span>Wrapped</span></div>
    <div class="wr-tx"><p class="kicker"><span class="qk-new">New</span>Your year in photos</p>
      <h2>${made ? `Your ${y} Wrapped. <span class="grad-t">Make another?</span>` : `Your ${y} Wrapped <span class="grad-t">is here.</span>`}</h2>
      <p class="small muted">Pick up to ${WR_MAX} favourite photos. Get your places, busiest month, aesthetic, colours and shot of the year as a 20-second Story. Made on your phone, nothing uploaded.</p></div>
    <button class="btn primary big wr-go" data-act="wrapped">🎁 Make my Wrapped</button>
  </div></div></section>`;
}

A.wrapped = () => {
  let inp = $('#wrpick');
  if (!inp) {
    inp = document.createElement('input'); inp.type = 'file'; inp.id = 'wrpick'; inp.multiple = true; inp.hidden = true; inp.accept = 'image/*,.heic,.heif';
    inp.onchange = e => { const f = [...e.target.files].filter(x => /^image\//.test(x.type) || /\.(heic|heif|jpe?g|png|webp)$/i.test(x.name)); e.target.value = ''; if (f.length) wrStart(f); };
    document.body.appendChild(inp);
  }
  inp.click();
};

async function wrStart(files) {
  if (WR.busy) return toast('Your Wrapped is still being made.');
  if (files.length < WR_MIN) return toast(`Pick at least ${WR_MIN} photos. The more of your year you add, the better your Wrapped.`, 4500);
  if (files.length > WR_MAX) { toast(`Using your first ${WR_MAX} photos.`, 3500); files = files.slice(0, WR_MAX); }
  wrOpen(); wrMake(files);
}
function wrOpen() {
  WR.open = true; let el = $('#wr');
  if (!el) { el = document.createElement('div'); el.id = 'wr'; el.className = 'qk wr'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'Your Wrapped'); document.body.appendChild(el); }
  el.innerHTML = `<div class="qk-in">
    <div class="qk-top"><span class="qk-badge">🎁 ${wrYear()} Wrapped</span><button class="qk-x" data-act="wrClose" aria-label="Close">✕</button></div>
    <div class="qk-stage" id="wrStage"><canvas id="wrcv" width="${WR_W}" height="${WR_H}"></canvas><div class="qk-wait" id="wrWait"><span class="qk-spin" aria-hidden="true"></span></div></div>
    <div class="qk-bar" aria-hidden="true"><i id="wrBar"></i></div>
    <p class="small muted qk-note" id="wrNote" role="status" aria-live="polite">Reading your photos…</p>
    <div class="qk-act" id="wrAct"><button class="btn sm ghost" data-act="wrClose">Cancel</button></div></div>`;
  el.hidden = false; document.documentElement.classList.add('qk-on');
  if (!history.state?.wr) history.pushState({ ...(history.state || {}), wr: 1 }, '', location.href); // phone Back closes this
}
const wrNote = m => { const n = $('#wrNote'); if (n) n.textContent = m; };
const wrBar = f => { const b = $('#wrBar'); if (b) b.style.width = Math.round(clamp(f, 0, 1) * 100) + '%'; };
function wrActs(state) {
  const el = $('#wrAct'); if (!el) return; const mob = vMobile();
  el.innerHTML = state === 'ready' ? `<button class="btn primary big qk-share" data-act="wrShare">${ico('send', 20)} ${mob ? 'Share to Story' : 'Save video'}</button>
      ${wrMusicHTML()}
      <div class="row">${mob ? '<button class="btn sm" data-act="wrSave">Save video</button>' : ''}<button class="btn sm" data-act="remixShare" data-id="wrapped">🔁 <span>Send friends the Wrapped link</span></button><button class="btn sm ghost" data-act="wrapped">Pick other photos</button></div>
      <p class="small muted">${mob ? 'Post it to your Instagram or WhatsApp Story. The link lets friends make their own in a minute.' : 'Send it to your phone to post. The link lets friends make their own.'}</p>`
    : state === 'error' ? `<div class="row"><button class="btn primary" data-act="wrapped">Pick again</button><button class="btn sm ghost" data-act="wrClose">Close</button></div>`
      : `<button class="btn sm ghost" data-act="wrClose">Cancel</button>`;
}

function wrMusicHTML() {
  const M = WR.music;
  return `<div class="wrmus"><span class="small muted">🎵 Music</span><div class="chips" role="group" aria-label="Music">${WR_TRACKS.map(k => `<button data-act="wrMusic" data-k="${k}" aria-pressed="${!M.buf && M.style === k}">${esc(STYLES[k].name)}</button>`).join('')}
    <button data-act="wrSong" aria-pressed="${!!M.lib}">${M.lib ? '🎵 ' + esc(M.name) : 'Free songs…'}</button><button data-act="wrMySong" aria-pressed="${!!M.buf && !M.lib}">${M.buf && !M.lib ? '🎵 ' + esc(M.name) : 'My song…'}</button></div>
    <span class="small muted">Tap one to remake the video with it. Cuts land on its beat.</span></div>`;
}
async function wrUseMusic(m) {
  if (WR.busy || !WR.list) return;
  WR.music = m; const run = ++WR.run; await wrFilm(run, null);
}
A.wrMusic = d => { if (STYLES[d.k]) wrUseMusic({ style: d.k }); };
/* a song from the free library or the phone: decoded, its beat found (vlog.js), then the film is made again */
async function wrSongFrom(r, lib) {
  if (!r || WR.busy || !WR.list) return;
  wrNote('Reading the song…');
  try {
    const ab = r.buf || await mySongDecode(r.file), b = vDetectBeat(ab);
    if (ab.duration < 8) throw new Error('That song is too short for a Wrapped. Pick a longer one.');
    wrUseMusic({ buf: ab, bpm: b.bpm, phase: b.phase, name: (lib?.t || r.file?.name || 'My song').replace(/\.[^.]+$/, '').slice(0, 40), lib: lib || null });
  } catch (e) { wrNote(e.message && !/decode/.test(e.message) ? e.message : 'That song couldn’t be read here. Try an MP3 or M4A.'); }
}
A.wrSong = async () => { const r = await songLibOpen().catch(e => { toast(e.message); return null; }); if (r) wrSongFrom(r, r.lib); };
A.wrMySong = async () => { const r = await mySongsOpen(); if (r) wrSongFrom(r, null); };

/* --- reading the photos --- */
async function wrRead(f) {
  const meta = /jpe?g$/i.test(f.name || '') || /jpeg/.test(f.type) ? await readJpegMeta(f).catch(() => ({})) : /hei[cf]$/i.test(f.name || '') || /hei[cf]/.test(f.type) ? await readHeicMeta(f) : {}; // iPhone photos keep their date and place too
  const it = { type: 'photo', name: f.name, time: meta.time || null, lat: meta.lat ?? null, lon: meta.lon ?? null };
  it.thumb = await analyzePhoto(it, f); // 720 px thumbnail + the picking numbers (sharpness, light, colours, scene)
  return it;
}
async function wrReadAll(files, onP, run) {
  const out = [], q = [...files]; let k = 0;
  const worker = async () => { while (q.length && run === WR.run) { const f = q.shift(); try { out.push(await wrRead(f)); } catch (e) { console.warn('wrapped: skipped', f.name, e.message); } onP(++k); } };
  await Promise.all(Array.from({ length: IOS ? 2 : 3 }, worker));
  return out.sort((a, b) => (a.time || 0) - (b.time || 0));
}

/* --- the numbers --- */
const WR_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const WR_MONTH = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WR_PERSONA = {
  golden: ['Golden Hour Chaser', '🌅', 'You never miss a sunset.'],
  beach: ['Beach Bum', '🌊', 'Salt in your hair, sand in your phone.'],
  mountain: ['Mountain Soul', '🏔️', 'Always chasing the next viewpoint.'],
  nature: ['Into the Wild', '🌿', 'Greener than your group chat.'],
  city: ['City Hopper', '🏙️', 'Cafés, lights and rooftops.'],
  night: ['Night Owl', '🌙', 'The best stories start after 10 pm.'],
  food: ['Certified Foodie', '🍜', 'The phone always eats first.'],
  group: ['Squad Captain', '👯', 'Never without the gang.'],
  smile: ['Main Character', '✨', 'Every frame is your frame.'],
};
const WR_VIBE = { golden: 'Golden hour', beach: 'Beach', mountain: 'Hills', nature: 'Green', city: 'City', night: 'Night', food: 'Food', group: 'Squad', smile: 'Smiles' };
function wrStats(list) {
  const n = list.length, dated = list.filter(i => i.time), months = Array(12).fill(0);
  for (const i of dated) months[new Date(i.time).getUTCMonth()]++;
  const top = months.indexOf(Math.max(...months));
  // places: the built-in list (places.js), so no location leaves the phone
  const places = [], seen = new Set(); let km = 0, last = null;
  for (const i of list) {
    if (i.lat == null) continue;
    const p = placeAt(i.lat, i.lon); if (p && !seen.has(p.name)) { seen.add(p.name); places.push(p); }
    if (last && i.time) { const d = haversine(last.lat, last.lon, i.lat, i.lon); if (d > 2 && d < 5000) km += d; }
    last = i;
  }
  // the aesthetic: what the photos show most (story.js reads the scene from the picking numbers)
  const vibe = {}; for (const k of Object.keys(WR_PERSONA)) vibe[k] = 0;
  for (const i of list) { const s = sceneOf(i); for (const k in vibe) if ((s[k] || 0) >= 0.55) vibe[k]++; }
  const ranked = Object.entries(vibe).map(([k, v]) => [k, v / n]).sort((a, b) => b[1] - a[1]);
  const persona = ranked[0][1] >= 0.12 ? ranked[0][0] : 'smile';
  // time of day, from the camera's own clock
  const hours = dated.map(i => new Date(i.time).getUTCHours()), part = { morning: 0, day: 0, golden: 0, night: 0 };
  for (const h of hours) part[h >= 5 && h < 11 ? 'morning' : h < 16 && h >= 11 ? 'day' : h >= 16 && h < 19 ? 'golden' : 'night']++;
  const when = Object.entries(part).sort((a, b) => b[1] - a[1])[0];
  // the best shots: the same scores the album uses (sharp, well lit, colourful, people)
  scoreItems(list, false);
  const best = [...list].sort((a, b) => b._q - a._q);
  return { n, dated: dated.length, months, top, places, km: Math.round(km), ranked: ranked.filter(r => r[1] > 0).slice(0, 3), persona, part, when: hours.length >= 3 ? when : null, best, palette: wrPalette(list) };
}
/* the year's colours: the 9 area colours of every photo, grouped into 5 (a few rounds of k-means), brightest last */
function wrPalette(list) {
  const px = [];
  for (const i of list) { const s = i.m?.sig; if (!s || s.length !== 27) continue; for (let k = 0; k < 9; k++) { const c = [s[k * 3], s[k * 3 + 1], s[k * 3 + 2]], l = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2]; if (l > 18 && l < 245) px.push(c); } }
  if (px.length < 5) return [];
  let cent = Array.from({ length: 5 }, (_, j) => px[Math.floor((j + 0.5) * px.length / 5)].slice()), cnt = [];
  for (let it = 0; it < 8; it++) {
    const sum = cent.map(() => [0, 0, 0]); cnt = cent.map(() => 0);
    for (const p of px) { let b = 0, bd = 1e9; cent.forEach((c, j) => { const d = (c[0] - p[0]) ** 2 + (c[1] - p[1]) ** 2 + (c[2] - p[2]) ** 2; if (d < bd) { bd = d; b = j; } }); cnt[b]++; sum[b][0] += p[0]; sum[b][1] += p[1]; sum[b][2] += p[2]; }
    cent = cent.map((c, j) => cnt[j] ? sum[j].map(v => v / cnt[j]) : c);
  }
  // a touch more colour: averages of photo areas come out greyer than the photos look
  const boost = c => { const m = (c[0] + c[1] + c[2]) / 3; return c.map(v => Math.round(clamp(m + (v - m) * 1.35, 0, 255))); };
  return cent.map((c, j) => ({ c: boost(c), n: cnt[j] })).filter(x => x.n).sort((a, b) => (0.299 * a.c[0] + 0.587 * a.c[1] + 0.114 * a.c[2]) - (0.299 * b.c[0] + 0.587 * b.c[1] + 0.114 * b.c[2])).map(x => x.c);
}
const wrHex = c => '#' + c.map(v => v.toString(16).padStart(2, '0')).join('').toUpperCase();

/* --- the film: 1080 x 1920, a slide every 6 beats of the music --- */
const WR_W = 1080, WR_H = 1920, WR_STYLE = 'dropit';
const wrE = p => 1 - Math.pow(1 - clamp(p, 0, 1), 3), wrIn = (u, a, b) => wrE((u - a) / (b - a));
function wrFont(px, w = 800, disp = true) { return `${w} ${px}px ${disp ? FONT_DISPLAY : FONT_UI}`; }
function wrText(x, s, px, cx, y, o = {}) {
  x.save(); x.font = wrFont(px, o.w || 800, o.disp !== false); x.textAlign = o.align || 'center'; x.textBaseline = 'alphabetic';
  x.globalAlpha *= o.a ?? 1; x.fillStyle = o.fill || '#fff';
  if (o.shadow) { x.shadowColor = 'rgba(0,0,0,.45)'; x.shadowBlur = 24; x.shadowOffsetY = 4; }
  const lines = o.max ? wrapText(x, s, o.max) : [s];
  lines.forEach((l, i) => x.fillText(l, cx, y + i * px * (o.lh || 1.12)));
  x.restore(); return lines.length;
}
function wrGrad(x, a, b, c) { const g = x.createLinearGradient(0, 0, WR_W, WR_H); g.addColorStop(0, a); g.addColorStop(0.55, b); g.addColorStop(1, c); x.fillStyle = g; x.fillRect(0, 0, WR_W, WR_H); }
function wrCover(x, img, rx, ry, rw, rh, zoom = 1, r = 0, fx = 0.5, fy = 0.45) {
  const iw = srcW(img), ih = srcH(img), k = Math.max(rw / iw, rh / ih) * zoom, w = iw * k, h = ih * k;
  x.save(); x.beginPath(); if (r && x.roundRect) x.roundRect(rx, ry, rw, rh, r); else x.rect(rx, ry, rw, rh); x.clip();
  x.drawImage(img, rx + (rw - w) * fx, ry + (rh - h) * fy, w, h); x.restore();
}
function wrCard(x, img, cx, cy, w, h, rot, a = 1) {
  x.save(); x.globalAlpha *= a; x.translate(cx, cy); x.rotate(rot);
  x.shadowColor = 'rgba(0,0,0,.5)'; x.shadowBlur = 40; x.shadowOffsetY = 18; x.fillStyle = '#fff';
  x.beginPath(); if (x.roundRect) x.roundRect(-w / 2 - 12, -h / 2 - 12, w + 24, h + 24, 34); else x.rect(-w / 2 - 12, -h / 2 - 12, w + 24, h + 24); x.fill(); x.shadowColor = 'transparent';
  wrCover(x, img, -w / 2, -h / 2, w, h, 1, 24); x.restore();
}
const wrKicker = (x, s, y, a = 1) => wrText(x, s.toUpperCase(), 38, WR_W / 2, y, { w: 800, a: 0.8 * a, disp: false });

/* each slide: draw(x, u) with u going 0 -> 1 over the slide */
function wrSlides(st, img, year) {
  const S2 = [], best = st.best;
  const pic = i => img[best[i % best.length].id] || img[best[0].id];
  // 1. intro: three photos fan in, the year
  S2.push(x => u => {
    wrGrad(x, '#120a24', '#3a0f3d', '#0b0b18');
    const f = wrIn(u, 0, 0.35);
    [[-0.16, -250, 3], [0.14, 250, 2], [0.02, 0, 1]].forEach(([r, dx, i], k) => wrCard(x, pic(i), WR_W / 2 + dx * f, 760 + (1 - f) * 600, 430, 570, r * f, wrIn(u, k * 0.06, 0.3 + k * 0.06)));
    const g = x.createLinearGradient(200, 0, 880, 0); g.addColorStop(0, '#ffb347'); g.addColorStop(0.5, '#ff5f7e'); g.addColorStop(1, '#a98bff');
    const t = wrIn(u, 0.25, 0.55);
    wrText(x, String(year), 300, WR_W / 2, 1420 + (1 - t) * 80, { fill: g, a: t, w: 900 });
    wrText(x, 'Wrapped', 120, WR_W / 2, 1560, { a: wrIn(u, 0.35, 0.65), w: 800 });
    wrText(x, 'my year in photos', 46, WR_W / 2, 1650, { a: 0.75 * wrIn(u, 0.45, 0.75), disp: false, w: 600 });
  });
  // 2. moments + months
  S2.push(x => u => {
    wrGrad(x, '#ff7a3d', '#ff4f7b', '#7a2fd0');
    wrKicker(x, 'This year I saved', 330, wrIn(u, 0, 0.2));
    const n = Math.round(st.n * wrIn(u, 0.05, 0.4));
    wrText(x, String(n), 330, WR_W / 2, 690, { w: 900, shadow: true });
    wrText(x, 'favourite moments', 72, WR_W / 2, 800, { a: wrIn(u, 0.1, 0.35) });
    if (st.dated >= WR_MIN) {
      const mx = Math.max(...st.months, 1), bw = 62, gap = 16, x0 = (WR_W - 12 * bw - 11 * gap) / 2, base = 1440, hmax = 420;
      st.months.forEach((v, i) => {
        const h = Math.max(10, hmax * v / mx * wrIn(u, 0.25 + i * 0.025, 0.55 + i * 0.025)), hot = i === st.top;
        x.fillStyle = hot ? '#fff' : 'rgba(255,255,255,.38)'; x.beginPath(); if (x.roundRect) x.roundRect(x0 + i * (bw + gap), base - h, bw, h, 14); else x.rect(x0 + i * (bw + gap), base - h, bw, h); x.fill();
        wrText(x, WR_MON[i][0], 34, x0 + i * (bw + gap) + bw / 2, base + 52, { w: hot ? 900 : 600, a: hot ? 1 : 0.7, disp: false });
      });
      wrText(x, `${WR_MONTH[st.top]} was my month`, 64, WR_W / 2, 1640, { a: wrIn(u, 0.6, 0.8) });
    } else wrCard(x, pic(4), WR_W / 2, 1290, 520, 640, -0.04, wrIn(u, 0.3, 0.6));
  });
  // 3. places, or the time of day when the photos carry no location
  if (st.places.length) S2.push(x => u => {
    wrGrad(x, '#05343f', '#0b5b6b', '#14213d');
    wrCover(x, pic(5), 0, 0, WR_W, WR_H, 1.08 + 0.05 * u); x.fillStyle = 'rgba(5,30,40,.72)'; x.fillRect(0, 0, WR_W, WR_H);
    wrKicker(x, 'I went to', 360, wrIn(u, 0, 0.2));
    const k = st.places.length;
    wrText(x, k === 1 ? st.places[0].name : `${k} places`, k === 1 ? 130 : 200, WR_W / 2, 560, { w: 900, shadow: true, max: 960 });
    st.places.slice(0, 6).forEach((p, i) => wrText(x, `📍 ${p.name}`, 58, WR_W / 2, 820 + i * 108, { a: wrIn(u, 0.15 + i * 0.07, 0.35 + i * 0.07), w: 700 }));
    if (st.km >= 20) wrText(x, `${st.km.toLocaleString('en-IN')} km of memories`, 62, WR_W / 2, 1560, { a: wrIn(u, 0.55, 0.75), fill: '#ffd07a' });
  });
  else if (st.when) S2.push(x => u => {
    const W8 = { morning: ['an early bird', '☀️', '#ffcf6a', '#ff8f4d'], day: ['a daytime explorer', '🌤️', '#5bb8ff', '#2f6fd8'], golden: ['a golden hour person', '🌅', '#ffb347', '#ff4f7b'], night: ['a night owl', '🌙', '#2b2f7a', '#120a24'] }[st.when[0]];
    wrGrad(x, W8[2], W8[3], '#120a24');
    wrKicker(x, 'Turns out I’m', 420, wrIn(u, 0, 0.2));
    wrText(x, W8[1], 260, WR_W / 2, 820, { a: wrIn(u, 0.05, 0.3) });
    wrText(x, W8[0], 108, WR_W / 2, 1030, { w: 900, shadow: true, max: 960, a: wrIn(u, 0.1, 0.35) });
    const pc = Math.round(100 * st.when[1] / Math.max(1, st.dated));
    wrText(x, `${pc}% of my favourites`, 60, WR_W / 2, 1300, { a: wrIn(u, 0.4, 0.6), w: 700 });
  });
  // 4. the aesthetic
  S2.push(x => u => {
    const [name, emo, line] = WR_PERSONA[st.persona];
    wrCover(x, pic(1), 0, 0, WR_W, WR_H, 1.12 - 0.06 * u); x.fillStyle = 'rgba(14,8,30,.66)'; x.fillRect(0, 0, WR_W, WR_H);
    wrKicker(x, `My ${year} aesthetic`, 330, wrIn(u, 0, 0.2));
    const s = wrIn(u, 0.05, 0.3);
    wrText(x, emo, 220 * (0.6 + 0.4 * s), WR_W / 2, 640, { a: s });
    wrText(x, name, 116, WR_W / 2, 850, { w: 900, shadow: true, max: 980, a: wrIn(u, 0.12, 0.35) });
    wrText(x, line, 50, WR_W / 2, 1010, { w: 600, disp: false, a: 0.85 * wrIn(u, 0.25, 0.45), max: 900 });
    st.ranked.forEach(([k, v], i) => {
      const y = 1220 + i * 150, a = wrIn(u, 0.35 + i * 0.08, 0.55 + i * 0.08), w = 760 * clamp(v, 0.04, 1) * a;
      wrText(x, WR_VIBE[k], 44, 160, y - 20, { align: 'left', w: 700, a, disp: false });
      wrText(x, Math.round(v * 100) + '%', 44, 920, y - 20, { align: 'right', w: 800, a, disp: false });
      x.fillStyle = 'rgba(255,255,255,.18)'; x.fillRect(160, y, 760, 22);
      const g = x.createLinearGradient(160, 0, 920, 0); g.addColorStop(0, '#ffb347'); g.addColorStop(1, '#ff5f7e'); x.fillStyle = g; x.fillRect(160, y, w, 22);
    });
  });
  // 5. the colours
  if (st.palette.length >= 4) S2.push(x => u => {
    x.fillStyle = '#0e0c16'; x.fillRect(0, 0, WR_W, WR_H);
    wrKicker(x, `My ${year} in colour`, 300, wrIn(u, 0, 0.2));
    const P = st.palette, h = 1100 / P.length;
    P.forEach((c, i) => {
      const a = wrIn(u, 0.08 + i * 0.07, 0.3 + i * 0.07), y = 400 + i * h;
      x.fillStyle = wrHex(c); x.beginPath(); const w = 900 * a; if (x.roundRect) x.roundRect((WR_W - 900) / 2, y, w, h - 26, 30); else x.rect((WR_W - 900) / 2, y, w, h - 26); x.fill();
      const lum = 0.299 * c[0] + 0.587 * c[1] + 0.114 * c[2];
      wrText(x, wrHex(c), 46, (WR_W - 900) / 2 + 48, y + (h - 26) / 2 + 16, { align: 'left', fill: lum > 150 ? '#14121c' : '#fff', a, disp: false, w: 700 });
    });
    wrText(x, 'my palette, from my own photos', 44, WR_W / 2, 1640, { a: 0.75 * wrIn(u, 0.5, 0.7), w: 600, disp: false });
  });
  // 6. shot of the year
  S2.push(x => u => {
    const b = best[0], im = img[b.id];
    x.fillStyle = '#000'; x.fillRect(0, 0, WR_W, WR_H);
    wrCover(x, im, 0, 0, WR_W, WR_H, 1.02 + 0.08 * u);
    const g = x.createLinearGradient(0, WR_H * 0.55, 0, WR_H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.78)'); x.fillStyle = g; x.fillRect(0, 0, WR_W, WR_H);
    wrKicker(x, 'Shot of the year', 1560, wrIn(u, 0.1, 0.3));
    const d = b.time ? new Date(b.time) : null;
    wrText(x, d ? `${d.getUTCDate()} ${WR_MONTH[d.getUTCMonth()]}` : '🏆', 84, WR_W / 2, 1680, { a: wrIn(u, 0.2, 0.4), shadow: true });
  });
  // 7. the year in 9
  S2.push(x => u => {
    wrGrad(x, '#1a0f2e', '#2a0f3d', '#0b0b18');
    wrKicker(x, 'My year in 9', 300, wrIn(u, 0, 0.15));
    const s = 300, gap = 24, x0 = (WR_W - 3 * s - 2 * gap) / 2, y0 = 420;
    for (let i = 0; i < 9; i++) {
      const a = wrIn(u, 0.05 + i * 0.05, 0.2 + i * 0.05), cx = x0 + (i % 3) * (s + gap), cy = y0 + Math.floor(i / 3) * (s + gap), k = 0.7 + 0.3 * a;
      x.save(); x.globalAlpha = a; x.translate(cx + s / 2, cy + s / 2); x.scale(k, k); wrCover(x, pic(i), -s / 2, -s / 2, s, s, 1, 22); x.restore();
    }
    wrText(x, `${year}, you were a good one.`, 64, WR_W / 2, 1520, { a: wrIn(u, 0.55, 0.75), max: 940 });
  });
  return S2;
}

async function wrMake(files) {
  const run = ++WR.run; WR.busy = true; wrActs('busy'); wrUrl('');
  const wait = $('#wrWait'); if (wait) wait.hidden = false;
  let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch (e) { }
  WR.list = null; WR.counted = false;
  try {
    const list = await wrReadAll(files, k => { if (run !== WR.run) return; wrNote(`Reading ${k} of ${files.length}…`); wrBar(0.3 * k / files.length); }, run);
    if (run !== WR.run) return;
    if (list.length < WR_MIN) throw new Error(list.length ? `only ${list.length} of these could be read here. Pick at least ${WR_MIN}` : 'none of these photos could be read here');
    list.forEach((it, i) => it.id = 'w' + i); WR.list = list;
  } catch (e) { wrFail(e, run); try { lock?.release(); } catch (x) { } if (run === WR.run) WR.busy = false; return; }
  await wrFilm(run, lock);
}
function wrFail(e, run) {
  if (run !== WR.run) return; console.error(e);
  const m = String(e.message || e); wrNote('That didn’t work: ' + m.charAt(0).toLowerCase() + m.slice(1) + '. Try other photos.'); wrActs(WR.list ? 'ready' : 'error'); const w = $('#wrWait'); if (w) w.hidden = true;
}
/* the music: one of the app's own tracks, or a song (free library or the person's own) cut on its beat */
const WR_TRACKS = ['dropit', 'bollypop', 'sunset', 'bhangra', 'lofi'];
WR.music = { style: WR_STYLE };
/* where a song is liveliest for the film's length, on a beat: the loudest stretch (most songs open quietly) */
function wrSongStart(ab, len, bpm, phase) {
  const beat = 60 / bpm, sr = ab.sampleRate, a = ab.getChannelData(0), hop = Math.round(sr / 10), n = Math.floor(a.length / hop), e = new Float32Array(n);
  for (let i = 0; i < n; i++) { let s = 0; for (let k = i * hop; k < (i + 1) * hop; k += 8) s += a[k] * a[k]; e[i] = s; }
  const win = Math.round(len * 10); let best = phase, bs = -1;
  for (let t = phase; t + len <= ab.duration - 0.5; t += beat * 4) { const i0 = Math.round(t * 10); let s = 0; for (let i = i0; i < Math.min(n, i0 + win); i++) s += e[i]; if (s > bs) { bs = s; best = t; } }
  return Math.max(0, best);
}
async function wrFilm(run, lock) {
  const imgs = {}; let ac = null; const list = WR.list;
  WR.busy = true; wrActs('busy'); wrUrl(''); const wait0 = $('#wrWait'); if (wait0) wait0.hidden = false;
  try {
    const M = WR.music, bpm = M.buf ? M.bpm : STYLES[M.style]?.bpm || 120;
    const st = wrStats(list), year = wrYear(); WR.st = st;
    // only the photos the film shows are opened at full thumbnail size (memory on phones)
    for (const it of st.best.slice(0, 10)) { try { imgs[it.id] = await decodeImage(it.thumb); } catch (e) { } }
    st.best = st.best.filter(it => imgs[it.id]); if (!st.best.length) throw new Error('these photos couldn’t be opened');
    // a new slide every 6 beats (4 on a slow song, 8 on a fast one), so a slide lasts about 2-3.3 s
    const slides = wrSlides(st, imgs, year), beat = 60 / bpm, slen = beat * (beat * 6 < 2.1 ? 8 : beat * 6 > 3.3 ? 4 : 6), dur = slides.length * slen + 0.4;
    wrNote('Making your Wrapped…'); wrBar(0.32);
    const cv = $('#wrcv'); if (!cv) return; const x = cv.getContext('2d');
    const draw = slides.map(f => f(x));
    const frame = t => { const i = clamp(Math.floor(t / slen), 0, slides.length - 1), u = clamp((t - i * slen) / slen, 0, 1); x.save(); draw[i](u); x.restore(); if (u > 0.92 && i < slides.length - 1) { x.fillStyle = `rgba(255,255,255,${(u - 0.92) / 0.08 * 0.5})`; x.fillRect(0, 0, WR_W, WR_H); } if (markOn()) drawMark(x, WR_W, WR_H, 'tl'); if (WR.snap && u > 0.85 && !WR.snap[i]) WR.snap[i] = cv.toDataURL('image/jpeg', 0.75); }; // WR.snap: tests keep one picture per slide
    frame(0); const w = $('#wrWait'); if (w) w.hidden = true;
    const music = M.buf || await renderMusic(M.style, dur).catch(() => null);
    if (run !== WR.run) return;
    ac = takeAC(); ac.resume().catch(() => { }); const outN = ac.createGain(); let src = null;
    if (music) { src = ac.createBufferSource(); src.buffer = music; src.connect(outN); outN.connect(ac.destination); }
    const rec = await startRec(cv, ac, music ? outN : null, { vbr: 8e6, abr: 160e3 });
    if (src) {
      const t0 = ac.currentTime + 0.02;
      if (M.buf) { // a song: from its liveliest part, faded in and out
        const g = outN.gain; g.setValueAtTime(0.0001, t0); g.linearRampToValueAtTime(1, t0 + 0.25); g.setValueAtTime(1, t0 + dur - 1.4); g.linearRampToValueAtTime(0.0001, t0 + dur);
        src.start(t0, wrSongStart(M.buf, dur, M.bpm, M.phase || 0), dur + 0.2);
      } else src.start(t0);
    }
    let t = 0, last = performance.now();
    await new Promise(res => {
      const step = now => {
        if (run !== WR.run) return res();
        const dt = clamp((now - last) / 1000, 0, 0.1); last = now; // the first frame's time can be a little before 'last'
        if ((ac.state === 'suspended' || ac.state === 'interrupted') && !document.hidden) ac.resume().catch(() => { });
        frame(Math.min(t, dur - 0.01)); rec.frame(); t += dt; wrBar(0.32 + 0.68 * t / dur);
        if (t >= dur) return res(); requestAnimationFrame(step);
      };
      requestAnimationFrame(step);
    });
    let blob; try { blob = await rec.stop(); } finally { try { src?.stop(); } catch (e) { } }
    if (run !== WR.run) return;
    WR.blob = blob; WR.name = `TripEdit-${year}-Wrapped.${/mp4/.test(blob.type) ? 'mp4' : 'webm'}`;
    wrBar(1); wrNote(`Ready · ${Math.round(dur)} seconds · ${st.n} photos · 🎵 ${M.name || STYLES[M.style]?.name || ''}`); wrUrl(URL.createObjectURL(blob)); wrActs('ready');
    try { localStorage.setItem('tripedit:wrapped', String(year)); } catch (e) { }
    if (!WR.counted) { WR.counted = true; buzz('wrapped:made'); } growAfterExport(); remixWarm(); // a new song for the same photos isn't a new Wrapped
  } catch (e) { wrFail(e, run);
  } finally {
    for (const k in imgs) try { imgs[k].close?.(); } catch (e) { }
    if (ac) ac.close().catch(() => { });
    if (run === WR.run) WR.busy = false;
    try { lock?.release(); } catch (e) { }
  }
}
function wrUrl(u) {
  if (WR.url) URL.revokeObjectURL(WR.url); WR.url = u; const st = $('#wrStage'); if (!st) return;
  st.querySelector('video')?.remove(); if (!u) return;
  const v = document.createElement('video'); v.src = u; v.controls = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
  st.appendChild(v); st.classList.add('done');
}
A.wrShare = () => {
  if (!WR.blob) return;
  if (vMobile()) {
    navigator.share({ files: [new File([WR.blob], WR.name, { type: WR.blob.type })], title: `My ${wrYear()} Wrapped` }).then(() => { buzz('wrapped:shared'); growAfterShare(); }, e => { if (e.name !== 'AbortError') { toast('Sharing didn’t work here, so the video was saved.'); saveFile(WR.blob, WR.name); } });
    return;
  }
  saveFile(WR.blob, WR.name); toast('Saved. Send it to your phone and post it to your Story.', 4500);
};
A.wrSave = () => { if (WR.blob) saveFile(WR.blob, WR.name); };
A.wrClose = () => wrClose();
function wrClose(fromBack) {
  if (!WR.open) return; WR.open = false; WR.run++; WR.busy = false; wrUrl(''); WR.blob = null;
  const el = $('#wr'); if (el) { el.hidden = true; el.innerHTML = ''; } document.documentElement.classList.remove('qk-on');
  if (!fromBack && history.state?.wr) history.back();
}
addEventListener('popstate', () => { if (WR.open) wrClose(true); });
Object.assign(window.TripEdit, { wrStats, wrPalette, wrYear, remixUrl, remixFirst, WR }); // handy for testing
