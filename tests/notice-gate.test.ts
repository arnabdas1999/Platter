import { beforeEach, describe, expect, it, vi } from "vitest";
import { evaluateNoticeGate } from "../lib/billing/notice-gate";
import { listEvents } from "../lib/db/queries";
import type { EventType, SubscriptionEvent } from "../lib/db/types";

vi.mock("../lib/db/queries");

const SCHEDULED_AT = "2026-07-08T12:00:00.000Z";

function event(type: EventType, occurredAt: string): SubscriptionEvent {
  return {
    id: `evt_${occurredAt}`,
    subscription_id: "sub_1",
    type,
    occurred_at: occurredAt,
    payment_id: null,
    payload: null,
    created_at: occurredAt,
  };
}

describe("evaluateNoticeGate", () => {
  beforeEach(() => {
    vi.mocked(listEvents).mockReset();
  });

  it.each([
    ["at the start of the window", "2026-07-01T12:00:00.000Z", true],
    ["just before the window", "2026-07-01T11:59:59.999Z", false],
    ["at the moment of the charge", SCHEDULED_AT, true],
    ["after the charge", "2026-07-08T12:00:00.001Z", false],
  ])("checks a notice sent %s", async (_case, occurredAt, allowed) => {
    vi.mocked(listEvents).mockResolvedValue([event("notice_sent", occurredAt)]);

    expect((await evaluateNoticeGate("sub_1", SCHEDULED_AT)).allowed).toBe(allowed);
  });

  it("ignores other events inside the window", async () => {
    vi.mocked(listEvents).mockResolvedValue([event("notice_due", "2026-07-05T12:00:00.000Z")]);

    expect(await evaluateNoticeGate("sub_1", SCHEDULED_AT)).toEqual({
      allowed: false,
      reason: "no notice_sent event on file for this subscription",
    });
  });

  it("uses the qualifying notice even when an older one is on file", async () => {
    const recent = event("notice_sent", "2026-07-05T12:00:00.000Z");
    vi.mocked(listEvents).mockResolvedValue([event("notice_sent", "2026-06-01T12:00:00.000Z"), recent]);

    expect(await evaluateNoticeGate("sub_1", SCHEDULED_AT)).toEqual({ allowed: true, noticeEvent: recent });
  });

  it("respects a custom window", async () => {
    vi.mocked(listEvents).mockResolvedValue([event("notice_sent", "2026-07-06T12:00:00.000Z")]);

    expect((await evaluateNoticeGate("sub_1", SCHEDULED_AT, 24)).allowed).toBe(false);
    expect((await evaluateNoticeGate("sub_1", SCHEDULED_AT, 72)).allowed).toBe(true);
  });
});
