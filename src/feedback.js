/* ---------- Send feedback (a quick rating + a few words) and the Contact links. Messages go to /api/feedback and show on /admin. ---------- */
const CONTACT_EMAIL = 'support@mytripedit.com';
const FB_FACES = [['😞', 'Bad'], ['🙁', 'Not great'], ['😐', 'Okay'], ['🙂', 'Good'], ['😍', 'Love it']];
const FB_KINDS = [['idea', 'An idea'], ['bug', 'Something broke'], ['love', 'Love it'], ['other', 'Other']];
/* where the person was, so a "Something broke" message says which screen */
const fbPage = d => (d && d.page) || (S.view === 'vlog' ? 'studio' : S.view || 'home') + (S.project?.kind ? ':' + S.project.kind : '');
A.feedback = d => {
  closeSheet?.(); const page = fbPage(d), F = { rating: 0, kind: d?.kind || 'idea' };
  const box = dialog(`<h2 style="margin:0">How is TripEdit for you?</h2>
    <p class="small muted" style="margin:-4px 0 0">We read every message. It helps us fix things and decide what to build next.</p>
    <div class="fbfaces" role="radiogroup" aria-label="Your rating">${FB_FACES.map(([e, n], i) => `<button type="button" role="radio" aria-checked="false" aria-label="${n}" title="${n}" data-r="${i + 1}"><span aria-hidden="true">${e}</span><small>${n}</small></button>`).join('')}</div>
    <div class="fbkinds row" role="radiogroup" aria-label="What is it about">${FB_KINDS.map(([k, n]) => `<button type="button" class="chip" role="radio" aria-checked="${k === F.kind}" data-k="${k}">${n}</button>`).join('')}</div>
    <label class="small" for="fbText">Tell us more <span class="muted">(optional)</span></label>
    <textarea id="fbText" rows="4" maxlength="2000" placeholder="What should we fix, add or keep? If something broke, what were you doing?"></textarea>
    <label class="small" for="fbEmail">Your email <span class="muted">(only if you want a reply)</span></label>
    <input id="fbEmail" type="email" inputmode="email" autocomplete="email" maxlength="120" placeholder="you@example.com">
    <p class="small" id="fbErr" role="alert" style="margin:0;color:#ff8fae"></p>
    <div class="row"><button class="btn primary" id="fbSend">Send feedback</button><button class="btn ghost" id="fbCancel">Cancel</button></div>
    <p class="small muted" style="margin:0">No photos or videos are sent. You can also email <a href="mailto:${CONTACT_EMAIL}" data-noi18n>${CONTACT_EMAIL}</a> or see the <a href="/contact">Contact page</a>.</p>`);
  const panel = box.querySelector('.panel'); panel.classList.add('fbpanel');
  const paint = () => { panel.querySelectorAll('[data-r]').forEach(b => b.setAttribute('aria-checked', String(+b.dataset.r === F.rating))); panel.querySelectorAll('[data-k]').forEach(b => b.setAttribute('aria-checked', String(b.dataset.k === F.kind))); };
  panel.querySelectorAll('[data-r]').forEach(b => b.onclick = () => { F.rating = +b.dataset.r; if (F.rating >= 5 && F.kind === 'idea') F.kind = 'love'; else if (F.rating <= 2 && F.kind === 'love') F.kind = 'bug'; paint(); });
  panel.querySelectorAll('[data-k]').forEach(b => b.onclick = () => { F.kind = b.dataset.k; paint(); });
  $('#fbCancel').onclick = () => { box.hidden = true; };
  $('#fbSend').onclick = async () => {
    const text = $('#fbText').value.trim(), email = $('#fbEmail').value.trim(), err = $('#fbErr');
    if (!F.rating && text.length < 2) { err.textContent = 'Tap a face or write a few words first.'; return; }
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) { err.textContent = 'That email doesn’t look right. Leave it empty if you don’t need a reply.'; return; }
    const btn = $('#fbSend'); btn.disabled = true; btn.textContent = 'Sending…'; err.textContent = '';
    try {
      await api('feedback', { rating: F.rating || null, kind: F.kind, text, email, page, lang: I18N.lang, build: APP_BUILD, phone: matchMedia('(pointer:coarse)').matches });
      box.hidden = true; toast(email ? 'Thank you! We got it and will reply by email.' : 'Thank you! We read every message.', 5000);
      try { localStorage.setItem('tripedit:fbSent', String(Date.now())); } catch (e) { }
    } catch (e) {
      btn.disabled = false; btn.textContent = 'Send feedback';
      err.innerHTML = `${esc(e.status ? e.message : 'Couldn’t send. Check your connection and try again.')} Or email <a href="mailto:${CONTACT_EMAIL}?subject=TripEdit%20feedback&body=${encodeURIComponent(text)}">${CONTACT_EMAIL}</a>.`;
    }
  };
  setTimeout(() => panel.querySelector('[data-r]')?.focus(), 50);
};
/* a quiet ask under "Done. Make another?", at most once a week once someone has sent something */
function fbAskHTML(kind) {
  let last = 0; try { last = +localStorage.getItem('tripedit:fbSent') || 0; } catch (e) { }
  if (Date.now() - last < 7 * 864e5) return '';
  return `<p class="small muted fbask" style="margin:0">How did it go? <button class="linkish" data-act="feedback" data-page="done:${kind}">Send feedback</button></p>`;
}
