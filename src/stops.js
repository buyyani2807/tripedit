/* ---------- smart video: trip stops the person can fix, and the "smart touches" panel ----------
   Stops come from the location saved in photos and clips (curate.js groups them). Phones often leave it out (location
   off, screenshots, shared WhatsApp copies, a friend's camera), so the person can:
   - add a stop for a day with no location ("Day 2 was Alleppey"): its files join that stop on the map and in titles
   - move a stop to the right place, rename it, or hide it from the map
   A stop is placed from the built-in list of places (places.js), never an online lookup. A name that isn't on the list
   still shows: it sits between the stops before and after it, joined by plain dots (the exact way isn't known).
   Data: P.stopsU [{id, name, lat, lon}], P.stopDay {dayKey: stopId}, it.stop (one file), P.stopFix {destId: {lat, lon}},
   P.stopOff [destId]. All of it is saved with the trip; none of it touches the files. */

/* a place from the built-in list by name ("munnar", "Munnar, Kerala") */
function placeByName(q) {
  const n = String(q || '').toLowerCase().split(',')[0].trim(); if (!n) return null;
  const p = PLACES.find(p => p[0].toLowerCase() === n) || (n.length >= 4 && PLACES.find(p => p[0].toLowerCase().startsWith(n)));
  return p ? { name: p[0], lat: p[1], lon: p[2], region: p[4] } : null;
}
/* stops with no known spot: halfway between the stops before and after them in time, or in a row when none is known */
function placeApprox(dests) {
  const list = [...dests].sort((a, b) => (a.t0 ?? 9e15) - (b.t0 ?? 9e15)), known = list.filter(d => d.lat != null && !d.approx);
  list.forEach((d, k) => {
    if (!(d.lat == null || d.approx)) return; d.approx = true;
    const before = [...list.slice(0, k)].reverse().find(x => !x.approx && x.lat != null), after = list.slice(k + 1).find(x => !x.approx && x.lat != null);
    if (before && after) { d.lat = (before.lat + after.lat) / 2 + 0.12; d.lon = (before.lon + after.lon) / 2 + 0.12; }
    else if (before || after) { const o = before || after, s = before ? 1 : -1, j = list.slice(0, k).filter(x => x.approx).length; d.lat = o.lat - 0.35 * s * (1 + j * 0.2); d.lon = o.lon + 0.55 * s * (1 + j * 0.2); }
    else { const j = list.slice(0, k).length; d.lat = 0.4 * Math.sin(j * 1.3); d.lon = j * 0.9; } // none known: a simple line of stops
  });
  return known.length;
}
const userStop = (P, id) => (P.stopsU || []).find(u => u.id === id);
/* days whose files have no location and no stop the person gave */
const daysNoPlace = P => (P._days || []).filter(d => d.items.length && d.items.every(i => i.lat == null && !i.stop) && !userStop(P, P.stopDay?.[d.key]));

function stopsHTML(P) {
  if (P.outing || P.event || P.kind === 'photos' || !P._days?.length) return '';
  const ds = [...(P._dests || [])].sort((a, b) => (a.t0 || 0) - (b.t0 || 0)), off = new Set(P.stopOff || []), miss = daysNoPlace(P);
  const route = mapRoute(P) || [], onMap = new Set(route.flatMap(r => r.ids));
  const src = d => d.user ? (d.approx ? 'added by you · spot not on the built-in map list, shown between its neighbours' : 'added by you') : P.stopFix?.[d.id] ? 'moved by you' : 'from photo locations';
  return `<details class="tlp" id="stopsDet" ${S.stopsOpen ? 'open' : ''}><summary><b>Trip stops</b> <span class="small muted">${ds.length ? `${plural(ds.length, 'stop')} in travel order` : 'none found yet'}${miss.length ? ` · ${plural(miss.length, 'day')} with no location` : ''}</span></summary>
    <p class="small muted">Stops come from the location saved in your photos and clips. Add one for a day with no location, move one that landed in the wrong place, or hide one from the map. Places come from the list built into the app; nothing is looked up online.</p>
    <ol class="stops">${ds.map((d, k) => `<li class="${off.has(d.id) ? 'off' : ''}"><span class="pin">${k + 1}</span><div class="stm"><b data-noi18n>${esc(d.name)}</b><span class="small muted">${plural(d.n, 'file')} · ${src(d)}${off.has(d.id) ? ' · hidden from the map' : onMap.has(d.id) || !route.length ? '' : ' · too few shots in this version for the map'}</span>
      <span class="rtb"><button class="btn sm" data-act="stopEdit" data-id="${d.id}">Rename or move</button><button class="btn sm" data-act="stopOff" data-id="${d.id}">${off.has(d.id) ? 'Show on map' : 'Hide from map'}</button>${d.user ? `<button class="btn sm" data-act="stopDel" data-id="${d.id}" aria-label="Remove this stop">✕</button>` : ''}</span></div></li>`).join('')}</ol>
    ${miss.length ? `<p class="small" style="margin-top:8px"><b>No location for:</b> ${miss.map(d => `<button class="chip" data-act="stopAdd" data-day="${d.key}">+ ${esc(dayLabel(P, d.key))} · ${fmtDay(d.key)}</button>`).join(' ')}</p>` : ''}
    <p><button class="btn sm teal" data-act="stopAdd">+ Add a stop</button></p></details>`;
}
/* the add / move dialog: a place name (suggestions from the built-in list) and which day's files were there */
function stopDialog({ title, name = '', day = '', days = null }) {
  return new Promise(res => {
    const P = S.project, names = [...new Set([...(P.stopsU || []).map(u => u.name), ...PLACES.map(p => p[0])])];
    const d = dialog(`<h3>${esc(title)}</h3><label class="small muted">Place<input type="text" id="stIn" list="stList" value="${esc(name)}" placeholder="e.g. Munnar, Jaipur, Grandma’s village" autocomplete="off" maxlength="40"></label><datalist id="stList">${names.map(n => `<option value="${esc(n)}">`).join('')}</datalist>
      <p class="small muted" id="stHint"></p>
      ${days ? `<label class="small muted">Which photos and clips were there?<select id="stDay">${days.map(x => `<option value="${x.key}" ${x.key === day ? 'selected' : ''}>${esc(dayLabel(P, x.key))} · ${fmtDay(x.key)} · ${plural(x.items.filter(i => i.lat == null).length, 'file')} without location</option>`).join('')}</select></label>` : ''}
      <div class="row"><button class="btn teal" id="dlgOk">Save</button><button class="btn" id="dlgNo">Cancel</button></div>`);
    const inp = $('#stIn'), hint = () => { const p = placeByName(inp.value); $('#stHint').textContent = !inp.value.trim() ? '' : p ? `On the map at ${p.name}${p.region ? ', ' + p.region : ''}.` : 'Not on the built-in list: it will show between the stops before and after it.'; };
    inp.oninput = hint; hint(); inp.focus();
    const end = v => { d.hidden = true; res(v); };
    $('#dlgOk').onclick = () => { const v = inp.value.trim(); if (!v) return inp.focus(); end({ name: v, day: $('#stDay')?.value || '' }); };
    $('#dlgNo').onclick = () => end(null); inp.onkeydown = e => { if (e.key === 'Enter') $('#dlgOk').click(); if (e.key === 'Escape') end(null); };
  });
}
const stopsChanged = (P, msg) => { S.stopsOpen = true; if (P.highlights) curate(P); else regroup(P); dropRendered(); saveProject(); refreshKeep(); if (msg) toast(msg); };
A.stopAdd = async d => {
  const P = S.project, days = (P._days || []).filter(x => x.items.some(i => i.lat == null)); if (!days.length) return toast('Every photo and clip already has a location. Use “Rename or move” to fix a stop.');
  const r = await stopDialog({ title: 'Add a stop', day: d.day || daysNoPlace(P)[0]?.key || days[0].key, days }); if (!r) return;
  const p = placeByName(r.name), same = (P.stopsU || []).find(u => u.name.toLowerCase() === r.name.toLowerCase());
  const u = same || { id: 'u' + uid().slice(0, 8), name: p && p.name.toLowerCase() === r.name.toLowerCase() ? p.name : r.name, lat: p?.lat ?? null, lon: p?.lon ?? null };
  if (!same) (P.stopsU = P.stopsU || []).push(u);
  P.names.dest[u.id] = u.name; (P.stopDay = P.stopDay || {})[r.day] = u.id;
  stopsChanged(P, p ? `${u.name} added to the map` : `${u.name} added · shown between its neighbours`);
};
A.stopEdit = async d => {
  const P = S.project, dest = P._dests.find(x => x.id === d.id); if (!dest) return;
  const r = await stopDialog({ title: 'Rename or move this stop', name: dest.name }); if (!r) return;
  const p = placeByName(r.name), u = userStop(P, d.id);
  P.names.dest[d.id] = r.name;
  if (u) { u.name = r.name; u.lat = p?.lat ?? null; u.lon = p?.lon ?? null; }
  else if (p) (P.stopFix = P.stopFix || {})[d.id] = { lat: p.lat, lon: p.lon };
  else if (P.stopFix?.[d.id]) delete P.stopFix[d.id]; // only renamed: it goes back to where the photos say
  stopsChanged(P, p ? `Moved to ${p.name}` : 'Renamed');
};
A.stopOff = d => { const P = S.project, s = new Set(P.stopOff || []); if (s.has(d.id)) s.delete(d.id); else s.add(d.id); P.stopOff = [...s]; stopsChanged(P, s.has(d.id) ? 'Hidden from the map' : 'Back on the map'); };
A.stopDel = d => {
  const P = S.project; P.stopsU = (P.stopsU || []).filter(u => u.id !== d.id);
  for (const k of Object.keys(P.stopDay || {})) if (P.stopDay[k] === d.id) delete P.stopDay[k];
  for (const it of P.items) if (it.stop === d.id) delete it.stop;
  delete P.names.dest[d.id]; stopsChanged(P, 'Stop removed');
};
A.mapHops = (d, el) => { const P = S.project; P.settings.mapHops = el.checked; dropRendered(); saveProject(); refreshKeep(); };

/* ---------- smart touches: light and colour, steadying, pacing by mood ---------- */
const ENH_AMTS = [[0, 'Off'], [0.6, 'Subtle'], [1, 'Natural'], [1.4, 'Strong']];
const enhAmt = P => P.settings.enhance === false ? 0 : P.settings.enhAmt ?? 1;
/* does this shot need a fix? (exposure off, a colour cast, flat contrast) */
function needsFix(it) {
  const m = it.m; if (!m?.wb) return false; const p = enhParams(m);
  return Math.abs(p.gamma - 1) > 0.08 || p.gain.some(g => Math.abs(g - 1) > 0.03) || p.lo > 14 || p.hi < 236;
}
function smartHTML(P) {
  const segs = P.reel?.segs || []; if (!segs.length) return '';
  const st = P.settings, its = segs.map(g => itemById(g.id)).filter(Boolean), amt = enhAmt(P);
  const fixed = its.filter(it => needsFix(it) && !(it.type === 'video' ? it.ccOff : it.enhOff)).length, clips = its.filter(i => i.type === 'video');
  const calm = segs.filter(g => g.mood && g.mood !== 'lively').length, live = segs.filter(g => g.mood === 'lively').length;
  return `<details class="tlp" id="smartDet" ${S.smartOpen ? 'open' : ''}><summary><b>Smart touches</b> <span class="small muted">light & colour, steady clips, pacing</span></summary>
    <p class="small"><b>Light & colour</b> <span class="muted">· fixes exposure, colour casts and flat contrast only where a shot needs it${amt ? ` (${fixed} of ${its.length} shots here)` : ''}; skin tones are protected</span></p>
    <div class="seg3" role="group" aria-label="Light and colour fix">${ENH_AMTS.map(([v, l]) => `<button data-act="enhAmt" data-v="${v}" aria-pressed="${amt === v}">${l}</button>`).join('')}</div>
    ${clips.length ? `<label class="sw"><input type="checkbox" data-chg="stabOn" ${st.stab !== false ? 'checked' : ''}> <span>Steady shaky clips <span class="muted small">· <span id="stabTxt">${stabStatus(P)}</span>; crops in a little to hide the edges</span></span></label>` : ''}
    <label class="sw"><input type="checkbox" data-chg="moodPace" ${st.moodPace !== false ? 'checked' : ''}> <span>Match pace to the moment <span class="muted small">· ${calm || live ? `${calm ? `slower, softer cuts on ${plural(calm, 'scenic shot')}` : ''}${calm && live ? ', ' : ''}${live ? `quicker cuts on ${plural(live, 'lively moment')}` : ''}` : 'sunsets and views held longer, lively moments cut quicker'}</span></span></label>
    <p class="small muted">Photos also move gently (pan and zoom) with faces kept in the frame. Turn any of these off for one shot by tapping it.</p></details>`;
}
const smartDone = (P, msg) => { S.smartOpen = true; dropRendered(); saveProject(); refreshKeep(); if (msg) toast(msg); };
A.enhAmt = d => { const P = S.project, v = +d.v; P.settings.enhance = v > 0; if (v > 0) P.settings.enhAmt = v; stopPreview(); smartDone(P); };
A.stabOn = (d, el) => { const P = S.project; P.settings.stab = el.checked; stopPreview(); smartDone(P); if (el.checked) runStab(P); };
A.moodPace = (d, el) => {
  const P = S.project; P.settings.moodPace = el.checked; stopPreview();
  if (P.reel?.edited) return smartDone(P, 'Saved. Your hand-edited version keeps its timing; new versions use this.');
  const at = P.cutAt ?? 0, r = replanCut(P, P.reel); P.cuts[at] = r; P.reel = r; smartDone(P, el.checked ? 'Pacing follows each moment' : 'Even pacing');
};
/* a mood chip for a timeline row */
const moodChip = g => g.mood && SHOT_MOODS[g.mood] ? `<span class="chip mood ${g.mood}" title="${SHOT_MOODS[g.mood][1]}">${g.mood === 'lively' ? '⚡' : g.mood === 'golden' ? '🌅' : '🏞️'} ${SHOT_MOODS[g.mood][0]}</span>` : '';
