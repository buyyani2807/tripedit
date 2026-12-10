import { json } from '../_lib/util.js';
import { TRENDS } from '../_lib/trends.js';
// Hashtag data for Reel Studio captions. A TRENDS_JSON variable (Cloudflare → Worker → Settings → Variables) replaces any
// top-level key, e.g. {"always":{"instagram":["#newtrend","#reelitfeelit"]}}, so trends can change without a new release.
export const onRequestGet = ({ env }) => {
  let over = {}; try { if (env.TRENDS_JSON) over = JSON.parse(env.TRENDS_JSON); } catch (e) { console.warn('TRENDS_JSON is not valid JSON'); }
  const r = json({ ...TRENDS, ...over }); r.headers.set('cache-control', 'public, max-age=3600'); return r;
};
