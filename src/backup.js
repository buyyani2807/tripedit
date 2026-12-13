/* ---------- Keeping saved projects safe, at no cost: everything stays on the person's own phone and their own cloud.
   1. ask the browser to keep TripEdit's storage (navigator.storage.persist, see requestPersist in ui.js)
   2. a Home note on phones where saved work can be cleared (iPhone Safari after about a week unused) that points to
      Add to Home Screen and to backups
   3. "Back up": one .zip per project (originals, edits, AI layers, masks, thumbnails, the project itself) saved through the
      share sheet to iCloud Drive / Google Drive / Files, or downloaded; "Restore a backup" reads it back. A project keeps
      its id, so restoring the same backup twice replaces it instead of adding a copy.
   The zip is "stored" (no compression: photos and videos are already compressed) and switches to ZIP64 past 4 GB.
   Opened in the Files app, it shows the original photos and videos in a "Photos and videos" folder. ---------- */
const BK = { busy: false, stop: false };
const BK_MANIFEST = 'tripedit-backup.json';
const bkRecs = () => { try { return JSON.parse(localStorage.getItem('tripedit:backups') || '{}'); } catch (e) { return {}; } };
/* what a project holds, without "when" and "which screen": opening a project saves it again, which isn't a change */
function bkSig(P) { const s = JSON.stringify(P, (k, v) => k === 'updated' || k === 'lastView' || k.startsWith('_') ? undefined : v); let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0).toString(36) + s.length.toString(36); }
function bkMark(P) { try { const r = bkRecs(); r[P.id] = { t: Date.now(), sig: bkSig(P) }; localStorage.setItem('tripedit:backups', JSON.stringify(r)); } catch (e) { } }
const fmtSize = b => b >= 1e9 ? (b / 1e9).toFixed(1) + ' GB' : b >= 1e6 ? Math.max(1, Math.round(b / 1e6)) + ' MB' : Math.max(1, Math.round(b / 1e3)) + ' KB';
/* line on each Home card: when this project was last backed up on this device */
function bkLine(p) {
  const r = bkRecs()[p.id];
  if (!r) return `<p class="small muted bkl"><span>Not backed up yet</span></p>`;
  const changed = r.sig !== bkSig(p);
  return `<p class="small muted bkl"><span>Backed up</span> <b data-noi18n>${esc(new Date(r.t).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }))}</b>${changed ? ` · <span>changed since</span>` : ''}</p>`;
}

/* ---------- the "keep your projects" note on Home ---------- */
const bkStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
async function keepNoteHTML(list) {
  if (!list.length || !DB.ok || bkStandalone()) return '';
  try { if (Date.now() - Number(localStorage.getItem('tripedit:keepnote') || 0) < 14 * 864e5) return ''; } catch (e) { }
  let kept = false; try { kept = await navigator.storage?.persisted?.(); } catch (e) { }
  if (kept && !IOS) return ''; // iPhone Safari can answer "kept" and still clear the site after a week unused
  const canInstall = IOS ? /safari/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent) : !!(typeof PWA !== 'undefined' && PWA.prompt);
  return `<div class="note warn keepn"><div><strong>Keep your projects safe</strong>
    <p class="small">${IOS ? 'Safari can clear what TripEdit saves on this iPhone if you don’t open it for about a week. Add TripEdit to your Home Screen, and back up the projects you care about to iCloud Drive or Files.' : 'Your browser can clear saved projects when the phone runs low on space. Install TripEdit, and back up the projects you care about to Google Drive or Files.'}</p></div>
    <div class="row">${canInstall ? `<button class="btn sm primary" data-act="install">${IOS ? 'Add to Home Screen' : 'Install app'}</button>` : ''}<button class="btn sm ghost" data-act="keepLater">Not now</button></div></div>`;
}
A.keepLater = () => { try { localStorage.setItem('tripedit:keepnote', String(Date.now())); } catch (e) { } $('.keepn')?.remove(); requestPersist(); };

/* ---------- ZIP (stored, ZIP64 when needed), written from blobs without loading them all into memory ---------- */
async function crcBlob(blob, onBytes) {
  let c = 0xFFFFFFFF; const step = 8 << 20;
  for (let o = 0; o < blob.size; o += step) {
    if (BK.stop) throw new Error('stopped');
    const u8 = new Uint8Array(await blob.slice(o, o + step).arrayBuffer());
    for (let i = 0; i < u8.length; i++) c = CRC[(c ^ u8[i]) & 0xFF] ^ (c >>> 8);
    onBytes(u8.length); await sleep(0);
  }
  return (c ^ 0xFFFFFFFF) >>> 0;
}
async function bkZip(entries, onBytes) {
  const enc = new TextEncoder(), parts = [], central = []; let off = 0;
  const lim = BK.lim || 0xFFFFFFFF, big = n => n >= lim; // BK.lim: tests force ZIP64 on small files
  const now = new Date(), dosT = (now.getHours() << 11) | (now.getMinutes() << 5) | (now.getSeconds() >> 1), dosD = ((now.getFullYear() - 1980) << 9) | ((now.getMonth() + 1) << 5) | now.getDate();
  for (const e of entries) {
    const name = enc.encode(e.path), size = e.blob.size, crc = await crcBlob(e.blob, onBytes), z64 = big(size) || big(off);
    // local header: sizes go in a ZIP64 extra field when the file is 4 GB or more
    const lx = big(size) ? 20 : 0, lh = new DataView(new ArrayBuffer(30 + name.length + lx));
    lh.setUint32(0, 0x04034b50, true); lh.setUint16(4, z64 ? 45 : 20, true); lh.setUint16(6, 0x0800, true); lh.setUint16(10, dosT, true); lh.setUint16(12, dosD, true);
    lh.setUint32(14, crc, true); lh.setUint32(18, big(size) ? 0xFFFFFFFF : size, true); lh.setUint32(22, big(size) ? 0xFFFFFFFF : size, true); lh.setUint16(26, name.length, true); lh.setUint16(28, lx, true);
    new Uint8Array(lh.buffer).set(name, 30);
    if (lx) { const x = 30 + name.length; lh.setUint16(x, 1, true); lh.setUint16(x + 2, 16, true); lh.setBigUint64(x + 4, BigInt(size), true); lh.setBigUint64(x + 12, BigInt(size), true); }
    // central record: whichever of size / offset don't fit go in its ZIP64 extra, in that order
    const cx = [...(big(size) ? [size, size] : []), ...(big(off) ? [off] : [])], cxl = cx.length ? 4 + cx.length * 8 : 0;
    const ch = new DataView(new ArrayBuffer(46 + name.length + cxl));
    ch.setUint32(0, 0x02014b50, true); ch.setUint16(4, 45 | (3 << 8), true); ch.setUint16(6, z64 ? 45 : 20, true); ch.setUint16(8, 0x0800, true); ch.setUint16(12, dosT, true); ch.setUint16(14, dosD, true);
    ch.setUint32(16, crc, true); ch.setUint32(20, big(size) ? 0xFFFFFFFF : size, true); ch.setUint32(24, big(size) ? 0xFFFFFFFF : size, true); ch.setUint16(28, name.length, true); ch.setUint16(30, cxl, true);
    ch.setUint32(38, 0o100644 << 16 >>> 0, true); ch.setUint32(42, big(off) ? 0xFFFFFFFF : off, true);
    new Uint8Array(ch.buffer).set(name, 46);
    if (cxl) { const x = 46 + name.length; ch.setUint16(x, 1, true); ch.setUint16(x + 2, cx.length * 8, true); cx.forEach((v, i) => ch.setBigUint64(x + 4 + i * 8, BigInt(v), true)); }
    parts.push(lh.buffer, e.blob); central.push(ch.buffer); off += lh.byteLength + size;
  }
  const cdSize = central.reduce((s, b) => s + b.byteLength, 0), n = entries.length, tail = [];
  if (big(off) || big(cdSize) || n >= 0xFFFF) {
    const z = new DataView(new ArrayBuffer(56 + 20));
    z.setUint32(0, 0x06064b50, true); z.setBigUint64(4, 44n, true); z.setUint16(12, 45, true); z.setUint16(14, 45, true);
    z.setBigUint64(24, BigInt(n), true); z.setBigUint64(32, BigInt(n), true); z.setBigUint64(40, BigInt(cdSize), true); z.setBigUint64(48, BigInt(off), true);
    z.setUint32(56, 0x07064b50, true); z.setBigUint64(64, BigInt(off + cdSize), true); z.setUint32(72, 1, true);
    tail.push(z.buffer);
  }
  const end = new DataView(new ArrayBuffer(22));
  end.setUint32(0, 0x06054b50, true); end.setUint16(8, Math.min(n, 0xFFFF), true); end.setUint16(10, Math.min(n, 0xFFFF), true);
  end.setUint32(12, Math.min(cdSize, 0xFFFFFFFF), true); end.setUint32(16, Math.min(off, 0xFFFFFFFF), true);
  tail.push(end.buffer);
  return new Blob([...parts, ...central, ...tail], { type: 'application/zip' });
}
/* read a zip's file list: [{path, start, size, method}] (start = where the data begins) */
async function bkUnzipList(file) {
  const rd = async (o, n) => new DataView(await file.slice(o, o + n).arrayBuffer());
  const tailLen = Math.min(file.size, 65557), tail = await rd(file.size - tailLen, tailLen);
  let e = -1; for (let i = tailLen - 22; i >= 0; i--) if (tail.getUint32(i, true) === 0x06054b50) { e = i; break; }
  if (e < 0) throw new Error('notzip');
  let n = tail.getUint16(e + 10, true), cdSize = tail.getUint32(e + 12, true), cdOff = tail.getUint32(e + 16, true);
  if (e >= 20 && tail.getUint32(e - 20, true) === 0x07064b50) {
    const z = await rd(Number(tail.getBigUint64(e - 20 + 8, true)), 56);
    if (z.getUint32(0, true) === 0x06064b50) { n = Number(z.getBigUint64(32, true)); cdSize = Number(z.getBigUint64(40, true)); cdOff = Number(z.getBigUint64(48, true)); }
  }
  const cd = await rd(cdOff, cdSize), dec = new TextDecoder(), out = []; let p = 0;
  for (let k = 0; k < n && p + 46 <= cd.byteLength; k++) {
    if (cd.getUint32(p, true) !== 0x02014b50) break;
    const method = cd.getUint16(p + 10, true); let csize = cd.getUint32(p + 20, true), usize = cd.getUint32(p + 24, true);
    const nl = cd.getUint16(p + 28, true), xl = cd.getUint16(p + 30, true), cl = cd.getUint16(p + 32, true); let lo = cd.getUint32(p + 42, true);
    const path = dec.decode(new Uint8Array(cd.buffer, cd.byteOffset + p + 46, nl));
    for (let x = p + 46 + nl; x + 4 <= p + 46 + nl + xl;) {
      const id = cd.getUint16(x, true), len = cd.getUint16(x + 2, true);
      if (id === 1) { let q = x + 4; if (usize === 0xFFFFFFFF) { usize = Number(cd.getBigUint64(q, true)); q += 8; } if (csize === 0xFFFFFFFF) { csize = Number(cd.getBigUint64(q, true)); q += 8; } if (lo === 0xFFFFFFFF) lo = Number(cd.getBigUint64(q, true)); }
      x += 4 + len;
    }
    out.push({ path, lo, size: csize, usize, method }); p += 46 + nl + xl + cl;
  }
  for (const f of out) { const lh = await rd(f.lo, 30); f.start = f.lo + 30 + lh.getUint16(26, true) + lh.getUint16(28, true); }
  return out;
}
async function bkEntryBlob(file, f, type) {
  const raw = file.slice(f.start, f.start + f.size);
  if (f.method === 0) return new Blob([raw], { type });
  if (f.method === 8 && typeof DecompressionStream !== 'undefined') return new Blob([await new Response(raw.stream().pipeThrough(new DecompressionStream('deflate-raw'))).blob()], { type }); // re-zipped by another app
  throw new Error('format');
}

/* ---------- Back up ---------- */
const bkName = s => String(s || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, ' ').trim().slice(0, 80) || 'file';
async function bkCollect(id) {
  if (S.project?.id === id) await saveProject(true);
  const P = await DB.get('projects', id); if (!P) return null;
  const blobs = await DB.entries('blobs', id + ':'), thumbs = await DB.entries('thumbs', id + ':');
  const files = [], used = new Set(), byId = new Map(P.items.map(i => [i.id, i]));
  const uniq = p => { let q = p, k = 2; while (used.has(q.toLowerCase())) q = p.replace(/(\.[^./]*)?$/, m => ` (${k++})` + m); used.add(q.toLowerCase()); return q; };
  for (const [key, blob] of blobs) {
    if (!(blob instanceof Blob)) continue;
    const sub = key.slice(id.length + 1), it = byId.get(sub);
    // originals get their own names, so the backup is also a plain copy of the trip's photos and videos
    const path = it ? uniq('Photos and videos/' + bkName(it.name || sub)) : uniq('data/' + sub.replace(/:/g, '~'));
    files.push({ path, store: 'blobs', key: sub, type: blob.type || '', blob });
  }
  for (const [key, blob] of thumbs) { if (!(blob instanceof Blob)) continue; const sub = key.slice(id.length + 1); files.push({ path: uniq('data/thumbs/' + sub.replace(/:/g, '~') + '.jpg'), store: 'thumbs', key: sub, type: blob.type || 'image/jpeg', blob }); }
  return { P, files, bytes: files.reduce((s, f) => s + f.blob.size, 0) };
}
A.bkMake = async d => {
  if (BK.busy) return toast('A backup is already being made');
  requestPersist();
  const got = await bkCollect(d.id); if (!got) return toast('Trip not found');
  const { P, files, bytes } = got, missing = P.items.filter(i => !files.some(f => f.store === 'blobs' && f.key === i.id)).length;
  const dlg = dialog(`<h3>Back up this project</h3>
    <p><b data-noi18n>${esc(P.title)}</b></p>
    <p class="small muted">Saves one file with the original photos and videos, your edits, the album and the reel settings. Keep it in iCloud Drive, Google Drive or Files. To get the project back, open TripEdit and tap “Restore a backup” on Home.</p>
    <p class="small"><span>File size:</span> <b data-noi18n>${fmtSize(bytes + files.length * 200 + 20000)}</b></p>
    ${bytes > 1.5e9 ? '<p class="note warn small">This is a big file. Keep TripEdit open while it is made, and check there is enough free space where you save it.</p>' : ''}
    ${missing ? `<p class="note warn small"><span>Some files were never fully saved on this device, so they can’t be in the backup:</span> <b data-noi18n>${missing}</b></p>` : ''}
    <p class="small muted">The originals keep their location (GPS), exactly as your camera saved them.</p>
    <div class="prog" id="bkProg" hidden><div class="bar"><span id="bkBar" style="width:0%"></span></div><p class="small muted" id="bkMsg">Preparing the backup…</p></div>
    <div class="row" id="bkRow"><button class="btn primary" id="bkGo">Make backup</button><button class="btn" id="bkNo">Cancel</button></div>`);
  const close = () => { BK.stop = true; BK.file = null; dlg.hidden = true; };
  $('#bkNo').onclick = close;
  $('#bkGo').onclick = async () => {
    BK.busy = true; BK.stop = false; $('#bkProg').hidden = false; $('#bkGo').disabled = true;
    let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch (e) { }
    try {
      const manifest = { app: 'TripEdit', kind: 'project-backup', v: 1, build: APP_BUILD, made: Date.now(), project: P, files: files.map(({ path, store, key, type }) => ({ path, store, key, type })) };
      const readme = `TripEdit backup of "${P.title}"\nMade ${new Date().toLocaleString()}\n\nTo get this project back: open https://mytripedit.com, tap "Restore a backup" on Home and choose this file.\nThe "Photos and videos" folder has the original files, unchanged.\n`;
      const entries = [{ path: BK_MANIFEST, blob: new Blob([JSON.stringify(manifest)], { type: 'application/json' }) }, { path: 'READ ME.txt', blob: new Blob([readme], { type: 'text/plain' }) }, ...files.map(f => ({ path: f.path, blob: f.blob }))];
      let done = 0; const total = entries.reduce((s, e) => s + e.blob.size, 0) || 1;
      const zip = await bkZip(entries, n => { done += n; const b = $('#bkBar'); if (b) b.style.width = Math.round(done / total * 100) + '%'; });
      if (BK.stop) return;
      BK.file = new File([zip], `TripEdit backup - ${bkName(P.title)} - ${new Date().toISOString().slice(0, 10)}.zip`, { type: 'application/zip' });
      $('#bkBar').style.width = '100%';
      $('#bkMsg').textContent = IOS ? 'Backup ready. Tap “Save backup”, then “Save to Files” and pick iCloud Drive or Google Drive.' : 'Backup ready. Tap “Save backup” and keep the file somewhere safe, like Google Drive.';
      // saving needs a fresh tap: the share sheet only opens straight after one
      $('#bkRow').innerHTML = `<button class="btn primary" id="bkSave">Save backup</button><button class="btn" id="bkNo">Close</button>`;
      $('#bkNo').onclick = close;
      $('#bkSave').onclick = async () => { const r = await bkSaveFile(BK.file); if (r) { bkMark(P); BK.file = null; dlg.hidden = true; toast('Backup saved. Keep the file somewhere safe.', 4000); if (S.view === 'home') go('home'); } };
    } catch (e) {
      if (!BK.stop) { console.warn(e); $('#bkMsg').textContent = 'The backup couldn’t be made. Free some space on the phone and try again.'; $('#bkGo').disabled = false; }
    } finally { BK.busy = false; try { lock?.release(); } catch (e) { } }
  };
};
/* share sheet on iPhone/iPad (downloads don't work in the Home Screen app), a download elsewhere. true once handed over */
async function bkSaveFile(f) {
  if (IOS && navigator.canShare?.({ files: [f] })) {
    try { await navigator.share({ files: [f] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const a = document.createElement('a'); a.href = URL.createObjectURL(f); a.download = f.name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 120e3);
  return true;
}

/* ---------- Restore ---------- */
function bkInfo(title, body) { return new Promise(res => { const d = dialog(`<h3>${esc(title)}</h3><p>${esc(body)}</p><div class="row"><button class="btn primary" id="dlgOk">OK</button></div>`); $('#dlgOk').onclick = () => { d.hidden = true; res(); }; $('#dlgOk').focus(); }); }
A.bkRestore = () => { requestPersist(); $('#bkPicker').click(); };
$('#bkPicker').onchange = async e => { const f = e.target.files[0]; e.target.value = ''; if (f) await bkRestoreFile(f); };
async function bkRestoreFile(file) {
  if (BK.busy) return toast('Please wait for the current backup to finish');
  let list, man;
  try {
    list = await bkUnzipList(file);
    const m = list.find(x => x.path === BK_MANIFEST); if (!m) throw new Error('notbackup');
    man = JSON.parse(await (await bkEntryBlob(file, m, 'application/json')).text());
    if (man.app !== 'TripEdit' || man.kind !== 'project-backup' || !man.project?.id || !/^[\w-]{3,40}$/.test(man.project.id) || !Array.isArray(man.project.items)) throw new Error('notbackup');
  } catch (err) {
    return bkInfo('This isn’t a TripEdit backup', 'Choose the .zip file that TripEdit saved when you tapped “Back up”.');
  }
  const P = man.project, have = await DB.get('projects', P.id);
  if (have) {
    // the same project, unchanged: just open it
    if (bkSig(have) === bkSig(P) && (await DB.entries('blobs', P.id + ':')).length >= man.files.filter(f => f.store === 'blobs').length) { toast('This project is already on this device, the same as in the backup', 4000); return openProject(have.id); }
    if (!await confirmDlg('This project is already here', 'The copy on this device is different from the backup. Restoring replaces it with the backup, so you won’t get a second copy. Changes made after the backup will be lost.', 'Replace with backup')) return openProject(have.id);
  }
  const bytes = man.files.reduce((s, f) => s + (list.find(x => x.path === f.path)?.usize || 0), 0);
  try { const est = await navigator.storage?.estimate?.(); if (est?.quota && est.quota - est.usage < bytes * 1.05) return bkInfo('Not enough space', 'This backup needs more free space than this device has. Free some space and try again.'); } catch (e) { }
  const dlg = dialog(`<h3>Restoring your project</h3><p><b data-noi18n>${esc(P.title)}</b></p><div class="prog"><div class="bar"><span id="bkBar" style="width:0%"></span></div></div><p class="small muted">Keep TripEdit open until this finishes.</p>`);
  BK.busy = true; let lock = null; try { lock = await navigator.wakeLock?.request('screen'); } catch (e) { }
  try {
    if (have) { if (S.project?.id === P.id) { S.project = null; S.files.clear(); } await dropProject(P.id); }
    let done = 0;
    for (const f of man.files) {
      const z = list.find(x => x.path === f.path); if (!z || !['blobs', 'thumbs'].includes(f.store) || typeof f.key !== 'string') continue;
      await DB.put(f.store, P.id + ':' + f.key, await bkEntryBlob(file, z, f.type || ''));
      done += z.usize; const b = $('#bkBar'); if (b) b.style.width = Math.round(done / (bytes || 1) * 100) + '%';
    }
    for (const it of P.items) { const has = man.files.some(f => f.store === 'blobs' && f.key === it.id); it.stored = has; if (!has && it.status !== 'error') { it.status = 'error'; it.needsFile = true; it.error = 'This file wasn’t in the backup. Add it again to use it.'; } }
    await DB.put('projects', P.id, P);
    bkMark(P);
    dlg.hidden = true; toast('Project restored', 3000);
    await openProject(P.id);
  } catch (err) {
    console.warn(err); dlg.hidden = true;
    bkInfo('The backup couldn’t be restored', 'There may not be enough space on this device, or the file is damaged. Free some space and try again.');
  } finally { BK.busy = false; try { lock?.release(); } catch (e) { } }
}
Object.assign(window.TripEdit, { BK, bkZip, bkUnzipList, bkRestoreFile }); // handy for testing
