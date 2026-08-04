import { getSubscription, recordEvent, updateSubscription } from "../db/queries";
import type { Subscription } from "../db/types";

export function cancelSubscription(subscriptionId: string): Subscription {
  const subscription = getSubscription(subscriptionId);
  if (!subscription) {
    throw new Error(`Subscription ${subscriptionId} not found`);
  }
  if (subscription.status === "cancelled") {
    return subscription;
  }

  const updated = updateSubscription(subscriptionId, { status: "cancelled" });
  recordEvent({ subscriptionId, type: "cancelled" });
  return updated;
}
