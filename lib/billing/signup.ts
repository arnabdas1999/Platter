import { addInterval } from "../db/interval";
import { createSubscription, getPlan, recordEvent } from "../db/queries";
import type { Subscription } from "../db/types";
import { createMandatePayment, type HyperswitchPaymentResponse } from "../hyperswitch";

const TRIAL_DAYS = Number(process.env.TRIAL_DAYS ?? 7);
// A real free trial can't charge the membership fee up front, but Braintree
// rejects a $0 payment outright (confirmed: error 81531 "Amount must be
// greater than zero"). So signup charges a small, disclosed card-verification
// amount instead, while the mandate's ceiling is set to the real plan price
// for when the trial ends.
const TRIAL_VERIFICATION_AMOUNT = Number(process.env.TRIAL_VERIFICATION_AMOUNT ?? 50);

export type StartSubscriptionResult =
  | { ok: true; subscription: Subscription; payment: HyperswitchPaymentResponse }
  | { ok: false; error: string; payment?: HyperswitchPaymentResponse };

/**
 * Real CIT against Hyperswitch for TRIAL_VERIFICATION_AMOUNT (not the plan
 * price), then — only if it actually succeeded and returned a mandate —
 * persists a trialing subscription and logs consent_given. next_billing_at
 * is set to the trial end date; that's also the date the first real charge
 * (the plan price) attempts, gated through the same notice check as every
 * renewal after it.
 */
export async function startSubscription(input: {
  planId: string;
  ip: string;
  userAgent: string;
}): Promise<StartSubscriptionResult> {
  const customerId = process.env.HYPERSWITCH_CUSTOMER_ID;
  if (!customerId) {
    throw new Error("HYPERSWITCH_CUSTOMER_ID is not set");
  }

  const plan = await getPlan(input.planId);
  if (!plan) {
    return { ok: false, error: `Unknown plan: ${input.planId}` };
  }

  const { data } = await createMandatePayment({
    customerId,
    amount: TRIAL_VERIFICATION_AMOUNT,
    mandateAmount: plan.amount,
    currency: plan.currency,
    ip: input.ip,
    userAgent: input.userAgent,
  });

  if (data.status !== "succeeded" || !data.mandate_id) {
    return { ok: false, error: data.error_message ?? data.status, payment: data };
  }

  const trialEndsAt = addInterval(new Date(), "day", TRIAL_DAYS).toISOString();
  const card = (data.payment_method_data as { card?: { last4?: string; card_network?: string } } | undefined)
    ?.card;

  const subscription = await createSubscription({
    customerId,
    planId: plan.id,
    status: "trialing",
    amount: plan.amount,
    currency: plan.currency,
    nextBillingAt: trialEndsAt,
    mandateId: data.mandate_id,
    paymentMethodId: data.payment_method_id ?? null,
    cardLast4: card?.last4 ?? null,
    cardBrand: card?.card_network ?? null,
  });

  await recordEvent({
    subscriptionId: subscription.id,
    type: "consent_given",
    paymentId: data.payment_id,
    payload: {
      mandate_id: data.mandate_id,
      payment_method_id: data.payment_method_id,
      verification_amount: TRIAL_VERIFICATION_AMOUNT,
      trial_days: TRIAL_DAYS,
      acceptance: data.mandate_data ?? null,
    },
  });

  return { ok: true, subscription, payment: data };
}
