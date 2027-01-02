/* ---------- "Photo first" (Jan 2027): one full-screen look for the photo editor, Collage and Instant photos ----------
   The same look as the Video editor: the picture fills the screen, the tools float over its right edge (every tool is also under
   More), and an open tool is a rounded panel at the bottom with a ✓. On a desktop the tools sit on the left and the panel on the right.
   phPaint(o) builds the screen once and after that only changes what is different, so the picture never blinks:
   o = { key, view, title, x (✕ button), top (buttons before Save), save, stage (html, first time only), cls, tools [[key, label, badge]],
         tool, shut (no panel open, phones only), sheet, sheetTitle, head (extra button in the panel's top row), foot } */
const phSvg = d => `<svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;
const PHI = {
  auto: VEI.auto, crop: TLI.crop, adjust: TLI.adj, style: TLI.look, look: TLI.look, fx: TLI.fx, text: TLI.text, stickers: TLI.stk, draw: TLI.draw, bg: TLI.cutp, more: VEI.more, film: VEI.cam, save: ico('send'),
  fit: phSvg('<rect x="3" y="3" width="18" height="18" rx="2"/><rect x="7" y="7" width="10" height="10" rx="1"/>'), looks: phSvg('<path d="M12 3a9 9 0 1 0 0 18c1.6 0 2-1 1.6-2-.6-1.6.4-3 2.2-3H18a3 3 0 0 0 3-3.4C20.5 7 16.7 3 12 3z"/><path d="M7.5 11h.01M10.5 7.5h.01M15 7.5h.01"/>'),
  pro: phSvg('<circle cx="12" cy="12" r="4"/><path d="M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4"/>'), bw: phSvg('<circle cx="12" cy="12" r="9"/><path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor"/>'),
  lights: phSvg('<path d="M9 18h6M10 21h4"/><path d="M8.5 15A6.5 6.5 0 1 1 15.5 15c-.6.5-.9 1.2-.9 2H9.4c0-.8-.3-1.5-.9-2z"/>'), art: phSvg('<path d="M14 4l6 6-8.5 8.5"/><path d="M11.5 12.5L14 4"/><path d="M11 12c2 .5 3 2 2.6 4-.6 3-4 4.5-9.6 4 1.8-1.2 1.8-2.6 2.2-4.6C6.7 12.9 8.8 11.5 11 12z"/>'),
  portrait: phSvg('<circle cx="12" cy="12" r="9"/><path d="M8.5 14.5a4.5 4.5 0 0 0 7 0M9 9.5v.5M15 9.5v.5"/><path d="M12 10v2.5"/>'), noise: phSvg('<path d="M4 6h.01M8 4h.01M5 11h.01M9 9h.01M4 16h.01M8 14h.01M9 19h.01M13 6h.01M13 12h.01M13 18h.01" stroke-width="2.6"/><path d="M17 4v16"/><path d="M21 4v16"/>'),
  restore: ico('memory'), remove: ico('erase'), expand: phSvg('<path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5"/><path d="M4 4l5 5M20 4l-5 5M4 20l5-5M20 20l-5-5"/>'), size: phSvg('<rect x="3" y="5" width="18" height="14" rx="3"/><path d="M7 9v6M7 12h3M10 9v6M14 9v6h1.3a3 3 0 0 0 0-6z"/>'), ai: ico('wand'),
  photos: ico('instant'), layout: ico('album'), shape: TLI.canvas, ground: phSvg('<rect x="3" y="3" width="18" height="18" rx="3"/><path d="M3 15l5-5 4 4 3-3 6 6"/><path d="M15 8h.01" stroke-width="3"/>'), photo: TLI.crop, frame: phSvg('<rect x="4" y="3" width="16" height="18" rx="1.5"/><rect x="7" y="6" width="10" height="9.5"/>'), dump: ico('grid'), video: ico('studio'),
};
const PH_MQ = matchMedia('(max-width:899px)'), phPhone = () => PH_MQ.matches;
const phSet = (el, html) => { if (el && el._h !== html) { el._h = html; el.innerHTML = html; return true; } return false; };
const PH_ROWS = '.chips,.styles,.vart,.colLayouts,.colpick,.bgpick,.avtst';
let phRO = null;
function phPaint(o) {
  document.body.classList.add('phv'); let el = $('.phx');
  const fresh = !el || el.dataset.key !== o.key;
  if (fresh) {
    main.innerHTML = `<section class="band edit phband"><div class="phx" data-key="${esc(o.key)}"><canvas class="phbk" width="24" height="24" aria-hidden="true"></canvas><div class="phtop"><button class="vedx" ${o.x}>${VEI.x}</button><div class="phtl"></div><strong class="etitle">${esc(o.title)}</strong><div class="phtr"></div>${o.save}</div>
      <div class="stage ${o.cls || ''}" id="stage">${o.stage}<div class="busy" id="busy" hidden>Working…</div></div><div class="phfoot"></div>
      <div class="phrail"><div class="tools" role="tablist" aria-label="Tools"></div><button class="phmore" data-act="phMore" aria-expanded="false">${PHI.more}More</button></div>
      <section class="vsheet phsheet"><div class="vshd"><b></b><span class="phhd"></span><button class="vsok" data-act="phOk" aria-label="Done">${ico('check', 20)}</button></div><div class="vsbd tpanel"></div></section></div></section>`;
    el = $('.phx'); el.addEventListener('scroll', () => { el.scrollTop = el.scrollLeft = 0; }); // focusing a field must not push the whole screen sideways or up
    phRO?.disconnect(); phRO = window.ResizeObserver ? new ResizeObserver(() => phFit()) : null; phRO?.observe($('.stage', el)); if (!phRO) addEventListener('resize', phFit);
  }
  const ph = phPhone(), wasAll = el.classList.contains('all'); el.classList.toggle('shut', !!o.shut); el.classList.toggle('all', wasAll && !!o.shut && !!S.phAll); el.dataset.tool = o.tool || '';
  phSet($('.phtl', el), o.tl || ''); phSet($('.phtr', el), o.tr || ''); phSet($('.phfoot', el), o.foot || '');
  const tb = $('.tools', el), ty = tb.scrollTop, on = k => !(o.shut && ph) && o.tool === k;
  phSet(tb, o.tools.map(([k, l, b]) => `<button role="tab" data-act="tool" data-t="${k}" aria-selected="${o.tool === k}"${on(k) ? ' class="on"' : ''}>${PHI[k] || PHI.more}<span>${l}</span>${b || ''}</button>`).join('')); tb.scrollTop = ty;
  const sh = $('.phsheet', el), bd = $('.tpanel', el), pk = o.tool + ':' + (edS()?.sel ?? -1), same = bd.dataset.k === pk && !fresh, keep = same ? [bd.scrollTop, [...bd.querySelectorAll(PH_ROWS)].map(x => x.scrollLeft)] : null;
  sh.setAttribute('aria-label', o.sheetTitle || ''); phSet($('.vshd b', sh), esc(o.sheetTitle || '')); phSet($('.phhd', sh), o.head || '');
  sh.classList.toggle('still', same && !sh.classList.contains('gone')); sh.classList.toggle('gone', !!o.shut); bd.dataset.k = pk; bd.innerHTML = o.sheet || '';
  bd.scrollLeft = 0; if (keep) { bd.scrollTop = keep[0]; bd.querySelectorAll(PH_ROWS).forEach((x, i) => { if (keep[1][i]) x.scrollLeft = keep[1][i]; }); phShowOn(bd, true); } else { bd.scrollTop = 0; phShowOn(bd); }
  phFit(); return fresh;
}
/* a picked choice that is out of sight in its sideways row is brought into view when the panel opens */
function phShowOn(bd, kept) { bd.querySelectorAll(PH_ROWS).forEach(r => { const on = r.querySelector('[aria-pressed=true]'); if (!on || r.scrollWidth <= r.clientWidth + 4) return; const x = on.offsetLeft - r.offsetLeft - r.scrollLeft; if (!kept || x < 0 || x + on.offsetWidth > r.clientWidth) r.scrollLeft = Math.max(0, on.offsetLeft - r.offsetLeft - (r.clientWidth - on.offsetWidth) / 2); }); }
/* the picture as large as fits, and the canvases exactly as large as the picture, so a finger always lands where it seems to */
function phFit() {
  const st = $('.phx .stage'), cv = $('#ec') || $('#colc'); if (!st || !cv || !cv.width) return; const cs = getComputedStyle(st), W = st.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight), H = st.clientHeight - parseFloat(cs.paddingTop) - parseFloat(cs.paddingBottom); if (W < 20 || H < 20) return;
  const k = Math.min(W / cv.width, H / cv.height), w = Math.floor(cv.width * k) + 'px', h = Math.floor(cv.height * k) + 'px';
  for (const c of [cv, $('#em')]) if (c && (c.style.width !== w || c.style.height !== h)) { c.style.width = w; c.style.height = h; }
}
/* behind the picture: a small, blurred copy of it */
function phBack(src) { const b = $('.phbk'); if (!b || !src?.width) return; const x = b.getContext('2d'); x.drawImage(src, 0, 0, 24, 24); }
A.phMore = (d, el) => { const x = $('.phx'); S.phAll = !x.classList.contains('all'); x.classList.toggle('all', S.phAll); el.setAttribute('aria-expanded', String(S.phAll)); };
// a tap beside the open tool grid closes it
document.addEventListener('pointerdown', e => { const x = $('.phx.all'); if (x && !e.target.closest('.phrail')) { S.phAll = false; x.classList.remove('all'); $('.phmore', x)?.setAttribute('aria-expanded', 'false'); e.preventDefault(); e.stopPropagation(); } }, true);
const phView = () => S.view === 'collage' ? viewCollage() : S.view === 'instant' ? viewInstant() : viewEdit();
/* the tool state of the screen that is open: the photo editor's own, or one like it for the collage and the prints */
const edS = () => S.view === 'collage' ? (S.ced = S.ced || { tool: 'layout', shut: phPhone(), sel: -1, undo: [] }) : S.view === 'instant' ? (S.ied = S.ied || { tool: 'film', shut: phPhone(), sel: -1, undo: [] }) : S.edit;
A.tool = d => { const ed = edS(); if (!ed) return; S.phAll = false; ed.tool = d.t; ed.shut = false; ed.stroke = null; ed.tapMode = false; if (!d.keep) ed.sel = -1; if (S.view === 'collage' && d.t !== 'photo') S.colSel = -1; phView(); };
A.phOk = () => { const ed = edS(); if (!ed) return; ed.shut = phPhone(); ed.stroke = null; ed.tapMode = false; ed.sel = -1; ed.skinView = false; if (S.view === 'edit') ed.tool = 'auto'; phView(); };
PH_MQ.addEventListener?.('change', () => { if ($('.phx') && !phPhone()) { const ed = edS(); if (ed) { ed.shut = false; phView(); } } });
const ovTool = t => t === 'text' || t === 'stickers';
