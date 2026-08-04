import { NextResponse } from "next/server";
import { listDueSubscriptions } from "@/lib/db/queries";
import { runRenewal } from "@/lib/billing/renew";

// The scheduler. For this prototype it's a manually-triggered sweep rather
// than a real cron; a scheduled job would just POST here on an interval.
// It does exactly two things: find what's due, and hand each one to
// runRenewal — the gate check lives entirely inside runRenewal, not here.
export async function POST() {
  const due = await listDueSubscriptions();

  const results = [];
  for (const subscription of due) {
    try {
      const outcome = await runRenewal(subscription.id);
      results.push({ subscriptionId: subscription.id, ...outcome });
    } catch (err) {
      results.push({
        subscriptionId: subscription.id,
        outcome: "error",
        error: (err as Error).message,
      });
    }
  }

  return NextResponse.json({ checked: due.length, results });
}
