// Printed photo books and wall calendars, fulfilled by Gelato (chosen Dec 14). The app makes the print-ready PDF
// on the phone (src/print.js); this side asks Gelato what printing and delivery cost. Ordering by customers stays
// off until payments are live. Secret: GELATO_API_KEY. Product ids can be replaced with the GELATO_PRODUCTS
// variable (JSON, e.g. {"cal":"calendars_..."}), since Gelato renames them from time to time.
export const GELATO_ORDER_API = 'https://order.gelatoapis.com/v4';
export const PRINT_PRODUCTS = {
  sq: { name: 'Hardcover photo book, 20 × 20 cm', uid: 'photobooks-hardcover_pf_200x200-mm-8x8-inch_pt_170-gsm-65lb-coated-silk_cl_4-4_ccl_4-4_bt_glued-left_ct_matt-lamination_prt_1-0_cpt_130-gsm-65-lb-cover-coated-silk_ver', book: true },
  pt: { name: 'Hardcover photo book, 21 × 28 cm', uid: 'photobooks-hardcover_pf_210x280-mm-8x11-inch_pt_170-gsm-65lb-coated-silk_cl_4-4_ccl_4-4_bt_glued-left_ct_matt-lamination_prt_1-0_cpt_130-gsm-65-lb-cover-coated-silk_ver', book: true },
  cal: { name: 'A4 wall calendar', uid: null }, // set with GELATO_PRODUCTS once picked in the Gelato catalog
};
export const printReady = env => !!env.GELATO_API_KEY;
export function printProducts(env) {
  let over = {}; try { over = env.GELATO_PRODUCTS ? JSON.parse(env.GELATO_PRODUCTS) : {}; } catch (e) { }
  return Object.fromEntries(Object.entries(PRINT_PRODUCTS).map(([k, p]) => [k, { ...p, uid: over[k] || p.uid }]));
}
// Gelato counts the covers in a book's pages: inside pages + 4 (front and back cover, both sides)
export const gelatoPageCount = inside => inside + 4;
/* price of one copy delivered to a postcode: product, cheapest delivery, total, where it's printed and how long it takes */
export async function gelatoQuote(env, { product, pages, country = 'IN', postCode, currency = 'INR' }, fetchImpl = fetch) {
  const p = printProducts(env)[product]; if (!p) throw Object.assign(new Error('Unknown product'), { status: 400 });
  if (!p.uid) throw Object.assign(new Error('No Gelato product id for this yet. Set it in GELATO_PRODUCTS.'), { status: 400 });
  const item = { itemReferenceId: 'q1', productUid: p.uid, quantity: 1, ...(p.book ? { pageCount: gelatoPageCount(+pages || 24) } : {}) };
  const body = { orderReferenceId: 'quote-' + Date.now(), customerReferenceId: 'tripedit', currency, allowMultipleQuotes: false,
    recipient: { country, postCode: String(postCode || '560001'), firstName: 'Price', lastName: 'Check', addressLine1: 'Address', city: 'City', email: 'quote@example.com' }, products: [item] };
  const r = await fetchImpl(GELATO_ORDER_API + '/orders:quote', { method: 'POST', headers: { 'content-type': 'application/json', 'x-api-key': env.GELATO_API_KEY }, body: JSON.stringify(body) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw Object.assign(new Error('Gelato: ' + (j.message || j.error || r.status)), { status: 502 });
  const q = (j.quotes || [])[0]; if (!q) throw Object.assign(new Error('Gelato returned no price for this product and address'), { status: 502 });
  const ship = (q.shipmentMethods || []).slice().sort((a, b) => a.price - b.price)[0] || null, prod = (q.products || [])[0] || {};
  const productPrice = +prod.price || 0, shipping = ship ? +ship.price || 0 : null;
  return { product, name: p.name, pages: p.book ? +pages || 24 : null, currency: prod.currency || currency, productPrice, shipping, total: shipping == null ? null : Math.round((productPrice + shipping) * 100) / 100,
    printedIn: q.fulfillmentCountry || null, delivery: ship ? { name: ship.name, minDays: ship.minDeliveryDays, maxDays: ship.maxDeliveryDays } : null };
}
