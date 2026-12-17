// Free song library: the trip reel's track list offers "Free song library…"; the list shows moods, search and previews;
// "Use" downloads the song, finds its beat and makes it the reel's song; the post caption gets a "Music:" line; Reel Studio
// offers the same list and puts the credit in its post text. Serves public/ itself with a fake /api/songs and /api/song.
// Needs: npm run build; python3 test/make_story.py /tmp/story; a short WAV at /tmp/songfx/song.wav (any beat).
const { chromium } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path'), OUT = process.env.OUT || '/tmp/songs-out';
const LIST = { setup: true, moods: ['Happy', 'Chill', 'Romantic', 'Epic', 'Cinematic', 'World', 'Classical', 'Dreamy', 'Fun', 'Jazz', 'Electronic', 'More'], sources: { freepd: { name: 'FreePD', artist: 'FreePD (Kevin MacLeod and others)', licence: 'CC0 1.0 (public domain)', licenceUrl: 'https://creativecommons.org/publicdomain/zero/1.0/', credit: false } },
  tracks: [{ id: 'fp-happy-whistling', t: 'Happy Whistling', m: 'Happy', src: 'freepd' }, { id: 'fp-sunny-day', t: 'Sunny Day', m: 'Happy', src: 'freepd' }, { id: 'fp-lazy-afternoon', t: 'Lazy Afternoon', m: 'Chill', src: 'freepd' }] };
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.wasm': 'application/wasm', '.png': 'image/png', '.svg': 'image/svg+xml' };
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x');
  if (u.pathname === '/api/songs') { r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify(LIST)); }
  if (u.pathname === '/api/song') { const b = fs.readFileSync('/tmp/songfx/song.wav'); r.writeHead(200, { 'content-type': 'audio/mpeg', 'content-length': b.length }); return r.end(b); }
  if (u.pathname.startsWith('/api/')) { r.writeHead(404, { 'content-type': 'application/json' }); return r.end('{"error":"not found"}'); }
  const f = path.join(__dirname, '../public', u.pathname === '/' ? 'index.html' : decodeURIComponent(u.pathname));
  if (!f.startsWith(path.join(__dirname, '../public')) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) { r.writeHead(404); return r.end(); }
  r.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(r);
});
(async () => {
  fs.mkdirSync(OUT, { recursive: true }); await new Promise(r => srv.listen(8097, r));
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, permissions: ['clipboard-read', 'clipboard-write'] }), page = await ctx.newPage();
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  try {
    await page.goto('http://localhost:8097/index.html'); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
    await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
    const photos = fs.readdirSync('/tmp/story/beach').filter(f => /\.jpg$/.test(f)).slice(0, 10).map(f => path.join('/tmp/story/beach', f));
    await page.setInputFiles('#picker', photos);
    await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, photos.length, { timeout: 90000 });
    await page.click('#createBtn');
    await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
    if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
    await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
    await page.evaluate(() => { TripEdit.S.project.settings.sound = 'music'; TripEdit.refresh(); });
    const sel = page.locator('select[data-chg=style]').first(); await sel.waitFor();
    if (!(await sel.locator('option[value=lib]').count())) fail('no "Free song library" option in the track list');
    if (!(await page.locator('[data-act=songLib]').count())) fail('no "Browse free songs" link');
    await sel.scrollIntoViewIfNeeded(); await sel.selectOption('lib');
    await page.waitForSelector('.slrow'); await page.waitForTimeout(200);
    if ((await page.locator('.slrow').count()) !== 3) fail('expected 3 songs');
    await page.screenshot({ path: OUT + '/library.png' });
    const cut = await page.evaluate(() => [...document.querySelectorAll('.slmoods .chip')].filter(c => c.scrollWidth > c.clientWidth + 1 || c.getBoundingClientRect().right > c.parentElement.getBoundingClientRect().right + 1).map(c => c.textContent));
    if (cut.length) fail('mood chips cut off: ' + cut.join(', '));
    await page.click('.slmoods [data-m=Chill]'); if ((await page.locator('.slrow').count()) !== 1) fail('mood filter');
    await page.click('.slmoods [data-m=""]'); await page.fill('#slQ', 'sunny'); if ((await page.locator('.slrow').count()) !== 1) fail('search');
    await page.fill('#slQ', ''); await page.dispatchEvent('#slQ', 'input');
    await page.click('.slrow [data-sl=play][data-id=fp-happy-whistling]'); await page.waitForTimeout(400);
    if ((await page.locator('.slrow [data-sl=play][data-id=fp-happy-whistling]').textContent()).trim() !== '■') fail('preview did not start');
    await page.click('.slrow [data-sl=use][data-id=fp-happy-whistling]');
    await page.waitForFunction(() => TripEdit.S.project.settings.songLib?.id === 'fp-happy-whistling' && TripEdit.S.project.settings.songBpm, null, { timeout: 15000 });
    const st = await page.evaluate(() => { const s = TripEdit.S.project.settings; return { style: s.style, name: s.songName, bpm: Math.round(s.songBpm), hidden: document.querySelector('#dlg').hidden }; });
    console.log('trip song', JSON.stringify(st));
    if (st.style !== 'own' || st.name !== 'Happy Whistling' || !st.hidden) fail('song not applied ' + JSON.stringify(st));
    if (Math.abs(st.bpm - 120) > 3 && Math.abs(st.bpm - 60) > 2 && Math.abs(st.bpm - 240) > 4) fail('beat not found: ' + st.bpm);
    const note = await page.locator('text=Music: Happy Whistling').first().textContent().catch(() => ''); if (!/FreePD \(public domain\)/.test(note)) fail('credit note missing: ' + note);
    await page.locator('select[data-chg=style]').first().scrollIntoViewIfNeeded(); await page.screenshot({ path: OUT + '/trip-picked.png' });
    const cap = await page.evaluate(() => TripEdit.postCaption ? TripEdit.postCaption('story') : null);
    console.log('caption', JSON.stringify(cap)); if (cap !== null && !/Music: Happy Whistling/.test(cap)) fail('caption has no credit');
    // own file afterwards clears the library credit
    await page.evaluate(async () => { const r = await fetch('/api/song?id=x'); await TripEdit.useSong(new File([await r.blob()], 'mine.wav'), null); });
    if (await page.evaluate(() => TripEdit.S.project.settings.songLib)) fail('own song kept the library credit');

    // Reel Studio
    await page.evaluate(() => TripEdit.A.studio()); await page.waitForSelector('select[data-k=music]');
    await page.selectOption('select[data-k=music]', 'lib'); await page.waitForSelector('.slrow');
    await page.click('.slrow [data-sl=use][data-id=fp-lazy-afternoon]');
    await page.waitForFunction(() => TripEdit.V.music?.lib?.id === 'fp-lazy-afternoon' && TripEdit.V.opt.music === 'own', null, { timeout: 15000 });
    const vt = await page.evaluate(() => TripEdit.vPostCopy(null, null, 'instagram')); console.log('studio post', JSON.stringify(vt));
    if (!/Music: Lazy Afternoon · FreePD/.test(vt)) fail('studio post text has no credit');
    await page.screenshot({ path: OUT + '/studio.png' });
  } catch (e) { fail(e.message); await page.screenshot({ path: OUT + '/error.png' }).catch(() => {}); }
  if (errs.length) fail('page errors: ' + errs.join(' | '));
  await b.close(); srv.close(); console.log(process.exitCode ? 'FAILED' : 'PASS');
})();
