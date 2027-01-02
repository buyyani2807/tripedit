/* ---------- Discard and start over (Dec 19) ----------
   Every screen where you make or edit something has a red "Discard" pill near the top, like InShot's.
   The first tap opens it into "Discard all? ✓ ✕" (so a stray tap can't throw work away); ✓ drops everything done on that
   screen and goes back to where you start something new. Each kind says what is dropped and where you land.
   Files in the phone's photo library are never touched: only TripEdit's own copies, edits and outputs go. */
const DSC = {
  // Edit photo: every edit (incl. AI) on this photo is dropped. A one-photo "Edit photos" project goes completely (back to Home).
  photo: {
    ask: () => dscLonePhoto() ? 'Discard this photo and all its edits?' : 'Discard every edit on this photo?',
    note: () => dscLonePhoto() ? 'You go back to Home to start something new. The photo in your library stays as it is.' : 'The photo goes back to the original. You go back to the other photos.',
    async run() {
      const P = S.project, it = itemById(S.edit?.id); if (!P || !it) return;
      if (dscLonePhoto()) { S.edit = null; S.editBack = null; return dscDropProject(P, 'Photo discarded. Start something new.'); }
      if (it.aiLayer) { await DB.del('blobs', P.id + ':' + it.id + ':ai').catch(() => { }); await DB.del('blobs', P.id + ':' + it.id + ':prestyle').catch(() => { }); }
      it.aiLayer = false; delete it.aiOp; delete it.preStyle; delete it.preLayerEdit;
      if (it.edit?.bg?.mask && typeof dropMask === 'function') await dropMask(it).catch(() => { });
      it.edit = defEdit(); S.edit.undo = []; S.edit.base = null; S.edit.sel = -1; S.edit.stroke = null;
      await A.editDone(); toast('Edits discarded. The photo is back to the original.');
    },
  },
  // the Photo editor's grid of photos: the whole set goes
  photos: {
    ask: () => `Discard “${S.project?.title || 'these photos'}”?`,
    note: () => `Its ${plural(S.project?.items.length || 0, 'photo')} and every edit are removed from TripEdit, and you go back to Home. Photos in your library aren’t touched.`,
    run: () => dscDropProject(S.project, 'Discarded. Start something new.'),
  },
  // Collage: a collage of its own goes completely; a trip's collage is reset and the trip stays
  collage: {
    ask: () => 'Discard this collage?',
    note: () => S.project?.kind === 'photos' ? 'The layout, borders, title and photos picked for it are removed, and you go back to Home. Photos in your library aren’t touched.' : 'The collage’s layout, borders and title are cleared. Your trip and its album stay.',
    async run() {
      const P = S.project; if (!P) return; S.colSel = -1;
      if (P.kind === 'photos') return dscDropProject(P, 'Collage discarded. Start something new.');
      delete P.collage; saveProject(); go('share'); toast('Collage discarded');
    },
  },
  // Trip, Outing and Event projects (Upload, Best shots, Review, Share): the whole project goes
  trip: {
    empty: () => !S.project?.items.length,
    ask: () => `Discard this ${dscKindName()}?`,
    note: () => { const P = S.project; return `“${P?.title || 'Untitled'}”, its ${plural(P?.items.length || 0, 'imported file')}, the album, reel and every edit are removed from TripEdit, and you go back to Home. Files in your photo library aren’t touched.`; },
    run: () => dscDropProject(S.project, `${dscKindName()[0].toUpperCase() + dscKindName().slice(1)} discarded. Start something new.`),
  },
  // Print: the book / calendar settings start again from scratch; the trip stays
  print: {
    ask: () => 'Discard this photo book or calendar?',
    note: () => 'Its size, style, pages, title and photo choices are reset. Your trip and its album stay.',
    run() { const P = S.project; if (!P) return go('home'); delete P.print; saveProject(); refresh(); scrollTo(0, 0); toast('Started over with a fresh book'); },
  },
  // Reel Studio: clips, reel, captions and every tweak go; the studio is empty, ready for new clips
  studio: {
    busy: () => V.busy, empty: () => !V.clips.length && !V.plan,
    ask: () => 'Discard this reel and its clips?',
    note: () => V.clips.some(c => c.cam) ? 'The reel, its cuts and the takes you recorded in TripEdit are removed. Save a take to your phone first if you want to keep it.' : 'The clips, the reel, captions, text, stickers and cuts are removed from the studio so you can start a new one. Videos in your library aren’t touched.',
    run() { const own = V.clips.map(c => c.cam); vdForget(); camUsed(own); A.vClear(); scrollTo(0, 0); toast('Discarded. Add clips for a new reel.'); },
  },
  // Instant photos: the picked photos, prints, photo dump and video go; the look starts from the defaults again
  instant: {
    busy: () => INS.busy, empty: () => !INS.photos.length,
    ask: () => 'Discard these instant prints?',
    note: () => 'The photos you picked, their captions, the photo dump and the developing video are cleared so you can start again.',
    run() {
      INS.photos.forEach(p => freeCanvas(p.img)); INS.photos = [];
      if (INS.dump) { URL.revokeObjectURL(INS.dump.url); INS.dump = null; } if (INS.film) { URL.revokeObjectURL(INS.film.url); INS.film = null; }
      Object.assign(INS, { fmt: 'square', frame: 'white', look: 'classic', caps: true, bg: 'wood', shape: '4:5' });
      viewInstant(); scrollTo(0, 0); toast('Discarded. Pick photos to start again.');
    },
  },
  // AI avatars / AI video: the form is cleared; pictures and clips already made (credits spent) stay in their list
  avatar: {
    busy: () => AVT.busy, empty: () => !AVT.photos.length && !AVT.place && AVT.style === 'cartoon' && AVT.shape === 'portrait',
    ask: () => 'Discard what you’ve set up here?',
    note: () => 'The photos you picked, the style and the place are cleared. Avatars you already made stay below.',
    run() { Object.assign(AVT, { photos: [], style: 'cartoon', shape: 'portrait', place: '' }); viewAvatar(); scrollTo(0, 0); toast('Cleared. Start a new avatar.'); },
  },
  aivideo: {
    busy: () => AIV.busy, empty: () => !AIV.img && !AIV.prompt && !($('#aivPrompt')?.value || '').trim(),
    ask: () => 'Discard what you’ve set up here?',
    note: () => 'The photo and the words you typed are cleared. Clips you already made stay below.',
    run() { Object.assign(AIV, { img: null, imgThumb: '', ratio: '9:16', prompt: '' }); viewAiVideo(); scrollTo(0, 0); toast('Cleared. Start a new clip.'); },
  },
};
const dscLonePhoto = () => { const P = S.project; return !!P && P.kind === 'photos' && !P.collage && P.items.length <= 1 && S.editBack !== 'collage'; };
const dscKindName = () => S.project?.event ? 'event' : S.project?.outing ? 'outing' : 'trip';
async function dscDropProject(P, msg) {
  if (!P) return go('home');
  await dropProject(P.id);
  if (S.project?.id === P.id) { S.project = null; S.files.clear(); S.out = { reel: null, photos: null }; }
  go('home'); toast(msg, 3200);
}
/* the red pill; `k` is a key of DSC */
const dscBtn = k => `<span class="dsc" data-k="${k}"><button type="button" class="btn sm dscb" data-act="dscAsk" data-k="${k}" aria-label="Discard and start over">${ico('trash', 16)}<span>Discard</span></button></span>`;
const dscBar = k => `<div class="dscbar">${dscBtn(k)}</div>`;
function dscClose() { for (const w of $$('.dsc.on')) { w.classList.remove('on'); w.querySelector('.dscq')?.remove(); w.querySelector('.dscb').setAttribute('aria-expanded', 'false'); } }
A.dscAsk = (d, el) => {
  const k = d.k, h = DSC[k], w = el.closest('.dsc'); if (!h || !w) return;
  if (w.classList.contains('on')) return dscClose();
  dscClose();
  if (h.busy?.()) return toast('Wait a moment, it’s still working on this.');
  if (h.empty?.()) return toast('Nothing to discard yet.');
  w.classList.add('on'); el.setAttribute('aria-expanded', 'true');
  w.insertAdjacentHTML('beforeend', `<span class="dscq" role="group" aria-label="${esc(h.ask())}"><span class="dsct"><b>${esc(h.ask())}</b><small>${esc(h.note())}</small></span>
    <button type="button" class="dscy" data-act="dscYes" data-k="${k}" aria-label="Yes, discard">${ico('check', 20)}</button><button type="button" class="dscn" data-act="dscNo" aria-label="Keep it">✕</button></span>`);
  // the question floats under the pill, kept inside the screen (the pill can sit anywhere in a row)
  const q = w.querySelector('.dscq'), r = el.getBoundingClientRect(), qw = q.offsetWidth, vw = document.documentElement.clientWidth;
  dscY = scrollY; q.style.top = Math.round(r.bottom + 8) + 'px'; q.style.left = Math.round(Math.max(12, Math.min(r.left, vw - qw - 12))) + 'px';
};
A.dscNo = () => dscClose();
A.dscYes = async d => { const h = DSC[d.k]; dscClose(); if (!h) return; try { await h.run(); } catch (e) { console.warn(e); toast('Couldn’t discard. Try again.'); } };
// a tap anywhere else closes the open question
document.addEventListener('click', e => { if (!e.target.closest('.dsc')) dscClose(); }, true);
// the question floats in place, so it closes once the page really scrolls away from the pill
let dscY = 0; addEventListener('scroll', () => { if ($('.dsc.on') && Math.abs(scrollY - dscY) > 40) dscClose(); }, { passive: true });
