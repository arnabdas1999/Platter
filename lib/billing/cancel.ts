import { getSubscription, recordEvent, updateSubscription } from "../db/queries";
import type { Subscription } from "../db/types";

export async function cancelSubscription(subscriptionId: string): Promise<Subscription> {
  const subscription = await getSubscription(subscriptionId);
  if (!subscription) {
    throw new Error(`Subscription ${subscriptionId} not found`);
  }
  if (subscription.status === "cancelled") {
    return subscription;
  }

  const updated = await updateSubscription(subscriptionId, { status: "cancelled" });
  await recordEvent({ subscriptionId, type: "cancelled" });
  return updated;
}
