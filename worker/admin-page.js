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
@media(max-width:560px){.hm{display:none}}#daily td,#aRows td+td{white-space:nowrap}#aRows td:first-child{word-break:break-all}
.alert{border-radius:14px;padding:12px 14px;margin-bottom:10px;font-size:14px;border:1px solid}.alert.warn{background:rgba(255,176,103,.08);border-color:#6b4a22;color:#ffd7a8}.alert.hit{background:rgba(255,79,123,.09);border-color:#5a2a3a;color:#ffc2d1}
.lbl{display:block;color:var(--mute);font-size:12px;font-weight:600;margin:12px 0 6px}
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
  <div id="alerts" role="alert"></div>

  <div class="grid tiles">
    <div class="card"><div class="k">Spent today (estimate)</div><div class="v" id="tSpent">–</div><div class="s" id="tCap"></div><div class="meter"><i id="tMeter" style="width:0"></i></div><div class="status" id="tStatus"></div></div>
    <div class="card"><div class="k">AI edits today</div><div class="v" id="tCalls">–</div><div class="s" id="tCallsS"></div></div>
    <div class="card"><div class="k">Credits used today</div><div class="v" id="tCredits">–</div><div class="s">Subscriber credits (tester edits use none)</div></div>
    <div class="card"><div class="k">Refused today</div><div class="v" id="tBlocked">–</div><div class="s">Unpaid edits over a cap, or the emergency brake</div></div>
  </div>

  <div class="card" style="margin-top:14px" id="acctCard"><h2>Sign-ups</h2>
    <div class="grid tiles">
      <div><div class="k">Accounts in all</div><div class="v" id="aTotal">–</div><div class="s" id="aSplit"></div></div>
      <div><div class="k">New today</div><div class="v" id="aToday">–</div><div class="s">Since midnight India time</div></div>
      <div><div class="k">New, last 7 days</div><div class="v" id="aWeek">–</div><div class="s" id="aMonth"></div></div>
      <div><div class="k">Have a purchase</div><div class="v" id="aPaying">–</div><div class="s" id="aActive"></div></div>
    </div>
    <div id="aMsg" class="small muted" style="margin-top:10px" role="status"></div>
    <h2 style="margin-top:16px">Latest sign-ups</h2>
    <div class="scroll"><table><thead><tr><th>Email</th><th>With</th><th>Signed up</th><th class="hm">Last seen</th></tr></thead><tbody id="aRows"></tbody></table></div>
  </div>

  <div class="card" style="margin-top:14px" id="invCard"><h2>Invites (friend referrals)</h2>
    <div class="grid tiles">
      <div><div class="k">Friends joined by invite</div><div class="v" id="iAll">–</div><div class="s" id="iToday"></div></div>
      <div><div class="k">Joined, last 7 days</div><div class="v" id="iWeek">–</div><div class="s" id="iMonth"></div></div>
      <div><div class="k">Invite codes made</div><div class="v" id="iCodes">–</div><div class="s" id="iCodesS"></div></div>
      <div><div class="k">Free credits</div><div class="v" id="iBal">–</div><div class="s" id="iBalS"></div></div>
    </div>
    <div id="iMsg" class="small muted" style="margin-top:10px" role="status"></div>
    <h2 style="margin-top:16px">Top inviters</h2>
    <div class="scroll"><table><thead><tr><th>Invite code</th><th class="n">Friends joined</th><th class="n">Credits earned</th><th class="n hm">Credits left</th><th class="hm">Code made</th></tr></thead><tbody id="iRows"></tbody></table></div>
    <p class="note">A friend counts once they open an invite link and make their first album, collage or reel. Codes are anonymous (no names, emails or phone numbers). To thank a top creator, ask them to tell you their code from the Share screen.</p>
  </div>

  <div class="card" style="margin-top:14px" id="bzCard"><h2>2026 Wrapped and remix links</h2>
    <div class="grid tiles">
      <div><div class="k">Wrapped videos made</div><div class="v" id="bzMade">–</div><div class="s" id="bzMadeS"></div></div>
      <div><div class="k">Wrapped shared</div><div class="v" id="bzShared">–</div><div class="s" id="bzSharedS"></div></div>
      <div><div class="k">Remix links opened</div><div class="v" id="bzOpen">–</div><div class="s" id="bzOpenS"></div></div>
      <div><div class="k">Reels made from a remix link</div><div class="v" id="bzDone">–</div><div class="s" id="bzDoneS"></div></div>
    </div>
    <div id="bzMsg" class="small muted" style="margin-top:10px" role="status"></div>
    <h2 style="margin-top:16px">Most remixed</h2>
    <div class="scroll"><table><thead><tr><th>Template</th><th class="n">Links sent</th><th class="n">Opened</th><th class="n">Reels made</th></tr></thead><tbody id="bzRows"></tbody></table></div>
    <p class="note">Counts only: no photos, names or devices. "Opened" counts each visit to a mytripedit.com/r/… link; "wrapped" is the Wrapped link. A good remix link turns about 1 in 5 opens into a reel.</p>
  </div>

  <div class="card" style="margin-top:14px" id="fbCard"><h2>Feedback</h2>
    <div class="grid tiles">
      <div><div class="k">Messages</div><div class="v" id="fAll">–</div><div class="s" id="fToday"></div></div>
      <div><div class="k">Last 7 days</div><div class="v" id="fWeek">–</div><div class="s" id="fWeekAvg"></div></div>
      <div><div class="k">Average rating</div><div class="v" id="fAvg">–</div><div class="s" id="fStars"></div></div>
      <div><div class="k">Not handled yet</div><div class="v" id="fOpen">–</div><div class="s">tick ✓ when you’ve replied or fixed it</div></div>
    </div>
    <div id="fMsg" class="small muted" style="margin-top:10px" role="status"></div>
    <div class="scroll" style="margin-top:10px"><table><thead><tr><th>When</th><th>Rating</th><th>Message</th><th class="hm">Reply to</th><th></th></tr></thead><tbody id="fRows"></tbody></table></div>
    <p class="note">From “Send feedback” in the app and the form on mytripedit.com/contact. Emails are only there if the person typed one to get a reply.</p>
  </div>

  <div class="grid two" style="margin-top:14px">
    <div class="card"><h2>Paying customers</h2>
      <div class="muted small">AI paid for with credits (Premium AI’s monthly credits or a top-up) is never held back by the daily caps below. Only an emergency brake stops it, in case a bug calls the AI in a loop.</div>
      <div class="row" style="margin-top:10px;gap:18px"><div><div class="k">Premium AI subscribers</div><div class="v" id="sSubs">–</div></div><div><div class="k">Paid AI today</div><div class="v" id="bPaid">–</div></div><div><div class="k">Brake today</div><div class="v" id="bCap">–</div></div></div>
      <div class="meter"><i id="bMeter" style="width:0"></i></div>
      <div class="muted small" id="bSrc" style="margin-top:8px"></div>
      <form id="bf"><label class="lbl" for="brakeIn">Emergency brake, all AI spend per day</label><div class="row"><span style="font-weight:700">$</span><input id="brakeIn" type="number" min="1" max="100000" step="1" inputmode="decimal" style="width:110px"><button class="primary">Save</button><button type="button" id="breset">Automatic</button></div></form>
      <div class="row" style="margin-top:10px"><button id="recount">Recount subscribers</button></div>
      <div id="bmsg" class="small muted" style="margin-top:10px" role="status"></div>
    </div>
    <div class="card"><h2>Comfy balance</h2>
      <div class="muted small">Comfy pays for every AI edit and video. If its balance runs out, AI edits fail for everyone (customers’ credits are given back). Turn on <b>auto top-up</b> at platform.comfy.org (Settings → Workspace → Billing) so it never runs out. Comfy doesn’t let apps read the balance, so type it here after each top-up and TripEdit subtracts its own estimate of what was spent since.</div>
      <div class="row" style="margin-top:10px;gap:18px"><div><div class="k">Estimated left</div><div class="v" id="cLeft">–</div></div><div><div class="k">Spent since you entered it</div><div class="v" id="cUsed">–</div></div></div>
      <div class="meter"><i id="cMeter" style="width:0"></i></div>
      <div class="muted small" id="cSrc" style="margin-top:8px"></div>
      <form id="kf"><label class="lbl" for="cBalIn">Balance now, in dollars (from platform.comfy.org)</label><div class="row"><span style="font-weight:700">$</span><input id="cBalIn" type="number" min="0" max="100000" step="0.01" inputmode="decimal" style="width:110px"><button class="primary">Save balance</button></div></form>
      <form id="klf"><label class="lbl" for="cLowIn">Warn me when less than</label><div class="row"><span style="font-weight:700">$</span><input id="cLowIn" type="number" min="0" max="100000" step="1" inputmode="decimal" style="width:110px"><button>Save</button><button type="button" id="cforget">Stop tracking</button></div></form>
      <div id="kmsg" class="small muted" style="margin-top:10px" role="status"></div>
    </div>
  </div>
  <div class="grid two" style="margin-top:14px">
    <div class="card"><h2>Unpaid AI photo edits</h2>
      <div class="muted small" id="capSrc"></div>
      <div class="row" style="margin-top:10px;gap:18px"><div><div class="k">Spent today</div><div class="v" id="pSpent">–</div></div><div><div class="k">Daily cap</div><div class="v" id="pCap">–</div></div></div>
      <div class="meter"><i id="pMeter" style="width:0"></i></div>
      <form id="cf"><label class="lbl" for="capIn">Daily cap for tester and invite-credit edits</label><div class="row"><span style="font-weight:700">$</span><input id="capIn" type="number" min="0" max="1000" step="0.5" inputmode="decimal" style="width:110px"><button class="primary">Save</button><button type="button" id="reset">Use default</button></div></form>
      <div class="row" style="margin-top:12px"><button id="pause" class="danger">Pause unpaid AI photo edits ($0)</button></div>
      <div id="cmsg" class="small muted" style="margin-top:10px" role="status"></div>
    </div>
    <div class="card"><h2>Unpaid AI videos</h2>
      <div class="muted small" id="vSrc"></div>
      <div class="row" style="margin-top:10px;gap:18px"><div><div class="k">Clips today (all)</div><div class="v" id="vClips">–</div></div><div><div class="k">Unpaid spent</div><div class="v" id="vSpent">–</div></div><div><div class="k">Daily cap</div><div class="v" id="vCap">–</div></div></div>
      <div class="meter"><i id="vMeter" style="width:0"></i></div>
      <form id="vf"><label class="lbl" for="vcapIn">Daily cap for tester videos</label><div class="row"><span style="font-weight:700">$</span><input id="vcapIn" type="number" min="0" max="1000" step="0.5" inputmode="decimal" style="width:110px"><button class="primary">Save</button><button type="button" id="vreset">Use default</button></div></form>
      <div class="row" style="margin-top:12px"><button id="vpause" class="danger">Pause unpaid AI videos ($0)</button></div>
      <div id="vmsg" class="small muted" style="margin-top:10px" role="status"></div>
    </div>
  </div>
  <div class="grid two" style="margin-top:14px">
    <div class="card"><h2>One account’s limit (unpaid)</h2>
      <div class="row" style="gap:18px"><div><div class="k">Stopped by it today</div><div class="v" id="sUblk">–</div></div></div>
      <form id="uf"><label class="lbl" for="ucapIn">Per day, photo edits and videos together (0 = no limit)</label><div class="row"><span style="font-weight:700">$</span><input id="ucapIn" type="number" min="0" max="1000" step="0.5" inputmode="decimal" style="width:110px"><button class="primary">Save</button><button type="button" id="ureset">Use default</button></div></form>
      <div class="muted small" id="uSrc" style="margin-top:8px"></div>
      <div class="muted small" id="mailS" style="margin-top:10px"></div>
      <div id="smsg" class="small muted" style="margin-top:10px" role="status"></div>
    </div>
    <div class="card"><h2>By edit type</h2><table><thead><tr><th>Edit</th><th class="n">Edits</th><th class="n">Est. cost</th></tr></thead><tbody id="ops"></tbody></table></div>
  </div>

  <div class="card" style="margin-top:14px"><h2 id="chartT">Estimated AI spend per day</h2>
    <div class="chart" id="chart"></div>
    <div class="legend"><span><i class="sw"></i>Estimated spend</span><span><i class="sw cap"></i>Emergency brake</span></div>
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

  <div class="card" style="margin-top:14px"><h2>Song library</h2>
    <div class="muted small">Free songs people can put under their reels. Only public-domain (CC0) music: free to host and post on Instagram and YouTube, with no credit needed. The first time, tap Fill the library: it copies the songs into your R2 bucket a few at a time (about 200 songs, under 1 GB). Keep this page open until it says it’s done.</div>
    <div id="muSum" class="small" style="margin:10px 0"></div>
    <div class="row"><button id="muFill" class="primary">Fill the library</button><button id="muScan">Look for new songs</button></div>
    <div id="mmsg" class="small muted" role="status" style="margin-top:8px"></div>
    <details style="margin-top:10px"><summary class="small">Songs (untick to hide one from the app)</summary><div class="scroll"><table><thead><tr><th>Song</th><th>Mood</th><th class="n">Show</th></tr></thead><tbody id="muRows"></tbody></table></div><button id="muSave" style="margin-top:8px">Save shown and hidden</button></details>
  </div>

  <div class="card" style="margin-top:14px"><h2>Print prices (Gelato)</h2>
    <div class="muted small">What Gelato charges for one copy, delivered to a postcode, and which country prints it. Customers can’t order yet; this is for setting prices.</div>
    <div class="row" style="margin-top:10px"><select id="prProd"><option value="sq">Photo book 20 × 20 cm</option><option value="pt">Photo book 21 × 28 cm</option><option value="cal">A4 wall calendar</option></select>
      <select id="prPages"><option>24</option><option>32</option><option>40</option><option>48</option><option>60</option></select>
      <input id="prPin" value="560001" size="8" aria-label="Postcode"><button id="prGo" class="primary">Check price</button></div>
    <div id="prOut" class="small" role="status" style="margin-top:8px"></div>
  </div>

  <p class="note">Days run midnight to midnight India time. Costs are estimates from Stability AI list prices (failed edits are not counted); your Comfy account (platform.comfy.org → Billing) shows the exact bill. Users are shown by their purchase id; “tester” is anyone using the tester code, “invite:…” free invite credits. No photos or prompts are stored.</p>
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
    $('login').hidden = true; $('app').hidden = false; $('warn').hidden = true; if (!tplOnce) { tplOnce = true; loadTpl(); loadMusic(); } loadAccounts(); loadInvites(); loadBuzz(); loadFeedback();
    var byDay = {}; s.daily.forEach(function (d) { byDay[d.day] = d; });
    var t = byDay[s.today] || { calls: 0, ok: 0, failed: 0, blocked: 0, credits: 0, cost: 0 };
    var v = s.video || { cap: 0, spentToday: 0, clipsToday: 0 }, p = s.photo || { cap: s.cap, spentToday: 0 };
    var b = s.brake || { cap: 0, spentToday: t.cost, paidToday: 0, blockedToday: 0, sold30: 0, auto: 0, from: 'auto' };
    var pct = b.cap > 0 ? Math.min(100, t.cost / b.cap * 100) : 0, hit = b.blockedToday > 0;
    $('tSpent').textContent = usd(t.cost); $('tCap').textContent = usd(b.paidToday) + ' paid with credits · ' + usd(Math.max(0, t.cost - b.paidToday)) + ' unpaid (tester, invites)';
    var st = hit ? ['#ff4f7b', 'Emergency brake hit: paid AI stopped for today'] : pct >= 80 ? ['#ffb067', 'Close to the emergency brake'] : ['#5fd39a', 'Normal'];
    $('tMeter').style.width = pct + '%'; $('tMeter').style.background = st[0];
    $('tStatus').innerHTML = '<b style="background:' + st[0] + '"></b>' + esc(st[1]);
    $('tCalls').textContent = int(t.calls); $('tCallsS').textContent = int(t.ok) + ' worked, ' + int(t.failed) + ' failed (not charged)';
    $('tCredits').textContent = int(t.credits); $('tBlocked').textContent = int(t.blocked);
    if (!s.aiOn) { $('warn').hidden = false; $('warn').textContent = 'Premium AI is switched off on this site (no COMFY_API_KEY), so there will be no AI spend.'; }

    var from = function (f, env) { return f === 'admin' ? 'set here' : f === 'env' ? 'from ' + env + ' in Cloudflare' : 'default'; };
    var meter = function (el, spent, cap) { var q = cap > 0 ? Math.min(100, spent / cap * 100) : 100; $(el).style.width = q + '%'; $(el).style.background = q >= 100 ? '#ff4f7b' : q >= 80 ? '#ffb067' : '#5fd39a'; };
    var setIn = function (id, val) { if (document.activeElement !== $(id)) $(id).value = val; };
    // paying customers + emergency brake
    $('sSubs').textContent = int(s.subs || 0); $('bPaid').textContent = usd(b.paidToday); $('bCap').textContent = usd(b.cap); meter('bMeter', b.spentToday, b.cap);
    $('bSrc').textContent = (b.from === 'auto' ? 'Automatic: ' + int(b.sold30) + ' credits sold in the last 30 days × $' + (b.creditUsd || 0.05).toFixed(2) + ' (the most a credit can cost), never under ' + usd(b.min) + '. Customers could use everything they bought in one day without reaching it.' : 'Fixed at ' + usd(b.cap) + ' (' + from(b.from, 'AI_BRAKE_USD') + '). Automatic would be ' + usd(b.auto) + '.') + ' It counts all AI spend today (' + usd(b.spentToday) + ').' + (s.payments ? '' : ' Payments aren’t switched on yet, so there are no subscribers or credit sales.');
    setIn('brakeIn', b.cap); $('recount').disabled = !s.payments;
    // Comfy balance
    var c = s.comfy;
    $('cLeft').textContent = c ? usd(c.left) : 'Not set'; $('cUsed').textContent = c ? usd(c.used) : '–';
    if (c) { var q = c.balance > 0 ? Math.max(0, Math.min(100, c.left / c.balance * 100)) : 0; $('cMeter').style.width = q + '%'; $('cMeter').style.background = c.left < c.low ? '#ff4f7b' : q < 30 ? '#ffb067' : '#5fd39a'; } else $('cMeter').style.width = '0';
    $('cSrc').textContent = c ? 'You entered ' + usd(c.balance) + (c.at ? ' on ' + new Date(c.at).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' }) : '') + '. Warning below ' + usd(c.low) + '.' : 'Enter your Comfy balance to get a warning before it runs out.';
    if (c) setIn('cLowIn', c.low);
    // unpaid caps
    $('capSrc').textContent = (p.paused ? 'Paused: unpaid AI photo edits are off until you raise the cap.' : 'Tester-code edits and edits paid with free invite credits can spend up to ' + usd(p.cap) + ' a day (' + from(p.from, 'AI_DAILY_CAP_USD') + ').') + ' Paying customers are not affected.';
    $('pSpent').textContent = usd(p.spentToday); $('pCap').textContent = usd(p.cap); meter('pMeter', p.spentToday, p.cap); setIn('capIn', p.cap);
    $('vSrc').textContent = (v.paused ? 'Paused: tester videos are off until you raise the cap.' : 'Tester videos can spend up to ' + usd(v.cap) + ' a day (' + from(v.from, 'AI_VIDEO_DAILY_CAP_USD') + '), about ' + Math.floor(v.cap / 0.12) + ' clips.') + ' Paying customers are not affected.';
    $('vClips').textContent = int(v.clipsToday); $('vSpent').textContent = usd(v.spentToday); $('vCap').textContent = usd(v.cap); meter('vMeter', v.spentToday, v.cap); setIn('vcapIn', v.cap);
    var u = s.user || { cap: 0, blockedToday: 0 };
    $('sUblk').textContent = int(u.blockedToday); setIn('ucapIn', u.cap);
    $('uSrc').textContent = u.cap > 0 ? 'Now ' + usd(u.cap) + ' a day (' + (u.override !== null ? 'set here' : u.env !== null ? 'from AI_USER_DAILY_CAP_USD in Cloudflare' : 'default') + '). Applies only to unpaid use. Everyone using the tester code counts as one account, so a shared code can’t use up the day.' : 'Off: one unpaid account can use the whole daily cap.';
    $('mailS').textContent = s.alertEmail ? 'Email alerts are on: the Comfy balance running low or out, the emergency brake, and unpaid caps (each at most once a day).' : 'Email alerts are off. To get them, set ADMIN_EMAIL (your address) as a variable and RESEND_API_KEY as a secret in Cloudflare. The warnings at the top show here either way.';
    // warnings at the top
    var al = [], seen = {}; (s.alerts || []).forEach(function (a) { seen[a.kind] = a.at; });
    if (seen['comfy:out']) al.push(['hit', 'Comfy refused an AI call today because your Comfy balance ran out. Top up at platform.comfy.org now (and turn on auto top-up), then enter the new balance below.']);
    else if (c && c.left < c.low) al.push(['warn', 'Your Comfy balance is low: about ' + usd(c.left) + ' left by TripEdit’s estimate. Top up at platform.comfy.org, then enter the new balance below.']);
    if (hit || seen['brake:hit']) al.push(['hit', 'Paid AI reached the ' + usd(b.cap) + ' emergency brake today, so paying customers are being refused until midnight India time. Raise the brake below if this is real use.']);
    else if (b.cap > 0 && b.spentToday >= b.cap * (s.alertAt || 0.8)) al.push(['warn', 'AI spend today is ' + usd(b.spentToday) + ', ' + Math.round(b.spentToday / b.cap * 100) + '% of the emergency brake. Check for anything unusual.']);
    [['photo', 'Unpaid AI photo edits', p], ['video', 'Unpaid AI videos', v]].forEach(function (x) {
      var cc = x[2]; if (!(cc.cap > 0)) return;
      if (seen[x[0] + ':hit'] || cc.spentToday >= cc.cap - 1e-9) al.push(['warn', x[1] + ' hit today’s ' + usd(cc.cap) + ' cap; testers and invite credits wait until midnight India time. Paying customers are not affected.']);
      else if (cc.spentToday >= cc.cap * (s.alertAt || 0.8)) al.push(['warn', x[1] + ' have used ' + usd(cc.spentToday) + ' of today’s ' + usd(cc.cap) + ' cap.']);
    });
    if (u.blockedToday) al.push(['warn', int(u.blockedToday) + ' unpaid AI call' + (u.blockedToday === 1 ? ' was' : 's were') + ' refused today because one account reached its ' + usd(u.cap) + ' daily limit. If it is “tester”, someone may be sharing the tester code.']);
    $('alerts').innerHTML = al.map(function (a) { return '<div class="alert ' + a[0] + '">' + (a[0] === 'hit' ? '⛔ ' : '⚠️ ') + esc(a[1]) + '</div>'; }).join('');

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
    last = [all, b.cap]; chart(all, b.cap);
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

  var when = function (t) { return t ? new Date(t).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) + (new Date(t).getFullYear() !== new Date().getFullYear() ? ' ' + new Date(t).getFullYear() : '') : '–'; };
  function loadInvites() {
    return api('invites').then(function (v) {
      var j = v.joins || {}, c = v.codes || {}, r = v.reward || {};
      $('iAll').textContent = int(j.all); $('iToday').textContent = int(j.today) + ' today (India time)';
      $('iWeek').textContent = int(j.week); $('iMonth').textContent = int(j.month) + ' in the last 30 days';
      $('iCodes').textContent = int(v.wallets); $('iCodesS').textContent = int(c.week) + ' new in the last 7 days';
      $('iBal').textContent = int(v.balance); $('iBalS').textContent = 'unspent · ' + int(v.spentToday) + ' of ' + int(v.dailyCredits) + ' spent today';
      $('iMsg').textContent = 'Rewards: ' + int(r.inviterReward) + ' credits to the inviter per friend (up to ' + int(r.maxRewardsPerMonth) + ' friends a month), ' + int(r.friendWelcome) + ' to the friend. Daily limit for free credits: REF_DAILY_CREDITS.';
      $('iRows').innerHTML = v.top && v.top.length ? v.top.map(function (t) { return '<tr><td><b>' + esc(t.code) + '</b></td><td class="n">' + int(t.invited) + '</td><td class="n">' + int(t.earned) + '</td><td class="n hm">' + int(t.credits) + '</td><td class="hm">' + esc(when(t.created)) + '</td></tr>'; }).join('') : '<tr><td colspan="5" class="muted">Nobody has invited a friend yet.</td></tr>';
    }, function (e) { $('iMsg').textContent = e.message; });
  }
  function loadBuzz() {
    return api('buzz').then(function (v) {
      var t = v.totals || {}, g = function (k) { return t[k] || { today: 0, week: 0, all: 0 }; };
      var tile = function (id, k) { var x = g(k); $(id).textContent = int(x.all); $(id + 'S').textContent = int(x.today) + ' today · ' + int(x.week) + ' in 7 days'; };
      tile('bzMade', 'wrapped:made'); tile('bzShared', 'wrapped:shared'); tile('bzOpen', 'remix:open'); tile('bzDone', 'remix:done');
      var o = g('remix:open').all, d = g('remix:done').all;
      $('bzMsg').textContent = int(g('remix:link').all) + ' remix links sent · ' + int(g('remix:start').all) + ' people picked photos from one' + (o ? ' · ' + Math.round(100 * d / o) + '% of opens became a reel' : '');
      $('bzRows').innerHTML = v.top && v.top.length ? v.top.map(function (r) { return '<tr><td><b>' + esc(r.id) + '</b></td><td class="n">' + int(r.links) + '</td><td class="n">' + int(r.opens) + '</td><td class="n">' + int(r.done) + '</td></tr>'; }).join('') : '<tr><td colspan="4" class="muted">No remix links opened yet.</td></tr>';
    }, function (e) { $('bzMsg').textContent = e.message; });
  }
  var KIND = { idea: 'Idea', bug: 'Something broke', love: 'Love it', other: 'Other / partnership', contact: 'Question' };
  function stars(n) { return n ? '<span style="color:#ffb03a;letter-spacing:1px">' + '★★★★★'.slice(0, n) + '</span><span class="muted">' + '★★★★★'.slice(n) + '</span>' : '<span class="muted">–</span>'; }
  function loadFeedback() {
    return api('feedback').then(function (f) {
      $('fAll').textContent = int(f.total); $('fToday').textContent = int(f.today) + ' today (India time)';
      $('fWeek').textContent = int(f.week); $('fWeekAvg').textContent = f.weekAvg == null ? 'no ratings this week' : 'average ' + f.weekAvg + ' ★ this week';
      $('fAvg').textContent = f.avg == null ? '–' : f.avg + ' ★'; $('fStars').textContent = [5, 4, 3, 2, 1].map(function (s) { return s + '★ ' + int(f.stars[s]); }).join(' · ');
      $('fOpen').textContent = int(f.open);
      $('fMsg').textContent = f.emailOn ? 'Each new message is also emailed to ADMIN_EMAIL.' : 'Tip: set ADMIN_EMAIL (and RESEND_API_KEY) in Cloudflare to get each message by email too.';
      $('fRows').innerHTML = f.items.length ? f.items.map(function (r) {
        return '<tr' + (r.done ? ' style="opacity:.5"' : '') + '><td>' + esc(when(r.at)) + '<div class="small muted">' + esc(KIND[r.kind] || r.kind) + ' · ' + (r.phone ? 'phone' : 'computer') + (r.page ? ' · ' + esc(r.page) : '') + (r.lang && r.lang !== 'en' ? ' · ' + esc(r.lang) : '') + '</div></td><td>' + stars(r.rating) + '</td><td style="white-space:pre-wrap;min-width:220px">' + (r.text ? esc(r.text) : '<span class="muted">(no message)</span>') + '</td><td class="hm">' + (r.email ? '<a style="color:#ffb03a" href="mailto:' + esc(r.email) + '?subject=' + encodeURIComponent('Re: your TripEdit feedback') + '">' + esc(r.email) + '</a>' : '<span class="muted">–</span>') + '</td><td style="white-space:nowrap"><button class="btn" data-fb="' + r.id + '" data-done="' + (r.done ? 0 : 1) + '" title="' + (r.done ? 'Mark not handled' : 'Mark handled') + '">' + (r.done ? '↺' : '✓') + '</button> <button class="btn" data-fbdel="' + r.id + '" title="Delete">✕</button></td></tr>';
      }).join('') : '<tr><td colspan="5" class="muted">No feedback yet.</td></tr>';
    }, function (e) { $('fMsg').textContent = e.message; });
  }
  document.addEventListener('click', function (e) {
    var b = e.target.closest && e.target.closest('[data-fb],[data-fbdel]'); if (!b) return;
    if (b.dataset.fbdel && !confirm('Delete this message?')) return;
    b.disabled = true;
    api('feedback', b.dataset.fbdel ? { id: +b.dataset.fbdel, remove: true } : { id: +b.dataset.fb, done: b.dataset.done === '1' }).then(loadFeedback, function (er) { $('fMsg').textContent = er.message; b.disabled = false; });
  });
  function loadAccounts() {
    return api('accounts').then(function (a) {
      $('aTotal').textContent = int(a.total); $('aToday').textContent = int(a.today); $('aWeek').textContent = int(a.week); $('aPaying').textContent = int(a.paying);
      $('aSplit').textContent = int(a.google) + ' with Google · ' + int(a.email) + ' with email code';
      $('aMonth').textContent = int(a.month) + ' in the last 30 days';
      $('aActive').textContent = int(a.active7) + ' signed in during the last 7 days';
      var on = a.signIn || {};
      $('aMsg').textContent = on.on ? 'Sign-in is on: ' + [on.google ? 'Google' : '', on.email ? 'email code' : ''].filter(Boolean).join(' and ') + '.' : 'Sign-in isn’t switched on yet, so nobody can sign up. It needs TOKEN_SECRET plus GOOGLE_CLIENT_ID and/or RESEND_API_KEY in Cloudflare.';
      $('aRows').innerHTML = a.recent && a.recent.length ? a.recent.map(function (r) { return '<tr><td>' + esc(r.email || '(no email)') + (r.paying ? ' <span class="badge" style="padding:3px 6px">paid</span>' : '') + '</td><td>' + (r.method === 'google' ? 'Google' : 'Email code') + '</td><td>' + esc(when(r.created)) + '</td><td class="hm">' + esc(when(r.seen)) + '</td></tr>'; }).join('') : '<tr><td colspan="4" class="muted">Nobody has signed up yet</td></tr>';
    }, function (e) { $('aMsg').textContent = e.message; });
  }
  function loadMusic() { return api('music').then(renderMusic, function (e) { $('mmsg').textContent = e.message; }); }
  function renderMusic(m) {
    var moods = {}; m.tracks.forEach(function (t) { moods[t.m] = (moods[t.m] || 0) + 1; });
    var mb = m.tracks.reduce(function (a, t) { return a + (t.mb || 0); }, 0);
    $('muSum').innerHTML = '<b>' + int(m.count) + ' songs</b> (' + int(Math.round(mb)) + ' MB)' + (m.hidden.length ? ', ' + int(m.hidden.length) + ' hidden' : '') + (m.left ? ' · <b>' + int(m.left) + ' still to copy</b>' : '') +
      (m.count ? '<br>' + Object.keys(moods).map(function (k) { return esc(k) + ' ' + moods[k]; }).join(' · ') : '') +
      '<br><span class="muted">Source: ' + m.sources.map(function (s) { return esc(s.name) + ', ' + esc(s.licence); }).join('; ') + '</span>' +
      (m.failed.length ? '<br><span class="muted">Skipped: ' + m.failed.slice(-8).map(function (f) { return esc(f.t + ' (' + f.why + ')'); }).join(', ') + '</span>' : '');
    $('muFill').textContent = m.left ? 'Carry on filling' : m.count ? 'Copy new songs' : 'Fill the library';
    $('muRows').innerHTML = m.tracks.map(function (t) { return '<tr><td>' + esc(t.t) + '</td><td>' + esc(t.m) + '</td><td class="n"><input type="checkbox" aria-label="Show" data-mu="' + esc(t.id) + '"' + (m.hidden.indexOf(t.id) >= 0 ? '' : ' checked') + '></td></tr>'; }).join('') || '<tr><td colspan="3" class="muted">No songs yet</td></tr>';
  }
  var muBusy = false;
  function fillMusic(first) {
    if (muBusy && first) return; muBusy = true; $('muFill').disabled = $('muScan').disabled = true;
    api('music', first === 'rescan' ? { rescan: true } : { step: true }).then(function (m) {
      renderMusic(m);
      if (m.errors && m.errors.length) $('mmsg').textContent = 'Some folders couldn’t be read: ' + m.errors.join('; ');
      else if (m.found != null) $('mmsg').textContent = 'Found ' + int(m.found) + ' new songs. Copying…';
      if (m.left) { if (!(m.errors && m.errors.length && m.found === 0)) $('mmsg').textContent = 'Copying… ' + int(m.left) + ' left. Keep this page open.'; return fillMusic(false); }
      if (!(m.errors && m.errors.length) && (m.found === 0 || m.left === 0)) $('mmsg').textContent = m.found === 0 ? 'No new songs at the source.' : 'Done. The app shows the songs within about 10 minutes.';
      muBusy = false; $('muFill').disabled = $('muScan').disabled = false;
    }, function (e) { $('mmsg').textContent = e.message + ' Tap the button again to carry on.'; muBusy = false; $('muFill').disabled = $('muScan').disabled = false; });
  }
  $('muFill').addEventListener('click', function () { fillMusic(true); });
  $('muScan').addEventListener('click', function () { fillMusic('rescan'); });
  $('muSave').addEventListener('click', function () {
    var hide = [], show = []; document.querySelectorAll('[data-mu]').forEach(function (x) { (x.checked ? show : hide).push(x.getAttribute('data-mu')); });
    api('music', { hide: hide, show: show }).then(function (m) { renderMusic(m); $('mmsg').textContent = 'Saved. The app picks it up within about 10 minutes.'; }, function (e) { $('mmsg').textContent = e.message; });
  });
  var TPACK = { travel: 'Travel', trend: 'Trend', genz: 'Memes & Hinglish', fest: 'Festival', creator: 'Creators', college: 'College', dump: 'Photo dump' }, tplOnce = false;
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
    api('cap', { cap: v }).then(function (r) { $('cmsg').textContent = r.cap === null ? 'Back to the default cap.' : r.cap === 0 ? 'Unpaid AI photo edits are paused.' : 'Saved: ' + usd(r.cap) + ' a day.'; return load(); }, function (e) { $('cmsg').textContent = e.message; });
  }
  function saveVcap(v) {
    $('vmsg').textContent = 'Saving…';
    api('cap', { cap: v, video: true }).then(function (r) { $('vmsg').textContent = r.cap === null ? 'Back to the default cap.' : r.cap === 0 ? 'Tester videos are paused.' : 'Saved: ' + usd(r.cap) + ' a day for tester videos.'; return load(); }, function (e) { $('vmsg').textContent = e.message; });
  }
  function saveSetting(body, msgEl, done) {
    $(msgEl).textContent = 'Saving…';
    api('cap', body).then(function (r) { $(msgEl).textContent = done(r); return load(); }, function (e) { $(msgEl).textContent = e.message; });
  }
  function amountFrom(id, msgEl, fn) { return function (e) { e.preventDefault(); var v = parseFloat($(id).value); if (!(v >= 0)) { $(msgEl).textContent = 'Enter an amount in dollars.'; return; } fn(v); }; }
  $('bf').addEventListener('submit', function (e) { e.preventDefault(); var v = parseFloat($('brakeIn').value); if (!(v >= 1)) { $('bmsg').textContent = 'Enter at least $1.'; return; } saveSetting({ brake: v }, 'bmsg', function (r) { return 'Saved: emergency brake ' + usd(r.brake) + ' a day.'; }); });
  $('breset').addEventListener('click', function () { saveSetting({ brake: null }, 'bmsg', function () { return 'Back to automatic.'; }); });
  $('kf').addEventListener('submit', amountFrom('cBalIn', 'kmsg', function (v) { saveSetting({ comfy: { balance: v } }, 'kmsg', function (r) { $('cBalIn').value = ''; return 'Saved: ' + usd(r.comfy.balance) + '. Spend is counted from now.'; }); }));
  $('klf').addEventListener('submit', amountFrom('cLowIn', 'kmsg', function (v) { saveSetting({ comfy: { low: v } }, 'kmsg', function () { return 'Saved: warning below ' + usd(v) + '.'; }); }));
  $('cforget').addEventListener('click', function () { saveSetting({ comfy: null }, 'kmsg', function () { return 'Stopped tracking the Comfy balance.'; }); });
  $('vpause').addEventListener('click', function () { if (confirm('Pause tester AI videos until you raise the cap? Paying customers are not affected.')) saveVcap(0); });
  $('uf').addEventListener('submit', amountFrom('ucapIn', 'smsg', function (v) { saveSetting({ userCap: v }, 'smsg', function (r) { return r.userCap === 0 ? 'One-account limit turned off.' : 'Saved: ' + usd(r.userCap) + ' a day per account.'; }); }));
  $('ureset').addEventListener('click', function () { saveSetting({ userCap: null }, 'smsg', function () { return 'Back to the default limit.'; }); });
  $('recount').addEventListener('click', function () { $('bmsg').textContent = 'Counting…'; api('subs', {}).then(function (r) { $('bmsg').textContent = int(r.subs) + ' active Premium AI subscriber' + (r.subs === 1 ? '' : 's') + ' (' + int(r.checked) + ' purchases checked).'; return load(); }, function (e) { $('bmsg').textContent = e.message; }); });
  $('vf').addEventListener('submit', function (e) { e.preventDefault(); var v = parseFloat($('vcapIn').value); if (!(v >= 0)) { $('vmsg').textContent = 'Enter an amount in dollars.'; return; } saveVcap(v); });
  $('vreset').addEventListener('click', function () { saveVcap(null); });
  $('lf').addEventListener('submit', function (e) { e.preventDefault(); forget(); token = $('tok').value.trim(); ($('rem').checked ? localStorage : sessionStorage).setItem(KEY, token); $('tok').value = ''; load(); });
  $('cf').addEventListener('submit', function (e) { e.preventDefault(); var v = parseFloat($('capIn').value); if (!(v >= 0)) { $('cmsg').textContent = 'Enter an amount in dollars.'; return; } saveCap(v); });
  $('pause').addEventListener('click', function () { if (confirm('Pause unpaid AI photo edits (tester and invite credits) until you raise the cap? Paying customers are not affected.')) saveCap(0); });
  $('reset').addEventListener('click', function () { saveCap(null); });
  $('refresh').addEventListener('click', load); $('days').addEventListener('change', load);
  $('out').addEventListener('click', function () { forget(); showLogin(''); });
  var rt; window.addEventListener('resize', function () { clearTimeout(rt); rt = setTimeout(function () { if (last && !$('app').hidden) chart(last[0], last[1]); }, 200); });
  if (token) load(); else showLogin('');
})();
</script></body></html>
`;
