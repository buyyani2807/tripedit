// Sound moments: laughter, a spoken line, sea waves and a cheer are found in clips (a steady hum is not); the person can
// rename, mute and listen to each; the reel holds the moment's part of the clip; in the preview the clip sound plays
// over kept moments while the music dips (ducking), and returns to full on photos; muting a moment brings the music back;
// voice cleanup plays without errors; the reel still exports.
// Needs the 8091 server (python3 -m http.server 8091 -d public) and fixtures:
//   python3 test/make_story.py /tmp/story && python3 test/make_sound.py /tmp/sound
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), URL = 'http://localhost:8091/index.html', OUT = process.env.OUT || '/tmp/snd-out';
const EXPORT = process.env.EXPORT !== '0';
(async () => {
  fs.mkdirSync(OUT, { recursive: true });
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [], fail = m => { console.log('FAIL ' + m); process.exitCode = 1; };
  const page = await b.newPage({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => errs.push(e.message)); page.on('console', m => { if (m.type() === 'error' && !/^INFO:|Failed to load resource/.test(m.text())) errs.push(m.text()); });
  await page.goto(URL); await page.waitForFunction(() => window.TripEdit && TripEdit.S.view, null, { timeout: 30000 });
  await page.evaluate(() => TripEdit.A.newTrip()); await page.waitForSelector('#picker', { state: 'attached' });
  const photos = fs.readdirSync('/tmp/story/beach').filter(f => /\.jpg$/.test(f)).slice(0, 14).map(f => path.join('/tmp/story/beach', f));
  const clips = fs.readdirSync('/tmp/sound').filter(f => /\.webm$/.test(f)).map(f => path.join('/tmp/sound', f));
  await page.setInputFiles('#picker', [...photos, ...clips]);
  await page.waitForFunction(n => TripEdit.S.project.items.filter(i => i.status === 'done' || i.status === 'error').length === n && !TripEdit.S.running, photos.length + clips.length, { timeout: 90000 });
  await page.waitForFunction(() => TripEdit.S.project.items.filter(i => i.type === 'video').every(i => i.au || i.auErr) && !TripEdit.S.sndRun, null, { timeout: 90000 });
  const found = await page.evaluate(() => Object.fromEntries(TripEdit.S.project.items.filter(i => i.type === 'video').map(i => [i.name, (i.au?.ev || []).map(e => e.k)])));
  console.log('moments', JSON.stringify(found));
  const want = { laugh: 'laugh', speech: 'speech', waves: 'nature', crowd: 'crowd' };
  for (const [n, ks] of Object.entries(found)) { const w = Object.entries(want).find(([k]) => n.includes(k)); if (w && !ks.includes(w[1])) fail(`${n}: expected ${w[1]}, got ${ks}`); if (n.includes('hum') && ks.length) fail(`hum clip has moments: ${ks}`); }

  await page.click('#createBtn');
  await page.waitForFunction(() => ['best', 'review'].includes(TripEdit.S.view), null, { timeout: 10000 });
  if (await page.evaluate(() => TripEdit.S.view === 'best')) { await page.waitForFunction(() => !TripEdit.S.bestRun, null, { timeout: 120000 }); await page.click('[data-act=bestDone]'); }
  await page.waitForFunction(() => TripEdit.S.view === 'review' && TripEdit.S.project.reel?.segs.length, null, { timeout: 10000 });
  // the reel uses the clips with moments, and their window holds the moment
  const win = await page.evaluate(() => { const P = TripEdit.S.project; return P.reel.segs.map(s => { const it = TripEdit.itemById(s.id); if (it.type !== 'video') return null; const e = (it.au?.ev || []).find(x => TripEdit.sndOn(P, x)); return { n: it.name, in: s.in, dur: s.dur, e: e ? [e.k, e.t, e.d] : null, why: s.why }; }).filter(Boolean); });
  console.log('clips in reel', JSON.stringify(win));
  const lw = win.find(x => /laugh/.test(x.n)); if (!lw) fail('the laughing clip is not in the reel');
  else if (!(lw.in <= lw.e[1] + 0.05 && lw.in + lw.dur >= lw.e[1] + Math.min(lw.e[2], lw.dur) - 0.3)) fail('laugh window misses the laugh ' + JSON.stringify(lw));
  if (lw && !/laughter|Chosen to/.test(lw.why || '')) fail('laugh clip reason does not mention it: ' + lw.why);
  if (win.find(x => /hum/.test(x.n))) console.log('  (hum clip also used, as a plain clip)');

  // panel: rename, mute and listen
  await page.click('#sndDet summary'); await page.waitForSelector('.sndl');
  await page.evaluate(() => document.querySelector('#sndDet').scrollIntoView()); await page.screenshot({ path: `${OUT}/sound-panel.png` });
  const nRows = await page.$$eval('.snd', l => l.length); if (nRows < 4) fail('expected at least 4 moments listed, got ' + nRows);
  await page.click('.snd >> nth=0 >> [data-act=sndPlay]'); await page.waitForTimeout(800);
  const playing = await page.evaluate(() => !!TripEdit.S.sndPv && !TripEdit.S.sndPv.v.paused); if (!playing) fail('listening to a moment did not play');
  // rename the crowd guess
  const ci = await page.evaluate(() => [...document.querySelectorAll('.snd select')].findIndex(s => s.value === 'crowd'));
  if (ci >= 0) { await page.selectOption(`.snd >> nth=${ci} >> select`, 'other'); const k = await page.evaluate(i => TripEdit.sndAll(TripEdit.S.project)[i].e.k, ci); if (k !== 'other') fail('rename did not stick'); }

  // preview the mix: music dips while the laugh plays, full on photos
  const lawIdx = await page.evaluate(() => TripEdit.S.project.reel.segs.findIndex(s => /laugh/.test(TripEdit.itemById(s.id).name)));
  const sample = async () => {
    await page.click('#ppBtn'); const seen = { duck: [], full: [], clipOn: [] };
    for (let k = 0; k < 120; k++) {
      await page.waitForTimeout(250);
      const r = await page.evaluate(() => { const p = TripEdit.S.player; if (!p || !p.musicGain) return null; const s = p.tl[p.cur], d = p.done.get(p.cur); return { i: p.cur, snd: s?.snd, mg: p.musicGain.gain.value, vg: d?.gain ? d.gain.gain.value : null, vid: !!d?.v }; });
      if (!r) { if (k > 40) break; continue; }
      if (r.snd) { seen.duck.push(+r.mg.toFixed(2)); if (r.vg != null) seen.clipOn.push(+r.vg.toFixed(2)); } else if (!r.vid) seen.full.push(+r.mg.toFixed(2));
      if (r.i > lawIdx + 1 && seen.duck.length > 3) break;
    }
    if (await page.evaluate(() => !!TripEdit.S.player)) await page.click('#ppBtn');
    return seen;
  };
  const s1 = await sample();
  const mx = a => a.length ? Math.max(...a) : null, mn = a => a.length ? Math.min(...a) : null;
  console.log(`preview: music under moments min ${mn(s1.duck)}, on photos max ${mx(s1.full)}, clip sound over moments max ${mx(s1.clipOn)}`);
  if (!s1.duck.length || mn(s1.duck) > 0.4) fail('music did not dip under the sound moment');
  if (!s1.full.length || mx(s1.full) < 0.9) fail('music not at full level on photos');
  if (!s1.clipOn.length || mx(s1.clipOn) < 0.8) fail('clip sound not up over the moment');

  // mute every moment of the laughing clip: its part of the reel goes back to music only
  await page.evaluate(() => { const P = TripEdit.S.project; TripEdit.sndAll(P).filter(x => /laugh/.test(x.it.name)).forEach(x => { x.e.use = false; }); });
  const muted = await page.evaluate(() => { const P = TripEdit.S.project; return TripEdit.sndAll(P).filter(x => /laugh/.test(x.it.name)).every(x => !TripEdit.sndOn(P, x.e)); });
  if (!muted) fail('muting did not stick');
  await page.evaluate(() => { const P = TripEdit.S.project; TripEdit.sndAll(P).forEach(x => { delete x.e.use; }); });

  // voice cleanup on: preview still plays
  await page.check('[data-chg=voiceClean]'); await page.waitForTimeout(200);
  await page.click('#ppBtn'); await page.waitForTimeout(3000); await page.screenshot({ path: `${OUT}/sound-preview.png` }); await page.click('#ppBtn');

  if (EXPORT) {
    await page.click('[data-act=go][data-v=share]'); await page.waitForSelector('#mkReel');
    const txt = await page.textContent('.share .card'); if (!/sound moments kept/.test(txt)) fail('share card does not mention sound moments');
    await page.click('#mkReel');
    await page.waitForFunction(() => TripEdit.S.out?.reel, null, { timeout: 150000 });
    const sz = await page.evaluate(() => TripEdit.S.out.reel.blob.size); console.log(`exported ${(sz / 1e6).toFixed(1)} MB`); if (sz < 50000) fail('export too small');
  }
  console.log('ERRS', JSON.stringify(errs)); if (errs.length) process.exitCode = 1;
  await b.close();
})();
