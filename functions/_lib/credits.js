// Premium AI credits on a purchase record: spend, give back, and write each change to the credit history (_lib/accounts.js).
import { AI_CREDITS, getRecord, putRecord } from './util.js';
import { logCredits } from './accounts.js';

/* Take `cost` credits for one AI use. A new month's credits are filled in first when the reset date has passed. Returns what's left. */
export async function spendPlanCredits(env, cid, rec, op, cost, now = Date.now()) {
  if (rec.creditsReset && rec.creditsReset < now) {
    rec.credits = AI_CREDITS; rec.creditsReset = now + 30 * 864e5;
    await logCredits(env, cid, 'grant', AI_CREDITS, AI_CREDITS, 'New month of Premium AI');
  }
  rec.credits = Math.max(0, (rec.credits ?? AI_CREDITS) - cost); await putRecord(env, cid, rec);
  await logCredits(env, cid, op, -cost, rec.credits);
  return rec.credits;
}
/* Give credits back (an AI video that failed after its credits were taken). */
export async function refundPlanCredits(env, cid, op, credits) {
  if (!env.ENTITLEMENTS || !credits) return;
  const rec = await getRecord(env, cid); if (!rec) return;
  rec.credits = (rec.credits ?? 0) + credits; await putRecord(env, cid, rec);
  await logCredits(env, cid, op, credits, rec.credits, 'Refund: it didn’t work');
}
