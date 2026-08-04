import { listEvents } from "../db/queries";
import type { SubscriptionEvent } from "../db/types";

// The required notice window is a property of the obligation being
// enforced, not a global constant — Visa's post-trial conversion reminder
// is 7 days, Mastercard's is 7-30 days, and California's ARL promo-to-paid
// window is 3-21 days. This app's core flow is trial-to-paid conversion, so
// 7 days (168h) — Visa's rule, and the floor of the others — is the
// domain default here. Override via NOTICE_WINDOW_HOURS per merchant/rule.
export const DEFAULT_NOTICE_WINDOW_HOURS = 168;

export type NoticeGateResult =
  | { allowed: true; noticeEvent: SubscriptionEvent }
  | { allowed: false; reason: string };

/**
 * The compliance gate, and nothing else: was a notice_sent event logged for
 * this subscription within `windowHours` of the scheduled charge? Pure read
 * of the event log, no writes — so it's trivial to unit test and to audit
 * independent of whatever the caller does with the answer.
 */
export async function evaluateNoticeGate(
  subscriptionId: string,
  scheduledAt: string,
  windowHours: number = DEFAULT_NOTICE_WINDOW_HOURS
): Promise<NoticeGateResult> {
  const scheduled = new Date(scheduledAt).getTime();
  const windowStart = scheduled - windowHours * 60 * 60 * 1000;

  const events = await listEvents(subscriptionId);
  const notices = events.filter((e) => e.type === "notice_sent");

  const qualifying = notices.find((e) => {
    const occurredAt = new Date(e.occurred_at).getTime();
    return occurredAt >= windowStart && occurredAt <= scheduled;
  });

  if (qualifying) {
    return { allowed: true, noticeEvent: qualifying };
  }

  if (notices.length === 0) {
    return { allowed: false, reason: "no notice_sent event on file for this subscription" };
  }

  const mostRecent = notices[notices.length - 1];
  return {
    allowed: false,
    reason: `most recent notice_sent (${mostRecent.occurred_at}) falls outside the required ${windowHours}h window before ${scheduledAt}`,
  };
}
