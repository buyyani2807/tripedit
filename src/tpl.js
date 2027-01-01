/* ---------- Trend templates: ready-made reels timed to popular beat formats, festival packs, college packs and photo dumps.
   The list is built in (functions/_lib/templates.js) and refreshed from /api/templates, so new templates and "This week"
   picks reach the app without a release. Music is always TripEdit's own tracks or the creator's own song. ---------- */
V.tplData = mergeTemplates(TEMPLATES_BUILTIN, null);
V.tplTab = 'week';
async function vLoadTemplates() {
  if (V.tplLoaded) return V.tplLoaded; // one fetch per visit; offline, the built-in list is used
  return V.tplLoaded = (async () => {
    try { const r = await Promise.race([fetch('/api/templates'), sleep(3000).then(() => null)]); if (r?.ok) { const j = await r.json(); if (Array.isArray(j?.list) && j.list.length) V.tplData = mergeTemplates({ updated: j.updated, list: j.list.map(cleanTemplate).filter(Boolean), featured: j.featured, hidden: j.hidden }, null); } } catch (e) { }
  })();
}
function vTpl(id = V.opt.tpl) { return id ? V.tplData.list.find(t => t.id === id && !(V.tplData.hidden || []).includes(t.id)) || null : null; }
const tplArr = () => arrangeTemplates(V.tplData, Date.now());
/* {place}, or {place|word} with a word to use when the place isn't known; without one, "to {place}" is left out */
const tplPlace = (s, place) => { s = s.replace(/\{place\|([^}]*)\}/g, (_, w) => place || w); return place ? s.replace(/\{place\}/g, place) : s.replace(/\s*(?:\b(?:from|to|in|at|the)\s*)?\{place\}/gi, ''); };
/* {place}, {year}, {next}, {month} and {n} in template text */
function tplFill(s, lang = 'en') {
  if (!s || !s.includes('{')) return s || '';
  const done = V.clips.filter(c => c.status === 'done'), d = new Date(done.length ? vWhen() : utcToWall(Date.now())); // wall clock kept as UTC (core.js)
  const year = d.getUTCMonth() === 0 && d.getUTCDate() <= 10 ? d.getUTCFullYear() - 1 : d.getUTCFullYear(); // early January is still last year's recap
  const names = V.clips.map(c => c.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ')).join(' ').toLowerCase();
  const place = s.includes('{place') ? V.tripPlace || vPlace(V.trends, [V.opt.hook || '', names].join(' ').toLowerCase())?.n || vMainSpot() : '';
  let out = s.replace(/\{year\}/g, year).replace(/\{next\}/g, year + 1).replace(/\{n\}/g, V.clips.length || '').replace(/\{days\}/g, () => tvDaysText(vDated())).replace(/\{month\}/g, () => { try { return d.toLocaleString(lang === 'hi' ? 'hi-IN' : 'en-IN', { month: 'long', timeZone: 'UTC' }); } catch (e) { return ''; } });
  return tplPlace(out, place).replace(/\s{2,}/g, ' ').trim();
}
const tplName = t => tplFill(I18N.lang !== 'en' && t[I18N.lang]?.name || t.name, I18N.lang);
const tplDesc = t => I18N.lang !== 'en' && t[I18N.lang]?.desc || t.desc || '';
function tplBadge(t) {
  if (t.dump) return 'Carousel';
  const w = t.when && tplWindow(t, Date.now()); if (!w) return '';
  return w[0] <= Date.now() ? 'On now' : w[0] - Date.now() < 21 * 864e5 ? 'Coming up' : new Date(w[0]).toLocaleDateString('en-IN', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

/* choosing a template sets its music, length and hook; anything can still be changed under Fine-tune */
function vUseTpl(id) {
  const t = vTpl(id); if (!t) return false;
  V.opt.tpl = t.id; V.manual = false; V.sel = -1;
  if (t.music && STYLES[t.music] && V.opt.music !== 'own') V.opt.music = t.music;
  if (t.len) V.opt.len = t.len;
  const st = VSTYLE[t.base]; if (st) Object.assign(V.opt, { style: t.base, cap: st.cap, cut: st.cut, punch: st.punch, intro: st.intro }); // how talking clips are cut and captioned
  V.opt.pace = st?.pace || 'normal'; V.opt.hook = tplFill(t.hook); V.tplHook = V.opt.hook; V.opt.hookDur = 2.6;
  vSaveOpt(); return true;
}
A.vTpl = d => { if (!vUseTpl(d.id)) return; vPaintStyles(); vPaintOpts(); if (V.plan) vRebuild(); else if (V.clips.length) vNote('Template set. Tap “Make my reel”.'); vqPicked(); };
A.vTplTab = d => { V.tplTab = d.t; vPaintStyles(); };
/* no template: its words, stickers and hook go; the music and length stay as set and can be changed under Fine-tune */
function vNoTpl() {
  const t = vTpl(); if ((t && (V.opt.hook === V.tplHook || V.opt.hook === tplFill(t.hook))) || V.opt.hook === VSTYLE[V.opt.style]?.hook) V.opt.hook = '';
  V.opt.tpl = ''; V.tplHook = null; V.layers = V.layers.filter(L => !L.tpl); vSaveOpt();
}
A.vTplOff = () => { vNoTpl(); vPaintStyles(); vPaintOpts(); if (V.plan) vRebuild(); else if (V.clips.length) vNote('No template. Tap “Make my reel”.'); vqPicked(); };
const tplNoneCard = () => `<button class="tcard vt tnone" data-act="vTplOff" aria-pressed="${!vTpl()}" title="Just your clips and music"><span class="vtp" aria-hidden="true"><svg viewBox="0 0 24 24" width="34" height="34" fill="none" stroke="currentColor" stroke-width="1.7"><circle cx="12" cy="12" r="9"/><path d="M5.7 5.7l12.6 12.6"/></svg></span><b>No template</b><span class="vtd">Just your clips and music</span></button>`;
/* from the home screen: open Reel Studio with a template picked */
A.tplOpen = async d => { await vLoadTemplates(); vUseTpl(d.id); V.tplTab = 'week'; A.studio(); };

/* after an auto-edit: the template's text and stickers, as normal layers the creator can move, edit or delete */
function vTplLayers(plan) {
  V.layers = V.layers.filter(L => !L.tpl); const t = vTpl(); if (!t || !plan?.total) return;
  if (V.tplHook != null && V.opt.hook === V.tplHook) V.opt.hook = V.tplHook = tplFill(t.hook); // place and date are known now
  const id = () => 'L' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
  tplLayers(t, plan, { fill: tplFill, info: s => vShotInfo(vClip(s.clip)), ts: vDated(), n: V.clips.filter(c => c.status === 'done').length, route: vSpotRoute, push: L => V.layers.push({ id: id(), tpl: 1, ...L, ...(L.ttl && !plan.montage && TTL_TALK[L.ttl] ? { dy: TTL_TALK[L.ttl] } : {}) }) });
}
/* the layers themselves, for a reel or a gallery preview. env: fill(words), info(shot), ts: shot times, n: how many photos, route(), push(layer) */
function tplLayers(t, plan, env) {
  const T = plan.total, tx = t.tx || {}, scene = l => env.push({ kind: 'scene', x: 0.5, y: 0.5, size: 1, rot: 0, anim: 'none', ...l });
  ttlLayers(t, T, plan.beat, plan.off, env.fill, plan.segs.map(s => [s.start, env.info(s).t || 0]), scene); // under the shot words and stickers
  const add = (l, kind) => { const text = env.fill(l.t); if (!text) return; let t0 = l.at < 0 ? T + l.at : l.at || 0; t0 = clamp(t0, 0, Math.max(0, T - 0.3)); const t1 = l.dur ? Math.min(T + 0.01, t0 + l.dur) : T + 0.01; if (t1 - t0 < 0.2) return;
    env.push({ kind, text, t0, t1, x: l.x ?? (kind === 'sticker' ? 0.78 : 0.5), y: l.y ?? (kind === 'sticker' ? 0.3 : 0.4), size: l.size ?? 1, rot: l.rot || 0, anim: l.anim || (kind === 'sticker' ? 'bounce' : 'pop'), style: l.style || 'box', font: l.font || 'sans', color: l.color || '#ffffff' }); };
  // text that belongs to shots in the cut pattern (POV lines, countdowns, "Reality 😅"): one layer per run of shots with the same text
  let run = null;
  for (const s of plan.words || plan.segs) {
    if (s.txt && run && run.t === s.txt && Math.abs(run.end - s.start) < 0.05) { run.end = s.start + s.dur; continue; }
    if (run) add({ ...tx, t: run.t, at: run.at, dur: run.end - run.at }, 'text');
    run = s.txt ? { t: s.txt, at: s.start, end: s.start + s.dur } : null;
  }
  if (run) add({ ...tx, t: run.t, at: run.at, dur: run.end - run.at }, 'text');
  (t.text || []).forEach(l => add(l, 'text')); (t.stk || []).forEach(l => add(l, 'sticker'));
  vTravelLayers(t, plan, env, scene);
}

/* ---------- the template picker in Reel Studio ---------- */
const TPL_TABS = { week: 'This week', travel: 'Travel', fest: 'Festivals', trend: 'Trends', genz: 'Memes & Hinglish', college: 'College', dump: 'Photo dump', styles: 'Creator styles' };
function vPaintStyles() {
  const el = $('#vstyles'); if (!el) return;
  const a = tplArr(), tab = V.tplTab, list = tab === 'week' ? a.week : a.packs[tab] || [], cur = vTpl();
  const card = t => tplCard(t, 'vTpl', V.opt.tpl === t.id);
  const row = vCompact() && !V.tplAll, x = [$('.ttabs', el)?.scrollLeft || 0, el.dataset.tab === tab && $('.tgal', el)?.scrollLeft || 0]; // phone: one row to swipe
  el.dataset.tab = tab; el.classList.toggle('vrow', row); const all = $('#vqAll'); if (all) all.textContent = V.tplAll ? 'Show less' : 'See all';
  el.innerHTML = `<div class="ttabs" role="tablist">${Object.entries(TPL_TABS).map(([k, n]) => `<button role="tab" data-act="vTplTab" data-t="${k}" aria-selected="${tab === k}">${n}</button>`).join('')}</div>
    ${tab !== 'styles' && tplUsesPlace(cur) ? `<label class="tplace small"><span>Where was this trip?</span><input type="text" maxlength="40" data-chg="vTripPlace" value="${esc(V.tripPlace || '')}" placeholder="${esc(tplFill('{place}') || 'Goa, Manali, Dubai…')}"></label>` : ''}
    ${tab === 'styles' ? `<h4 class="tsub">Auto-edit styles</h4><div class="tgrid tgal">${Object.entries(VSTYLE).filter(([, s]) => !s.plain).map(([k, s]) => `<button class="tcard vt" data-act="vStyle" data-s="${k}" aria-pressed="${!cur && V.opt.style === k}">${tpHTML(TP_STYLES['style-' + k])}<b>${s.name}</b><span class="vtd">${s.desc}</span></button>`).join('')}${row ? '' : '</div><h4 class="tsub">Templates for creators</h4><div class="tgrid tgal">'}${a.packs.creator.map(card).join('')}</div>${tpOwn() ? '' : '<p class="small muted">Shown with sample photos. Add yours and the previews use them.</p>'}`
      : `<div class="tgrid tgal">${tplNoneCard()}${list.map(card).join('') || '<p class="small muted">Nothing here right now.</p>'}</div>${tpOwn() ? '' : '<p class="small muted">Shown with sample photos. Add yours and the previews use them.</p>'}${tab === 'week' ? `<p class="small muted">New picks every Monday, plus festival packs as they come up.</p>` : ''}`}
    ${cur ? `<div class="tnow small"><span><span>Template:</span> <b data-noi18n>${esc(tplName(cur))}</b><br><span class="muted">${cur.dump ? 'Every photo once, cut on the beat. ' : 'Cuts land on the beat. '}</span><span class="muted">Change anything under Fine-tune.</span></span><button class="btn sm ghost" data-act="vTplOff">No template</button></div>
      ${tplUsesShots(cur) ? '<p class="small muted">Days, times and places come from your photos. If a photo has no date or location saved, that part is left out.</p>' : ''}
      ${V.clips.some(c => c.role === 'talk') ? '<p class="small muted vtalk">You have talking clips, so the reel keeps your speech and jump cuts and takes this template’s look and text. Mark clips as B-roll for the full beat pattern.</p>' : ''}` : ''}`;
  if (vCompact()) { $('.ttabs', el).scrollLeft = x[0]; if (row) { const g = $('.tgal', el), on = $('.tcard[aria-pressed=true]', g); g.scrollLeft = x[1]; if (on && (on.offsetLeft < g.scrollLeft || on.offsetLeft + on.offsetWidth > g.scrollLeft + g.clientWidth)) g.scrollLeft = on.offsetLeft - 12; } }
  tpMount();
}
document.addEventListener('te-lang', () => { if ($('#vstyles')) vPaintStyles(); if ($('#tplHome')) tplHomeFill(); });

/* home screen: this week's templates in one swipeable row */
function tplHomeHTML() { return `<section class="band" style="padding-top:0"><div class="wrap"><div class="tplhome-h"><h2>Trending templates this week</h2><button class="btn sm ghost" data-act="studio">See all</button></div><div id="tplHome" class="tplrow"></div></div></section>`; }
function tplHomeFill() {
  qBannerFill(); const el = $('#tplHome'); if (!el) return;
  el.innerHTML = tplArr().week.map(t => tplCard(t, 'tplOpen')).join(''); tpMount();
}
async function tplHome() { tplHomeFill(); await vLoadTemplates(); tplHomeFill(); }

/* ---------- photo dump carousel: the same photos as 4:5 slides (Instagram allows up to 20), best photo first ---------- */
const CAROUSEL_MAX = 20;
async function tplFrame(c) {
  if (c.kind === 'photo') return c.still;
  const v = document.createElement('video'); v.muted = true; v.playsInline = true; v.preload = 'auto'; v.src = c.url;
  try { await once(v, 'loadeddata', 15000); v.currentTime = c.wins?.[0]?.t ?? Math.min(1, c.dur / 2); await once(v, 'seeked', 8000); const k = Math.min(1, 2200 / Math.max(v.videoWidth, v.videoHeight)), cv = canvasOf(v.videoWidth * k, v.videoHeight * k); cv.getContext('2d').drawImage(v, 0, 0, cv.width, cv.height); return cv; }
  finally { v.removeAttribute('src'); v.load(); }
}
async function tplSlide(c, look, mark) {
  const W = 1080, H = 1350, cv = canvasOf(W, H), x = cv.getContext('2d'), [src, f] = gradeFor(await tplFrame(c), (VFILT[look] || VFILT.none)[1]), q = cropRect(srcW(src), srcH(src), W / H, { fx: 0.5, fy: 0.45 }), lk = VFILT[look] || VFILT.none;
  if ('filter' in x) x.filter = f; x.drawImage(src, q.x, q.y, q.w, q.h, 0, 0, W, H); x.filter = 'none';
  if (lk[2]) { x.globalCompositeOperation = lk[2][1]; x.globalAlpha = lk[2][2]; x.fillStyle = lk[2][0]; x.fillRect(0, 0, W, H); x.globalCompositeOperation = 'source-over'; x.globalAlpha = 1; }
  if (mark) drawMark(x, W, H);
  return toBlob(cv, 'image/jpeg', 0.9);
}
/* cover pick: sharp, well exposed, colourful */
function tplScore(c) {
  if (c.cover != null) return c.cover; const src = c.kind === 'photo' ? c.still : null; if (!src) return c.cover = (c.wins?.[0]?.score ?? 0) - 0.3;
  const w = 96, h = Math.max(8, Math.round(96 * srcH(src) / srcW(src))), cv = canvasOf(w, h), x = cv.getContext('2d', { willReadFrequently: true }); x.drawImage(src, 0, 0, w, h);
  const d = x.getImageData(0, 0, w, h).data, g = new Float32Array(w * h); let mean = 0, sat = 0;
  for (let i = 0; i < g.length; i++) { const r = d[i * 4], gg = d[i * 4 + 1], b = d[i * 4 + 2]; g[i] = 0.299 * r + 0.587 * gg + 0.114 * b; mean += g[i]; sat += Math.max(r, gg, b) - Math.min(r, gg, b); }
  mean /= g.length; sat /= g.length * 255; let lap = 0; for (let y = 1; y < h - 1; y++) for (let xx = 1; xx < w - 1; xx++) { const i = y * w + xx, L = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; lap += L * L; }
  return c.cover = 0.5 * Math.min(1, Math.sqrt(lap / ((w - 2) * (h - 2))) / 40) + 0.3 * (1 - Math.abs(mean - 125) / 125) + 0.2 * Math.min(1, sat * 3);
}
function tplCarouselItems() {
  const ids = [...new Set((V.plan?.segs || []).map(s => s.clip).filter(Boolean))], items = ids.map(vClip).filter(c => c && c.status === 'done');
  const best = [...items].sort((a, b) => tplScore(b) - tplScore(a))[0];
  return best ? [best, ...items.filter(c => c !== best)].slice(0, CAROUSEL_MAX) : [];
}
function tplCarouselCard() {
  const t = vTpl(); if (!t?.dump || !V.plan?.shots.length) return '';
  const n = tplCarouselItems().length, extra = new Set(V.plan.segs.map(s => s.clip)).size - n;
  return `<div class="card vexp"><h3>Photo dump carousel</h3><p class="small muted"><span>${n} slides, 4:5, best photo first.</span> ${extra > 0 ? `<span>Instagram takes up to ${CAROUSEL_MAX}, so the last ${extra} are left out.</span> ` : ''}<span>Post it as a carousel, then share the reel too.</span></p>
    <div class="row"><button class="btn teal" data-act="vCarousel" id="vCarBtn">${vMobile() ? 'Post carousel' : 'Save carousel'}</button></div></div>`;
}
A.vCarousel = async () => {
  const t = vTpl(), items = tplCarouselItems(), btn = $('#vCarBtn'); if (!t || !items.length) return;
  btn.disabled = true; const mk = markOn();
  try {
    const files = []; for (let i = 0; i < items.length; i++) { vNote(`Making slide ${i + 1} of ${items.length}…`); files.push({ blob: await tplSlide(items[i], t.look, mk && i === items.length - 1), name: `${slug(tplFill(t.hook) || t.name)}-${String(i + 1).padStart(2, '0')}.jpg` }); }
    const text = vPostCopy(V.plan, V.cap, 'instagram'); try { await navigator.clipboard.writeText(text); } catch (e) { }
    vNote(''); growAfterExport();
    if (vMobile()) {
      toast('Pick Instagram, then Feed: the photos arrive as one carousel. Caption copied.', 6000);
      try { await navigator.share({ files: files.map(f => new File([f.blob], f.name, { type: 'image/jpeg' })) }); growAfterShare(); } catch (e) { if (e.name !== 'AbortError') { toast('Sharing didn’t work here, so the slides were saved.'); await saveFile(await makeZip(files), `${slug(t.name)}-carousel.zip`); } }
    } else { await saveFile(await makeZip(files), `${slug(tplFill(t.name))}-carousel.zip`); toast(`Saved ${files.length} slides and copied the caption. Send them to your phone and post them as one Instagram carousel.`, 6000); }
  } catch (e) { toast('Carousel failed: ' + e.message); console.error(e); }
  finally { btn.disabled = false; }
};
Object.assign(window.TripEdit, { vTpl, vUseTpl, tplFill, tplLayers, arrangeTemplates, tplSlide, tplCarouselItems, vTplLayers }); // handy for testing
