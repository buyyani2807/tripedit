/* ---------- Friends trip: pick the best together ----------
   Similar shots from everyone (the same view from two phones, a burst, repeated poses) are grouped with the Best shots code
   (best.js), each take shows who added it, and anyone can star favourites. The organiser decides what goes in the reel:
   In, Out, or left to TripEdit. Nothing is deleted: a photo that is left out stays in the shared trip.
   To compare photos without downloading them all, each one is measured once (from its small preview; faces from the
   photo itself, only for photos that have look-alikes) on whichever phone opens this first, and the numbers are shared. */
const FTP_V = 1;
S.ftp = null; // { trip, metas: Map(id -> {m, fa}), busy, done, total, filter }
const ftpOwner = G => G.trip.owner === G.me;
A.ftPicks = () => { if (!S.ft?.G) return; go('ftpick'); };
function viewFtPick() {
  const F = S.ft; if (!F?.G) return go(F ? 'friends' : 'home');
  if (S.ftp?.trip !== F.rec.id) S.ftp = { trip: F.rec.id, metas: new Map(), busy: false, done: 0, total: 0, filter: '' };
  main.innerHTML = `<section class="band"><div class="wrap" style="max-width:980px" id="ftpWrap"></div></section>`;
  ftpPaint(); ftpMeasure();
}
/* a picking item built from what the trip shares: the same shape best.js works with */
function ftpItems() {
  const F = S.ft, G = F.G, M = S.ftp.metas;
  return G.items.map(i => { const x = M.get(i.id); return { id: i.id, g: i, type: i.kind, time: i.time || i.added, m: x?.m || null, fa: x?.fa || null }; });
}
/* groups across everyone's photos, the take TripEdit suggests in each (favourites count a little), and what each item ends up as */
function ftpPlan() {
  const all = ftpItems(), photos = all.filter(x => x.type === 'photo' && x.m), groups = [];
  for (const { items, kind } of groupSimilar(photos)) {
    if (items.length < 2) continue;
    const ranked = rankGroup(items), score = x => x._bs + 0.06 * x.g.votes.length;
    const auto = [...ranked].sort((a, b) => score(b) - score(a))[0];
    groups.push({ items: ranked, kind, auto });
  }
  const inGroup = new Map(); for (const g of groups) for (const x of g.items) inGroup.set(x.id, g);
  const eff = new Map();
  for (const x of all) {
    const p = x.g.pick, g = inGroup.get(x.id);
    eff.set(x.id, p === 'in' ? 'in' : p === 'out' ? 'out' : g ? (g.items.some(y => y.g.pick === 'in') ? 'out' : x === g.auto ? 'auto' : 'out') : 'auto');
  }
  return { all, groups, inGroup, eff };
}
/* the shared measurements so far (no downloading or measuring here) */
async function ftpLoadMetas() {
  const F = S.ft; if (S.ftp?.trip !== F.rec.id) S.ftp = { trip: F.rec.id, metas: new Map(), busy: false, done: 0, total: 0, filter: '' };
  const r = await ftApi({ action: 'metas', trip: F.rec.id, key: F.rec.key });
  for (const [id, s] of Object.entries(r.metas || {})) { try { const x = JSON.parse(s); if (x.v === FTP_V) S.ftp.metas.set(id, x); } catch (e) { } }
}
/* what the reel uses: the organiser's In picks, plus everything left to TripEdit (other takes of a group and Out stay behind) */
async function ftpForReel() {
  try { await ftpLoadMetas(); } catch (e) { }
  const { eff } = ftpPlan(); return eff;
}

/* ---------- measuring: once per photo for the whole group ---------- */
async function ftpMeasure() {
  const P = S.ftp, F = S.ft; if (P.busy) return; P.busy = true;
  try {
    await ftpLoadMetas(); ftpPaint();
    // 1. every photo: its numbers from the small preview (sharpness, light, colours, a brightness grid)
    const todo = F.G.items.filter(i => i.kind === 'photo' && !P.metas.has(i.id)); P.total = todo.length; P.done = 0; let out = {};
    const flush = async () => { if (!Object.keys(out).length) return; const o = out; out = {}; try { await ftApi({ action: 'meta', ...ftWho(F.rec), metas: o }); } catch (e) { } };
    for (const i of todo) {
      if (S.ft !== F || S.view !== 'ftpick') break;
      try {
        const b = await (await fetch(ftUrl(F.rec, i.id, 'thumb'))).blob(), bm = await decodeImage(b), c = scaled(bm, 256); bm.close?.();
        const x = { v: FTP_V, m: analyzeCanvas(c) }; freeCanvas(c); P.metas.set(i.id, x); out[i.id] = JSON.stringify(x);
      } catch (e) { }
      P.done++; if (Object.keys(out).length >= 20) await flush(); ftpPaintProg(); await idle();
    }
    await flush(); ftpPaint();
    // 2. faces, only for photos that have look-alikes (eyes open, smiles, facing the camera decide between takes)
    if (S.faceOff) return;
    const loose = groupSimilar(ftpItems().filter(x => x.type === 'photo' && x.m), true).filter(g => g.items.length > 1).flatMap(g => g.items).filter(x => !x.fa);
    P.total = loose.length; P.done = 0; P.faces = true;
    for (const x of loose) {
      if (S.ft !== F || S.view !== 'ftpick') break;
      try {
        await faceTools();
        const b = await (await fetch(ftUrl(F.rec, x.id, 'file'))).blob(), bm = await decodeImage(b), c = scaled(bm, FACE_MAX); bm.close?.();
        try { x.fa = { v: FACE_V, f: await faceScan(c, x.m.skin || 0) }; } finally { freeCanvas(c); }
        const m = P.metas.get(x.id); m.fa = x.fa; m.m.faces = mainFaces(x.fa).length; out[x.id] = JSON.stringify(m);
      } catch (e) { if (!FACES) { S.faceOff = true; break; } }
      P.done++; if (Object.keys(out).length >= 5) await flush(); ftpPaintProg(); await idle();
    }
    await flush();
  } catch (e) { toast('Couldn’t compare the photos: ' + e.message); }
  finally { P.busy = false; P.faces = false; P.total = 0; if (S.view === 'ftpick') ftpPaint(); }
}
const ftpProgHTML = () => { const P = S.ftp; return P?.busy && P.total ? `<div class="note">${P.faces ? 'Checking faces in similar shots' : 'Comparing everyone’s photos'}… ${P.done} of ${P.total}<div class="bar" style="margin-top:6px"><span style="width:${Math.round(P.done / P.total * 100)}%"></span></div></div>` : ''; };
function ftpPaintProg() { const el = $('#ftpProg'); if (el) el.innerHTML = ftpProgHTML(); }

/* ---------- the screen ---------- */
function ftpTile(x, eff, G, F, big) {
  const i = x.g, mine = i.votes.includes(G.me), own = ftpOwner(G), e = eff.get(i.id), isNew = G.trip.selAt && i.added > G.trip.selAt;
  const tag = i.pick === 'in' ? '<span class="ftpt in">In the reel</span>' : i.pick === 'out' ? '<span class="ftpt out">Left out</span>' : e === 'auto' && big ? '<span class="ftpt sug">Suggested</span>' : e === 'out' && big ? '<span class="ftpt other">Other take</span>' : '';
  return `<div class="ftp ${e === 'out' ? 'dim' : ''}" data-id="${i.id}">
    <button class="fti" data-act="ftView" data-id="${i.id}" aria-label="Open"><img src="${ftUrl(F.rec, i.id, 'thumb')}" alt="" loading="lazy" decoding="async">${i.kind === 'video' ? `<span class="v">${i.dur ? Math.round(i.dur) + 's' : 'clip'}</span>` : ''}<span class="by" data-noi18n style="--c:${ftColor(G, i.member)}">${esc(ftNick(G, i.member))}</span>${tag}${isNew ? '<span class="ftnew">New</span>' : ''}</button>
    ${big && x._flaws?.length ? `<p class="small muted ftpf">${esc(x._flaws.join(', '))}</p>` : big && x === big ? `<p class="small ftpf">${esc(whyText(x._bwhy || []))}</p>` : ''}
    <div class="ftpb"><button class="chip ftv" data-act="ftVote" data-id="${i.id}" aria-pressed="${mine}" aria-label="${mine ? 'Remove your vote' : 'Vote for this'}">${STAR} ${i.votes.length || ''}</button>
      ${own ? `<button class="chip" data-act="ftPickIn" data-id="${i.id}" aria-pressed="${i.pick === 'in'}">In</button><button class="chip" data-act="ftPickOut" data-id="${i.id}" aria-pressed="${i.pick === 'out'}">Out</button>` : ''}</div></div>`;
}
function ftpPaint() {
  const el = $('#ftpWrap'), F = S.ft, G = F?.G; if (!el || !G) return;
  const { all, groups, inGroup, eff } = ftpPlan(), own = ftpOwner(G), f = S.ftp.filter;
  const n = k => all.filter(x => eff.get(x.id) === k).length, chosen = all.filter(x => x.g.pick === 'in').length, fresh = all.filter(x => G.trip.selAt && x.g.added > G.trip.selAt);
  const show = x => f === 'fav' ? x.g.votes.length : f === 'new' ? fresh.includes(x) : f === 'out' ? eff.get(x.id) === 'out' : f === 'mine' ? x.g.votes.includes(G.me) : true;
  const singles = all.filter(x => !inGroup.has(x.id) && show(x)), gl = groups.filter(g => g.items.some(show));
  const who = g => [...new Set(g.items.map(x => ftNick(G, x.g.member)))];
  el.innerHTML = `<button class="btn sm ghost" data-act="ftBack">← ${esc(G.trip.title)}</button>
    <h1>Pick the best together</h1>
    <p class="muted">Similar shots from everyone are grouped so you can compare them side by side. Tap ${STAR} on your favourites. ${own ? 'You decide what goes in the reel: <b>In</b>, <b>Out</b>, or leave it to TripEdit.' : `<b data-noi18n>${esc(ftNick(G, G.trip.owner))}</b> decides what goes in the reel; your stars help.`} Nothing is deleted: left-out photos stay in the trip.</p>
    <div id="ftpProg">${ftpProgHTML()}</div>
    ${own ? `<div class="card ftprev"><div><h2>Your review</h2><p class="small muted">${plural(chosen, 'pick')} you put in · ${plural(n('out'), 'item')} left out (including other takes) · ${plural(n('auto') , 'item')} for TripEdit to choose from${G.trip.selAt ? ` · last approved ${fmtDate(G.trip.selAt)}` : ''}</p>
      ${fresh.length ? `<p class="small"><b>${plural(fresh.length, 'new photo or clip', 'new photos and clips')}</b> since you last approved. <button class="btn sm ghost" data-act="ftpFilter" data-v="new">Show them</button></p>` : ''}</div>
      <button class="btn teal" data-act="ftApprove">${G.trip.selAt ? 'Approve picks again' : 'Approve picks'}</button></div>` : ''}
    <div class="row" role="group" aria-label="Show" style="margin:14px 0 6px">${[['', 'Everything'], ['fav', 'Favourites'], ['mine', 'My stars'], ['out', 'Left out'], ...(G.trip.selAt ? [['new', 'New']] : [])].map(([v, l]) => `<button class="chip" data-act="ftpFilter" data-v="${v}" aria-pressed="${f === v}">${l}</button>`).join('')}</div>
    ${gl.length ? `<h2 style="margin-top:18px">Similar shots <span class="muted small">(${groups.length})</span></h2><div class="ftpgs">${gl.map(g => `<div class="card ftpg"><p class="small"><b>${plural(g.items.length, 'take')}</b> · from <span data-noi18n>${esc(who(g).join(', '))}</span>${g.items.some(x => x.g.pick === 'in') ? '' : ` · TripEdit suggests <b data-noi18n>${esc(ftNick(G, g.auto.g.member))}</b>’s`}</p>
      <div class="ftprow">${g.items.map(x => ftpTile(x, eff, G, F, g.auto)).join('')}</div></div>`).join('')}</div>` : ''}
    <h2 style="margin-top:18px">${gl.length ? 'Everything else' : 'All photos and clips'}</h2>
    ${singles.length ? `<div class="ftpgrid">${singles.map(x => ftpTile(x, eff, G, F, null)).join('')}</div>` : '<p class="empty">Nothing here.</p>'}`;
}
A.ftBack = () => go('friends');
A.ftpFilter = d => { S.ftp.filter = d.v; ftpPaint(); };
A.ftVote = async d => {
  const F = S.ft, i = F.G.items.find(x => x.id === d.id); if (!i) return;
  const on = !i.votes.includes(F.G.me), before = i.votes; i.votes = on ? [...i.votes, F.G.me] : i.votes.filter(m => m !== F.G.me); ftRepaint();
  try { i.votes = (await ftApi({ action: 'vote', ...ftWho(F.rec), item: i.id, on })).votes; } catch (e) { i.votes = before; toast(e.message); } ftRepaint();
};
async function ftSetPick(id, pick) {
  const F = S.ft, i = F.G.items.find(x => x.id === id); if (!i) return;
  const v = i.pick === pick ? null : pick, before = i.pick; i.pick = v; ftRepaint();
  try { await ftApi({ action: 'pick', ...ftWho(F.rec), items: [id], pick: v }); } catch (e) { i.pick = before; ftRepaint(); toast(e.message); }
}
A.ftPickIn = d => ftSetPick(d.id, 'in'); A.ftPickOut = d => ftSetPick(d.id, 'out');
A.ftApprove = async () => {
  const F = S.ft; try { F.G.trip.selAt = (await ftApi({ action: 'approve', ...ftWho(F.rec) })).selAt; if (S.ftp.filter === 'new') S.ftp.filter = ''; ftRepaint(); toast('Picks approved. New photos will wait for your review.'); } catch (e) { toast(e.message); }
};
const ftRepaint = () => { if (S.view === 'ftpick') ftpPaint(); else if (S.view === 'friends') ftPaint(); };
Object.assign(window.TripEdit, { ftpPlan }); // handy for testing

/* ---------- the group reel: creative directions, versions, and the one approved reel ----------
   Every direction makes a new version beside the others (nothing is replaced). The organiser approves one: it is
   marked on the trip for everyone, and it never changes by itself when people add photos or vote; new picks go into
   new versions. */
const FT_DIRS = [['gRecap', 'Cinematic recap', 'slow reveal, builds to the best moment'], ['gFunny', 'Funny friends edit', 'candid laughs, quick cuts on the beat'], ['gChrono', 'Trip story', 'day by day, start to finish'], ['gSocial', 'Fast social reel', '20 s teaser for Reels and Shorts']];
const ftRecOf = P => ftAll()[P.group] || null;
function ftDirHTML(P) {
  const rec = ftRecOf(P), cuts = reelCuts(P), ap = cuts.find(c => c.approved), cur = P.reel || {};
  return `<div class="ftdir"><p class="small"><b>New version in a creative direction</b> <span class="muted">(your other versions stay)</span></p>
    <div class="ftdirs">${FT_DIRS.map(([k, n, d]) => `<button class="ftd ${cur.edit === k ? 'on' : ''}" data-act="ftDir" data-k="${k}"><b>${n}</b><span class="small muted">${d}</span></button>`).join('')}</div>
    ${cur.approved ? `<p class="note">✓ This is the approved reel. New photos and votes won’t change it. Make a new version to use them.</p>`
      : ap ? `<p class="small muted">✓ Approved: version ${cuts.indexOf(ap) + 1} · ${esc(ap.name || 'Classic')}.</p>` : ''}
    ${rec?.owner && cur.segs?.length ? `<div class="row">${!cur.approved ? '<button class="btn sm teal" data-act="ftApproveCut">✓ Approve this version as our reel</button>' : ''}<button class="btn sm" data-act="ftShareDraft">${cur.draftId ? 'Share again with the group' : 'Share this draft with the group'}</button></div><p class="small muted">The group previews drafts on the trip page, reacts to shots and suggests changes. Nothing changes until you accept.</p>` : !rec?.owner ? '<p class="small muted">The organiser approves the group’s reel. Versions you make here are yours.</p>' : ''}</div>`;
}
A.ftDir = d => {
  const P = S.project; if (!P?.reel) return; stopPreview();
  const cuts = reelCuts(P), seed = Math.max(...cuts.map(c => c.seed || 1)) + 1 + Math.floor(Math.random() * 50);
  const avoidOpen = cuts.filter(c => c.edit === d.k).flatMap(c => [c.open, c.segs[0]?.id]).filter(Boolean);
  const r = planReel(P, seed, { edit: d.k, avoidOpen }); if (!r.segs.length) return toast('Add more photos or clips first');
  const same = cuts.find(c => cutChanges(c, r).length === 0); if (same) { setReel(P, same, cuts.indexOf(same)); saveProject(); refreshKeep(); return toast('That version is already here'); }
  r.changes = cutChanges(P.reel, r); cuts.push(r);
  if (cuts.length > MAX_CUTS) { const drop = cuts.findIndex(c => c !== P.reel && c !== r && !c.approved); if (drop >= 0) cuts.splice(drop, 1); }
  setReel(P, r, cuts.indexOf(r)); saveProject(); refreshKeep(); toast(`New version: ${r.name}`);
};
A.ftApproveCut = async () => {
  const P = S.project, rec = ftRecOf(P), cuts = reelCuts(P), cur = P.reel; if (!rec?.owner || !cur) return;
  try {
    const dr = await ftApi({ action: 'shareDraft', ...ftWho(rec), draft: ftDraftOf(P) }); cur.draftId = dr.id; // the group can preview the approved reel
    const n = cuts.indexOf(cur) + 1, ap = { name: cur.name || 'Classic', n, summary: cur.summary || '', len: Math.round(reelLength(P)), shots: cur.segs.length, draft: dr.id };
    await ftApi({ action: 'approveReel', ...ftWho(rec), reel: ap });
    cuts.forEach(c => { c.approved = false; }); cur.approved = true; cur.approvedAt = Date.now(); saveProject(); refreshKeep();
    toast('Approved. Everyone in the trip can see which version is the reel.');
  } catch (e) { toast(e.message); }
};

/* ---------- drafts for the group: the organiser shares a version's shot list; everyone previews it, reacts to shots and
   suggests changes. The organiser accepts (cut -> Out, add -> In: used by the next version) or ignores them. ---------- */
const FT_EMOJI = ['😂', '❤️', '🔥', '😮', '👏'];
function ftDraftOf(P) {
  const segs = (P.reel?.segs || []).map(g => { const it = itemById(g.id); return it?.groupItem ? { i: it.groupItem, d: g.dur, ...(g.cap ? { c: capText(P, g.cap).t } : {}) } : null; }).filter(Boolean);
  return { n: reelCuts(P).indexOf(P.reel) + 1, name: P.reel?.name || 'Classic', summary: P.reel?.summary || '', music: STYLES[P.reel?.music]?.name || '', segs };
}
A.ftShareDraft = async () => {
  const P = S.project, rec = ftRecOf(P); if (!rec?.owner || !P.reel) return;
  try { const r = await ftApi({ action: 'shareDraft', ...ftWho(rec), draft: ftDraftOf(P) }); P.reel.draftId = r.id; saveProject(); refreshKeep(); toast('Shared with the group. They can preview it and react on the trip page.'); } catch (e) { toast(e.message); }
};
/* the trip page: newest draft first, with a simple preview, the shot list, reactions and suggestions */
S.ftDraft = null; // { id, at (shot index), playing, timer }
function ftDraftsHTML(G, F) {
  const D = G.drafts || []; if (!D.length) return '';
  const st = S.ftDraft && D.find(d => d.id === S.ftDraft.id) ? S.ftDraft : (S.ftDraft = { id: (D.find(d => G.trip.approved?.draft === d.id) || D[0]).id, at: 0, sel: null });
  const d = D.find(x => x.id === st.id), own = ftpOwner(G), fb = (G.feedback || []).filter(f => f.draft === d.id), sel = st.sel;
  const reacts = item => { const n = {}; for (const f of fb) if (f.kind === 'react' && f.item === item) n[f.emoji] = (n[f.emoji] || 0) + 1; return Object.entries(n).map(([e, k]) => `${e}${k > 1 ? k : ''}`).join(' '); };
  const sugg = fb.filter(f => f.kind !== 'react'), open = sugg.filter(f => f.state === 'open');
  const sText = f => f.kind === 'cut' ? 'Cut this shot' : f.kind === 'add' ? 'Add this moment' : `“${esc(f.text)}”`;
  const cur = d.plan.segs[Math.min(st.at, d.plan.segs.length - 1)], ci = G.items.find(i => i.id === cur?.i);
  return `<div class="card ftdraft" id="ftDraft"><div class="row" style="justify-content:space-between;align-items:center"><h2 style="margin:0">Reel drafts</h2>
      ${D.length > 1 ? `<select data-chg="ftDraftPick" aria-label="Draft">${D.map(x => `<option value="${x.id}" ${x.id === d.id ? 'selected' : ''}>${G.trip.approved?.draft === x.id ? '✓ ' : ''}Version ${x.n} · ${esc(x.name)} · ${fmtDate(x.at)}</option>`).join('')}</select>` : ''}</div>
    <p class="small muted"><b data-noi18n>${esc(d.name)}</b>${G.trip.approved?.draft === d.id ? ' <span class="ftok">✓ approved reel</span>' : ''} · ${d.plan.len} s · ${d.plan.segs.length} shots${d.summary ? ' · ' + esc(d.summary) : ''}. ${own ? 'Shared by you.' : `Tap a shot to react or suggest a change. <b data-noi18n>${esc(ftNick(G, G.trip.owner))}</b> decides.`}</p>
    <div class="ftstage">${ci ? (ci.kind === 'video' ? `<video id="ftStageV" muted playsinline preload="metadata" poster="${ftUrl(F.rec, ci.id, 'thumb')}"></video>` : `<img src="${ftUrl(F.rec, ci.id, 'file')}" alt="">`) : ''}${cur?.c ? `<span class="ftcapt" data-noi18n>${esc(cur.c)}</span>` : ''}
      <button class="btn primary pp" data-act="ftDraftPlay">${st.playing ? 'Pause' : 'Play draft'}</button><span class="ftpos small">${st.at + 1} / ${d.plan.segs.length}</span></div>
    <div class="ftstrip">${d.plan.segs.map((g, k) => { const it = G.items.find(i => i.id === g.i); return `<button class="ftsh ${k === st.at ? 'on' : ''}" data-act="ftShot" data-k="${k}" aria-label="Shot ${k + 1}">${it ? `<img src="${ftUrl(F.rec, it.id, 'thumb')}" alt="" loading="lazy">` : ''}<small>${g.d.toFixed(1)}s</small>${reacts(g.i) ? `<span class="re">${reacts(g.i)}</span>` : ''}</button>`; }).join('')}</div>
    ${sel != null && d.plan.segs[sel] ? (() => { const g = d.plan.segs[sel], mine = fb.find(f => f.kind === 'react' && f.item === g.i && f.member === G.me); return `<div class="ftshot"><p class="small"><b>Shot ${sel + 1}</b> · by <span data-noi18n>${esc(ftNick(G, G.items.find(i => i.id === g.i)?.member))}</span></p>
      <div class="row">${FT_EMOJI.map(e => `<button class="chip" data-act="ftReact" data-e="${e}" aria-pressed="${mine?.emoji === e}">${e}</button>`).join('')}${own ? '' : '<button class="chip" data-act="ftSuggest" data-k="cut">✂ Suggest cutting it</button>'}</div></div>`; })() : ''}
    ${own ? '' : `<div class="row" style="margin-top:8px"><button class="btn sm" data-act="ftSuggest" data-k="add">+ Suggest a moment to add</button><button class="btn sm" data-act="ftSuggest" data-k="note">Write a suggestion</button></div>`}
    ${sugg.length ? `<h3 style="margin:14px 0 6px">Suggestions ${open.length ? `<span class="muted small">(${open.length} open)</span>` : ''}</h3><div class="ftsugg">${sugg.map(f => { const it = f.item && G.items.find(i => i.id === f.item); return `<div class="ftsg ${f.state}">${it ? `<img src="${ftUrl(F.rec, it.id, 'thumb')}" alt="">` : ''}<div><p class="small" style="margin:0"><b data-noi18n>${esc(ftNick(G, f.member))}</b>: ${sText(f)}</p><p class="small muted" style="margin:0">${f.state === 'accepted' ? 'Accepted' + (f.kind === 'cut' ? ' · left out of new versions' : f.kind === 'add' ? ' · in new versions' : '') : f.state === 'ignored' ? 'Not used' : 'Waiting for the organiser'}</p></div>
      <div class="row">${own && f.state === 'open' ? `<button class="btn sm teal" data-act="ftSettle" data-id="${f.id}" data-s="accepted">Accept</button><button class="btn sm ghost" data-act="ftSettle" data-id="${f.id}" data-s="ignored">Ignore</button>` : own ? `<button class="btn sm ghost" data-act="ftSettle" data-id="${f.id}" data-s="open">Undo</button>` : f.member === G.me ? `<button class="btn sm ghost" data-act="ftSettle" data-id="${f.id}" data-s="delete">Take back</button>` : ''}</div></div>`; }).join('')}</div>
      ${own && sugg.some(f => f.state === 'accepted' && f.kind !== 'note') ? '<p class="small muted">Accepted cuts and additions are used by the next version you make (Make our reel, then pick a direction). Your approved reel doesn’t change by itself.</p>' : ''}` : ''}
  </div>`;
}
const ftDraftNow = () => { const G = S.ft?.G, st = S.ftDraft; return G && st && (G.drafts || []).find(d => d.id === st.id); };
function ftDraftPaint() { const el = $('#ftDraft'), F = S.ft; if (el && F?.G) { el.outerHTML = ftDraftsHTML(F.G, F); ftDraftMedia(); } }
function ftDraftMedia() { // a clip in the preview: load it (blob, so iPhone can seek) and play the shot's seconds
  const v = $('#ftStageV'), d = ftDraftNow(); if (!v || !d) return; const g = d.plan.segs[S.ftDraft.at], F = S.ft;
  fetch(ftUrl(F.rec, g.i, 'file')).then(r => r.blob()).then(b => { if ($('#ftStageV') !== v) return; v.src = URL.createObjectURL(b); v.onloadeddata = () => { if (S.ftDraft.playing) v.play().catch(() => { }); }; }).catch(() => { });
}
function ftDraftStop() { const st = S.ftDraft; if (st) { st.playing = false; clearTimeout(st.timer); } }
A.ftDraftPlay = () => {
  const st = S.ftDraft, d = ftDraftNow(); if (!d) return;
  if (st.playing) { ftDraftStop(); return ftDraftPaint(); }
  st.playing = true; if (st.at >= d.plan.segs.length - 1) st.at = 0;
  const step = () => { if (!st.playing || S.view !== 'friends' || ftDraftNow() !== d) return ftDraftStop(); ftDraftPaint(); st.timer = setTimeout(() => { if (st.at >= d.plan.segs.length - 1) { st.playing = false; return ftDraftPaint(); } st.at++; step(); }, d.plan.segs[st.at].d * 1000); };
  step();
};
A.ftShot = d => { ftDraftStop(); S.ftDraft.at = +d.k; S.ftDraft.sel = S.ftDraft.sel === +d.k ? null : +d.k; ftDraftPaint(); };
A.ftDraftPick = (d, el) => { ftDraftStop(); S.ftDraft = { id: el.value, at: 0, sel: null }; ftDraftPaint(); };
async function ftFeedback(body) {
  const F = S.ft, d = ftDraftNow(); if (!d) return;
  try { await ftApi({ action: 'feedback', ...ftWho(F.rec), draft: d.id, ...body }); await ftLoad(true); } catch (e) { toast(e.message); }
}
A.ftReact = d => { const g = ftDraftNow()?.plan.segs[S.ftDraft.sel]; if (g) ftFeedback({ kind: 'react', item: g.i, emoji: d.e }); };
A.ftSuggest = async d => {
  const F = S.ft, G = F.G, dr = ftDraftNow(); if (!dr) return;
  if (d.k === 'cut') { const g = dr.plan.segs[S.ftDraft.sel]; if (g) { await ftFeedback({ kind: 'cut', item: g.i }); toast('Suggested. The organiser decides.'); } return; }
  if (d.k === 'note') { const t = await askText('Your suggestion for the reel', ''); if (t) { await ftFeedback({ kind: 'note', text: t }); toast('Sent to the organiser'); } return; }
  const inDraft = new Set(dr.plan.segs.map(g => g.i)), list = G.items.filter(i => !inDraft.has(i.id));
  if (!list.length) return toast('Everything in the trip is already in this draft');
  const dl = dialog(`<h3>Suggest a moment to add</h3><p class="small muted">Tap a photo or clip from the trip that should be in the reel.</p><div class="grid ftg">${list.map(i => `<button class="fti" data-id="${i.id}"><img src="${ftUrl(F.rec, i.id, 'thumb')}" alt="" loading="lazy"><span class="by" data-noi18n style="--c:${ftColor(G, i.member)}">${esc(ftNick(G, i.member))}</span></button>`).join('')}</div><div class="row"><button class="btn" id="ftAddNo">Cancel</button></div>`);
  $('#ftAddNo').onclick = () => { dl.hidden = true; };
  dl.querySelectorAll('.fti').forEach(b => b.onclick = async () => { dl.hidden = true; await ftFeedback({ kind: 'add', item: b.dataset.id }); toast('Suggested. The organiser decides.'); });
};
A.ftSettle = async d => {
  const F = S.ft, G = F.G, f = (G.feedback || []).find(x => x.id === d.id); if (!f) return;
  try {
    await ftApi({ action: 'settle', ...ftWho(F.rec), id: f.id, state: d.s });
    // an accepted cut or addition becomes the organiser's Out / In pick, so the next version uses it
    if (ftpOwner(G) && f.item && (f.kind === 'cut' || f.kind === 'add') && (d.s === 'accepted' || d.s === 'open')) {
      const pick = d.s === 'open' ? null : f.kind === 'cut' ? 'out' : 'in';
      await ftApi({ action: 'pick', ...ftWho(F.rec), items: [f.item], pick });
    }
    await ftLoad(true);
  } catch (e) { toast(e.message); }
};
