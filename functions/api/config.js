import { json, PLANS, AI_COST, aiKey } from '../_lib/util.js';
import { INR, rzpReady } from '../_lib/razorpay.js';
import { accountsReady } from './account.js';
import { emailReady } from '../_lib/accounts.js';
import { printReady } from '../_lib/print.js';
// Tells the app what this deployment can do. With nothing configured the app stays in test mode.
export const onRequestGet = ({ env, request }) => {
  const base = !!(env.TOKEN_SECRET && env.ENTITLEMENTS);
  const stripe = base && !!env.STRIPE_SECRET_KEY && Object.values(PLANS).some(p => env[p.env]);
  const upi = base && rzpReady(env);
  return json({
    country: String(request?.cf?.country || request?.headers.get('cf-ipcountry') || '').toUpperCase().slice(0, 2) || null, // where the visitor is (Cloudflare): prices show in US dollars outside India
    payments: stripe || upi,
    plans: Object.fromEntries(Object.entries(PLANS).map(([k, p]) => [k, (stripe && (!!env[p.env] || !!p.usd)) || (upi && !!INR[k])])),
    stripe, stripePlans: Object.fromEntries(Object.entries(PLANS).map(([k, p]) => [k, stripe && (!!env[p.env] || !!p.usd)])), // packs need no Stripe price id
    upi, inr: upi ? INR : null,
    ai: !!aiKey(env),
    aiTest: !!(aiKey(env) && env.AI_TEST_CODE),
    aiCost: AI_COST,
    aiVideo: !!(aiKey(env) && env.USAGE), // Premium AI video clips (functions/api/ai/video.js)
    trips: !!(env.TRIPS && env.TRIPS_DB), // Friends trips (shared albums)
    invites: !!(env.REFERRALS && aiKey(env)), // invite-a-friend rewards (free AI credits)
    printOrders: false && printReady(env), // ordering printed books/calendars (Gelato): switched on once payments are live
    accounts: accountsReady(env) ? { google: env.GOOGLE_CLIENT_ID ? String(env.GOOGLE_CLIENT_ID).split(',')[0].trim() : null, email: emailReady(env) } : null, // sign-in (functions/api/account.js)
  });
};
