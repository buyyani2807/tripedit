/* ---------- big title looks for travel templates, and the moving template gallery ----------
   Template fields (functions/_lib/templates.js): ttl {k, t, s, f, b} is a title drawn like a film or vlog cover, cam: true is the
   camcorder overlay, and lay: 'cam' | 'strips' on a shot sets how the picture is laid out. All of it is drawn on the canvas
   with open-licence fonts, for Reel Studio (as layers), Trip highlights and the gallery previews. */
const TF_SERIF = '"TE Serif","Indic",Georgia,"Times New Roman",serif', TF_SCRIPT = '"TE Script","Indic","Segoe Script",cursive', TF_CAM = '"TE Cam","Indic",ui-monospace,Menlo,Consolas,monospace', TF_POSTER = '"Anton","Indic",Impact,"Arial Narrow Bold",sans-serif';
Object.assign(VTF, { film: ['Film serif', TF_SERIF], script: ['Script', TF_SCRIPT], poster: ['Poster', TF_POSTER], cam: ['Camcorder', TF_CAM] });
Object.assign(VTS, { label: 'Label', plain: 'Plain' });
const TTL_FONTS = { film: ['500 40px "TE Serif"', '800 40px "TE Serif"'], script: ['400 40px "TE Script"'], poster: ['400 40px Anton'], cam: ['400 40px "TE Cam"'] };
const TTL_USES = { grand: ['film'], script: ['script'], sky: [], serif: ['film', 'script'], vlog: ['film'], stagger: ['film'], quiet: ['film'], poster: ['poster'], diary: [], postcard: ['script', 'poster'], search: [], news: ['poster'], chapter: ['film'], player: [], neon: ['script'], echo: ['poster'] };
/* loads the display fonts these layers draw with; canvas text does not wait for a font by itself */
async function ttlFonts(layers) {
  const need = new Set(); for (const L of layers || []) { if (L.scn === 'title') (TTL_USES[L.ttl] || []).forEach(f => need.add(f)); else if (L.scn === 'cam') need.add('cam'); else if (TTL_FONTS[L.font]) need.add(L.font); if (L.style === 'meme') need.add('poster'); }
  if (!need.size || !document.fonts?.load) return; const txt = 'Aa0' + (layers || []).map(L => L.text || '').join(''); // the words too: a font's Hindi or Tamil part is a file of its own
  try { await Promise.race([Promise.all([...need].flatMap(f => TTL_FONTS[f]).map(f => document.fonts.load(f, txt))), sleep(4000)]); } catch (e) { }
}

/* ---------- title looks ---------- */
const TTL_YEL = '#f6c62f';
/* draws text at (0, 0) of the current transform: size fs, or smaller so it is at most w wide. sx squeezes it, ls adds letter spacing (in em) */
function ttlText(ctx, text, font, fs, w, { sx = 1, ls = 0, fill = true } = {}) {
  const at = s => { ctx.font = font.replace('$', s.toFixed(2)); }, ch = [...text]; at(fs);
  let m = ctx.measureText(text).width * sx + ls * fs * sx * (ch.length - 1); if (m > w) { fs *= w / m; m = w; at(fs); }
  if (fill) { ctx.save(); ctx.scale(sx, 1); if (!ls) ctx.fillText(text, 0, 0); else { const al = ctx.textAlign; ctx.textAlign = 'left'; let x = al === 'center' ? -m / sx / 2 : al === 'right' ? -m / sx : 0; for (const c of ch) { ctx.fillText(c, x, 0); x += ctx.measureText(c).width + ls * fs; } ctx.textAlign = al; } ctx.restore(); }
  return { fs, w: m };
}
const ttlSoft = (ctx, u, a = 0.45) => { ctx.shadowColor = `rgba(0,0,0,${a})`; ctx.shadowBlur = u * 0.03; ctx.shadowOffsetY = u * 0.005; };
/* on talking reels a title moves (share of the height) to stay off the speaker's face and the captions */
const TTL_TALK = { ask: -0.18, stars: -0.24, notebook: -0.2, wave: -0.44, news: -0.23, strap: -0.15, labels: -0.15, player: -0.5 };
/* one frame of a title, lt seconds into dur. o: {ttl, text, sub, foot}. behind(): redraws what stands in front of the sky */
function ttlDraw(ctx, W, H, o, lt, dur, behind) {
  const u = Math.min(W, H * 0.62), k = o.ttl, T = o.text || '', S2 = o.sub || '', cx = W / 2, vert = H > W, out = clamp((dur - lt) / 0.35, 0, 1), up = (d, l = 0.55) => tvOut(clamp((lt - d) / l, 0, 1));
  const at = (x, y, a, f) => { if (a <= 0.01) return; ctx.save(); ctx.translate(x, y); ctx.globalAlpha = a * out; f(); ctx.restore(); }, wide = vert ? W : W * 0.7;
  ctx.save(); if (o.dy) ctx.translate(0, H * o.dy); ctx.textAlign = 'center'; ctx.textBaseline = 'alphabetic'; ctx.lineJoin = 'round';
  if (k === 'grand') { // small serif line over a huge, tall, squeezed serif word that runs edge to edge
    const y = H * 0.5, z = 1 + 0.05 * lt / dur, a = up(0.25, 0.7), F = `800 $px ${TF_SERIF}`, name = T.toUpperCase(); ttlSoft(ctx, u);
    ctx.translate(cx, y); ctx.scale(z, z); ctx.translate(-cx, -y); const m = ttlText(ctx, name, F, u * 0.42, wide * 1.04, { sx: 0.6, fill: false });
    at(cx, y - m.fs * 0.8 - u * 0.02 + (1 - up(0)) * u * 0.05, up(0), () => { ctx.fillStyle = '#fff'; ttlText(ctx, S2, `500 $px ${TF_SERIF}`, u * 0.125, wide * 0.9); });
    at(cx, y, a, () => { ctx.scale(1, 0.55 + 0.45 * a); ctx.fillStyle = TTL_YEL; ttlText(ctx, name, F, u * 0.42, wide * 1.04, { sx: 0.6 }); });
  } else if (k === 'script' || k === 'serif') { // a capital word with a handwritten one signed across it
    const ser = k === 'serif', y = H * (ser ? 0.46 : 0.5), a = up(0.05), name = T.toUpperCase(), F = ser ? `500 $px ${TF_SERIF}` : `800 $px ${FONT_DISPLAY}`; ttlSoft(ctx, u);
    let m; at(cx, y, a, () => { const z = 1.12 - 0.12 * a; ctx.scale(z, z); ctx.fillStyle = '#fff'; m = ttlText(ctx, name, F, u * (ser ? 0.27 : 0.15), wide * (ser ? 1.02 : 0.84), { ls: ser ? 0.05 : -0.01 }); });
    const b = clamp((lt - 0.45) / 0.8, 0, 1); if (S2 && m && b > 0) at(cx + (ser ? 0 : m.w * 0.2), y + (ser ? u * 0.16 : u * 0.085), 1, () => { ctx.rotate(-0.09); const q = ttlText(ctx, S2, `400 $px ${TF_SCRIPT}`, u * (ser ? 0.17 : 0.14), wide * 0.8, { fill: false }); ctx.beginPath(); ctx.rect(-q.w * 0.6, -q.fs * 1.3, q.w * 1.2 * b, q.fs * 2.2); ctx.clip(); ctx.fillStyle = TTL_YEL; ttlText(ctx, S2, `400 $px ${TF_SCRIPT}`, u * (ser ? 0.17 : 0.14), wide * 0.8); }); // written from left to right
  } else if (k === 'sky') { // a giant word drifts across the sky, behind the hills, buildings or people
    const name = T.toUpperCase(), F = `800 $px ${FONT_DISPLAY}`, y = H * 0.3, a = up(0.1, 0.8);
    at(cx + (0.5 - tvOut(clamp(lt / dur, 0, 1))) * W * 0.14, y, a, () => { const m = ttlText(ctx, name, F, u * 0.36, W * 1.02, { sx: 1.06, fill: false }), g = ctx.createLinearGradient(0, -m.fs * 0.74, 0, m.fs * 0.06); g.addColorStop(0, '#fff'); g.addColorStop(0.55, 'rgba(255,255,255,.96)'); g.addColorStop(1, 'rgba(255,255,255,.35)'); ctx.fillStyle = g; ttlText(ctx, name, F, u * 0.36, W * 1.02, { sx: 1.06 }); });
    behind?.();
    if (S2) at(cx, H * 0.88, up(0.7), () => { ttlSoft(ctx, u); ctx.fillStyle = '#fff'; ttlText(ctx, S2, `700 $px ${FONT_DISPLAY}`, u * 0.045, W * 0.8); });
  } else if (k === 'vlog') { // a vlog cover: greeting, huge word, and the place and date at the bottom
    const F = `800 $px ${TF_SERIF}`, y = H * 0.54, name = T.toUpperCase(), a = up(0.2); ttlSoft(ctx, u);
    at(cx, H * 0.27 - (1 - up(0)) * u * 0.05, up(0), () => { ctx.fillStyle = '#fff'; ttlText(ctx, S2, `800 $px ${FONT_DISPLAY}`, u * 0.09, wide * 0.84); });
    at(cx, y, a, () => { const z = 1.3 - 0.3 * a; ctx.scale(z, z); ctx.fillStyle = '#fbe58a'; ttlText(ctx, name, F, u * 0.3, wide * 0.95, { sx: 0.66 }); });
    const f = (o.foot || '').split('|'); f.forEach((s, i) => at(cx, H * 0.885 + i * u * 0.065, up(0.6 + i * 0.15), () => { ctx.fillStyle = i ? '#fbe58a' : '#fff'; ttlText(ctx, s.trim(), `700 $px ${FONT_DISPLAY}`, u * 0.055, wide * 0.8); }));
  } else if (k === 'stagger') { // film subtitles in yellow serif, one line after another
    const ls = T.split('|').map(s => s.trim()).filter(Boolean), n = ls.length, big = n >> 1; ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = u * 0.03; let y = H * 0.49;
    ls.forEach((s, i) => { const fs = u * (i === big ? 0.125 : 0.066), a = up(0.2 + i * 0.45, 0.6); if (i) y += fs * 0.98; ctx.textAlign = i < big ? 'left' : i > big ? 'right' : 'center'; at(cx + (i < big ? -1 : i > big ? 1 : 0) * wide * 0.33, y, a, () => { ctx.fillStyle = '#ecc53c'; ttlText(ctx, i === big ? s.toUpperCase() : s, `500 $px ${TF_SERIF}`, fs, wide * 0.72); }); });
  } else if (k === 'quiet') { // one small line, a lot of picture
    const f = o.foot || 'sans', y = H * (f === 'sans' ? 0.33 : f === 'serif' ? 0.38 : 0.505); ctx.globalAlpha = out * up(0.3, 1); ttlShade(ctx, W, H, y, u * 0.42, 0.4); ctx.shadowColor = 'rgba(0,0,0,.75)'; ctx.shadowBlur = u * 0.025;
    at(cx, y, up(0.3, 1), () => { ctx.fillStyle = '#fff'; if (f === 'sans') ttlText(ctx, T, `600 $px ${FONT_DISPLAY}`, u * 0.052, wide * 0.84); else ttlText(ctx, T, `500 $px ${TF_SERIF}`, u * (f === 'spaced' ? 0.052 : 0.066), wide * 0.84, { ls: f === 'spaced' ? 0.16 : 0 }); });
  } else if (k === 'poster') { // a travel poster: thin frame, date on top, tall name at the bottom
    const g = ctx.createLinearGradient(0, H * 0.5, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.6)'); ctx.globalAlpha = out * up(0); ctx.fillStyle = g; ctx.fillRect(0, H * 0.5, W, H * 0.5);
    const q = u * 0.05, p = up(0, 0.9); ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = u * 0.006; ctx.setLineDash([(W + H) * 2 * p, (W + H) * 2]); ctx.strokeRect(q, q, W - q * 2, H - q * 2); ctx.setLineDash([]); ctx.globalAlpha = 1;
    at(cx, H * 0.86 + (1 - up(0.25)) * u * 0.12, up(0.25), () => { ctx.fillStyle = '#fff'; ttlText(ctx, T.toUpperCase(), `400 $px ${TF_POSTER}`, u * 0.42, W * 0.8, { ls: 0.01 }); });
    at(cx, H * 0.905, up(0.6), () => { ctx.fillStyle = '#fff'; ttlText(ctx, S2.toUpperCase(), `700 $px ${FONT_DISPLAY}`, u * 0.04, W * 0.8, { ls: 0.22 }); });
  } else if (k === 'diary') { // a thin word and a bold word side by side, underlined by hand
    const y = H * 0.5, fs = u * 0.115, a = up(0.1); ttlSoft(ctx, u, 0.4); const F1 = `300 $px ${FONT_DISPLAY}`, F2 = `800 $px ${FONT_DISPLAY}`, m1 = ttlText(ctx, T, F1, fs, wide * 0.44, { fill: false }), m2 = ttlText(ctx, S2, F2, m1.fs, wide * 0.44, { fill: false }), all = m1.w + m2.w + u * 0.012;
    ctx.fillStyle = '#fff'; ctx.textAlign = 'left'; at(cx - all / 2, y, a, () => ttlText(ctx, T, F1, m1.fs, wide)); at(cx - all / 2 + m1.w + u * 0.012 + (1 - a) * u * 0.05, y, a, () => ttlText(ctx, S2, F2, m2.fs, wide));
    const p = up(0.5, 0.7); ctx.globalAlpha = out; ctx.strokeStyle = '#fff'; ctx.lineCap = 'round'; ctx.lineWidth = u * 0.008; if (p > 0) { ctx.beginPath(); for (let i = 0; i <= 20 * p; i++) { const q = i / 20, x = cx - all / 2 + all * q, yy = y + u * 0.045 + Math.sin(q * 9) * u * 0.007; i ? ctx.lineTo(x, yy) : ctx.moveTo(x, yy); } ctx.stroke(); }
    if (o.foot) { ctx.textAlign = 'center'; at(cx, y + u * 0.13, up(0.8), () => ttlText(ctx, o.foot, `600 $px ${FONT_DISPLAY}`, u * 0.045, wide * 0.8)); }
  } else if (k === 'postcard') { // "Greetings from" in script over fat sunset letters with a white edge
    const y = H * 0.52, F = `400 $px ${TF_POSTER}`, a = up(0.2, 0.7), name = T.toUpperCase(), m = ttlText(ctx, name, F, u * 0.44, wide * 0.86, { fill: false });
    at(cx, y, a, () => { ctx.rotate(-0.05); const z = 0.7 + 0.3 * a + Math.sin(clamp(lt - 0.2, 0, 0.7) / 0.7 * Math.PI) * 0.06; ctx.scale(z, z); ctlEdge(ctx, u); ctx.font = F.replace('$', m.fs); ctx.lineWidth = m.fs * 0.17; ctx.strokeStyle = '#fff'; ctx.strokeText(name, 0, 0); ctx.shadowColor = 'transparent'; const g = ctx.createLinearGradient(0, -m.fs * 0.85, 0, 0); g.addColorStop(0, '#ff4f7b'); g.addColorStop(0.5, '#ff8a3c'); g.addColorStop(1, '#ffd23e'); ctx.fillStyle = g; ctx.fillText(name, 0, 0); });
    at(cx - wide * 0.04, y - m.fs * 0.98 - u * 0.035, up(0), () => { ctx.rotate(-0.09); ttlSoft(ctx, u, 0.6); ctx.fillStyle = '#fff'; ttlText(ctx, S2, `400 $px ${TF_SCRIPT}`, u * 0.125, wide * 0.8); });
  } else if (k === 'search') { // the question typed into a search bar, then a few suggestions drop down
    const w = wide * 0.86, h = u * 0.135, x = cx - w / 2, y = H * 0.3, a = up(0), ch = [...T], n = Math.floor(clamp((lt - 0.35) / Math.min(1.5, dur * 0.4), 0, 1) * ch.length), rows = S2.split('|').map(s => s.trim()).filter(Boolean), dr = up(2.1, 0.4);
    ctx.globalAlpha = a * out; ctx.translate(0, (1 - a) * -u * 0.08); ctlEdge(ctx, u); ctx.fillStyle = '#fff'; rrect(ctx, x, y, w, h + rows.length * h * 0.78 * dr, h * 0.5); ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.strokeStyle = '#6b7280'; ctx.lineWidth = u * 0.009; ctx.lineCap = 'round'; ctx.beginPath(); ctx.arc(x + h * 0.5, y + h * 0.46, h * 0.16, 0, 7); ctx.moveTo(x + h * 0.62, y + h * 0.58); ctx.lineTo(x + h * 0.72, y + h * 0.68); ctx.stroke();
    ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.fillStyle = '#1b1b22'; const F = `600 $px ${FONT_DISPLAY}`, m = ttlText(ctx, T, F, u * 0.053, w - h * 1.4, { fill: false }), s = ch.slice(0, n).join(''); ctx.font = F.replace('$', m.fs); ctx.fillText(s, x + h * 0.95, y + h * 0.53); if (lt % 0.9 < 0.5 || n < ch.length) ctx.fillRect(x + h * 0.98 + ctx.measureText(s).width, y + h * 0.3, u * 0.005, h * 0.44);
    if (dr > 0.05) rows.forEach((r, i) => { ctx.globalAlpha = dr * out; const yy = y + h * (1 + i * 0.78) * (0.6 + 0.4 * dr) + h * 0.32; ctx.fillStyle = '#6b7280'; ctx.save(); ctx.translate(x + h * 0.95, yy); ttlText(ctx, r, `500 $px ${FONT_DISPLAY}`, u * 0.046, w - h * 1.4); ctx.restore(); });
  } else if (k === 'news') { // a breaking-news strip with a running line under it
    const y = H * 0.66, a = up(0.1, 0.5), pad = u * 0.045; ctx.textAlign = 'left'; ctx.textBaseline = 'middle'; ctx.globalAlpha = out; ctx.translate((1 - a) * -W, 0);
    ctx.fillStyle = '#d3122a'; ctx.fillRect(0, y, W * 0.52, u * 0.1); ctx.fillStyle = '#fff'; if (lt % 1.2 < 0.8) { ctx.beginPath(); ctx.arc(pad * 1.2, y + u * 0.05, u * 0.013, 0, 7); ctx.fill(); } ctx.save(); ctx.translate(pad * 1.9, y + u * 0.052); ttlText(ctx, S2.toUpperCase(), `800 $px ${FONT_DISPLAY}`, u * 0.05, W * 0.52 - pad * 2.6); ctx.restore();
    ctx.fillStyle = 'rgba(255,255,255,.96)'; ctx.fillRect(0, y + u * 0.1, W, u * 0.17); ctx.fillStyle = '#12131a'; ctx.save(); ctx.translate(pad, y + u * 0.192); ttlText(ctx, T.toUpperCase(), `400 $px ${TF_POSTER}`, u * 0.105, W - pad * 2); ctx.restore();
    ctx.fillStyle = '#12131a'; ctx.fillRect(0, y + u * 0.27, W, u * 0.075); if (o.foot) { ctx.font = `600 ${u * 0.038}px ${FONT_DISPLAY}`; ctx.fillStyle = '#ffd23e'; const line = o.foot + '   •   ', w = ctx.measureText(line).width; if (w > 1) for (let x = -(lt * u * 0.16) % w; x < W; x += w) ctx.fillText(line, x, y + u * 0.309); }
  } else if (k === 'chapter') { // a book chapter: small caps, a thin line that draws itself, and the title
    const y = H * 0.48, p = up(0.35, 0.8); ctx.globalAlpha = out * up(0); ttlShade(ctx, W, H, y, u * 0.55, 0.42); ttlSoft(ctx, u, 0.55); ctx.fillStyle = ctx.strokeStyle = '#fff';
    at(cx, y - u * 0.13, up(0), () => ttlText(ctx, S2.toUpperCase(), `600 $px ${FONT_DISPLAY}`, u * 0.036, wide * 0.8, { ls: 0.34 }));
    ctx.globalAlpha = out; ctx.lineWidth = u * 0.004; if (p > 0) { ctx.beginPath(); ctx.moveTo(cx - wide * 0.2 * p, y - u * 0.1); ctx.lineTo(cx + wide * 0.2 * p, y - u * 0.1); ctx.stroke(); }
    at(cx, y + u * 0.03 + (1 - up(0.6)) * u * 0.03, up(0.6, 0.8), () => ttlText(ctx, T, `500 $px ${TF_SERIF}`, u * 0.13, wide * 0.86)); if (o.foot) at(cx, y + u * 0.11, up(1), () => ttlText(ctx, o.foot, `600 $px ${FONT_DISPLAY}`, u * 0.04, wide * 0.8));
  } else if (k === 'player') { // a music player card, named after the trip; its bar runs with the reel
    const w = wide * 0.86, h = u * 0.36, x = cx - w / 2, y = H * 0.62, a = up(0, 0.6), r = u * 0.045, q = clamp(lt / dur, 0, 1), p = u * 0.05; ctx.globalAlpha = a * out; ctx.translate(0, (1 - a) * u * 0.2); ctlEdge(ctx, u); ctx.fillStyle = 'rgba(18,16,26,.84)'; rrect(ctx, x, y, w, h, r); ctx.fill(); ctx.shadowColor = 'transparent';
    ctx.textAlign = 'left'; ctx.fillStyle = '#fff'; ctx.save(); ctx.translate(x + p, y + u * 0.085); ttlText(ctx, T, `800 $px ${FONT_DISPLAY}`, u * 0.058, w * 0.7); ctx.restore(); ctx.fillStyle = 'rgba(255,255,255,.65)'; ctx.save(); ctx.translate(x + p, y + u * 0.14); ttlText(ctx, S2, `500 $px ${FONT_DISPLAY}`, u * 0.04, w * 0.7); ctx.restore();
    ctx.fillStyle = '#ff4f7b'; for (let i = 0; i < 4; i++) { const b = u * (0.02 + 0.045 * Math.abs(Math.sin(lt * (4 + i) + i * 1.7))); ctx.fillRect(x + w - p - u * 0.072 + i * u * 0.02, y + u * 0.125 - b, u * 0.011, b); }
    const by = y + u * 0.195; ctx.fillStyle = 'rgba(255,255,255,.25)'; ctx.fillRect(x + p, by, w - p * 2, u * 0.009); ctx.fillStyle = '#fff'; ctx.fillRect(x + p, by, (w - p * 2) * q, u * 0.009); ctx.beginPath(); ctx.arc(x + p + (w - p * 2) * q, by + u * 0.0045, u * 0.013, 0, 7); ctx.fill();
    const c = y + u * 0.283, s = u * 0.032, tri = (X, d) => { ctx.beginPath(); ctx.moveTo(X - d * s * 0.6, c - s * 0.7); ctx.lineTo(X + d * s * 0.6, c); ctx.lineTo(X - d * s * 0.6, c + s * 0.7); ctx.closePath(); ctx.fill(); }; for (const d of [-1, 1]) { tri(cx + d * u * 0.17, d); tri(cx + d * u * 0.2, d); } ctx.beginPath(); ctx.arc(cx, c, u * 0.05, 0, 7); ctx.fill(); ctx.fillStyle = '#17151f'; ctx.fillRect(cx - u * 0.018, c - u * 0.02, u * 0.012, u * 0.04); ctx.fillRect(cx + u * 0.006, c - u * 0.02, u * 0.012, u * 0.04);
  } else if (k === 'neon') { // a neon sign that flickers on
    const y = H * 0.44, on = lt < 0.7 ? (Math.sin(lt * 55) > 0.1 ? 0.9 : 0.15) : 0.94 + 0.06 * Math.sin(lt * 11), F = `400 $px ${TF_SCRIPT}`; ctx.globalAlpha = 0.35 * out; ctx.fillStyle = '#05040d'; ctx.fillRect(0, 0, W, H);
    [[T, 0, u * 0.24, '#ff3d9a', F], [S2.toUpperCase(), u * 0.17, u * 0.066, '#35d6ff', `800 $px ${FONT_DISPLAY}`]].forEach(([s, dy, fs, col, f], i) => { if (!s) return; at(cx, y + dy, i && lt < 0.5 ? 0 : on, () => { if (!i) ctx.rotate(-0.07); ctx.shadowColor = col; ctx.fillStyle = col; for (const b of [0.09, 0.04]) { ctx.shadowBlur = u * b; ttlText(ctx, s, f, fs, wide * 0.88, { ls: i ? 0.2 : 0 }); } ctx.shadowBlur = u * 0.01; ctx.fillStyle = '#fff4fb'; ttlText(ctx, s, f, fs, wide * 0.88, { ls: i ? 0.2 : 0 }); }); });
  } else if (k === 'echo') { // the word stacked down the screen in outlines, one of them filled
    const F = `400 $px ${TF_POSTER}`, name = T.toUpperCase(), m = ttlText(ctx, name, F, H * 0.17, W * 0.94, { fill: false }), lh = m.fs * 1.06, n = Math.min(7, Math.floor(H * 0.84 / lh) | 1), hot = Math.floor(lt * 2.2) % n; ctx.font = F.replace('$', m.fs); ctx.lineWidth = Math.max(1, m.fs * 0.016); ctx.globalAlpha = 0.28 * out * up(0); ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < n; i++) { const a = up(i * 0.09, 0.3), y = H / 2 + (i - (n - 1) / 2) * lh + m.fs * 0.4; at(cx + (1 - a) * (i % 2 ? 1 : -1) * W * 0.3, y, a, () => { if (i === hot) { ctx.fillStyle = TTL_YEL; ctx.fillText(name, 0, 0); } else { ctx.strokeStyle = 'rgba(255,255,255,.92)'; ctx.strokeText(name, 0, 0); } }); }
  } else if (TTL_MORE[k]) { ctx.globalAlpha = out; TTL_MORE[k]({ ctx, W, H, u, cx, wide, o, T, S2, lt, dur, up, at }); } // looks.js
  ctx.restore();
}
/* a soft dark band behind thin words, so they can be read on a bright photo */
const ttlShade = (ctx, W, H, y, h, a) => { const g = ctx.createLinearGradient(0, y - h, 0, y + h); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.5, `rgba(0,0,0,${a})`); g.addColorStop(1, 'rgba(0,0,0,0)'); ctx.save(); ctx.shadowColor = 'transparent'; ctx.fillStyle = g; ctx.fillRect(0, y - h, W, h * 2); ctx.restore(); };
const ctlEdge = (ctx, u) => { ctx.shadowColor = 'rgba(0,0,0,.4)'; ctx.shadowBlur = u * 0.045; ctx.shadowOffsetY = u * 0.012; };

/* ---------- camcorder look: the picture in a box on black (layBase) and the words of the viewfinder ---------- */
function camBox(W, H) { const h = H > W ? W * 0.98 : H * 0.94, w = H > W ? W * 0.98 : h * 4 / 3; return { x: (W - w) / 2, y: (H - h) / 2, w, h }; }
/* o.at: [[start, when it was taken or 0], ...] for each shot, so the date and time are the photo's own */
function camDraw(ctx, W, H, o, t) {
  const b = camBox(W, H), u = b.w, p = u * 0.045, p2 = n => String(Math.floor(n)).padStart(2, '0'); let ms = 0; for (const [s, m] of o.at || []) if (t >= s - 0.01) ms = m;
  ctx.save(); ctx.beginPath(); ctx.rect(b.x, b.y, b.w, b.h); ctx.clip();
  ctx.fillStyle = 'rgba(0,0,0,.1)'; const st = Math.max(3, Math.round(b.h / 110)); for (let y = b.y; y < b.y + b.h; y += st) ctx.fillRect(b.x, y, b.w, Math.max(0.7, st / 3)); // tape lines
  const g = ctx.createRadialGradient(W / 2, H / 2, u * 0.3, W / 2, H / 2, u * 0.78); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,.5)'); ctx.fillStyle = g; ctx.fillRect(b.x, b.y, b.w, b.h);
  const roll = (t * 0.23) % 1.6; if (roll < 1) { ctx.fillStyle = 'rgba(255,255,255,.06)'; ctx.fillRect(b.x, b.y + b.h * roll, b.w, b.h * 0.045); }
  ctx.font = `400 ${u * 0.075}px ${TF_CAM}`; ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = u * 0.008; ctx.fillStyle = '#f4f4ee';
  const L = b.x + p, R = b.x + b.w - p, top = b.y + p, bot = b.y + b.h - p;
  ctx.textBaseline = 'top'; ctx.textAlign = 'left'; ctx.fillStyle = '#d9f56b'; ctx.fillText('PLAY', L, top); ctx.textAlign = 'right'; ctx.fillStyle = '#f4f4ee'; ctx.fillText(`00:${p2(t / 60)}:${p2(t % 60)}`, R, top); // the reel's own clock
  if (t % 1 < 0.6) { ctx.fillStyle = '#ff4338'; ctx.beginPath(); ctx.arc(R - u * 0.27, top + u * 0.036, u * 0.017, 0, 7); ctx.fill(); }
  ctx.fillStyle = '#f4f4ee'; ctx.textBaseline = 'bottom'; if (ms) { const d = new Date(ms), h = d.getUTCHours(); ctx.textAlign = 'left'; ctx.fillText(`${MONTHS3[d.getUTCMonth()].toUpperCase()} ${p2(d.getUTCDate())} ${d.getUTCFullYear()}`, L, bot); ctx.textAlign = 'right'; ctx.fillText(`${h < 12 ? 'AM' : 'PM'} ${p2(h % 12 || 12)}:${p2(d.getUTCMinutes())}`, R, bot); }
  ctx.restore();
}

/* ---------- picture layouts ----------
   cam: the shot in a box on black. strips: three wide strips, this shot in the middle and the next two above and below, so
   each cut slides the trip along. duo and grid: two or four pictures at once. polaroid: an instant print on a soft copy of the
   photo. film: a film strip that rolls on at each cut. nest: the next shot sits inside this one and grows until it fills the
   screen (dur: how long this shot lasts). srcs: [this shot, next, the one after, one more] (missing ones fall back to this shot) */
let LAY_TINY = null;
function layBase(ctx, W, H, lay, srcs, lt, filt, dur, lut) {
  ctx.fillStyle = '#000'; ctx.fillRect(0, 0, W, H);
  const use = s => { const [g, f] = gradeFor(s, filt, lut); if ('filter' in ctx) ctx.filter = f; return g; }; // the picture to draw right away, with the filter set or already in it
  if (lay === 'cam') { const s = use(srcs[0]), b = camBox(W, H), q = cropRect(srcW(s), srcH(s), b.w / b.h, { z: 1.07 + 0.02 * Math.sin(lt * 0.9), fx: 0.5 + Math.sin(lt * 1.7) * 0.008, fy: 0.45 + Math.cos(lt * 1.3) * 0.008 }); ctx.drawImage(s, q.x, q.y, q.w, q.h, b.x, b.y, b.w, b.h); }
  else if (lay === 'polaroid') {
    const s = use(srcs[0]), f = 'filter' in ctx ? ctx.filter : 'none', u = Math.min(W, H * 0.62), pw = u * 0.7, m = u * 0.042, cw = pw + m * 2, ch = pw + m + u * 0.17, t = LAY_TINY = LAY_TINY || canvasOf(18, 32), q = cropRect(srcW(s), srcH(s), W / H, {}), a = tvOut(clamp(lt / 0.22, 0, 1)), z = 0.9 + 0.1 * a;
    const tx = t.getContext('2d'); tx.imageSmoothingQuality = 'high'; tx.drawImage(s, q.x, q.y, q.w, q.h, 0, 0, 18, 32); ctx.drawImage(t, 1, 1, 16, 30, 0, 0, W, H); if ('filter' in ctx) ctx.filter = 'none'; ctx.fillStyle = 'rgba(16,12,10,.38)'; ctx.fillRect(0, 0, W, H); // a tiny copy drawn large is a blur that works on every phone
    ctx.save(); ctx.translate(W / 2, H * 0.47); ctx.rotate(-0.035 * a + Math.sin(lt * 0.8) * 0.006); ctx.scale(z, z); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = u * 0.06; ctx.shadowOffsetY = u * 0.02; ctx.fillStyle = '#fbf8f1'; ctx.fillRect(-cw / 2, -ch / 2, cw, ch); ctx.shadowColor = 'transparent';
    if ('filter' in ctx) ctx.filter = f; const p = cropRect(srcW(s), srcH(s), 1, { z: 1.02 + 0.015 * lt, fy: 0.45 }); ctx.drawImage(s, p.x, p.y, p.w, p.h, -pw / 2, -ch / 2 + m, pw, pw); ctx.restore();
  }
  else if (lay === 'duo' || lay === 'grid') {
    const two = lay === 'duo', g = Math.max(2, Math.round(W * 0.012)), w = two ? W : (W - g) / 2, h = (H - g) / 2; ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, W, H);
    for (let i = 0; i < (two ? 2 : 4); i++) { const same = i && (srcs[i] || srcs[0]) === srcs[0], s = use(srcs[i] || srcs[0]), q = cropRect(srcW(s), srcH(s), w / h, { z: (same ? 1.6 : 1.04) + 0.014 * lt, fx: 0.5 + (i % 2 ? 1 : -1) * 0.012 * lt, fy: same ? 0.7 : 0.45 }); ctx.drawImage(s, q.x, q.y, q.w, q.h, two ? 0 : (i % 2) * (w + g), (two ? i : i >> 1) * (h + g), w, h); }
  }
  else if (lay === 'nest') {
    const s = use(srcs[0]), n = srcs[1] === srcs[0] ? null : srcs[1], p = clamp(lt / Math.max(0.2, dur || 1), 0, 1), k0 = 0.24, k = k0 ** (1 - p * p * (3 - 2 * p)), z = k / k0, fit = x => cropRect(srcW(x), srcH(x), W / H, { fy: 0.45 }), q = fit(s); // k: the inner picture's share of the screen
    ctx.save(); ctx.translate(W / 2, H / 2); ctx.scale(z, z); ctx.drawImage(s, q.x, q.y, q.w, q.h, -W / 2, -H / 2, W, H); ctx.restore();
    if (n) { const w = W * k, h = H * k, b = Math.min(W, H) * 0.012 * z * (1 - p), m = use(n), r = fit(m); ctx.fillStyle = '#fff'; ctx.fillRect(W / 2 - w / 2 - b, H / 2 - h / 2 - b, w + b * 2, h + b * 2); ctx.drawImage(m, r.x, r.y, r.w, r.h, W / 2 - w / 2, H / 2 - h / 2, w, h); }
  }
  else if (lay === 'film') {
    const fw = Math.min(W * 0.78, H * 0.5), fh = fw * 0.72, gap = fw * 0.045, st = fh + gap, x = (W - fw) / 2, off = (1 - tvOut(clamp(lt / 0.32, 0, 1))) * st - lt * W * 0.006, side = fw * 0.11, hh = fw * 0.055, hs = st / 6; ctx.fillStyle = '#17120e'; ctx.fillRect(0, 0, W, H); ctx.fillStyle = '#080605'; ctx.fillRect(x - side, 0, fw + side * 2, H);
    [srcs[3], srcs[2], srcs[0], srcs[1], srcs[2]].forEach((s, i) => { s = s || srcs[0]; const y = H / 2 - fh / 2 + (i - 2) * st + off; if (y > H || y + fh < 0) return; s = use(s); const q = cropRect(srcW(s), srcH(s), fw / fh, { z: 1.04, fy: 0.45 }); ctx.globalAlpha = i === 2 ? 1 : 0.72; ctx.drawImage(s, q.x, q.y, q.w, q.h, x, y, fw, fh); ctx.globalAlpha = 1; });
    if ('filter' in ctx) ctx.filter = 'none'; ctx.fillStyle = '#e9dfcc'; for (let y = -st + ((off % hs) + hs) % hs; y < H + hs; y += hs) for (const X of [x - side * 0.76, x + fw + side * 0.26]) { rrect(ctx, X, y, side * 0.5, hh, hh * 0.25); ctx.fill(); }
  }
  else {
    const h = H / 3, order = [srcs[1] || srcs[0], srcs[0], srcs[2] || srcs[0]];
    order.forEach((s, i) => { const same = s === srcs[0] && i !== 1; s = use(s); const q = cropRect(srcW(s), srcH(s), W / h, { z: (same ? 1.5 : 1.08) + 0.012 * lt, fx: 0.5 + (i - 1 || 0.5) * 0.02 * lt, fy: same ? (i ? 0.85 : 0.15) : 0.45 }); ctx.drawImage(s, q.x, q.y, q.w, q.h, 0, Math.round(h * i), W, Math.ceil(h)); });
  }
  if ('filter' in ctx) ctx.filter = 'none';
}

/* ---------- what stands in front of the sky ----------
   Finds the sky from the top edge down (smooth, bright pixels that join up) and returns a copy of the photo with it cut out, so a title can
   sit behind mountains, buildings and people. null when there is no clear sky: the title is then simply drawn on top. */
function skyCut(src) {
  const sm = scaled(src, 200), w = sm.width, h = sm.height, d = sm.getContext('2d').getImageData(0, 0, w, h).data, n = w * h, sky = new Uint8Array(n), st = []; freeCanvas(sm);
  const lum = i => 0.3 * d[i * 4] + 0.59 * d[i * 4 + 1] + 0.11 * d[i * 4 + 2], diff = (a, b) => Math.abs(d[a * 4] - d[b * 4]) + Math.abs(d[a * 4 + 1] - d[b * 4 + 1]) + Math.abs(d[a * 4 + 2] - d[b * 4 + 2]);
  const top = []; for (let x = 0; x < w; x++) top.push(lum(w + x)); const mid = top.sort((a, b) => a - b)[w >> 1]; if (mid < 45) return null; // a dark top edge is not a daytime sky
  const ok = i => lum(i) > mid * 0.62 && d[i * 4 + 2] + 28 > d[i * 4 + 1]; // not much darker than the top, and not green
  for (let x = 0; x < w; x++) if (ok(x)) { sky[x] = 1; st.push(x); }
  while (st.length) { const i = st.pop(), x = i % w, y = (i / w) | 0; for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, y > 0 ? i - w : -1, y < h - 1 ? i + w : -1]) if (j >= 0 && !sky[j] && diff(i, j) < 26 && ok(j)) { sky[j] = 1; st.push(j); } }
  // it must fill the upper part, and end before the bottom
  const share = (y0, y1) => { let s = 0; for (let y = y0 | 0; y < (y1 | 0); y++) for (let x = 0; x < w; x++) s += sky[y * w + x]; return s / Math.max(1, ((y1 | 0) - (y0 | 0)) * w); };
  if (share(0, h * 0.25) < 0.6 || share(h * 0.85, h) > 0.12) return null;
  // sharpen the edge against the photo itself
  const big = scaled(src, 640), W = big.width, H = big.height, N = W * H, bx = big.getContext('2d'), id = bx.getImageData(0, 0, W, H), I = new Float32Array(N), m = new Float32Array(N);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; I[i] = (0.3 * id.data[i * 4] + 0.59 * id.data[i * 4 + 1] + 0.11 * id.data[i * 4 + 2]) / 255; m[i] = 1 - sky[Math.min(h - 1, (y * h / H) | 0) * w + Math.min(w - 1, (x * w / W) | 0)]; }
  const a = guidedFilter(I, m, W, H, 5, 0.0008), mc = canvasOf(W, H), md = new ImageData(W, H); for (let i = 0; i < N; i++) md.data[i * 4 + 3] = clamp((a[i] - 0.3) / 0.45, 0, 1) * 255; mc.getContext('2d').putImageData(md, 0, 0); freeCanvas(big);
  const out = scaled(src, 1280), x = out.getContext('2d'); x.globalCompositeOperation = 'destination-in'; x.imageSmoothingQuality = 'high'; x.drawImage(mc, 0, 0, out.width, out.height); freeCanvas(mc); return out;
}
/* the cut-out of a photo, made once and kept with it */
const SKYCUT = new WeakMap();
const skyFor = src => { if (!SKYCUT.has(src)) { let c = null; try { c = skyCut(src); } catch (e) { } SKYCUT.set(src, c); } return SKYCUT.get(src); };
/* draws the cut-out where its photo was last drawn. q: the crop used, src: the photo */
function drawCut(ctx, W, H, src, q, filt, lut) { const c = skyFor(src); if (!c) return; const [g, cf] = gradeFor(c, filt, lut), k = g.width / srcW(src); ctx.save(); ctx.globalAlpha = 1; ctx.shadowColor = 'transparent'; if ('filter' in ctx) ctx.filter = cf; ctx.drawImage(g, q.x * k, q.y * k, q.w * k, q.h * k, 0, 0, W, H); ctx.restore(); }

/* ---------- a template's title and overlay as layers ----------
   fill: fills {place} and the like. b: beats it stays (none: to the end) */
function ttlLayers(t, total, beat, off, fill, at, add) {
  if (t.cam) add({ scn: 'cam', text: 'Camcorder', t0: 0, t1: total + 0.01, at });
  if (t.ttl) { const o = t.ttl, t1 = o.b ? Math.min(total + 0.01, (off || 0) + o.b * (beat || 0.5)) : total + 0.01; add({ scn: 'title', ttl: o.k, text: fill(o.t), sub: fill(o.s || ''), foot: fill(o.f || '').replace(/^\s*\|\s*|\s*\|\s*$/g, ''), t0: 0, t1 }); }
}
A.vLSub = (d, el) => lEdit(L => { L[d.k] = el.value.trim(); });

/* ---------- the gallery: every template as a small moving 9:16 preview ----------
   Drawn live by the same renderer as the reel, with the creator's own photos once some are added and with sample photos
   (public/tpl, CC0) before that. Only tiles on screen play, a few at a time, and none while a reel plays, renders or is edited. */
const TP_PHOTOS = { tea: 'Munnar', rome: 'Rome', city: 'Singapore', dunes: 'Sahara', lake: 'Montana', sunset: 'Boston', bridge: 'Iowa', court: 'Barcelona', tower: 'Milan', hikers: 'Sahara', peak: 'Montana', arch: 'Rome', lights: 'Singapore', hills: 'Munnar', flowers: 'Munnar', roofs: 'Boston', otter: 'Oakland', bird: 'Montana' }, TP_ORDER = Object.keys(TP_PHOTOS);
/* sample photos for the other tabs: one set per tab or subject, first photo first. A template not named here uses its tab's set */
const TP_SETS = {
  trend: 'coat camera latte sunset shoes selfie breakfast lights', week: 'latte selfie coconut beach runner lights', mine: 'camera makeup breakfast coat phone rose', split: 'desk shoes selfie coconut knits latte', soft: 'cup beach sunset rose knits breakfast', party: 'bulbs cake gift lights coolers fireworks', food: 'spread burger chef cake boba breakfast', cook: 'spread chef breakfast cake', cafe: 'latte cup boba breakfast bulbs cake', gym: 'runner laces gym track shoes', style: 'coat shoes makeup knits camera', baby: 'gift drawing knits rose', craft: 'drawing knits write gift', pets: 'puppy cat koala nap',
  genz: 'selfie burger latte coconut nap shoes', bed: 'nap koala cat cup desk', moods: 'nap coconut desk selfie cup beach', film: 'sunset window coat rose beach lights', study: 'desk books cup nap library',
  fest: 'rangoli bulbs diyas flowers cake gift', year: 'fireworks lights bulbs selfie cake sunset', lists: 'cup desk sunset breakfast books', xmas: 'bulbs gift bokeh cake knits', shaadi: 'rangoli diyas rose bulbs flowers gift', haldi: 'flowers rangoli diyas bulbs rose', lamps: 'diyas rangoli bokeh rose bulbs', kites: 'kites sunset fireworks bulbs', holi: 'gulal rose coolers selfie rangoli', eid: 'moon bokeh gift bulbs cake', flag: 'tiranga kites hills tea', love: 'sunset bulbs rose cup gift', folks: 'drawing camera breakfast knits rose', pals: 'selfie boba beach burger lights', rakhi: 'gift rangoli cake diyas rose', night: 'bokeh moon rose diyas bulbs', rain: 'tea hills cup window', water: 'sunset diyas lake bokeh', clean: 'knits diyas desk rangoli gift bulbs',
  look: 'makeup coat shoes knits rose', home: 'breakfast cup sunset books knits', talk: 'phone desk camera write cup', tips: 'write cup desk books', read: 'books library cup window', focus: 'desk cup books write', shop: 'knits coat makeup shoes rose', pod: 'lights desk camera phone', bts: 'camera lights phone coat', hands: 'chef drawing write cake', box: 'gift knits shoes camera', work: 'desk laces cup write camera books', plates: 'burger breakfast latte spread boba cake', hello: 'selfie beach latte camera', stage: 'lights fireworks bokeh bulbs', calm: 'sunset lake window beach rose', film2: 'lake sunset roofs beach rose', party2: 'cake bulbs gift fireworks beach', hi: 'latte selfie beach camera', myth: 'cup write desk books',
  green: 'hills rangoli tea bulbs flowers', dusk: 'sunset rangoli bulbs diyas', fire: 'fireworks bokeh diyas bulbs sunset', bench: 'class campus library books desk lab',
  college: 'campus library class books desk lab', night2: 'bokeh coolers bulbs fireworks lights', canteen: 'coolers cup burger boba breakfast', match: 'track runner laces shoes', dump: 'latte selfie coconut puppy burger sunset shoes rose', year2: 'camera fireworks beach cake puppy lights',
};
const TP_USE = { week: 'loading-weekend lock-screen colour-walk dump-weekend', mine: 'cover-star', split: 'vision-reality three-panels', soft: 'us-lately yellow-note not-much', party: 'birthday-lights', food: 'foodie-diaries dump-food', cook: 'made-at-home', cafe: 'cafe-hopping chai-poll', gym: 'no-excuses', style: 'outfit-check salary-day', baby: 'little-one', craft: 'made-by-hand', pets: 'house-boss pet-mood',
  bed: 'motivation-load kal-se desi-news', moods: 'monday-friday', film: 'thoda-filmy', study: 'why-am-i syllabus-load pass-tomorrow todays-plan', pals: 'group-chat yaari dump-friends gang-trip',
  year: 'new-year-roll year-recap', lists: 'leaving-behind new-year-plans', xmas: 'merry-lights christmas', shaadi: 'shaadi baraat-news aunty-asks', haldi: 'haldi-mehendi basant onam', lamps: 'pooja shivratri ram-navami janmashtami shubh-deepawali diwali gurpurab ganpati bappa-toran pujo', kites: 'sankranti pongal baisakhi', holi: 'holi holi-powder nine-colours garba', eid: 'eid eid-night', green: 'bihu vishu', dusk: 'gudi-padwa', fire: 'dussehra lohri', bench: 'first-last-bench group-project', flag: 'republic independence', love: 'valentine', folks: 'for-maa for-papa', rakhi: 'rakhi rakhi-chat', night: 'karwa-chauth', rain: 'monsoon', water: 'chhath', clean: 'diwali-safai',
  look: 'grwm', shop: 'shop-with-me before-after', home: 'morning-routine', talk: 'ask-me style-talk', tips: 'three-tips', read: 'quick-gyaan reading-now', focus: 'study-with-me', myth: 'myth-fact', pod: 'podcast-clip', bts: 'behind-scenes', hands: 'step-by-step', box: 'unboxing', work: 'desk-tour', plates: 'what-i-eat honest-review style-food', hello: 'daily-vlog style-vlog', hi: 'new-here', party2: 'one-k', stage: 'one-more-take', calm: 'small-story', film2: 'style-cine',
  night2: 'ghar-kab freshers fest-aftermovie', canteen: 'canteen', match: 'match-day', year2: 'dump-year' };
const TP_OF = {}; for (const [k, ids] of Object.entries(TP_USE)) for (const id of ids.split(' ')) TP_OF[id] = k;
const tpSet = t => (TP_SETS[TP_OF[t.id] || t.pack] || '').split(' ').filter(Boolean);
const TP_FIRST = { 'old-tape': 'city', 'welcome-to': 'lake', 'weekend-log': 'rome', 'behind-peaks': 'lake', 'city-moments': 'city', 'vlog-cover': 'sunset', 'arre-ruko': 'dunes', 'slow-cinema': 'bridge', 'small-question': 'tea', 'three-at-once': 'city', 'no-signal': 'dunes', 'little-things': 'court', 'city-poster': 'rome', 'pocket-diary': 'tea', 'nature-film': 'tea', 'window-seat': 'lake', 'boarding-pass': 'dunes', 'postcard-from': 'hills', 'search-bar': 'peak', 'breaking-news': 'hikers', 'chapter-one': 'roofs', 'now-playing': 'sunset', 'neon-nights': 'lights', 'on-repeat': 'arch', 'instant-prints': 'otter', 'film-strip': 'arch', 'four-square': 'flowers', 'pahaad-calling': 'lake', 'road-mode': 'bridge', 'two-windows': 'hills', 'chai-break': 'hills', 'whole-family': 'hikers', 'just-me': 'dunes', 'last-trip': 'lights', 'wild-side': 'bird' };
const TP = { tiles: new Map(), img: new Map(), src: null, key: '', raf: 0, io: null, last: 0 }, TP_W = 198, TP_H = 352, TP_MAX = 6;
const tpImg = k => { if (!TP.img.has(k)) TP.img.set(k, new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => { TP.img.delete(k); rej(new Error('photo')); }; i.src = `/tpl/${k}.webp`; })); return TP.img.get(k); };
/* the creator's own photos, small, when there are enough for a preview */
function tpOwn() {
  const c = V.clips.filter(c => c.status === 'done' && c.kind === 'photo' && c.still).slice(0, 9); if (c.length < 3) return null;
  const key = c.map(x => x.id).join(); if (TP.src?.key !== key) { TP.src?.list.forEach(x => freeCanvas(x.img)); TP.src = { key, list: c.map(x => ({ c: x, img: scaled(x.still, 480) })) }; } return TP.src;
}
class TplTile extends VlogPlayer { // the reel renderer, on stills that are already loaded
  load() { return Promise.resolve(null); }
  drop() { }
}
/* a few seconds of a template: its own pattern, looks, title and words */
async function tpMake(t, cv) {
  const own = tpOwn(), h = [...t.id].reduce((s, c) => (s * 31 + c.charCodeAt(0)) >>> 0, 7), i0 = Math.max(0, TP_ORDER.indexOf(TP_FIRST[t.id] || TP_ORDER[h % TP_ORDER.length]));
  const beat = 60 / (STYLES[t.music] || STYLES.sunny).bpm, segs = [], set = own ? [] : tpSet(t), n = own ? own.list.length : set.length || 6, day0 = Date.UTC(2026, 10, 20); let at = 0;
  const pics = own ? own.list.map(x => ({ img: x.img, info: vShotInfo(x.c), c: x.c })) : await Promise.all(Array.from({ length: n }, (_, k) => set[k] || TP_ORDER[(i0 + k * [1, 2, 4, 5, 7][h % 5]) % TP_ORDER.length]).map(async (k, j) => ({ img: await tpImg(k), info: { t: day0 + j * (t.pack === 'travel' ? 15.4 : 2.7) * 36e5 + 6.2 * 36e5, day0, spot: TP_PHOTOS[k] || '' }, c: {} })));
  const place = own ? tplFill('{place}') : pics[0].info.spot, fill = own ? s => tplFill(s) : s => tplPlace(s, place).replace(/\{year\}/g, 2026).replace(/\{next\}/g, 2027).replace(/\{month\}/g, 'November').replace(/\{days\}/g, '4 days').replace(/\{n\}/g, 48).trim();
  const long = t.ttl?.b ? Math.min(8, t.ttl.b * beat * 1.2) : 8; // the title is on for most of the preview
  for (let k = 0; at < long && k < 24; k++) {
    const x = k < t.seq.length ? t.seq[k] : t.once ? null : t.seq[(t.loop || 0) + (k - t.seq.length) % (t.seq.length - (t.loop || 0))]; if (!x) break; const p = pics[k % pics.length];
    segs.push({ clip: 'p' + k, p, start: at, dur: x.b * beat, still: true, sp: 1, tr: k ? x.tr : undefined, fx: x.fx, kf: x.kf, lay: x.lay, bg: 'fill', look: x.look || t.look || 'natural', txt: fill(tvFill(x.t, p.info)) }); at += x.b * beat;
  }
  const layers = [], shots = segs.map((s, si) => ({ clip: s.clip, roll: 1, in: 0, dur: s.dur, start: s.start, still: true, si })), ts = pics.map(p => p.info.t).filter(Boolean);
  tplLayers(t, { segs, shots, total: at, beat, off: 0 }, { fill, info: s => s.p.info, ts, n: own ? V.clips.length : 48, route: () => [], push: L => layers.push({ id: 'p' + layers.length, ...L }) });
  await Promise.all([ttlFonts(layers), fontsFor(layers.map(L => L.text).join(' '))]);
  const pl = new TplTile(cv, { segs, shots, total: at, beat, off: 0 }, null, null, {}); pl.layers = layers; pl.hookText = fill(t.hook); segs.forEach((s, i) => pl.ready.set(i, { kind: 'photo', img: s.p.img, c: s.p.c })); return pl;
}
/* the auto-edit styles of the Creator styles tab, as patterns a preview can play. The words stand in for the captions */
const TP_STYLES = Object.fromEntries([
  ['vlog', { seq: [{ b: 4, kf: 'in' }, { b: 2, tr: 'whip', t: 'so today' }, { b: 2, t: 'we are going', kf: 'punch' }, { b: 2, tr: 'slide', t: 'somewhere new' }], loop: 1, tx: { style: 'tag', color: '#ffe14d', y: 0.76, size: 1.1, anim: 'pop' } }],
  ['talk', { seq: ['LISTEN', 'TO', 'THIS', 'ONE', 'THING'].map((t, i) => ({ b: i % 2 ? 1 : 2, kf: i % 2 ? 'punch' : 'in', t })), tx: { style: 'outline', color: '#ffe14d', y: 0.62, size: 1.9, anim: 'pop' } }],
  ['travel', { pack: 'travel', seq: [{ b: 2, kf: 'in' }, { b: 2, tr: 'whip' }, { b: 1, tr: 'flash' }, { b: 1, tr: 'flash' }, { b: 2, tr: 'slide' }, { b: 4, tr: 'zoom', kf: 'out' }] }],
  ['food', { seq: [{ b: 4, kf: 'in' }, { b: 2, tr: 'slide', kf: 'punch', t: 'first bite' }, { b: 2, tr: 'whip', t: 'okay wow' }, { b: 2, tr: 'flash', kf: 'in', t: '10 on 10' }], loop: 1, tx: { style: 'tag', color: '#ffe14d', y: 0.76, size: 1.1, anim: 'pop' } }],
  ['cine', { bars: true, seq: [{ b: 4, tr: 'fade', kf: 'in' }, { b: 4, tr: 'fade', kf: 'right' }, { b: 2, tr: 'fade' }, { b: 4, tr: 'dip', kf: 'out' }] }],
].map(([k, t]) => ['style-' + k, { id: 'style-' + k, pack: 'creator', emoji: '🎬', music: VSTYLE[k].music, look: VSTYLE[k].look, hook: VSTYLE[k].hook, ...t }]));
const tpHTML = t => `<span class="vtp" data-tp="${esc(t.id)}" aria-hidden="true"><i>${esc(t.emoji)}</i></span>`;
/* one gallery card: moving picture, name, and a badge */
function tplCard(t, act, pressed) { const b = tplBadge(t); return `<button class="tcard vt" data-act="${act}" data-id="${esc(t.id)}"${pressed == null ? '' : ` aria-pressed="${pressed}"`} title="${esc(tplDesc(t))}">${tpHTML(t)}<b data-noi18n>${esc(tplName(t))}</b><span class="vtd" data-noi18n>${esc(tplDesc(t))}</span>${b ? `<em>${b}</em>` : ''}</button>`; }
const tpFree = x => { x.pl?.cleanup(); x.pl = null; };
/* after a picker is painted: put each tile's canvas in place and start the ones on screen */
function tpMount() {
  const own = tpOwn(), key = own ? own.key + (V.tripPlace || '') : ''; if (key !== TP.key) { TP.tiles.forEach(tpFree); TP.tiles.clear(); TP.key = key; }
  if (window.IntersectionObserver) TP.io = TP.io || new IntersectionObserver(es => { for (const e of es) { const x = TP.tiles.get(e.target.dataset.tp); if (x && x.el === e.target) { x.on = e.isIntersecting; if (!x.on) tpFree(x); } else if (!e.target.isConnected) TP.io.unobserve(e.target); } tpRun(); }, { rootMargin: '60px' });
  for (const el of document.querySelectorAll('.vtp[data-tp]')) {
    const id = el.dataset.tp; let x = TP.tiles.get(id); if (x?.el === el) continue;
    if (!x) { x = { id, cv: canvasOf(TP_W, TP_H), t: 0, drawn: false }; TP.tiles.set(id, x); }
    x.el = el; x.on = !TP.io; el.append(x.cv); if (x.drawn) el.classList.add('on'); TP.io?.observe(el);
  }
  tpRun();
}
const tpStill = () => matchMedia('(prefers-reduced-motion:reduce)').matches || navigator.connection?.saveData;
const tpBusy = () => document.hidden || V.busy || V.player || S.player || document.body.classList.contains('ved') || (typeof Q !== 'undefined' && Q.open);
function tpRun() { if (!TP.raf) TP.raf = requestAnimationFrame(tpTick); }
function tpTick(now) {
  TP.raf = 0; const on = [...TP.tiles.values()].filter(x => x.on && x.el?.isConnected); if (!on.length || document.hidden) return;
  if (tpBusy()) { on.forEach(tpFree); return void setTimeout(tpRun, 700); }
  const still = tpStill(), dt = Math.min(200, now - TP.last);
  if (now - TP.last > 70) { // about 14 pictures a second is plenty at this size
    TP.last = now; const first = on.filter(x => !x.drawn), play = (first.length ? first : on).slice(0, still ? 2 : TP_MAX);
    for (const x of on) if (!play.includes(x) && x.pl) tpFree(x);
    for (const x of play) {
      if (!x.pl) { if (!x.wait) { const t = TP_STYLES[x.id] || V.tplData.list.find(t => t.id === x.id); if (!t) { x.on = false; continue; } x.wait = tpMake(t, x.cv).then(pl => { if (TP.tiles.get(x.id) === x && x.on) x.pl = pl; else pl.cleanup(); }, () => { x.on = false; }).finally(() => { x.wait = null; }); } continue; }
      if (x.drawn && still) continue;
      if (!x.drawn) x.t = Math.min(1.6, x.pl.plan.total * 0.4); else x.t = (x.t + dt / 1000) % x.pl.plan.total; // starts where the title can be read
      try { x.pl.frame(x.t, false); x.drawn = true; x.el.classList.add('on'); } catch (e) { x.on = false; tpFree(x); console.error(e); }
    }
    if (still && on.every(x => x.drawn)) { on.forEach(tpFree); return; }
  }
  TP.raf = requestAnimationFrame(tpTick);
}
document.addEventListener('visibilitychange', () => { if (!document.hidden) tpRun(); });
Object.assign(window.TripEdit, { TP, tpMake, tpMount, skyCut }); // handy for testing
