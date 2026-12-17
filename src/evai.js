/* ---------- Premium AI for events (weddings first) ----------
   1. Find the big moments: a cloud vision model (Claude Haiku via Comfy, /api/ai/moments) looks at small copies of the
      album's candidate photos and clips and names the moment in each (varmala, pheras, sindoor, cake cutting, an award…),
      rates its emotion and album worth, spots flaws (eyes closed, blocked) and writes a short caption. The album then
      makes sure every ritual is in it, the film holds on the big moments with their names on screen, chapters take the
      ceremony's real name, and flawed shots drop out. 1 credit per 20 photos, asked before anything is sent.
   2. Write the titles: one text-only call writes the film's opening title, a line for each chapter (film and album
      chapter pages) and the album's closing line. 1 credit.
   3. Shortcuts into the Premium AI tools that suit a wedding: AI enhance the cover, a painted portrait of the couple
      (oil, miniature, watercolour), and the couple's photo brought to life as a 5-second clip for the film.
   Results are kept with the event (it.ai, P.event.story); the photos are only sent when the person says yes. */
const EVAI_V = 1, EVAI_BATCH = 20, EVAI_MAX = 300;
const MOMENT_NAMES = {
  getting_ready: 'Getting ready', haldi: 'Haldi', mehendi: 'Mehendi', sangeet_dance: 'Sangeet', baraat: 'Baraat', varmala: 'Varmala', pheras: 'Pheras', kanyadaan: 'Kanyadaan',
  sindoor: 'Sindoor', mangalsutra: 'Mangalsutra', vidaai: 'Vidaai', ring_exchange: 'Ring exchange', first_look: 'First look', couple_portrait: 'The couple', family_portrait: 'Family',
  stage_group: 'Stage photos', blessings: 'Blessings', emotional: 'Emotional moment', dance: 'Dance', decor: 'Decor', detail: 'Details', food: 'Food', cake_cutting: 'Cake cutting',
  speech: 'Speech', entry: 'Grand entry', keynote: 'Keynote', speaker: 'Speaker', panel: 'Panel', audience: 'Audience', award: 'Awards', networking: 'Networking',
  team_photo: 'Team photo', stage: 'On stage', registration: 'Registration', branding: 'Branding', activity: 'Activity', candles: 'Candles', gifts: 'Gifts', games: 'Games',
  puja: 'Puja', aarti: 'Aarti', other: 'Other',
};
// the moments an album must not miss: the first good photo of each, in its chapter, goes in
const KEY_MOMENTS = new Set(['haldi', 'mehendi', 'baraat', 'varmala', 'pheras', 'kanyadaan', 'sindoor', 'mangalsutra', 'vidaai', 'ring_exchange', 'first_look', 'blessings', 'entry',
  'cake_cutting', 'candles', 'award', 'keynote', 'puja', 'aarti', 'team_photo']);
// a chapter where these moments show is named after the ceremony
const MOMENT_CHAPTER = { haldi: 'Haldi', mehendi: 'Mehendi', sangeet_dance: 'Sangeet', baraat: 'Baraat', varmala: 'Wedding', pheras: 'Wedding', kanyadaan: 'Wedding', sindoor: 'Wedding',
  mangalsutra: 'Wedding', vidaai: 'Vidaai', ring_exchange: 'Engagement', cake_cutting: 'Cake cutting', award: 'Awards', keynote: 'Keynote', puja: 'Puja', aarti: 'Puja' };
const evAi = it => it?.ai?.v === EVAI_V ? it.ai : null;
const evMoKey = it => { const a = evAi(it); return a && KEY_MOMENTS.has(a.mo) && a.flaw === 'none' ? a.mo : ''; };
/* the AI's say in the album and the film's picks: emotion and album worth up, flawed shots down */
function evAiScore(it) {
  const a = evAi(it); if (!a) return 0;
  return 0.07 * a.em + 0.05 * a.keep + (KEY_MOMENTS.has(a.mo) ? 0.08 : 0) - (a.flaw !== 'none' ? 0.35 : 0) - (a.mo === 'stage_group' ? 0.06 : 0);
}
const evFlawText = { eyes_closed: 'eyes closed', blurry: 'blurry', awkward: 'awkward moment', cut_off: 'someone cut off', blocked: 'view blocked' };
// after the picks: every ritual the AI found gets its best photo in the album, in its chapter
function evEnsureMoments(P, picks, cands) {
  const have = new Set(picks.map(p => p._day + '|' + evMoKey(p)));
  const best = new Map();
  for (const c of cands) { const k = evMoKey(c); if (!k || picks.includes(c)) continue; const id = c._day + '|' + k; if (have.has(id)) continue; const a = evAi(c), b = best.get(id); if (!b || a.em + a.keep + c._q > evAi(b).em + evAi(b).keep + b._q) best.set(id, c); }
  for (const c of best.values()) { picks.push(c); c._evKey = true; }
}
function evAiWhy(P, p) {
  const a = evAi(p); if (!a) return '';
  if (KEY_MOMENTS.has(a.mo) && a.flaw === 'none') return `${MOMENT_NAMES[a.mo]}${a.cap ? ': ' + a.cap.toLowerCase() : ''} (found by AI)`;
  if (a.em >= 3 && a.cap) return `${a.cap} (AI: a moment to treasure)`;
  return '';
}
const evAiSkip = it => { const a = evAi(it); return a && a.flaw !== 'none' ? `AI noticed: ${evFlawText[a.flaw]}` : ''; };
/* the chapter's ceremony, from the moments found in it (only when clear) */
function evAiChapterName(d) {
  const n = new Map(); let seen = 0;
  for (const it of d.items) { const a = evAi(it); if (!a) continue; seen++; const c = MOMENT_CHAPTER[a.mo]; if (c) n.set(c, (n.get(c) || 0) + 1); }
  const top = [...n].sort((a, b) => b[1] - a[1])[0];
  return top && top[1] >= 2 && top[1] >= seen * 0.2 ? top[0] : '';
}

/* ---------- running it ---------- */
// which photos and clips to show the AI: the album's picks and the next best of each chapter, at most EVAI_MAX
function evAiTodo(P) {
  const out = [];
  for (const d of P._days || []) {
    const its = d.items.filter(i => i.status === 'done' && !i.excluded && S.thumbs.get(i.id));
    const picks = its.filter(i => i._pick), rest = its.filter(i => !i._pick && !/^(Blurry|Too dark|Overexposed)/.test(i._skip || '')).sort((a, b) => (b._q || 0) - (a._q || 0));
    out.push(...picks, ...rest.slice(0, Math.max(6, Math.round(picks.length * 0.8))));
  }
  return out.filter(i => !evAi(i)).slice(0, EVAI_MAX);
}
async function evAiThumb(it) {
  const im = new Image(); im.src = S.thumbs.get(it.id); await im.decode();
  const c = scaled(im, 384), b = await toBlob(c, 'image/jpeg', 0.78); freeCanvas(c);
  const u = new Uint8Array(await b.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode.apply(null, u.subarray(i, i + 0x8000));
  return btoa(s);
}
const evAiWho = () => aiCode() ? { code: aiCode() } : { token: tokenGet() || undefined, ...(S.ref?.key ? { ref: S.ref.code, refkey: S.ref.key } : {}) };
function evAiAsk(title, what, credits) {
  return new Promise(res => {
    const d = dialog(`<h3>${esc(title)}</h3><p>${what}</p><p class="small muted">${aiCode() ? 'Tester access: no credits are used.' : `This uses ${plural(credits, 'AI credit')}. ${aiLeftLine()}`} Nothing is kept by the AI service.</p>
      <div class="row"><button class="btn primary" id="evaOk">Yes, go ahead</button><button class="btn" id="evaNo">Not now</button></div>`);
    const end = v => { d.hidden = true; res(v); }; $('#evaOk').onclick = () => end(true); $('#evaNo').onclick = () => end(false);
  });
}
A.evAiMoments = async () => {
  const P = S.project; if (!P?.event || S.evAiRun) return; if (!aiReady()) return A.plans();
  const todo = evAiTodo(P); if (!todo.length) return toast('The AI has already looked at the album’s photos');
  const n = Math.ceil(todo.length / EVAI_BATCH);
  if (!await evAiAsk('Find the big moments with AI?', `Small copies of ${plural(todo.length, 'photo')} and clip covers (the album’s picks and the next best of each chapter) go to TripEdit’s AI service (Claude, run by Comfy), with location and other details removed. It names each moment (varmala, pheras, sindoor…), spots closed eyes and writes short captions.`, n * aiCost('moments'))) return;
  const run = S.evAiRun = { P, done: 0, total: todo.length }; refreshKeep();
  let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch (x) { }
  let err = null;
  try {
    for (let k = 0; k < todo.length && S.project === P; k += EVAI_BATCH) {
      const batch = todo.slice(k, k + EVAI_BATCH), images = [];
      for (const it of batch) { try { images.push({ id: it.id, b64: await evAiThumb(it) }); } catch (e) { } }
      if (!images.length) continue;
      const r = await api('ai/moments', { task: 'moments', type: evType(P), images, ...evAiWho() });
      for (const o of r.photos || []) { const it = P.items.find(i => i.id === o.id); if (it) it.ai = { v: EVAI_V, mo: o.mo, em: o.em, keep: o.keep, flaw: o.flaw, cap: o.cap }; }
      if (r.from === 'invite') { S.ref.credits = +r.left; refSave(); } else aiLeftSet(r.left, r.extra);
      run.done = Math.min(todo.length, k + EVAI_BATCH); evAiPaint(); saveProject();
    }
  } catch (e) { err = e; }
  try { await lock?.release(); } catch (x) { }
  S.evAiRun = null;
  if (S.project !== P) return;
  P._edl = null; curate(P); remakeReel(P); saveProject(true); refreshKeep();
  if (err) toast(err.status === 429 ? err.message : 'AI stopped: ' + err.message + (run.done ? ` The first ${run.done} photos are done; tap again to finish.` : ''), 8000);
  else { const k = new Set(ready(P).map(evMoKey).filter(Boolean)); toast(`AI found ${plural(k.size, 'key moment')}. The album and the film now include them.`, 6000); }
};
A.evAiStory = async () => {
  const P = S.project; if (!P?.event) return; if (!aiReady()) return A.plans();
  if (!await evAiAsk('Write the titles with AI?', 'The chapter names, the moments found in each, and the names you typed go to TripEdit’s AI service. No photos are sent. It writes the film’s opening title, a line for each chapter and the album’s closing line. You can change any of them.', aiCost('story'))) return;
  const days = P._days || [], chapters = days.map(d => ({ name: dayLabel(P, d.key), moments: [...new Set(d.items.map(i => evAi(i)?.mo).filter(m => m && m !== 'other').map(m => MOMENT_NAMES[m]))] }));
  const btn = $('[data-act=evAiStory]'); if (btn) { btn.disabled = true; btn.textContent = 'AI is writing the titles…'; }
  try {
    const r = await api('ai/moments', { task: 'story', type: evType(P), names: P.event.names || '', chapters, ...evAiWho() });
    if (r.from === 'invite') { S.ref.credits = +r.left; refSave(); } else aiLeftSet(r.left, r.extra);
    P.event.story = { sub: r.sub, end: r.end, ch: Object.fromEntries(days.map((d, i) => [d.key, r.chapters[i] || ''])) };
    if (r.title) { P.title = r.title; P.titleEdited = true; }
    if (P.print) { P.print.title = P.title; P.print.sub = r.sub || P.print.sub; }
    saveProject(); dropRendered(); refreshKeep(); toast('Titles written. Edit any of them under “Film and album titles”.', 6000);
  } catch (e) { toast(e.status === 429 ? e.message : 'AI couldn’t write the titles: ' + e.message, 7000); }
  if (S.project === P) refreshKeep();
};
A.evStoryEdit = (d, el) => { const P = S.project, st = P?.event?.story; if (!st) return; const v = el.value.trim().slice(0, 80); if (d.k === 'ch') st.ch[d.key] = v; else st[d.k] = v; saveProject(); dropRendered(); };
function evAiPaint() { const el = $('#evAiProg'), r = S.evAiRun; if (el && r) el.innerHTML = evAiProgHTML(r); }
const evAiProgHTML = r => `<div class="note">AI is looking at the photos… ${r.done} of ${r.total}<div class="bar" style="margin-top:6px"><span style="width:${Math.round(r.done / r.total * 100)}%"></span></div></div>`;

/* ---------- premium tools for the album ---------- */
// the strongest photo of the couple (or star) together: for the painted portrait and the moving photo
function evStarPhoto(P) {
  const ph = (P._picks || []).filter(i => i.type === 'photo'), sc = i => (i._q || 0) + (allStars(P, i) ? 1 : 0) + (evAi(i)?.mo === 'couple_portrait' ? 0.6 : 0) + 0.1 * (evAi(i)?.em || 0);
  return ph.sort((a, b) => sc(b) - sc(a))[0] || null;
}
A.evEnhanceCover = () => { const P = S.project; if (!P?._cover) return toast('Pick a cover first'); A.edit({ id: P._cover }); S.edit.tool = 'ai'; viewEdit(); toast('Tap “Enhance with AI” to redraw the cover’s faces and detail.', 5000); };
A.evPortrait = () => { const it = evStarPhoto(S.project); if (!it) return; A.edit({ id: it.id }); S.edit.tool = 'ai'; S.edit.aiStyle = 'oilportrait'; viewEdit(); toast('Pick a painting style, then tap “Make it…”. The painting goes in the album like any photo.', 6000); };
A.evAlive = async () => {
  const it = evStarPhoto(S.project); if (!it) return;
  const b = await getSource(it).catch(() => null); if (!b) return toast('That photo isn’t on this device');
  go('aivideo'); await aivSetPhoto(b); AIV.real = true;
  AIV.prompt = 'The couple smile at each other and at the camera, wedding flowers and lights move gently'; viewAiVideo();
  toast('When the clip is ready, tap “Add to a trip” and choose this event: it joins the film.', 7000);
};

function evAiHTML(P) {
  if (!S.cfg?.ai) return '';
  const ready0 = aiReady(), done = ready(P).filter(evAi), todo = ready0 ? evAiTodo(P).length : 0, run = S.evAiRun?.P === P ? S.evAiRun : null;
  const found = new Map(); for (const it of done) { const k = evMoKey(it); if (k) found.set(k, (found.get(k) || 0) + 1); }
  const flawed = done.filter(i => evAi(i).flaw !== 'none').length, st = P.event.story, n = Math.ceil(todo / EVAI_BATCH);
  const lock = ready0 ? '' : ' <span class="pbi">★</span>';
  return `<div class="card evai"><h3>${ico('ai', 18)} Premium AI for this ${esc(evName(P).toLowerCase())}</h3>
    <div id="evAiProg">${run ? evAiProgHTML(run) : ''}</div>
    <p class="small"><b>Find the big moments.</b> <span class="muted">AI names each moment (varmala, pheras, sindoor, vidaai, cake cutting, awards…), so every ritual makes the album, the film holds on it with its name on screen, and photos with closed eyes drop out.</span></p>
    ${found.size ? `<div class="chips evmo">${[...found].map(([k, c]) => `<span class="chip">${esc(MOMENT_NAMES[k])} · ${c}</span>`).join('')}</div>` : ''}
    ${done.length ? `<p class="small muted">${plural(done.length, 'photo')} checked by AI${flawed ? `, ${flawed} with a flaw left out` : ''}.</p>` : ''}
    ${todo || !ready0 ? `<button class="btn teal sm" data-act="evAiMoments" ${run ? 'disabled' : ''}>${done.length ? 'Check the rest' : 'Find the big moments'}${ready0 ? ` · ${plural(todo, 'photo')}, ${aiCode() ? 'free for testers' : plural(n * aiCost('moments'), 'credit')}` : lock}</button>` : ''}
    <p class="small" style="margin-top:12px"><b>Write the titles.</b> <span class="muted">An opening title for the film, a line for every chapter (film and album pages) and a closing line${done.length ? ', from the moments found' : ''}.</span></p>
    <button class="btn teal sm" data-act="evAiStory">${st ? 'Write them again' : 'Write the titles'}${ready0 ? ` · ${aiCostLabel('story')}` : lock}</button>
    ${st ? `<details class="evst"><summary class="small">Film and album titles</summary>
      <label class="small muted">Line under the title<input type="text" data-chg="evStoryEdit" data-k="sub" value="${esc(st.sub || '')}" maxlength="80"></label>
      ${(P._days || []).map(d => `<label class="small muted">${esc(dayLabel(P, d.key))}<input type="text" data-chg="evStoryEdit" data-k="ch" data-key="${d.key}" value="${esc(st.ch?.[d.key] || '')}" maxlength="80"></label>`).join('')}
      <label class="small muted">Closing line<input type="text" data-chg="evStoryEdit" data-k="end" value="${esc(st.end || '')}" maxlength="80"></label></details>` : ''}
    <p class="small" style="margin-top:12px"><b>Make it premium.</b></p>
    <div class="row evtools"><button class="btn sm" data-act="evEnhanceCover">${ico('wand', 16)} AI enhance the cover${ready0 ? ` · ${aiCostLabel('restore')}` : lock}</button>
      <button class="btn sm" data-act="evPortrait">${ico('palette', 16)} Painted portrait of ${esc(starWord(P, true))}${ready0 ? ` · ${aiCostLabel('aistyle')}` : lock}</button>
      <button class="btn sm" data-act="evAlive">${ico('studio', 16)} Bring their photo to life${ready0 ? ` · ${aiCode() ? 'free for testers' : plural(aivCost(), 'credit')}` : lock}</button></div>
    ${ready0 ? `<p class="small muted">${aiLeftLine()} Every AI step asks before anything is sent.</p>` : `<p class="small muted">These use AI credits: from Premium AI, a top-up, or the wedding pack. <button class="btn sm" data-act="plans">See plans</button></p>`}
    ${!aiCode() && (!ready0 || (S.ent?.credits || 0) + (S.ent?.extra || 0) < 40) ? weddingPackHTML(true) : ''}
  </div>`;
}
