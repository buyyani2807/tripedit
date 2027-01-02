/* ---------- Video editor and Reel Studio: filter strength, steady clips, noise removal ----------
   All on the device. A clip on the timeline carries only the choice (seg.lookAmt, seg.stab, seg.nr). */

/* ----- filters: how strong, and drawing them on phones whose canvas ignores ctx.filter ----- */
const CF_ID = { brightness: 1, contrast: 1, saturate: 1, sepia: 0, grayscale: 0, 'hue-rotate': 0 }; // the value at which each one does nothing
const cfParse = s => [...String(s || '').matchAll(/([a-z-]+)\(\s*(-?[\d.]+)(deg|%)?\s*\)/g)].map(m => [m[1], m[3] === '%' ? m[2] / 100 : +m[2]]).filter(f => f[0] in CF_ID);
const lookMix = (f, a) => a >= 0.995 || f === 'none' ? f : cfParse(f).map(([k, v]) => `${k}(${+(CF_ID[k] + (v - CF_ID[k]) * a).toFixed(3)}${k === 'hue-rotate' ? 'deg' : ''})`).join(' ');
/* Safari on iPhones has drawn canvases without their filter, so what this browser does is tried on one pixel, once */
let cfWorks = null;
function ctxFilterOK() {
  if (window.TripEditGL === true) return false; // tests
  if (cfWorks == null) { try { const c = canvasOf(4, 4), x = c.getContext('2d'); if (!('filter' in x)) cfWorks = false; else { x.filter = 'grayscale(1)'; x.fillStyle = '#f00'; x.fillRect(0, 0, 4, 4); const d = x.getImageData(1, 1, 1, 1).data; cfWorks = Math.abs(d[0] - d[1]) < 12; } freeCanvas(c); } catch (e) { cfWorks = true; } }
  return cfWorks;
}
// one filter step as a 3x3 colour matrix (rows) plus an offset, as in the CSS filter spec
function cfMat([k, v]) {
  if (k === 'brightness') return [[v, 0, 0, 0, v, 0, 0, 0, v], 0];
  if (k === 'contrast') return [[v, 0, 0, 0, v, 0, 0, 0, v], 0.5 - v / 2];
  const lerp = (a, b, t) => a.map((x, i) => x + (b[i] - x) * t), I = [1, 0, 0, 0, 1, 0, 0, 0, 1], G = [0.213, 0.715, 0.072, 0.213, 0.715, 0.072, 0.213, 0.715, 0.072];
  if (k === 'saturate') return [lerp(G, I, v), 0];
  if (k === 'grayscale') return [lerp(I, [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722], clamp(v, 0, 1)), 0];
  if (k === 'sepia') return [lerp(I, [0.393, 0.769, 0.189, 0.349, 0.686, 0.168, 0.272, 0.534, 0.131], clamp(v, 0, 1)), 0];
  const a = v * Math.PI / 180, c = Math.cos(a), s = Math.sin(a), C = [0.787, -0.715, -0.072, -0.213, 0.285, -0.072, -0.213, -0.715, 0.928], S = [-0.213, -0.715, 0.928, 0.143, 0.140, -0.283, -0.787, 0.715, 0.072];
  return [G.map((g, i) => g + C[i] * c + S[i] * s), 0];
}
/* draws a picture or video frame through the filter on the graphics chip and returns the canvas to use in its place
   (one shared canvas, so use it before the next call). Null when it can't: the plain picture is drawn, as before. */
const CGL = { gl: null, bad: 0 };
function gradeGL(src, f, lut) {
  const steps = cfParse(f).slice(0, 10), sw = srcW(src), sh = srcH(src); if (!steps.length && !lut || !sw || CGL.bad > 2) return null;
  try {
    let { gl } = CGL;
    if (!gl || gl.isContextLost()) {
      const c = CGL.c = document.createElement('canvas'); gl = CGL.gl = c.getContext('webgl', { alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true, antialias: false }); if (!gl) throw new Error('no webgl');
      const mk = (t, s) => { const o = gl.createShader(t); gl.shaderSource(o, s); gl.compileShader(o); return o; }, p = gl.createProgram();
      gl.attachShader(p, mk(gl.VERTEX_SHADER, 'attribute vec2 a;varying vec2 u;void main(){u=vec2(a.x*.5+.5,.5-a.y*.5);gl_Position=vec4(a,0.,1.);}'));
      gl.attachShader(p, mk(gl.FRAGMENT_SHADER, 'precision highp float;varying vec2 u;uniform sampler2D s;uniform mat3 m[10];uniform float o[10];uniform int n;uniform sampler2D l;uniform float la;vec3 L(vec3 c,float b){return texture2D(l,vec2((c.r*16.+.5)/17.,(b*17.+c.g*16.+.5)/289.)).rgb;}void main(){vec4 p=texture2D(s,u);vec3 c=p.rgb;if(la>0.){float z=c.b*16.,b=min(floor(z),15.);c=mix(c,mix(L(c,b),L(c,b+1.),z-b),la);}for(int i=0;i<10;i++){if(i>=n)break;c=clamp(m[i]*c+o[i],0.,1.);}gl_FragColor=vec4(c*p.a,p.a);}'));
      gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('shader'); gl.useProgram(p);
      gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, 'a'); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
      for (const unit of [gl.TEXTURE1, gl.TEXTURE0]) { gl.activeTexture(unit); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v); }
      CGL.lut = null; gl.uniform1i(gl.getUniformLocation(p, 'l'), 1);
      CGL.u = { m: gl.getUniformLocation(p, 'm'), o: gl.getUniformLocation(p, 'o'), n: gl.getUniformLocation(p, 'n'), la: gl.getUniformLocation(p, 'la') };
    }
    const k = Math.min(1, (CGL.max || 1920) / Math.max(sw, sh)), w = Math.max(2, Math.round(sw * k)), h = Math.max(2, Math.round(sh * k)), c = CGL.c; if (c.width !== w || c.height !== h) { c.width = w; c.height = h; } gl.viewport(0, 0, w, h);
    if (lut && CGL.lut !== lut.l.d) { gl.activeTexture(gl.TEXTURE1); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, LOOK_N, LOOK_N * LOOK_N, 0, gl.RGB, gl.UNSIGNED_BYTE, lookBytes(lut.l)); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4); gl.activeTexture(gl.TEXTURE0); CGL.lut = lut.l.d; }
    gl.uniform1f(CGL.u.la, lut ? lut.a : 0); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src);
    const M = new Float32Array(90), O = new Float32Array(10); steps.forEach((st, i) => { const [m, o] = cfMat(st); O[i] = o; for (let r = 0; r < 3; r++) for (let q = 0; q < 3; q++) M[i * 9 + q * 3 + r] = m[r * 3 + q]; });
    gl.uniformMatrix3fv(CGL.u.m, false, M); gl.uniform1fv(CGL.u.o, O); gl.uniform1i(CGL.u.n, steps.length); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    if (gl.getError()) throw new Error('draw'); return c;
  } catch (e) { CGL.bad++; CGL.gl = null; console.warn('filter', e.message); return null; }
}
/* what to draw and which canvas filter to ask for: [src, f] where the canvas can filter, else the filtered picture and 'none'.
   The picture may be the shared canvas above, so draw it before the next call, and measure crops on it (it can be smaller). */
/* lut: {l: a .cube colour look, a: strength}; always drawn here, as no canvas filter can do it */
function gradeFor(src, f, lut) { if (lut) { const g = gradeGL(src, f, lut); return g ? [g, 'none'] : [lutCPU(src, lut), ctxFilterOK() && f || 'none']; } const g = f && f !== 'none' && !ctxFilterOK() && gradeGL(src, f); return g ? [g, 'none'] : [src, f || 'none']; }
const vLookAmt = s => clamp(s?.lookAmt ?? 1, 0, 1);
const vLookSld = s => s.look && s.look !== 'auto' && s.look !== 'none' ? vSld('Strength', 'vcLook', 'vLookN', 'lookAmt', 0, 1, 0.05, vLookAmt(s), Math.round(vLookAmt(s) * 100) + '%') : '';
A.vLookN = (d, el) => { const s = vCur(); if (!s) return; vLive(el); s.lookAmt = +el.value; const l = $('#vcLook'); if (l) l.textContent = Math.round(s.lookAmt * 100) + '%'; V.poster?.frame(V.tlT || 0, false); };

/* ----- steady shaky clips (the same measuring as Trip highlights, src/stabilize.js) ----- */
const VST = { run: null, k: 0, n: 0, pct: 0 };
const vStabOK = c => c?.stab?.v === STAB_V && !c.stab.err;
// where the picture is shifted at source time t, and how much closer it is cropped; null when there is nothing to steady
function vStabAt(seg, c, t) { return seg.stab && vStabOK(c) && c.stab.shake >= STAB_MIN ? { o: stabAt(c.stab, t), z: c.stab.z } : null; }
function vStabNeed() {
  const want = new Map();
  for (const s of V.plan?.segs || []) { const c = s.stab && vClip(s.clip); if (!c || c.kind === 'photo' || c.stab?.err) continue; const a = s.in, b = s.frz ? s.in : s.in + s.dur * (s.sp || 1), w = want.get(c) || [a, b]; want.set(c, [Math.min(w[0], a), Math.max(w[1], b)]); }
  return [...want].filter(([c, [a, b]]) => !(vStabOK(c) && c.stab.t0 <= a + 0.05 && c.stab.t1 >= Math.min(b, c.dur) - 0.1)).map(([c, [a, b]]) => ({ c, a: c.dur <= 30 ? 0 : Math.max(0, a - 0.5), b: c.dur <= 30 ? c.dur : Math.min(c.dur, b + 0.5) }));
}
const vStabTxt = c => VST.run ? `Checking the shake… ${Math.round(VST.pct * 100)}%` : c?.stab?.err ? 'This clip couldn’t be checked on this phone.' : !vStabOK(c) ? 'Takes out the shake from walking or an unsteady hand. The picture is cropped in a little to make room.' : c.stab.shake < STAB_MIN ? 'This clip is already steady, so it is left as it is.' : 'Steadied. The picture is cropped in a little to make room.';
function vStabPaint() { const el = $('#vStabTxt'); if (el) el.textContent = vStabTxt(vClip(vCur()?.clip)); }
/* checks the clips that ask for it, one at a time; stops when the edit is closed or the switch goes off */
function vStabRun() {
  if (VST.run || !vStabNeed().length) return VST.run || Promise.resolve();
  return VST.run = (async () => {
    for (let job; (job = vStabNeed()[0]);) {
      VST.pct = 0; vStabPaint(); const { c, a, b } = job;
      try { const r = await stabAnalyze(c.file, a, b, k => { VST.pct = k; vStabPaint(); return V.clips.includes(c) && V.plan?.segs.some(s => s.stab && s.clip === c.id); }); if (r) c.stab = r; }
      catch (e) { console.warn('steadying', e); c.stab = { v: STAB_V, err: 1, t0: a, t1: b, shake: 0 }; }
    }
  })().finally(() => { VST.run = null; vStabPaint(); V.out = null; V.poster?.frame(V.tlT || 0, false); });
}
function vStabPanel(s, c) {
  if (c?.kind === 'photo') return '<div class="tlopt"><p class="small muted">Photos don’t shake. Pick a video clip.</p></div>';
  return `<div class="tlopt">${vChips('vStab', 'stab', { off: 'Off', on: 'Steady' }, s.stab ? 'on' : 'off')}<p class="small muted" id="vStabTxt" role="status">${vStabTxt(c)}</p><div class="row"><button class="btn sm ghost" data-act="vSetAll" data-k="stab">Same for all clips</button></div></div>`;
}
A.vStab = d => { const c = vClip(vCur()?.clip); if (d.v === 'on' && c?.stab?.err) delete c.stab; vEdit(P => { const s = P.segs[V.sel]; if (d.v === 'on') s.stab = true; else delete s.stab; }); };

/* ----- noise removal in a clip's own sound ----- */
const VNR = { off: 'Off', light: 'Light', strong: 'Strong' }, VNR_FLOOR = { light: 0.32, strong: 0.1 }, vnrKeep = new Map();
/* steady background noise (fan, AC, traffic hum, wind hiss) measured per pitch from the quietest fifth of the clip, then turned
   down wherever nothing louder is on top of it (Wiener gain with decision-directed smoothing, which avoids watery leftovers) */
async function vDenoise(ab, level) {
  const N = 1024, H = 512, B = N / 2 + 1, floor = VNR_FLOOR[level] || 0.32, over = level === 'strong' ? 1.6 : 1.1, win = Float32Array.from({ length: N }, (_, i) => Math.sin(Math.PI * (i + 0.5) / N));
  const out = new AudioBuffer({ length: ab.length, numberOfChannels: ab.numberOfChannels, sampleRate: ab.sampleRate }), re = new Float32Array(N), im = new Float32Array(N); let beat = performance.now();
  const rest = async () => { if (performance.now() - beat > 40) { await sleep(0); beat = performance.now(); } };
  for (let ch = 0; ch < ab.numberOfChannels; ch++) {
    const x = ab.getChannelData(ch), y = out.getChannelData(ch), T = Math.ceil(x.length / H) + 1;
    const load = t => { const at = (t - 1) * H; for (let i = 0; i < N; i++) { const k = at + i; re[i] = k >= 0 && k < x.length ? x[k] * win[i] : 0; im[i] = 0; } sndFft(re, im); };
    // the noise: up to 400 moments spread over the clip, silent ones left out
    const step = Math.max(1, Math.floor(T / 400)), pw = [];
    for (let t = 1; t < T - 1; t += step) { load(t); const p = new Float32Array(B); let e = 0; for (let k = 0; k < B; k++) e += p[k] = re[k] * re[k] + im[k] * im[k]; if (e > 1e-7) pw.push(p); await rest(); }
    if (pw.length < 8) { y.set(x); continue; }
    const raw = new Float32Array(B), nz = new Float32Array(B), col = new Float32Array(pw.length);
    for (let k = 0; k < B; k++) { for (let j = 0; j < pw.length; j++) col[j] = pw[j][k]; col.sort(); raw[k] = col[Math.floor(pw.length * 0.2)] / 0.223; }
    for (let k = 0; k < B; k++) { let s = 0, n = 0; for (let j = Math.max(0, k - 1); j <= Math.min(B - 1, k + 1); j++) { s += raw[j]; n++; } nz[k] = Math.max(1e-12, s / n * over); }
    const G = new Float32Array(B).fill(1), post = new Float32Array(B).fill(1);
    for (let t = 0; t < T; t++) {
      load(t);
      for (let k = 0; k < B; k++) {
        const g0 = (re[k] * re[k] + im[k] * im[k]) / nz[k], pr = 0.96 * G[k] * G[k] * post[k] + 0.04 * Math.max(0, g0 - 1); post[k] = g0; const g = Math.max(floor, pr / (1 + pr)); G[k] = g;
        re[k] *= g; im[k] *= -g; if (k && k < N / 2) { re[N - k] = re[k]; im[N - k] = -im[k]; } // conjugated, so the forward FFT turns it back
      }
      sndFft(re, im); const at = (t - 1) * H; for (let i = 0; i < N; i++) { const k = at + i; if (k >= 0 && k < x.length) y[k] += re[i] / N * win[i]; }
      await rest();
    }
  }
  return out;
}
/* a clip's piece with the noise out; kept, so changing the volume or the music doesn't work it out again */
async function vClean(ab, id, from, span, level) {
  const key = [id, from.toFixed(3), span.toFixed(3), level, ab.sampleRate].join('|'); let b = vnrKeep.get(key); if (b) return b;
  b = await vDenoise(vSliceBuf(ab, from, span), level); vnrKeep.set(key, b); let n = 0; for (const [k, v] of [...vnrKeep].reverse()) { n += v.length * v.numberOfChannels; if (n > 48e6 && k !== key) vnrKeep.delete(k); } return b; // about 190 MB at most
}
function vNrPanel(s, c) {
  if (c?.kind === 'photo') return '<div class="tlopt"><p class="small muted">Photos have no sound. Pick a video clip.</p></div>';
  const vol = s.vol ?? (s.kind === 'talk' ? 1 : 0);
  return `<div class="tlopt">${vChips('vNr', 'nr', VNR, s.nr || 'off')}<p class="small muted">Turns down steady background noise: fan, AC, traffic, wind hiss. Best for talking. Music in the clip can sound thinner. Press play to hear it.</p>${vol > 0 ? '' : '<p class="small muted">This clip’s sound is off. Turn it up under Volume.</p>'}<div class="row"><button class="btn sm ghost" data-act="vSetAll" data-k="nr">Same for all clips</button></div></div>`;
}
A.vNr = d => vEdit(P => { const s = P.segs[V.sel]; if (d.v === 'off') delete s.nr; else s.nr = d.v; });
Object.assign(window.TripEdit, { gradeGL, lookMix, vDenoise, vStabRun, vStabNeed }); // handy for testing
