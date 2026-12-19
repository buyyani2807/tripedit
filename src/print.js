/* ---------- Print: photo book and wall calendar from a trip's album (/#print) ----------
   Laid out on the phone from the curated album (albumSections), previewed with thumbnails, then exported as a
   print-ready PDF: every page drawn at 300 DPI with 3 mm bleed on all sides (TrimBox/BleedBox set), one JPEG per page.
   The same drawing code makes the preview and the PDF, so what you see is what prints.
   Ordering a printed copy (Gelato) comes once payments are live; until then the PDF works at any photo lab. */
const PR_DPI = 300, PR_BLEED = 3, PR_MIN_DPI = 150;
// trim sizes in mm. Book sizes match Gelato hardcover photo books (functions/_lib/print.js).
const PR_SIZES = {
  sq: { n: 'Square', d: '20 × 20 cm', w: 200, h: 200 },
  pt: { n: 'Portrait', d: '21 × 28 cm', w: 210, h: 280 },
  al: { n: 'Big album', d: '30 × 30 cm', w: 300, h: 300 }, // events: the size studio wedding albums come in (PDF for a lab; not a Gelato book)
  cal: { n: 'Wall calendar', d: 'A4, 21 × 29.7 cm', w: 210, h: 297 },
};
const PR_PAGES = [24, 32, 40, 48, 60];
const prPages = P => P?.event ? [...PR_PAGES, 80, 100] : PR_PAGES; // an event album holds up to 300 photos
const PR_MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
// fixed-date national holidays, marked on the calendar (festivals move each year, so they're left off)
const PR_HOLIDAYS = { '01-26': 'Republic Day', '08-15': 'Independence Day', '10-02': 'Gandhi Jayanti', '12-25': 'Christmas' };
Object.assign(ICON, { book: '<path d="M4 5a2 2 0 0 1 2-2h13v16H6a2 2 0 0 0-2 2z"/><path d="M4 21V5M8 7h7"/>' });

function printState(P) {
  const now = new Date(), nextYear = now.getMonth() >= 9 ? now.getFullYear() + 1 : now.getFullYear();
  P.print ||= {};
  const p = P.print;
  p.kind ||= 'book'; p.size ||= P.event ? 'al' : 'sq'; p.style ||= P.event ? 'wed' : 'classic'; p.pages ||= 0; p.seed ??= 0; p.year ||= nextYear; p.month ??= 0; p.week ??= 0;
  p.title ??= P.title || 'Our trip'; p.sub ??= printDates(P);
  return p;
}
function printDates(P) {
  const days = P._days || []; if (!days.length) return '';
  const d = k => { const [y, m, dd] = k.slice(0, 10).split('-').map(Number); return new Date(Date.UTC(y, m - 1, dd)); };
  const a = d(days[0].key), b = d(days[days.length - 1].key), o = { month: 'short', day: 'numeric', timeZone: 'UTC' };
  return days.length === 1 ? a.toLocaleDateString(undefined, { ...o, year: 'numeric' }) : `${a.toLocaleDateString(undefined, o)} – ${b.toLocaleDateString(undefined, { ...o, year: 'numeric' })}`;
}
// the album's photos, or with "more" also the good photos that only missed the album because a day had stronger ones
// (not blurry, dark, duplicates or ones the person skipped)
const printMore = i => i.type === 'photo' && !i._pick && /already has stronger/.test(i._skip || '');
function printPhotos(P) {
  const more = printState(P).more;
  return albumSections(P).map(s => {
    let items = s.items.filter(i => i.type === 'photo');
    if (more) { const extra = (P._dayOf?.get(s.day.key)?.items || []).filter(printMore); items = [...items, ...extra].sort((a, b) => a.time - b.time); }
    return { day: s.day, items };
  }).filter(s => s.items.length);
}

/* ---------- book plan: cover, photo pages grouped by day, closing page ---------- */
// smallest page count that holds the album at no more than ~3 photos a page (most books look best at 2–3)
function printAutoPages(n, days, list = PR_PAGES) { return list.find(p => n <= 3 * (p - 1) && n + days >= p - 1) || list.find(p => n <= 4 * (p - 1)) || list[list.length - 1]; }
function printPageOk(n, days, pages) { return n <= 4 * (pages - 1) && n + days >= pages - 1; }
// the wedding style gives every chapter its own opening page, so those pages count like photos when sizing the book
const prChapPages = (P, secs) => printState(P).style === 'wed' && secs.length > 1 ? secs.length : 0;
function planBook(P) {
  const pr = printState(P), secs = printPhotos(P), N = secs.reduce((s, x) => s + x.items.length, 0);
  if (!N) return { pages: [], n: 0, need: 0 };
  const cp = prChapPages(P, secs), pages = pr.pages && prPages(P).includes(pr.pages) && printPageOk(N + cp, secs.length, pr.pages) ? pr.pages : printAutoPages(N + cp, secs.length, prPages(P));
  let free = pages - 1; // the last page closes the book
  const minPh = secs.reduce((a, s) => a + Math.ceil(s.items.length / 4), 0);
  // too few photos: some days get a title page. The wedding style opens every chapter with one, when the photos still fit
  const openers = cp && free - cp >= minPh ? cp : Math.max(0, Math.min(secs.length, free - N)); free -= openers;
  // pages per day: in proportion to its photos, each between ceil(n/4) and n
  const want = secs.map(s => s.items.length / N * free), lo = secs.map(s => Math.ceil(s.items.length / 4)), hi = secs.map(s => s.items.length);
  const per = want.map((w, i) => clamp(Math.round(w), lo[i], hi[i]));
  for (let guard = 0, sum = per.reduce((a, b) => a + b, 0); sum !== free && guard < 500; guard++) {
    const up = sum < free; let best = -1, bd = Infinity;
    per.forEach((p, i) => { if (up ? p < hi[i] : p > lo[i]) { const d = up ? p - want[i] : want[i] - p; if (d < bd) { bd = d; best = i; } } });
    if (best < 0) break; per[best] += up ? 1 : -1; sum += up ? 1 : -1;
  }
  const rnd = mulberry32(pr.seed * 7919 + 101), out = [{ t: 'cover', ids: [P._cover && itemById(P._cover)?.type === 'photo' ? P._cover : secs[0].items[0].id] }];
  secs.forEach((s, si) => {
    if (si < openers) out.push({ t: 'day', day: s.day.key, ids: [] });
    const n = s.items.length, p = per[si], counts = Array.from({ length: p }, (_, i) => Math.floor(n / p) + (i < n % p ? 1 : 0));
    // variety: move photos between pages (2+2 → 1+3), more with each shuffle
    for (let k = 0; k < p * (pr.seed ? 2 : 1); k++) { const a = Math.floor(rnd() * p), b = Math.floor(rnd() * p); if (a !== b && counts[a] > 1 && counts[b] < 4 && rnd() < 0.5) { counts[a]--; counts[b]++; } }
    // the best photo of the day gets a page of its own when there's a single-photo page
    let ids = s.items.map(i => i.id), at = 0; const one = counts.indexOf(1);
    if (one >= 0) { const best = s.items.slice().sort((a, b) => (b._q || 0) - (a._q || 0))[0].id, pos = counts.slice(0, one).reduce((a, b) => a + b, 0); ids = ids.filter(x => x !== best); ids.splice(pos, 0, best); }
    counts.forEach((c, i) => { out.push({ t: 'photos', day: i === 0 ? s.day.key : null, ids: ids.slice(at, at + c), v: Math.floor(rnd() * 2) }); at += c; });
  });
  out.push({ t: 'end', ids: [] });
  return { pages: out, n: N, size: pages, need: Math.max(0, Math.min(...PR_PAGES) - 1 - secs.length - N) };
}
/* calendar: a cover and 12 months; one photo a month, the best wide ones spread over the trip, in trip order */
function planCalendar(P) {
  const pr = printState(P), all = printPhotos(P).flatMap(s => s.items);
  if (!all.length) return { pages: [], n: 0 };
  const wide = it => (it.w && it.h ? it.w / it.h : 1.3) >= 1.1;
  const ranked = all.slice().sort((a, b) => (b._q || 0) + (wide(b) ? 0.15 : 0) - (a._q || 0) - (wide(a) ? 0.15 : 0));
  const rnd = mulberry32(pr.seed * 104729 + 7); if (pr.seed) for (let i = ranked.length - 1; i > 0; i--) { if (rnd() < 0.35) { const j = Math.floor(rnd() * (i + 1)); [ranked[i], ranked[j]] = [ranked[j], ranked[i]]; } }
  const cover = P._cover && all.some(i => i.id === P._cover) ? P._cover : ranked[0].id;
  let pick = ranked.filter(i => i.id !== cover).slice(0, 12); if (!pick.length) pick = [itemById(cover)];
  pick.sort((a, b) => a.time - b.time);
  const months = Array.from({ length: 12 }, (_, i) => pick[i % pick.length].id);
  return { pages: [{ t: 'calcover', ids: [cover] }, ...months.map((id, i) => ({ t: 'month', m: (pr.month + i) % 12, y: pr.year + Math.floor((pr.month + i) / 12), ids: [id] }))], n: all.length, size: 13 };
}
const printPlan = P => printState(P).kind === 'cal' ? planCalendar(P) : planBook(P);
const printSize = P => { const pr = printState(P); return PR_SIZES[pr.kind === 'cal' ? 'cal' : pr.size]; };

/* ---------- page drawing (mm coordinates; the canvas includes the bleed) ---------- */
// photo slots for a page of n photos inside the margins; v flips the layout for variety; wide = most photos are landscape
function printSlots(n, x, y, w, h, g, v, wide) {
  if (n === 1) return [[x, y, w, h]];
  if (n === 2) return wide ? [[x, y, w, (h - g) / 2], [x, y + (h + g) / 2, w, (h - g) / 2]] : [[x, y, (w - g) / 2, h], [x + (w + g) / 2, y, (w - g) / 2, h]];
  if (n === 3) {
    if (wide) { const a = (h - g) * 0.58, b = h - g - a; return v ? [[x, y + b + g, w, a], [x, y, (w - g) / 2, b], [x + (w + g) / 2, y, (w - g) / 2, b]] : [[x, y, w, a], [x, y + a + g, (w - g) / 2, b], [x + (w + g) / 2, y + a + g, (w - g) / 2, b]]; }
    const a = (w - g) * 0.58, b = w - g - a; return v ? [[x + b + g, y, a, h], [x, y, b, (h - g) / 2], [x, y + (h + g) / 2, b, (h - g) / 2]] : [[x, y, a, h], [x + a + g, y, b, (h - g) / 2], [x + a + g, y + (h + g) / 2, b, (h - g) / 2]];
  }
  const cw = (w - g) / 2, ch = (h - g) / 2; return [[x, y, cw, ch], [x + cw + g, y, cw, ch], [x, y + ch + g, cw, ch], [x + cw + g, y + ch + g, cw, ch]];
}
// where each photo goes on a page, in trim mm (0,0 = top-left of the trimmed page); full-bleed slots run into the bleed
function printBoxes(P, pg, size) {
  const W = size.w, H = size.h, B = PR_BLEED, m = Math.round(Math.min(W, H) * 0.06), g = 4;
  if (pg.t === 'cover' || pg.t === 'calcover') return [[-B, -B, W + 2 * B, H + 2 * B]];
  if (pg.t === 'month') return [[-B, -B, W + 2 * B, H * 0.56 + B]];
  if (pg.t !== 'photos') return [];
  if (pg.ids.length === 1 && pg.v) return [[-B, -B, W + 2 * B, H + 2 * B]]; // a full-bleed single
  const top = pg.day ? m + 9 : m, its = pg.ids.map(itemById), wide = its.filter(i => i && i.w > i.h).length * 2 > its.length;
  return printSlots(pg.ids.length, m, top, W - 2 * m, H - top - m, g, pg.v, wide);
}
// draws one page. px = pixels per mm. img(id) gives a drawable (thumbnail for the preview, the edited full photo for the PDF)
function drawPrintPage(c, P, pg, size, px, img) {
  const x = c.getContext('2d'), B = PR_BLEED, W = size.w, H = size.h, pr = printState(P), mm = v => v * px, o = v => (v + B) * px;
  // wedding album style: ivory paper, warm brown type and gold accents (classic: white, ink and coral)
  const wed = pr.style === 'wed' && pr.kind !== 'cal', INK = wed ? '#3b2a1a' : '#1b1e2b', MUT = wed ? '#8a6d3b' : '#6b7080', ACC = wed ? '#b8893b' : '#ff6b5a';
  x.fillStyle = wed ? '#fbf6ec' : '#fff'; x.fillRect(0, 0, c.width, c.height); x.textBaseline = 'alphabetic';
  const boxes = printBoxes(P, pg, size), low = [];
  pg.ids.forEach((id, i) => {
    const b = boxes[i], it = itemById(id), s = img(id); if (!b || !it) return;
    const sw = srcW(s), sh = srcH(s), r = cropRect(sw, sh, b[2] / b[3], { fx: it.m?.fx ?? 0.5, fy: it.m?.fy ?? 0.5 });
    x.drawImage(s, r.x, r.y, r.w, r.h, o(b[0]), o(b[1]), mm(b[2]), mm(b[3]));
    const dpi = it.w ? Math.min(r.w / sw * it.w / (b[2] / 25.4), r.h / sh * it.h / (b[3] / 25.4)) : 300; if (dpi < PR_MIN_DPI) low.push(id);
  });
  const font = (wt, s, f = FONT_DISPLAY) => { x.font = `${wt} ${Math.round(mm(s))}px ${f}`; };
  const fit = (t, maxW, wt, s) => { font(wt, s); while (s > 3 && x.measureText(t).width > mm(maxW)) { s *= 0.92; font(wt, s); } return s; };
  if (pg.t === 'cover' || pg.t === 'calcover') {
    const gr = x.createLinearGradient(0, o(H * 0.55), 0, o(H)); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(0,0,0,.62)'); x.fillStyle = gr; x.fillRect(0, o(H * 0.55), c.width, c.height);
    const m = W * 0.08; x.fillStyle = '#fff';
    if (pg.t === 'calcover') { fit(String(pr.year), W - 2 * m, 800, H * 0.13); x.fillText(String(pr.year), o(m), o(H - m - H * 0.06)); fit(pr.title, W - 2 * m, 700, H * 0.035); x.fillText(pr.title, o(m), o(H - m)); }
    else { fit(pr.title, W - 2 * m, 800, H * 0.075); x.fillText(pr.title, o(m), o(H - m - (pr.sub ? H * 0.05 : 0))); if (pr.sub) { fit(pr.sub, W - 2 * m, 600, H * 0.032); x.globalAlpha = 0.9; x.fillText(pr.sub, o(m), o(H - m)); x.globalAlpha = 1; } }
  }
  const dayTitle = k => { const d = P._dayOf?.get(k), place = d ? destLine(P, d) : ''; return { a: dayLabel(P, k), b: P.event?.story?.ch?.[k] || [fmtDay(k), place].filter(Boolean).join(' · ') }; };
  if (pg.t === 'photos' && pg.day) {
    const t = dayTitle(pg.day), m = Math.round(Math.min(W, H) * 0.06);
    if (pg.ids.length === 1 && pg.v) { // on a full-bleed photo: a soft label
      font(700, 4.6); const w1 = x.measureText(t.a).width; font(500, 3.2); const w2 = x.measureText(t.b).width;
      x.fillStyle = 'rgba(0,0,0,.45)'; x.fillRect(o(m - 3), o(H - m - 13), Math.max(w1, w2) + mm(6), mm(16));
      x.fillStyle = '#fff'; font(700, 4.6); x.fillText(t.a, o(m), o(H - m - 6.5)); font(500, 3.2); x.fillText(t.b, o(m), o(H - m - 1.5));
    } else { x.fillStyle = INK; font(700, 4.6); x.fillText(t.a, o(m), o(m + 4.6)); const aw = x.measureText(t.a).width; x.fillStyle = MUT; font(500, 3.2); x.fillText(t.b, o(m) + aw + mm(3), o(m + 4.6)); }
  }
  if (pg.t === 'day' && wed) { // a chapter page: "Chapter 2", the ceremony's name, its date, between two gold rules
    const t = dayTitle(pg.day), n = (P._days || []).findIndex(d => d.key === pg.day) + 1, cx = o(W / 2); x.textAlign = 'center';
    x.fillStyle = ACC; font(600, H * 0.022, FONT_UI); x.fillText(`CHAPTER ${n}`, cx, o(H * 0.4));
    x.fillRect(o(W / 2 - 30), o(H * 0.43), mm(22), mm(0.5)); x.fillRect(o(W / 2 + 8), o(H * 0.43), mm(22), mm(0.5));
    x.save(); x.translate(cx, o(H * 0.43) + mm(0.25)); x.rotate(Math.PI / 4); x.fillRect(-mm(1.4), -mm(1.4), mm(2.8), mm(2.8)); x.restore();
    x.fillStyle = INK; fit(t.a, W * 0.76, 700, H * 0.08); x.fillText(t.a, cx, o(H * 0.43 + H * 0.1));
    x.fillStyle = MUT; fit(t.b, W * 0.76, 500, H * 0.028); x.fillText(t.b, cx, o(H * 0.43 + H * 0.155)); x.textAlign = 'left';
  } else if (pg.t === 'day') {
    const t = dayTitle(pg.day), m = W * 0.12; x.fillStyle = '#ff6b5a'; x.fillRect(o(m), o(H * 0.42), mm(16), mm(1.6));
    x.fillStyle = '#1b1e2b'; fit(t.a, W - 2 * m, 800, H * 0.07); x.fillText(t.a, o(m), o(H * 0.42 + H * 0.09)); x.fillStyle = '#6b7080'; fit(t.b, W - 2 * m, 500, H * 0.03); x.fillText(t.b, o(m), o(H * 0.42 + H * 0.15));
  }
  if (pg.t === 'end' && wed) {
    x.textAlign = 'center'; x.fillStyle = ACC; font(600, H * 0.022, FONT_UI); x.fillText('WITH LOVE', o(W / 2), o(H * 0.42));
    x.fillStyle = INK; fit(pr.title, W * 0.7, 700, H * 0.045); x.fillText(pr.title, o(W / 2), o(H * 0.42 + H * 0.07));
    const endLine = P.event?.story?.end || pr.sub || ''; // the AI's closing line, when written
    x.fillStyle = MUT; fit(endLine || ' ', W * 0.7, 500, H * 0.025); x.fillText(endLine, o(W / 2), o(H * 0.42 + H * 0.12));
    font(500, 2.6); x.fillText('Made with TripEdit · mytripedit.com', o(W / 2), o(H - 12)); x.textAlign = 'left';
  } else if (pg.t === 'end') {
    x.fillStyle = '#1b1e2b'; x.textAlign = 'center'; fit(pr.title, W * 0.7, 700, H * 0.04); x.fillText(pr.title, o(W / 2), o(H * 0.47));
    x.fillStyle = '#6b7080'; fit(pr.sub || ' ', W * 0.7, 500, H * 0.025); x.fillText(pr.sub || '', o(W / 2), o(H * 0.47 + H * 0.05));
    font(500, 2.6); x.fillText('Made with TripEdit · mytripedit.com', o(W / 2), o(H - 12)); x.textAlign = 'left';
  }
  if (pg.t === 'month') drawMonth(x, P, pg, size, mm, o);
  return low;
}
function drawMonth(x, P, pg, size, mm, o) {
  const pr = printState(P), W = size.w, H = size.h, m = 14, top = H * 0.56 + 8, ws = pr.week; // ws 0 = weeks start Sunday
  const trip = new Set((P._days || []).map(d => d.key.slice(5, 10))); // trip days come back every year
  x.fillStyle = '#1b1e2b'; x.font = `800 ${Math.round(mm(11))}px ${FONT_DISPLAY}`; x.fillText(PR_MONTHS[pg.m], o(m), o(top + 9));
  const mw = x.measureText(PR_MONTHS[pg.m]).width; x.fillStyle = '#ff6b5a'; x.font = `600 ${Math.round(mm(6))}px ${FONT_DISPLAY}`; x.fillText(String(pg.y), o(m) + mw + mm(4), o(top + 9));
  const names = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'], cw = (W - 2 * m) / 7, gy = top + 18, first = (new Date(Date.UTC(pg.y, pg.m, 1)).getUTCDay() - ws + 7) % 7, n = new Date(Date.UTC(pg.y, pg.m + 1, 0)).getUTCDate();
  const rows = Math.ceil((first + n) / 7), rh = (H - gy - 18) / rows;
  x.font = `700 ${Math.round(mm(3.2))}px ${FONT_UI}`;
  for (let i = 0; i < 7; i++) { const wd = (i + ws) % 7; x.fillStyle = wd === 0 ? '#e0533f' : '#6b7080'; x.fillText(names[wd].toUpperCase(), o(m + i * cw + 2), o(gy)); }
  x.strokeStyle = '#d9dce4'; x.lineWidth = Math.max(1, mm(0.25));
  const notes = [];
  for (let d = 1; d <= n; d++) {
    const k = first + d - 1, cx = m + (k % 7) * cw, cy = gy + 3 + Math.floor(k / 7) * rh, wd = (k + ws) % 7, md = `${String(pg.m + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    x.beginPath(); x.moveTo(o(cx), o(cy)); x.lineTo(o(cx + cw - 1.5), o(cy)); x.stroke();
    if (trip.has(md)) { x.fillStyle = '#e6f6f4'; x.fillRect(o(cx), o(cy) + 1, mm(cw - 1.5), mm(rh - 1.5)); }
    x.fillStyle = wd === 0 || PR_HOLIDAYS[md] ? '#e0533f' : '#1b1e2b'; x.font = `700 ${Math.round(mm(4.6))}px ${FONT_DISPLAY}`; x.fillText(String(d), o(cx + 2), o(cy + 6.2));
    const tag = PR_HOLIDAYS[md] || (trip.has(md) ? 'Trip day' : ''); if (tag) { x.fillStyle = trip.has(md) && !PR_HOLIDAYS[md] ? '#11897c' : '#e0533f'; x.font = `600 ${Math.round(mm(2.1))}px ${FONT_UI}`; let t = tag; while (t.length > 3 && x.measureText(t).width > mm(cw - 4)) t = t.slice(0, -2) + '…'; x.fillText(t, o(cx + 2), o(cy + rh - 3)); }
    if (trip.has(md)) notes.push(d);
  }
  x.fillStyle = '#6b7080'; x.font = `500 ${Math.round(mm(2.8))}px ${FONT_UI}`;
  x.fillText(notes.length ? `Shaded: the days of ${pr.title}` : pr.title, o(m), o(H - 9));
}

/* ---------- PDF: one full-page JPEG per page, MediaBox = page + bleed, TrimBox = finished size ---------- */
function pdfFromJpegs(pages) {
  const enc = new TextEncoder(), parts = [], offs = []; let len = 0;
  const put = p => { const b = typeof p === 'string' ? enc.encode(p) : p; parts.push(b); len += b.length; };
  const obj = (n, body) => { offs[n] = len; put(`${n} 0 obj\n`); body.forEach(put); put('\nendobj\n'); };
  const f = v => (Math.round(v * 100) / 100).toString();
  put('%PDF-1.4\n'); put(new Uint8Array([0x25, 0xE2, 0xE3, 0xCF, 0xD3, 0x0A])); // binary marker line
  const n = pages.length, kids = pages.map((_, i) => `${3 + i * 3} 0 R`).join(' ');
  obj(1, ['<< /Type /Catalog /Pages 2 0 R >>']);
  obj(2, [`<< /Type /Pages /Count ${n} /Kids [${kids}] >>`]);
  pages.forEach((p, i) => {
    const pn = 3 + i * 3, W = p.w + 2 * p.bleed, H = p.h + 2 * p.bleed, cs = `q ${f(W)} 0 0 ${f(H)} 0 0 cm /Im0 Do Q`;
    obj(pn, [`<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f(W)} ${f(H)}] /BleedBox [0 0 ${f(W)} ${f(H)}] /TrimBox [${f(p.bleed)} ${f(p.bleed)} ${f(W - p.bleed)} ${f(H - p.bleed)}] /Resources << /XObject << /Im0 ${pn + 2} 0 R >> >> /Contents ${pn + 1} 0 R >>`]);
    obj(pn + 1, [`<< /Length ${cs.length} >>\nstream\n${cs}\nendstream`]);
    obj(pn + 2, [`<< /Type /XObject /Subtype /Image /Width ${p.px} /Height ${p.py} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${p.jpeg.length} >>\nstream\n`, p.jpeg, '\nendstream']);
  });
  const xref = len, total = 3 + n * 3;
  put(`xref\n0 ${total}\n0000000000 65535 f \n${Array.from({ length: total - 1 }, (_, i) => String(offs[i + 1]).padStart(10, '0') + ' 00000 n \n').join('')}`);
  put(`trailer\n<< /Size ${total} /Root 1 0 R /Info << /Producer (TripEdit) >> >>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(parts, { type: 'application/pdf' });
}

/* ---------- screen ---------- */
const prThumbs = new Map(); // id -> decoded thumbnail, for the preview
function prThumb(id) {
  if (!prThumbs.has(id)) prThumbs.set(id, new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = thumb(id); }));
  return prThumbs.get(id);
}
function viewPrint() {
  const P = S.project; if (!P) return go('home'); if (!P._picks) curate(P);
  const pr = printState(P), plan = printPlan(P), size = printSize(P), secs = printPhotos(P), N = plan.n, book = pr.kind === 'book';
  const label = (pg, i) => pg.t === 'cover' || pg.t === 'calcover' ? 'Cover' : pg.t === 'month' ? `${PR_MONTHS[pg.m].slice(0, 3)} ${pg.y}` : pg.t === 'end' ? `Page ${i} · end` : `Page ${i}`;
  const yrs = [new Date().getFullYear(), new Date().getFullYear() + 1];
  main.innerHTML = `<section class="band printv"><div class="wrap">${dscBar('print')}
    <p class="kicker"><i></i>Print</p>
    <h1>Photo book and calendar</h1>
    <p class="muted">Made from this trip’s album on your phone. Download a print-ready PDF (300 DPI, 3 mm bleed) for any photo lab.</p>
    <div class="card prset">
      <div class="seg3" role="group" aria-label="What to make"><button data-act="prKind" data-v="book" aria-pressed="${book}">${ico('book', 18)} Photo book</button><button data-act="prKind" data-v="cal" aria-pressed="${!book}">${ico('trip', 18)} Wall calendar</button></div>
      ${(() => { const extra = (P._days || []).reduce((n, d) => n + d.items.filter(printMore).length, 0); return extra ? `<p class="small muted prlab">Photos</p><div class="seg3" role="group" aria-label="Which photos"><button data-act="prMore" data-v="0" aria-pressed="${!pr.more}">Album only</button><button data-act="prMore" data-v="1" aria-pressed="${!!pr.more}">Album + ${extra} more good ones</button></div>` : ''; })()}
      ${book ? `<p class="small muted prlab">Style</p><div class="seg3" role="group" aria-label="Book style"><button data-act="prStyle" data-v="classic" aria-pressed="${pr.style !== 'wed'}">Classic</button><button data-act="prStyle" data-v="wed" aria-pressed="${pr.style === 'wed'}">${ico('rings', 16)} Wedding album</button></div>
        <p class="small muted prlab">Size</p><div class="seg3" role="group" aria-label="Book size">${(P.event ? ['sq', 'pt', 'al'] : ['sq', 'pt']).map(k => `<button data-act="prSize" data-v="${k}" aria-pressed="${pr.size === k}">${PR_SIZES[k].n} · ${PR_SIZES[k].d}</button>`).join('')}</div>
        <p class="small muted prlab">Pages (cover not counted)</p><div class="chips" role="group" aria-label="Pages">${prPages(P).map(p => `<button class="chip" data-act="prPages" data-v="${p}" aria-pressed="${plan.size === p}" ${N && printPageOk(N + prChapPages(P, secs), secs.length, p) ? '' : 'disabled'}>${p}</button>`).join('')}</div>
        <label class="small muted prlab">Title <input type="text" data-chg="prTitle" value="${esc(pr.title)}" maxlength="40"></label>
        <label class="small muted prlab">Line under the title <input type="text" data-chg="prSub" value="${esc(pr.sub)}" maxlength="50"></label>`
      : `<div class="row prrow"><label class="small muted">Starts <select data-chg="prMonth">${PR_MONTHS.map((m, i) => `<option value="${i}" ${pr.month === i ? 'selected' : ''}>${m}</option>`).join('')}</select></label>
        <label class="small muted">Year <select data-chg="prYear">${yrs.map(y => `<option ${pr.year === y ? 'selected' : ''}>${y}</option>`).join('')}</select></label>
        <label class="small muted">Weeks start <select data-chg="prWeek"><option value="0" ${pr.week === 0 ? 'selected' : ''}>Sunday</option><option value="1" ${pr.week === 1 ? 'selected' : ''}>Monday</option></select></label></div>
        <label class="small muted prlab">Name on the cover <input type="text" data-chg="prTitle" value="${esc(pr.title)}" maxlength="40"></label>
        <p class="small muted">One photo a month, picked from the album. The trip’s dates are shaded every year, and national holidays are marked.</p>`}
      <div class="row" style="margin-top:10px"><button class="btn" data-act="prShuffle" ${N ? '' : 'disabled'}>${ico('wand', 18)} ${book ? 'Shuffle layouts' : 'Other photos'}</button></div>
    </div>
    ${!N ? '<p class="note">This album has no photos yet. Pick some in Review first.</p>'
      : `${book && plan.need ? `<p class="note">Add ${plural(plan.need, 'more photo')} to the album (in Review) to fill a 24-page book.</p>` : ''}
      <p class="small muted" id="prSum">${book ? `${plural(N, 'photo')} on ${plan.size} pages plus the cover.` : `Cover and 12 months, ${PR_MONTHS[pr.month]} ${pr.year} to ${PR_MONTHS[(pr.month + 11) % 12]} ${pr.year + Math.floor((pr.month + 11) / 12)}.`}</p>
      <div class="prgrid ${size.w > size.h ? 'land' : ''}" id="prGrid">${plan.pages.map((pg, i) => `<figure><canvas data-i="${i}" style="aspect-ratio:${size.w + 2 * PR_BLEED}/${size.h + 2 * PR_BLEED}"></canvas><figcaption class="small muted">${label(pg, i)}</figcaption></figure>`).join('')}</div>
      <div class="card" style="margin-top:16px"><h2>Download for printing</h2>
        <p class="small muted">${size.n} ${book ? 'photo book' : ''}, ${size.d}, ${plural(plan.pages.length, 'page')} with the cover. Each page is 300 DPI with 3 mm bleed, the format photo labs ask for. Your edits are included${P.settings.enhance ? ', with one-tap enhancements' : ''}.</p>
        <div class="prog" id="prProg" hidden><div class="bar"><span id="prBar" style="width:0%"></span></div><span class="small muted" id="prTxt"></span></div>
        <button class="btn primary big" data-act="prPdf" id="prPdfBtn">${ico('down', 18)} Download PDF</button>
      </div>
      <div class="card" style="margin-top:16px"><h2>Order a printed copy</h2><p class="small muted">Coming soon: order the ${book ? 'hardcover book' : 'calendar'} here and have it delivered to your door. Until then, the PDF prints at any photo lab or online print shop.</p><button class="btn" disabled>Ordering opens soon</button></div>`}
    ${PRIV}
  </div></section>`;
  paintPrint(P, plan, size);
}
async function paintPrint(P, plan, size) {
  const want = new Map(); for (const pg of plan.pages) for (const id of pg.ids) want.set(id, await prThumb(id));
  if (S.view !== 'print') return;
  const lows = new Set();
  for (const c of $$('#prGrid canvas')) {
    const pg = plan.pages[+c.dataset.i], px = 360 / (size.w + 2 * PR_BLEED); c.width = 360; c.height = Math.round((size.h + 2 * PR_BLEED) * px);
    const low = drawPrintPage(c, P, pg, size, px, id => want.get(id) || canvasOf(4, 3));
    // the trim line, so people see what gets cut off
    const x = c.getContext('2d'); x.strokeStyle = 'rgba(255,107,90,.7)'; x.setLineDash([4, 3]); x.lineWidth = 1; x.strokeRect(PR_BLEED * px, PR_BLEED * px, size.w * px, size.h * px);
    if (low.length) { c.parentElement.classList.add('low'); c.parentElement.title = 'A photo here is small for this size and may print soft'; low.forEach(id => lows.add(id)); }
  }
  if (lows.size) { const s = $('#prSum'); if (s) s.insertAdjacentHTML('beforeend', ` <span class="prwarn">${plural(lows.size, 'photo')} may print soft (marked). Pick a smaller size or a sharper photo.</span>`); }
}
const prSet = (k, v, soft) => { const P = S.project; printState(P)[k] = v; saveProject(); if (soft) paintPrint(P, printPlan(P), printSize(P)); else refresh(); }; // soft: text edits repaint the pages only (a full redraw on blur would drop the tap that caused it)
// from Home: the latest trip that has an album opens on its book; with none yet, start a trip first
A.printHome = async () => {
  const list = (await DB.all('projects').catch(() => [])).filter(p => p.highlights && p.kind !== 'photos' && p.items?.some(i => i.type === 'photo')).sort((a, b) => (b.updated || b.created) - (a.updated || a.created));
  if (!list.length) { toast('Add a trip’s photos first. Its album becomes the book or calendar.', 4000); return A.newTrip(); }
  await openProject(list[0].id, 'print'); if (list.length > 1) toast(`Showing “${list[0].title}”. Open another trip and tap Share for its book.`, 4000);
};
A.printOpen = () => { if (!S.project) return; printState(S.project); go('print'); };
A.prKind = d => prSet('kind', d.v);
A.prMore = d => { printState(S.project).pages = 0; prSet('more', d.v === '1'); };
A.prSize = d => prSet('size', d.v);
A.prStyle = d => { printState(S.project).pages = 0; prSet('style', d.v); };
A.prPages = d => prSet('pages', +d.v);
A.prShuffle = () => prSet('seed', (printState(S.project).seed || 0) + 1);
A.prMonth = (d, el) => prSet('month', +el.value);
A.prYear = (d, el) => prSet('year', +el.value);
A.prWeek = (d, el) => prSet('week', +el.value);
A.prTitle = (d, el) => prSet('title', el.value.trim(), true);
A.prSub = (d, el) => prSet('sub', el.value.trim(), true);
// the album photo at print size with the person's edits (as in Save photos), cached for the run
async function prFull(it, maxSide, strip) {
  const bmp = await decodeImage(await getSource(it)); const full = scaled(bmp, Math.min(4096, Math.max(600, maxSide))); if (bmp.close) bmp.close();
  await prepEdit(it); editPipeline(full, it, S.project, { strip, sharpen: true }); return full;
}
A.prPdf = async () => {
  const P = S.project, plan = printPlan(P), size = printSize(P); if (!plan.pages.length) return;
  const ids = [...new Set(plan.pages.flatMap(p => p.ids))], pw = needsPaywall(ids); let strip = false;
  if (pw.length) { const ch = await paywall(pw); if (!ch) return; strip = ch === 'strip'; }
  const btn = $('#prPdfBtn'), prog = $('#prProg'), bar = $('#prBar'), txt = $('#prTxt'); btn.disabled = true; prog.hidden = false;
  const px = PR_DPI / 25.4, out = [], need = new Map();
  // the biggest slot each photo fills decides how many pixels it needs
  plan.pages.forEach(pg => printBoxes(P, pg, size).forEach((b, i) => { const id = pg.ids[i]; if (id) need.set(id, Math.max(need.get(id) || 0, Math.max(b[2], b[3]) * px)); }));
  try {
    for (let i = 0; i < plan.pages.length; i++) {
      const pg = plan.pages[i]; if (txt) txt.textContent = `Page ${i + 1} of ${plan.pages.length}…`;
      const imgs = new Map(); for (const id of pg.ids) imgs.set(id, await prFull(itemById(id), need.get(id), strip));
      const c = canvasOf((size.w + 2 * PR_BLEED) * px, (size.h + 2 * PR_BLEED) * px);
      drawPrintPage(c, P, pg, size, px, id => imgs.get(id));
      const jpeg = new Uint8Array(await (await toBlob(c, 'image/jpeg', 0.92)).arrayBuffer());
      out.push({ w: size.w * 72 / 25.4, h: size.h * 72 / 25.4, bleed: PR_BLEED * 72 / 25.4, px: c.width, py: c.height, jpeg });
      c.width = c.height = 1; imgs.clear();
      if (bar) bar.style.width = Math.round((i + 1) / plan.pages.length * 100) + '%';
      await sleep(0);
    }
    const pdf = pdfFromJpegs(out), name = `${slug(P.title)}-${printState(P).kind === 'cal' ? 'calendar-' + printState(P).year : 'photo-book'}.pdf`;
    if (txt) txt.textContent = `Ready · ${(pdf.size / 1048576).toFixed(1)} MB`;
    S.out.print = { blob: pdf, name }; await saveFile(pdf, name);
  } catch (e) { console.warn(e); toast('The PDF couldn’t be made: ' + (e.message || e)); }
  finally { btn.disabled = false; }
};
Object.assign(window.TripEdit, { printPhotosOf: printPhotos, planBook, planCalendar, printBoxes, drawPrintPage, pdfFromJpegs, printState, printAutoPages }); // handy for testing
