import { addHours } from "../db/interval";
import { getSubscription, recordEvent, updateSubscription } from "../db/queries";
import { recordChargeAttempted, recordChargeFailed, recordChargeSucceeded } from "../db/billing";
import type { Subscription } from "../db/types";
import { chargeOffSessionMandate } from "../hyperswitch";
import { DEFAULT_NOTICE_WINDOW_HOURS, evaluateNoticeGate } from "./notice-gate";

const NOTICE_WINDOW_HOURS = Number(
  process.env.NOTICE_WINDOW_HOURS ?? DEFAULT_NOTICE_WINDOW_HOURS
);
// How far to push next_billing_at out on a deferral. Defaults to the notice
// window itself, so if a notice goes out right after the deferral, the next
// scheduler pass will find it inside the window and the charge will clear.
const NOTICE_DEFERRAL_HOURS = Number(
  process.env.NOTICE_DEFERRAL_HOURS ?? NOTICE_WINDOW_HOURS
);

export type RenewalOutcome =
  | { outcome: "deferred"; subscription: Subscription; reason: string }
  | { outcome: "charged"; subscription: Subscription; paymentId: string }
  | { outcome: "charge_failed"; subscription: Subscription; paymentId: string | null; error: string };

/**
 * The only place a renewal charge is fired. Called by the scheduler once
 * per due subscription — everything below the gate check only runs if the
 * gate passes.
 *
 *   scheduler → runRenewal → [ notice gate ] → chargeOffSessionMandate
 *
 * A missing pre-debit notice defers the charge (pushes next_billing_at out,
 * logs why) rather than blocking the pipeline — a compliance miss should
 * cost a delayed charge, not turn into lost revenue on every subscription
 * behind it.
 */
export async function runRenewal(subscriptionId: string): Promise<RenewalOutcome> {
  const subscription = await getSubscription(subscriptionId);
  if (!subscription) {
    throw new Error(`Subscription ${subscriptionId} not found`);
  }
  // The scheduler works through a list it read earlier, so the customer may
  // have cancelled since then.
  if (subscription.status !== "active" && subscription.status !== "trialing") {
    throw new Error(`Subscription ${subscriptionId} is ${subscription.status} — not charging it`);
  }
  if (!subscription.mandate_id) {
    throw new Error(`Subscription ${subscriptionId} has no mandate_id — cannot fire MIT`);
  }

  // --- the gate ---
  const gate = await evaluateNoticeGate(subscriptionId, subscription.next_billing_at, NOTICE_WINDOW_HOURS);

  if (!gate.allowed) {
    await recordEvent({
      subscriptionId,
      type: "charge_deferred",
      payload: { reason: gate.reason, scheduled_at: subscription.next_billing_at },
    });
    const deferredTo = addHours(
      new Date(subscription.next_billing_at),
      NOTICE_DEFERRAL_HOURS
    ).toISOString();
    const updated = await updateSubscription(subscriptionId, { next_billing_at: deferredTo });
    return { outcome: "deferred", subscription: updated, reason: gate.reason };
  }

  // --- gate passed: fire the charge ---
  await recordChargeAttempted(subscriptionId);

  const { data } = await chargeOffSessionMandate({
    customerId: subscription.customer_id,
    mandateId: subscription.mandate_id,
    amount: subscription.amount,
    currency: subscription.currency,
  });

  if (data.status === "succeeded") {
    const updated = await recordChargeSucceeded(subscriptionId, data.payment_id, data);
    return { outcome: "charged", subscription: updated, paymentId: data.payment_id };
  }

  await recordChargeFailed(subscriptionId, data.payment_id ?? null, data);
  return {
    outcome: "charge_failed",
    subscription,
    paymentId: data.payment_id ?? null,
    error: data.error_message ?? data.status,
  };
}
