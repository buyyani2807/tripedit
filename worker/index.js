// Cloudflare Worker entry: serves the built site from public/ (static assets) and routes /api/* to the handlers in functions/.
// The same handlers also work as Cloudflare Pages Functions.
import * as config from '../functions/api/config.js';
import * as checkout from '../functions/api/checkout.js';
import * as verify from '../functions/api/verify.js';
import * as entitlement from '../functions/api/entitlement.js';
import * as portal from '../functions/api/portal.js';
import * as webhook from '../functions/api/webhook.js';
import * as aiEdit from '../functions/api/ai/edit.js';
import * as trends from '../functions/api/trends.js';
import { json } from '../functions/_lib/util.js';

const ROUTES = {
  '/api/config': config, '/api/checkout': checkout, '/api/verify': verify, '/api/entitlement': entitlement,
  '/api/portal': portal, '/api/webhook': webhook, '/api/ai/edit': aiEdit, '/api/trends': trends,
};

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url), path = url.pathname.replace(/\/+$/, '');
    if (path.startsWith('/api/')) {
      const mod = ROUTES[path]; if (!mod) return json({ error: 'not found' }, 404);
      const m = request.method.toUpperCase(), name = 'onRequest' + m[0] + m.slice(1).toLowerCase();
      const fn = mod[name] || mod.onRequest; if (!fn) return json({ error: 'method not allowed' }, 405);
      try { return await fn({ request, env, ctx, waitUntil: p => ctx.waitUntil(p) }); }
      catch (e) { console.error(e); return json({ error: 'server error' }, 500); }
    }
    const res = await env.ASSETS.fetch(request);
    // Link previews need absolute URLs, and the domain can change, so fill in this request's origin.
    if ((res.headers.get('content-type') || '').includes('text/html')) {
      const HOME = 'https://tripedit.tripedit.workers.dev';
      const abs = { element(el) { let v = el.getAttribute('content') || ''; if (v.startsWith(HOME)) v = v.slice(HOME.length); if (v.startsWith('/')) el.setAttribute('content', url.origin + v); } };
      return new HTMLRewriter()
        .on('meta[property="og:url"]', abs).on('meta[property="og:image"]', abs).on('meta[property="og:image:secure_url"]', abs).on('meta[name="twitter:image"]', abs)
        .transform(res);
    }
    return res;
  },
};
