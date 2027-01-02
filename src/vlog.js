/* ---------- Reel Studio: raw vlog clips -> a post-ready reel (jump cuts, smart B-roll, captions, beat-synced music). All on the device. ---------- */
const V = { layers: [], audio: [], abuf: new Map(), pipSrc: new Map(), clips: [], plan: null, mix: null, mixKey: '', busy: false, out: null, player: null, words: new Map(), subs: new Map(), edits: {}, music: null, asr: null };

/* creator templates: each one is a starting set of choices the creator can still change */
const VSTYLE = {
  vlog: { name: 'Day-in-my-life vlog', desc: 'Jump cuts, B-roll cutaways, pop captions', pace: 'normal', cap: 'pop', music: 'sunny', look: 'natural', cut: true, punch: true, intro: true, hook: 'A day in my life ✨' },
  talk: { name: 'Talking / gyaan', desc: 'Tight cuts, bold one-word captions', pace: 'fast', cap: 'bold', music: 'gentle', look: 'natural', cut: false, punch: true, intro: false, hook: 'Watch this before you…' },
  travel: { name: 'Travel reel', desc: 'Beat-synced montage, voice if any', pace: 'normal', cap: 'clean', music: 'adventure', look: 'vivid', cut: true, punch: false, intro: true, hook: 'Travel diary ✈️', montage: [2, 2, 1, 1, 2, 4] },
  food: { name: 'Food / review', desc: 'Warm look, close-up cutaways', pace: 'normal', cap: 'pop', music: 'desi', look: 'warm', cut: true, punch: true, intro: true, hook: 'Is it worth the hype? 😋' },
  cine: { name: 'Cinematic montage', desc: 'Slow 4-beat cuts, no captions', pace: 'relaxed', cap: 'off', music: 'gentle', look: 'cine', cut: true, punch: false, intro: false, hook: '', montage: [4, 4, 2, 4, 8] },
  plain: { name: 'Plain edit · full video', desc: 'Keeps every second and the original sound. No auto cuts, music or captions', pace: 'normal', cap: 'off', music: 'none', look: 'none', cut: false, punch: false, intro: false, hook: '', plain: true },
};
/* plain edit: the clips as they are, whole and in order, for trimming, splitting and adding things by hand (not a reel) */
const vIsPlain = () => !!VSTYLE[V.opt.style]?.plain;
const VPLAIN_PHOTO = 3; // seconds a photo stays on screen in a plain edit
const VPACE = { relaxed: { gap: 0.6, pre: 0.18, post: 0.25, name: 'Relaxed' }, normal: { gap: 0.38, pre: 0.1, post: 0.16, name: 'Natural' }, fast: { gap: 0.22, pre: 0.06, post: 0.1, name: 'Fast' } };
/* per-clip filters, transitions, effects and zoom moves (Reel Studio timeline) */
const VFILT = { auto: ['Reel look', ''], natural: ['Natural', 'contrast(1.05) saturate(1.08)'], vivid: ['Vivid', 'saturate(1.4) contrast(1.12)'], warm: ['Warm desi', 'sepia(.12) saturate(1.22) contrast(1.06) brightness(1.03)'], golden: ['Golden hour', 'sepia(.28) saturate(1.3) brightness(1.05) hue-rotate(-8deg)'], cool: ['Cool', 'saturate(1.1) hue-rotate(12deg) brightness(1.02)'], teal: ['Teal & orange', 'contrast(1.15) saturate(1.25) hue-rotate(-6deg) sepia(.08)'], pastel: ['Pastel', 'saturate(.75) brightness(1.1) contrast(.9)'], fade: ['Faded film', 'contrast(.85) brightness(1.08) saturate(.8) sepia(.1)'], retro: ['Retro 90s', 'sepia(.35) contrast(1.1) saturate(1.3) hue-rotate(-12deg)'], dreamy: ['Dreamy', 'brightness(1.08) saturate(1.15) contrast(.92) blur(.4px)'], cine: ['Cinematic', 'contrast(1.12) saturate(.82) brightness(.96)'], noir: ['Noir', 'grayscale(1) contrast(1.45) brightness(.92)'], mono: ['Black & white', 'grayscale(1) contrast(1.15)'],
  gold: ['Gold film', 'sepia(.22) saturate(1.25) contrast(1.04) brightness(1.04)', ['#ffb347', 'soft-light', 0.28]], green: ['Green film', 'saturate(.9) contrast(1.05) brightness(1.02)', ['#3fa88a', 'soft-light', 0.3]], instant: ['Instant', 'contrast(.86) brightness(1.08) saturate(.92) sepia(.12)', ['#2fa5b8', 'soft-light', 0.22]], y2k: ['Y2K digicam', 'contrast(1.22) saturate(1.2) brightness(1.06) hue-rotate(6deg)', ['#7fb2ff', 'soft-light', 0.22]],
  moody: ['Moody', 'saturate(.7) contrast(1.15) brightness(.88)', ['#1f4e5f', 'soft-light', 0.35]], sunset: ['Sunset', 'saturate(1.25) contrast(1.05) brightness(1.03)', ['#ff5e62', 'soft-light', 0.3]], bolly: ['Bollywood', 'saturate(1.5) contrast(1.14) brightness(1.04)', ['#ff9f1c', 'soft-light', 0.18]], neon: ['Neon night', 'saturate(1.45) contrast(1.2) brightness(.95)', ['#b14cff', 'soft-light', 0.32]],
  none: ['Original', 'none'] };
const VTR = { none: 'Cut', fade: 'Fade', dip: 'Dip to black', flash: 'Flash', slide: 'Slide', zoom: 'Zoom', whip: 'Whip', swipeup: 'Swipe up', swipedown: 'Swipe down', zoomblur: 'Zoom blur', spin: 'Spin', glitch: 'Glitch' };
/* motion-blurred transitions (Whip, Swipe up/down, Zoom blur), drawn as stacked copies so they also blur on iPhone, where canvas
   filters don't work. drawAt(dx, dy, scale, which) draws the old (which 0) or new (which 1) shot moved or scaled. p = 0..1 */
function vBlurTr(tr, p, W, H, drawAt, ctx) {
  const e = p < 0.5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2, amt = Math.sin(p * Math.PI);
  if (tr === 'swipeup' || tr === 'swipedown') {
    const d = tr === 'swipeup' ? -1 : 1, L = amt * H * 0.13, n = L > 3 ? 10 : 1;
    for (let k = 0; k < n; k++) { const u = n > 1 ? (k / (n - 1) - 0.5) * L : 0; ctx.globalAlpha = 1 / (k + 1); drawAt(0, d * e * H + u, 1, 0); drawAt(0, d * (e - 1) * H + u, 1, 1); }
  } else if (tr === 'whip') { // the two shots side by side, edge to edge, so no black shows between them
    const L = amt * W * 0.22, n = L > 3 ? 12 : 1;
    for (let k = 0; k < n; k++) { const x = -e * W + (n > 1 ? (k / (n - 1) - 0.5) * L : 0); ctx.globalAlpha = 1 / (k + 1); drawAt(clamp(x, -W, 0), 0, 1, 0); drawAt(clamp(x, -W, 0) + W, 0, 1, 1); }
  } else { // zoomblur: the old shot rushes in, the new one lands from the same rush, a soft flash at the swap
    const first = p < 0.5, q = first ? p * 2 : (1 - p) * 2, s = 1 + 0.55 * q * q, b = 0.18 * q, n = b > 0.01 ? 7 : 1;
    for (let k = 0; k < n; k++) { ctx.globalAlpha = 1 / (k + 1); drawAt(0, 0, s * (1 + b * k / Math.max(1, n - 1)), first ? 0 : 1); }
    const f = Math.max(0, 1 - Math.abs(p - 0.5) * 6) * 0.55; if (f > 0) { ctx.globalAlpha = f; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H); }
  }
  ctx.globalAlpha = 1;
}
const VFX = { none: 'None', glitch: 'Glitch', vhs: 'Retro VHS', leak: 'Light leak', grain: 'Film grain', vignette: 'Vignette', shake: 'Shake', pulse: 'Beat pulse', rgb: 'RGB split', bw: 'Colour pop', dust: 'Dust & scratches', date: 'Date stamp', glow: 'Dreamy glow', prism: 'Prism', strobe: 'Beat strobe' };
/* text and sticker layers drawn over the reel */
const VTA = { pop: 'Pop', fade: 'Fade', slide: 'Slide up', type: 'Typewriter', bounce: 'Bounce', wave: 'Wave', zoom: 'Zoom', neon: 'Flicker', none: 'Still' };
const VTS = { shadow: 'Clean', box: 'Box', outline: 'Outline', neon: 'Neon', grad: 'Gradient', tag: 'Tag', meme: 'Meme', chat: 'Chat bubble' };
const MEME_FONT = 'Impact,"Anton","Haettenschweiler","Arial Narrow Bold","Arial Black","Indic",sans-serif';
const VTF = { sans: ['Sans', VFONT_STACK()], serif: ['Serif', 'Georgia,"Times New Roman","Indic",serif'], round: ['Rounded', 'ui-rounded,"SF Pro Rounded","Arial Rounded MT Bold","Indic",system-ui,sans-serif'], mono: ['Mono', 'ui-monospace,Menlo,Consolas,"Indic",monospace'], hand: ['Hand', '"Segoe Print","Bradley Hand","Comic Sans MS","Indic",cursive'] };
function VFONT_STACK() { return FONT_DISPLAY; }
const VTC = ['#ffffff', '#ffe14d', '#ff4f7b', '#2fe0c2', '#7ab8ff', '#b07cff', '#ff9a3c', '#111111'];
const VSTK = { React: ['😂', '😍', '🔥', '💯', '👀', '🙏', '❤️', '✨', '🎉', '👏', '🤯', '😋'], Travel: ['✈️', '🏖️', '🏔️', '🌴', '📍', '🗺️', '🚗', '🛺', '🚂', '🏕️', '🌅', '📸'], Food: ['🍛', '🍜', '☕', '🥭', '🌶️', '🍕', '🍦', '🥘', '🫖', '🍩'], India: ['🇮🇳', '🪔', '🛕', '🪁', '🏏', '🎆', '🌺', '🕌'], Arrows: ['👇', '👉', '⬇️', '➡️', '⭐', '❗', '✅', '❌'] };
const VBADGE = ['NEW', 'MUST TRY', 'WAIT FOR IT…', 'PART 2', 'FOLLOW FOR MORE', 'SAVE THIS', 'LINK IN BIO', '₹ PRICE'];
const VBG = { fill: 'Fill (crop)', blur: 'Blur', black: 'Black', white: 'White', grad: 'Gradient' };
const VKF = { none: 'None', in: 'Zoom in', out: 'Zoom out', left: 'Pan left', right: 'Pan right', up: 'Pan up', punch: 'Punch in' };
const VLOOK = { natural: ['Natural', 'contrast(1.05) saturate(1.08)'], warm: ['Warm desi', 'sepia(.12) saturate(1.22) contrast(1.06) brightness(1.03)'], vivid: ['Vivid', 'saturate(1.35) contrast(1.1)'], cine: ['Cinematic', 'contrast(1.12) saturate(.82) brightness(.96)'], mono: ['Black & white', 'grayscale(1) contrast(1.15)'], none: ['Original', 'none'] };
const VPRESET = {
  reels: { name: 'Instagram Reels', w: 1080, h: 1920, max: 180, tags: ['#reels', '#reelsinstagram', '#instareels'] },
  shorts: { name: 'YouTube Shorts', w: 1080, h: 1920, max: 180, tags: ['#shorts', '#youtubeshorts'] },
  status: { name: 'WhatsApp Status', w: 1080, h: 1920, max: 60, tags: [] },
  feed: { name: 'Instagram post (4:5)', w: 1080, h: 1350, max: 90, tags: ['#instagood'] },
  square: { name: 'Square post (1:1)', w: 1080, h: 1080, max: 90, tags: ['#instagood'] },
  youtube: { name: 'YouTube video (16:9)', w: 1920, h: 1080, max: 0, tags: ['#vlog'] },
  tall34: { name: 'Tall (3:4)', w: 1080, h: 1440, max: 0, tags: [] },
  tall23: { name: 'Tall (2:3)', w: 1080, h: 1620, max: 0, tags: [] },
  wide43: { name: 'Classic (4:3)', w: 1440, h: 1080, max: 0, tags: [] },
  wide21: { name: 'Cinema (21:9)', w: 1920, h: 824, max: 0, tags: [] },
  orig: { name: 'Original shape', get w() { return vOrigSize()[0]; }, get h() { return vOrigSize()[1]; }, max: 0, tags: [] },
};
const VSHAPES = { orig: 'Original', reels: '9:16', feed: '4:5', tall34: '3:4', tall23: '2:3', square: '1:1', youtube: '16:9', wide43: '4:3', wide21: '21:9' };
/* the first video's own shape, as large as fits 1080p, in even numbers (the video encoder needs them) */
function vOrigSize() {
  const id = V.plan?.segs?.[0]?.clip, c = V.clips.find(c => c.id === id && c.w) || V.clips.find(c => c.w && c.h); if (!c) return [1080, 1920];
  const r = clamp(c.w / c.h, 0.4, 2.5), k = Math.min(1080 / Math.min(r, 1), 1920 / Math.max(r, 1)); return [r * k, k].map(x => Math.round(x / 2) * 2);
}
/* Whisper speaks these; "hinglish" is Hindi speech written in Roman letters */
const VLANG = { hinglish: ['Hinglish (Roman letters)', 'hi'], hi: ['हिन्दी Hindi', 'hi'], en: ['English', 'en'], ta: ['தமிழ் Tamil', 'ta'], te: ['తెలుగు Telugu', 'te'], bn: ['বাংলা Bengali', 'bn'], mr: ['मराठी Marathi', 'mr'], gu: ['ગુજરાતી Gujarati', 'gu'], kn: ['ಕನ್ನಡ Kannada', 'kn'], ml: ['മലയാളം Malayalam', 'ml'], pa: ['ਪੰਜਾਬੀ Punjabi', 'pa'], ur: ['اردو Urdu', 'ur'] };
const VCAP = { pop: 'Pop (word by word)', bold: 'Bold (one word)', clean: 'Clean (sentence)', off: 'No captions' };
const vDefaults = () => ({ style: 'vlog', ...pickStyle('vlog'), lang: 'hinglish', fillers: true, subsEn: false, preset: 'reels', len: 30, duck: 0.16, mvol: 0.8, songAt: 0, fit: false, seed: 1, model: 'base', hookX: 0.5, hookY: 0.22, hookDur: 2.6, expMus: 'full', expQ: 'hd', expFps: 30, bg: '' });
function pickStyle(k) { const s = VSTYLE[k]; return { pace: s.pace, cap: s.cap, music: s.music, look: s.look, cut: s.cut, punch: s.punch, intro: s.intro, hook: s.hook }; }
V.opt = (() => { try { return { ...vDefaults(), ...JSON.parse(localStorage.getItem('tripedit:studio') || '{}'), hook: undefined } } catch (e) { return vDefaults(); } })();
if (V.opt.music === 'own') V.opt.music = pickStyle(VSTYLE[V.opt.style] ? V.opt.style : 'vlog').music; // your own song isn't kept across a reload, and Music would be stuck on it
V.opt.hook = V.tplHook = ''; // hook words come from a template or style someone picks (a saved template fills its own in again), never by themselves
const vSaveOpt = () => { try { const { hook, seed, edit, avoid, ...keep } = V.opt; localStorage.setItem('tripedit:studio', JSON.stringify(keep)); } catch (e) { } };

/* ---------- import and analysis ---------- */
async function vAddFiles(files) {
  for (const f of files) {
    if (!isMediaFile(f)) continue;
    const kind = isVideoFile(f) ? 'video' : 'photo';
    const c = { id: uid(), file: f, name: f.name, kind, url: URL.createObjectURL(f), time: dateFromName(f.name) || utcToWall(f.lastModified || Date.now()), dated: !!dateFromName(f.name), status: 'new', role: kind === 'photo' ? 'broll' : null };
    V.clips.push(c);
  }
  V.clips.sort((a, b) => a.time - b.time);
}
/* reads clips several at a time (photos decode in parallel; videos are heavier, so fewer at once, and fewer again on an iPhone),
   calling onEach after each one. A clip already being read is waited for, not read twice. */
const VREAD_AT_ONCE = { photo: IOS ? 3 : 5, video: IOS ? 1 : 3 }; // iPhone: one video at a time, or its seeks stall
async function vAnalyzeMany(list, onEach) {
  const todo = list.filter(c => c.status === 'new'), busy = { photo: 0, video: 0 }, live = new Set();
  while (todo.length || live.size) {
    const i = todo.findIndex(c => busy[c.kind] < VREAD_AT_ONCE[c.kind]);
    if (i < 0) { await Promise.race(live); continue; }
    const c = todo.splice(i, 1)[0]; busy[c.kind]++;
    const job = vAnalyze(c).finally(() => { busy[c.kind]--; live.delete(job); onEach && onEach(c); }); live.add(job);
  }
}
/* starts reading clips as soon as they are picked, so they are ready (or nearly) by the time the reel is made */
function vReadAhead() {
  let last = 0; const paint = () => { if (Date.now() - last > 250) { last = Date.now(); vPaintClips(); } };
  return vAnalyzeMany(V.clips, paint).then(() => vPaintClips());
}
function vAnalyze(c) {
  if (c.status === 'done' || c.status === 'error') return Promise.resolve();
  return c._job || (c._job = vAnalyzeOne(c).finally(() => { c._job = null; }));
}
async function vAnalyzeOne(c) {
  try {
    if (c.kind === 'photo') {
      const meta = await readJpegMeta(c.file).catch(() => ({})); if (meta.time) { c.time = meta.time; c.dated = true; } if (meta.lat != null) { c.lat = meta.lat; c.lon = meta.lon; } // when and where it was taken (an iPhone gives picked files today's date)
      const im = await decodeImage(c.file); c.w = srcW(im); c.h = srcH(im); c.dur = 0;
      const t = scaled(im, 360); c.thumb = t.toDataURL('image/jpeg', 0.7); { const sm = scaled(t, 256); c.m = analyzeCanvas(sm); freeCanvas(sm); } c.still = await vStillOf(im); await vEyes(c, im); if (im.close) im.close(); // c.m: the scene, for edits around the footage
      c.wins = [{ t: 0, score: 0.6 }]; c.role = 'broll'; c.status = 'done'; return;
    }
    const meta = await readMovMeta(c.file).catch(() => ({})); if (meta.time) { c.time = meta.time; c.dated = true; } if (meta.lat != null) { c.lat = meta.lat; c.lon = meta.lon; }
    c.reel = !!meta.reel; await vVisual(c, meta);
    c.pcm = await vDecodePcm(c.file).catch(() => null);
    c.speech = c.pcm ? vFindSpeech(c.pcm, 16000) : { ranges: [], frac: 0, talk: false };
    if (!c.role) c.role = c.speech.talk ? 'talk' : 'broll';
    c.status = 'done';
  } catch (e) { c.status = 'error'; c.error = e.message || 'Could not read this file'; c.retry = /too long|didn’t open/.test(c.error); }
}
/* a photo with people in it gets a face check on this device (best.js): closed eyes keep it out of the reel.
   If the face models can't load on this phone, nothing is left out. */
let VEYES_OFF = false;
async function vEyes(c, im) {
  c.shut = false; if (VEYES_OFF || !(c.m?.skin > 0.015)) return;
  let cv = null;
  try { await faceTools(); cv = scaled(im, FACE_MAX); c.shut = eyesShut({ v: FACE_V, f: await faceScan(cv, c.m.skin, null) }); }
  catch (e) { VEYES_OFF = true; console.warn('eye check off', e); }
  finally { if (cv) freeCanvas(cv); }
}
/* a photo's working copy (up to 2200 px) is kept as a JPEG picture, not a canvas: Safari caps the memory of all canvases
   together, and two dozen photo canvases used it up, after which iPhone videos stopped giving frames */
async function vStillOf(im, max = 2200) {
  const cv = scaled(im, max);
  try { const b = await toBlob(cv, 'image/jpeg', 0.92), img = new Image(); img.src = URL.createObjectURL(b); await img.decode(); return img; }
  catch (e) { return scaled(im, max); }
  finally { freeCanvas(cv); }
}
/* samples frames for sharpness, exposure and motion, then ranks short windows for B-roll */
async function vVisual(c, hdr = {}) {
  let v;
  try { v = await openVideo(c.url, c.file.size > 150e6 ? 40000 : 15000); } // a big video can take a while just to open on a phone
  catch (e) {
    // the phone wouldn't open it just to look at it. If the file's own header gives its length and size, it is kept with evenly
    // spread moments: the reel player plays clips (which makes an iPhone load them) instead of only preloading them
    if (/format/.test(e.message) || !(hdr.dur > 0 && hdr.w > 0)) throw e;
    console.warn('video did not open, kept from its header', c.name, e.message);
    c.w = hdr.w; c.h = hdr.h; c.dur = hdr.dur; c.note = 'No preview on this phone, still in your reel · ' + (e.message.match(/\(([^)]*)\)/)?.[1] || '');
    return vBlind(c, clamp(Math.round(c.dur / 1.5), 3, 14));
  }
  // the video is always let go of, even when reading it fails: a phone has only a few video decoders, and one held by a
  // failed clip made the next clips time out too
  try { await vVisualRead(c, v); } finally { shutVideo(v); }
}
// no frames read: evenly spread moments instead of ranked ones, so a slow phone never leaves a video out of the reel
function vBlind(c, K) { c.blind = true; c.wins = Array.from({ length: K }, (_, k) => ({ t: (k + 0.5) / K * c.dur, score: 0.5 - k * 0.01 })); c.motion = 0.05; c.exposure = 1; }
async function vVisualRead(c, v) {
  // an iPhone may not load a video's pictures until it has been played: wait for the first frame (vidReady nudges it), then seek
  const woke = await vidReady(v, 10000).then(() => true, () => false);
  if (!v.videoWidth || !isFinite(v.duration)) throw new Error('This video can’t be played in this browser. Try MP4 (H.264).');
  c.w = v.videoWidth; c.h = v.videoHeight; c.dur = v.duration;
  const K = clamp(Math.round(c.dur / (IOS ? 1.5 : 1.1)), 3, IOS ? 14 : 20) /* each sample is a seek, the slow part (most of all on 4K phone video): about one every 1-1.5 s is enough to rank moments */, sm = canvasOf(96, Math.round(96 * c.h / c.w)), sx = sm.getContext('2d', { willReadFrequently: true });
  const S2 = []; let prev = null, miss = 0, tag = null; if (!c.reel) try { await document.fonts.load(`700 20px ${FONT_UI}`, 'Made with TripEdit').catch(() => { }); tag = vTagFinder(c.w, c.h); } catch (e) { }
  for (let k = 0; k < K; k++) {
    const t = (k + 0.5) / K * c.dur;
    // a frame that doesn't come in time is skipped rather than failing the whole clip; two in a row and the clip is ranked on what was read
    if (!woke) break; // its pictures never loaded: don't wait on seeks too
    try { await seekFrame(v, t, S2.length ? 6000 : 8000); miss = 0; } catch (e) { if (/format/.test(e.message) || !S2.length || ++miss >= 2) break; continue; }
    if (tag && tag.got.length < 6) tag.see(v);
    sx.drawImage(v, 0, 0, sm.width, sm.height); const d = sx.getImageData(0, 0, sm.width, sm.height).data, w = sm.width, h = sm.height;
    const g = new Float32Array(w * h); let mean = 0; for (let i = 0; i < g.length; i++) { g[i] = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2]; mean += g[i]; } mean /= g.length;
    let lap = 0; for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x, L = 4 * g[i] - g[i - 1] - g[i + 1] - g[i - w] - g[i + w]; lap += L * L; } lap /= (w - 2) * (h - 2);
    let mot = 0, mx = 0, my = 0, ms = 0; if (prev) { for (let i = 0; i < g.length; i++) { const q = Math.abs(g[i] - prev[i]); mot += q; if (q > 18) { ms += q; mx += q * (i % w); my += q * ((i / w) | 0); } } mot /= g.length * 255; }
    prev = g; S2.push({ t, mean, sharp: Math.sqrt(lap), mot, x: ms ? mx / ms / w : 0.5, y: ms ? my / ms / h : 0.45 }); // x, y: the middle of what moved, for close-ups (vaction.js)
    if (k === 0 && !c.thumb) { const tc = scaled(v, 360); c.thumb = tc.toDataURL('image/jpeg', 0.7); freeCanvas(tc); vPaintClips(); } // a picture straight away; the middle frame replaces it below
    if (k === Math.floor(K / 2)) { const tc = scaled(v, 360); c.thumb = tc.toDataURL('image/jpeg', 0.7); const sm2 = scaled(tc, 256); c.m = analyzeCanvas(sm2); freeCanvas(sm2); freeCanvas(tc); }
  }
  if (tag) { c.reel = tag.sure(); tag.end(); }
  if (!S2.length) {
    // no frame came in time (big videos on iPhones): keep the clip anyway, with evenly spread moments instead of ranked ones,
    // so a slow phone never leaves a video out of the reel
    console.warn('video frames timed out', c.name, v.readyState, v.networkState);
    return vBlind(c, K);
  }
  if (!c.m) { const tc = scaled(v, 360); c.thumb = tc.toDataURL('image/jpeg', 0.7); const sm2 = scaled(tc, 256); c.m = analyzeCanvas(sm2); freeCanvas(sm2); freeCanvas(tc); }
  const mx = Math.max(1, ...S2.map(s => s.sharp));
  S2.forEach(s => { s.score = 0.55 * s.sharp / mx + 0.3 * (1 - Math.abs(s.mean - 125) / 125) + 0.25 * Math.min(1, s.mot * 10) - (s.mot > 0.2 ? 0.35 : 0) - (s.mean < 35 ? 0.4 : 0); });
  if (S2.length > 1) { S2[0].mot = S2[1].mot; S2[0].x = S2[1].x; S2[0].y = S2[1].y; }
  c.wins = S2.map(s => ({ t: s.t, score: s.score, mot: s.mot, x: s.x, y: s.y })).sort((a, b) => b.score - a.score);
  c.motion = Math.round(S2.reduce((a, s) => a + s.mot, 0) / S2.length * 1000) / 1000;
  c.exposure = clamp(Math.sqrt(120 / Math.max(25, S2.reduce((a, s) => a + s.mean, 0) / S2.length)), 0.9, 1.2);
}
/* 16 kHz mono PCM: used for speech detection and for on-device captions */
async function vDecodePcm(file, max) {
  if (file.size > (max || (IOS ? 250e6 : 700e6))) throw new Error('too big'); // the whole file is read into memory: on an iPhone a big one can reload the page
  const buf = await file.arrayBuffer(), oc = new OfflineAudioContext(1, 16000, 16000);
  const ab = await oc.decodeAudioData(buf);
  const n = ab.length, out = new Float32Array(n);
  for (let ch = 0; ch < ab.numberOfChannels; ch++) { const a = ab.getChannelData(ch); for (let i = 0; i < n; i++) out[i] += a[i] / ab.numberOfChannels; }
  return out;
}
/* energy-based voice activity with an adaptive floor; returns speech ranges in seconds */
function vFindSpeech(pcm, sr, pace = 'normal') {
  const hop = Math.round(sr * 0.02), n = Math.floor(pcm.length / hop), db = new Float32Array(n);
  let p = 0; for (let i = 0; i < n; i++) { let e = 0; for (let k = i * hop; k < (i + 1) * hop; k++) { const y = pcm[k] - 0.95 * p; p = pcm[k]; e += y * y; } db[i] = 10 * Math.log10(e / hop + 1e-10); }
  const srt = [...db].sort((a, b) => a - b), q = f => srt[Math.floor(f * (srt.length - 1))] ?? -100;
  const floor = q(0.1), peak = q(0.95), range = peak - floor, thr = floor + Math.max(6, 0.38 * range);
  const P = VPACE[pace] || VPACE.normal, on = [];
  let s = -1; for (let i = 0; i <= n; i++) { const v = i < n && db[i] > thr; if (v && s < 0) s = i; if (!v && s >= 0) { on.push([s * 0.02, i * 0.02]); s = -1; } }
  const merged = []; for (const r of on) { const l = merged[merged.length - 1]; if (l && r[0] - l[1] < P.gap) l[1] = r[1]; else merged.push([...r]); }
  const dur = pcm.length / sr, ranges = merged.filter(r => r[1] - r[0] >= 0.22).map(r => [Math.max(0, r[0] - P.pre), Math.min(dur, r[1] + P.post)]);
  for (let i = ranges.length - 1; i > 0; i--) if (ranges[i][0] <= ranges[i - 1][1]) { ranges[i - 1][1] = ranges[i][1]; ranges.splice(i, 1); }
  const frac = ranges.reduce((a, r) => a + r[1] - r[0], 0) / Math.max(dur, 0.01);
  const pauses = Math.max(0, ranges.length - 1) + (ranges.length && ranges[0][0] > 0.4 ? 1 : 0);
  const talk = range >= 14 && frac >= 0.25 && frac <= 0.97 && (pauses >= 1 || dur < 6) && peak > -50;
  return { ranges, frac, talk, range, floor, peak, dur };
}

/* ---------- captions: Whisper on the device (transformers.js, WebGPU or WASM). Audio never leaves the device. ---------- */
const VMODEL = { base: ['Fast', 'onnx-community/whisper-base_timestamped', '≈ 100 MB'], small: ['Accurate', 'onnx-community/whisper-small_timestamped', '≈ 300 MB'] };
const ASR_WORKER = `
let pipe = null, key = '';
self.onmessage = async e => {
  const { id, model, audio, language, task, words } = e.data;
  try {
    const T = await import('https://cdn.jsdelivr.net/npm/@huggingface/transformers@4.3.2');
    T.env.allowLocalModels = false;
    const gpu = !!(self.navigator && navigator.gpu && await navigator.gpu.requestAdapter().catch(() => null));
    if (!pipe || key !== model) {
      const prog = p => self.postMessage({ id, prog: p });
      const tries = gpu ? [{ device: 'webgpu', dtype: { encoder_model: 'fp32', decoder_model_merged: 'q4' } }, { device: 'wasm', dtype: 'q8' }] : [{ device: 'wasm', dtype: 'q8' }, { device: 'wasm' }];
      let err = null; for (const o of tries) { try { pipe = await T.pipeline('automatic-speech-recognition', model, { ...o, progress_callback: prog }); err = null; break; } catch (x) { err = x; } }
      if (err) throw err; key = model;
    }
    const out = await pipe(audio, { language, task: task || 'transcribe', return_timestamps: words ? 'word' : true, chunk_length_s: 30, stride_length_s: 5 });
    self.postMessage({ id, out });
  } catch (err) { self.postMessage({ id, error: String(err && err.message || err) }); }
};`;
let asrWorker = null, asrSeq = 0;
function vTranscribe(pcm, language, task, words, onProg) {
  if (V.asr) return V.asr(pcm, language, task, words); // tests plug in a fake recogniser here
  if (!asrWorker) asrWorker = new Worker(URL.createObjectURL(new Blob([ASR_WORKER], { type: 'text/javascript' })), { type: 'module' });
  const id = ++asrSeq, model = VMODEL[V.opt.model]?.[1] || VMODEL.base[1];
  return new Promise((res, rej) => {
    const h = e => { if (e.data.id !== id) return; if (e.data.prog) return onProg && onProg(e.data.prog); asrWorker.removeEventListener('message', h); e.data.error ? rej(new Error(e.data.error)) : res(e.data.out); };
    asrWorker.addEventListener('message', h); asrWorker.onerror = e => rej(new Error(e.message || 'Captions engine failed to start'));
    const copy = pcm.slice(); asrWorker.postMessage({ id, model, audio: copy, language, task, words }, [copy.buffer]);
  });
}
/* words for one clip, in clip time: [{t0, t1, text}] */
async function vWordsFor(c, onProg) {
  const lang = VLANG[V.opt.lang]?.[1] || 'hi', key = c.id + ':' + lang + ':' + V.opt.model;
  if (V.words.has(key)) return V.words.get(key);
  if (!c.pcm) return [];
  const out = await vTranscribe(c.pcm, lang, 'transcribe', true, onProg);
  const words = (out?.chunks || []).map(w => ({ t0: +w.timestamp[0], t1: +(w.timestamp[1] ?? w.timestamp[0] + 0.3), text: String(w.text).trim() })).filter(w => w.text && isFinite(w.t0));
  V.words.set(key, words); return words;
}
async function vSubsFor(c, onProg) { // English line for bilingual captions (Whisper translate, sentence timing)
  const lang = VLANG[V.opt.lang]?.[1] || 'hi', key = c.id + ':' + lang + ':' + V.opt.model;
  if (lang === 'en' || !c.pcm) return [];
  if (V.subs.has(key)) return V.subs.get(key);
  const out = await vTranscribe(c.pcm, lang, 'translate', false, onProg);
  const subs = (out?.chunks || []).map(w => ({ t0: +w.timestamp[0], t1: +(w.timestamp[1] ?? w.timestamp[0] + 2), text: String(w.text).trim() })).filter(w => w.text);
  V.subs.set(key, subs); return subs;
}
const FILLER = /^(u+m+|u+h+|h+m+|e+r+m*|a+h+|a{2,}|m{2,}|अ+|अं+|उ+म+|हम्म+|आ+|ஆ+|అ+|ম+)$/i;
const cleanWord = w => w.toLowerCase().replace(/[.,!?।'"“”‘’…\-]/g, '');

/* Devanagari -> casual Roman ("Hinglish") with schwa deletion, plus common English loanwords */
const DV = (() => {
  const C = { 'क': 'k', 'ख': 'kh', 'ग': 'g', 'घ': 'gh', 'ङ': 'n', 'च': 'ch', 'छ': 'chh', 'ज': 'j', 'झ': 'jh', 'ञ': 'n', 'ट': 't', 'ठ': 'th', 'ड': 'd', 'ढ': 'dh', 'ण': 'n', 'त': 't', 'थ': 'th', 'द': 'd', 'ध': 'dh', 'न': 'n', 'प': 'p', 'फ': 'ph', 'ब': 'b', 'भ': 'bh', 'म': 'm', 'य': 'y', 'र': 'r', 'ल': 'l', 'व': 'v', 'श': 'sh', 'ष': 'sh', 'स': 's', 'ह': 'h', 'ळ': 'l', 'क़': 'q', 'ख़': 'kh', 'ग़': 'g', 'ज़': 'z', 'ड़': 'd', 'ढ़': 'dh', 'फ़': 'f', 'य़': 'y' };
  const NUK = { 'क': 'q', 'ख': 'kh', 'ग': 'g', 'ज': 'z', 'ड': 'd', 'ढ': 'dh', 'फ': 'f', 'य': 'y' };
  const IV = { 'अ': 'a', 'आ': 'aa', 'इ': 'i', 'ई': 'ee', 'उ': 'u', 'ऊ': 'oo', 'ऋ': 'ri', 'ए': 'e', 'ऐ': 'ai', 'ओ': 'o', 'औ': 'au', 'ऑ': 'o', 'ऍ': 'e' };
  const M = { 'ा': 'aa', 'ि': 'i', 'ी': 'ee', 'ु': 'u', 'ू': 'oo', 'ृ': 'ri', 'े': 'e', 'ै': 'ai', 'ो': 'o', 'ौ': 'au', 'ॉ': 'o', 'ॅ': 'e' };
  const EN = { 'अच्छा': 'accha', 'अच्छी': 'acchi', 'अच्छे': 'acche', 'ट्राई': 'try', 'चाय': 'chai', 'पाव': 'pav', 'हम': 'hum', 'तुम': 'tum', 'मैं': 'main', 'यहाँ': 'yahan', 'वहाँ': 'wahan', 'कहाँ': 'kahan', 'क्या': 'kya', 'है': 'hai', 'हैं': 'hain', 'नहीं': 'nahi', 'ठीक': 'theek', 'लेकिन': 'lekin', 'इसलिए': 'isliye', 'वाला': 'wala', 'वाली': 'wali', 'वाले': 'wale', 'क्योंकि': 'kyunki', 'वीडियो': 'video', 'व्लॉग': 'vlog', 'रील': 'reel', 'रील्स': 'reels', 'फ़ोन': 'phone', 'फोन': 'phone', 'ओके': 'okay', 'थैंक': 'thank', 'यू': 'you', 'गाइज़': 'guys', 'गाइज': 'guys', 'सब्सक्राइब': 'subscribe', 'लाइक': 'like', 'चैनल': 'channel', 'कमेंट': 'comment', 'कमेंट्स': 'comments', 'शेयर': 'share', 'होटल': 'hotel', 'ट्रिप': 'trip', 'फ्रेंड्स': 'friends', 'फ्रेंड': 'friend', 'प्लान': 'plan', 'लाइफ': 'life', 'फैमिली': 'family', 'ब्यूटीफुल': 'beautiful', 'सॉरी': 'sorry', 'प्लीज़': 'please', 'प्लीज': 'please', 'टाइम': 'time', 'मॉर्निंग': 'morning', 'नाइट': 'night', 'डे': 'day', 'वाओ': 'wow', 'लव': 'love', 'बेस्ट': 'best', 'ऑसम': 'awesome', 'एक्चुअली': 'actually', 'बेसिकली': 'basically', 'सो': 'so', 'बट': 'but', 'एंड': 'and', 'फूड': 'food', 'टेस्ट': 'taste', 'रिव्यू': 'review', 'प्राइस': 'price', 'मार्केट': 'market', 'बीच': 'beach', 'ऑफिस': 'office', 'कॉलेज': 'college', 'स्कूल': 'school', 'कैमरा': 'camera', 'लिंक': 'link', 'बायो': 'bio', 'फॉलो': 'follow' };
  const isC = ch => ch in C;
  function word(w) {
    if (EN[w]) return EN[w];
    const u = []; // units: {c:consonant roman, v:vowel roman|null(inherent)|'' (virama)}
    const ch = [...w];
    for (let i = 0; i < ch.length; i++) {
      const x = ch[i];
      if (isC(x)) { let r = C[x]; if (ch[i + 1] === '़') { r = NUK[x] || r; i++; } u.push({ c: r, v: null }); }
      else if (M[x] && u.length && u[u.length - 1].c && u[u.length - 1].v === null) u[u.length - 1].v = M[x];
      else if (x === '्' && u.length) u[u.length - 1].v = '';
      else if (x === 'ं' || x === 'ँ') { const l = u[u.length - 1]; if (l) { if (l.v === null) l.v = 'a'; l.n = 1; } }
      else if (x === 'ः') u.push({ c: 'h', v: '' });
      else if (IV[x]) u.push({ c: '', v: IV[x] });
      else if (/[०-९]/.test(x)) u.push({ c: String('०१२३४५६७८९'.indexOf(x)), v: '' });
      else if (x === '।') u.push({ c: '.', v: '' });
      else u.push({ c: x, v: '' });
    }
    // final inherent vowel drops; medial schwa drops in V C a C V
    const hasV = k => k >= 0 && k < u.length && (u[k].v === null || !!u[k].v);
    for (let k = u.length - 1; k >= 0; k--) {
      if (u[k].v !== null || !u[k].c || u[k].n) continue;
      if (k === u.length - 1) { if (u.length > 1) u[k].v = ''; continue; }
      if (k > 0 && hasV(k - 1) && u[k + 1].c && hasV(k + 1) && u[k + 1].v !== null && k + 1 < u.length) u[k].v = '';
    }
    let s = ''; u.forEach((x, k) => {
      let v = x.v === null ? 'a' : x.v;
      if (v === 'aa' && x.c && k === u.length - 1) v = 'a';
      if (v === 'ee' && k === u.length - 1) v = 'i';
      if (v === 'oo' && k === u.length - 1 && x.c) v = 'u';
      s += x.c + v + (x.n ? (u[k + 1] && /^(p|b|m|bh|ph)/.test(u[k + 1].c) ? 'm' : 'n') : '');
    });
    return s;
  }
  return t => t.replace(/[ऀ-ॿ]+/g, word);
})();
const vScriptText = t => V.opt.lang === 'hinglish' ? DV(t) : t;

/* ---------- music: built-in original tracks (beat grid known) or the creator's own track (beat detected) ---------- */
function vBeatGrid() {
  if (V.opt.music === 'own' && V.music?.bpm) { const b = 60 / V.music.bpm; return { beat: b, off: ((V.music.phase - V.opt.songAt) % b + b) % b }; }
  const st = STYLES[V.opt.music] || STYLES.sunny; return { beat: 60 / st.bpm, off: 0 };
}
function vDetectBeat(ab) {
  const sr = ab.sampleRate, hop = Math.round(sr / 100), a = ab.getChannelData(0), n = Math.floor(a.length / hop), env = new Float32Array(n);
  let prev = 0; for (let i = 0; i < n; i++) { let e = 0; for (let k = i * hop; k < (i + 1) * hop; k += 2) e += a[k] * a[k]; const l = Math.log(e + 1e-6); env[i] = Math.max(0, l - prev); prev = l; }
  let best = 0, lag = 50; const N = Math.min(n, 6000);
  for (let L = 37; L <= 86; L++) { let s = 0; for (let i = L; i < N; i++) s += env[i] * env[i - L]; const bpm = 6000 / L; s *= 1 - 0.25 * Math.abs(Math.log2(bpm / 115)); if (s > best) { best = s; lag = L; } }
  // refine the period to a fraction of a frame together with the phase, so cuts stay on the beat for the whole song
  let ph = 0, per = lag, pb = -1;
  for (let P = lag - 1; P <= lag + 1; P += 0.05) for (let o = 0; o < P; o++) { let s = 0; for (let x = o; x < N; x += P) s += env[Math.round(x)] || 0; if (s > pb) { pb = s; ph = o; per = P; } }
  return { bpm: 6000 / per, phase: ph / 100 };
}
async function vLoadSong(file, buf) {
  const ab = buf || await mySongDecode(file, 48000);
  V.music = { name: file.name, file, buf: ab, ...vDetectBeat(ab) }; V.mixKey = '';
}

/* ---------- the auto-edit: talk ranges + fillers out, punch-ins, smart B-roll, beat-snapped cuts ---------- */
function vPlan() {
  const o = V.opt, st = VSTYLE[o.style] || VSTYLE.vlog, ok = V.clips.filter(c => c.status === 'done');
  if (st.plain) return vPlainPlan(ok);
  const old = vReelOut(ok), use = ok.filter(c => !old.includes(c)); // finished TripEdit reels among the picks (vaction.js)
  const talk = use.filter(c => c.role === 'talk' && c.kind === 'video'); let roll = use.filter(c => c.role !== 'talk');
  // photos where someone's eyes are closed stay out, as long as two or more other photos or clips are left
  const shut = roll.filter(c => c.kind === 'photo' && c.shut && !c.useShut), shutNote = shut.length && roll.length - shut.length >= 2 ? `Left out ${plural(shut.length, 'photo')} where eyes are closed.` : '';
  if (shutNote) roll = roll.filter(c => !shut.includes(c));
  const { beat, off } = vBeatGrid(), rnd = mulberry32(o.seed * 7919 + 17), pre = VPRESET[o.preset];
  const used = new Map(); // clip id -> [[a,b]] windows already shown
  const overlaps = (id, a, b) => (used.get(id) || []).some(r => a < r[1] + 0.3 && b > r[0] - 0.3);
  function takeRoll(dur, near, avoid) {
    let best = null, bs = -1e9;
    for (const c of roll) {
      for (const w of c.wins || []) {
        const a = c.kind === 'photo' ? 0 : clamp(w.t - dur / 2, 0, Math.max(0, c.dur - dur)), b = a + dur;
        if (c.kind === 'video' && c.dur < dur - 0.05) continue;
        if (overlaps(c.id, a, b)) continue;
        const nearP = near ? Math.min(1, Math.abs(c.time - near) / 36e5) * 0.5 : 0; // same scene first (shot within the hour)
        const s = w.score - nearP - (used.get(c.id)?.length || 0) * 0.25 - (c.id === avoid ? 0.6 : 0) + rnd() * 0.15; // prefer a different clip next, but one long clip still fills the reel
        if (s > bs) { bs = s; best = { clip: c.id, in: a, dur: Math.min(dur, c.kind === 'photo' ? dur : c.dur - a), still: c.kind === 'photo' }; }
      }
    }
    if (best) { const l = used.get(best.clip) || []; l.push([best.in, best.in + best.dur]); used.set(best.clip, l); }
    return best;
  }
  const segs = []; let t = 0, story = null, words = null; const notes = old.length ? [vReelNote(old.length)] : [];
  const montage = !talk.length || (st.montage && !talk.length), tp = montage ? vTpl() : null;
  // 1) optional cold open: quick beat-cut B-roll before the first line
  if (talk.length && o.intro && roll.length) {
    const n = 2; let tt = 0; for (let i = 0; i < n; i++) { const d = beat * 2; const r = takeRoll(d, talk[0].time); if (!r) break; segs.push({ kind: 'roll', ...r, dur: d, start: tt }); tt += d; } t = tt;
  }
  if (!montage) {
    let lastClip = null, z = 0;
    for (const c of talk) {
      let ranges = vRangesFor(c);
      for (const [a, b] of ranges) {
        const d = b - a; if (d < 0.15) continue;
        if (c.id === lastClip) z = o.punch ? 1 - z : 0; else z = 0; lastClip = c.id;
        segs.push({ kind: 'talk', clip: c.id, in: a, dur: d, start: t, zoom: z ? 1.14 : 1, cuts: [] }); t += d;
      }
    }
    // B-roll cutaways over longer lines, snapped to the beat grid
    if (o.cut && roll.length) for (const s of segs) {
      if (s.kind !== 'talk' || s.dur < 3.6) continue;
      let a = s.start + 1.1; a = off + Math.ceil((a - off) / beat) * beat; let b = Math.min(s.start + s.dur - 0.9, a + Math.max(2 * beat, Math.min(2.6, 4 * beat)));
      b = off + Math.floor((b - off) / beat) * beat; if (b - a < 1.2) continue;
      const r = takeRoll(b - a, itemTime(s.clip), null); if (r) s.cuts.push({ ...r, start: a, dur: b - a });
    }
  } else if (vTakesFit(roll)) { // mostly videos: long unbroken takes, whatever the template or edit (vaction.js)
    const lead = off > 0.05 ? off : 0, len = tp?.once ? tp.seq.reduce((a, e) => a + e.b, 0) * beat : o.len - lead, tk = vTakes(roll, tp, { beat, lead, target: pre.max ? Math.min(len, pre.max - lead) : len, seed: o.seed, alt: !!o.avoid?.length, avoid: o.avoid || [] });
    segs.push(...tk.segs); t = tk.total; words = tk.words; story = tk.story; if (tk.note) notes.push(tk.note);
  } else if (tp) { // a trend template: its own cut pattern, in beats of the music
    if (!roll.length) return { segs: [], shots: [], total: 0, notes: ['Add at least one clip or photo.'] };
    const seq = tp.seq, loop = tp.loop || 0, len = tp.once ? seq.reduce((a, e) => a + e.b, 0) * beat + (off > 0.05 ? off : 0) : o.len, target = pre.max ? Math.min(len, pre.max) : len; // once: the pattern plays one time (countdowns)
    const at = k => seq[k < seq.length ? k : loop + (k - seq.length) % (seq.length - loop)];
    const push = (r, e, k, sp) => { const d = r.still ? r.dur : r.dur / sp; segs.push({ kind: 'roll', clip: r.clip, in: r.in, dur: d, still: r.still, sp: r.still ? 1 : sp, start: t, tr: k || e.tr === 'fade' || e.tr === 'dip' ? e.tr : undefined, fx: e.fx, kf: e.kf, look: e.look || tp.look, lay: e.lay, txt: tvFill(e.t, vShotInfo(vClip(r.clip))) }); t += d; };
    let k = 0; t = off > 0.05 ? off : 0;
    if (t) { const r = takeRoll(t, null); if (r) segs.push({ kind: 'roll', ...r, dur: t, start: 0, look: tp.look }); }
    if (tp.dump || tp.all) { // a photo dump: every photo and clip once, in the order they were taken
      const avg = seq.reduce((a, e) => a + e.b, 0) / seq.length, slow = clamp(2 ** Math.ceil(Math.log2(7 / (roll.length * avg * beat))), 1, 4); // a few photos: hold each for 2 or 4 beats so the reel lasts 7+ s
      for (const c of [...roll].sort((a, b) => a.time - b.time)) {
        if (pre.max && t >= pre.max) break;
        const e = at(k), d = e.b * beat * slow, w = c.kind === 'photo' ? 0 : clamp((c.wins?.[0]?.t ?? 0) - d / 2, 0, Math.max(0, c.dur - d));
        push({ clip: c.id, in: w, dur: c.kind === 'photo' ? d : Math.min(d, c.dur - w), still: c.kind === 'photo' }, e, k++, 1);
      }
    } else if (tp.order === 'time') { // travel templates: the trip in the order it happened (travel.js)
      const slots = []; for (let q = 0, tot = t; tot < target - beat * 0.5 && !(tp.once && q >= seq.length); q++) { slots.push(at(q)); tot += at(q).b * beat; }
      for (const x of vTimeShots(roll, slots, beat)) { if (t >= target - 0.2) break; push(x.r, x.e, k++, x.sp); }
    } else {
      let fails = 0;
      while (t < target - beat * 0.5 && fails < 3 && !(tp.once && k >= seq.length)) {
        const e = at(k), sp = e.sp || 1, want = Math.min(e.b * beat, target - t); let r = null;
        for (const f of [1, 0.5, 0.25]) { if (want * f < 0.2) break; r = takeRoll(want * f * sp, null, segs[segs.length - 1]?.clip); if (r) break; }
        if (!r) { used.clear(); fails++; continue; } fails = 0;
        if (r.still && sp !== 1) r = { ...r, dur: r.dur / sp }; // a photo has no slow motion: it just stays for its beats
        push(r, e, k++, sp);
      }
    }
  } else {
    if (!roll.length) return { segs: [], shots: [], total: 0, notes: ['Add at least one clip or photo.'] };
    const target = pre.max ? Math.min(o.len, pre.max) : o.len;
    // edited around the footage (vstory.js): the approach, opener, order, pacing and ending come from what was shot
    t = off > 0.05 ? off : 0;
    const sm = vStoryMontage(roll, { beat, off, target: target - t, seed: o.seed, edit: o.edit, prefer: o.style === 'cine' ? 'summit' : null, avoidOpen: o.avoid });
    if (sm) {
      if (t) { const r = takeRoll(t, null); if (r) segs.push({ kind: 'roll', ...r, dur: t, start: 0 }); }
      sm.segs.forEach(g => { g.start += t; segs.push(g); }); t += sm.total; story = sm.meta;
    }
  }
  let total = t;
  if (pre.max && total > pre.max) { notes.push(`Trimmed to ${fmtDur(pre.max)}, the ${pre.name} limit.`); total = pre.max; for (let i = segs.length - 1; i >= 0; i--) { const s = segs[i]; if (s.start >= total) segs.splice(i, 1); else if (s.start + s.dur > total) s.dur = total - s.start; } }
  for (const s of segs) for (const c of s.cuts || []) c.at = c.start - s.start;
  const tpt = !montage && vTpl(); if (tpt?.look) for (const s of segs) s.look = s.look || tpt.look; // talking reels keep their cuts and take the template's look
  const raw = talk.reduce((a, c) => a + c.dur, 0);
  if (shutNote) notes.push(shutNote);
  return vFlatten({ segs, notes, raw, montage, beat, off, max: pre.max || 0, story, words, tpl: montage && tp ? tp.id : '' });
}
function vPlainPlan(ok) {
  const { beat, off } = vBeatGrid(), segs = []; let t = 0;
  if (!ok.length) return { segs: [], shots: [], total: 0, notes: ['Add at least one clip or photo.'] };
  for (const c of ok) { // V.clips is already in the order they were shot
    const photo = c.kind === 'photo', d = photo ? VPLAIN_PHOTO : c.dur; if (!(d > 0.05)) continue;
    segs.push({ kind: 'roll', clip: c.id, in: 0, dur: d, still: photo, sp: 1, start: t, vol: photo ? 0 : 1 }); t += d; // the video's own sound, as recorded
  }
  return vFlatten({ segs, notes: [], raw: ok.reduce((a, c) => a + (c.kind === 'video' ? c.dur : 0), 0), montage: false, plain: true, beat, off, max: 0, story: null, tpl: '' });
}
/* the shape of a plain edit follows the first video: upright, sideways or square */
function vPlainShape() {
  const c = V.clips.find(c => c.status === 'done' && c.kind === 'video' && c.w) || V.clips.find(c => c.status === 'done' && c.w); if (!c) return;
  const r = c.w / c.h; V.opt.preset = r > 1.15 ? 'youtube' : r < 0.87 ? 'reels' : 'square';
}
/* lay the segments end to end and flatten them into visual shots. Each segment: dur = time on the reel, in = source start,
   sp = speed (source seconds per reel second), rev = played backwards; cutaways sit at an offset (at) inside their segment */
function vFlatten(plan) {
  let t = 0;
  for (const s of plan.segs) { s.sp = s.sp || 1; for (const c of s.cuts || []) if (c.at == null) c.at = c.start - s.start; s.start = t; for (const c of s.cuts || []) c.start = t + c.at; t += s.dur; }
  const total = plan.max ? Math.min(t, plan.max) : t, shots = [];
  plan.segs.forEach((s, si) => {
    const cv = s.frz ? '' : vCv(s);
    const src = lt => s.frz ? s.in : s.rev ? s.in + (s.dur - lt) * s.sp : cv ? s.in + vCurvePos(cv, lt / s.dur) * s.dur * s.sp : s.in + lt * s.sp; // source time of a point inside the segment
    const piece = (a, b) => shots.push({ clip: s.clip, in: s.rev ? src(b - s.start) : src(a - s.start), start: a, dur: b - a, zoom: s.zoom || 1, still: s.still, roll: s.kind === 'roll' ? 1 : 0, sp: s.sp, rev: s.rev, si, cv, sdur: s.dur, sin: s.in, soff: a - s.start, frz: s.frz ? 1 : 0 });
    if (s.kind === 'roll') { if (s.clip) piece(s.start, Math.min(s.start + s.dur, total)); return; }
    let cur = s.start;
    for (const c of (s.cuts || []).filter(c => c.at >= 0 && c.at < s.dur - 0.2).sort((a, b) => a.at - b.at)) {
      if (c.start > cur) piece(cur, Math.min(c.start, total));
      const e = Math.min(c.start + c.dur, s.start + s.dur, total); if (e > c.start) shots.push({ clip: c.clip, in: c.in, start: c.start, dur: e - c.start, zoom: 1, still: c.still, roll: 1, sp: 1, si }); cur = Math.max(cur, e);
    }
    const end = Math.min(s.start + s.dur, total); if (end > cur) piece(cur, end);
  });
  return Object.assign(plan, { shots: shots.filter(x => x.dur > 0.04), total });
}
/* speed curves (Montage, Hero, Bullet…): the speed changes inside one clip. The clip keeps its length on the reel and the
   same stretch of footage; only how fast it moves through it changes. Points are relative speeds, evenly spaced. */
const VCURVE = { none: ['None'], ramp: ['Ramp', [1.9, 1.5, 0.8, 0.7, 0.8, 1.5]], montage: ['Montage', [1.8, 1.8, 0.35, 0.35, 1.8, 1.8]], hero: ['Hero', [2, 2, 2, 0.2, 2, 2, 2]], bullet: ['Bullet', [2.6, 2.6, 0.2, 0.2, 0.2, 2.6]], jump: ['Jump cut', [0.5, 0.5, 3, 0.5, 0.5]], flashin: ['Flash in', [3.5, 2.5, 1, 0.8, 0.8]], flashout: ['Flash out', [0.8, 0.8, 1, 2.5, 3.5]] };
/* a clip's speed curve, if it has one that applies: a name from VCURVE, or a curve shaped by hand (src/vcurve.js), written as
   "u:x,speed;x,speed…" with x = place in the clip's footage (0..1) and real speeds. Its clip gets longer or shorter with it. */
const vCvHand = id => typeof id === 'string' && id.startsWith('u:'), vCv = s => !s.rev && s.cv && (VCURVE[s.cv]?.[1] || vCvHand(s.cv)) ? s.cv : '';
const vCurveTabs = new Map(), VCN = 128, VCN2 = 256;
function vCurveTab(id) { // cumulative position (0..1) through the footage at VCN+1 points, and the speed there (mean 1)
  if (vCurveTabs.has(id)) return vCurveTabs.get(id);
  if (vCvHand(id)) { const t = vCvTab(vCvPts(id)); if (vCurveTabs.size > 60) vCurveTabs.clear(); vCurveTabs.set(id, t); return t; }
  const pts = VCURVE[id]?.[1]; if (!pts) return null; const r = [], cum = [0];
  for (let i = 0; i <= VCN; i++) { const x = i / VCN * (pts.length - 1), k = Math.min(pts.length - 2, Math.floor(x)); r.push(pts[k] + (pts[k + 1] - pts[k]) * (x - k)); }
  for (let i = 1; i <= VCN; i++) cum.push(cum[i - 1] + (r[i - 1] + r[i]) / 2);
  const tot = cum[VCN], t = { pos: cum.map(v => v / tot), rate: r.map(v => v * VCN / tot) }; vCurveTabs.set(id, t); return t;
}
function vCurvePos(id, q) { const t = vCurveTab(id); if (!t) return q; const n = t.pos.length - 1; q = clamp(q, 0, 1) * n; const k = Math.min(n - 1, Math.floor(q)); return t.pos[k] + (t.pos[k + 1] - t.pos[k]) * (q - k); }
function vCurveInv(id, p) { const t = vCurveTab(id); if (!t) return p; p = clamp(p, 0, 1); const n = t.pos.length - 1; let lo = 0, hi = n; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (t.pos[m] <= p) lo = m; else hi = m; } const a = t.pos[lo], b = t.pos[hi]; return (lo + (b > a ? (p - a) / (b - a) : 0)) / n; }
function vCurveRate(id, q) { const t = vCurveTab(id); return t ? t.rate[Math.round(clamp(q, 0, 1) * (t.rate.length - 1))] : 1; }
/* where in the clip's own footage a shot is, lt seconds into it (speed, speed curve, freeze frame) */
function vSrcAt(sh, lt) { if (sh.frz) return sh.in; if (sh.cv) return sh.sin + vCurvePos(sh.cv, (sh.soff + lt) / sh.sdur) * sh.sdur * sh.sp; return sh.in + lt * (sh.sp || 1); }
function itemTime(id) { return V.clips.find(c => c.id === id)?.time; }
function vClip(id) { return V.clips.find(c => c.id === id); }
const fmtDur = s => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;
/* speech ranges for a clip, with filler sounds cut when we have words */
function vRangesFor(c) {
  const sp = c.pcm ? vFindSpeech(c.pcm, 16000, V.opt.pace) : { ranges: [[0, c.dur]] };
  let ranges = sp.ranges.length ? sp.ranges.map(r => [...r]) : [[0, c.dur]];
  const lang = VLANG[V.opt.lang]?.[1] || 'hi', words = V.words.get(c.id + ':' + lang + ':' + V.opt.model);
  if (V.opt.fillers && words) {
    for (const w of words) {
      if (!FILLER.test(cleanWord(w.text))) continue;
      const a = w.t0 + 0.02, b = w.t1 - 0.02; if (b <= a) continue;
      ranges = ranges.flatMap(([x, y]) => (b <= x || a >= y) ? [[x, y]] : [[x, a], [b, y]].filter(r => r[1] - r[0] > 0.3));
    }
  }
  return ranges;
}
/* captions on the reel's timeline */
function vCaptionTrack(plan) {
  const lang = VLANG[V.opt.lang]?.[1] || 'hi', out = [], subs = [];
  for (const s of plan.segs) {
    if (s.kind !== 'talk') continue;
    const k = s.clip + ':' + lang + ':' + V.opt.model, words = V.words.get(k) || [], tr = V.subs.get(k) || [];
    if (s.rev || s.frz) continue; const sp = s.sp || 1, span = s.dur * sp; // reversed speech and freeze frames get no captions
    const cv = vCv(s), at = x => s.start + (cv ? vCurveInv(cv, clamp(x - s.in, 0, span) / span) * s.dur : clamp(x - s.in, 0, span) / sp); // footage time -> reel time
    for (const w of words) { const m = (w.t0 + w.t1) / 2; if (m < s.in || m >= s.in + span || FILLER.test(cleanWord(w.text)) && V.opt.fillers) continue; out.push({ t0: at(w.t0), t1: at(w.t1), text: vScriptText(w.text), key: k + ':' + w.t0 }); }
    for (const w of tr) { const a = Math.max(w.t0, s.in), b = Math.min(w.t1, s.in + span); if (b - a < 0.25) continue; const prev = subs[subs.length - 1]; if (prev && prev.text === w.text && Math.abs(prev.t1 - at(a)) < 0.3) { prev.t1 = at(b); continue; } subs.push({ t0: at(a), t1: at(b), text: w.text }); }
  }
  out.sort((a, b) => a.t0 - b.t0);
  // group into lines: pop = short punchy lines, clean = sentences, bold = one word
  const max = V.opt.cap === 'bold' ? 1 : V.opt.cap === 'pop' ? 3 : 7, maxCh = V.opt.cap === 'pop' ? 18 : 34, lines = [];
  let cur = null;
  for (const w of out) {
    if (!w.text) continue;
    const brk = !cur || cur.words.length >= max || w.t0 - cur.t1 > 0.6 || (cur.text + ' ' + w.text).length > maxCh || /[.!?।]$/.test(cur.words[cur.words.length - 1].text);
    if (brk) { cur = { t0: w.t0, t1: w.t1, words: [w], text: w.text }; lines.push(cur); } else { cur.words.push(w); cur.t1 = w.t1; cur.text += ' ' + w.text; }
  }
  lines.forEach((l, i) => {
    const n = lines[i + 1]; l.t1 = Math.max(l.t1, Math.min(l.t0 + 0.5, n ? n.t0 : l.t1 + 0.4)); l.key = l.words[0].key;
    const ed = V.edits[l.key]; if (ed == null) return; // the creator retyped this line: spread the new words over its time
    const ws = ed.split(/\s+/).filter(Boolean), span = (l.words[l.words.length - 1].t1 - l.t0) || 0.5;
    l.text = ed; l.words = ws.map((t, k) => ({ t0: l.t0 + span * k / ws.length, t1: l.t0 + span * (k + 1) / ws.length, text: t }));
  });
  return { lines, words: out, subs };
}

/* sound effects, made on the device (no sample files) */
const VSFX = { whoosh: 'Whoosh', pop: 'Pop', ding: 'Ding', boom: 'Boom', shutter: 'Camera', riser: 'Riser', glitch: 'Glitch', bell: 'Temple bell', drum: 'Drum hit', swipe: 'Swipe' };
async function vSfx(k) {
  const sr = 48000, len = { riser: 2.2, bell: 2.4, boom: 1.6, whoosh: 0.9 }[k] || 0.7, oc = new OfflineAudioContext(1, Math.ceil(sr * len), sr), out = oc.createGain(); out.connect(oc.destination);
  const noise = d => { const b = oc.createBuffer(1, Math.ceil(sr * d), sr), a = b.getChannelData(0); for (let i = 0; i < a.length; i++) a[i] = Math.random() * 2 - 1; const s = oc.createBufferSource(); s.buffer = b; return s; };
  const env = (g, a, peak, d) => { g.gain.setValueAtTime(0.0001, a); g.gain.exponentialRampToValueAtTime(peak, a + 0.01); g.gain.exponentialRampToValueAtTime(0.0001, a + d); };
  const osc = (type, f0, f1, t, d, v) => { const o = oc.createOscillator(), g = oc.createGain(); o.type = type; o.frequency.setValueAtTime(f0, t); if (f1) o.frequency.exponentialRampToValueAtTime(f1, t + d); env(g, t, v, d); o.connect(g); g.connect(out); o.start(t); o.stop(t + d + 0.05); };
  const nz = (f0, f1, t, d, v, q = 1.2, type = 'bandpass') => { const s = noise(d + 0.05), f = oc.createBiquadFilter(), g = oc.createGain(); f.type = type; f.Q.value = q; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(v, t + d * 0.45); g.gain.exponentialRampToValueAtTime(0.0001, t + d); s.connect(f); f.connect(g); g.connect(out); s.start(t); };
  switch (k) {
    case 'whoosh': nz(300, 4000, 0, 0.8, 0.9, 0.9); break;
    case 'swipe': nz(1200, 6000, 0, 0.3, 0.7, 1.5); break;
    case 'pop': osc('sine', 900, 180, 0, 0.12, 0.9); break;
    case 'ding': osc('sine', 1760, 0, 0, 0.6, 0.5); osc('sine', 2637, 0, 0, 0.4, 0.2); break;
    case 'bell': for (const [f, v] of [[523, 0.45], [1046, 0.2], [1568, 0.12], [2093, 0.08], [2795, 0.05]]) osc('sine', f, 0, 0, 2.3, v); break;
    case 'boom': osc('sine', 120, 35, 0, 1.4, 1); nz(800, 80, 0, 0.6, 0.6, 0.7, 'lowpass'); break;
    case 'drum': osc('sine', 180, 60, 0, 0.35, 1); nz(3000, 1500, 0, 0.08, 0.4, 0.8, 'highpass'); break;
    case 'shutter': nz(5000, 3000, 0, 0.04, 0.9, 1, 'highpass'); nz(4000, 2500, 0.09, 0.05, 0.7, 1, 'highpass'); osc('square', 1200, 600, 0, 0.02, 0.2); break;
    case 'riser': nz(200, 8000, 0, 2.1, 0.7, 2); osc('sawtooth', 110, 880, 0, 2.1, 0.12); break;
    case 'glitch': for (let i = 0; i < 6; i++) osc('square', 200 + Math.random() * 1600, 0, i * 0.07, 0.05, 0.25); nz(2000, 500, 0, 0.45, 0.3, 3); break;
  }
  return oc.startRendering();
}
function vReverseBuf(ab, from, len) {
  const sr = ab.sampleRate, a = Math.floor(from * sr), n = Math.max(1, Math.min(ab.length - a, Math.ceil(len * sr))), out = new AudioBuffer({ length: n, numberOfChannels: ab.numberOfChannels, sampleRate: sr });
  for (let ch = 0; ch < ab.numberOfChannels; ch++) { const i = ab.getChannelData(ch), o = out.getChannelData(ch); for (let k = 0; k < n; k++) o[k] = i[a + n - 1 - k]; }
  return out;
}
/* ---------- audio: the reel's whole soundtrack, mixed offline (voice clean-up, music ducking under speech) ---------- */
const vDeafMsg = (n = V.deaf.length) => `This phone couldn’t read the sound of ${n > 1 ? plural(n, 'clip') : 'your clip'}, so that part has no sound.`;
async function vMixAudio(plan, onProg, level = 1) {
  const key = JSON.stringify([plan.segs.map(s => [s.kind, s.clip, s.in, s.dur, s.start, s.sp, s.rev, s.vol, s.fi, s.fo, s.cv, s.frz, s.vfx, s.nr]), V.audio.map(a => [a.id, a.t0, a.vol, a.fx, a.fi, a.fo, a.ss, a.len]), level, V.opt.music, V.opt.mvol, V.opt.duck, V.opt.songAt, V.music?.name, plan.total]);
  if (V.mixKey === key && V.mix) return V.mix;
  // a long plain edit is mixed at 32 kHz: ten minutes of 48 kHz stereo is about 230 MB, too much for a phone
  const sr = plan.total > 240 ? 32000 : 48000, len = Math.ceil((plan.total + 0.05) * sr), oc = new OfflineAudioContext(2, Math.max(len, sr / 10), sr);
  const hp = oc.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 85;
  const pres = oc.createBiquadFilter(); pres.type = 'peaking'; pres.frequency.value = 3200; pres.gain.value = 2.5; pres.Q.value = 0.8;
  const comp = oc.createDynamicsCompressor(); comp.threshold.value = -26; comp.ratio.value = 4; comp.knee.value = 8; comp.attack.value = 0.004; comp.release.value = 0.18;
  const vg = oc.createGain(); vg.gain.value = 1.6; hp.connect(pres); pres.connect(comp); comp.connect(vg); vg.connect(oc.destination);
  // talking clips go through the voice clean-up; B-roll and photos are silent unless their volume was turned up (Volume tool)
  const talkSegs = plan.segs.filter(s => s.kind === 'talk' && !s.frz), rollSegs = plan.segs.filter(s => s.kind !== 'talk' && !s.frz && (s.vol || 0) > 0 && vClip(s.clip)?.kind === 'video');
  const clips = [...new Set([...talkSegs, ...rollSegs].map(s => s.clip))];
  let k = 0; V.deaf = [];
  for (const id of clips) {
    const c = vClip(id); onProg && onProg(plan.plain ? `Reading the sound (${++k} of ${clips.length})…` : `Cleaning up the voice (${++k} of ${clips.length})…`);
    let ab = null; try { ab = await clipSound(c.file, sr); } catch (e) { console.warn('no sound from ' + c.name, e); if (/\.(mov|mp4|m4v)$/i.test(c.name) || /mp4|quicktime/.test(c.file.type)) V.deaf.push(c.name); } if (!ab) continue; // V.deaf: clips whose sound this phone couldn't read
    for (const s of [...talkSegs, ...rollSegs].filter(x => x.clip === id)) {
      if (s.start >= plan.total) continue;
      const sp = s.sp || 1, span = s.dur * sp, src = oc.createBufferSource(), g = oc.createGain(); src.connect(g); g.connect(s.kind === 'talk' ? hp : oc.destination);
      const a = s.start, b = Math.min(plan.total, s.start + s.dur), cv = vCv(s), fx = s.vfx && s.vfx !== 'none' ? s.vfx : ''; let off = s.in;
      if (s.nr) { onProg && onProg('Taking out the background noise…'); const cl = await vClean(ab, id, s.in, span, s.nr); src.buffer = s.rev ? vReverseBuf(cl, 0, span) : cl; off = 0; }
      else if (s.rev) { src.buffer = vReverseBuf(ab, s.in, span); off = 0; } else if (fx) { src.buffer = vSliceBuf(ab, s.in, span); off = 0; } else src.buffer = ab;
      if (fx) src.buffer = await vVoiceFx(src.buffer, fx);
      if (cv) { const n = vCvHand(cv) ? VCN2 + 1 : 64, r = new Float32Array(n); for (let i = 0; i < n; i++) r[i] = clamp(vCurveRate(cv, i / (n - 1)) * sp, 0.05, 16); src.playbackRate.setValueCurveAtTime(r, a, s.dur); }
      else src.playbackRate.value = sp;
      vFades(g.gain, a, b, s.vol ?? (s.kind === 'talk' ? 1 : 0), s.fi, s.fo);
      src.start(a, off, cv ? vCurvePos(cv, (b - a) / s.dur) * span : (b - a) * sp);
    }
  }
  // voiceover through the same voice clean-up; sound effects as they are
  for (const a of V.audio) {
    let buf = V.abuf.get(a.id); if (!buf || a.t0 >= plan.total) continue;
    if (a.fx && a.fx !== 'none') buf = await vVoiceFx(buf, a.fx, VVFX_TAIL[a.fx] || 0);
    const src = oc.createBufferSource(), g = oc.createGain(); src.buffer = buf; src.connect(g); g.connect(a.kind === 'voice' ? hp : oc.destination);
    const ss = Math.min(a.ss || 0, Math.max(0, buf.duration - 0.01)), d = Math.max(0.01, Math.min(a.len ? vALen(a) : buf.duration - ss, plan.total - a.t0)); vFades(g.gain, a.t0, a.t0 + d, a.vol ?? 1, a.fi, a.fo);
    src.start(a.t0, ss, d);
  }
  const ducks = [...talkSegs.filter(s => (s.vol ?? 1) > 0).map(s => ({ start: s.start, dur: s.dur })), ...V.audio.filter(a => a.kind === 'voice' && V.abuf.get(a.id)).map(a => ({ start: a.t0, dur: vALen(a) }))].sort((a, b) => a.start - b.start);
  if (V.opt.music !== 'none' && level > 0) {
    onProg && onProg('Laying the music on the beat…');
    let mb = null, at = 0;
    if (V.opt.music === 'own' && V.music) { mb = V.music.buf; at = V.opt.songAt; } else if (V.opt.music !== 'own') mb = await renderMusic(V.opt.music, plan.total + 0.5);
    if (mb) {
      const src = oc.createBufferSource(), g = oc.createGain(); src.buffer = mb; src.connect(g); g.connect(oc.destination);
      const full = V.opt.mvol * level, low = V.opt.mvol * V.opt.duck * level; g.gain.setValueAtTime(ducks.length && ducks[0].start < 0.3 ? low : full, 0);
      // duck under each run of speech; come back up only for gaps longer than a second
      const runs = []; for (const s of ducks) { const l = runs[runs.length - 1]; if (l && s.start - l[1] < 1.0) l[1] = s.start + s.dur; else runs.push([s.start, s.start + s.dur]); }
      for (const [a, b] of runs) { if (a > 0.3) { g.gain.setValueAtTime(full, Math.max(0, a - 0.25)); g.gain.linearRampToValueAtTime(low, a); } g.gain.setValueAtTime(low, b); g.gain.linearRampToValueAtTime(full, Math.min(plan.total, b + 0.35)); }
      const end = plan.total, fadeAt = Math.max(0, end - 1.2), speaking = runs.some(([a, b]) => fadeAt >= a - 0.25 && fadeAt <= b + 0.35);
      g.gain.setValueAtTime(speaking ? low : full, fadeAt); g.gain.linearRampToValueAtTime(0.0001, end);
      src.start(0, Math.min(at, Math.max(0, mb.duration - 1)));
    }
  }
  const buf = await oc.startRendering();
  let peak = 0; for (let ch = 0; ch < 2; ch++) { const a = buf.getChannelData(ch); for (let i = 0; i < a.length; i++) { const v = Math.abs(a[i]); if (v > peak) peak = v; } }
  // a quiet-music export with no voice stays quiet instead of being turned back up
  // (only when music is all there is: with no music, level is 0, and multiplying by it wiped out the clips' own sound, Jan 2027)
  const own = rollSegs.length || V.audio.length, quiet = level > 0 && level < 1 && !ducks.length && V.opt.music !== 'none';
  const g = (peak > 0 ? Math.min(plan.plain || (quiet && own) ? 1 : 4, 0.93 / peak) : 1) * (quiet && !own ? level : 1); for (let ch = 0; ch < 2; ch++) { const a = buf.getChannelData(ch); for (let i = 0; i < a.length; i++) a[i] *= g; }
  V.mix = buf; V.mixKey = key; if (V.deaf.length) toast(vDeafMsg(), 6000); return buf;
}

/* ---------- post copy: a caption and a few hashtags, made from the transcript on the device ---------- */
/* ---------- post copy: caption + hashtags per app, from what the reel is about (words, place, date, language) ---------- */
V.trends = TRENDS_BUILTIN;
async function vLoadTrends() { // the Worker can serve a newer list (TRENDS_JSON) without an app release
  if (V.trendsLoaded) return; V.trendsLoaded = true;
  try { const r = await Promise.race([fetch('/api/trends'), sleep(3000).then(() => null)]); if (r?.ok) { const j = await r.json(); if (j?.max && j?.places) V.trends = j; } } catch (e) { }
}
const VPLAT = { reels: 'instagram', shorts: 'youtube', status: 'whatsapp', youtube: 'youtube', feed: 'instagram', square: 'instagram' };
const VPLAT_NAME = { instagram: 'Instagram', facebook: 'Facebook', youtube: 'YouTube', whatsapp: 'WhatsApp' };
const hasWord = (text, k) => k.includes(' ') ? text.includes(k) : new RegExp(`(^|[^a-z])${k.replace(/[^a-z0-9]/g, '')}([^a-z]|$)`).test(text);
function vWhen() { const ts = V.clips.filter(c => c.status === 'done' && c.time).map(c => c.time); return ts.length ? Math.max(...ts) : Date.now(); }
function vEvent(T, ms) {
  const d = new Date(ms), iso = d.toISOString().slice(0, 10), md = iso.slice(5);
  for (const e of T.events || []) {
    const on = e.from.length === 5 ? (e.from <= e.to ? md >= e.from && md <= e.to : md >= e.from || md <= e.to) : iso >= e.from && iso <= e.to;
    if (on) return e;
  }
  const m = d.getUTCMonth() + 1, s = (T.seasons || []).find(x => x.months.includes(m)); return s ? { n: 'season', tags: s.tags } : null;
}
function vPlace(T, text) {
  for (const p of T.places || []) if (p.k.some(k => hasWord(text, k))) return p;
  const g = V.clips.find(c => c.lat != null && c.lon != null); if (!g) return null;
  let best = null, bd = 60; for (const p of T.places || []) { const d = haversine(g.lat, g.lon, p.at[0], p.at[1]); if (d < bd) { bd = d; best = p; } } return best;
}
function vTags(platform, cap) {
  const T = V.trends, max = T.max?.[platform] ?? 5; if (!max) return { tags: [], why: [] };
  const text = [V.opt.hook, ...(cap?.lines || []).map(l => l.text), ...V.clips.map(c => c.name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' '))].join(' ').toLowerCase();
  const place = vPlace(T, text), ev = vEvent(T, vWhen()), topics = (T.topics || []).filter(t => t.k.some(k => hasWord(text, k)));
  const topic = topics.flatMap(t => t.tags), st = vTpl()?.tags || T.style?.[V.opt.style] || [], lang = cap?.lines?.length ? (T.lang?.[V.opt.lang] || []) : [], alw = T.always?.[platform] || [];
  const shorts = platform === 'youtube' && VPRESET[V.opt.preset].h > VPRESET[V.opt.preset].w;
  const first = platform === 'youtube' ? [shorts ? alw[0] : null, place?.tags[0], topic[0] || st[0]]
    : platform === 'facebook' ? [place?.tags[0], topic[0] || st[0], ev?.tags[0], alw[0]]
    : [place?.tags[0], topic[0], st[0], ev?.tags[0], lang[0]];
  const pool = [...first, ...topic.slice(1), ...st.slice(1), place?.tags[1], ev?.tags[1], ...alw, ...lang.slice(1)];
  const tags = [...new Set(pool.filter(Boolean).map(t => '#' + String(t).replace(/^#/, '').toLowerCase().replace(/[^\p{L}\p{N}_]/gu, '')).filter(t => t.length > 2))].slice(0, max);
  const why = [place && `place: ${place.n}`, ev && ev.n !== 'season' && ev.n, topics[0] && `topic: ${topics[0].k.find(k => hasWord(text, k))}`].filter(Boolean);
  return { tags, why };
}
function vPostCopy(plan, cap, platform = VPLAT[V.opt.preset] || 'instagram') {
  const st = VSTYLE[V.opt.style], hook = (V.opt.hook || st.hook || '').trim();
  const text = (cap?.lines || []).map(l => l.text).join(' ').replace(/\s+/g, ' ').trim();
  let first = (text.match(/^[\s\S]*?[.!?।](?=\s)/) || [text])[0] || ''; // no lookbehind: iOS 16.3 and older can't even load a script that has one if (first.length > 140) first = first.slice(0, 140).replace(/\s+\S*$/, '') + '…';
  const { tags } = vTags(platform, cap);
  const credit = V.opt.music === 'own' ? songCredit(V.music?.lib) : '';
  return [hook, first && first !== hook ? first : '', credit, tags.join(' ')].filter(Boolean).join('\n\n');
}
/* keep whatever the creator typed, swap only the hashtag line for another app */
function vSwapTags(text, platform, cap) {
  const lines = String(text).replace(/\s+$/, '').split('\n'); while (lines.length && /^(\s*#[\p{L}\p{N}_]+\s*)+$/u.test(lines[lines.length - 1])) lines.pop();
  while (lines.length && !lines[lines.length - 1].trim()) lines.pop();
  const { tags } = vTags(platform, cap); return tags.length ? lines.join('\n') + '\n\n' + tags.join(' ') : lines.join('\n');
}
function vSrt(cap) {
  const ts = s => { const ms = Math.round(s * 1000), h = Math.floor(ms / 36e5), m = Math.floor(ms / 6e4) % 60, x = Math.floor(ms / 1000) % 60; return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(x).padStart(2, '0')},${String(ms % 1000).padStart(3, '0')}`; };
  return cap.lines.map((l, i) => `${i + 1}\n${ts(l.t0)} --> ${ts(l.t1)}\n${l.text}\n`).join('\n');
}
