/* ---------- My songs: the creator's own song files from this phone, kept on this device for the next reel ----------
   What a website can reach differs by phone, so the sheet says so plainly:
   · Android: the picker shows audio files on the phone (Music, Downloads, WhatsApp Audio, Bluetooth...). Songs downloaded
     inside Spotify, JioSaavn, Gaana or YouTube Music are locked to those apps and never show up there.
   · iPhone: a website's picker opens the Files app, not the Music app (Apple doesn't let websites read the Music library,
     and Apple Music downloads are copy-protected). So MP3/M4A/WAV saved in Files work, and "Use the sound of a video"
     opens Photos: a saved video (a song playing, a screen recording, a clip from WhatsApp) gives its sound.
   Songs used once stay in "Songs you added" on this device (never uploaded), so the next reel is one tap. */
const MYSONG_MAX = 12, MYSONG_KEY = 'te.mysongs', MYSONG_SECS = 300;
const mySongList = () => { try { return JSON.parse(localStorage.getItem(MYSONG_KEY)) || []; } catch (e) { return []; } };
const mySongSave = l => { try { localStorage.setItem(MYSONG_KEY, JSON.stringify(l)); } catch (e) { /* private mode: the list just isn't kept */ } };
const mySongTip = () => IOS
  ? 'On iPhone, websites can open songs saved in the <b>Files</b> app (MP3, M4A, WAV), not songs in the Music app: Apple keeps those locked. A song in a video works too: pick the video from Photos and its sound becomes the reel’s song.'
  : 'Pick an MP3, M4A or WAV from Music, Downloads or WhatsApp Audio. Songs downloaded inside Spotify, JioSaavn, Gaana or YouTube Music are locked to those apps, so they won’t show up.';
/* Safari can treat "audio/*" as "video/*": it offers the photo library and greys out songs in Files (WebKit bug 242110).
   So iPhones get the song formats by name; other browsers keep audio/*. */
const mySongAccept = (IOS ? 'audio/mpeg,audio/mp3,audio/mp4,audio/x-m4a,audio/aac,audio/wav,audio/x-wav,audio/aiff,audio/x-aiff,audio/flac,audio/ogg,audio/x-caf' : 'audio/*') + ',.mp3,.m4a,.m4b,.m4r,.aac,.wav,.aif,.aiff,.caf,.ogg,.opus,.flac';
/* 16-bit WAV of a decoded sound, so the sound of a video can be kept without keeping the whole video */
function mySongWav(ab) {
  const ch = Math.min(2, ab.numberOfChannels), n = Math.min(ab.length, Math.round(MYSONG_SECS * ab.sampleRate)), dv = new DataView(new ArrayBuffer(44 + n * ch * 2));
  const w = (o, s) => { for (let i = 0; i < s.length; i++) dv.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); dv.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVEfmt '); dv.setUint32(16, 16, true); dv.setUint16(20, 1, true); dv.setUint16(22, ch, true);
  dv.setUint32(24, ab.sampleRate, true); dv.setUint32(28, ab.sampleRate * ch * 2, true); dv.setUint16(32, ch * 2, true); dv.setUint16(34, 16, true); w(36, 'data'); dv.setUint32(40, n * ch * 2, true);
  const d = [...Array(ch)].map((_, c) => ab.getChannelData(c));
  for (let i = 0, o = 44; i < n; i++) for (let c = 0; c < ch; c++, o += 2) { const s = Math.max(-1, Math.min(1, d[c][i])); dv.setInt16(o, s < 0 ? s * 0x8000 : s * 0x7fff, true); }
  return new Blob([dv], { type: 'audio/wav' });
}
/* reads a picked file: a song as it is, a video as the WAV of its sound. Throws a message the person can act on */
// iPhones (older ones above all) reload the page when a tab uses too much memory: a decoded song takes about
// 21 MB a minute, so there only the first MYSONG_IOS_SECS are kept. That is longer than any reel.
const MYSONG_IOS_SECS = 240;
function mySongCrop(ab) {
  if (!IOS || ab.duration <= MYSONG_IOS_SECS + 1) return ab;
  const n = Math.round(MYSONG_IOS_SECS * ab.sampleRate), out = new AudioBuffer({ length: n, numberOfChannels: ab.numberOfChannels, sampleRate: ab.sampleRate });
  for (let c = 0; c < ab.numberOfChannels; c++) out.getChannelData(c).set(ab.getChannelData(c).subarray(0, n));
  return out;
}
// the file's bytes. Right after the iPhone's Files picker closes, a read can fail once and work a moment later, so try again
async function mySongBytes(f) {
  let err; for (const wait of [0, 300, 1200]) { if (wait) await sleep(wait); try { const b = await f.arrayBuffer(); if (b.byteLength || !f.size) return b; } catch (e) { err = e; } }
  const e = new Error('read'); e.read = true; e.cause = err; throw e;
}
// decodes with an offline context, and if that fails (some older iPhones) with a normal one. The file is read again
// for the second try rather than kept twice in memory.
async function mySongDecode(f, sr = 44100) {
  const first = await mySongBytes(f); // a file that can't be opened is a different problem from a song that can't be played
  try { const ab = await new OfflineAudioContext(2, sr, sr).decodeAudioData(first); if (ab && ab.duration) return mySongCrop(ab); } catch (e) { /* try the other way */ }
  const ac = new AudioContext(); try { const ab = await ac.decodeAudioData(await mySongBytes(f)); if (ab && ab.duration) return mySongCrop(ab); } finally { try { ac.close(); } catch (e) { } }
  throw new Error('decode');
}
async function mySongRead(f, fromVideo, min = 3) {
  if (f.size > (IOS ? (fromVideo ? 120e6 : 200e6) : 700e6)) throw new Error(fromVideo ? 'That video is too big to read on this phone. Try a shorter video.' : 'That file is too big to read on this phone. Try a shorter one.');
  let ab; try { ab = await mySongDecode(f); }
  catch (e) {
    if (e.read) throw new Error('That file couldn’t be opened. If it’s in iCloud Drive or Google Drive, open it once in the Files app so it downloads, then pick it again.');
    throw new Error(fromVideo ? 'That video’s sound couldn’t be read here.' : 'That song couldn’t be read. It may be locked by a music app, or in a format this browser can’t play (try MP3 or M4A).');
  }
  if (ab.duration < min) throw new Error(fromVideo ? 'That video has no sound to use.' : 'That song is too short to use.');
  const name = f.name.replace(/\.[^.]+$/, '').replace(/[_]+/g, ' ').trim().slice(0, 60) || 'My song', blob = fromVideo ? mySongWav(ab) : await mySongCopy(f);
  return { name: fromVideo && /^(IMG|VID|RPReplay|trim)/i.test(name) ? 'Sound of ' + name : name, blob, buf: ab, dur: Math.min(ab.duration, fromVideo ? MYSONG_SECS : ab.duration) };
}
// iPhone: keep the song's own bytes, not a link to the picker's temporary copy, which the phone may clear before the song is saved
async function mySongCopy(f) { if (!IOS || f.size > 40e6) return f; try { return new Blob([await mySongBytes(f)], { type: f.type }); } catch (e) { return f; } }
// storage that never answers must not leave the sheet on "Reading the song…"
const mySongWait = (p, ms = 8000) => Promise.race([p, sleep(ms).then(() => { throw new Error('storage timeout'); })]);
/* remembers a song in "Songs you added" (newest first, oldest dropped past MYSONG_MAX) */
async function mySongKeep(s) {
  let l = mySongList(); const same = l.find(x => x.name === s.name && x.size === s.blob.size);
  if (same) { try { await mySongWait(DB.put('blobs', 'mysong:' + same.id, s.blob)); } catch (x) { return null; } l = [same, ...l.filter(x => x !== same)]; mySongSave(l); return same; }
  const e = { id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: s.name, size: s.blob.size, dur: Math.round(s.dur), type: s.blob.type || 'audio/mpeg' };
  try { await mySongWait(DB.put('blobs', 'mysong:' + e.id, s.blob)); } catch (x) { return null; } // storage full or not answering: still usable for this reel
  l = [e, ...l]; for (const old of l.splice(MYSONG_MAX)) DB.del('blobs', 'mysong:' + old.id).catch(() => {});
  mySongSave(l); return e;
}
const mySongFile = (blob, e) => new File([blob], e.name + (/wav/.test(e.type) ? '.wav' : /mp4|m4a|aac/.test(e.type) ? '.m4a' : '.mp3'), { type: e.type });
/* opens the sheet; resolves to { file, lib: null, buf? } (buf: the song already decoded) once a song is chosen, or null.
   sound: picking a sound to lay on the timeline, so short ones are fine too (those aren't kept in "Songs you added") */
function mySongsOpen({ sound = false } = {}) {
  return new Promise(res => {
    let au = null, playing = '', busy = false, closed = false;
    const d = dialog(`<h3>${sound ? 'Add a sound' : 'My songs'}</h3>
      <p class="small muted">${sound ? 'Use a song or sound that’s already on this phone. It starts at the white line. It' : 'Use a song that’s already on this phone. It'} stays on this device and is never uploaded.</p>
      <div class="msbtns"><button class="btn primary" data-ms="pick">🎵 ${sound ? 'Pick a sound file' : 'Pick a song file'}</button><button class="btn" data-ms="video">🎬 Use the sound of a video</button></div>
      <p class="small muted mstip">${mySongTip()}</p>
      <p class="note warn" id="msErr" role="alert" hidden></p>
      <div id="msList"></div>
      <p class="small muted">Use only songs you own or have a licence for. Film and label songs can get a reel muted on Instagram and YouTube.</p>
      <div class="row"><button class="btn" data-ms="close">Close</button></div>
      <input type="file" id="msPick" accept="${mySongAccept}" hidden><input type="file" id="msVid" accept="video/*" hidden>`);
    d.querySelector('.panel').classList.add('slpanel');
    const stop = () => { if (au) { au.pause(); URL.revokeObjectURL(au.src); au = null; } playing = ''; };
    const end = v => { if (closed) return; closed = true; stop(); d.hidden = true; d.onclick = null; res(v); };
    // stays on the sheet (a toast is gone before it's read), with the version so a screenshot says which build it was
    const say = m => { const el = $('#msErr'); if (!el) return toast(m); el.textContent = m ? `${m} (${APP_BUILD})` : ''; el.hidden = !m; };
    // null: the song is gone. A storage error is not "gone": the song stays in the list
    const kept = async id => { try { return (await mySongWait(DB.get('blobs', 'mysong:' + id))) || null; } catch (e) { say('This phone’s storage didn’t answer. Try again, or pick the song file again.'); return undefined; } };
    const paint = () => {
      const l = mySongList(), el = $('#msList'); if (!el) return;
      el.innerHTML = l.length ? `<p class="small"><b>Songs you added</b></p><div class="sllist">${l.map(e => `<div class="slrow"><button class="btn sm slplay" data-ms="play" data-id="${e.id}" aria-label="${playing === e.id ? 'Stop' : 'Play'} ${esc(e.name)}">${playing === e.id ? '■' : '▶'}</button><span class="sltitle" data-noi18n>${esc(e.name)}<small class="muted"> · ${fmtDur(e.dur)}</small></span><button class="btn sm teal" data-ms="use" data-id="${e.id}">Use</button><button class="btn ghost sm" data-ms="del" data-id="${e.id}" aria-label="Remove ${esc(e.name)}">✕</button></div>`).join('')}</div>` : '';
    };
    const take = async (f, fromVideo, btn) => {
      if (!f || closed) return; stop(); paint(); say(''); busy = true; const was = btn.textContent; btn.textContent = fromVideo ? 'Reading the sound…' : 'Reading the song…';
      try { const s = await mySongRead(f, fromVideo, sound ? 0.05 : 3), e = closed || s.dur < 3 ? null : await mySongKeep(s); end({ file: e ? mySongFile(s.blob, e) : new File([s.blob], s.name + (fromVideo ? '.wav' : ''), { type: s.blob.type }), lib: null, buf: s.buf }); }
      catch (x) { busy = false; btn.textContent = was; if (!closed) say(x && /^(That|This)/.test(x.message) ? x.message : 'That song couldn’t be read on this phone. Try an MP3 or M4A file.'); }
    };
    const pick = $('#msPick'), vid = $('#msVid');
    pick.onchange = () => { const f = pick.files[0]; pick.value = ''; take(f, false, d.querySelector('[data-ms=pick]')); };
    vid.onchange = () => { const f = vid.files[0]; vid.value = ''; take(f, true, d.querySelector('[data-ms=video]')); };
    d.onclick = async ev => {
      const b = ev.target.closest('[data-ms]'); if (!b || (busy && b.dataset.ms !== 'close')) return; const k = b.dataset.ms, id = b.dataset.id, e = mySongList().find(x => x.id === id);
      if (k === 'close') return end(null);
      if (k === 'pick') return pick.click();
      if (k === 'video') return vid.click();
      if (!e) return;
      if (k === 'play') {
        const again = playing === id; stop();
        if (!again) { const blob = await kept(id); if (closed || blob === undefined) return; if (!blob) { say('That song is no longer on this device.'); return; } au = new Audio(URL.createObjectURL(blob)); playing = id; au.onended = () => { playing = ''; paint(); }; au.play().catch(() => { playing = ''; paint(); toast('This song couldn’t play here.'); }); }
        return paint();
      }
      if (k === 'del') { if (playing === id) stop(); mySongSave(mySongList().filter(x => x.id !== id)); DB.del('blobs', 'mysong:' + id).catch(() => {}); return paint(); }
      if (k === 'use') {
        stop(); say(''); const blob = await kept(id); if (closed || blob === undefined) return;
        if (!blob) { mySongSave(mySongList().filter(x => x.id !== id)); paint(); say('That song is no longer on this device. Pick it again.'); return; }
        mySongSave([e, ...mySongList().filter(x => x.id !== id)]); end({ file: mySongFile(blob, e), lib: null });
      }
    };
    paint();
  });
}
Object.assign(window.TripEdit, { mySongsOpen, mySongList }); // handy for testing
