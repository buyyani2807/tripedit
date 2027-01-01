/* ---------- One-tap trend reel: pick photos or clips, get a reel in this week's trend template, share it. No settings.
   It drives the Reel Studio engine (V state, vAnalyze, vPlan, vRecordReel) with the week's top template, every clip as
   B-roll (so the beat pattern applies) and no captions (nothing to download). "Edit in Studio" opens the same reel
   with every control. Everything runs on the device. ---------- */
const Q = { open: false, busy: false, list: [], ti: 0, url: '', run: 0, prev: null, force: null, fromLink: null, none: false, wantNone: false }; // force/fromLink: a remix link (wrapped.js)
const QMAX = 60; // more than this many picks only slows the first reel down; a 15-second reel uses far fewer

/* this week's templates that suit what was picked, best first: picks featured from /admin, then this week's trend formats
   (they suit any photos), then festival and college packs (a "Shaadi season" reel from beach photos would look odd as the
   one-tap default; it is one "Try another trend" away). No photo dumps (they need the carousel step); countdowns only with enough shots. */
function qTemplates(n = V.clips.filter(c => c.status !== 'error').length) {
  const a = tplArr(), feat = new Set(V.tplData.featured || []);
  const ok = t => t && !t.dump && !(t.once && n < (t.seq?.length || 0));
  const rank = t => feat.has(t.id) ? 0 : t.pack === 'trend' ? 1 : t.pack === 'travel' ? 2 : 3;
  const week = a.week.filter(ok).map((t, i) => ({ t, i })).sort((x, y) => rank(x.t) - rank(y.t) || x.i - y.i).map(x => x.t);
  return week.length ? week : a.packs.trend.filter(ok);
}
const qTop = () => qTemplates(99)[0] || null;

/* home banner: this week's top trend, one button */
function qBannerHTML() {
  return `<section class="band qkband"><div class="wrap"><div class="qkcard">
    <div class="qk-vis" aria-hidden="true"><span class="qk-ph p1"></span><span class="qk-ph p2"></span><span class="qk-ph p3"><i class="qk-play"></i><b class="qk-beat"><i></i><i></i><i></i><i></i></b></span></div>
    <div class="qk-tx"><p class="kicker"><span class="qk-new">New</span>1 tap · no settings</p><h2>Pick photos. <span class="grad-t">Get this week’s trend reel.</span></h2>
    <p class="muted small" id="qkTrend">${qTrendLine()}</p></div>
    <div class="qk-gos"><button class="btn primary big qk-go" data-act="quick">${ico('studio', 20)} 1-tap trend reel</button><button class="btn ghost qk-go" data-act="quick" data-none="1">1-tap reel, no template</button></div>
  </div></div></section>`;
}
function qTrendLine() { const t = qTop(); return t ? `<span>Trending now:</span> <b data-noi18n>${esc(t.emoji)} ${esc(tplName(t))}</b>. <span>Ready in seconds.</span>` : 'Ready in seconds.'; }
function qBannerFill() { const el = $('#qkTrend'); if (el) el.innerHTML = qTrendLine(); }

/* the tap opens the photo picker straight away (browsers only allow that from a tap) */
A.quick = d => {
  Q.wantNone = !!d?.none; // a reel without a template; kept aside until files are picked
  let inp = $('#qkpick');
  if (!inp) {
    inp = document.createElement('input'); inp.type = 'file'; inp.id = 'qkpick'; inp.multiple = true; inp.hidden = true; inp.accept = MEDIA_ACCEPT;
    inp.onchange = e => { const f = [...e.target.files].filter(isMediaFile); e.target.value = ''; if (f.length) qStart(f); };
    document.body.appendChild(inp);
  }
  inp.click();
};

async function qStart(files) {
  if (V.busy || Q.busy) return toast('A reel is still being made. Try again in a moment.');
  if (V.player) { V.player.stop(); V.player = null; }
  if (files.length > QMAX) { toast(`Using your first ${QMAX} picks. A 15-second reel only needs a few.`, 4000); files = files.slice(0, QMAX); }
  Q.none = Q.wantNone; A.vClear(); await vAddFiles(files); V.clips.forEach(c => c.role = 'broll'); // talking clips keep their picture and lose the speech cuts: the beat pattern is the point here
  vLoadTrends(); vLoadTemplates(); Q.ti = 0; Q.list = [];
  if (Q.fromLink) buzz('remix:start', Q.fromLink); // picked photos from a friend's remix link (wrapped.js)
  qOpen(); qMake(true);
}

function qOpen() {
  Q.open = true; let el = $('#qk');
  if (!el) { el = document.createElement('div'); el.id = 'qk'; el.className = 'qk'; el.setAttribute('role', 'dialog'); el.setAttribute('aria-modal', 'true'); el.setAttribute('aria-label', 'One-tap trend reel'); document.body.appendChild(el); }
  const dpr = Math.min(2, devicePixelRatio || 1), w = Math.round(270 * dpr);
  el.innerHTML = `<div class="qk-in">
    <div class="qk-top"><span class="qk-badge" id="qkBadge"></span><button class="qk-x" data-act="qClose" aria-label="Close">✕</button></div>
    <div class="qk-stage" id="qkStage"><canvas id="qkcv" width="${w}" height="${Math.round(w * 16 / 9)}"></canvas><div class="qk-wait" id="qkWait"><span class="qk-spin" aria-hidden="true"></span></div></div>
    <div class="qk-name" id="qkName"></div>
    <div class="qk-bar" aria-hidden="true"><i id="qkBar"></i></div>
    <p class="small muted qk-note" id="qkNote" role="status" aria-live="polite">Getting your photos ready…</p>
    <div class="qk-act" id="qkAct"></div></div>`;
  el.hidden = false; document.documentElement.classList.add('qk-on');
  if (!history.state?.qk) history.pushState({ ...(history.state || {}), qk: 1 }, '', location.href); // phone Back closes this rather than leaving the page
}
const qNote = m => { const n = $('#qkNote'); if (n) n.textContent = m; };
const qBar = f => { const b = $('#qkBar'); if (b) b.style.width = Math.round(clamp(f, 0, 1) * 100) + '%'; };
function qName(t) { const el = $('#qkName'); if (el) el.innerHTML = t ? `<i aria-hidden="true">${esc(t.emoji)}</i><span><b data-noi18n>${esc(tplName(t))}</b><span class="small muted" data-noi18n>${esc(tplDesc(t))}</span></span>` : ''; }
function qActs(state) {
  const el = $('#qkAct'); if (!el) return;
  const next = Q.list.length > 1 ? Q.list[(Q.ti + 1) % Q.list.length] : null;
  el.innerHTML = state === 'ready' ? `<button class="btn primary big qk-share" data-act="qShare">${ico('send', 20)} ${vMobile() ? 'Share' : 'Save video'}</button>
      <div class="row">${vMobile() ? '<button class="btn sm" data-act="qSave">Save video</button>' : ''}${Q.none ? '<button class="btn sm" data-act="qNext">🔥 <span>Use a trend template</span></button>' : '<button class="btn sm" data-act="qNone">No template</button>'}${next && !Q.none ? `<button class="btn sm" data-act="qNext">${esc(next.emoji)} <span>Try another trend</span></button>` : ''}<button class="btn sm ghost" data-act="qStudio">Edit in Studio</button><button class="btn sm" data-act="qAgain">${ico('plus', 16)} New reel</button></div>
      ${Q.none ? '' : remixRowHTML(Q.list[Q.ti], 'qk-rmx')}
      <p class="small muted">${vMobile() ? 'Pick Instagram, WhatsApp or Snapchat. The caption and hashtags are copied, so just paste.' : 'Send it to your phone to post. The caption and hashtags are copied.'}</p>`
    : state === 'error' ? `<div class="row"><button class="btn primary" data-act="quick"${Q.none ? ' data-none="1"' : ''}>Pick again</button><button class="btn sm ghost" data-act="qStudio">Open Studio</button></div>`
      : `<button class="btn sm ghost" data-act="qClose">Cancel</button>`;
}

/* analyse (first time), plan with the template, record. The recording plays on the screen as it is made. */
async function qMake(first) {
  const run = ++Q.run; Q.busy = true; V.busy = true; qActs('busy'); qUrl('');
  const stage = $('#qkStage'); stage?.classList.remove('done'); const wait = $('#qkWait'); if (wait) wait.hidden = false;
  const lock = keepAwake();
  try {
    if (first) {
      let k = 0; // several at a time (vAnalyzeMany): fewer videos at once on a phone, to stay gentle on its memory
      await vAnalyzeMany(V.clips, () => { k++; if (run !== Q.run) return; qNote(`Looking at ${k} of ${V.clips.length}…`); qBar(0.25 * k / V.clips.length); });
      if (run !== Q.run) return;
      if (!V.clips.some(c => c.status === 'done')) throw new Error(V.clips[0]?.error || 'None of these could be read here');
      await Promise.race([vLoadTemplates(), sleep(2500)]);
      Q.list = remixFirst(qTemplates(), V.clips.filter(c => c.status === 'done').length); Q.ti = 0; // a remix link's template first (wrapped.js)
      if (!Q.list.length && !Q.none) throw new Error('No trend templates are available right now');
    }
    const t = Q.none ? null : Q.list[Q.ti]; qName(t); { const b = $('#qkBadge'); if (b) b.textContent = t ? '🔥 This week’s trend' : 'Your reel · no template'; }
    if (t) vUseTpl(t.id); // also remembered in Studio
    else { vNoTpl(); if (vIsPlain()) Object.assign(V.opt, { style: 'travel' }, pickStyle('travel')); V.opt.hook = ''; if (V.opt.music !== 'own' && !STYLES[V.opt.music]) V.opt.music = 'sunny'; if (V.opt.len < 15) V.opt.len = 30; } // just the clips, cut to the music
    if (!Q.prev) Q.prev = { cap: V.opt.cap, preset: V.opt.preset };
    V.opt.cap = 'off'; V.opt.preset = 'reels'; V.opt.expMus = 'full';
    if (!first) V.opt.seed++;
    V.opt.edit = null; V.opt.avoid = null; V.cuts = []; V.manual = false; V.hist = []; V.sel = -1;
    V.plan = vPlan(); vTplLayers(V.plan); vStoryLayers(V.plan); V.cap = vCaptionTrack(V.plan); V.out = null; vCutsSync();
    if (!V.plan.shots.length) throw new Error('Nothing usable in these picks');
    qNote('Making your reel…'); qBar(0.3);
    const cv = $('#qkcv'), shown = { on: false };
    const o = await vRecordReel({ mirror: cv, note: m => run === Q.run && qNote(m.startsWith('Exporting') ? 'Making your reel… it plays here while it’s saved.' : m), onTick: f => { if (run !== Q.run) return; if (!shown.on) { shown.on = true; const w = $('#qkWait'); if (w) w.hidden = true; } qBar(0.3 + 0.7 * f); } });
    if (run !== Q.run) return;
    qBar(1); qNote(`Ready · ${Math.round(V.plan.total)} seconds · ${(o.blob.size / 1e6).toFixed(1)} MB${vReelOut(V.clips.filter(c => c.status === 'done')).length ? '. Left out a finished TripEdit reel, to keep this one a real video' : ''}`);
    qUrl(URL.createObjectURL(o.blob)); qActs('ready'); growAfterExport(); remixWarm();
    if (Q.fromLink) { buzz('remix:done', Q.fromLink); Q.fromLink = null; }
  } catch (e) {
    if (run !== Q.run) return; console.error(e);
    qNote('That didn’t work: ' + (e.message || e) + '. Try fewer or different photos.'); qActs('error'); const w = $('#qkWait'); if (w) w.hidden = true;
  } finally {
    if (run === Q.run) { Q.busy = false; V.busy = false; }
    try { lock?.release(); } catch (e) { }
  }
}
/* the finished file, playable with sound */
function qUrl(u) {
  if (Q.url) URL.revokeObjectURL(Q.url); Q.url = u; const st = $('#qkStage'); if (!st) return;
  st.querySelector('video')?.remove(); if (!u) return;
  const v = document.createElement('video'); v.src = u; v.controls = true; v.loop = true; v.playsInline = true; v.setAttribute('playsinline', ''); v.preload = 'auto';
  st.appendChild(v); st.classList.add('done');
}

A.qShare = () => {
  const o = V.out; if (!o) return;
  navigator.clipboard?.writeText(o.post).catch(() => { });
  if (vMobile()) {
    toast('Caption copied: paste it after you pick the app.', 4000);
    navigator.share({ files: [new File([o.blob], o.name, { type: o.blob.type })], title: V.opt.hook || 'My reel' }).then(growAfterShare, e => { if (e.name !== 'AbortError') { toast('Sharing didn’t work here, so the video was saved.'); saveFile(o.blob, o.name); } });
    return;
  }
  saveFile(o.blob, o.name); toast('Video saved and caption copied. Send it to your phone to post.', 4500);
};
A.qSave = () => { if (V.out) saveFile(V.out.blob, V.out.name); };
A.qAgain = () => { if (Q.busy) return; A.quick({ none: Q.none }); }; // pick other photos; the new reel replaces this one only once they are picked
A.qNone = () => { if (Q.busy) return; Q.none = true; qMake(false); };
A.qNext = () => { if (Q.busy) return; if (Q.none && Q.list.length) { Q.none = false; return qMake(false); } if (Q.list.length < 2) return; Q.ti = (Q.ti + 1) % Q.list.length; qMake(false); };
A.qStudio = () => { const had = !!V.plan; qClose(true); A.studio(); if (had) { vPaintRight(); if (V.out) vPaintOut(); } };
A.qClose = () => qClose();
function qClose(fromBack) {
  if (!Q.open) return; Q.open = false; Q.run++; Q.fromLink = null; Q.force = null;
  if (V.player) { V.player.stop(); V.player = null; }
  Q.busy = false; V.busy = false; qUrl('');
  if (Q.prev) { V.opt.cap = Q.prev.cap; V.opt.preset = Q.prev.preset; Q.prev = null; }
  const el = $('#qk'); if (el) { el.hidden = true; el.innerHTML = ''; } document.documentElement.classList.remove('qk-on');
  if (!fromBack && history.state?.qk) history.back();
}
addEventListener('popstate', () => { if (Q.open) qClose(true); });
Object.assign(window.TripEdit, { qTemplates, qStart, Q }); // handy for testing
