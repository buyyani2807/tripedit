// The owner's private dashboard, served at /admin by the Worker (it is not in public/ and nothing links to it).
// The page holds no data: everything comes from /api/admin/*, which needs the ADMIN_TOKEN secret.
export const ADMIN_HTML = `<!DOCTYPE html>
<html lang="en"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="robots" content="noindex,nofollow"><meta name="referrer" content="no-referrer">
<meta name="theme-color" content="#0b0c12">
<title>TripEdit admin</title>
<link rel="icon" href="/favicon.ico">
<style>
@font-face{font-family:'Jakarta';font-display:swap;font-weight:200 800;src:url('/fonts/plus-jakarta-sans-latin-wght-normal.woff2') format('woff2')}
@font-face{font-family:'Inter';font-display:swap;font-weight:100 900;src:url('/fonts/inter-latin-wght-normal.woff2') format('woff2')}
:root{--bg:#0b0c12;--bg2:#10121a;--card:#161925;--card2:#1d2130;--line:#2a2f42;--ink:#f3f4f8;--mute:#9aa1b8;--teal:#2fe0c2;--coral:#ff4f7b;--amber:#ffb03a;--ok:#5fd39a;--warn:#ffb067;
--grad:linear-gradient(120deg,#ffb03a 0%,#ff4f7b 52%,#a35bff 100%);--glow:0 10px 30px -10px rgba(255,79,123,.55);--shadow:0 18px 40px -18px rgba(0,0,0,.8);
--ui:"Inter",system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;--display:"Jakarta","Inter",system-ui,sans-serif}
*{box-sizing:border-box}html,body{margin:0;background:var(--bg);color:var(--ink);font:15px/1.45 var(--ui);-webkit-font-smoothing:antialiased}
body{background:radial-gradient(900px 500px at 85% -10%,rgba(163,91,255,.16),transparent 60%),radial-gradient(700px 400px at -10% 0,rgba(255,176,58,.10),transparent 60%),var(--bg);min-height:100vh}
.wrap{max-width:1080px;margin:0 auto;padding:20px 16px 60px}
h1,h2{font-family:var(--display);letter-spacing:-.01em;margin:0}h1{font-size:22px;font-weight:750}h2{font-size:16px;font-weight:700;margin-bottom:12px}
.brand{display:flex;align-items:center;gap:10px}.dot{width:28px;height:28px;border-radius:9px;background:var(--grad);box-shadow:var(--glow)}
.badge{font:600 11px/1 var(--ui);color:var(--mute);border:1px solid var(--line);border-radius:99px;padding:5px 9px;text-transform:uppercase;letter-spacing:.06em}
.top{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:20px;flex-wrap:wrap}.row{display:flex;gap:8px;align-items:center;flex-wrap:wrap}
.card{background:linear-gradient(180deg,var(--card),var(--bg2));border:1px solid var(--line);border-radius:18px;padding:18px;box-shadow:var(--shadow)}
.grid{display:grid;gap:14px}.tiles{grid-template-columns:repeat(4,1fr)}.two{grid-template-columns:1fr 1fr}
@media(max-width:820px){.tiles{grid-template-columns:1fr 1fr}.two{grid-template-columns:1fr}}
.k{color:var(--mute);font-size:12.5px;font-weight:600}.v{font:750 28px/1.1 var(--display);margin-top:6px;font-variant-numeric:tabular-nums}.s{color:var(--mute);font-size:12.5px;margin-top:4px}
.meter{height:8px;border-radius:99px;background:var(--card2);margin-top:10px;overflow:hidden}.meter i{display:block;height:100%;border-radius:99px;background:var(--ok)}
.status{display:inline-flex;align-items:center;gap:6px;font-weight:650;font-size:12.5px;margin-top:8px}.status b{width:8px;height:8px;border-radius:50%;display:inline-block}
button,.btn{font:650 14px/1 var(--ui);color:var(--ink);background:var(--card2);border:1px solid var(--line);border-radius:12px;padding:11px 14px;cursor:pointer}
button:hover{border-color:#3a4160}button.primary{background:var(--grad);border:0;color:#1a0d14;box-shadow:var(--glow)}button.danger{color:#ffd0dc;border-color:#5a2a3a}
button:focus-visible,input:focus-visible,select:focus-visible{outline:2px solid var(--teal);outline-offset:2px}
input,select{font:500 15px var(--ui);color:var(--ink);background:var(--bg2);border:1px solid var(--line);border-radius:12px;padding:11px 12px}
input[type=checkbox]{width:18px;height:18px;padding:0;accent-color:#ff4f7b}
.login{max-width:400px;margin:12vh auto 0}.login p{color:var(--mute);margin:8px 0 16px}.login input[type=password]{width:100%}
.err{color:#ff8fab;font-size:13.5px;min-height:18px;margin-top:10px}
table{width:100%;border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:9px 8px;border-bottom:1px solid var(--line);font-size:13.5px}
th{color:var(--mute);font-weight:600;font-size:12px}td.n,th.n{text-align:right}tr:last-child td{border-bottom:0}.scroll{max-height:360px;overflow:auto}
.muted{color:var(--mute)}.small{font-size:12.5px}.mono{font-family:ui-monospace,SFMono-Regular,Menlo,monospace;font-size:12.5px}
.chart{position:relative}.chart svg{display:block;width:100%;height:220px}.tip{position:absolute;pointer-events:none;background:#0f111a;border:1px solid var(--line);border-radius:10px;padding:8px 10px;font-size:12.5px;white-space:nowrap;box-shadow:var(--shadow);transform:translate(-50%,-110%)}
.legend{display:flex;gap:14px;color:var(--mute);font-size:12.5px;margin-top:8px}.legend span{display:inline-flex;align-items:center;gap:6px}.sw{width:12px;height:12px;border-radius:3px;background:var(--amber)}.sw.cap{height:0;border-top:2px dashed var(--coral);border-radius:0}
@media(max-width:560px){.hm{display:none}}#daily td{white-space:nowrap}
.note{color:var(--mute);font-size:12.5px;margin-top:18px}[hidden]{display:none!important}
</style></head><body><div class="wrap">

<section id="login" class="login card" hidden>
  <div class="brand" style="margin-bottom:6px"><span class="dot"></span><h1>TripEdit admin</h1></div>
  <p>Only for the owner. Enter the admin password you saved in Cloudflare as <span class="mono">ADMIN_TOKEN</span>.</p>
  <form id="lf"><input id="tok" type="password" autocomplete="current-password" placeholder="Admin password" required>
  <label class="row small muted" style="margin:12px 0 14px"><input id="rem" type="checkbox" checked> Remember on this device</label>
  <button class="primary" style="width:100%">Open dashboard</button></form>
  <div id="lerr" class="err" role="alert"></div>
</section>

<main id="app" hidden>
  <div class="top">
    <div class="brand"><span class="dot"></span><h1>AI usage</h1><span class="badge">Admin only</span></div>
    <div class="row"><select id="days" aria-label="Period"><option value="7">Last 7 days</option><option value="30" selected>Last 30 days</option><option value="90">Last 90 days</option></select>
    <button id="refresh">Refresh</button><button id="out">Sign out</button></div>
  </div>
  <div id="warn" class="card err" style="margin-bottom:14px" hidden></div>

  <div class="grid tiles">
    <div class="card"><div class="k">Spent today (estimate)</div><div class="v" id="tSpent">–</div><div class="s" id="tCap"></div><div class="meter"><i id="tMeter" style="width:0"></i></div><div class="status" id="tStatus"></div></div>
    <div class="card"><div class="k">AI edits today</div><div class="v" id="tCalls">–</div><div class="s" id="tCallsS"></div></div>
    <div class="card"><div class="k">Credits used today</div><div class="v" id="tCredits">–</div><div class="s">Subscriber credits (tester edits use none)</div></div>
    <div class="card"><div class="k">Stopped by the cap today</div><div class="v" id="tBlocked">–</div><div class="s">Edits refused because the limit was hit</div></div>
  </div>

  <div class="grid two" style="margin-top:14px">
    <div class="card"><h2>Daily spending cap</h2>
      <div class="muted small" id="capSrc"></div>
      <form id="cf" class="row" style="margin-top:12px"><span style="font-weight:700">$</span><input id="capIn" type="number" min="0" max="1000" step="0.5" inputmode="decimal" style="width:120px" aria-label="Daily cap in US dollars"><button class="primary">Save cap</button></form>
      <div class="row" style="margin-top:10px"><button id="pause" class="danger">Pause all AI ($0)</button><button id="reset">Use default</button></div>
      <div id="cmsg" class="small muted" style="margin-top:10px" role="status"></div>
    </div>
    <div class="card"><h2>AI videos (own daily cap)</h2>
      <div class="muted small" id="vSrc"></div>
      <div class="row" style="margin-top:10px;gap:18px"><div><div class="k">Clips today</div><div class="v" id="vClips">–</div></div><div><div class="k">Spent today</div><div class="v" id="vSpent">–</div></div></div>
      <div class="meter"><i id="vMeter" style="width:0"></i></div>
      <form id="vf" class="row" style="margin-top:12px"><span style="font-weight:700">$</span><input id="vcapIn" type="number" min="0" max="1000" step="0.5" inputmode="decimal" style="width:120px" aria-label="Daily AI video cap in US dollars"><button class="primary">Save video cap</button><button type="button" id="vreset">Use default</button></form>
      <div id="vmsg" class="small muted" style="margin-top:10px" role="status"></div>
    </div>
  </div>
  <div class="grid two" style="margin-top:14px">
    <div class="card"><h2>By edit type</h2><table><thead><tr><th>Edit</th><th class="n">Edits</th><th class="n">Est. cost</th></tr></thead><tbody id="ops"></tbody></table></div>
  </div>

  <div class="card" style="margin-top:14px"><h2 id="chartT">Estimated AI spend per day</h2>
    <div class="chart" id="chart"></div>
    <div class="legend"><span><i class="sw"></i>Estimated spend</span><span><i class="sw cap"></i>Today’s cap</span></div>
  </div>

  <div class="grid two" style="margin-top:14px">
    <div class="card"><h2>Top users today</h2><div class="scroll"><table><thead><tr><th>User</th><th class="n">Edits</th><th class="n">Credits</th><th class="n">Est. cost</th></tr></thead><tbody id="uToday"></tbody></table></div></div>
    <div class="card"><h2 id="uPT">Top users, last 30 days</h2><div class="scroll"><table><thead><tr><th>User</th><th class="n">Edits</th><th class="n">Credits</th><th class="n">Est. cost</th></tr></thead><tbody id="uPeriod"></tbody></table></div></div>
  </div>

  <div class="card" style="margin-top:14px"><h2>Day by day</h2><div class="scroll"><table><thead><tr><th>Day</th><th class="n">Edits</th><th class="n hm">Worked</th><th class="n hm">Failed</th><th class="n">Stopped</th><th class="n">Credits</th><th class="n">Est. cost</th></tr></thead><tbody id="daily"></tbody></table></div></div>

  <div class="card" style="margin-top:14px"><h2>Trend templates</h2>
    <div class="muted small">“This week” in Reel Studio updates itself every Monday: festivals that are on or coming up, plus a rotating pick of trends. Tick Feature to put a template first, or Hide to take it out. The app picks up changes within about 15 minutes, with no new release.</div>
    <div id="tplWeek" class="small" style="margin:10px 0"></div>
    <div class="scroll"><table><thead><tr><th>Template</th><th>Pack</th><th class="n">Feature</th><th class="n">Hide</th></tr></thead><tbody id="tplRows"></tbody></table></div>
    <details style="margin-top:10px"><summary class="small">Add or replace templates (advanced)</summary><p class="small muted">Paste a JSON list of templates in the format described at the top of functions/_lib/templates.js. One with an existing id replaces it. Music must be one of TripEdit’s own tracks.</p><textarea id="tplAdd" rows="6" style="width:100%;font-family:ui-monospace,monospace;font-size:12px" spellcheck="false"></textarea></details>
    <div class="row" style="margin-top:10px"><button id="tplSave" class="primary">Save templates</button><button id="tplReset">Undo all changes</button></div>
    <div id="tmsg" class="small muted" role="status" style="margin-top:8px"></div>
  </div>

  <div class="card" style="margin-top:14px"><h2>Print prices (Gelato)</h2>
    <div class="muted small">What Gelato charges for one copy, delivered to a postcode, and which country prints it. Customers can’t order yet; this is for setting prices.</div>
    <div class="row" style="margin-top:10px"><select id="prProd"><option value="sq">Photo book 20 × 20 cm</option><option value="pt">Photo book 21 × 28 cm</option><option value="cal">A4 wall calendar</option></select>
      <select id="prPages"><option>24</option><option>32</option><option>40</option><option>48</option><option>60</option></select>
      <input id="prPin" value="560001" size="8" aria-label="Postcode"><button id="prGo" class="primary">Check price</button></div>
    <div id="prOut" class="small" role="status" style="margin-top:8px"></div>
  </div>

  <p class="note">Days run midnight to midnight India time. Costs are estimates from Stability AI list prices (failed edits are not counted); your Comfy account (platform.comfy.org → Billing) shows the exact bill. Users are shown by their Stripe customer id; “tester” is anyone using the tester code. No photos or prompts are stored.</p>
</main>
</div>
<script>
(function () {
  var last = null, KEY = 'tripedit:admin', $ = function (id) { return document.getElementById(id); };
  var token = sessionStorage.getItem(KEY) || localStorage.getItem(KEY) || '';
  var usd = function (v) { v = +v || 0; return '$' + (v >= 100 ? v.toFixed(0) : v.toFixed(2)); };
  var int = function (v) { return (+v || 0).toLocaleString('en-IN'); };
  var esc = function (s) { var d = document.createElement('div'); d.textContent = String(s); return d.innerHTML; };
  var short = function (u) { return u.length > 16 ? u.slice(0, 8) + '…' + u.slice(-5) : u; };
  var OPS = { remove: 'Remove object', replace: 'Replace object', background: 'New background', expand: 'Expand photo', upscale: 'Upscale', restore: 'Restore old photo', aistyle: 'AI art style', sky: 'Sky swap', video: 'AI video (5 s clip)' };

  function api(path, body) {
    return fetch('/api/admin/' + path, { method: body ? 'POST' : 'GET', headers: Object.assign({ authorization: 'Bearer ' + token }, body ? { 'content-type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined, cache: 'no-store' })
      .then(function (r) { return r.json().catch(function () { return {}; }).then(function (j) { if (!r.ok) { var e = new Error(j.error || ('Error ' + r.status)); e.status = r.status; throw e; } return j; }); });
  }
  function showLogin(msg) { $('app').hidden = true; $('login').hidden = false; $('lerr').textContent = msg || ''; $('tok').focus(); }
  function forget() { token = ''; sessionStorage.removeItem(KEY); localStorage.removeItem(KEY); }

  function load() {
    $('refresh').disabled = true;
    return api('usage?days=' + $('days').value).then(render, function (e) {
      if (e.status === 401 || e.status === 404) { forget(); showLogin(e.status === 404 ? 'The admin password isn’t set up on this site yet (ADMIN_TOKEN).' : 'That password didn’t work.'); }
      else { $('login').hidden = true; $('app').hidden = false; $('warn').hidden = false; $('warn').textContent = e.message; }
    }).then(function () { $('refresh').disabled = false; });
  }

  function render(s) {
    $('login').hidden = true; $('app').hidden = false; $('warn').hidden = true; if (!tplOnce) { tplOnce = true; loadTpl(); }
    var byDay = {}; s.daily.forEach(function (d) { byDay[d.day] = d; });
    var t = byDay[s.today] || { calls: 0, ok: 0, failed: 0, blocked: 0, credits: 0, cost: 0 };
    var pct = s.cap > 0 ? Math.min(100, t.cost / s.cap * 100) : 100, hit = t.blocked > 0 || t.cost >= s.cap;
    $('tSpent').textContent = usd(t.cost); $('tCap').textContent = s.cap > 0 ? 'of ' + usd(s.cap) + ' daily cap' : 'AI is paused (cap $0)';
    var st = hit ? ['#ff4f7b', s.cap > 0 ? 'Cap reached: AI stopped for today' : 'Paused'] : pct >= 75 ? ['#ffb067', 'Close to the cap'] : ['#5fd39a', 'Under the cap'];
    $('tMeter').style.width = pct + '%'; $('tMeter').style.background = st[0];
    $('tStatus').innerHTML = '<b style="background:' + st[0] + '"></b>' + esc(st[1]);
    $('tCalls').textContent = int(t.calls); $('tCallsS').textContent = int(t.ok) + ' worked, ' + int(t.failed) + ' failed (not charged)';
    $('tCredits').textContent = int(t.credits); $('tBlocked').textContent = int(t.blocked);
    if (!s.aiOn) { $('warn').hidden = false; $('warn').textContent = 'Premium AI is switched off on this site (no COMFY_API_KEY), so there will be no AI spend.'; }

    $('capSrc').textContent = 'Now ' + usd(s.cap) + ' a day. ' + (s.capOverride !== null ? 'Set on this dashboard.' : s.envCap !== null ? 'From the AI_DAILY_CAP_USD setting in Cloudflare.' : 'Built-in default.') + ' When today’s estimated spend reaches it, new AI edits are refused with a friendly message until midnight India time.';
    if (document.activeElement !== $('capIn')) $('capIn').value = s.cap;
    var v = s.video || { cap: 0, spentToday: 0, clipsToday: 0, capOverride: null, envCap: null };
    $('vSrc').textContent = 'Now ' + usd(v.cap) + ' a day (' + (v.capOverride !== null ? 'set on this dashboard' : v.envCap !== null ? 'from the AI_VIDEO_DAILY_CAP_USD setting' : 'built-in default') + '), about ' + Math.floor(v.cap / 0.12) + ' clips at ~$0.11 each. Separate from the photo-edit cap above; the spend tiles and chart include both.';
    $('vClips').textContent = int(v.clipsToday); $('vSpent').textContent = usd(v.spentToday); $('vMeter').style.width = (v.cap > 0 ? Math.min(100, v.spentToday / v.cap * 100) : 100) + '%';
    if (document.activeElement !== $('vcapIn')) $('vcapIn').value = v.cap;

    $('ops').innerHTML = s.ops.length ? s.ops.map(function (o) { return '<tr><td>' + esc(OPS[o.op] || o.op) + '</td><td class="n">' + int(o.calls) + '</td><td class="n">' + usd(o.cost) + '</td></tr>'; }).join('') : '<tr><td colspan="3" class="muted">No AI edits yet</td></tr>';
    var urow = function (u) { return '<tr><td class="mono" title="' + esc(u.user) + '">' + esc(short(u.user)) + '</td><td class="n">' + int(u.calls) + '</td><td class="n">' + int(u.credits) + '</td><td class="n">' + usd(u.cost) + '</td></tr>'; };
    var none = '<tr><td colspan="4" class="muted">Nobody yet</td></tr>';
    $('uToday').innerHTML = s.usersToday.length ? s.usersToday.map(urow).join('') : none;
    $('uPT').textContent = 'Top users, last ' + s.days + ' days (' + int(s.activeUsers) + ' in all)';
    $('uPeriod').innerHTML = s.usersPeriod.length ? s.usersPeriod.map(urow).join('') : none;

    var all = [], d0 = Date.parse(s.from + 'T12:00:00Z');
    for (var i = 0; i < s.days; i++) { var k = new Date(d0 + i * 864e5).toISOString().slice(0, 10); all.push(byDay[k] || { day: k, calls: 0, ok: 0, failed: 0, blocked: 0, credits: 0, cost: 0 }); }
    $('daily').innerHTML = all.slice().reverse().map(function (d) { return '<tr><td>' + esc(fmtDay(d.day)) + '</td><td class="n">' + int(d.calls) + '</td><td class="n hm">' + int(d.ok) + '</td><td class="n hm">' + int(d.failed) + '</td><td class="n">' + int(d.blocked) + '</td><td class="n">' + int(d.credits) + '</td><td class="n">' + usd(d.cost) + '</td></tr>'; }).join('');
    $('chartT').textContent = 'Estimated AI spend per day, last ' + s.days + ' days';
    last = [all, s.cap]; chart(all, s.cap);
  }
  function fmtDay(k) { return new Date(k + 'T12:00:00Z').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' }); }

  function chart(days, cap) {
    var el = $('chart'), W = Math.max(320, el.clientWidth || 600), H = 220, L = 44, R = 8, T = 12, B = 26;
    var max = Math.max(cap, 0.01); days.forEach(function (d) { max = Math.max(max, d.cost); }); max *= 1.1;
    var n = days.length, slot = (W - L - R) / n, bw = Math.max(2, slot - 2), y = function (v) { return T + (H - T - B) * (1 - v / max); };
    var svg = '<svg viewBox="0 0 ' + W + ' ' + H + '" role="img" aria-label="Estimated AI spend per day"><g font-size="11" fill="#9aa1b8">';
    [0, .5, 1].forEach(function (f) { var v = max / 1.1 * f, yy = y(v); svg += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + yy + '" y2="' + yy + '" stroke="#2a2f42" stroke-width="1"/><text x="' + (L - 6) + '" y="' + (yy + 4) + '" text-anchor="end">' + usd(v) + '</text>'; });
    days.forEach(function (d, i) {
      var x = L + i * slot + 1, h = Math.max(0, y(0) - y(d.cost)), r = Math.min(4, bw / 2, h);
      if (h > 0.5) svg += '<path d="M' + x + ' ' + y(0) + 'V' + (y(0) - h + r) + 'q0 -' + r + ' ' + r + ' -' + r + 'H' + (x + bw - r) + 'q' + r + ' 0 ' + r + ' ' + r + 'V' + y(0) + 'Z" fill="#ffb03a"/>';
      if (n <= 31 ? i % Math.ceil(n / 7) === 0 : i % 15 === 0) svg += '<text x="' + (x + bw / 2) + '" y="' + (H - 8) + '" text-anchor="middle">' + esc(fmtDay(d.day).replace(/^\\w+,?\\s*/, '')) + '</text>';
      svg += '<rect data-i="' + i + '" x="' + (L + i * slot) + '" y="' + T + '" width="' + slot + '" height="' + (H - T - B) + '" fill="transparent"/>';
    });
    if (cap > 0) svg += '<line x1="' + L + '" x2="' + (W - R) + '" y1="' + y(cap) + '" y2="' + y(cap) + '" stroke="#ff4f7b" stroke-width="2" stroke-dasharray="5 4"/>';
    svg += '</g></svg><div class="tip" hidden></div>';
    el.innerHTML = svg;
    var tip = el.querySelector('.tip');
    el.querySelector('svg').addEventListener('pointermove', function (e) {
      var i = e.target.getAttribute && e.target.getAttribute('data-i'); if (i === null || i === undefined) { tip.hidden = true; return; }
      var d = days[+i], box = el.getBoundingClientRect();
      tip.innerHTML = '<b>' + esc(fmtDay(d.day)) + '</b><br>' + usd(d.cost) + ' · ' + int(d.calls) + ' edits' + (d.blocked ? ' · ' + int(d.blocked) + ' stopped' : '');
      tip.style.left = (e.clientX - box.left) + 'px'; tip.style.top = (e.clientY - box.top) + 'px'; tip.hidden = false;
    });
    el.querySelector('svg').addEventListener('pointerleave', function () { tip.hidden = true; });
  }

  var TPACK = { trend: 'Trend', fest: 'Festival', college: 'College', dump: 'Photo dump' }, tplOnce = false;
  function loadTpl() { return api('templates').then(renderTpl, function (e) { $('tmsg').textContent = e.message; }); }
  function renderTpl(t) {
    var byId = {}; t.list.forEach(function (x) { byId[x.id] = x; });
    $('tplWeek').innerHTML = '<b>This week:</b> ' + t.week.map(function (id) { var x = byId[id]; return esc(x ? x.emoji + ' ' + x.name : id); }).join(' · ') + (t.envSet ? '<br><span class="muted">The TEMPLATES_JSON setting in Cloudflare also changes templates; changes saved here come on top of it.</span>' : '');
    $('tplRows').innerHTML = t.list.map(function (x) {
      return '<tr><td>' + esc(x.emoji + ' ' + x.name) + (x.builtin ? '' : ' <span class="badge">added</span>') + (t.soon.indexOf(x.id) >= 0 ? ' <span class="muted small">· on now or soon</span>' : '') + '</td><td>' + esc(TPACK[x.pack] || x.pack) + '</td>' +
        '<td class="n"><input type="checkbox" aria-label="Feature" data-f="' + esc(x.id) + '"' + (t.featured.indexOf(x.id) >= 0 ? ' checked' : '') + '></td><td class="n"><input type="checkbox" aria-label="Hide" data-h="' + esc(x.id) + '"' + (t.hidden.indexOf(x.id) >= 0 ? ' checked' : '') + '></td></tr>';
    }).join('');
    var add = (t.changes && t.changes.add) || []; $('tplAdd').value = add.length ? JSON.stringify(add, null, 1) : '';
  }
  function ticked(k) { return Array.prototype.map.call(document.querySelectorAll('#tplRows input[data-' + k + ']:checked'), function (i) { return i.getAttribute('data-' + k); }); }
  $('tplSave').addEventListener('click', function () {
    var add = [], txt = $('tplAdd').value.trim();
    if (txt) { try { add = JSON.parse(txt); if (!Array.isArray(add)) add = [add]; } catch (e) { $('tmsg').textContent = 'The templates box isn’t valid JSON: ' + e.message; return; } }
    $('tmsg').textContent = 'Saving…';
    api('templates', { featured: ticked('f'), hidden: ticked('h'), add: add }).then(function (r) { renderTpl(r); $('tmsg').textContent = 'Saved. Reel Studio shows it within about 15 minutes.'; }, function (e) { $('tmsg').textContent = e.message; });
  });
  $('prGo').addEventListener('click', function () {
    $('prOut').textContent = 'Asking Gelato…';
    api('print', { product: $('prProd').value, pages: +$('prPages').value, postCode: $('prPin').value.trim() }).then(function (q) {
      var m = function (v) { return v == null ? '–' : q.currency + ' ' + (+v).toFixed(2); };
      $('prOut').innerHTML = '<b>' + esc(q.name) + (q.pages ? ', ' + q.pages + ' pages' : '') + '</b><br>Printing ' + m(q.productPrice) + ' · delivery ' + m(q.shipping) + ' · <b>total ' + m(q.total) + '</b><br>Printed in ' + esc(q.printedIn || '?') + (q.delivery ? ' · ' + esc(q.delivery.name) + ', ' + q.delivery.minDays + '–' + q.delivery.maxDays + ' days' : '');
    }, function (e) { $('prOut').textContent = e.message; });
  });
  $('tplReset').addEventListener('click', function () { if (!confirm('Undo every template change made on this dashboard?')) return; api('templates', { reset: true }).then(function (r) { renderTpl(r); $('tmsg').textContent = 'Back to the built-in templates.'; }, function (e) { $('tmsg').textContent = e.message; }); });

  function saveCap(v) {
    $('cmsg').textContent = 'Saving…';
    api('cap', { cap: v }).then(function (r) { $('cmsg').textContent = r.cap === null ? 'Back to the default cap.' : r.cap === 0 ? 'All AI edits are paused until you raise the cap.' : 'Saved: ' + usd(r.cap) + ' a day.'; return load(); }, function (e) { $('cmsg').textContent = e.message; });
  }
  function saveVcap(v) {
    $('vmsg').textContent = 'Saving…';
    api('cap', { cap: v, video: true }).then(function (r) { $('vmsg').textContent = r.cap === null ? 'Back to the default video cap.' : r.cap === 0 ? 'AI videos are paused until you raise the cap.' : 'Saved: ' + usd(r.cap) + ' a day for videos.'; return load(); }, function (e) { $('vmsg').textContent = e.message; });
  }
  $('vf').addEventListener('submit', function (e) { e.preventDefault(); var v = parseFloat($('vcapIn').value); if (!(v >= 0)) { $('vmsg').textContent = 'Enter an amount in dollars.'; return; } saveVcap(v); });
  $('vreset').addEventListener('click', function () { saveVcap(null); });
  $('lf').addEventListener('submit', function (e) { e.preventDefault(); forget(); token = $('tok').value.trim(); ($('rem').checked ? localStorage : sessionStorage).setItem(KEY, token); $('tok').value = ''; load(); });
  $('cf').addEventListener('submit', function (e) { e.preventDefault(); var v = parseFloat($('capIn').value); if (!(v >= 0)) { $('cmsg').textContent = 'Enter an amount in dollars.'; return; } saveCap(v); });
  $('pause').addEventListener('click', function () { if (confirm('Pause all Premium AI edits for everyone until you raise the cap?')) saveCap(0); });
  $('reset').addEventListener('click', function () { saveCap(null); });
  $('refresh').addEventListener('click', load); $('days').addEventListener('change', load);
  $('out').addEventListener('click', function () { forget(); showLogin(''); });
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (last && !$('app').hidden) chart(last[0], last[1]); }, 200); });
  if (token) load(); else showLogin('');
})();
</script></body></html>
`;
