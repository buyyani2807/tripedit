/* ---------- editor screen ---------- */
const TOOLS = [['auto', 'Auto', 0], ['crop', 'Crop & rotate', 0], ['fit', 'Fit & frame', 0], ['adjust', 'Adjust', 0], ['style', 'Filters', 0], ['looks', 'Colour looks', 1], ['pro', 'Colour & light', 1], ['bw', 'B&W', 1], ['fx', 'Effects', 0], ['lights', 'Light effects', 1], ['art', 'Art', 0], ['portrait', 'Portrait', 1], ['noise', 'Noise & blur', 1], ['restore', 'Restore', 1], ['remove', 'Remove', 1], ['bg', 'Background', 1], ['expand', 'Expand', 1], ['text', 'Text', 1], ['stickers', 'Stickers', 1], ['draw', 'Draw', 1], ['size', 'Upscale', 1], ['ai', 'AI magic', 2]];
const LIVE_TOOLS = ['remove', 'bg', 'text', 'stickers', 'draw']; // tools you use on the photo itself: Fit & frame is hidden while they are open so taps land on the photo
{ const tb = document.querySelector('.top'), set = () => document.documentElement.style.setProperty('--toph', (tb?.offsetHeight || 56) + 'px'); // header height for the pinned photo (head.html)
  if (tb && window.ResizeObserver) new ResizeObserver(set).observe(tb); else addEventListener('resize', set); set(); }
const PBADGE = '<span class="pb">Premium</span>';
A.edit = d => { closeSheet(); const p = takeAiPick(); S.edit = { id: d.id, tool: 'auto', sel: -1, undo: [], ...p?.e }; go('edit'); aiPickFocus(p); }; // p: a tool picked on the AI tools screen (aihub.js)
function viewEdit() {
  const P = S.project, it = itemById(S.edit?.id); if (!it) return go(P?.kind === 'photos' ? 'photos' : 'review');
  if (!it.edit) it.edit = defEdit(); if (!it.edit.bg) it.edit.bg = defEdit().bg; if (!it.edit.fx) it.edit.fx = defEdit().fx; if (!it.edit.geo) it.edit.geo = defEdit().geo; { const d0 = defEdit(); if (!it.edit.draw) it.edit.draw = []; if (!it.edit.art) it.edit.art = d0.art; if (!it.edit.fit) it.edit.fit = d0.fit; if (it.edit.seg === undefined) it.edit.seg = null; for (const k of ['retouch', 'skin', 'fin', 'nr', 'look', 'pro', 'lite', 'bw', 'fab', 'deb']) it.edit[k] = { ...d0[k], ...it.edit[k] }; }
  const ed = S.edit, e = it.edit, used = premiumUsed(e);
  main.innerHTML = `<section class="band edit"><div class="wrap">
   <div class="row" style="justify-content:space-between;margin-bottom:10px"><div class="row"><button class="btn sm" data-act="editDone">← Done</button>${dscBtn('photo')}</div><strong class="etitle">Edit photo</strong><div class="row"><button class="btn sm ghost" data-act="editUndo" ${ed.undo.length ? '' : 'disabled'}>Undo</button><button class="btn sm ghost" data-act="editReset">Reset</button></div></div>
   <div class="estage"><div class="stage" id="stage"><canvas id="ec"></canvas><canvas id="em"></canvas><div class="busy" id="busy" hidden>Working…</div></div>
    <div class="eside">
     <div class="row" style="justify-content:space-between"><button class="btn sm" id="cmpBtn">Hold to compare</button><span class="small muted">Edits apply to a copy. The original stays untouched.</span></div>
     <div class="row eacts"><button class="btn primary" data-act="editSave">${ico('down', 18)} Save photo</button><button class="btn" data-act="editAnother">${ico('plus', 18)} Edit another photo</button></div>
     ${used.length && !isPremium() ? `<p class="note warn small">Preview only: ${esc(used.map(k => PREMIUM_LABELS[k]).join(', '))} ${used.length > 1 ? 'are' : 'is'} Premium. <button class="btn sm" data-act="plans">See Premium</button></p>` : ''}
     <div class="tools" role="tablist">${TOOLS.map(([k, l, p]) => `<button role="tab" data-act="tool" data-t="${k}" aria-selected="${ed.tool === k}">${l}${p === 1 && !isPremium() ? '<i>★</i>' : p === 2 && !aiReady() ? '<i>AI</i>' : ''}</button>`).join('')}</div>
     <div class="tpanel">${toolPanel(it, e)}</div>
    </div></div>
  </div></section>`;
  setupStage(it);
}
const sl = (k, label, v, min, max, step, prem) => `<label class="sld"><span>${label}${prem && !isPremium() ? ' <i class="pbi">★</i>' : ''}<b>${Math.round(v * 100)}</b></span><input type="range" data-inp="esl" data-k="${k}" min="${min}" max="${max}" step="${step}" value="${v}"></label>`;
/* stickers: shapes, emoji and trip stamps that fill in the place and date */
function stickerPanel(it) {
  const tab = S.edit.stab || 'stamps', w = stampWords(it, S.project);
  return `<div class="seg3" style="margin-bottom:8px">${[['stamps', 'Trip stamps'], ['emoji', 'Emoji'], ['shapes', 'Shapes']].map(([k, l]) => `<button data-act="eSTab" data-v="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>
  ${tab === 'shapes' ? `<div class="stk">${Object.keys(STICKERS).map(k => `<button data-act="eSticker" data-k="${k}" aria-label="${k}"><svg viewBox="0 0 24 24" width="36" height="36"><path d="${STICKERS[k]}" fill="currentColor" fill-rule="evenodd"/></svg></button>`).join('')}</div>`
    : tab === 'emoji' ? Object.entries(VSTK).map(([g, l]) => `<p class="small muted" style="margin:6px 0 2px">${esc(g)}</p><div class="chips stk2 colchips">${l.map(k => `<button data-act="eEmoji" data-v="${k}" aria-label="Add ${k}">${k}</button>`).join('')}</div>`).join('')
    : `<div class="row" style="margin-bottom:6px"><input type="text" id="stTxt" maxlength="28" value="${esc(w.text)}" style="flex:1" aria-label="Place on the stamp"><input type="text" id="stSub" maxlength="20" value="${esc(w.sub)}" style="width:110px" aria-label="Date on the stamp"></div><div class="styles">${Object.entries(STAMPS).map(([k, l]) => `<button data-act="eStamp" data-k="${k}"><canvas data-stamp="${k}" width="120" height="120"></canvas><span>${l}</span></button>`).join('')}</div>`}`;
}
function toolPanel(it, e) {
  const t = S.edit.tool, P = S.project;
  if (t === 'auto') return `<p>One tap fixes exposure, white balance and colour, then adds local contrast. Skin tones are protected.</p>
    <button class="btn ${e.auto ? 'teal' : 'primary'} big" data-act="eAuto">${e.auto ? '✓ Enhanced · tap to undo' : 'Enhance photo'}</button>
    <label class="sw"><input type="checkbox" data-chg="enh" data-id="${it.id}" ${it.enhOff ? '' : 'checked'}> Basic auto-fix for this photo (on by default for the album)</label>`;
  if (t === 'adjust') return `${sl('adj.exp', 'Exposure', e.adj.exp, -1.5, 1.5, 0.05)}${sl('adj.con', 'Contrast', e.adj.con, -0.5, 0.6, 0.02)}${sl('adj.sat', 'Saturation', e.adj.sat, -1, 0.8, 0.02)}
    ${sl('adj.hi', 'Highlights', e.adj.hi, -1, 1, 0.02, 1)}${sl('adj.sh', 'Shadows', e.adj.sh, -1, 1, 0.02, 1)}${sl('adj.temp', 'Temperature', e.adj.temp, -1, 1, 0.02, 1)}${sl('adj.tint', 'Tint', e.adj.tint, -1, 1, 0.02, 1)}${sl('adj.vib', 'Vibrance', e.adj.vib, -0.5, 1, 0.02, 1)}`;
  if (t === 'crop') { const g = e.geo || defEdit().geo, ib = (act, l, k) => `<button class="btn sm" data-act="${act}" ${k ? `data-k="${k}"` : ''}>${l}</button>`;
    return `<p class="small muted">Drag the box or its corners on the photo. Pick a shape for Instagram, Reels or YouTube.</p>
    <div class="chips colchips">${Object.entries(GEO_ASP).map(([k, [l]]) => `<button data-act="geoAsp" data-v="${k}" aria-pressed="${(g.asp || 'free') === k}">${l}</button>`).join('')}</div>
    <div class="row" style="flex-wrap:wrap;gap:6px;margin:10px 0">${ib('geoTurn', '⟲ Rotate left', '-90')}${ib('geoTurn', '⟳ Rotate right', '90')}${ib('geoFlip', '⇋ Flip', 'h')}${ib('geoFlip', '⇵ Flip vertical', 'v')}</div>
    <label class="sld"><span>Straighten<b id="geoAv">${(g.a || 0).toFixed(1)}°</b></span><input type="range" data-inp="geoA" min="-15" max="15" step="0.5" value="${g.a || 0}"></label>
    <div class="row">${geoIdle(g) ? '' : '<button class="btn sm ghost" data-act="geoReset">Reset crop and rotation</button>'}<button class="btn sm primary" data-act="tool" data-t="adjust">Done</button></div>`; }
  if (t === 'fx') return `<div class="styles">${Object.entries(PFX).map(([k, n]) => `<button data-act="eFx" data-f="${k}" aria-pressed="${(e.fx?.k || 'none') === k}"><canvas data-fx="${k}" width="120" height="120"></canvas><span>${n}</span></button>`).join('')}</div>${e.fx && e.fx.k !== 'none' ? sl('fx.amt', 'Strength', e.fx.amt ?? 1, 0.1, 1, 0.05) : '<p class="small muted">Film, retro and glitch effects on top of your filter. Free.</p>'}`;
  if (t === 'style') return `<div class="styles">${Object.entries(STYLES_P).map(([k, s]) => `<button data-act="eStyle" data-s="${k}" aria-pressed="${e.style === k}"><canvas data-style="${k}" width="120" height="120"></canvas><span>${s.name}${!FREE_STYLES.includes(k) && !isPremium() ? ' ★' : ''}</span></button>`).join('')}</div>${e.style !== 'none' ? sl('styleAmt', 'Strength', e.styleAmt, 0, 1, 0.05) : ''}`;
  if (t === 'portrait') return portraitPanel(e);
  if (t === 'noise') return noisePanel(it, e);
  if (t === 'looks') return looksPanel(it, e);
  if (t === 'pro') return proPanel(e);
  if (t === 'bw') return bwPanel(e);
  if (t === 'lights') return lightsPanel(e);
  if (t === 'fit') { const f = e.fit, a = f.asp || 'none';
    return `<p class="small muted">Shows the whole photo in a post shape, with nothing cut off, and adds a frame if you like.</p>
    <div class="chips colchips">${Object.entries(FIT_ASP).map(([k, [l]]) => `<button data-act="fitAsp" data-v="${k}" aria-pressed="${a === k}">${l}</button>`).join('')}</div>
    ${a !== 'none' ? `<div class="seg3" style="margin:10px 0"><button data-act="fitBg" data-v="blur" aria-pressed="${(f.bg || 'blur') === 'blur'}">Blurred photo</button><button data-act="fitBg" data-v="color" aria-pressed="${f.bg === 'color'}">Plain colour</button></div>
      ${f.bg === 'color' ? `<div class="row swr" style="flex-wrap:wrap">${FIT_COLORS.map(c => `<button class="sw8" data-act="fitColor" data-c="${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${f.color === c}"></button>`).join('')}</div>` : ''}` : ''}
    <p class="small" style="margin:12px 0 6px"><b>Frame</b></p><div class="chips colchips">${Object.entries(FIT_FRAMES).map(([k, l]) => `<button data-act="fitFrame" data-v="${k}" aria-pressed="${(f.frame || 'none') === k}">${l}</button>`).join('')}</div>
    ${f.frame === 'polaroid' ? `<div class="row" style="margin-top:8px"><input type="text" id="fitCap" maxlength="40" placeholder="Write a caption" value="${esc(f.cap || '')}" style="flex:1"><button class="btn" data-act="fitCap">Add</button></div>` : ''}`; }
  if (t === 'art') return `<p class="small muted">Turns the photo into a drawing or painting, made on this device.</p>${S.cfg?.ai ? '<p class="small muted">Want anime, a 3D cartoon or a comic look? <button class="btn sm" data-act="tool" data-t="ai">AI art styles</button></p>' : ''}<div class="styles">${Object.entries(ART).map(([k, n]) => `<button data-act="eArt" data-k="${k}" aria-pressed="${(e.art?.k || 'none') === k}"><canvas data-art="${k}" width="120" height="120"></canvas><span>${n}${!FREE_ART.includes(k) && !isPremium() ? ' ★' : ''}</span></button>`).join('')}</div>${e.art && e.art.k !== 'none' ? sl('art.amt', 'Strength', e.art.amt ?? 1, 0.1, 1, 0.05) : ''}`;
  if (t === 'draw') { const pen = S.edit.pen || 'pen', col = S.edit.dcolor || '#ffffff';
    return `<p class="small muted">Draw with your finger on the photo.</p>
    <div class="seg3" style="margin:8px 0">${Object.entries(PENS).map(([k, l]) => `<button data-act="ePen" data-v="${k}" aria-pressed="${pen === k}">${l}</button>`).join('')}</div>
    <div class="row swr" style="flex-wrap:wrap;margin:8px 0">${['#ffffff', '#111111', '#ff6a4d', '#ffd23f', '#3ec1d3', '#7bd389', '#ff4fd8', '#8a7dff'].map(c => `<button class="sw8" data-act="eDColor" data-c="${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${col === c}"></button>`).join('')}</div>
    ${sl('pen', 'Pen size', S.edit.pw ?? 0.012, 0.003, 0.05, 0.001)}
    <div class="row">${e.draw.length ? '<button class="btn sm" data-act="eDrawUndo">Undo last line</button><button class="btn sm ghost" data-act="eDrawClear">Clear drawing</button>' : ''}</div>`; }
  if (t === 'restore') return `<p>For scanned prints and old photos: removes dust and scratches, repairs faded colour and casts, and reduces grain.</p><label class="sw"><input type="checkbox" data-chg="eRestore" ${e.restore.on ? 'checked' : ''}> Restore this photo</label>${e.restore.on ? sl('restore.str', 'Strength', e.restore.str, 0.2, 1, 0.05) : ''}`;
  if (t === 'remove') return `<p>Brush over a small object, person in the background, or blemish, then tap Remove. Works best on simple backgrounds like sky, sand, water or walls.</p>
    ${sl('brush', 'Brush size', S.edit.brush ?? 0.03, 0.008, 0.12, 0.002)}
    <div class="row"><button class="btn primary" data-act="eHeal" ${S.edit.stroke?.length ? '' : 'disabled'} id="healBtn">Remove marked area</button><button class="btn" data-act="eClearMask">Clear brush</button></div>
    <p class="small muted">${plural(e.heal.length, 'removal')} applied.</p>
    ${aiReady() ? `<div class="aibox"><p class="small"><b>AI (cloud)</b> for large objects and busy scenes, or to put something else there.</p><input type="text" id="aiRepl" placeholder="Replace with… (leave empty to just remove)"><button class="btn teal" data-act="aiRemove" ${S.edit.stroke?.length ? '' : 'disabled'} id="aiRemBtn">Remove or replace with AI · ${aiCostLabel('remove')}</button></div>` : '<p class="small muted">Removal on this device works best on small and medium objects. Large objects, busy scenes and replacing an object with something new use Premium AI.</p>'}`;
  if (t === 'bg') {
    const bg = e.bg, others = P.items.filter(o => o.type === 'photo' && o.id !== it.id && !o.hidden).slice(0, 24);
    const modes = [['none', 'Keep'], ['blur', 'Blur'], ['color', 'Colour'], ['photo', 'Photo'], ['remove', 'Remove']];
    return `<p>Finds the people in the photo, or any object you tap, and changes what’s behind them. Runs on this device; the photo isn’t uploaded.</p>
    <div class="row" style="flex-wrap:wrap;gap:6px"><button class="btn sm" data-act="bgPeople" aria-pressed="${bg.people !== false}">${bg.people !== false ? '✓ ' : ''}People</button><button class="btn sm" data-act="bgTap" aria-pressed="${!!S.edit.tapMode}">${S.edit.tapMode ? '✓ Tap objects on the photo' : 'Tap to add an object'}</button>${bg.taps.length ? `<span class="small muted">${plural(bg.taps.length, 'object')} added</span>` : ''}${bg.mask ? '<button class="btn sm ghost" data-act="bgReset">Start over</button>' : ''}</div>
    ${bg.mask ? `<div class="seg3 seg5" style="margin:10px 0">${modes.map(([k, l]) => `<button data-act="bgMode" data-m="${k}" aria-pressed="${bg.mode === k}">${l}</button>`).join('')}</div>` : `<button class="btn primary" data-act="bgFind" style="margin-top:10px">Find the subject</button><p class="small muted">The first time, this downloads the on-device model (about 35 MB).</p>`}
    ${bg.mask && bg.mode === 'blur' ? sl('bg.blur', 'Blur amount', bg.blur, 0, 1, 0.05) : ''}
    ${bg.mask && bg.mode === 'color' ? `<div class="row">${['#ffffff', '#f4efe6', '#dfe9f3', '#1d2b36', '#ff6a4d', '#7bd389', '#ffd23f', '#111111'].map(c => `<button class="sw8" data-act="bgColor" data-c="${c}" style="background:${c}" aria-label="Colour ${c}" aria-pressed="${bg.color === c}"></button>`).join('')}</div>` : ''}
    ${bg.mask && bg.mode === 'photo' ? `<p class="small muted">Pick another photo from this trip for the background.</p><div class="bgpick">${others.map(o => `<button data-act="bgPhoto" data-id="${o.id}" aria-pressed="${bg.photo === o.id}"><img src="${S.thumbs.get(o.id) || ''}" alt=""></button>`).join('')}</div>` : ''}
    ${bg.mask && bg.mode === 'remove' ? '<p class="small muted">Saved as a PNG with a see-through background. In the album and the reel it sits on white.</p>' : ''}
    ${aiReady() ? `<div class="aibox"><p class="small"><b>AI (cloud)</b> paints a brand-new background behind the subject.</p><input type="text" id="aiPrompt" placeholder="e.g. a sunset beach in Goa"><button class="btn teal" data-act="aiBg">New background with AI · ${aiCostLabel('background')}</button></div>` : ''}`;
  }
  if (t === 'expand') {
    const tg = S.edit.expTo ?? 'more', opts = [['more', 'More room'], [4 / 5, '4:5'], [1, '1:1'], [9 / 16, '9:16'], [16 / 9, '16:9']];
    return `<p>Gives the photo more room around the edges, or reshapes it for a post, by growing the scene outwards instead of cropping.</p>
    <div class="seg3 seg5" style="margin:8px 0">${opts.map(([k, l]) => `<button data-act="expTo" data-v="${k}" aria-pressed="${String(tg) === String(k)}">${l}</button>`).join('')}</div>
    <button class="btn primary" data-act="expandLocal">Expand on this device</button>
    <p class="small muted">Works best with sky, sea, sand, grass or plain walls around the edges.</p>
    ${aiReady() ? `<div class="aibox"><p class="small"><b>AI (cloud)</b> paints in new scenery that matches, for busy scenes.</p><input type="text" id="aiExpPrompt" placeholder="Optional: what should be there"><button class="btn teal" data-act="aiExpand">Expand with AI · ${aiCostLabel('expand')}</button></div>` : ''}
    ${it.aiLayer ? '<button class="btn sm danger" data-act="aiUndo" style="margin-top:8px">Back to the original photo</button>' : ''}`;
  }
  if (t === 'text' || t === 'stickers') {
    const sel = e.over[S.edit.sel];
    const colors = ['#ffffff', '#111111', '#ff6a4d', '#ffd23f', '#3ec1d3', '#7bd389'];
    return `${t === 'text' ? `<div class="row"><input type="text" id="txIn" placeholder="Type a caption" value="${sel?.type === 'text' ? esc(sel.text) : ''}" style="flex:1"><button class="btn primary" data-act="eAddText">${sel?.type === 'text' ? 'Update' : 'Add text'}</button></div>
      <div class="chips colchips" style="margin:8px 0">${Object.keys(FONTS).map(f => `<button data-act="eFont" data-f="${f}" aria-pressed="${(sel?.font || S.edit.font || 'bold') === f}">${FONT_NAMES[f]}</button>`).join('')}</div>
      <div class="chips colchips" style="margin:8px 0">${Object.entries(TEXT_LOOKS).map(([k, l]) => `<button data-act="eLook" data-v="${k}" aria-pressed="${(sel?.type === 'text' ? sel.st || (sel.bg ? 'label' : 'plain') : S.edit.look || 'plain') === k}">${l}</button>`).join('')}</div>`
      : stickerPanel(it)}
     <div class="row" style="margin:8px 0">${colors.map(c => `<button class="sw8" data-act="eColor" data-c="${c}" style="background:${c}" aria-label="Colour ${c}"></button>`).join('')}</div>
     ${sel ? `${sl('over.s', 'Size', sel.s, 0.03, 0.4, 0.005)}<button class="btn sm danger" data-act="eDelOver">Delete selected</button>` : ''}
     <p class="small muted">Drag on the photo to move ${sel ? 'the selected item' : 'an item'}. Tap one to select it.</p>`;
  }
  if (t === 'ai') {
    if (!aiReady()) return `<p>Premium AI uses a cloud model for edits a phone can’t do well: AI art styles (anime, 3D cartoon, comic), sky swap, new backgrounds, removing or replacing large objects, expanding into new scenery, restoring faces and AI upscaling. Every use asks you first, and only that one photo is sent, resized and with location removed.</p>
      ${S.cfg?.aiTest ? '<div class="row"><input type="text" id="aiCodeIn" placeholder="Tester code" style="flex:1"><button class="btn" data-act="aiCode">Use code</button></div>' : ''}
      ${payMode() && planOn('ai') ? '<button class="btn primary" data-act="plans">Get Premium AI</button>' : S.cfg?.ai ? '' : `<p class="note small">Premium AI (${price('ai')}/month, 60 AI credits) is coming soon.</p>`}${inviteNudge()}`;
    return `<p class="small">AI magic sends this one photo to a cloud AI model that redraws fine detail. It makes the biggest difference on old, blurry, small, noisy or low-light photos. On a sharp new phone photo the change is mostly in faces and fine texture, so we show you a zoomed before and after.</p>
      <p class="small muted">${aiLeftLine()} Each edit asks before sending the photo.${aiCodeOff()}</p>
      <div class="aibox"><b>AI enhance: restore and fix</b><p class="small muted">Redraws faces, eyes and fine detail, cleans noise and blur, then fixes light and colour on your phone (the same as the Auto tab). Stays true to life.</p><button class="btn teal" data-act="aiRestore">Enhance with AI · ${aiCostLabel('restore')}</button></div>
      <div class="aibox"><b>AI upscale 4×</b><p class="small muted">Makes small photos (under 4 megapixels, like old phone pictures, screenshots or saved images) 4× bigger with new detail. You see it when you zoom in or print.</p>${it.w * it.h > AI_UPSCALE_MAX_PX ? `<p class="small">This photo is already ${it.w} × ${it.h}, so it doesn’t need it.</p>` : `<button class="btn teal" data-act="aiUpscale">Upscale · ${aiCostLabel('upscale')}</button>`}</div>
      <div class="aibox"><b>AI art styles</b><p class="small muted">Redraws the whole photo as anime, a 3D cartoon, a comic and more, keeping the people and the scene in place. (The Art tab’s looks are made on your phone; these are drawn by the AI.)</p>
        <div class="chips colchips" style="margin:8px 0">${Object.entries(AI_STYLE_NAMES).map(([k, n]) => `<button data-act="eAiStyle" data-k="${k}" aria-pressed="${(S.edit.aiStyle || 'anime') === k}">${n}</button>`).join('')}</div>
        <button class="btn teal" data-act="aiStyle">Make it ${AI_STYLE_NAMES[S.edit.aiStyle || 'anime']} · ${aiCostLabel('aistyle')}</button></div>
      <div class="aibox"><b>Sky swap</b><p class="small muted">Finds the sky and paints a new one. Great for grey or washed-out skies on trip photos.</p>
        <div class="chips colchips" style="margin:8px 0">${Object.entries(AI_SKY_NAMES).map(([k, n]) => `<button data-act="eAiSky" data-k="${k}" aria-pressed="${(S.edit.aiSky || 'sunset') === k}">${n}</button>`).join('')}</div>
        <input type="text" id="aiSkyPrompt" placeholder="Or describe your own sky (optional)"><button class="btn teal" data-act="aiSky">Swap the sky · ${aiCostLabel('sky')}</button></div>
      <div class="aibox"><b>More</b><p class="small muted">New background: Background tab. Remove or replace large objects: Remove tab. Grow the frame with new scenery: Expand tab.</p><div class="row"><button class="btn sm" data-act="tool" data-t="bg">Background</button><button class="btn sm" data-act="tool" data-t="remove">Remove</button><button class="btn sm" data-act="tool" data-t="expand">Expand</button></div></div>
      ${it.aiLayer ? '<button class="btn sm danger" data-act="aiUndo">Undo AI and expand edits (back to the original)</button>' : ''}`;
  }
  if (t === 'size') {
    const W = it.w, Hh = it.h; return `<p>Enlarge for prints or crops, with detail-preserving resampling and sharpening. (This is not generative upscaling; AI upscale 4× is below.)</p>
    <div class="seg3">${[1, 2, 4].map(s => `<button data-act="eScale" data-s="${s}" aria-pressed="${e.up.scale === s}">${s === 1 ? 'Original' : s + '×'}</button>`).join('')}</div>
    <p class="small muted">Output up to ${Math.round(Math.min(W * e.up.scale, Math.sqrt(16e6 * W / Hh)))} × ${Math.round(Math.min(Hh * e.up.scale, Math.sqrt(16e6 * Hh / W)))} px (capped at 16 megapixels so phones can handle it)</p>${sl('up.sharp', 'Sharpen', e.up.sharp, 0, 1, 0.05)}
    ${aiReady() && W * Hh <= AI_UPSCALE_MAX_PX ? `<div class="aibox"><p class="small"><b>AI upscale 4× (cloud)</b> invents fine detail, good for small or heavily cropped photos.</p><button class="btn teal" data-act="aiUpscale">AI upscale · ${aiCostLabel('upscale')}</button></div>` : ''}`;
  }
  return '';
}
async function setupStage(it) {
  const ed = S.edit, P = S.project, ec = $('#ec'), em = $('#em');
  if (!ed.base || ed.baseId !== it.id) { $('#busy').hidden = false; const bmp = await decodeImage(await getSource(it)); ed.base = scaled(bmp, 1400); ed.baseId = it.id; if (bmp.close) bmp.close(); }
  // after an AI or expand edit the base is the new layer, so "Hold to compare" needs the untouched original file to show a real before
  if (!it.aiLayer) ed.orig = null;
  else if (!ed.orig || ed.origId !== it.id) { ed.orig = null; try { const ob = await decodeImage(await getBlob(it)); ed.orig = scaled(ob, 1400); ed.origId = it.id; if (ob.close) ob.close(); } catch (x) { console.warn(x); } }
  await prepEdit(it).catch(e => console.warn(e));
  if (S.edit !== ed || !em?.isConnected) return; // the page changed while the photo was loading
  ec.width = em.width = ed.base.width; ec.height = em.height = ed.base.height;
  renderEdit(); paintStyleThumbs(it);
  const cmp = $('#cmpBtn'); const showO = () => { const src = (it.aiLayer && ed.orig) || ed.base, o = canvasOf(src.width, src.height); o.getContext('2d').drawImage(src, 0, 0);
    // same shape as the layer (AI restore, upscale, remove, background): crop the same way; a different shape (expand): show the whole original, centred
    const same = Math.abs(src.width / src.height - ed.base.width / ed.base.height) < 0.02, x = ec.getContext('2d');
    if (same) { if (ed.tool !== 'crop') applyGeo(o, it.edit.geo); x.drawImage(o, 0, 0, ec.width, ec.height); }
    else { const k = Math.min(ec.width / o.width, ec.height / o.height), w = o.width * k, h = o.height * k; x.fillStyle = '#111'; x.fillRect(0, 0, ec.width, ec.height); x.drawImage(o, (ec.width - w) / 2, (ec.height - h) / 2, w, h); } }; cmp.onpointerdown = showO; cmp.onpointerup = cmp.onpointerleave = () => renderEdit(); cmp.onkeydown = e => { if (e.key === ' ') showO(); }; cmp.onkeyup = () => renderEdit();
  let drag = null;
  const pos = e => { const b = em.getBoundingClientRect(); return [(e.clientX - b.left) / b.width, (e.clientY - b.top) / b.height]; };
  em.onpointerdown = e => {
    em.setPointerCapture(e.pointerId); const [u, v] = pos(e);
    if (ed.tool === 'crop') { const g = it.edit.geo, b = g.c || { x: 0, y: 0, w: 1, h: 1 }, near = (a, z) => Math.abs(a - z) < 0.06; let corner = null;
      for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) if (near(u, b.x + b.w * cx) && near(v, b.y + b.h * cy)) corner = [cx, cy];
      if (!corner && !(u >= b.x && u <= b.x + b.w && v >= b.y && v <= b.y + b.h)) return;
      pushUndo(); drag = { mode: 'crop', corner, u, v, b: { ...b }, g0: JSON.parse(JSON.stringify(g)) }; return; }
    if (ed.tool === 'bg' && ed.tapMode) { pushUndo(); it.edit.bg.taps.push([Math.round(u * 1e4) / 1e4, Math.round(v * 1e4) / 1e4]); A.bgFind(); return; }
    if (ed.tool === 'lights' && it.edit.lite.k === 'rays') { pushUndo(); it.edit.lite.x = Math.round(u * 1e3) / 1e3; it.edit.lite.y = Math.round(v * 1e3) / 1e3; editChanged(); return; }
    if (ed.tool === 'noise') { ed.nrAt = [u, v]; nrLoupe(it); return; }
    if (ed.tool === 'draw') { pushUndo(); it.edit.draw.push({ pts: [[u, v]], w: ed.pw ?? 0.012, c: ed.dcolor || '#ffffff', pen: ed.pen || 'pen' }); drag = { mode: 'draw' }; paintDraw(it); return; }
    if (ed.tool === 'remove') { ed.stroke = ed.stroke || []; ed.stroke.push({ pts: [[u, v]], r: ed.brush ?? 0.03 }); drag = { mode: 'paint' }; paintMask(); return; }
    if (ed.tool === 'text' || ed.tool === 'stickers') {
      const X = u * em.width, Y = v * em.height; const hit = (ed.boxes || []).findIndex(b => b && X >= b.x && X <= b.x + b.w && Y >= b.y && Y <= b.y + b.h);
      if (hit !== ed.sel) { ed.sel = hit; refreshPanel(); renderEdit(); }
      if (hit >= 0) { pushUndo(); drag = { mode: 'move', u, v, o: { ...it.edit.over[hit] } }; }
    }
  };
  em.onpointermove = e => {
    if (!drag) return; const [u, v] = pos(e);
    if (drag.mode === 'crop') { cropDrag(it, drag, u, v); return; }
    if (drag.mode === 'paint') { ed.stroke[ed.stroke.length - 1].pts.push([u, v]); paintMask(); }
    else if (drag.mode === 'draw') { const st = it.edit.draw[it.edit.draw.length - 1], q = st.pts[st.pts.length - 1]; if (Math.hypot(u - q[0], v - q[1]) > 0.002) { st.pts.push([Math.round(u * 1e4) / 1e4, Math.round(v * 1e4) / 1e4]); paintDraw(it); } }
    else { const o = it.edit.over[ed.sel]; o.x = clamp(drag.o.x + u - drag.u, 0, 1); o.y = clamp(drag.o.y + v - drag.v, 0, 1); renderEdit(); }
  };
  em.onpointerup = () => { if (drag?.mode === 'crop') geoDone(it, drag.g0); if (drag?.mode === 'paint') { for (const id of ['#healBtn', '#aiRemBtn']) { const b = $(id); if (b) b.disabled = false; } } const drew = drag?.mode === 'draw'; drag = null; saveProject(); if (drew) { renderEdit(); if (it.edit.draw.length === 1) refreshPanel(); } };
  em.style.cursor = ed.tool === 'crop' ? 'move' : ed.tool === 'noise' || ed.tool === 'remove' || ed.tool === 'draw' || (ed.tool === 'bg' && ed.tapMode) ? 'crosshair' : (ed.tool === 'text' || ed.tool === 'stickers') ? 'move' : 'default';
}
/* ---------- crop and rotate ---------- */
function paintCrop() {
  const em = $('#em'), it = itemById(S.edit.id); if (!em || !it) return; const x = em.getContext('2d'), W = em.width, H = em.height, b = it.edit.geo.c || { x: 0, y: 0, w: 1, h: 1 };
  const X = b.x * W, Y = b.y * H, w = b.w * W, h = b.h * H, u = Math.min(W, H); x.clearRect(0, 0, W, H);
  x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, 0, W, Y); x.fillRect(0, Y + h, W, H - Y - h); x.fillRect(0, Y, X, h); x.fillRect(X + w, Y, W - X - w, h);
  x.strokeStyle = 'rgba(255,255,255,.5)'; x.lineWidth = Math.max(1, u / 500); x.beginPath(); for (const k of [1, 2]) { x.moveTo(X + w * k / 3, Y); x.lineTo(X + w * k / 3, Y + h); x.moveTo(X, Y + h * k / 3); x.lineTo(X + w, Y + h * k / 3); } x.stroke();
  x.strokeStyle = '#fff'; x.lineWidth = Math.max(2, u / 300); x.strokeRect(X, Y, w, h);
  const L = u * 0.06; x.lineWidth = Math.max(4, u / 110); x.beginPath(); for (const [cx, cy] of [[0, 0], [1, 0], [0, 1], [1, 1]]) { const px = X + w * cx, py = Y + h * cy, sx = cx ? -1 : 1, sy = cy ? -1 : 1; x.moveTo(px + sx * L, py); x.lineTo(px, py); x.lineTo(px, py + sy * L); } x.stroke();
}
/* the crop box's aspect as a ratio of fractions (width share / height share) */
function geoAspN(it) { const g = it.edit.geo, a = GEO_ASP[g.asp || 'free']?.[1]; if (!a) return 0; const ed = S.edit, [RW, RH] = geoFrame(g, ed.base.width, ed.base.height); return (a === -1 ? RW / RH : a) * RH / RW; }
function cropDrag(it, d, u, v) {
  const g = it.edit.geo, b = { ...d.b }, an = geoAspN(it), MIN = 0.08;
  if (!d.corner) { b.x = clamp(d.b.x + u - d.u, 0, 1 - b.w); b.y = clamp(d.b.y + v - d.v, 0, 1 - b.h); }
  else {
    const [cx, cy] = d.corner, fx = cx ? d.b.x : d.b.x + d.b.w, fy = cy ? d.b.y : d.b.y + d.b.h; // the fixed corner
    let w = clamp(cx ? u - fx : fx - u, MIN, cx ? 1 - fx : fx), h = clamp(cy ? v - fy : fy - v, MIN, cy ? 1 - fy : fy);
    if (an) { if (w / h > an) w = h * an; else h = w / an; const mw = cx ? 1 - fx : fx, mh = cy ? 1 - fy : fy; if (w > mw) { w = mw; h = w / an; } if (h > mh) { h = mh; w = h * an; } }
    b.w = w; b.h = h; b.x = cx ? fx : fx - w; b.y = cy ? fy : fy - h;
  }
  g.c = b.x < 0.001 && b.y < 0.001 && b.w > 0.999 && b.h > 0.999 ? null : b; paintCrop();
}
/* after any crop or turn: keep brush strokes and text in place; a background cut-out has to be found again */
function geoDone(it, g0) {
  const e = it.edit, ed = S.edit; geoRemap(e, g0, e.geo, ed.base.width, ed.base.height);
  if (e.bg?.mask && JSON.stringify(g0) !== JSON.stringify(e.geo)) { e.bg = defEdit().bg; toast('Crop changed: tap Find the subject again for the background'); }
  saveProject();
}
function geoChange(fn) { const it = itemById(S.edit.id), e = it.edit; pushUndo(); const g0 = JSON.parse(JSON.stringify(e.geo)); fn(e.geo); geoDone(it, g0); refreshPanel(); renderEdit(); }
A.geoAsp = d => geoChange(g => { g.asp = d.v; const ed = S.edit; g.c = d.v === 'free' ? g.c : geoBox(g, ed.base.width, ed.base.height, GEO_ASP[d.v][1]); });
A.geoTurn = d => geoChange(g => { g.r = ((g.r || 0) + +d.k + 360) % 360; const ed = S.edit, a = GEO_ASP[g.asp || 'free'][1]; g.c = a ? geoBox(g, ed.base.width, ed.base.height, a) : null; });
A.geoFlip = d => geoChange(g => { if (d.k === 'h') g.fh = !g.fh; else g.fv = !g.fv; });
A.geoReset = () => geoChange(g => Object.assign(g, defEdit().geo));
A.geoA = (d, el) => {
  const it = itemById(S.edit.id), e = it.edit, ed = S.edit; if (!ed.geoSlide) { pushUndo(); ed.geoSlide = JSON.parse(JSON.stringify(e.geo)); el.addEventListener('change', () => { const g0 = ed.geoSlide; ed.geoSlide = null; geoDone(it, g0); refreshPanel(); }, { once: true }); }
  e.geo.a = +el.value; const lab = $('#geoAv'); if (lab) lab.textContent = (+el.value).toFixed(1) + '°'; renderEdit();
};
function paintMask() {
  const em = $('#em'), x = em.getContext('2d'), W = em.width, Hh = em.height, S0 = Math.max(W, Hh); x.clearRect(0, 0, W, Hh);
  x.strokeStyle = x.fillStyle = 'rgba(255,106,77,.55)'; x.lineCap = x.lineJoin = 'round';
  for (const s of S.edit.stroke || []) { x.lineWidth = s.r * S0 * 2; x.beginPath(); s.pts.forEach(([u, v], i) => i ? x.lineTo(u * W, v * Hh) : x.moveTo(u * W, v * Hh)); if (s.pts.length === 1) { x.arc(s.pts[0][0] * W, s.pts[0][1] * Hh, s.r * S0, 0, 7); x.fill(); } else x.stroke(); }
}
/* rough share of the photo covered by brush strokes (bounding box of each stroke), to suggest the AI version for big areas */
function markedShare(strokes) { let a = 0; for (const s of strokes) { let x0 = 1, y0 = 1, x1 = 0, y1 = 0; for (const [u, v] of s.pts) { x0 = Math.min(x0, u); y0 = Math.min(y0, v); x1 = Math.max(x1, u); y1 = Math.max(y1, v); } a += (x1 - x0 + 2 * s.r) * (y1 - y0 + 2 * s.r); } return a; }
let edRaf = 0;
function renderEdit() {
  cancelAnimationFrame(edRaf); edRaf = requestAnimationFrame(() => {
    const ed = S.edit, it = itemById(ed?.id), ec = $('#ec'); if (!it || !ec || !ed.base) return;
    if (ed.tool === 'noise' && ed.sliding) { nrLoupe(it); return; } // only the close-up while a noise slider moves, the whole photo when it is let go
    const c = canvasOf(ed.base.width, ed.base.height); c.getContext('2d').drawImage(ed.base, 0, 0);
    ed.boxes = []; if (ed.tool === 'crop') { const e = it.edit; applyGeo(c, e.geo, true); colorPass(c, e.adj, STYLES_P[e.style], e.styleAmt); } else editPipeline(c, it, S.project, { boxes: ed.boxes, noFit: LIVE_TOOLS.includes(ed.tool) || ed.tool === 'lights' || skinView(), artKey: artKeyOf(it), live: `${it.id}:${it.aiLayer?.t || ''}:${c.width}x${c.height}` });
    if (skinView()) paintSkinArea(c); if (ed.tool === 'noise') nrLoupe(it);
    const em = $('#em'); if (ec.width !== c.width || ec.height !== c.height) { ec.width = em.width = c.width; ec.height = em.height = c.height; }
    if (ed.tool === 'crop') paintCrop(); else if (em && !(ed.stroke || []).length) em.getContext('2d').clearRect(0, 0, em.width, em.height);
    if (LIVE_TOOLS.includes(ed.tool) && !fitIdle(it.edit?.fit)) { const n = $('#fitHid'); if (!n) $('#stage')?.insertAdjacentHTML('beforeend', '<span class="small fithid" id="fitHid">Frame hidden while you edit</span>'); } else $('#fitHid')?.remove();
    const x = ec.getContext('2d'); x.clearRect(0, 0, ec.width, ec.height);
    if (it.edit?.bg?.mode === 'remove' && it.edit.bg.mask) { const k = Math.max(12, Math.round(ec.width / 40)); for (let yy = 0; yy < ec.height; yy += k) for (let xx = 0; xx < ec.width; xx += k) { x.fillStyle = ((xx + yy) / k) % 2 ? '#d9d9d9' : '#f5f5f5'; x.fillRect(xx, yy, k, k); } } // see-through background
    x.drawImage(c, 0, 0);
    if (ed.sel >= 0 && ed.boxes[ed.sel] && (ed.tool === 'text' || ed.tool === 'stickers')) { const b = ed.boxes[ed.sel]; x.save(); x.setLineDash([10, 8]); x.strokeStyle = '#fff'; x.lineWidth = 3; x.strokeRect(b.x - 6, b.y - 6, b.w + 12, b.h + 12); x.restore(); }
    const bz = $('#busy'); if (bz) bz.hidden = true;
  });
}
function paintStyleThumbs(it) {
  const ed = S.edit, r = cropRect(ed.base.width, ed.base.height, 1, { fx: it.m.fx, fy: it.m.fy });
  for (const c of $$('canvas[data-style]')) { const x = c.getContext('2d'); x.drawImage(ed.base, r.x, r.y, r.w, r.h, 0, 0, 120, 120); colorPass(c, defEdit().adj, STYLES_P[c.dataset.style], 1); }
  for (const c of $$('canvas[data-art]')) { const x = c.getContext('2d'); x.drawImage(ed.base, r.x, r.y, r.w, r.h, 0, 0, 120, 120); artPass(c, { k: c.dataset.art, amt: 1 }); }
  const w = stampWords(it, S.project); for (const c of $$('canvas[data-stamp]')) { const x = c.getContext('2d'); x.fillStyle = '#3a4a57'; x.fillRect(0, 0, 120, 120); x.save(); x.translate(60, 60); drawStamp(x, { kind: c.dataset.stamp, text: w.text, sub: w.sub, color: c.dataset.stamp === 'pin' ? '#ff6a4d' : '#ffd23f' }, 100); x.restore(); }
  for (const c of $$('canvas[data-fx]')) { const x = c.getContext('2d'); x.drawImage(ed.base, r.x, r.y, r.w, r.h, 0, 0, 120, 120); drawFx(x, 120, 120, c.dataset.fx, { still: true, amt: 1, date: it.time, seed: fxSeed(it.id) }); }
}
function refreshPanel() { const it = itemById(S.edit.id); const p = $('.tpanel'); if (p) { p.innerHTML = toolPanel(it, it.edit); if (['style', 'fx', 'art', 'stickers'].includes(S.edit.tool)) paintStyleThumbs(it); } }
function pushUndo() { const it = itemById(S.edit.id); S.edit.undo.push(JSON.stringify(it.edit)); if (S.edit.undo.length > 40) S.edit.undo.shift(); }
function editChanged(full) { saveProject(); if (full) viewEdit(); else renderEdit(); }
A.tool = d => { S.edit.tool = d.t; S.edit.sel = -1; S.edit.stroke = null; S.edit.tapMode = false; viewEdit(); };
/* background */
A.bgFind = async () => {
  const it = itemById(S.edit.id), e = it.edit, bz = $('#busy'); if (e.bg.people === false && !e.bg.taps.length) return toast('Turn on People or tap an object first');
  bz.hidden = false; bz.textContent = MP ? 'Finding the subject…' : 'Loading the on-device model…';
  try {
    const bmp = await decodeImage(await getSource(it)), src = scaled(bmp, 2048); if (bmp.close) bmp.close(); applyGeo(src, e.geo); const r = await buildSubjectMask(src, e.bg);
    if (r.cover < 0.005) { toast(e.bg.taps.length ? 'Nothing found there. Try tapping the middle of the object.' : 'No people found. Tap “Tap to add an object” and tap what to keep.'); bz.hidden = true; bz.textContent = 'Working…'; if (!e.bg.taps.length) return; }
    await saveMask(it, r.canvas); e.bg.mask = Date.now(); if (e.bg.mode === 'none') e.bg.mode = 'blur'; saveProject();
  } catch (err) { console.error(err); toast(err.message || 'The subject finder failed'); }
  bz.textContent = 'Working…'; viewEdit();
};
A.bgPeople = () => { const e = itemById(S.edit.id).edit; pushUndo(); e.bg.people = e.bg.people === false; if (e.bg.mask) A.bgFind(); else refreshPanel(); };
A.bgTap = () => { S.edit.tapMode = !S.edit.tapMode; refreshPanel(); const em = $('#em'); if (em) em.style.cursor = S.edit.tapMode ? 'crosshair' : 'default'; if (S.edit.tapMode) toast('Tap the object to keep in front'); };
A.bgReset = async () => { const it = itemById(S.edit.id); pushUndo(); it.edit.bg = defEdit().bg; S.edit.tapMode = false; await dropMask(it); editChanged(true); };
A.bgMode = d => { const e = itemById(S.edit.id).edit; pushUndo(); e.bg.mode = d.m; if (d.m === 'photo' && !e.bg.photo) { const o = S.project.items.find(o => o.type === 'photo' && o.id !== S.edit.id && !o.hidden); if (o) e.bg.photo = o.id; } prepEdit(itemById(S.edit.id)).then(() => editChanged(true)); };
A.bgColor = d => { const e = itemById(S.edit.id).edit; pushUndo(); e.bg.color = d.c; editChanged(true); };
A.bgPhoto = d => { const it = itemById(S.edit.id); pushUndo(); it.edit.bg.photo = d.id; $('#busy').hidden = false; prepEdit(it).then(() => editChanged(true)); };
/* expand */
A.expTo = d => { S.edit.expTo = d.v === 'more' ? 'more' : +d.v; refreshPanel(); };
A.expandLocal = async () => {
  if (!isPremium()) return A.plans();
  const it = itemById(S.edit.id), bz = $('#busy'); bz.hidden = false; bz.textContent = 'Growing the scene…'; await sleep(30);
  try {
    const bmp = await decodeImage(await getSource(it)); const src = scaled(bmp, 4096); if (bmp.close) bmp.close();
    const m = expandMargins(src.width, src.height, S.edit.expTo ?? 'more'); if (!m) { toast('The photo is already that shape'); bz.hidden = true; return; }
    const c = expandCanvas(src, m); await setLayer(it, await toBlob(c, 'image/jpeg', 0.93), { W: src.width, H: src.height, m });
    toast('Expanded. The original is still kept.');
  } catch (err) { console.error(err); toast('Expanding failed: ' + err.message); }
  bz.textContent = 'Working…'; viewEdit();
};
/* the art look's slow step is kept while you change things that come after it */
function artKeyOf(it) { const e = it.edit; if (!e?.art || e.art.k === 'none') return ''; const { fx, draw, over, fit, art, ...pre } = e; return it.id + (it.aiLayer ? ':ai' + (it.aiLayer.t || '') : '') + ':' + JSON.stringify(pre); }
function paintDraw(it) { const em = $('#em'); if (!em) return; const x = em.getContext('2d'); x.clearRect(0, 0, em.width, em.height); const st = it.edit.draw[it.edit.draw.length - 1]; if (st) drawStroke(x, st, em.width, em.height); }
const fitSet = fn => { const e = itemById(S.edit.id).edit; pushUndo(); fn(e.fit); editChanged(true); };
A.fitAsp = d => fitSet(f => { f.asp = d.v; });
A.fitBg = d => fitSet(f => { f.bg = d.v; });
A.fitColor = d => fitSet(f => { f.bg = 'color'; f.color = d.c; });
A.fitFrame = d => fitSet(f => { f.frame = d.v; if (d.v === 'polaroid' && !f.cap) { const w = stampWords(itemById(S.edit.id), S.project); f.cap = w.text === 'Our trip' ? '' : `${w.text} · ${w.sub}`; } });
A.fitCap = () => fitSet(f => { f.cap = ($('#fitCap')?.value || '').trim(); });
A.eArt = d => { const e = itemById(S.edit.id).edit; pushUndo(); e.art = { k: d.k, amt: e.art?.k && e.art.k !== 'none' ? e.art.amt ?? 1 : 1 }; $('#busy').hidden = false; setTimeout(() => editChanged(true), 30); };
A.ePen = d => { S.edit.pen = d.v; refreshPanel(); };
A.eDColor = d => { S.edit.dcolor = d.c; refreshPanel(); };
A.eDrawUndo = () => { const e = itemById(S.edit.id).edit; pushUndo(); e.draw.pop(); editChanged(true); };
A.eDrawClear = () => { const e = itemById(S.edit.id).edit; pushUndo(); e.draw = []; editChanged(true); };
A.eSTab = d => { S.edit.stab = d.v; refreshPanel(); };
A.eEmoji = d => { const e = itemById(S.edit.id).edit; pushUndo(); e.over.push({ type: 'emoji', kind: d.v, x: 0.5, y: 0.5, s: 0.14 }); S.edit.sel = e.over.length - 1; editChanged(true); };
A.eStamp = d => { const it = itemById(S.edit.id), e = it.edit, w = stampWords(it, S.project); pushUndo();
  e.over.push({ type: 'stamp', kind: d.k, text: ($('#stTxt')?.value || w.text).trim() || w.text, sub: ($('#stSub')?.value ?? w.sub).trim(), x: 0.5, y: d.k === 'pin' ? 0.88 : 0.5, s: d.k === 'pin' ? 0.42 : 0.34, color: S.edit.color && S.edit.color !== '#111111' ? S.edit.color : d.k === 'pin' ? '#ff6a4d' : '#ffffff' });
  S.edit.sel = e.over.length - 1; editChanged(true); };
A.eLook = d => { const e = itemById(S.edit.id).edit; S.edit.look = d.v; const o = e.over[S.edit.sel]; if (o?.type === 'text') { pushUndo(); o.st = d.v; delete o.bg; editChanged(); } $$('[data-act=eLook]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === d.v)); };
A.eFaces = async () => {
  const it = itemById(S.edit.id), e = it.edit, bz = $('#busy'); bz.hidden = false; bz.textContent = MP ? 'Finding faces…' : 'Loading the on-device model…';
  try {
    const bmp = await decodeImage(await getSource(it)), src = scaled(bmp, 1600); if (bmp.close) bmp.close(); applyGeo(src, e.geo);
    const faces = await findFaceParts(src); pushUndo(); e.retouch.faces = faces; e.retouch.at = Date.now();
    if (faces.length && !e.retouch.teeth && !e.retouch.eyes) { e.retouch.teeth = 0.6; e.retouch.eyes = 0.5; }
    saveProject();
  } catch (err) { console.error(err); toast(err.message || 'Finding faces failed'); }
  bz.textContent = 'Working…'; viewEdit();
};
/* faces and skin area for the Portrait tab, found together on this device. Without the people model (no network the first time) skin is told by its colour. */
async function findPortrait(it) {
  const e = it.edit, bz = $('#busy'); bz.hidden = false; bz.textContent = MP ? 'Finding faces and skin…' : 'Loading the on-device model…';
  try {
    const bmp = await decodeImage(await getSource(it)), src = scaled(bmp, 1600); if (bmp.close) bmp.close(); applyGeo(src, e.geo);
    e.retouch.faces = await findFaceParts(src); e.retouch.map = await findSkinMap(scaled(src, 1024)).catch(x => { console.warn(x); return ''; }); e.retouch.at = Date.now(); saveProject();
  } catch (err) { console.error(err); toast(err.message || 'Finding faces failed'); }
  bz.textContent = 'Working…';
}
const hasFin = rt => !!rt.faces?.some(f => f.o); // photos edited before face finishing have only mouth and eyes stored
A.ePTab = d => { S.edit.ptab = d.v; S.edit.skinView = false; refreshPanel(); renderEdit(); };
A.eSkin = async d => { const it = itemById(S.edit.id), e = it.edit; pushUndo(); if (d.k !== 'none' && e.retouch.map == null) await findPortrait(it); if (S.edit?.id !== it.id || S.view !== 'edit') return; const { range } = e.skin; e.skin = { ...defEdit().skin, ...SKIN_LOOKS[d.k][1], k: d.k, range }; if (d.k === 'none') S.edit.skinView = false; $('#busy').hidden = false; setTimeout(() => editChanged(true), 30); };
A.eSkinView = () => { S.edit.skinView = !S.edit.skinView; refreshPanel(); renderEdit(); };
const skinView = () => !!S.edit?.skinView && S.edit.tool === 'portrait' && skinOn(itemById(S.edit.id)?.edit?.skin);
A.eFin = async d => { const it = itemById(S.edit.id), e = it.edit; pushUndo(); if (d.k !== 'none' && !hasFin(e.retouch)) await findPortrait(it); if (S.edit?.id !== it.id || S.view !== 'edit') return;
  if (d.k !== 'none' && !hasFin(e.retouch)) { S.edit.undo.pop(); viewEdit(); return toast('No faces found in this photo. Faces that are small or turned away are skipped.', 4000); }
  const { lipc } = e.fin; e.fin = { ...defEdit().fin, ...FIN_LOOKS[d.k][1], k: d.k, lipc }; editChanged(true); };
A.eLip = d => { const e = itemById(S.edit.id).edit; pushUndo(); e.fin.lipc = d.k; if (!e.fin.lips) e.fin.lips = 0.5; editChanged(true); };
A.eNr = d => { const e = itemById(S.edit.id).edit; pushUndo(); e.nr = { ...NR_LOOKS[d.k][1], k: d.k }; $('#busy').hidden = false; setTimeout(() => editChanged(true), 30); };
const lookChips = (act, looks, cur) => `<div class="chips colchips">${Object.entries(looks).map(([k, [l]]) => `<button data-act="${act}" data-k="${k}" aria-pressed="${(cur || 'none') === k}">${l}</button>`).join('')}</div>`;
function portraitPanel(e) {
  const tab = S.edit.ptab || 'skin', s = e.skin, f = e.fin, rt = e.retouch, fc = rt.faces;
  const head = `<div class="chips colchips" role="group">${[['skin', 'Skin'], ['finish', 'Face finish'], ['smile', 'Smile & eyes'], ['fab', 'Dress & backdrop']].map(([k, l]) => `<button data-act="ePTab" data-v="${k}" aria-pressed="${tab === k}">${l}</button>`).join('')}</div>`;
  if (tab === 'skin') return `${head}<p class="small muted">Smooths skin like a studio retoucher: blotches go, pores, hair and edges stay. Finds the skin on this device; the photo isn’t uploaded.</p>
    ${lookChips('eSkin', SKIN_LOOKS, s.k)}
    ${s.k !== 'none' ? `${sl('skin.fine', 'Fine texture (pores)', s.fine, 0, 1, 0.05, 1)}${sl('skin.med', 'Medium (bumps, fine lines)', s.med, 0, 1, 0.05, 1)}${sl('skin.big', 'Large (blotches, shadows)', s.big, 0, 1, 0.05, 1)}${sl('skin.even', 'Even skin tone', s.even, 0, 1, 0.05, 1)}${sl('skin.bright', 'Brighten skin', s.bright, 0, 1, 0.05, 1)}${sl('skin.warm', 'Warmth', s.warm, -1, 1, 0.05, 1)}
      <div class="aibox"><b>Skin area</b><p class="small muted">Only the skin area is smoothed. If it misses some skin, move the slider up. If it catches wood or clothes, move it down.</p>${sl('skin.range', 'Skin range', s.range, 0, 1, 0.05, 1)}<button class="btn sm" data-act="eSkinView" aria-pressed="${!!S.edit.skinView}">${S.edit.skinView ? '✓ Showing skin area' : 'Show skin area'}</button></div>` : ''}
    ${rt.smooth ? sl('retouch.smooth', 'Basic smoothing', rt.smooth, 0, 1, 0.05) : ''}${sl('retouch.glow', 'Warm glow', rt.glow, 0, 1, 0.05, 1)}`;
  if (tab === 'fab') return head + fabPanel(e);
  if (tab === 'finish') return `${head}<p class="small muted">Finishing touches for every face in the photo. Pick a look, then fine-tune it. Runs on this device.</p>
    ${lookChips('eFin', FIN_LOOKS, f.k)}
    ${f.k !== 'none' ? `${sl('fin.spots', 'Clear spots', f.spots, 0, 1, 0.05, 1)}${sl('fin.shine', 'Remove shine', f.shine, 0, 1, 0.05, 1)}${sl('fin.under', 'Under-eye circles', f.under, 0, 1, 0.05, 1)}${sl('fin.sculpt', 'Light and contour', f.sculpt, 0, 1, 0.05, 1)}${sl('fin.brows', 'Define brows', f.brows, 0, 1, 0.05, 1)}${sl('fin.blush', 'Blush', f.blush, 0, 1, 0.05, 1)}${sl('fin.lips', 'Lip colour', f.lips, 0, 1, 0.05, 1)}
      <div class="row swr" style="flex-wrap:wrap">${Object.entries(LIP_COLORS).map(([k, [l, c]]) => `<button class="sw8" data-act="eLip" data-k="${k}" style="background:${c}" aria-label="Lip colour ${l}" aria-pressed="${f.lipc === k}"></button>`).join('')}</div>` : ''}`;
  return `${head}<div class="aibox"><b>Smile and eyes</b>${fc?.length ? `<p class="small muted">${plural(fc.length, 'face')} found. Runs on this device.</p>${sl('retouch.teeth', 'Whiten teeth', rt.teeth, 0, 1, 0.05)}${sl('retouch.eyes', 'Brighten eyes', rt.eyes, 0, 1, 0.05)}`
    : `<p class="small muted">${fc ? 'No faces found in this photo. Faces that are small or turned away are skipped.' : 'Whitens teeth and adds sparkle to eyes for everyone in the photo. Finds faces on this device; the photo isn’t uploaded.'}</p><button class="btn" data-act="eFaces">${fc ? 'Look again' : 'Find faces'}</button>`}</div>`;
}
function noisePanel(it, e) {
  const n = e.nr;
  return `<p class="small muted">Cleans grain and colour specks from night, indoor and zoomed photos. It measures this photo’s own noise first, so real detail stays. Runs on this device.</p>
    ${lookChips('eNr', NR_LOOKS, n.k)}
    <div class="nrl"><div><canvas id="nrA" width="320" height="320"></canvas><span class="small">Before</span></div><div><canvas id="nrB" width="320" height="320"></canvas><span class="small">After</span></div></div>
    <p class="small muted"><span id="nrLvl">Measuring the noise…</span> Close-up at full size. Tap the photo to look somewhere else.</p>
    ${n.k !== 'none' ? `${sl('nr.lum', 'Grain', n.lum, 0, 1, 0.05, 1)}${sl('nr.col', 'Colour specks', n.col, 0, 1, 0.05, 1)}${sl('nr.det', 'Keep detail', n.det, 0, 1, 0.05, 1)}${sl('nr.sharp', 'Sharpen', n.sharp, 0, 1, 0.05, 1)}` : ''}${debPanel(e)}`;
}
/* the close-up: a piece of the full-size photo, because grain hardly shows on the shrunk preview */
async function nrLoupe(it) {
  const ed = S.edit, Z = 320, g = JSON.stringify(it.edit.geo) + (it.aiLayer?.t || ''), at = ed.nrAt || [it.m?.fx ?? 0.5, it.m?.fy ?? 0.5], key = it.id + g + at; let L = ed.loupe;
  if (L?.key !== key) {
    if (ed.loupeBusy) return; ed.loupeBusy = true;
    try {
      const bmp = await decodeImage(await getSource(it)), full = scaled(bmp, 4096); if (bmp.close) bmp.close(); applyGeo(full, it.edit.geo); const W = full.width, H = full.height, pad = NR_PAD;
      const vx = Math.round(clamp(at[0] * W - Z / 2, 0, Math.max(0, W - Z))), vy = Math.round(clamp(at[1] * H - Z / 2, 0, Math.max(0, H - Z))), x0 = Math.max(0, vx - pad), y0 = Math.max(0, vy - pad), c = canvasOf(Math.min(W, vx + Z + pad) - x0, Math.min(H, vy + Z + pad) - y0); c.getContext('2d').drawImage(full, -x0, -y0);
      L = ed.loupe = { key, c, dx: vx - x0, dy: vy - y0, prof: L?.base === it.id + g ? L.prof : noiseProfile(full), blur: L?.base === it.id + g ? L.blur : edgeBlur(full, [it.m?.fx ?? 0.5, it.m?.fy ?? 0.5]), full: Math.max(W, H), base: it.id + g }; full.width = full.height = 1;
    } catch (x) { console.warn(x); } finally { ed.loupeBusy = false; }
    if (S.edit === ed && ed.nrAt && String(ed.nrAt) !== String(at)) return nrLoupe(it); // tapped elsewhere meanwhile
  }
  const A0 = $('#nrA'), B0 = $('#nrB'); if (S.edit !== ed || !A0 || !L) return;
  const put = (cv, s) => { const x = cv.getContext('2d'); x.fillStyle = '#111'; x.fillRect(0, 0, Z, Z); x.drawImage(s, -L.dx, -L.dy); }; put(A0, L.c);
  const nr = it.edit.nr, db = it.edit.deb;
  if (nrOn(nr) || debOn(db)) { const c = canvasOf(L.c.width, L.c.height); c.getContext('2d').drawImage(L.c, 0, 0); if (nrOn(nr)) nrPass(c, nr, L.prof); if (debOn(db)) debPass(c, db, L.full, L.prof.y[1][0] * (nrOn(nr) ? 0.4 : 1)); put(B0, c); } else put(B0, L.c);
  $('#nrLvl').textContent = `Noise in this photo: ${nrWord(L.prof).toLowerCase()}.`;
}
A.eAuto = () => { const e = itemById(S.edit.id).edit; pushUndo(); e.auto = !e.auto; editChanged(true); };
A.esl = (d, el) => {
  const it = itemById(S.edit.id), e = it.edit, v = +el.value; const lab = el.closest('.sld')?.querySelector('b'); if (lab) lab.textContent = Math.round(v * 100);
  if (d.k === 'brush') { S.edit.brush = v; return; }
  if (d.k === 'pen') { S.edit.pw = v; return; }
  if (!S.edit.sliding) { pushUndo(); S.edit.sliding = true; el.addEventListener('change', () => { S.edit.sliding = false; viewEdit(); }, { once: true }); }
  if (d.k === 'over.s') { const o = e.over[S.edit.sel]; if (o) o.s = v; }
  else { const [a, b] = d.k.split('.'); if (b) e[a][b] = v; else e[a] = v; }
  saveProject(); renderEdit();
};
A.eFx = d => { const e = itemById(S.edit.id).edit; pushUndo(); e.fx = { k: d.f, amt: e.fx?.amt && e.fx.k !== 'none' ? e.fx.amt : 1 }; editChanged(true); };
A.eStyle = d => { const e = itemById(S.edit.id).edit; pushUndo(); e.style = d.s; e.styleAmt = 1; editChanged(true); };
A.eRestore = (d, el) => { const e = itemById(S.edit.id).edit; pushUndo(); e.restore.on = el.checked; $('#busy').hidden = false; setTimeout(() => editChanged(true), 30); };
A.eClearMask = () => { S.edit.stroke = null; paintMask(); refreshPanel(); };
A.eHeal = () => { const e = itemById(S.edit.id).edit; if (!S.edit.stroke?.length) return; pushUndo(); const big = markedShare(S.edit.stroke) > 0.06; e.heal.push(...S.edit.stroke.map(s => ({ r: s.r, pts: s.pts.filter((p, i) => i % 2 === 0 || i === s.pts.length - 1).map(([u, v]) => [Math.round(u * 1e4) / 1e4, Math.round(v * 1e4) / 1e4]) }))); S.edit.stroke = null; $('#busy').hidden = false; setTimeout(() => { paintMask(); editChanged(true); if (big) toast(aiReady() ? 'Big area: if it doesn’t look right, undo and try Remove with AI' : 'Big areas and busy scenes look best with Remove with AI, part of Premium AI'); }, 30); };
A.eAddText = () => {
  const e = itemById(S.edit.id).edit, t = $('#txIn').value.trim(); if (!t) return toast('Type some text first'); pushUndo();
  const sel = e.over[S.edit.sel]; if (sel?.type === 'text') sel.text = t; else { e.over.push({ type: 'text', text: t, x: 0.5, y: 0.82, s: 0.08, color: S.edit.color || '#ffffff', font: S.edit.font || 'bold', st: S.edit.look || 'plain' }); S.edit.sel = e.over.length - 1; }
  editChanged(true);
};
A.eSticker = d => { const e = itemById(S.edit.id).edit; pushUndo(); e.over.push({ type: 'sticker', kind: d.k, x: 0.5, y: 0.5, s: 0.16, color: S.edit.color || '#ff6a4d' }); S.edit.sel = e.over.length - 1; editChanged(true); };
A.eColor = d => { const e = itemById(S.edit.id).edit; S.edit.color = d.c; const o = e.over[S.edit.sel]; if (o) { pushUndo(); o.color = d.c; editChanged(); } };
A.eFont = d => { const e = itemById(S.edit.id).edit; S.edit.font = d.f; const o = e.over[S.edit.sel]; if (o?.type === 'text') { pushUndo(); o.font = d.f; renderEdit(); saveProject(); } $$('[data-act=eFont]').forEach(b => b.setAttribute('aria-pressed', b.dataset.f === d.f)); };
A.eBg = (d, el) => { const o = itemById(S.edit.id).edit.over[S.edit.sel]; if (o) { pushUndo(); o.bg = el.checked; editChanged(); } };
A.eDelOver = () => { const e = itemById(S.edit.id).edit; pushUndo(); e.over.splice(S.edit.sel, 1); S.edit.sel = -1; editChanged(true); };
A.eScale = d => { const e = itemById(S.edit.id).edit; pushUndo(); e.up.scale = +d.s; editChanged(true); };
A.editUndo = () => { const it = itemById(S.edit.id), u = S.edit.undo.pop(); if (u) { it.edit = JSON.parse(u); S.edit.sel = -1; editChanged(true); } };
A.editReset = () => { const it = itemById(S.edit.id); pushUndo(); it.edit = defEdit(); S.edit.sel = -1; S.edit.stroke = null; editChanged(true); };
/* keep the edit: thumbnail, saved project, collage cache. stay = the editor stays open, so keep it.edit in place */
async function editCommit(stay) {
  const P = S.project, it = itemById(S.edit.id); const e = it.edit;
  if (!stay && e && JSON.stringify(e) === JSON.stringify(defEdit())) delete it.edit;
  await editThumb(P, it); P.reelStale = P.reelStale || false; saveProject(true); return it.id;
}
/* redraws a photo's thumbnail with its edits (or puts the plain one back) */
async function editThumb(P, it) {
  const key = P.id + ':' + it.id + ':e';
  if (it.edit || it.aiLayer) { const b = await editedThumb(P, it); await DB.put('thumbs', key, b).catch(() => { }); if (!S.orig.has(it.id)) S.orig.set(it.id, S.thumbs.get(it.id)); else if (S.thumbs.get(it.id) !== S.orig.get(it.id)) URL.revokeObjectURL(S.thumbs.get(it.id)); S.thumbs.set(it.id, URL.createObjectURL(b)); }
  else { await DB.del('thumbs', key).catch(() => { }); if (S.orig.has(it.id)) S.thumbs.set(it.id, S.orig.get(it.id)); }
  S.out.photos = null;
  for (const k of [...COL_IMG.keys()]) if (k.startsWith(it.id + ':')) COL_IMG.delete(k);
}
A.editDone = async () => {
  const P = S.project, id = await editCommit(false); S.edit = null;
  if (S.editBack === 'collage') { S.editBack = null; return go('collage'); }
  if (P.kind === 'photos') return go('photos');
  go('review'); openSheet(id);
};
/* save this photo with its edits, right from the editor */
A.editSave = async () => { if (!S.edit) return; const id = S.edit.id; await editCommit(true); await photosSave([id]); };
/* start the next edit: new photos open the photo picker (straight away, so phones still allow it); a trip goes back to its photos */
A.editAnother = () => {
  if (!S.edit) return;
  if (S.project?.kind === 'photos' && S.editBack !== 'collage') { A.photoEdit(); editCommit(true).catch(e => console.warn(e)); return; }
  A.editDone();
};

/* ---------- plans and paywall ---------- */
const PRICE_USD = { month: '$3.99', year: '$29.99', trip: '$4.99', ai: '$5.99', pack25: '$2.49', pack60: '$5.49', wedding: '$24.99' }; // approved Dec 2026 (wedding pack ₹1,499 / $24.99 with the guest wall from Dec 19) ($3.99/mo and $29.99/yr from Dec 18), charged by Stripe; Premium AI includes 60 AI credits a month
const INR_DEFAULT = { trip: 4900, month: 9900, year: 79900, ai: 39900, pack25: 19900, pack60: 44900, wedding: 149900 };
const PACKS = [['pack25', 25], ['pack60', 60]]; // AI credit top-ups: one-time, never expire, work with or without a plan
/* one wording for the plans everywhere (home "Simple pricing" and the Plans page), so they never drift apart */
const PLAN_COPY = {
  free: 'Album, carousel and highlight reel, one-tap enhance, basic adjustments, 4 styles, crops, MP4 and JPEG export.',
  prem: 'Adds pro colour, all 10 styles, art looks, skin smoothing and face finishing, noise cleanup, colour looks for the whole album, light effects, B&W studio, restoration, object and spot removal, background removal and swap, frame expansion, text, stickers and drawing, upscale and sharpen. All on your device.',
  ai: 'Everything in Premium, plus cloud AI: AI art styles, sky swap, new backgrounds from a description, removing or replacing large objects, expanding into new scenery, face restoration, AI upscaling and short AI video clips. Each use asks before a photo leaves your device.',
};
const aiOpen = () => payMode() && planOn('ai'); // Premium AI can be bought right now
const packsOpen = () => payMode() && PACKS.some(([k]) => planOn(k));
const soonTag = () => '<span class="soon">Coming soon</span>';
const aiPriceHTML = () => `<p class="price">${price('ai')}<small>/month</small></p><p class="small">60 AI credits every month</p>`;
const packsLine = () => PACKS.map(([k, n]) => `${n} for ${price(k)}`).join(' · ');
function packsHTML() {
  const on = PACKS.filter(([k]) => planOn(k)), open = payMode() && on.length;
  return `<div class="card packs"><h2>AI credit top-ups${open ? '' : ' ' + soonTag()}</h2>
    <p class="small muted">One-time packs for the cloud AI tools, with or without Premium AI. Bought credits never expire and are used after a month’s Premium AI credits${S.ent?.extra > 0 ? ` · you have ${S.ent.extra}` : ''}.</p>
    ${open ? `<div class="row">${on.map(([k, n]) => `<button class="btn${S.ent?.ai || S.ent?.extra > 0 ? ' primary' : ''}" data-act="buy" data-plan="${k}">${n} credits · ${price(k)}</button>`).join('')}</div>`
      : `<div class="packl">${PACKS.map(([k, n]) => `<div><b>${n} credits</b><span class="price">${price(k)}</span></div>`).join('')}</div>`}</div>`;
} // paise; the live list comes from /api/config (functions/_lib/razorpay.js)
/* the wedding pack (approved Dec 17): one payment for a whole wedding's album and film, 120 AI credits + 30 days of Premium */
const WED_CREDITS = 120, wedOpen = () => payMode() && planOn('wedding');
function weddingPackHTML(compact) {
  const open = wedOpen();
  const what = `${WED_CREDITS} AI credits (about twice what a whole wedding uses: every moment found in 300 photos, titles, an AI cover, painted portraits, moving photos and fixes) 30 days of Premium, and a full guest wall: guests send up to 2,000 photos and clips by QR code (free walls take 100). Credits never expire.`;
  if (compact) return `<div class="note wedpk"><b>Wedding pack · ${price('wedding')}</b>${open ? '' : ' ' + soonTag()}<p class="small muted">${what}</p>${open ? `<button class="btn primary sm" data-act="buy" data-plan="wedding">Get the wedding pack · ${price('wedding')}</button>` : ''}</div>`;
  return `<div class="card packs wedpk"><h2>${ico('rings', 20)} Wedding pack${open ? '' : ' ' + soonTag()}</h2><p class="price">${price('wedding')}<small> once</small></p>
    <p class="small muted">For a wedding, engagement or big event: ${what}</p>
    ${open ? `<button class="btn primary" data-act="buy" data-plan="wedding">Get the wedding pack · ${price('wedding')}</button>` : ''}</div>`;
}
/* One price list per visitor, picked by where the page is opened from: rupees in India, US dollars everywhere else. Nobody is shown
   the other currency or told prices differ (Sudheer, Dec 19), so there is no "Pay in…" switch. The country comes from Cloudflare:
   the Worker writes it into the page (<meta name="tripedit-country">) so the first paint is already right, and /api/config confirms it.
   Unknown (XX) or Tor (T1): the phone's time zone. Once payments are live the currency must be payable: rupees only if only
   Razorpay is set up, dollars only if only Stripe is. */
const tzIndia = () => { try { return /^Asia\/(Kolkata|Calcutta)$/.test(Intl.DateTimeFormat().resolvedOptions().timeZone); } catch (e) { return true; } };
const ccKnown = c => /^[A-Z]{2}$/.test(c || '') && c !== 'XX' && c !== 'T1';
const pageCountry = () => { try { return (document.querySelector('meta[name="tripedit-country"]')?.content || '').toUpperCase(); } catch (e) { return ''; } };
const guessAbroad = () => { const c = pageCountry(); return ccKnown(c) ? c !== 'IN' : !tzIndia(); }; // before /api/config answers
const abroad = () => { const c = S.cfg?.country; return ccKnown(c) ? c !== 'IN' : guessAbroad(); };
const inUsd = () => S.pay?.payments ? !!S.pay.stripe && (!S.pay.upi || abroad()) : abroad();
const rupees = p => '₹' + (p / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const price = k => inUsd() ? PRICE_USD[k] : rupees((S.pay?.inr || INR_DEFAULT)[k]);
const price0 = () => inUsd() ? '$0' : '₹0';
const planOn = k => !!(inUsd() ? S.pay?.stripePlans?.[k] : S.pay?.upi ? S.pay.inr?.[k] : S.pay?.plans?.[k]);
const payNote = () => inUsd() ? 'Secure card checkout by Stripe. One trip = 30 days of Premium.'
  : 'Pay with any UPI app (Google Pay, PhonePe, Paytm, BHIM), RuPay or other cards, or netbanking, through Razorpay. Monthly and yearly plans renew by UPI Autopay; cancel any time in TripEdit. One trip = 30 days of Premium.';
A.plans = () => { closeSheet(); $('#dlg').hidden = true; S.backTo = S.view === 'plans' ? S.backTo : S.view; go('plans'); };
function viewPlans() {
  const prem = isPremium();
  const row = (label, f, p, a) => `<tr><td>${label}</td><td>${f}</td><td>${p}</td><td>${a}</td></tr>`;
  const y = '✓', n = '—';
  main.innerHTML = `<section class="band"><div class="wrap" style="max-width:980px">
   <button class="btn sm" data-act="go" data-v="${S.backTo && S.backTo !== 'plans' ? S.backTo : (S.project ? 'review' : 'home')}">← Back</button>
   <h1 style="margin-top:12px">TripEdit Premium</h1>
   <p class="muted">Everything in Free and Premium runs on your device, so your photos stay private. ${prem ? '<strong>Premium is active on this device.</strong>' : ''}</p>
   ${acctOn() ? `<p><button class="btn sm" data-act="account">${ico('user', 16)} ${acctIn() ? 'Your account, credits and history' : 'Sign in to keep your plan on any phone'}</button></p>` : ''}
   <div class="plans">
    <div class="card"><h2>Free</h2><p class="price">${price0()}</p><p class="small muted">${PLAN_COPY.free}</p></div>
    <div class="card hl"><h2>Premium</h2><p class="price">${price('month')}<small>/month</small></p><p class="small">or ${price('year')}/year · ${price('trip')} for one trip (30 days)</p><p class="small muted">${PLAN_COPY.prem}</p>
     ${payMode() ? (prem ? '<button class="btn" data-act="portal">Manage or cancel your plan</button>' : `<div class="row">${planOn('month') ? `<button class="btn primary" data-act="buy" data-plan="month">${price('month')}/month</button>` : ''}${planOn('year') ? `<button class="btn primary" data-act="buy" data-plan="year">${price('year')}/year</button>` : ''}${planOn('trip') ? `<button class="btn" data-act="buy" data-plan="trip">${price('trip')} one trip</button>` : ''}</div><p class="small muted">${payNote()}</p>`)
      : prem ? '<button class="btn" data-act="unsub">Turn off Premium on this device</button>' : '<button class="btn primary big" data-act="unlock">Start Premium</button><p class="small muted">Test mode: payments aren’t connected here, so this unlocks Premium on this device for free.</p>'}</div>
    <div class="card"><h2>Premium AI${aiOpen() ? '' : ' ' + soonTag()}</h2>${aiPriceHTML()}${aiOpen() ? (S.ent?.ai ? `<p class="small">${S.ent.credits} credits left this month${acctOn() ? ' <button class="btn ghost sm" data-act="account">See how they were used</button>' : ''}</p>` : `<button class="btn primary" data-act="buy" data-plan="ai">Get Premium AI</button>`) : ''}<p class="small muted">${PLAN_COPY.ai}</p></div>
   </div>
   ${packsHTML()}
   ${weddingPackHTML()}
   <div class="scroll"><table class="cmpT"><thead><tr><th>Feature</th><th>Free</th><th>Premium</th><th>Premium AI</th></tr></thead><tbody>
    ${row('Curated album, carousel, highlight reel', y, y, y)}${row('One-click AI enhancer', y, y, y)}${row('Exposure, contrast, saturation', y, y, y)}${row('Highlights, shadows, white balance, vibrance', n, y, y)}
    ${row('Styles and looks', '4', '10', '10+')}${row('Portrait and face retouch', n, y, y)}${row('Noise cleanup and sharpening', n, y, y)}${row('Colour looks (.cube, match a photo) for the whole album', n, y, y)}${row('Colour & light, light effects, B&W studio', n, y, y)}${row('Photo restoration (dust, scratches, fading)', n, y, 'AI face restore')}
    ${row('Object and spot removal', n, 'Small objects', 'Any size')}${row('Text and stickers', n, y, y)}${row('Upscale and sharpen', n, '2× and 4×', 'Generative')}
    ${row('Background removal and replacement', n, 'On device', 'Also from a description')}${row('Frame expansion', n, 'On device', 'Also new scenery')}
    ${row('Object replacement and additions', n, n, y)}${row('AI art styles, sky swap, AI video clips', n, n, y)}${row('Cloud AI credits', n, n, '60 a month')}
   </tbody></table></div>
  </div></section>`;
  const hd = $$('.cmpT th').map(t => t.textContent); $$('.cmpT tr').forEach(tr => [...tr.cells].forEach((c, i) => c.dataset.l = hd[i] || ''));
}
A.unlock = () => { try { localStorage.setItem('tripedit:plan', 'premium'); } catch (e) { S.premium = true; } toast('Premium unlocked on this device (test mode)'); go(S.backTo || 'review'); };
A.unsub = () => { try { localStorage.removeItem('tripedit:plan'); } catch (e) { S.premium = false; } toast('Premium turned off'); refresh(); };
function needsPaywall(ids) { if (isPremium()) return []; return ids.map(itemById).filter(i => i && premiumUsed(i.edit).length); }
function paywall(list) {
  return new Promise(res => {
    const d = dialog(`<h3>${plural(list.length, 'photo')} use${list.length === 1 ? 's' : ''} Premium edits</h3><p>${esc([...new Set(list.flatMap(i => premiumUsed(i.edit)))].map(k => PREMIUM_LABELS[k]).join(', '))}.</p>
      <div class="row"><button class="btn primary" id="pwBuy">Start Premium</button><button class="btn" id="pwFree">Export without them</button><button class="btn ghost" id="pwNo">Cancel</button></div>${payMode() ? '' : '<p class="small muted">Test mode: payments aren’t connected here.</p>'}`);
    const end = v => { d.hidden = true; res(v); };
    $('#pwBuy').onclick = () => { if (payMode()) { end(null); A.plans(); return; } try { localStorage.setItem('tripedit:plan', 'premium'); } catch (e) { S.premium = true; } end('premium'); };
    $('#pwFree').onclick = () => end('strip'); $('#pwNo').onclick = () => end(null);
  });
}
