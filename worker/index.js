// Cloudflare Worker entry: serves the built site from public/ (static assets) and routes /api/* to the handlers in functions/.
// The same handlers also work as Cloudflare Pages Functions.
import * as config from '../functions/api/config.js';
import * as checkout from '../functions/api/checkout.js';
import * as verify from '../functions/api/verify.js';
import * as entitlement from '../functions/api/entitlement.js';
import * as portal from '../functions/api/portal.js';
import * as webhook from '../functions/api/webhook.js';
import * as rzpCheckout from '../functions/api/rzp/checkout.js';
import * as rzpVerify from '../functions/api/rzp/verify.js';
import * as rzpWebhook from '../functions/api/rzp/webhook.js';
import * as rzpCancel from '../functions/api/rzp/cancel.js';
import * as aiEdit from '../functions/api/ai/edit.js';
import * as aiVideo from '../functions/api/ai/video.js';
import * as aiMoments from '../functions/api/ai/moments.js';
import * as trends from '../functions/api/trends.js';
import * as templates from '../functions/api/templates.js';
import * as adminTemplates from '../functions/api/admin/templates.js';
import * as ref from '../functions/api/ref.js';
import * as account from '../functions/api/account.js';
import * as adminUsage from '../functions/api/admin/usage.js';
import * as adminCap from '../functions/api/admin/cap.js';
import * as adminPrint from '../functions/api/admin/print.js';
import * as adminSubs from '../functions/api/admin/subs.js';
import * as adminAccounts from '../functions/api/admin/accounts.js';
import * as adminMusic from '../functions/api/admin/music.js';
import * as adminInvites from '../functions/api/admin/invites.js';
import * as adminBuzz from '../functions/api/admin/buzz.js';
import * as buzz from '../functions/api/buzz.js';
import * as adminFeedback from '../functions/api/admin/feedback.js';
import * as feedback from '../functions/api/feedback.js';
import * as songs from '../functions/api/songs.js';
import * as song from '../functions/api/song.js';
import * as trip from '../functions/api/trip.js';
import * as tripUpload from '../functions/api/trip/upload.js';
import * as tripFile from '../functions/api/trip/file.js';
import { ADMIN_HTML } from './admin-page.js';
import { homeLang, localizeHome, localizeTags } from './seo.js';
import { visitorCountry, localPrices, countryMeta } from './prices.js';
export { UsageMeter } from '../functions/_lib/usage.js'; // Durable Object: AI spending cap + usage log
export { Referrals } from '../functions/_lib/referrals.js'; // Durable Object: invite codes and free AI credits
export { Trips } from '../functions/_lib/trips.js'; // Durable Object: Friends trips (shared albums), members and items
export { Accounts } from '../functions/_lib/accounts.js'; // Durable Object: sign-in accounts, their purchases and credit history
import { json } from '../functions/_lib/util.js';
import { TEMPLATES } from '../functions/_lib/templates.js';

const ROUTES = {
  '/api/config': config, '/api/checkout': checkout, '/api/verify': verify, '/api/entitlement': entitlement,
  '/api/portal': portal, '/api/webhook': webhook, '/api/ai/edit': aiEdit, '/api/ai/video': aiVideo, '/api/ai/moments': aiMoments, '/api/trends': trends, '/api/templates': templates, '/api/ref': ref, '/api/account': account,
  '/api/rzp/checkout': rzpCheckout, '/api/rzp/verify': rzpVerify, '/api/rzp/webhook': rzpWebhook, '/api/rzp/cancel': rzpCancel,
  '/api/admin/usage': adminUsage, '/api/admin/cap': adminCap, '/api/admin/print': adminPrint, '/api/admin/subs': adminSubs, '/api/admin/accounts': adminAccounts, '/api/admin/templates': adminTemplates, '/api/admin/music': adminMusic, '/api/admin/invites': adminInvites, '/api/admin/buzz': adminBuzz, '/api/buzz': buzz, '/api/admin/feedback': adminFeedback, '/api/feedback': feedback,
  '/api/songs': songs, '/api/song': song,
  '/api/trip': trip, '/api/trip/upload': tripUpload, '/api/trip/file': tripFile,
};

// The site's real address. www and the old workers.dev address send visitors here (see canonicalRedirect).
const HOME = 'https://mytripedit.com';
const OLD_HOME = 'https://tripedit.tripedit.workers.dev';
/* www.mytripedit.com -> mytripedit.com, and pages on *.workers.dev -> mytripedit.com (301, path and query kept).
   On workers.dev, /api/* still answers (payment webhooks and older app copies may call it there) and /sw.js too,
   so an installed copy can pick up the service worker that retires its old offline cache and follows the redirect. */
export function canonicalRedirect(url, method) {
  const host = url.hostname, home = new URL(HOME).hostname;
  if (host === 'www.' + home) return Response.redirect(HOME + url.pathname + url.search, 301);
  if (host.endsWith('.workers.dev') && (method === 'GET' || method === 'HEAD') && !url.pathname.startsWith('/api/') && url.pathname !== '/sw.js')
    return Response.redirect(HOME + url.pathname + url.search, 301);
  return null;
}
export const PREVIEW_BOT = /WhatsApp|facebookexternalhit|facebookcatalog|meta-externalagent|Facebot|Twitterbot|TelegramBot|Slackbot|LinkedInBot|Discordbot|Pinterest|SkypeUriPreview|redditbot|Snapchat|Viber|Line\//i;
/* the page's <meta>/<title>/<link> tags only, with absolute URLs on this origin */
export function previewPage(html, origin) {
  const head = html.slice(0, Math.max(0, html.indexOf('<style')) || html.indexOf('</head>'));
  const tags = (head.match(/<(meta|title|link)\b[^>]*>(?:[^<]*<\/title>)?/gi) || []).filter(t => !/rel="(preload|manifest)"/i.test(t)).map(t => t.split(HOME).join(origin).split(OLD_HOME).join(origin));
  return `<!DOCTYPE html>\n<html lang="en"><head>\n${tags.join('\n')}\n</head><body><h1>TripEdit</h1><p>Turn your trip's photos and videos into a curated album and a ready-to-post reel in one tap.</p></body></html>\n`;
}
// The search-engine guide pages (seo/pages.mjs). They mention prices, so they go through the Worker to show the visitor's own (worker/prices.js).
export const GUIDES = new Set(['/trip-reel-maker', '/photo-dump-maker', '/wedding-album-maker', '/indian-language-captions', '/creators']);
const SHARED = {
  '/join': ['Join our trip on TripEdit', 'Add your photos and clips to our shared trip album. TripEdit makes one reel from everyone’s videos.'],
  '/album': ['Our trip album on TripEdit', 'The photos and clips our group picked from the trip, in one album.'],
  '/recap': ['Our trip recap just dropped 🎁', 'The numbers, the awards and the best moments of our trip. Made with TripEdit.'],
  '/w': ['Share your wedding photos with the couple 📸', 'Scan, type your name and send your photos and a wish. No app, no sign-up. They show on the big screen in the hall.'],
  '/family': ['Help approve our wedding guest photos', 'You’ve been asked to help the family approve guests’ photos for the hall screen and the album.'],
  '/r': ['Make this reel with your photos', 'A friend made this with TripEdit. Pick your photos and get the same reel in seconds. Free, on your phone.'],
  '/wall': ['Wedding guest wall', 'The live slideshow of guests’ photos and wishes for the hall screen.'],
};
/* the shared-link page a path belongs to: /join, /album, /recap, /wall, /w/<couple> (a wedding guest wall's short link)
   or /r/<template> (a remix link: make the same reel with your own photos; /r/wrapped is the 2026 Wrapped) */
export const sharedPath = path => SHARED[path] && path !== '/w' && path !== '/r' ? path : /^\/w\/[a-z0-9-]{3,40}$/i.test(path) ? '/w' : /^\/r\/[a-z0-9][a-z0-9-]{0,39}$/.test(path) ? '/r' : null;
/* a remix link's preview: the template's own name when it is a known one */
export function remixMeta(path) {
  const id = path.slice(3);
  if (id === 'wrapped') return ['My 2026 Wrapped just dropped 🎁 Make yours', 'Your year in photos: the places, the months, your aesthetic and your shot of the year. Free, and your photos stay on your phone.'];
  const t = TEMPLATES.list.find(x => x.id === id), name = t ? String(t.name).replace(/\s*\{[a-z]+\}/g, '').trim() : '';
  return t ? [`${t.emoji} ${name}: make this reel with your photos`, `${t.desc}. Pick your photos and TripEdit makes the same reel in seconds. Free, on your phone.`] : SHARED['/r'];
}
export function joinPreview(html, origin, path = '/join', full = path) {
  const [T, D] = path === '/r' ? remixMeta(full) : SHARED[path];
  return html.replace(/(<meta[^>]+property="og:title"[^>]+content=")[^"]*/i, '$1' + T).replace(/<title>[^<]*<\/title>/i, `<title>${T}</title>`).replace(/(<meta[^>]+name="twitter:title"[^>]+content=")[^"]*/i, '$1' + T)
    .replace(/(<meta[^>]+property="og:description"[^>]+content=")[^"]*/i, '$1' + D).replace(/(<meta[^>]+name="(?:twitter:)?description"[^>]+content=")[^"]*/gi, '$1' + D)
    .replace(/(<meta[^>]+property="og:url"[^>]+content=")[^"]*/i, '$1' + origin + path);
}
export const ADMIN_HEADERS = {
  'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-robots-tag': 'noindex, nofollow', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY',
  'content-security-policy': "default-src 'self'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
};
export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), path = url.pathname.replace(/\/+$/, '');
    const moved = canonicalRedirect(url, request.method.toUpperCase()); if (moved) return moved;
    if (path.startsWith('/api/')) {
      const mod = ROUTES[path]; if (!mod) return json({ error: 'not found' }, 404);
      const m = request.method.toUpperCase(), name = 'onRequest' + m[0] + m.slice(1).toLowerCase();
      const fn = mod[name] || mod.onRequest; if (!fn) return json({ error: 'method not allowed' }, 405);
      try { return await fn({ request, env, ctx, waitUntil: p => ctx.waitUntil(p) }); }
      catch (e) { console.error(e); return json({ error: 'server error' }, 500); }
    }
    // Owner-only usage dashboard: not linked anywhere, never indexed, and it shows nothing without the ADMIN_TOKEN password.
    if (path === '/admin') return new Response(request.method === 'HEAD' ? null : ADMIN_HTML, { headers: ADMIN_HEADERS });
    // Friends trip invite links (/join#<trip>.<key>), view-only album links (/album#<trip>.<key>) and recap links (/recap#..): the app itself, with a
    // link preview that says what it is. The key is after the #, so it never reaches the server or the preview bots.
    const join = sharedPath(path);
    let res = await env.ASSETS.fetch(join ? new Request(new URL('/', url), request) : request);
    if (!(res.headers.get('content-type') || '').includes('text/html')) return res;
    const cc = visitorCountry(request);
    // Guide pages (link previews too): prices in the visitor's own currency only.
    if (GUIDES.has(path)) {
      const body = localPrices(await res.text(), cc), headers = new Headers(res.headers);
      headers.delete('content-length'); headers.delete('etag'); headers.set('cache-control', 'private, no-cache');
      return new Response(request.method === 'HEAD' ? null : body, { status: res.status, headers });
    }
    const lang = !join && (path === '' || path === '/index.html') ? homeLang(url) : null; // the home page in another language (/?lang=hi...)
    // Link-preview crawlers (WhatsApp, Facebook, X, Telegram...) get a tiny page with just the tags: a full, fixed-length
    // response that ends right after <head>, instead of the 400 KB app streamed in chunks.
    if (PREVIEW_BOT.test(request.headers.get('user-agent') || '')) {
      let body = previewPage(await res.text(), url.origin);
      if (join) body = joinPreview(body, url.origin, join, path).replace(/(<meta[^>]+property="og:url"[^>]+content=")[^"]*/i, '$1' + url.origin + (join === '/w' || join === '/r' ? path : join));
      if (lang) body = localizeTags(body, lang);
      const headers = { 'content-type': 'text/html; charset=utf-8', 'content-length': String(new TextEncoder().encode(body).length), 'cache-control': 'public, max-age=300' };
      if (join) headers['x-robots-tag'] = 'noindex';
      return new Response(request.method === 'HEAD' ? null : body, { status: 200, headers });
    }
    // Link previews need absolute URLs, and the domain can change, so fill in this request's origin.
    const abs = { element(el) { let v = el.getAttribute('content') || ''; if (v.startsWith(HOME)) v = v.slice(HOME.length); if (v.startsWith('/')) el.setAttribute('content', url.origin + v); } };
    let rw = new HTMLRewriter()
      .on('meta[property="og:url"]', abs).on('meta[property="og:image"]', abs).on('meta[property="og:image:secure_url"]', abs).on('meta[name="twitter:image"]', abs).on('meta[itemprop="image"]', abs).on('link[rel="image_src"]', { element(el) { const v = el.getAttribute('href') || ''; if (v.startsWith(HOME)) el.setAttribute('href', url.origin + v.slice(HOME.length)); } })
      .on('meta[property="og:title"]', { element(el) { if (join) el.setAttribute('content', (join === '/r' ? remixMeta(path) : SHARED[join])[0]); } })
      .on('meta[property="og:description"]', { element(el) { if (join) el.setAttribute('content', (join === '/r' ? remixMeta(path) : SHARED[join])[1]); } })
      .on('meta[property="og:url"]', { element(el) { if (join) el.setAttribute('content', url.origin + (join === '/w' || join === '/r' ? path : join)); } });
    // Search engines: the localized home page gets its own title, description and canonical (worker/seo.js).
    if (lang) rw = localizeHome(rw, lang);
    // The app picks rupees or US dollars from where it's opened; tell it now so the first prices it paints are already right.
    const meta = countryMeta(cc); if (meta) rw = rw.on('head', { element(el) { el.prepend(meta, { html: true }); } });
    res = rw.transform(res);
    if (meta) { res = new Response(res.body, res); res.headers.set('cache-control', 'private, no-cache'); }
    // Invite links are private to a trip: keep them out of search results.
    if (join) { res = new Response(res.body, res); res.headers.set('x-robots-tag', 'noindex'); }
    return res;
  },
};
