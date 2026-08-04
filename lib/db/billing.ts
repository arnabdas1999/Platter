import { addInterval } from "./interval";
import { getPlan, getSubscription, recordEvent, updateSubscription } from "./queries";
import type { Subscription } from "./types";

export async function recordChargeAttempted(subscriptionId: string): Promise<void> {
  await recordEvent({ subscriptionId, type: "charge_attempted" });
}

export async function recordChargeSucceeded(
  subscriptionId: string,
  paymentId: string,
  payload?: unknown
): Promise<Subscription> {
  const sub = await getSubscription(subscriptionId);
  if (!sub) {
    throw new Error(`Subscription ${subscriptionId} not found`);
  }
  const plan = await getPlan(sub.plan_id);
  if (!plan) {
    throw new Error(`Plan ${sub.plan_id} not found`);
  }

  await recordEvent({ subscriptionId, type: "charge_succeeded", paymentId, payload });

  const nextBillingAt = addInterval(
    new Date(sub.next_billing_at),
    plan.billing_interval,
    plan.interval_count
  ).toISOString();

  return updateSubscription(subscriptionId, {
    status: sub.status === "trialing" ? "active" : sub.status,
    next_billing_at: nextBillingAt,
  });
}

// Status is intentionally left untouched on failure: this model has no
// past_due/dunning state yet, and retry/suspension policy belongs to the
// orchestration layer, not the data layer. The event itself is the record.
export async function recordChargeFailed(
  subscriptionId: string,
  paymentId: string | null,
  payload?: unknown
): Promise<void> {
  await recordEvent({ subscriptionId, type: "charge_failed", paymentId, payload });
}
