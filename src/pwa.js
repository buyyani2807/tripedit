/* ---------- Installable app: offline cache (sw.js), "Install app" button, and the iPhone "Add to Home Screen" guide ---------- */
const PWA = { prompt: null, standalone: matchMedia('(display-mode: standalone)').matches || navigator.standalone === true };
const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !/\bnosw\b/.test(location.search)) {
  // A deploy installs a new worker in the background. Without this, an open tab (or the next launch) keeps the old page
  // until a second reload, so: look for a new version when the app comes back to the front, and once the new one has
  // taken over, reload straight away on the home page or offer a Reload button anywhere else (so no edit is cut short).
  const hadCtrl = !!navigator.serviceWorker.controller;
  addEventListener('load', () => navigator.serviceWorker.register('/sw.js').then(reg => {
    const check = () => reg.update().catch(() => { });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') check(); });
    setInterval(check, 30 * 60e3);
  }).catch(() => { }));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (hadCtrl) swUpdated(); });
}
function swUpdated() {
  if (PWA.updated) return; PWA.updated = true;
  if (!S.project && (S.view === 'home' || !S.view)) return location.reload();
  const bar = document.createElement('div'); bar.className = 'updbar'; bar.setAttribute('role', 'status');
  bar.innerHTML = `<span>TripEdit has been updated.</span><button class="btn sm primary" data-act="swReload">Reload</button><button class="btn sm ghost" data-act="swLater" aria-label="Later">✕</button>`;
  document.body.appendChild(bar);
}
A.swReload = () => location.reload();
A.swLater = () => $('.updbar')?.remove();
function installButton() {
  const b = $('#instBtn'); if (!b) return;
  // Android/desktop Chrome and Edge give us a real install prompt; iPhone Safari needs the Share menu, so we show how.
  b.hidden = !canInstall();
}
const iosSafari = () => isIOS && /safari/i.test(navigator.userAgent) && !/crios|fxios|edgios/i.test(navigator.userAgent);
const canInstall = () => !PWA.standalone && !!(PWA.prompt || iosSafari());
addEventListener('beforeinstallprompt', e => { e.preventDefault(); PWA.prompt = e; installButton(); });
addEventListener('appinstalled', () => { PWA.prompt = null; PWA.standalone = true; installButton(); toast('TripEdit is on your home screen'); });
A.install = async () => {
  if (PWA.prompt) { const p = PWA.prompt; PWA.prompt = null; p.prompt(); try { await p.userChoice; } catch (e) { } installButton(); return; }
  const d = $('#langDlg'); if (!d) return;
  d.innerHTML = `<div class="ldlg-card" role="dialog" aria-modal="true" aria-labelledby="instT"><h3 id="instT">Add TripEdit to your Home Screen</h3>
    <ol class="ios-steps"><li>Tap the Share button <span class="ios-share" aria-hidden="true">⬆︎</span> at the bottom of Safari.<br><span class="small muted">On newer iPhones, tap ··· next to the web address first, then Share.</span></li><li>Scroll down and tap “Add to Home Screen”.</li><li>Tap “Add”. TripEdit opens full screen, like an app.</li></ol>
    <p class="small muted">Projects you made in Safari don’t move to the Home Screen app by themselves. Back them up here first, then tap “Restore a backup” in the app.</p>
    <button class="btn primary" data-act="langClose">Got it</button></div>`;
  d.hidden = false;
};
installButton();
setLang(langPick(), false);
