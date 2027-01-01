// A finished TripEdit reel picked along with camera videos must stay out of the new reel (Jan 2027: a 1-minute reel ended in an
// old slideshow reel). Checks the file marker, the tag in a converted copy, that plain videos are never mistaken, and "Use it".
// Needs: python3 -m http.server 8091 -d public; ffmpeg; clips from test/make_action.sh in CLIPS (default /tmp/act).
// REELS = extra real TripEdit reels (comma separated) that must be recognised too.
const { chromium } = require('playwright'); const fs = require('fs'), path = require('path'), { execFileSync } = require('child_process');
const CLIPS = process.env.CLIPS || '/tmp/act', OUT = process.env.OUT || '/tmp/old-reel', BASE = process.env.BASE || 'http://localhost:8091'; fs.mkdirSync(OUT, { recursive: true });
const ok = (c, m) => { console.log(c ? 'ok:' : 'FAIL', m); if (!c) process.exitCode = 1; };
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] }), errs = [];
  const clips = fs.readdirSync(CLIPS).filter(f => f.endsWith('.webm')).sort().map(f => path.join(CLIPS, f));
  const open = async files => { const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage(); p.on('pageerror', e => errs.push(e.message)); await p.goto(BASE + '/index.html?nosw#studio'); await p.waitForSelector('#vpick', { state: 'attached' }); await p.evaluate(() => { window.TripEditWC = true; TripEdit.V.opt.preset = 'reels'; TripEdit.V.opt.music = 'dropit'; }); await p.setInputFiles('#vpick', files); await p.click('#vMakeBtn'); await p.waitForFunction(() => TripEdit.V.plan && !TripEdit.V.busy, null, { timeout: 120000 }); return p; };
  // make a real reel first
  const p1 = await open(clips.slice(0, 2)); await p1.evaluate(() => { TripEdit.V.opt.len = 10; TripEdit.V.plan = TripEdit.vPlan(); });
  const b64 = await p1.evaluate(async () => { await TripEdit.A.vExport(); const u = new Uint8Array(await TripEdit.V.out.blob.arrayBuffer()); let s = ''; for (let i = 0; i < u.length; i += 32768) s += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(s); }); await p1.context().close();
  const reel = path.join(OUT, 'my-reel.mp4'), conv = path.join(OUT, 'converted.webm'); fs.writeFileSync(reel, Buffer.from(b64, 'base64'));
  execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', reel, '-an', '-vf', 'scale=720:1280', '-c:v', 'libvpx', '-deadline', 'realtime', '-cpu-used', '8', '-b:v', '1200k', conv]);
  const olds = [reel, conv, ...(process.env.REELS || '').split(',').filter(Boolean)], p = await open([...clips, ...olds]);
  const r = await p.evaluate(() => { const V = TripEdit.V, go = () => { const q = TripEdit.vPlan(); return { used: [...new Set(q.segs.map(s => V.clips.find(c => c.id === s.clip).name))], total: q.total, notes: q.notes, short: Math.min(...q.segs.map(s => s.dur)) }; }; V.opt.len = 60; const all = V.clips.map(c => [c.name, !!c.reel, c.status]), a = go(); const c = V.clips.find(x => x.reel); if (!c) return { all, a, d: a, only: a }; c.useShut = true; const d = go(); c.useShut = false; const keep = V.clips; V.clips = V.clips.filter(x => x.reel); const only = go(); V.clips = keep; return { all, a, d, only, one: c.name }; });
  for (const f of olds) ok(r.all.find(x => x[0] === path.basename(f))?.[1], 'recognised: ' + path.basename(f));
  for (const f of clips) ok(!r.all.find(x => x[0] === path.basename(f))[1], 'left alone: ' + path.basename(f));
  ok(r.a.used.length === clips.length && !r.a.used.some(n => olds.map(f => path.basename(f)).includes(n)), `60 s reel uses only the camera videos (${r.a.total.toFixed(1)} s, shortest shot ${r.a.short.toFixed(1)} s)`);
  ok(/already (a )?finished TripEdit reel/.test(r.a.notes.join()), 'says so: ' + r.a.notes.join(' / ')); ok(r.d.used.includes(r.one), '“Use it” brings it back'); ok(r.only.used.length > 0, 'old reels alone still make a reel');
  ok(!errs.length, 'no page errors ' + errs.join(' | ')); await b.close();
})().catch(e => { console.log('FAIL', e.message); process.exit(1); });
