import { addInterval } from "./interval";
import { getPlan, getSubscription, recordEvent, updateSubscription } from "./queries";
import type { Subscription } from "./types";

export function recordChargeAttempted(subscriptionId: string): void {
  recordEvent({ subscriptionId, type: "charge_attempted" });
}

export function recordChargeSucceeded(
  subscriptionId: string,
  paymentId: string,
  payload?: unknown
): Subscription {
  const sub = getSubscription(subscriptionId);
  if (!sub) {
    throw new Error(`Subscription ${subscriptionId} not found`);
  }
  const plan = getPlan(sub.plan_id);
  if (!plan) {
    throw new Error(`Plan ${sub.plan_id} not found`);
  }

  recordEvent({ subscriptionId, type: "charge_succeeded", paymentId, payload });

  const nextBillingAt = addInterval(
    new Date(sub.next_billing_at),
    plan.interval,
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
export function recordChargeFailed(
  subscriptionId: string,
  paymentId: string | null,
  payload?: unknown
): void {
  recordEvent({ subscriptionId, type: "charge_failed", paymentId, payload });
}
