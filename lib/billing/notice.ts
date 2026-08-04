import { getSubscription, recordEvent } from "../db/queries";
import type { SubscriptionEvent } from "../db/types";
import { DEFAULT_NOTICE_WINDOW_HOURS } from "./notice-gate";

const NOTICE_WINDOW_HOURS = Number(
  process.env.NOTICE_WINDOW_HOURS ?? DEFAULT_NOTICE_WINDOW_HOURS
);

/**
 * The only simulated thing in this codebase: logs a notice_sent event
 * timestamped relative to the subscription's own next_billing_at (halfway
 * through the required window), instead of real wall-clock "now" — because
 * next_billing_at is a real month away and no reviewer is waiting for that.
 * Everything downstream (evaluateNoticeGate, runRenewal, the Hyperswitch
 * call) reads this timestamp exactly like it would a notice a real
 * notification pipeline sent partway through a real window. The event
 * payload is marked `simulated: true` so this is visible in the record
 * itself, not just in the UI.
 */
export async function sendSimulatedNotice(subscriptionId: string): Promise<SubscriptionEvent> {
  const subscription = await getSubscription(subscriptionId);
  if (!subscription) {
    throw new Error(`Subscription ${subscriptionId} not found`);
  }

  const scheduled = new Date(subscription.next_billing_at).getTime();
  const occurredAt = new Date(
    scheduled - (NOTICE_WINDOW_HOURS / 2) * 60 * 60 * 1000
  ).toISOString();

  return recordEvent({
    subscriptionId,
    type: "notice_sent",
    occurredAt,
    payload: { channel: "email", template: "renewal_notice", simulated: true },
  });
}
