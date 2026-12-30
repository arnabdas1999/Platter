import { beforeEach, describe, expect, it, vi } from "vitest";
import { recordChargeAttempted, recordChargeFailed, recordChargeSucceeded } from "../lib/db/billing";
import { evaluateNoticeGate } from "../lib/billing/notice-gate";
import { runRenewal } from "../lib/billing/renew";
import { getSubscription, recordEvent, updateSubscription } from "../lib/db/queries";
import type { Subscription, SubscriptionEvent } from "../lib/db/types";
import { chargeOffSessionMandate } from "../lib/hyperswitch";

vi.mock("../lib/db/billing");
vi.mock("../lib/db/queries");
vi.mock("../lib/hyperswitch");
vi.mock("../lib/billing/notice-gate", async (importOriginal) => ({
  ...(await importOriginal<typeof import("../lib/billing/notice-gate")>()),
  evaluateNoticeGate: vi.fn(),
}));

const subscription: Subscription = {
  id: "sub_1",
  customer_id: "cus_1",
  plan_id: "plan_1",
  mandate_id: "man_1",
  payment_method_id: "pm_1",
  card_last4: "4242",
  card_brand: "Visa",
  status: "active",
  amount: 999,
  currency: "USD",
  next_billing_at: "2026-07-08T12:00:00.000Z",
  created_at: "2026-06-01T12:00:00.000Z",
  updated_at: "2026-06-01T12:00:00.000Z",
};

function mockCharge(data: object) {
  vi.mocked(chargeOffSessionMandate).mockResolvedValue({ httpStatus: 200, data } as Awaited<
    ReturnType<typeof chargeOffSessionMandate>
  >);
}

describe("runRenewal", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    vi.mocked(getSubscription).mockResolvedValue(subscription);
    vi.mocked(evaluateNoticeGate).mockResolvedValue({ allowed: true, noticeEvent: {} as SubscriptionEvent });
    vi.mocked(updateSubscription).mockImplementation(async (_id, patch) => ({ ...subscription, ...patch }));
  });

  it("defers the charge when no notice was sent", async () => {
    vi.mocked(evaluateNoticeGate).mockResolvedValue({ allowed: false, reason: "no notice" });

    const result = await runRenewal("sub_1");

    expect(result.outcome).toBe("deferred");
    expect(result.outcome === "deferred" && result.subscription.next_billing_at).toBe("2026-07-15T12:00:00.000Z");
    expect(recordEvent).toHaveBeenCalledWith(expect.objectContaining({ type: "charge_deferred" }));
    expect(chargeOffSessionMandate).not.toHaveBeenCalled();
  });

  it("charges the subscription once a notice is on file", async () => {
    mockCharge({ status: "succeeded", payment_id: "pay_1" });
    vi.mocked(recordChargeSucceeded).mockResolvedValue(subscription);

    expect(await runRenewal("sub_1")).toMatchObject({ outcome: "charged", paymentId: "pay_1" });
    expect(recordChargeAttempted).toHaveBeenCalledWith("sub_1");
    expect(chargeOffSessionMandate).toHaveBeenCalledExactlyOnceWith({
      customerId: "cus_1",
      mandateId: "man_1",
      amount: 999,
      currency: "USD",
    });
  });

  it("records a failed charge", async () => {
    mockCharge({ status: "failed", payment_id: "pay_1", error_message: "card declined" });

    expect(await runRenewal("sub_1")).toMatchObject({ outcome: "charge_failed", error: "card declined" });
    expect(recordChargeFailed).toHaveBeenCalledOnce();
    expect(recordChargeSucceeded).not.toHaveBeenCalled();
  });

  it.each(["cancelled", "paused"] as const)("never charges a %s subscription", async (status) => {
    vi.mocked(getSubscription).mockResolvedValue({ ...subscription, status });

    await expect(runRenewal("sub_1")).rejects.toThrow(`Subscription sub_1 is ${status}`);
    expect(chargeOffSessionMandate).not.toHaveBeenCalled();
    expect(updateSubscription).not.toHaveBeenCalled();
  });
});
