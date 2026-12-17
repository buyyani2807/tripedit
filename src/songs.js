/* ---------- Free song library: public-domain (CC0) songs for reels, kept on this site (see functions/_lib/music.js) ----------
   The creator picks one in a list (mood filter, search, play a preview). It then works like their own song: it's
   saved with the trip on this device and the cuts land on its beat. The post caption gets a small "Music:" line. */
S.songLib = null;
const songUrl = id => '/api/song?id=' + encodeURIComponent(id);
async function songLibLoad() {
  if (S.songLib?.tracks?.length) return S.songLib;
  const r = await fetch('/api/songs'); if (!r.ok) throw new Error('The song library couldn’t be reached. Check your connection.');
  S.songLib = await r.json(); return S.songLib;
}
/* a "Music:" line for the post caption, or '' when the song isn't from the library */
function songCredit(lib) {
  if (!lib?.id) return '';
  const s = S.songLib?.sources?.[lib.src] || { name: lib.srcName || 'FreePD', licence: lib.lic || 'CC0' };
  return `🎵 Music: ${lib.t} · ${s.name} (${/CC0|public domain/i.test(s.licence) ? 'public domain' : s.licence})`;
}
/* opens the list; resolves to { file, lib } once a song is chosen and downloaded, or null */
function songLibOpen() {
  return new Promise(res => {
    let mood = '', q = '', au = null, playing = '', lib = null, busy = false;
    const d = dialog(`<h3>Free song library</h3><p class="small muted" id="slNote">Loading songs…</p><div id="slBody"></div><div class="row"><button class="btn" id="slClose">Close</button></div>`);
    d.querySelector('.panel').classList.add('slpanel');
    const stop = () => { if (au) { au.pause(); au.src = ''; au = null; } playing = ''; };
    const end = v => { stop(); d.hidden = true; d.onclick = null; res(v); };
    $('#slClose').onclick = () => end(null);
    const list = () => lib.tracks.filter(t => (!mood || t.m === mood) && (!q || t.t.toLowerCase().includes(q)));
    const rows = () => { const l = list(); return l.length ? l.slice(0, 150).map(t => `<div class="slrow"><button class="btn sm slplay" data-sl="play" data-id="${esc(t.id)}" aria-label="${playing === t.id ? 'Stop' : 'Play'} ${esc(t.t)}">${playing === t.id ? '■' : '▶'}</button><span class="sltitle" data-noi18n>${esc(t.t)}<small class="muted"> · ${esc(t.m)}</small></span><button class="btn sm teal" data-sl="use" data-id="${esc(t.id)}">Use</button></div>`).join('') : '<p class="small muted">No songs match.</p>'; };
    const paint = () => {
      $('#slBody').innerHTML = `<input type="text" inputmode="search" id="slQ" placeholder="Search songs" value="${esc(q)}" aria-label="Search songs">
        <div class="slmoods"><button class="chip ${mood ? '' : 'on'}" data-sl="mood" data-m="">All</button>${lib.moods.map(m => `<button class="chip ${mood === m ? 'on' : ''}" data-sl="mood" data-m="${esc(m)}">${esc(m)}</button>`).join('')}</div>
        <div class="sllist" id="slList">${rows()}</div>`;
      const inp = $('#slQ'); inp.oninput = () => { q = inp.value.trim().toLowerCase(); $('#slList').innerHTML = rows(); };
    };
    d.onclick = async e => {
      const b = e.target.closest('[data-sl]'); if (!b || busy) return; const id = b.dataset.id;
      if (b.dataset.sl === 'mood') { mood = b.dataset.m; paint(); return; }
      if (b.dataset.sl === 'play') {
        const again = playing === id; stop();
        if (!again) { au = new Audio(songUrl(id)); playing = id; au.onended = () => { playing = ''; $('#slList').innerHTML = rows(); }; au.play().catch(() => { playing = ''; toast('This song couldn’t play here.'); $('#slList').innerHTML = rows(); }); }
        $('#slList').innerHTML = rows(); return;
      }
      if (b.dataset.sl === 'use') {
        const t = lib.tracks.find(x => x.id === id); if (!t) return; stop(); busy = true; b.textContent = 'Getting…';
        try {
          const r = await fetch(songUrl(id)); if (!r.ok) throw new Error('HTTP ' + r.status);
          const blob = await r.blob(), src = lib.sources[t.src] || {};
          end({ file: new File([blob], t.t + '.mp3', { type: 'audio/mpeg' }), lib: { id: t.id, t: t.t, src: t.src, srcName: src.name, lic: src.licence } });
        } catch (x) { busy = false; b.textContent = 'Use'; toast('That song couldn’t be downloaded. Check your connection and try again.'); }
      }
    };
    songLibLoad().then(l => {
      lib = l; if (d.hidden) return;
      if (!l.tracks.length) { $('#slNote').textContent = 'The song library is being filled. Please try again a little later.'; return; }
      const s = Object.values(l.sources)[0];
      $('#slNote').innerHTML = `${l.tracks.length} songs, free to post on Instagram, YouTube and WhatsApp. ${s ? `From ${esc(s.name)}, public domain (<a href="${esc(s.licenceUrl)}" target="_blank" rel="noopener">CC0</a>).` : ''}`;
      paint();
    }, e => { if (!d.hidden) $('#slNote').textContent = e.message; });
  });
}
const songLibOn = () => /^https?:$/.test(location.protocol);
Object.assign(window.TripEdit, { songLibOpen, songCredit, useSong, postCaption, refresh }); // handy for testing
