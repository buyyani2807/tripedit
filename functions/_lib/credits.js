// AI credits on a purchase record: spend, give back, add bought ones, and write each change to the credit history (_lib/accounts.js).
// Two kinds: rec.credits = this month's Premium AI credits (reset each month), rec.extra = bought top-up credits (never expire).
import { AI_CREDITS, getRecord, putRecord, status } from './util.js';
import { logCredits } from './accounts.js';
import { noteSold } from './usage.js';

/* Credits this record can spend right now (monthly + top-up). */
export const spendable = (rec, now = Date.now()) => { const st = status(rec, now); return st.credits + st.extra; };

/* Take `cost` credits for one AI use: this month's Premium AI credits first (they run out at the month's end), then top-up
   credits. A new month's credits are filled in first when the reset date has passed. Returns the monthly credits left
   (rec.extra holds the top-up credits left). */
export async function spendPlanCredits(env, cid, rec, op, cost, now = Date.now()) {
  const ai = status(rec, now).ai;
  if (ai && rec.creditsReset && rec.creditsReset < now) {
    rec.credits = AI_CREDITS; rec.creditsReset = now + 30 * 864e5;
    await logCredits(env, cid, 'grant', AI_CREDITS, AI_CREDITS + (rec.extra || 0), 'New month of Premium AI');
    await noteSold(env, AI_CREDITS);
  }
  const monthly = ai ? (rec.credits ?? AI_CREDITS) : 0, fromMonthly = Math.min(cost, monthly);
  if (ai) rec.credits = monthly - fromMonthly;
  rec.extra = Math.max(0, (rec.extra || 0) - (cost - fromMonthly));
  await putRecord(env, cid, rec);
  await logCredits(env, cid, op, -cost, (ai ? rec.credits : 0) + rec.extra);
  return ai ? rec.credits : 0;
}
/* Give credits back (an AI video that failed after its credits were taken): to this month's credits while Premium AI is on,
   otherwise as top-up credits. */
export async function refundPlanCredits(env, cid, op, credits) {
  if (!env.ENTITLEMENTS || !credits) return;
  const rec = await getRecord(env, cid); if (!rec) return;
  if (status(rec).ai) rec.credits = (rec.credits ?? 0) + credits; else rec.extra = (rec.extra || 0) + credits;
  await putRecord(env, cid, rec);
  await logCredits(env, cid, op, credits, spendable(rec), 'Refund: it didn’t work');
}
/* Move top-up credits from one purchase record to another (a buyer who later starts a plan keeps what they bought). */
export async function moveExtra(env, fromCid, toCid) {
  if (!fromCid || !toCid || fromCid === toCid || !env.ENTITLEMENTS) return 0;
  const from = await getRecord(env, fromCid), n = from?.extra || 0; if (!n) return 0;
  const to = await getRecord(env, toCid); if (!to) return 0;
  from.extra = 0; await putRecord(env, fromCid, from);
  to.extra = (to.extra || 0) + n; await putRecord(env, toCid, to);
  return n;
}
