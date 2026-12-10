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
  try { const c = await Promise.race([api('config'), sleep(4000).then(() => null)]); if (c?.payments) S.pay = c; } catch (e) { }
  if (!S.pay) return;
  const sid = new URLSearchParams(location.search).get('session_id');
  if (sid) {
    history.replaceState(null, '', location.pathname + location.hash);
    try { const r = await api('verify', { session_id: sid }); tokenSet(r.token); S.ent = r; toast('Thanks! Premium is active'); } catch (e) { toast('We couldn’t confirm the payment yet: ' + e.message); }
  } else if (tokenGet()) { try { S.ent = await api('entitlement', { token: tokenGet() }); } catch (e) { S.ent = null; } }
  refresh();
}
function payMode() { return !!S.pay?.payments; }
async function buy(plan) {
  try { const r = await api('checkout', { plan }); location.href = r.url; } catch (e) { toast('Checkout couldn’t start: ' + e.message); }
}
A.buy = d => buy(d.plan);
A.portal = async () => { try { const r = await api('portal', { token: tokenGet() }); location.href = r.url; } catch (e) { toast(e.message); } };

/* Premium AI: one photo at a time, only after the user agrees */
function aiConsent(what) {
  return new Promise(res => {
    const d = dialog(`<h3>Send this photo to the cloud?</h3><p>${esc(what)} needs TripEdit’s AI service. Only this photo is sent, resized and with location and other details removed. It is deleted as soon as the result comes back. This uses 1 of your ${S.ent?.credits ?? 0} AI credits this month.</p><div class="row"><button class="btn primary" id="aiOk">Send and edit</button><button class="btn" id="aiNo">Cancel</button></div>`);
    const end = v => { d.hidden = true; res(v); }; $('#aiOk').onclick = () => end(true); $('#aiNo').onclick = () => end(false);
  });
}
const aiReady = () => payMode() && S.pay.ai && S.ent?.ai;
async function aiEdit(op, label, prompt) {
  const ed = S.edit, it = itemById(ed.id), P = S.project;
  if (!aiReady()) { A.plans(); return; }
  if (!await aiConsent(label)) return;
  $('#busy').hidden = false; $('#busy').textContent = 'Sending to AI…';
  try {
    const src = await getSource(it); const bmp = await decodeImage(src); const c = scaled(bmp, 2048); if (bmp.close) bmp.close();
    const fd = new FormData(); fd.set('token', tokenGet()); fd.set('op', op); fd.set('image', await toBlob(c, 'image/jpeg', 0.92), 'image.jpg'); if (prompt) fd.set('prompt', prompt);
    if (ed.stroke?.length) { const m = canvasOf(c.width, c.height), mx = m.getContext('2d'), S0 = Math.max(c.width, c.height); mx.fillStyle = '#000'; mx.fillRect(0, 0, m.width, m.height); mx.strokeStyle = mx.fillStyle = '#fff'; mx.lineCap = mx.lineJoin = 'round'; for (const s of ed.stroke) { mx.lineWidth = s.r * S0 * 2; mx.beginPath(); s.pts.forEach(([u, v], i) => i ? mx.lineTo(u * c.width, v * c.height) : mx.moveTo(u * c.width, v * c.height)); if (s.pts.length === 1) { mx.arc(s.pts[0][0] * c.width, s.pts[0][1] * c.height, s.r * S0, 0, 7); mx.fill(); } else mx.stroke(); } fd.set('mask', await toBlob(m, 'image/png'), 'mask.png'); }
    const r = await api('ai/edit', fd); const out = await r.blob(); S.ent.credits = +(r.headers.get('x-credits-left') ?? S.ent.credits);
    await DB.put('blobs', P.id + ':' + it.id + ':ai', out); it.aiLayer = true; saveProject();
    ed.stroke = null; ed.base = null; toast('AI edit applied. The original is still kept.'); viewEdit();
  } catch (e) { toast(e.status === 501 ? 'Premium AI isn’t switched on yet' : 'AI edit failed: ' + e.message); $('#busy').hidden = true; }
}
A.aiRemove = () => aiEdit('remove', 'Removing the marked object');
A.aiBg = () => aiEdit('background', 'Replacing the background', ($('#aiPrompt')?.value || '').trim());
A.aiExpand = () => aiEdit('expand', 'Expanding the frame');
A.aiRestore = () => aiEdit('restore', 'Restoring faces and damage');
A.aiUndo = async () => { const it = itemById(S.edit.id); await DB.del('blobs', S.project.id + ':' + it.id + ':ai').catch(() => { }); it.aiLayer = false; S.edit.base = null; saveProject(); viewEdit(); };
async function getSource(it) { if (it.aiLayer) { const b = await DB.get('blobs', S.project.id + ':' + it.id + ':ai').catch(() => null); if (b) return b; } return getBlob(it); }
initPayments();
