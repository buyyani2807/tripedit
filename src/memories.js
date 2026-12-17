/* ---------- "On this day": when TripEdit is opened around a trip's anniversary, Home shows a card with a ready-to-make
   throwback reel of that trip ("1 year ago" in its title), made and sent from the WhatsApp card on the Share screen.
   Trips live only on this device, so this is a card in the app rather than a phone notification. ---------- */
const MEMO_AFTER = 4; // days after the trip's last day that the card still shows, for people who don't open the app daily
const memoAll = () => { try { return JSON.parse(localStorage.getItem('tripedit:memo') || '{}'); } catch (e) { return {}; } };
/* hidden ("Not now") or made: not shown again until the next anniversary */
function memoMark(id, y = new Date().getFullYear()) { const o = memoAll(); o[id] = y; try { localStorage.setItem('tripedit:memo', JSON.stringify(o)); } catch (e) { } }
const memoDays = P => [...new Set(P.items.filter(i => i.time && !i.excluded && i.status !== 'error').map(i => i.dayOverride || dayKeyOf(i.time)))].sort();
const memoUTC = (k, addY = 0) => { const [y, m, d] = k.split('-').map(Number); return Date.UTC(y + addY, m - 1, d); };
/* the trip whose anniversary is today (or a few days ago), newest first; null if none */
function memoFind(list, now = new Date()) {
  const seen = memoAll(), today = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()), found = [];
  for (const P of list) {
    if (P.kind === 'photos' || !P.highlights || !P.items?.length || seen[P.id] === now.getFullYear()) continue;
    const days = memoDays(P); if (!days.length) continue;
    const y0 = +days[0].slice(0, 4), n = (days.length > 40 ? days.slice(0, 40) : days);
    // a trip over New Year can have its anniversary start last calendar year
    for (const years of [now.getFullYear() - y0, now.getFullYear() - y0 - 1]) {
      if (years < 1) continue;
      const a = memoUTC(n[0], years), b = memoUTC(n[n.length - 1], years) + MEMO_AFTER * 864e5;
      if (today < a || today > b) continue;
      found.push({ P, years, today: n.some(k => memoUTC(k, years) === today), start: a }); break;
    }
  }
  return found.sort((x, y) => y.start - x.start || x.years - y.years)[0] || null;
}
function memoHTML(list) {
  S.throwback = null; const m = memoFind(list); S.memo = m; if (!m) return '';
  const { P, years } = m, nPh = P.items.filter(i => i.type === 'photo').length, nV = P.items.filter(i => i.type === 'video').length;
  const when = m.today ? `${yearsAgo(years)} today` : `${yearsAgo(years)} this week`;
  return `<section class="band memo-band"><div class="wrap"><div class="memo" id="memoCard">
    <div class="memo-img"><img id="memoImg" alt=""><span class="memo-yr">${yearsAgo(years)}</span></div>
    <div class="memo-txt"><p class="kicker"><i></i>${ico('memory', 14)} On this day</p>
      <h2>${esc(when)}: ${esc(P.title)}</h2>
      <p class="small muted">${plural(nPh, 'photo')}${nV ? ' · ' + plural(nV, 'video') : ''}${tripRangeOf(P)}. Relive it with a throwback reel, ready to send to the family on WhatsApp.</p>
      <div class="row"><button class="btn primary" data-act="memoGo" data-id="${P.id}">${ico('studio', 18)} Make the throwback reel</button><button class="btn ghost sm" data-act="memoHide" data-id="${P.id}">Not now</button></div>
    </div></div></div></section>`;
}
const tripRangeOf = P => { const d = memoDays(P); if (!d.length) return ''; const f = k => new Date(memoUTC(k)).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }); return ' · ' + (d.length > 1 ? `${f(d[0])} – ${f(d[d.length - 1])}` : f(d[0])); };
/* the cover photo on the card, from this device's saved thumbnails (the edited one if there is one) */
async function memoPaint() {
  const m = S.memo, img = $('#memoImg'); if (!m || !img) return;
  const P = m.P, id = P.coverId || P.albumOrder?.find(x => P.items.some(i => i.id === x && i.type === 'photo')) || P.items.find(i => i.type === 'photo' && !i.excluded)?.id || P.items[0].id;
  try {
    const b = await DB.get('thumbs', `${P.id}:${id}:e`) || await DB.get('thumbs', `${P.id}:${id}`); if (!b || $('#memoImg') !== img) return;
    const u = URL.createObjectURL(b); img.onload = () => URL.revokeObjectURL(u); img.src = u;
  } catch (e) { }
}
A.memoHide = d => { memoMark(d.id); const c = $('#memoCard')?.closest('.memo-band'); if (c) c.remove(); toast('Hidden until next year'); };
A.memoGo = async d => {
  const m = S.memo; if (!m || m.P.id !== d.id) return;
  await openProject(d.id, 'share'); const P = S.project; if (!P || P.id !== d.id) return;
  if (!P.reel?.segs?.length) { remakeReel(P); saveProject(); }
  S.throwback = { id: P.id, years: m.years, today: m.today };
  go('share'); $('#waCard')?.scrollIntoView({ block: 'start' });
  A.waMake();
};
Object.assign(window.TripEdit, { DB, waText, memoFind }); // handy for testing
