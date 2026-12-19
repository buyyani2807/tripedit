/* ---------- payments and Premium AI (only when served from the TripEdit site with its backend) ---------- */
S.pay = null; S.ent = null;
const tokenGet = () => { try { return localStorage.getItem('tripedit:token'); } catch (e) { return null; } };
const tokenSet = t => { try { t ? localStorage.setItem('tripedit:token', t) : localStorage.removeItem('tripedit:token'); } catch (e) { } };
async function api(path, body) {
  const r = await fetch('/api/' + path, body instanceof FormData ? { method: 'POST', body } : body ? { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) } : {});
  const ct = r.headers.get('content-type') || '';
  if (!ct.includes('json')) { if (r.ok) return r; throw new Error('Server error ' + r.status); }
  const j = await r.json(); if (!r.ok) throw Object.assign(new Error(j.error || 'Server error'), { status: r.status }); return j;
}
async function initPayments() {
  if (!/^https?:$/.test(location.protocol)) return;
  try { const c = await Promise.race([api('config'), sleep(4000).then(() => null)]); if (c) S.cfg = c; if (c?.payments) S.pay = c; } catch (e) { }
  growInit();
  if (!S.pay) { await acctSync(); if (S.cfg?.ai || S.cfg?.accounts || (S.cfg && abroad() !== guessAbroad())) refresh(); return; } // the country can change the currency shown
  const sid = new URLSearchParams(location.search).get('session_id');
  if (sid) {
    history.replaceState(null, '', location.pathname + location.hash);
    try { const r = await api('verify', { session_id: sid, token: tokenGet() || undefined }); tokenSet(r.token); S.ent = r; toast(r.bought ? `Thanks! ${r.bought} AI credits were added${r.premium ? ' and Premium is on' : ''}` : 'Thanks! Premium is active'); } catch (e) { toast('We couldn’t confirm the payment yet: ' + e.message); }
  } else if (tokenGet()) { try { S.ent = await api('entitlement', { token: tokenGet() }); } catch (e) { S.ent = null; } }
  await acctSync(); // signed in: the account's plan and credits (from any phone), and this phone's purchase joins the account
  refresh();
}
function payMode() { return !!S.pay?.payments; }
async function buy(plan) {
  if (acctOn() && !acctIn()) return acctSignIn('buy', () => buy(plan)); // purchases are saved to an account, so they work on any phone
  if (S.pay?.upi && !inUsd()) return buyUpi(plan);
  try { const r = await api('checkout', { plan, token: tokenGet() || undefined }); location.href = r.url; } catch (e) { toast('Checkout couldn’t start: ' + e.message); }
}
/* Razorpay (UPI, RuPay, cards, netbanking) opens in its own window over the app; the receipt it returns is checked on the server */
let rzpLoad = null;
const loadRzp = () => rzpLoad || (rzpLoad = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = res; s.onerror = () => { rzpLoad = null; rej(new Error('Couldn’t reach Razorpay. Check your connection.')); }; document.head.appendChild(s); }));
let rzpBusy = false;
async function buyUpi(plan) {
  if (rzpBusy) return; rzpBusy = true; toast('Opening secure UPI checkout…', 2500);
  try {
    const [o] = await Promise.all([api('rzp/checkout', { plan, token: tokenGet() || undefined }), loadRzp()]);
    rzpBusy = false;
    const rz = new window.Razorpay({
      key: o.key, name: 'TripEdit', description: o.description, image: location.origin + '/icons/icon-192.png',
      ...(o.order_id ? { order_id: o.order_id, amount: o.amount, currency: o.currency } : { subscription_id: o.subscription_id }),
      theme: { color: '#e8416f' }, config: { display: { preferences: { show_default_blocks: true } } },
      handler: async r => {
        toast('Confirming your payment…', 4000);
        try { const v = await api('rzp/verify', { ...r, token: tokenGet() }); tokenSet(v.token); S.ent = v; toast(v.bought ? `Thanks! ${v.bought} AI credits were added${v.premium ? ' and Premium is on' : ''}` : v.ai ? 'Thanks! Premium AI is active' : 'Thanks! Premium is active'); await acctSync(); }
        catch (e) { toast(`We couldn’t confirm the payment yet: ${e.message}. Keep this payment id for support: ${r.razorpay_payment_id}`, 12000); }
        refresh();
      },
      modal: { ondismiss: () => toast('Payment cancelled. Nothing was charged.') },
    });
    rz.on('payment.failed', r => toast('Payment failed: ' + (r.error?.description || 'please try again'), 7000));
    rz.open();
  } catch (e) { rzpBusy = false; toast('Checkout couldn’t start: ' + e.message); }
}
A.buy = d => buy(d.plan);
A.portal = async () => {
  const e = S.ent || {};
  if (e.plan === 'trip' && e.provider === 'razorpay') return toast(e.until ? `Your trip pass is active until ${new Date(e.until).toLocaleDateString()}. It doesn’t renew, so there’s nothing to cancel.` : 'Your trip pass doesn’t renew, so there’s nothing to cancel.', 6000);
  if (e.provider === 'razorpay') {
    if (e.cancelAt) return toast(`Your plan is cancelled and stays active until ${new Date(e.cancelAt).toLocaleDateString()}.`, 6000);
    const d = dialog(`<h3>Cancel your plan?</h3><p>Premium${e.ai ? ' AI' : ''} keeps working until the end of the period you have paid for, and the UPI Autopay mandate is stopped so nothing more is charged.</p><div class="row"><button class="btn" id="cxYes">Cancel plan</button><button class="btn primary" id="cxNo">Keep it</button></div>`);
    $('#cxNo').onclick = () => { d.hidden = true; };
    $('#cxYes').onclick = async () => { d.hidden = true; try { const r = await api('rzp/cancel', { token: tokenGet() }); S.ent.cancelAt = r.until || Date.now(); toast(r.until ? `Cancelled. Premium stays active until ${new Date(r.until).toLocaleDateString()}.` : 'Cancelled.', 6000); } catch (x) { toast(x.message); } };
    return;
  }
  try { const r = await api('portal', { token: tokenGet() }); location.href = r.url; } catch (x) { toast(x.message); }
};

/* Premium AI: one photo at a time, only after the user agrees */
const aiCode = () => { try { return localStorage.getItem('tripedit:aicode') || ''; } catch (e) { return ''; } };
const aiCost = op => S.cfg?.aiCost?.[op] ?? 1;
const aiCostLabel = op => aiCode() ? 'free for testers' : plural(aiCost(op), 'credit');
function aiConsent(what, op) {
  return new Promise(res => {
    const cost = aiCode() ? 'Tester access: no credits are used.' : `This uses ${plural(aiCost(op), 'AI credit')}. ${aiLeftLine()}`;
    const d = dialog(`<h3>Send this photo to the cloud?</h3><p>${esc(what)} uses TripEdit’s AI service (Stability AI models, run by Comfy). Only this photo is sent, resized and with location and other details removed. Nothing is kept after the result comes back. ${cost}</p><div class="row"><button class="btn primary" id="aiOk">Send and edit</button><button class="btn" id="aiNo">Cancel</button></div>`);
    const end = v => { d.hidden = true; res(v); }; $('#aiOk').onclick = () => end(true); $('#aiNo').onclick = () => end(false);
  });
}
const AI_UPSCALE_MAX_PX = 4e6;
const aiReady = () => !!S.cfg?.ai && (!!S.ent?.ai || S.ent?.extra > 0 || !!aiCode() || refCredits() > 0); // bought top-up and invite credits (grow.js) count too
/* after an AI use, the credits the server says are left: monthly Premium AI credits, and bought top-up credits */
function aiLeftSet(left, extra) { if (!S.ent || !left || left === 'tester') return; S.ent.credits = +left; if (extra != null && extra !== '') S.ent.extra = +extra; }
// shown wherever the tester code is in use: forgets only the stored code, nothing else on this device
const aiCodeOff = () => aiCode() ? ' <button class="btn ghost sm" data-act="aiCodeOff">Stop tester access</button>' : '';
A.aiCodeOff = () => { try { localStorage.removeItem('tripedit:aicode'); } catch (e) { } toast('Tester access is off on this device. Your projects are kept.', 5000); if (S.view === 'edit') viewEdit(); else refresh(); };
A.aiCode = () => { const v = ($('#aiCodeIn')?.value || '').trim(); if (!v) return; try { localStorage.setItem('tripedit:aicode', v); } catch (e) { } toast('Tester code saved on this device'); if (S.view === 'edit') viewEdit(); else refresh(); };
/* an edited source layer (AI result or on-device expand) replaces the photo underneath the recipe; the original file stays */
async function setLayer(it, blob, reframe) {
  const P = S.project, e = it.edit || (it.edit = defEdit());
  await DB.put('blobs', P.id + ':' + it.id + ':ai', blob); it.aiLayer = { t: Date.now() }; // t: a new layer redraws cached art looks
  if (reframe) { if (!it.preLayerEdit) it.preLayerEdit = JSON.stringify(e); reframeEdit(e, reframe.W, reframe.H, reframe.m); if (e.bg?.mask) e.bg = defEdit().bg; } // the old mask stays stored, so undo can bring it back
  saveProject(); S.edit.stroke = null; S.edit.base = null;
}
async function aiEdit(op, label, opts = {}) {
  const ed = S.edit, it = itemById(ed.id);
  if (!aiReady()) { A.plans(); return; }
  // a new AI art style starts again from the photo before the last style, so styles replace each other instead of stacking
  const restyle = op === 'aistyle' && it.aiOp === 'aistyle' && it.preStyle !== undefined;
  const bmp0 = await decodeImage(restyle ? (it.preStyle && await DB.get('blobs', S.project.id + ':' + it.id + ':prestyle').catch(() => null)) || await getBlob(it) : await getSource(it)), W0 = srcW(bmp0), H0 = srcH(bmp0), ar = W0 / H0;
  if (op !== 'upscale' && (ar > 2.5 || ar < 0.4)) { if (bmp0.close) bmp0.close(); return toast('AI edits need a photo no wider than 2.5 to 1. Crop it first.'); }
  // AI upscale works from at most 1 megapixel, so on a photo that is already big it adds nothing you can see (and still costs money)
  if (op === 'upscale' && W0 * H0 > AI_UPSCALE_MAX_PX) { if (bmp0.close) bmp0.close(); return toast(`This photo is already ${W0} × ${H0}, so AI upscale wouldn’t add visible detail. It’s for small or cropped photos (under 4 megapixels).`); }
  let mask = null;
  if (op === 'background') { mask = MASKS.get(maskKey(it)) || await loadMask(it); if (!mask) { if (bmp0.close) bmp0.close(); toast('First tap “Find the subject”, so the AI knows what to keep'); return; } }
  if (!await aiConsent(label, op)) { if (bmp0.close) bmp0.close(); return; }
  const bz = $('#busy'); bz.hidden = false; bz.textContent = op === 'restore' ? 'AI is enhancing… this can take a minute. Keep TripEdit open.' : 'Sending to AI… keep TripEdit open.';
  let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch (x) { } // a locked screen would cut the connection
  try {
    // upscale takes up to 1 megapixel in; everything else up to 2048 px
    const side = op === 'upscale' ? Math.min(1536, Math.sqrt(1e6 * Math.max(ar, 1 / ar))) : op === 'restore' ? 1536 : 2048;
    const c = scaled(bmp0, side); if (bmp0.close) bmp0.close();
    const fd = new FormData(); if (aiCode()) fd.set('code', aiCode()); else { if (tokenGet()) fd.set('token', tokenGet()); if (S.ref?.key) { fd.set('ref', S.ref.code); fd.set('refkey', S.ref.key); } }
    fd.set('op', op); fd.set('image', await toBlob(c, 'image/jpeg', 0.92), 'image.jpg'); if (opts.prompt) fd.set('prompt', opts.prompt); if (opts.style) fd.set('style', opts.style); if (opts.sky) fd.set('sky', opts.sky);
    let m = null;
    if (op === 'expand') { m = expandMargins(c.width, c.height, ed.expTo ?? 'more'); if (!m) { toast('The photo is already that shape'); bz.hidden = true; return; } for (const k of ['left', 'right', 'up', 'down']) { m[k] = Math.min(2000, m[k]); fd.set(k, String(m[k])); } }
    const mk = canvasOf(c.width, c.height), mx = mk.getContext('2d');
    if ((op === 'remove' || op === 'replace') && ed.stroke?.length) { const S0 = Math.max(c.width, c.height); mx.fillStyle = '#000'; mx.fillRect(0, 0, mk.width, mk.height); mx.strokeStyle = mx.fillStyle = '#fff'; mx.lineCap = mx.lineJoin = 'round'; for (const s of ed.stroke) { mx.lineWidth = s.r * S0 * 2; mx.beginPath(); s.pts.forEach(([u, v], i) => i ? mx.lineTo(u * c.width, v * c.height) : mx.moveTo(u * c.width, v * c.height)); if (s.pts.length === 1) { mx.arc(s.pts[0][0] * c.width, s.pts[0][1] * c.height, s.r * S0, 0, 7); mx.fill(); } else mx.stroke(); } fd.set('mask', await toBlob(mk, 'image/png'), 'mask.png'); }
    if (op === 'background') { mx.drawImage(mask, 0, 0, mk.width, mk.height); mx.globalCompositeOperation = 'difference'; mx.fillStyle = '#fff'; mx.fillRect(0, 0, mk.width, mk.height); fd.set('mask', await toBlob(mk, 'image/png'), 'mask.png'); } // white = background to repaint
    fd.set('stream', '1'); const { out, left, extra, from } = await aiFetch(fd); if (from === 'invite') { S.ref.credits = +left; refSave(); } else aiLeftSet(left, extra);
    if (op === 'aistyle' && !restyle) { // keep what the style was painted over (an earlier AI edit, or nothing: the original file)
      const prev = it.aiLayer ? await DB.get('blobs', S.project.id + ':' + it.id + ':ai').catch(() => null) : null;
      if (prev) await DB.put('blobs', S.project.id + ':' + it.id + ':prestyle', prev); it.preStyle = !!prev;
    }
    await setLayer(it, out, op === 'expand' ? { W: c.width, H: c.height, m } : null);
    if (op === 'background') { it.edit.bg.mode = 'none'; }
    it.aiOp = op; if (op !== 'aistyle') delete it.preStyle; saveProject();
    // AI enhance = the cloud detail pass plus the on-device light and colour fix, so the whole photo looks better, not only zoomed-in detail
    const autoAdded = op === 'restore' && !it.edit.auto; if (autoAdded) { it.edit.auto = true; saveProject(); }
    let dims = ''; try { const b = await createImageBitmap(out); dims = `${b.width} × ${b.height}`; if (b.close) b.close(); } catch (x) { }
    if (['restore', 'upscale', 'aistyle', 'sky'].includes(op)) await aiShowDiff(c, out, op, autoAdded).catch(x => console.warn(x));
    else toast('AI edit applied. Hold “Hold to compare” for before and after. The original is still kept.', 7000);
    if (op === 'upscale' && dims) toast(`Upscaled from ${W0} × ${H0} to ${dims}.`, 5000);
  } catch (e) {
    if (e.status === 401 && aiCode()) { try { localStorage.removeItem('tripedit:aicode'); } catch (x) { } toast('That tester code isn’t valid'); }
    else if (e.status === 429) toast(e.message);
    else if (e.dropped) toast('The connection to the AI dropped before the photo came back. Keep TripEdit open with the screen on, check your internet, and try again.', 9000);
    else toast(e.status === 501 ? 'Premium AI isn’t switched on yet' : 'AI edit failed: ' + e.message, 7000);
  }
  try { await lock?.release(); } catch (x) { }
  bz.textContent = 'Working…'; bz.hidden = true; viewEdit();
}
/* after AI enhance or upscale: a zoomed before/after with a slider, on the face if there is one, because detail is hard to see on a whole photo on a phone */
async function aiShowDiff(before, out, op, autoAdded) {
  const af = await createImageBitmap(out), W = af.width, H = af.height;
  const sm = scaled(before, 96), [, im] = px(sm), d = im.data; let sx = 0, sy = 0, n = 0;
  for (let i = 0, k = 0; i < d.length; i += 4, k++) if (isSkinPx(d[i], d[i + 1], d[i + 2])) { sx += k % sm.width; sy += Math.floor(k / sm.width); n++; }
  const face = n > sm.width * sm.height * 0.01, cx = face ? sx / n / sm.width : 0.5, cy = face ? sy / n / sm.height : 0.45;
  const whole = op === 'aistyle' || op === 'sky'; // a new look or sky shows on the whole photo; enhance and upscale show best zoomed in
  const f = 0.32 * Math.min(W, H), fw = whole ? W : f, fh = whole ? H : f, u = whole ? 0 : clamp(cx * W - f / 2, 0, W - f), v = whole ? 0 : clamp(cy * H - f / 2, 0, H - f);
  const D = whole ? 720 : Math.min(720, Math.round(f * 1.5)), DW = whole && W < H ? Math.round(D * W / H) : D, DH = whole && W > H ? Math.round(D * H / W) : D; // crop in result pixels
  const mk = (src, sw, sh) => { const c = canvasOf(DW, DH), x = c.getContext('2d'); x.imageSmoothingQuality = 'high'; const kx = sw / W, ky = sh / H; x.drawImage(src, u * kx, v * ky, fw * kx, fh * ky, 0, 0, DW, DH); return c; };
  const title = { upscale: 'AI upscale', restore: 'AI enhance', aistyle: 'AI art style', sky: 'Sky swap' }[op];
  const note = op === 'upscale' ? 'The photo is now 4× bigger with new detail, which shows when you zoom in or print.' : op === 'aistyle' ? 'The AI redrew the whole photo in the new style. Try another style any time: it starts again from your photo, so styles don’t pile up.' : op === 'sky' ? 'The AI found the sky and painted a new one. Everything else stays as it was.' : `Faces and fine detail were redrawn by the AI${autoAdded ? ', and light and colour were fixed on your phone (you can switch that off in the Auto tab)' : ''}. Old, blurry or low-light photos change most.`;
  const cb = mk(before, before.width, before.height), ca = mk(af, W, H); if (af.close) af.close();
  const dl = dialog(`<h3>${title}: before and after</h3><p class="small muted">${whole ? 'Drag the slider to compare.' : `Zoomed in on ${face ? 'the face' : 'the middle of the photo'}, where the change is easiest to see. Drag the slider.`}</p>
    <div class="ba"><span class="bal">Before</span><span class="bar2">After</span></div><input type="range" id="baR" min="0" max="100" value="50" aria-label="Before and after">
    <p class="small">${note} Hold “Hold to compare” on the editor to see the whole photo before and after.</p>
    <div class="row"><button class="btn primary" id="baOk">Done</button></div>`);
  const box = dl.querySelector('.ba'); if (whole) box.style.aspectRatio = DW + '/' + DH; cb.className = 'bab'; ca.className = 'baa'; box.prepend(cb, ca);
  const set = () => { ca.style.clipPath = `inset(0 0 0 ${$('#baR').value}%)`; }; $('#baR').oninput = set; set();
  await new Promise(r => { $('#baOk').onclick = () => { dl.hidden = true; r(); }; });
}
/* POST to /api/ai/edit. The server answers at once and sends a newline every few seconds while the AI works (so iPhone Safari
   doesn't give up on a silent request), then "TRIPEDIT-IMAGE {meta}\n" and the image, or "TRIPEDIT-ERROR {error,status}\n". */
async function aiFetch(fd) {
  let r; try { r = await api('ai/edit', fd); } catch (e) { if (e instanceof TypeError) e.dropped = true; throw e; }
  if (!r.headers.get('x-tripedit-stream')) return { out: await r.blob(), left: r.headers.get('x-credits-left'), extra: r.headers.get('x-credits-extra'), from: r.headers.get('x-credits-from') }; // older server
  let buf; try { buf = new Uint8Array(await r.arrayBuffer()); } catch (e) { throw Object.assign(new Error('connection dropped'), { dropped: true }); }
  let i = 0; while (i < buf.length && (buf[i] === 10 || buf[i] === 13 || buf[i] === 32)) i++;
  const nl = buf.indexOf(10, i); if (nl < 0) throw Object.assign(new Error('connection dropped'), { dropped: true });
  const line = new TextDecoder().decode(buf.subarray(i, nl)), sp = line.indexOf(' '), tag = line.slice(0, sp); let meta = {}; try { meta = JSON.parse(line.slice(sp + 1)); } catch (x) { }
  if (tag === 'TRIPEDIT-ERROR') throw Object.assign(new Error(meta.error || 'Server error'), { status: meta.cap ? 429 : meta.status });
  if (tag !== 'TRIPEDIT-IMAGE' || nl + 1 >= buf.length) throw Object.assign(new Error('connection dropped'), { dropped: true });
  return { out: new Blob([buf.subarray(nl + 1)], { type: meta.type || 'image/png' }), left: meta.left, extra: meta.extra, from: meta.from };
}
A.aiRemove = () => { const p = ($('#aiRepl')?.value || '').trim(); if (!S.edit.stroke?.length) return toast('Brush over the object first'); aiEdit(p ? 'replace' : 'remove', p ? 'Replacing the marked area' : 'Removing the marked object', { prompt: p }); };
A.aiBg = () => { const p = ($('#aiPrompt')?.value || '').trim(); if (!p) return toast('Describe the new background first'); aiEdit('background', 'Painting a new background', { prompt: p }); };
A.aiExpand = () => aiEdit('expand', 'Expanding the frame', { prompt: ($('#aiExpPrompt')?.value || '').trim() });
A.aiRestore = () => aiEdit('restore', 'Restoring faces and damage');
A.aiUpscale = () => aiEdit('upscale', 'Upscaling 4×');
const AI_STYLE_NAMES = { anime: 'Anime', cartoon3d: '3D cartoon', comic: 'Comic book', watercolor: 'Watercolour', fantasy: 'Fantasy', pixel: 'Pixel art', oilportrait: 'Oil portrait', miniature: 'Indian miniature' };
const AI_SKY_NAMES = { sunset: 'Golden sunset', blue: 'Clear blue', dramatic: 'Dramatic clouds', dusk: 'Pink dusk', stars: 'Starry night', rainbow: 'Rainbow' };
A.eAiStyle = d => { S.edit.aiStyle = d.k; refreshPanel(); };
A.eAiSky = d => { S.edit.aiSky = d.k; refreshPanel(); };
A.aiStyle = () => { const k = S.edit.aiStyle || 'anime'; aiEdit('aistyle', `Redrawing the photo as ${AI_STYLE_NAMES[k]}`, { style: k }); };
A.aiSky = () => { const p = ($('#aiSkyPrompt')?.value || '').trim(), k = S.edit.aiSky || 'sunset'; aiEdit('sky', `Swapping the sky for ${p ? '“' + p + '”' : AI_SKY_NAMES[k].toLowerCase()}`, p ? { prompt: p, sky: k } : { sky: k }); };
A.aiUndo = async () => { const it = itemById(S.edit.id); pushUndo(); await DB.del('blobs', S.project.id + ':' + it.id + ':ai').catch(() => { }); it.aiLayer = false; delete it.aiOp; delete it.preStyle; await DB.del('blobs', S.project.id + ':' + it.id + ':prestyle').catch(() => { }); if (it.preLayerEdit) { it.edit = JSON.parse(it.preLayerEdit); delete it.preLayerEdit; } S.edit.base = null; saveProject(); viewEdit(); };
async function getSource(it) { if (it.aiLayer) { const b = await DB.get('blobs', S.project.id + ':' + it.id + ':ai').catch(() => null); if (b) return b; } return getBlob(it); }
initPayments();
