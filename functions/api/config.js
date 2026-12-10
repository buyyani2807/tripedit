import { json, PLANS, AI_COST } from '../_lib/util.js';
// Tells the app what this deployment can do. With nothing configured the app stays in test mode.
export const onRequestGet = ({ env }) => json({
  payments: !!(env.STRIPE_SECRET_KEY && env.TOKEN_SECRET && env.ENTITLEMENTS && Object.values(PLANS).some(p => env[p.env])),
  plans: Object.fromEntries(Object.entries(PLANS).map(([k, p]) => [k, !!env[p.env]])),
  ai: !!env.STABILITY_API_KEY,
  aiTest: !!(env.STABILITY_API_KEY && env.AI_TEST_CODE),
  aiCost: AI_COST,
});
