/* ---------- account (#account): sign in with Google or an emailed code, plan, AI credits left and how they were used ----------
   Optional: everything free and on-device works without an account. Signing in keeps Premium and AI credits on any phone.
   The server keeps only the email address, which purchases are yours and one line per credit used or added
   (functions/api/account.js). Photos, videos and projects stay on this phone. */
Object.assign(ICON, { user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1.2-4 4.3-6 8-6s6.8 2 8 6"/>' });
S.acct = null; // the last /api/account answer while signed in
const sessGet = () => { try { return localStorage.getItem('tripedit:session'); } catch (e) { return null; } };
const sessSet = t => { try { t ? localStorage.setItem('tripedit:session', t) : localStorage.removeItem('tripedit:session'); } catch (e) { } };
const acctOn = () => !!S.cfg?.accounts;
const acctIn = () => !!sessGet();
const acctExtra = () => ({ token: tokenGet() || undefined, ...(S.ref?.key ? { ref: S.ref.code, refkey: S.ref.key } : {}) }); // this phone's purchase and invite credits join the account
const OP_LABEL = { restore: 'AI enhance', aistyle: 'AI art style', avatar: 'AI avatar', sky: 'Sky swap', video: 'AI video', background: 'New background', remove: 'Erase object', replace: 'Replace object', expand: 'Expand photo', upscale: 'AI upscale', grant: 'Monthly AI credits', invite: 'Invite credits', topup: 'Credit top-up' };
const opLabel = op => OP_LABEL[op] || op;
function acctApply(r) {
  if (r.session) sessSet(r.session);
  S.acct = r;
  if (r.ent) { tokenSet(r.ent); S.ent = { premium: r.premium, ai: r.ai, credits: r.credits, extra: r.extra || 0, plan: r.plan, until: r.until, provider: r.provider, cancelAt: r.cancelAt }; }
  if (r.note) toast(r.note, 8000);
  acctHeader();
}
/* on launch and after a purchase: refresh the account, and add this phone's purchase to it */
async function acctSync() {
  acctHeader(); if (!acctOn() || !acctIn()) return;
  try { acctApply(await api('account', { action: 'me', session: sessGet(), ...acctExtra() })); }
  catch (e) { if (e.status === 401) { sessSet(null); S.acct = null; acctHeader(); } }
}
function acctHeader() {
  const b = $('#acctBtn'); if (!b) return;
  b.hidden = !acctOn();
  const e = S.acct?.account?.email;
  b.querySelector('span').textContent = e ? e[0].toUpperCase() : 'Sign in';
  b.setAttribute('aria-label', e ? 'Your account: ' + e : 'Sign in');
  b.classList.toggle('in', !!e);
}
A.account = () => {
  closeSheet(); $('#dlg').hidden = true; if (S.view !== 'account') S.acctBack = S.view; go('account');
  if (S.acct) acctSync().then(() => { if (S.view === 'account') viewAccount(); }); // show what we have, then the latest credits
};

/* --- signing in: Google's button, or a 6-digit code by email --- */
let gsiLoad = null;
const loadGsi = () => gsiLoad || (gsiLoad = new Promise((res, rej) => { const s = document.createElement('script'); s.src = 'https://accounts.google.com/gsi/client'; s.async = true; s.onload = res; s.onerror = () => { gsiLoad = null; rej(new Error('Couldn’t reach Google')); }; document.head.appendChild(s); }));
let acctDone = null; // what to do once signed in (e.g. carry on to the payment)
function signInHTML(why) {
  const c = S.cfg?.accounts || {};
  return `<div class="signin">
    <p class="small muted">${why === 'buy' ? 'Sign in first, so what you buy is saved to your account and works on any phone.' : 'Keep Premium and your AI credits on any phone, and see how your credits were used.'} Your photos and videos stay on this phone: the account holds only your email and purchases.</p>
    ${c.google ? '<div id="gsiBtn" class="gsi"><p class="small muted">Loading Google sign-in…</p></div>' : ''}
    ${c.google && c.email ? '<p class="or small muted"><span>or</span></p>' : ''}
    ${c.email ? `<div id="emStep1"><label class="small" for="emIn">Email</label><div class="emrow"><input type="email" id="emIn" autocomplete="email" inputmode="email" placeholder="you@example.com"><button class="btn primary" id="emSend">Email me a code</button></div></div>
      <div id="emStep2" hidden><p class="small">We sent a 6-digit code to <b id="emTo"></b>. It works for 10 minutes. Check spam if it isn’t there.</p><div class="emrow"><input type="text" id="emCode" inputmode="numeric" autocomplete="one-time-code" maxlength="6" placeholder="123456"><button class="btn primary" id="emOk">Sign in</button></div><button class="btn ghost sm" id="emBack">Use another email</button></div>` : ''}
  </div>`;
}
async function signedIn(r) {
  acctApply(r); toast(`Signed in as ${r.account.email || 'your Google account'}`, 3500);
  const then = acctDone; acctDone = null; $('#dlg').hidden = true;
  if (then) then(); else if (S.view === 'account') viewAccount(); else refresh();
}
function wireSignIn() {
  const c = S.cfg?.accounts || {};
  if (c.google) loadGsi().then(() => {
    const el = $('#gsiBtn'); if (!el || !window.google?.accounts?.id) return;
    google.accounts.id.initialize({ client_id: c.google, ux_mode: 'popup', auto_select: false, cancel_on_tap_outside: true, use_fedcm_for_button: true,
      callback: async g => { try { await signedIn(await api('account', { action: 'google', credential: g.credential, ...acctExtra() })); } catch (e) { toast(e.message, 6000); } } });
    el.innerHTML = ''; google.accounts.id.renderButton(el, { theme: 'filled_black', size: 'large', shape: 'pill', text: 'continue_with', width: Math.min(320, el.clientWidth || 320) });
  }).catch(e => { const el = $('#gsiBtn'); if (el) el.innerHTML = `<p class="small muted">${esc(e.message)}. ${c.email ? 'Use your email below.' : 'Check your connection and try again.'}</p>`; });
  if (!c.email) return;
  let email = '';
  const send = async () => {
    email = ($('#emIn').value || '').trim(); if (!/^\S+@\S+\.\S+$/.test(email)) return toast('Please check the email address');
    const b = $('#emSend'); b.disabled = true;
    try { await api('account', { action: 'email-start', email }); $('#emTo').textContent = email; $('#emStep1').hidden = true; $('#emStep2').hidden = false; $('#emCode').focus(); }
    catch (e) { toast(e.message, 6000); }
    b.disabled = false;
  };
  const ok = async () => {
    const code = ($('#emCode').value || '').replace(/\D/g, ''); if (code.length !== 6) return toast('Enter the 6-digit code from the email');
    const b = $('#emOk'); b.disabled = true;
    try { await signedIn(await api('account', { action: 'email-verify', email, code, ...acctExtra() })); } catch (e) { toast(e.message, 6000); b.disabled = false; }
  };
  $('#emSend').onclick = send; $('#emIn').onkeydown = e => { if (e.key === 'Enter') send(); };
  $('#emOk').onclick = ok; $('#emCode').onkeydown = e => { if (e.key === 'Enter') ok(); }; $('#emCode').oninput = e => { if (e.target.value.replace(/\D/g, '').length === 6) ok(); };
  $('#emBack').onclick = () => { $('#emStep2').hidden = true; $('#emStep1').hidden = false; };
}
/* a sign-in dialog, e.g. before paying; `then` runs once signed in */
function acctSignIn(why, then) {
  acctDone = then || null;
  const d = dialog(`<h3>${why === 'buy' ? 'Sign in to buy' : 'Sign in to TripEdit'}</h3>${signInHTML(why)}<div class="row"><button class="btn ghost" id="siNo">Not now</button></div>`);
  $('#siNo').onclick = () => { acctDone = null; d.hidden = true; };
  wireSignIn();
}

/* --- the account screen --- */
const dateFmt = (ts, o) => new Date(ts).toLocaleDateString(undefined, o || { day: 'numeric', month: 'short', year: 'numeric' });
const timeFmt = ts => new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
/* credits used per tool since `since`: spends minus refunds (a failed AI video gives its credits back) */
function creditBreakdown(history, since) {
  const m = new Map();
  for (const h of history) {
    if (h.ts < since || h.op === 'grant' || h.op === 'invite') continue;
    const r = m.get(h.op) || { op: h.op, uses: 0, credits: 0 };
    if (h.credits < 0) { r.uses++; r.credits -= h.credits; } else { r.uses--; r.credits -= h.credits; }
    m.set(h.op, r);
  }
  return [...m.values()].filter(r => r.credits > 0 || r.uses > 0).sort((a, b) => b.credits - a.credits);
}
function planName(a) {
  if (!a?.premium) return 'Free';
  if (a.ai) return 'Premium AI';
  return { month: 'Premium, monthly', year: 'Premium, yearly', trip: 'Premium, one trip' }[a.plan] || 'Premium';
}
async function viewAccount() {
  const back = S.acctBack && !['account'].includes(S.acctBack) ? S.acctBack : (S.project ? 'review' : 'home');
  const head = `<button class="btn sm" data-act="go" data-v="${back}">← Back</button><h1 style="margin-top:12px">Your account</h1>`;
  if (!acctOn()) { main.innerHTML = `<section class="band"><div class="wrap acct">${head}<p class="muted">Accounts are coming soon. Everything free works without one, and your photos always stay on this phone.</p></div></section>`; return; }
  if (!acctIn()) {
    const e = S.ent;
    main.innerHTML = `<section class="band"><div class="wrap acct">${head}
      <div class="card">${signInHTML()}</div>
      ${e?.premium ? `<p class="small muted">${planName(e)} is active on this phone${e.ai ? `, with ${plural(e.credits, 'AI credit')} left` : ''}. Sign in to keep it if you change phones.</p>` : ''}
      ${PRIV}</div></section>`;
    wireSignIn(); return;
  }
  if (!S.acct) { main.innerHTML = `<section class="band"><div class="wrap acct">${head}<p class="muted">Loading your account…</p></div></section>`; await acctSync(); if (S.view !== 'account') return; if (!S.acct) { if (!acctIn()) return viewAccount(); main.querySelector('.acct').insertAdjacentHTML('beforeend', '<p class="small">Couldn’t load your account. Check your connection. <button class="btn sm" data-act="account">Try again</button></p>'); return; } }
  const a = S.acct, hist = a.history || [], inv = refCredits();
  const span = S.acctSpan || 'month', since = span === 'month' ? a.periodStart : 0;
  const rows = creditBreakdown(hist, since), usedTotal = rows.reduce((n, r) => n + r.credits, 0);
  const used = a.ai ? Math.max(0, a.total - a.credits) : 0, pct = a.ai ? Math.round(100 * a.credits / Math.max(a.total, a.credits, 1)) : 0;
  const byDay = []; for (const h of hist) { const d = dateFmt(h.ts, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' }); let g = byDay[byDay.length - 1]; if (!g || g.d !== d) byDay.push(g = { d, items: [] }); g.items.push(h); }
  const line = h => {
    const grant = h.op === 'grant' || h.op === 'topup', sign = grant ? '' : h.credits > 0 ? '+' : '−', n = Math.abs(h.credits);
    const what = grant ? (h.note || 'Monthly AI credits') : h.note ? `${opLabel(h.op)} · ${h.note}` : opLabel(h.op);
    return `<li><span class="t">${timeFmt(h.ts)}</span><span class="w">${esc(what)}${h.from === 'invite' && h.op !== 'invite' ? ' <span class="chip">invite credits</span>' : ''}</span><span class="c ${grant || h.credits > 0 ? 'plus' : ''}">${grant ? `${n} credits` : `${sign}${n}`}</span>${h.left != null ? `<span class="l">${h.left} left</span>` : '<span class="l"></span>'}</li>`;
  };
  main.innerHTML = `<section class="band"><div class="wrap acct">${head}
    <div class="card who"><span class="av">${esc((a.account.email || '?')[0].toUpperCase())}</span><div><b>${esc(a.account.email || a.account.name || 'Google account')}</b><p class="small muted">Signed in${a.account.google ? ' with Google' : ' with an email code'} · member since ${dateFmt(a.account.since, { month: 'short', year: 'numeric' })}</p></div></div>
    <div class="card"><p class="kicker"><i></i>Plan</p><h2>${planName(a)}</h2>
      <p class="small muted">${a.premium ? (a.until ? `Active until ${dateFmt(a.until)}.` : a.cancelAt ? `Cancelled. Active until ${dateFmt(a.cancelAt)}.` : 'Renews automatically. Cancel any time.') : 'Everything free works on this phone. Premium adds pro edits; Premium AI adds monthly cloud AI credits.'}</p>
      <div class="row">${a.premium && payMode() ? '<button class="btn sm" data-act="portal">Manage or cancel</button>' : ''}${!a.ai && payMode() ? '<button class="btn sm primary" data-act="plans">See plans</button>' : ''}</div></div>
    ${a.ai || a.extra || inv || hist.length ? `<div class="card credits"><p class="kicker"><i></i>AI credits</p>
      ${a.ai ? `<p class="big"><b>${a.credits}</b> <span class="muted">of ${a.total} left</span></p><div class="bar"><span style="width:${pct}%"></span></div>
        <p class="small muted">${used} used this month${a.resetAt ? ` · ${a.total} new credits on ${dateFmt(a.resetAt, { day: 'numeric', month: 'short' })}` : ''}</p>` : '<p class="small muted">No Premium AI credits right now.</p>'}
      ${a.extra ? `<p class="small">Plus <b>${plural(a.extra, 'bought credit')}</b> that never expire.</p>` : ''}
      ${inv ? `<p class="small">Plus ${plural(inv, 'free invite credit')} on this phone.</p>` : ''}
      ${payMode() ? packsHTML() : ''}
      <div class="sechead"><h3>How your credits were used</h3><div class="seg3" role="tablist"><button role="tab" aria-selected="${span === 'month'}" data-act="acctSpan" data-v="month">${a.ai ? 'This month' : 'Last 30 days'}</button><button role="tab" aria-selected="${span === 'all'}" data-act="acctSpan" data-v="all">All time</button></div></div>
      ${rows.length ? `<ul class="brk">${rows.map(r => `<li><span>${esc(opLabel(r.op))}</span><span class="muted small">${plural(r.uses, 'use')}</span><b>${r.credits}</b></li>`).join('')}<li class="tot"><span>Total</span><span></span><b>${usedTotal}</b></li></ul>` : '<p class="small muted">No credits used yet.</p>'}
    </div>` : ''}
    ${hist.length ? `<div class="card"><h3>Credit history</h3><p class="small muted">Every credit used, given back or added, newest first. Only the tool and the time are kept, never the photo or what you typed.</p>
      ${byDay.map(g => `<p class="day">${esc(g.d)}</p><ul class="hist">${g.items.map(line).join('')}</ul>`).join('')}</div>` : ''}
    <div class="row acct-out"><button class="btn" data-act="acctOut">Sign out</button><button class="btn ghost" data-act="acctOutAll">Sign out on all devices</button><button class="btn ghost danger-t" data-act="acctDelete">Delete account</button></div>
    ${PRIV}</div></section>`;
}
A.acctSpan = d => { S.acctSpan = d.v; viewAccount(); };
A.acctOut = () => { sessSet(null); S.acct = null; acctHeader(); toast('Signed out. Premium stays on this phone until it ends.'); viewAccount(); };
A.acctOutAll = async () => {
  if (!await confirmDlg('Sign out on all devices?', 'Every phone and computer signed in to this account is signed out. Purchases already on a phone keep working there.', 'Sign out everywhere')) return;
  try { await api('account', { action: 'signout-all', session: sessGet() }); } catch (e) { return toast(e.message); }
  A.acctOut();
};
A.acctDelete = async () => {
  if (!await confirmDlg('Delete your TripEdit account?', 'Your email address and the list of what you bought are deleted. A plan you pay for keeps running on the phone that bought it: cancel it first with “Manage or cancel” if you want it to stop. Photos and projects on this phone are not touched.', 'Delete account')) return;
  try { await api('account', { action: 'delete', session: sessGet() }); } catch (e) { return toast(e.message); }
  sessSet(null); S.acct = null; acctHeader(); toast('Your account was deleted'); viewAccount();
};
