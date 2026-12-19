/* ---------- sound moments: laughter, a spoken line, waves or a cheer, found in the trip's clips on this device ----------
   Each clip's sound is decoded once (16 kHz mono), measured in 32 ms frames (loudness, how noisy or tonal it is, where
   its energy sits) and the loud stretches are sorted into moments. These are guesses, so they are shown as
   "Sounds like…" and the person can rename, mute or keep each one. In the reel, kept moments play their own sound and
   the music dips under them (ducking). Optional voice cleanup: rumble cut, clearer voice, levels evened out.
   Nothing is removed for good: a muted moment can be turned back on, and the clip file never changes. */
const AU_V = 1;
const SND_KIND = { laugh: 'Sounds like laughter', speech: 'Sounds like someone speaking', crowd: 'Sounds like a cheer or crowd', nature: 'Sounds like waves or wind', other: 'Other sound' };
const SND_WHY = { laugh: 'Keeps a moment that sounds like laughter', speech: 'Keeps a moment that sounds like someone speaking', crowd: 'Keeps a moment that sounds like a cheer', nature: 'Keeps the sound of the place (waves or wind)' };
const SND_SHORT = { laugh: 'Laughter', speech: 'Someone speaking', crowd: 'Cheer or crowd', nature: 'Waves or wind', other: 'Other sound' };
const SND_ICON = { laugh: '😂', speech: '💬', crowd: '🙌', nature: '🌊', other: '🔊' };

function sndFft(re, im) { // in place, radix 2
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) {
    const a = -2 * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr; re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti; const nr = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = nr; } }
  }
}
/* frame features: dB, spectral flatness (0 tonal .. 1 noise), centroid (Hz), share of energy below 300 Hz, voicing */
function sndFrames(pcm, sr = 16000) {
  const N = 512, hop = 256, n = Math.max(0, Math.floor((pcm.length - N) / hop) + 1), win = new Float32Array(N).map((_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)));
  const db = new Float32Array(n), fl = new Float32Array(n), ce = new Float32Array(n), lo = new Float32Array(n), vo = new Float32Array(n), re = new Float32Array(N), im = new Float32Array(N);
  const b300 = Math.round(300 / sr * N), b80 = Math.round(80 / sr * N), b4k = Math.round(4000 / sr * N);
  for (let f = 0; f < n; f++) {
    let e = 0; for (let i = 0; i < N; i++) { const x = pcm[f * hop + i]; re[i] = x * win[i]; im[i] = 0; e += x * x; }
    db[f] = 10 * Math.log10(e / N + 1e-10);
    sndFft(re, im);
    let sum = 0, lg = 0, cw = 0, low = 0, cnt = 0;
    for (let k = b80; k < b4k; k++) { const p = re[k] * re[k] + im[k] * im[k] + 1e-12; sum += p; lg += Math.log(p); cw += p * k; if (k < b300) low += p; cnt++; }
    fl[f] = Math.exp(lg / cnt) / (sum / cnt); ce[f] = cw / sum * sr / N; lo[f] = low / sum;
    // voicing: a clear repeating period between 80 and 400 Hz (normalised autocorrelation on the raw frame)
    let best = 0; const s0 = f * hop; let r0 = 0; for (let i = 0; i < 400; i++) r0 += pcm[s0 + i] ** 2;
    if (r0 > 1e-7) for (let lag = 40; lag <= 200; lag += 2) { let r = 0, r1 = 0; for (let i = 0; i < 300; i++) { r += pcm[s0 + i] * pcm[s0 + i + lag]; r1 += pcm[s0 + i + lag] ** 2; } const v = r / Math.sqrt(r0 * 0.75 * r1 + 1e-12); if (v > best) best = v; }
    vo[f] = best;
  }
  return { db, fl, ce, lo, vo, n, dt: hop / sr };
}
/* peaks of the loudness curve per second (syllables, laugh pulses) and how regular they are */
function sndPulses(db, a, b, dt) {
  const sm = []; for (let i = a; i < b; i++) sm.push((db[i - 1] ?? db[i]) * 0.25 + db[i] * 0.5 + (db[i + 1] ?? db[i]) * 0.25);
  const pk = []; for (let i = 2; i < sm.length - 2; i++) { if (sm[i] >= sm[i - 1] && sm[i] > sm[i + 1] && sm[i] >= sm[i - 2] && sm[i] >= sm[i + 2]) { let lmin = sm[i]; for (let j = i; j >= Math.max(0, i - 8); j--) lmin = Math.min(lmin, sm[j]); let rmin = sm[i]; for (let j = i; j <= Math.min(sm.length - 1, i + 8); j++) rmin = Math.min(rmin, sm[j]); if (sm[i] - Math.max(lmin, rmin) > 5) pk.push(i); } }
  const iv = pk.slice(1).map((p, k) => (p - pk[k]) * dt), mu = iv.reduce((s, x) => s + x, 0) / (iv.length || 1), sd = Math.sqrt(iv.reduce((s, x) => s + (x - mu) ** 2, 0) / (iv.length || 1));
  return { rate: pk.length / Math.max(0.01, (b - a) * dt), cv: iv.length > 1 ? sd / (mu || 1) : 1 };
}
/* find the moments in one clip's sound */
function sndMoments(pcm, sr = 16000) {
  const F = sndFrames(pcm, sr), { db, fl, ce, lo, vo, n, dt } = F, out = [];
  if (n < 20) return { ev: out, quiet: true };
  const srt = [...db].sort((a, b) => a - b), q = f => srt[Math.floor(f * (srt.length - 1))];
  const floor = q(0.1), peak = q(0.97), range = peak - floor, dur = pcm.length / sr;
  if (peak < -48) return { ev: out, quiet: true }; // nearly silent clip
  const avg = (arr, a, b) => { let s = 0; for (let i = a; i < b; i++) s += arr[i]; return s / Math.max(1, b - a); };
  // steady ambience over most of the clip (sea, wind, rain): noisy, low or mid, swelling slowly
  const noisy = avg(fl, 0, n) > 0.28 && avg(vo, 0, n) < 0.55 && range < 22;
  if (noisy && dur >= 3) {
    // the swell: loudness smoothed over ~1 s should rise and fall by a few dB
    const w = Math.round(1 / dt), env = []; for (let i = 0; i + w <= n; i += Math.round(w / 4)) env.push(avg(db, i, i + w));
    const sw = Math.max(...env) - Math.min(...env), cen = avg(ce, 0, n);
    if (sw > 3 && cen < 2600) {
      const L = Math.min(n, Math.round(4 / dt)); let bi = 0, bs = -Infinity; for (let i = 0; i + L <= n; i += 4) { const v = avg(db, i, i + L); if (v > bs) { bs = v; bi = i; } }
      out.push({ k: 'nature', t: +(bi * dt).toFixed(2), d: +(L * dt).toFixed(2), c: +clamp(0.4 + sw / 20 + (avg(lo, 0, n) > 0.25 ? 0.1 : 0), 0, 0.85).toFixed(2), lv: +bs.toFixed(1) });
    }
  }
  // loud stretches standing out from the background
  const thr = floor + Math.max(8, 0.4 * range), regs = []; let s = -1, gap = 0;
  for (let i = 0; i <= n; i++) {
    const on = i < n && db[i] > thr;
    if (on) { if (s < 0) s = i; gap = 0; } else if (s >= 0) { gap++; if (gap * dt > 0.3 || i === n) { regs.push([s, i - gap + 1]); s = -1; gap = 0; } }
  }
  for (const [a, b0] of regs) {
    const b = Math.min(n, b0), d = (b - a) * dt; if (d < 0.45) continue;
    const vf = avg(vo, a, b), fla = avg(fl, a, b), cen = avg(ce, a, b), lv = avg(db, a, b), { rate, cv } = sndPulses(db, a, b, dt);
    const voiced = vf > 0.55 && fla < 0.3;
    let k = 'other', c = 0.3;
    if (voiced && rate >= 3.2 && rate <= 9 && cv < 0.35 && d <= 6) { k = 'laugh'; c = 0.45 + 0.3 * (1 - cv / 0.35) + (vf > 0.7 ? 0.1 : 0); }
    else if (voiced && rate >= 1.5 && rate <= 7.5) { k = 'speech'; c = 0.45 + 0.25 * clamp((vf - 0.55) / 0.3, 0, 1) + (d >= 1 ? 0.1 : 0); }
    else if (noisy && !voiced) continue; // a louder wave in the ambience, already covered
    else if (!voiced && vf < 0.45 && fla > 0.22 && cen > 900 && d >= 1) { k = 'crowd'; c = 0.45 + 0.3 * clamp((fla - 0.22) / 0.3, 0, 1); }
    if (k === 'other' && (d < 0.8 || lv < -40)) continue;
    // a spoken line is kept whole; others get a little air around them
    const pad = k === 'speech' ? 0.25 : 0.15, t = Math.max(0, a * dt - pad), e = Math.min(dur, b * dt + pad);
    out.push({ k, t: +t.toFixed(2), d: +Math.min(8, e - t).toFixed(2), c: +clamp(c, 0, 0.9).toFixed(2), lv: +lv.toFixed(1) });
  }
  // the clearest three, in time order
  const keep = out.sort((x, y) => y.c - x.c || y.lv - x.lv).slice(0, 3).sort((x, y) => x.t - y.t);
  return { ev: keep, quiet: false };
}

/* ---------- analysis queue: runs in the background while the person reviews ---------- */
const sndUsable = it => it.type === 'video' && it.status === 'done' && !it.excluded;
async function sndAnalyze(it) {
  const blob = await getBlob(it); if (!blob) throw new Error('clip not available');
  // a background check, so on an iPhone only clips up to ~120 MB (a couple of minutes of 4K) are read whole into memory
  const pcm = await vDecodePcm(blob, IOS ? 120e6 : 0);
  const r = sndMoments(pcm, 16000); it.au = { v: AU_V, ev: r.ev, quiet: r.quiet }; // it.au.ev[i].use: undefined = suggested, true/false = the person's choice
}
async function runSoundCheck(P) {
  if (S.sndRun || !P) return; const todo = ready(P).filter(i => i.type === 'video' && i.au?.v !== AU_V && !i.auErr); if (!todo.length) return;
  S.sndRun = { done: 0, total: todo.length }; paintSnd();
  for (const it of todo) {
    if (S.project !== P) break;
    if (heavySkipped('snd', it.id)) it.auErr = 'skipped: too heavy for this phone';
    else try { await heavyStep('snd', it.id, () => sndAnalyze(it)); } catch (e) { it.auErr = String(e.message || e).slice(0, 80); }
    S.sndRun.done++; paintSnd(); if (S.project === P) saveProject(); await idle();
  }
  S.sndRun = null; if (S.project === P) { saveProject(); if (S.view === 'review' && !S.player) refreshKeep(); }
}
const sndOn = (P, e) => P.settings.moments !== false && (e.use ?? (e.k !== 'other' && e.c >= 0.45));
const sndAll = P => ready(P).filter(i => i.type === 'video' && !i.excluded && i.au?.ev?.length).flatMap(it => it.au.ev.map((e, i) => ({ it, e, i })));
/* the moment a clip's reel window should hold (first kept one, loudest wins) */
const sndKey = (P, it) => { const l = (it.au?.ev || []).filter(e => sndOn(P, e)); return l.length ? l.reduce((a, b) => (b.c > a.c ? b : a)) : null; };
/* does this part of a clip hold a kept moment? returns how loud the clip sound should be there (0 = muted) */
function sndLevelAt(P, id, a, b) {
  const it = itemById(id); if (!it?.au?.ev) return 0;
  return it.au.ev.some(e => sndOn(P, e) && e.t < b - 0.15 && e.t + e.d > a + 0.15) ? 1 : 0;
}
function paintSnd() { const el = $('#sndprog'); if (!el) return; const r = S.sndRun; el.innerHTML = r ? `<p class="small muted">Listening to your clips for laughter, voices and sea sounds… ${r.done} of ${r.total}</p>` : ''; }

/* ---------- the panel on the review screen ---------- */
function sndHTML(P) {
  const clips = ready(P).filter(i => i.type === 'video' && !i.excluded); if (!clips.length) return '';
  const all = sndAll(P), st = P.settings, on = st.moments !== false, errs = clips.filter(i => i.auErr).length, kept = all.filter(x => sndOn(P, x.e)).length;
  const lvl = Math.round((st.duck ?? 0.25) * 100);
  return `<details class="sndp" ${S.sndOpen ? 'open' : ''} id="sndDet"><summary><b>Sound moments</b> <span class="small muted">${S.sndRun ? 'listening…' : all.length ? `${kept} of ${all.length} kept` : 'none found'}</span></summary>
    <div id="sndprog">${S.sndRun ? `<p class="small muted">Listening to your clips for laughter, voices and sea sounds… ${S.sndRun.done} of ${S.sndRun.total}</p>` : ''}</div>
    ${!S.sndRun && !all.length ? `<p class="small muted"><span>No clear laughter, voices or sea sounds were found in your clips.</span>${errs ? ` <span>${plural(errs, 'clip')} couldn’t be read here.</span>` : ''} <span>You can still keep all clip sound: choose “Music + clip sound” under Sound.</span></p>` : ''}
    ${all.length ? `<p class="small muted">Found on this device. These are guesses: rename, listen, or switch any of them off. In the reel the music dips while they play.</p>
    <label class="sw"><input type="checkbox" data-chg="sndAllOn" ${on ? 'checked' : ''}> Play kept moments’ own sound in the reel</label>
    <div class="sndl">${all.map(({ it, e, i }) => `<div class="snd ${sndOn(P, e) ? '' : 'off'}">
      <button class="sth" data-act="sndPlay" data-id="${it.id}" data-i="${i}" aria-label="Listen">${img(it.id)}<span>▶</span></button>
      <div class="sdx"><select data-chg="sndKind" data-id="${it.id}" data-i="${i}" aria-label="What this sound is">${Object.keys(SND_KIND).map(k => `<option value="${k}" ${e.k === k ? 'selected' : ''}>${SND_ICON[k]} ${SND_SHORT[k]}</option>`).join('')}</select>
      <span class="small muted"><span>${e.use == null && e.c < 0.55 ? 'Our guess, not sure' : 'Our guess'}</span> · <span data-noi18n>${esc(it.name)} · ${e.t.toFixed(1)}–${(e.t + e.d).toFixed(1)}s</span></span>
</div>
      <label class="sw sm"><input type="checkbox" data-chg="sndUse" data-id="${it.id}" data-i="${i}" ${sndOn(P, e) ? 'checked' : ''} ${on ? '' : 'disabled'}> Keep</label></div>`).join('')}</div>
    <label class="small muted">Music under moments · ${lvl}%<input type="range" min="0" max="80" step="5" value="${lvl}" data-chg="sndDuck" aria-label="Music level under sound moments"></label>
    <label class="small muted">Moment sound · ${Math.round((st.momVol ?? 1) * 100)}%<input type="range" min="40" max="150" step="10" value="${Math.round((st.momVol ?? 1) * 100)}" data-chg="sndVol" aria-label="Sound moment level"></label>` : ''}
    ${clips.length ? `<label class="sw"><input type="checkbox" data-chg="voiceClean" ${st.voiceClean ? 'checked' : ''} ${window.DynamicsCompressorNode ? '' : 'disabled'}>  <span>Voice cleanup (less rumble and wind, clearer voices, even levels)</span>${window.DynamicsCompressorNode ? '' : ' <span>Not supported in this browser</span>'}</label>` : ''}
    ${all.length ? '<p class="small muted">Press Play preview to hear the mix.</p>' : ''}
  </details>`;
}
A.sndAllOn = (d, el) => { const P = S.project; P.settings.moments = el.checked; S.sndOpen = true; saveProject(); refreshKeep(); };
A.sndUse = (d, el) => { const e = itemById(d.id)?.au?.ev?.[+d.i]; if (!e) return; e.use = el.checked; S.sndOpen = true; dropRendered(); saveProject(); refreshKeep(); toast(el.checked ? 'Moment kept in the reel' : 'Moment muted · switch it back on any time'); };
A.sndKind = (d, el) => { const e = itemById(d.id)?.au?.ev?.[+d.i]; if (!e) return; e.k = el.value; e.c = Math.max(e.c, 0.6); saveProject(); };
A.sndDuck = (d, el) => { S.project.settings.duck = +el.value / 100; S.sndOpen = true; saveProject(); dropRendered(); refreshKeep(); };
A.sndVol = (d, el) => { S.project.settings.momVol = +el.value / 100; S.sndOpen = true; saveProject(); dropRendered(); refreshKeep(); };
A.voiceClean = (d, el) => { S.project.settings.voiceClean = el.checked; S.sndOpen = true; saveProject(); dropRendered(); toast(el.checked ? 'Voice cleanup on' : 'Voice cleanup off'); };
/* listen to one moment on its own (with cleanup if it's on) */
A.sndPlay = async d => {
  const it = itemById(d.id), e = it?.au?.ev?.[+d.i]; if (!e) return; stopPreview(); sndStop();
  const blob = await getBlob(it).catch(() => null); if (!blob) return toast('This clip isn’t available on this device');
  const v = takeVideo(), url = URL.createObjectURL(blob); v.src = url; v.muted = false;
  const ac = takeAC(); let chain = null;
  try { if (!v._wired) { const src = ac.createMediaElementSource(v); v._wired = ac; chain = voiceChain(ac, src, S.project.settings.voiceClean); chain.connect(ac.destination); } } catch (er) { }
  S.sndPv = { v, url, ac };
  try { await vidReady(v); v.currentTime = e.t; await once(v, 'seeked', 4000).catch(() => { }); await v.play(); } catch (er) { sndStop(); return toast('This clip can’t play here'); }
  S.sndPv.timer = setTimeout(sndStop, e.d * 1000 + 150);
};
function sndStop() { const p = S.sndPv; if (!p) return; S.sndPv = null; clearTimeout(p.timer); try { p.v.pause(); } catch (e) { } giveVideo(p.v); URL.revokeObjectURL(p.url); if (p.ac && p.ac.state !== 'closed') p.ac.close().catch(() => { }); }
/* voice cleanup: cut rumble and wind below ~90 Hz, lift voice presence, tame harsh hiss, even out levels */
function voiceChain(ac, src, on) {
  if (!on) return src;
  const hp = ac.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 90; hp.Q.value = 0.7;
  const lo = ac.createBiquadFilter(); lo.type = 'lowshelf'; lo.frequency.value = 220; lo.gain.value = -3;
  const pr = ac.createBiquadFilter(); pr.type = 'peaking'; pr.frequency.value = 3000; pr.Q.value = 1; pr.gain.value = 3.5;
  const hi = ac.createBiquadFilter(); hi.type = 'highshelf'; hi.frequency.value = 9000; hi.gain.value = -4;
  const cp = ac.createDynamicsCompressor(); cp.threshold.value = -26; cp.knee.value = 10; cp.ratio.value = 3.5; cp.attack.value = 0.008; cp.release.value = 0.2;
  const mk = ac.createGain(); mk.gain.value = 1.5;
  src.connect(hp); hp.connect(lo); lo.connect(pr); pr.connect(hi); hi.connect(cp); cp.connect(mk); return mk;
}
Object.assign(window.TripEdit, { sndMoments, sndFrames, runSoundCheck, sndAll, sndOn }); // handy for testing
