import type { SubscriptionEvent } from "./db/types";

export type Notification = {
  icon: string;
  title: string;
  body: string;
  tone: "info" | "success" | "warning" | "danger";
};

// Consumer-facing copy for the notification inbox — deliberately separate
// from the Activity log, which shows the raw event/payload for audit
// purposes. notice_due and charge_attempted are internal bookkeeping, not
// something a customer would ever see in their inbox.
export function eventToNotification(event: SubscriptionEvent, planName: string): Notification | null {
  switch (event.type) {
    case "consent_given":
      return {
        icon: "🎉",
        title: `Welcome to ${planName}`,
        body: "Your card is on file and your free trial has started.",
        tone: "success",
      };
    case "notice_sent":
      return {
        icon: "🔔",
        title: "Upcoming charge notice",
        body: `Heads up — we'll charge your card on file soon for your ${planName} renewal.`,
        tone: "info",
      };
    case "charge_succeeded":
      return {
        icon: "✅",
        title: "Payment successful",
        body: `Your ${planName} membership renewed successfully.`,
        tone: "success",
      };
    case "charge_deferred":
      return {
        icon: "⏸",
        title: "Charge postponed",
        body: "We postponed your renewal charge because you hadn't been notified yet. No action needed on your end — we'll try again shortly.",
        tone: "warning",
      };
    case "charge_failed":
      return {
        icon: "⚠️",
        title: "Payment failed",
        body: "We couldn't process your renewal charge. Please check your card details in Membership settings.",
        tone: "danger",
      };
    case "cancelled":
      return {
        icon: "👋",
        title: "Membership cancelled",
        body: `Your ${planName} membership has been cancelled. You won't be charged again.`,
        tone: "info",
      };
    default:
      return null;
  }
}
