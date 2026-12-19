// One price list per visitor (Sudheer, Dec 19): rupees in India, US dollars everywhere else, and nobody is shown both.
// The guide pages (seo/pages.mjs) are written with the rupee prices; for a visitor outside India the Worker swaps each one for
// the dollar price of the same plan. The app does the same itself (price() in src/edit-ui.js), using the country the Worker
// writes into the page (countryMeta).
import { INR } from '../functions/_lib/razorpay.js';

// Keep in step with PRICE_USD in src/edit-ui.js (test/backend.test.js checks they match).
export const PRICE_USD = { month: '$3.99', year: '$29.99', trip: '$4.99', ai: '$5.99', pack25: '$2.49', pack60: '$5.49', wedding: '$24.99' };

/* where the request comes from (Cloudflare), as a two-letter code, or '' */
export const visitorCountry = request => String(request?.cf?.country || request?.headers?.get('cf-ipcountry') || '').toUpperCase().slice(0, 2);
/* true only when we know the visitor is outside India. Unknown (XX), Tor (T1) or missing: keep the page as written */
export const isAbroad = cc => /^[A-Z]{2}$/.test(cc) && cc !== 'IN' && cc !== 'XX' && cc !== 'T1';

const rupees = p => '₹' + (p / 100).toLocaleString('en-IN', { maximumFractionDigits: 2 });
const SWAPS = Object.entries(INR).filter(([k]) => PRICE_USD[k]).map(([k, p]) => [rupees(p), PRICE_USD[k]]).sort((a, b) => b[0].length - a[0].length);
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const RX = new RegExp('(?:' + SWAPS.map(([r]) => esc(r)).join('|') + ')(?![\\d,.])', 'g');
const MAP = Object.fromEntries(SWAPS);

/* a guide page's rupee prices as dollars, for a visitor outside India */
export const localPrices = (html, cc) => isAbroad(cc) ? html.replace(RX, m => MAP[m]) : html;
/* the tag the app reads to pick its currency before /api/config answers */
export const countryMeta = cc => /^[A-Z0-9]{2}$/.test(cc) ? `<meta name="tripedit-country" content="${cc}">` : '';
