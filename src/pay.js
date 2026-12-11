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
  if (!S.pay) { if (S.cfg?.ai) refresh(); return; }
  const sid = new URLSearchParams(location.search).get('session_id');
  if (sid) {
    history.replaceState(null, '', location.pathname + location.hash);
    try { const r = await api('verify', { session_id: sid }); tokenSet(r.token); S.ent = r; toast('Thanks! Premium is active'); } catch (e) { toast('We couldn’t confirm the payment yet: ' + e.message); }
  } else if (tokenGet()) { try { S.ent = await api('entitlement', { token: tokenGet() }); } catch (e) { S.ent = null; } }
  refresh();
}
function payMode() { return !!S.pay?.payments; }
async function buy(plan) {
  if (S.pay?.upi && !(S.payUsd && S.pay.stripe)) return buyUpi(plan);
  try { const r = await api('checkout', { plan }); location.href = r.url; } catch (e) { toast('Checkout couldn’t start: ' + e.message); }
}
/* Razorpay (UPI, RuPay, cards, netbanking) opens in its own window over the app; the receipt it returns is checked on the server */
let rzpLoad = null;
const loadRzp = () => rzpLoad || (rzpLoad = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js'; s.onload = res; s.onerror = () => { rzpLoad = null; rej(new Error('Couldn’t reach Razorpay. Check your connection.')); }; document.head.appendChild(s); }));
let rzpBusy = false;
async function buyUpi(plan) {
  if (rzpBusy) return; rzpBusy = true; toast('Opening secure UPI checkout…', 2500);
  try {
    const [o] = await Promise.all([api('rzp/checkout', { plan }), loadRzp()]);
    rzpBusy = false;
    const rz = new window.Razorpay({
      key: o.key, name: 'TripEdit', description: o.description, image: location.origin + '/icons/icon-192.png',
      ...(o.order_id ? { order_id: o.order_id, amount: o.amount, currency: o.currency } : { subscription_id: o.subscription_id }),
      theme: { color: '#e8416f' }, config: { display: { preferences: { show_default_blocks: true } } },
      handler: async r => {
        toast('Confirming your payment…', 4000);
        try { const v = await api('rzp/verify', { ...r, token: tokenGet() }); tokenSet(v.token); S.ent = v; toast(v.ai ? 'Thanks! Premium AI is active' : 'Thanks! Premium is active'); }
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
const aiReady = () => !!S.cfg?.ai && (!!S.ent?.ai || !!aiCode() || refCredits() > 0); // invite credits (grow.js) count too
A.aiCode = () => { const v = ($('#aiCodeIn')?.value || '').trim(); if (!v) return; try { localStorage.setItem('tripedit:aicode', v); } catch (e) { } toast('Tester code saved on this device'); viewEdit(); };
/* an edited source layer (AI result or on-device expand) replaces the photo underneath the recipe; the original file stays */
async function setLayer(it, blob, reframe) {
  const P = S.project, e = it.edit || (it.edit = defEdit());
  await DB.put('blobs', P.id + ':' + it.id + ':ai', blob); it.aiLayer = true;
  if (reframe) { if (!it.preLayerEdit) it.preLayerEdit = JSON.stringify(e); reframeEdit(e, reframe.W, reframe.H, reframe.m); if (e.bg?.mask) e.bg = defEdit().bg; } // the old mask stays stored, so undo can bring it back
  saveProject(); S.edit.stroke = null; S.edit.base = null;
}
async function aiEdit(op, label, opts = {}) {
  const ed = S.edit, it = itemById(ed.id);
  if (!aiReady()) { A.plans(); return; }
  const bmp0 = await decodeImage(await getSource(it)), W0 = srcW(bmp0), H0 = srcH(bmp0), ar = W0 / H0;
  if (op !== 'upscale' && (ar > 2.5 || ar < 0.4)) { if (bmp0.close) bmp0.close(); return toast('AI edits need a photo no wider than 2.5 to 1. Crop it first.'); }
  // AI upscale works from at most 1 megapixel, so on a photo that is already big it adds nothing you can see (and still costs money)
  if (op === 'upscale' && W0 * H0 > AI_UPSCALE_MAX_PX) { if (bmp0.close) bmp0.close(); return toast(`This photo is already ${W0} × ${H0}, so AI upscale wouldn’t add visible detail. It’s for small or cropped photos (under 4 megapixels).`); }
  let mask = null;
  if (op === 'background') { mask = MASKS.get(maskKey(it)) || await loadMask(it); if (!mask) { if (bmp0.close) bmp0.close(); toast('First tap “Find the subject”, so the AI knows what to keep'); return; } }
  if (!await aiConsent(label, op)) { if (bmp0.close) bmp0.close(); return; }
  const bz = $('#busy'); bz.hidden = false; bz.textContent = 'Sending to AI…';
  try {
    // upscale takes up to 1 megapixel in; everything else up to 2048 px
    const side = op === 'upscale' ? Math.min(1536, Math.sqrt(1e6 * Math.max(ar, 1 / ar))) : op === 'restore' ? 1536 : 2048;
    const c = scaled(bmp0, side); if (bmp0.close) bmp0.close();
    const fd = new FormData(); if (aiCode()) fd.set('code', aiCode()); else { if (tokenGet()) fd.set('token', tokenGet()); if (S.ref?.key) { fd.set('ref', S.ref.code); fd.set('refkey', S.ref.key); } }
    fd.set('op', op); fd.set('image', await toBlob(c, 'image/jpeg', 0.92), 'image.jpg'); if (opts.prompt) fd.set('prompt', opts.prompt);
    let m = null;
    if (op === 'expand') { m = expandMargins(c.width, c.height, ed.expTo ?? 'more'); if (!m) { toast('The photo is already that shape'); bz.hidden = true; return; } for (const k of ['left', 'right', 'up', 'down']) { m[k] = Math.min(2000, m[k]); fd.set(k, String(m[k])); } }
    const mk = canvasOf(c.width, c.height), mx = mk.getContext('2d');
    if ((op === 'remove' || op === 'replace') && ed.stroke?.length) { const S0 = Math.max(c.width, c.height); mx.fillStyle = '#000'; mx.fillRect(0, 0, mk.width, mk.height); mx.strokeStyle = mx.fillStyle = '#fff'; mx.lineCap = mx.lineJoin = 'round'; for (const s of ed.stroke) { mx.lineWidth = s.r * S0 * 2; mx.beginPath(); s.pts.forEach(([u, v], i) => i ? mx.lineTo(u * c.width, v * c.height) : mx.moveTo(u * c.width, v * c.height)); if (s.pts.length === 1) { mx.arc(s.pts[0][0] * c.width, s.pts[0][1] * c.height, s.r * S0, 0, 7); mx.fill(); } else mx.stroke(); } fd.set('mask', await toBlob(mk, 'image/png'), 'mask.png'); }
    if (op === 'background') { mx.drawImage(mask, 0, 0, mk.width, mk.height); mx.globalCompositeOperation = 'difference'; mx.fillStyle = '#fff'; mx.fillRect(0, 0, mk.width, mk.height); fd.set('mask', await toBlob(mk, 'image/png'), 'mask.png'); } // white = background to repaint
    const r = await api('ai/edit', fd); const out = await r.blob(); const left = r.headers.get('x-credits-left'); if (r.headers.get('x-credits-from') === 'invite') { S.ref.credits = +left; refSave(); } else if (S.ent && left && left !== 'tester') S.ent.credits = +left;
    await setLayer(it, out, op === 'expand' ? { W: c.width, H: c.height, m } : null);
    if (op === 'background') { it.edit.bg.mode = 'none'; saveProject(); }
    let dims = ''; try { const b = await createImageBitmap(out); dims = `${b.width} × ${b.height}`; if (b.close) b.close(); } catch (x) { }
    toast(op === 'upscale' ? `Upscaled from ${W0} × ${H0} to ${dims || '4×'}. Zoom in or print to see the new detail. Hold “Hold to compare” for before and after.`
      : op === 'restore' ? 'Restored. Hold “Hold to compare” to see before and after. Sharp, recent photos change only a little; old, blurry or low-light ones change most.'
      : 'AI edit applied. Hold “Hold to compare” for before and after. The original is still kept.', 7000);
  } catch (e) {
    if (e.status === 401 && aiCode()) { try { localStorage.removeItem('tripedit:aicode'); } catch (x) { } toast('That tester code isn’t valid'); }
    else if (e.status === 429) toast(e.message);
    else toast(e.status === 501 ? 'Premium AI isn’t switched on yet' : 'AI edit failed: ' + e.message);
  }
  bz.textContent = 'Working…'; bz.hidden = true; viewEdit();
}
A.aiRemove = () => { const p = ($('#aiRepl')?.value || '').trim(); if (!S.edit.stroke?.length) return toast('Brush over the object first'); aiEdit(p ? 'replace' : 'remove', p ? 'Replacing the marked area' : 'Removing the marked object', { prompt: p }); };
A.aiBg = () => { const p = ($('#aiPrompt')?.value || '').trim(); if (!p) return toast('Describe the new background first'); aiEdit('background', 'Painting a new background', { prompt: p }); };
A.aiExpand = () => aiEdit('expand', 'Expanding the frame', { prompt: ($('#aiExpPrompt')?.value || '').trim() });
A.aiRestore = () => aiEdit('restore', 'Restoring faces and damage');
A.aiUpscale = () => aiEdit('upscale', 'Upscaling 4×');
A.aiUndo = async () => { const it = itemById(S.edit.id); pushUndo(); await DB.del('blobs', S.project.id + ':' + it.id + ':ai').catch(() => { }); it.aiLayer = false; if (it.preLayerEdit) { it.edit = JSON.parse(it.preLayerEdit); delete it.preLayerEdit; } S.edit.base = null; saveProject(); viewEdit(); };
async function getSource(it) { if (it.aiLayer) { const b = await DB.get('blobs', S.project.id + ':' + it.id + ':ai').catch(() => null); if (b) return b; } return getBlob(it); }
initPayments();
