/* ---------- Reel Studio setup on a phone (Dec 25) ----------
   Clips, template and Fine-tune used to be one long page: with 20 clips, Fine-tune started four screens down.
   On a phone the clips are now a strip of pictures, the templates one row to swipe ("See all" opens the gallery in place),
   and Fine-tune is six tiles showing what is set. A tile opens a sheet from the bottom with just that setting;
   "All settings" opens the whole form there. Wider screens keep the page as it was. The Video editor isn't affected. */
const VQ_MQ = matchMedia('(max-width:760px)');
const vCompact = () => VQ_MQ.matches && !vIsPlain();
const VQ = { open: null, hear: null, busy: '' }; // open: which sheet; hear: the music preview that is playing
const vqTalk = () => V.clips.some(c => c.role === 'talk');
const VQ_LEN = { 10: '10 seconds', 12: '12 seconds', 15: '15 seconds', 20: '20 seconds', 30: '30 seconds', 45: '45 seconds', 60: '60 seconds', 90: '90 seconds' };
const VQ_ALL = { // one-choice sheets: title and what can be picked
  len: ['Montage length', () => VQ_LEN],
  pace: ['Cut pace', () => Object.fromEntries(Object.entries(VPACE).map(([k, v]) => [k, v.name]))],
  look: ['Look', () => Object.fromEntries(Object.entries(VLOOK).map(([k, v]) => [k, v[0]]))],
  preset: ['Post to', () => Object.fromEntries(Object.entries(VPRESET).map(([k, v]) => [k, v.name]))],
};
const VQ_TITLE = { clips: 'Your clips', music: 'Music', hook: 'Hook text', cap: 'Captions', all: 'All settings' };
const vqMusic = () => V.opt.music === 'own' ? V.music?.name || 'My songs' : STYLES[V.opt.music]?.name || 'No music';
function vqClips() {
  return `<div class="vstrip"><button class="vsadd" data-act="vPick" aria-label="Add more">+</button>${V.clips.map(c => `<button class="vsth ${c.status}" data-act="vqOpen" data-k="clips" aria-label="${esc(c.name)}">${c.thumb ? `<img src="${c.thumb}" alt="">` : '<i></i>'}${c.kind === 'video' ? `<b>${c.status === 'done' ? fmtDur(c.dur) : '▶'}</b>` : ''}${c.status === 'error' ? '<em>!</em>' : ''}${c.reel && vReelOut(V.clips.filter(x => x.status === 'done')).includes(c) ? '<s class="vshut" title="A finished TripEdit reel: left out">Old reel</s>' : ''}${c.shut && !c.useShut ? '<s class="vshut" title="Eyes closed: left out of the reel">Eyes shut</s>' : ''}</button>`).join('')}</div>`;
}
function vqTiles() {
  const o = V.opt, one = k => VQ_ALL[k][1]()[o[k]] || (k === 'len' ? `${o.len} seconds` : '');
  const tile = (k, label, val, own) => `<button class="vqt" data-act="vqOpen" data-k="${k}"><small>${label}</small><b${own ? ' data-noi18n' : ''}>${esc(val)}</b></button>`;
  return `<div class="vqts">${tile('music', 'Music', vqMusic(), o.music === 'own')}${vqTalk() ? tile('pace', 'Cut pace', one('pace')) : tile('len', 'Length', one('len'))}${tile('look', 'Look', one('look'))}
    ${tile('hook', 'Hook text', o.hook || 'None', !!o.hook)}${tile('cap', 'Captions', VCAP[o.cap] || '')}${tile('preset', 'Post to', one('preset'))}</div>`;
}
function vqBody(k) {
  const o = V.opt, row = (key, v, label, own) => `<button class="vqo" data-act="vqSet" data-k="${key}" data-v="${esc(v)}" aria-pressed="${String(o[key]) === String(v)}"><span${own ? ' data-noi18n' : ''}>${esc(label)}</span></button>`;
  if (k === 'clips') return vClipList();
  if (k === 'all') return vOptsForm();
  if (k === 'hook') return vEdPanel('hook');
  if (k === 'cap') return `<div class="vqos">${Object.entries(VCAP).map(([v, n]) => row('cap', v, n)).join('')}</div>${o.cap === 'off' ? '' : vEdSel('lang', Object.fromEntries(Object.entries(VLANG).map(([k, v]) => [k, v[0]])), 'Spoken language')}${vqTalk() ? '' : '<p class="small muted">Captions are written from what people say. None of these clips is marked as Talking.</p>'}`;
  if (k === 'music') {
    const line = (v, s) => `<div class="vqm">${row('music', v, s.name)}<button class="vqh" data-act="vqHear" data-v="${v}" aria-label="${VQ.hear?.k === v ? 'Stop' : 'Play'}">${VQ.busy === v ? '…' : VQ.hear?.k === v ? '■' : '▶'}</button></div>`, cur = STYLES[o.music];
    // what is set comes first, with its volume and the ways to bring a song; the other tracks follow by mood
    return `<div class="vqos">${o.music === 'own' && V.music ? row('music', 'own', V.music.name, true) : cur ? line(o.music, cur) : row('music', 'none', 'No music')}</div>
    ${o.music === 'own' && V.music ? `${V.music.lib ? `<p class="small muted">${esc(songCredit(V.music.lib))}. Free to post anywhere; this line goes in your caption.</p>` : '<p class="small muted">Use only songs you own or have a licence for. Film songs can get a reel muted.</p>'}<div class="vsongpart"><div id="vSongTrim"></div><div class="row"><span class="small muted">Drag the yellow box along the song.</span><button class="btn sm ghost" data-act="vSongHear">▶ Hear this part</button></div></div>` : ''}
    ${o.music !== 'none' ? `<label class="sld"><span>Music volume</span><input type="range" min="0" max="1" step="0.05" value="${o.mvol}" data-chg="vOpt" data-k="mvol"></label>` : ''}
    <div class="row"><button class="btn sm" data-act="vMySongs">Song from my phone</button>${songLibOn() ? '<button class="btn sm" data-act="vSongLib">Free song library</button>' : ''}</div>
    ${o.music === 'none' ? '' : `<div class="vqos">${row('music', 'none', 'No music')}</div>`}
    ${MOODS.map(m => `<h4 class="tsub">${m}</h4><div class="vqos">${Object.entries(STYLES).filter(([v, s]) => s.mood === m && v !== o.music).map(([v, s]) => line(v, s)).join('')}</div>`).join('')}`;
  }
  return `<div class="vqos">${Object.entries(VQ_ALL[k][1]()).map(([v, n]) => row(k, v, n)).join('')}</div>`;
}
/* paint the open sheet again after something changed; never while someone is typing in it */
function vqPaint(k) {
  if (VQ.open === 'clips' && !V.clips.length) return closeSheet();
  const b = $('#vqBody'); if (!b || !VQ.open || (k && k !== (VQ.open === 'clips' ? 'clips' : 'opts'))) return;
  if (b.contains(document.activeElement) && document.activeElement.matches('input[type=text]')) return;
  const p = b.closest('.panel'), y = p.scrollTop; b.innerHTML = vqBody(VQ.open); p.scrollTop = y; vMountSongTrim();
}
A.vqOpen = d => {
  VQ.open = d.k; const s = $('#sheet'), t = VQ_ALL[d.k]?.[0] || VQ_TITLE[d.k];
  s.innerHTML = `<div class="panel vqs" role="dialog" aria-modal="true" aria-label="${t}"><div class="vqhd"><h3 tabindex="-1">${t}</h3><button class="btn sm primary" data-act="closeSheet">Done</button></div><div id="vqBody">${vqBody(d.k)}</div></div>`;
  s.hidden = false; vMountSongTrim(); s.querySelector('h3').focus({ preventScroll: true });
  if (d.k !== 'music') s.querySelector('.vqo[aria-pressed=true]')?.scrollIntoView({ block: 'nearest' });
};
// called by closeSheet
function vqClosed() { const k = VQ.open; if (!k) return; VQ.open = null; vqStop(); $(`#vopts [data-k="${k}"]`)?.focus({ preventScroll: true }); }
A.vqSet = d => {
  A.vOpt({ k: d.k }, { value: d.v, type: 'radio' });
  if (VQ_ALL[d.k]) return closeSheet(); // one choice: picked, done
  if (d.k === 'music') { vqStop(); $('#sheet .panel').scrollTop = 0; }
  vqPaint();
};
function vqStop() { VQ.busy = ''; const h = VQ.hear; VQ.hear = null; if (h) { try { h.src?.stop(); } catch (e) { } h.ac.close().catch(() => { }); } }
A.vqHear = async d => {
  const same = VQ.hear?.k === d.v; vqStop(); if (same) return vqPaint();
  const ac = new AudioContext(), me = VQ.hear = { k: d.v, ac, src: null }; ac.resume?.().catch(() => { }); // started inside the tap, or iPhones keep it silent
  VQ.busy = d.v; vqPaint();
  try {
    const buf = await renderMusic(d.v, 12); if (VQ.hear !== me) return;
    const src = me.src = ac.createBufferSource(); src.buffer = buf; src.connect(ac.destination); src.onended = () => { if (VQ.hear === me) { vqStop(); vqPaint(); } }; src.start();
  } catch (e) { if (VQ.hear === me) vqStop(); toast('That music couldn’t be played here.'); }
  VQ.busy = ''; vqPaint();
};
/* "See all" opens the template gallery in place; picking one closes it again */
A.vTplAll = () => { V.tplAll = !V.tplAll; vPaintStyles(); $('#vstyles')?.previousElementSibling?.scrollIntoView({ block: 'start' }); };
function vqPicked() { if (!V.tplAll || !vCompact()) return; V.tplAll = false; vPaintStyles(); scrollTo(0, 0); }
/* turning the phone or resizing the window past the phone width swaps the layout */
const vqSwap = () => { if (S.view !== 'vlog' || !$('#vsgrid')) return; if (VQ.open) closeSheet(); vPaintMode(); vPaintClips(); vPaintStyles(); vPaintOpts(); };
VQ_MQ.addEventListener ? VQ_MQ.addEventListener('change', vqSwap) : VQ_MQ.addListener(vqSwap);
