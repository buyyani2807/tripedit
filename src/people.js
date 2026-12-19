/* ---------- people: who is in the trip, favourites, and no one person filling the album or reel ----------
   Faces are matched on this device: MediaPipe finds the face and its eyes and mouth (best.js), a small face-recognition
   network (face-api, MIT, in public/vendor/faceapi) turns each face into 128 numbers, and faces whose numbers are close
   are taken to be the same person. Nothing leaves the phone, and the numbers stay in this project only (never in a
   Friends trip upload). Every match is a guess the person can fix: rename, star, "not them", "same person as", hide. */
const PE_V = 1, PPL_SAME = 0.52, PPL_MERGE = 0.44, PPL_KEEP = 0.5;
let FREC = null;
function faceRec() {
  if (!FREC) FREC = (async () => {
    const fa = await import(vendorURL('faceapi/face-api.esm.js'));
    try { await fa.tf.setBackend('webgl'); } catch (e) { await fa.tf.setBackend('cpu'); }
    await fa.tf.ready();
    await fa.nets.faceRecognitionNet.loadFromUri(vendorURL('faceapi'));
    return fa;
  })().catch(e => { FREC = null; throw e; });
  return FREC;
}
/* 128 numbers per face, kept small: one signed byte each (well inside the gap between same and different people) */
const peEnc = d => { const b = new Int8Array(128); for (let i = 0; i < 128; i++) b[i] = Math.max(-127, Math.min(127, Math.round(d[i] * 512))); return btoa(String.fromCharCode(...new Uint8Array(b.buffer))); };
const peDec = s => { const u = Uint8Array.from(atob(s), c => c.charCodeAt(0)), b = new Int8Array(u.buffer), d = new Float32Array(128); for (let i = 0; i < 128; i++) d[i] = b[i] / 512; return d; };
const peDist = (a, b) => { let s = 0; for (let i = 0; i < 128; i++) { const v = a[i] - b[i]; s += v * v; } return Math.sqrt(s); };
/* the face cut out the way the network was trained: eyes level, centred between eyes and mouth (dlib alignment) */
async function faceDescs(it, c, faces, pts) {
  const fa = await faceRec(), M = Math.max(c.width, c.height), chip = canvasOf(150, 150), x = chip.getContext('2d'), d = [];
  for (let i = 0; i < faces.length; i++) {
    const p = pts[i], f = faces[i];
    if (!p || f.w * M < 36) { d.push(null); continue; } // too small to tell people apart
    const [le, re, mo] = p, dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
    const size = (dist(le, mo) + dist(re, mo)) / 2 / 0.45, cx = (le[0] + re[0] + mo[0]) / 3, cy = (le[1] + re[1] + mo[1]) / 3, ang = Math.atan2(re[1] - le[1], re[0] - le[0]);
    x.setTransform(1, 0, 0, 1, 0, 0); x.fillStyle = '#000'; x.fillRect(0, 0, 150, 150);
    x.translate(75, 150 * 0.43); x.scale(150 / size, 150 / size); x.rotate(-ang); x.translate(-cx, -cy); x.drawImage(c, 0, 0);
    try { d.push(peEnc(await fa.computeFaceDescriptor(chip))); } catch (e) { d.push(null); }
  }
  freeCanvas(chip);
  it.pe = { v: PE_V, d };
}
/* photos (and clip covers) not matched yet: all of them, since dim or backlit faces show little skin colour and the
   detector's first look at a photo with no one in it is quick */
function needPeople(P) {
  if (S.pplOff || P.kind === 'photos') return [];
  return ready(P).filter(i => i.m && i.pe?.v !== PE_V && !i.peErr);
}
async function runPeopleCheck(P) {
  if (!P || S.pplRun?.P === P) return;
  await S.bestRun?.job; // one face job at a time
  const todo = needPeople(P); if (!todo.length || S.project !== P) return;
  const run = S.pplRun = { P, done: 0, total: todo.length };
  paintPpl();
  try { await faceTools(); await faceRec(); } catch (e) { S.pplOff = true; console.warn('people', e); }
  for (const it of todo) {
    if (S.project !== P || S.pplOff) break;
    if (heavySkipped('ppl', it.id)) it.peErr = true;
    else try { await heavyStep('ppl', it.id, () => analyzeFaces(it, true)); } catch (e) { it.peErr = true; console.warn('people', it.name, e); }
    run.done++; if (run.done % 4 === 0) paintPpl(); await idle();
  }
  if (S.pplRun === run) S.pplRun = null;
  if (S.project === P) {
    P._pplSig = null; curate(P); saveProject();
    // show the new picks, unless the person is watching the preview or typing: then only the People card changes
    const busy = S.player || S.rendering || document.activeElement?.matches?.('input,select,textarea');
    if (S.view === 'review' && !busy) refreshKeep();
    else { const el = $('#pplDet'); if (el) { el.outerHTML = pplHTML(P); paintFaces($('#pplDet') || document); } }
  }
}

/* ---------- who is who ----------
   P.people = [{ id, name, fav, hide, c: [face numbers it was confirmed with], no: [faces marked "not them"] }]: only
   people the person named, starred, hid or corrected are stored; everyone else is worked out again each time. */
function peopleOf(P) {
  const sig = ready(P).filter(i => i.pe?.v === PE_V).length + '|' + JSON.stringify(P.people || []);
  if (P._pplSig === sig && P._people) return P._people;
  const F = [];
  for (const it of ready(P)) {
    if (it.pe?.v !== PE_V || !it.fa?.f) continue;
    const f = it.fa.f, mx = Math.max(0, ...f.map(x => x.w));
    f.forEach((x, i) => { const d = it.pe.d[i]; if (d && x.w >= 0.45 * mx) F.push({ it, i, f: x, k: it.id + '.' + i, d: peDec(d) }); });
  }
  F.sort((a, b) => b.f.w - a.f.w); // clearest faces first: they anchor each person
  // 1. join each face to the closest person so far (never twice in one photo), or start a new one
  let C = [];
  for (const x of F) {
    let best = null, bd = PPL_SAME;
    for (const c of C) {
      if (c.items.has(x.it)) continue;
      const m = c.f.slice(0, 8); let s = 0; for (const y of m) s += peDist(x.d, y.d); s /= m.length;
      if (s < bd) { bd = s; best = c; }
    }
    if (best) { best.f.push(x); best.items.add(x.it); } else C.push({ f: [x], items: new Set([x.it]) });
  }
  const mean = c => { const m = new Float32Array(128); for (const x of c.f) for (let i = 0; i < 128; i++) m[i] += x.d[i] / c.f.length; return m; };
  // 2. the same person split in two (a profile, sunglasses, a different day): join groups that are close overall
  for (let again = true; again;) {
    again = false; C.forEach(c => c.m = mean(c));
    outer: for (let a = 0; a < C.length; a++) for (let b = a + 1; b < C.length; b++) {
      if ([...C[b].items].some(i => C[a].items.has(i))) continue;
      if (peDist(C[a].m, C[b].m) < PPL_MERGE) { C[a].f.push(...C[b].f); C[b].items.forEach(i => C[a].items.add(i)); C.splice(b, 1); again = true; break outer; }
    }
  }
  // 3. match groups to the people the person has named, starred or corrected
  const saved = (P.people || []).map(p => ({ p, c: (p.c || []).map(peDec) }));
  for (const c of C) {
    let bp = null, bd = PPL_KEEP;
    for (const s of saved) for (const v of s.c) { const dd = peDist(c.m, v); if (dd < bd) { bd = dd; bp = s.p; } }
    c.p = bp;
  }
  // faces marked "not them" leave that person and are looked at on their own
  for (const c of [...C]) {
    const no = new Set(c.p?.no || []); if (!no.size) continue;
    const out = c.f.filter(x => no.has(x.k)); if (!out.length) continue;
    c.f = c.f.filter(x => !no.has(x.k)); c.items = new Set(c.f.map(x => x.it));
    for (const x of out) C.push({ f: [x], items: new Set([x.it]), m: x.d, p: null });
  }
  C = C.filter(c => c.f.length);
  // a stored person may cover several groups (the person said they're the same): show them as one
  const byP = new Map(), list = [];
  for (const c of C) {
    if (c.p && byP.has(c.p)) { const o = byP.get(c.p); o.f.push(...c.f); c.items.forEach(i => o.items.add(i)); continue; }
    const o = { id: c.p ? c.p.id : 'f:' + c.f[0].k, p: c.p, f: [...c.f], items: new Set(c.items) };
    if (c.p) byP.set(c.p, o); list.push(o);
  }
  for (const o of list) {
    o.f.sort((a, b) => b.f.w * (1 - (b.f.bl || 0)) - a.f.w * (1 - (a.f.bl || 0)));
    o.n = o.items.size; o.name = o.p?.name || ''; o.fav = !!o.p?.fav; o.hide = !!o.p?.hide; o.cover = o.f[0];
    o.shown = !o.hide && (o.n >= 2 || !!o.p); // one face once is usually a passer-by
  }
  // numbered by how often they appear (stable when someone is starred), listed with favourites first
  list.sort((a, b) => b.n - a.n || (a.id < b.id ? -1 : 1));
  let k = 0; for (const o of list) if (o.shown) o.label = o.name || `Person ${++k}`;
  list.sort((a, b) => b.fav - a.fav);
  for (const it of ready(P)) it._who = [];
  for (const o of list) if (o.shown) for (const it of o.items) it._who.push(o.id);
  P._pplSig = sig; P._people = list;
  return list;
}
const pplShown = P => (P._people || []).filter(o => o.shown);
// an event with no starred people counts its stars (the couple, the birthday star: event.js) as favourites
const pplFavs = P => { const f = pplShown(P).filter(o => o.fav).map(o => o.id); return new Set(f.length || !P.event ? f : [...(P._stars?.ids || [])]); };
const pplLbl = o => o.name ? `<span data-noi18n>${esc(o.name)}</span>` : `<span>${o.label}</span>`;
const pplById = (P, id) => (P._people || []).find(o => o.id === id);
/* a nudge for one candidate while picks are made: favourites first, someone not yet picked, and less of whoever is
   already in most of the picks (favourites can be in more before that kicks in) */
function pplScore(P, c, sel, w = 1) {
  const who = c._who; if (!who?.length) return 0;
  const favs = pplFavs(P); let s = who.some(p => favs.has(p)) ? 0.18 * w : 0;
  const known = pplShown(P).length; if (known < 2) return s;
  const n = new Map(); let tot = 0;
  for (const x of sel) for (const p of x._who || []) { n.set(p, (n.get(p) || 0) + 1); tot++; }
  if (who.some(p => !n.get(p))) s += 0.1 * w;
  if (tot >= 4) {
    const fair = tot / known, over = Math.max(...who.map(p => (n.get(p) || 0) / fair * (favs.has(p) ? 0.6 : 1)));
    if (over > 1.6) s -= Math.min(0.22, 0.09 * (over - 1.6)) * w;
  }
  return s;
}
function pplWhy(P, it) {
  const favs = pplFavs(P), f = (it._who || []).find(p => favs.has(p)); if (!f) return '';
  if (P.event && P._stars?.auto) return `Has ${starWord(P, allStars(P, it))}`;
  const o = pplById(P, f); return o?.name ? `Has ${o.name}, one of your favourite people` : 'Has one of your favourite people';
}

/* ---------- People card on the Review screen ---------- */
function pplFaceImg(it, f, cls = 'pfc') { return `<canvas class="${cls}" width="96" height="96" data-fid="${it.id}" data-fx="${f.x}" data-fy="${f.y}" data-fw="${f.w}" data-fh="${f.h}" aria-hidden="true"></canvas>`; }
/* crop faces out of the stored thumbnails once the card is on screen */
function paintFaces(root = document) {
  for (const cv of root.querySelectorAll('canvas[data-fid]:not([data-ok])')) {
    const url = S.thumbs.get(cv.dataset.fid); if (!url) continue; cv.dataset.ok = 1;
    const im = new Image(); im.onload = () => {
      const M = Math.max(im.naturalWidth, im.naturalHeight), d = cv.dataset, w = +d.fw * M, h = +d.fh * M, side = Math.max(w, h) * 1.5;
      const x = +d.fx * M + w / 2 - side / 2, y = +d.fy * M + h / 2 - side / 2;
      cv.getContext('2d').drawImage(im, x, y, side, side, 0, 0, cv.width, cv.height);
    }; im.src = url;
  }
}
function pplProgHTML() {
  const r = S.pplRun; if (!r || r.P !== S.project) return '';
  return `<p class="small muted"><span>Finding the people in your trip on this device…</span> <span data-noi18n>${r.done} / ${r.total}</span></p>`;
}
function paintPpl() { const el = $('#pplprog'); if (el) el.innerHTML = pplProgHTML(); }
function pplHTML(P) {
  if (P.kind === 'photos') return '';
  peopleOf(P);
  const L = pplShown(P), hid = (P._people || []).filter(o => o.hide).length;
  if (!L.length && !S.pplRun) return S.pplOff ? '<p class="small muted ppl">People matching couldn’t load on this device, so picks don’t use who is in each photo.</p>' : '';
  return `<details class="ppl card" ${S.pplOpen ? 'open' : ''} id="pplDet"><summary><b>People</b> <span class="small muted">${L.length ? `${plural(L.length, 'person', 'people')} · ★ your favourites` : 'looking…'}</span></summary>
    <div id="pplprog">${pplProgHTML()}</div>
    ${L.length ? `<p class="small muted">Matched on this device from faces. It’s our guess: tap someone to name them, star a favourite, or fix a wrong match. Favourites get more of the album and reel, and nobody fills it on their own.</p>
    <div class="pplr">${L.map(o => `<div class="pp ${o.fav ? 'fav' : ''}"><button class="pfb" data-act="pplOpen" data-p="${esc(o.id)}" aria-label="Open ${esc(o.label)}">${pplFaceImg(o.cover.it, o.cover.f)}</button>
      <button class="pst" data-act="pplFav" data-p="${esc(o.id)}" aria-pressed="${o.fav}" aria-label="Favourite">${o.fav ? '★' : '☆'}</button>
      <small>${pplLbl(o)}<br><span>${plural(o.n, 'photo')}</span></small></div>`).join('')}</div>` : ''}
    ${hid ? `<p class="small muted"><span>Hidden: ${hid}</span> <button class="btn sm" data-act="pplUnhide">Show them again</button></p>` : ''}
  </details>`;
}
/* turn a worked-out person into a stored one, so a name, star or correction sticks */
function pplKeep(P, id) {
  const o = pplById(P, id); if (!o) return null; if (o.p) return o.p;
  const m = new Float32Array(128); for (const x of o.f) for (let i = 0; i < 128; i++) m[i] += x.d[i] / o.f.length;
  const p = { id: 'p' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), name: '', fav: false, hide: false, c: [peEnc(m)], no: [] };
  (P.people ||= []).push(p); return p;
}
function pplChanged(P, msg) {
  P._pplSig = null; curate(P); if (P.reel) P.reelStale = true; S.pplOpen = true; saveProject();
  if (!$('#dlg').hidden && S.pplDlg) pplDialog(S.pplDlg); refreshKeep(); if (msg) toast(msg);
}
A.pplFav = d => { const P = S.project, p = pplKeep(P, d.p); if (!p) return; p.fav = !p.fav; pplChanged(P, p.fav ? 'Starred: they’ll get more of the album and your next edits' : 'Not a favourite any more'); };
A.pplOpen = d => pplDialog(d.p);
function pplDialog(id) {
  const P = S.project; peopleOf(P); let o = pplById(P, id);
  if (!o) { const p = (P.people || []).find(x => x.id === id); o = p && pplById(P, p.id); }
  if (!o) { $('#dlg').hidden = true; S.pplDlg = null; return; }
  S.pplDlg = o.id;
  const others = pplShown(P).filter(x => x !== o);
  dialog(`<h3>${pplFaceImg(o.cover.it, o.cover.f, 'pfc big')} ${pplLbl(o)}</h3>
    <label class="small muted">Name<input type="text" data-chg="pplName" data-p="${esc(o.id)}" value="${esc(o.name)}" placeholder="Add a name" maxlength="40"></label>
    <div class="row"><button class="btn sm" data-act="pplFav" data-p="${esc(o.id)}" aria-pressed="${o.fav}">${o.fav ? '★ Favourite' : '☆ Make a favourite'}</button>
      <button class="btn sm" data-act="pplHide" data-p="${esc(o.id)}">Not part of our trip · hide</button></div>
    <p class="small muted">In ${plural(o.n, 'photo')}. Tap “Not them” on any face that isn’t this person.</p>
    <div class="pplf">${o.f.slice(0, 40).map(x => `<div>${pplFaceImg(x.it, x.f)}${o.f.length > 1 ? `<button class="chip" data-act="pplNot" data-p="${esc(o.id)}" data-k="${esc(x.k)}">Not them</button>` : ''}</div>`).join('')}</div>
    ${others.length ? `<p class="small muted">Same person as someone else? Tap them to join the two.</p><div class="pplr sm">${others.map(x => `<button class="pfb" data-act="pplMerge" data-p="${esc(o.id)}" data-q="${esc(x.id)}" aria-label="Same person as ${esc(x.label)}">${pplFaceImg(x.cover.it, x.cover.f)}<small>${pplLbl(x)}</small></button>`).join('')}</div>` : ''}
    <div class="row"><button class="btn teal" data-act="pplClose">Done</button></div>`);
  paintFaces($('#dlg'));
}
A.pplClose = () => { $('#dlg').hidden = true; S.pplDlg = null; };
A.pplName = (d, el) => { const P = S.project, p = pplKeep(P, d.p); if (!p) return; p.name = el.value.trim().slice(0, 40); S.pplDlg = p.id; pplChanged(P); };
A.pplHide = d => { const P = S.project, p = pplKeep(P, d.p); if (!p) return; p.hide = true; p.fav = false; $('#dlg').hidden = true; S.pplDlg = null; pplChanged(P, 'Hidden from People · they no longer count when picking'); };
A.pplUnhide = () => { const P = S.project; (P.people || []).forEach(p => p.hide = false); pplChanged(P, 'Everyone is shown again'); };
A.pplNot = d => { const P = S.project, p = pplKeep(P, d.p); if (!p) return; (p.no ||= []).includes(d.k) || p.no.push(d.k); S.pplDlg = p.id; pplChanged(P, 'Moved out · thanks for fixing it'); };
A.pplMerge = d => {
  const P = S.project, a = pplKeep(P, d.p), b = pplKeep(P, d.q); if (!a || !b || a === b) return;
  a.c.push(...b.c); a.no = [...new Set([...(a.no || []), ...(b.no || [])])]; a.fav = a.fav || b.fav; a.name = a.name || b.name;
  P.people = P.people.filter(x => x !== b); S.pplDlg = a.id; pplChanged(P, 'Joined as one person');
};
Object.assign(window.TripEdit, { peopleOf, runPeopleCheck, needPeople, peDist, peDec }); // handy for testing
