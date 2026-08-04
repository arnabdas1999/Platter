const BASE_URL = process.env.HYPERSWITCH_BASE_URL ?? "https://sandbox.hyperswitch.io";

export type HyperswitchPaymentResponse = {
  payment_id: string;
  status: string;
  mandate_id?: string | null;
  payment_method_id?: string | null;
  error_code?: string;
  error_message?: string;
  [key: string]: unknown;
};

export async function createHyperswitchPayment(
  body: Record<string, unknown>
): Promise<{ httpStatus: number; data: HyperswitchPaymentResponse }> {
  const secretKey = process.env.HYPERSWITCH_SECRET_KEY;
  if (!secretKey) {
    throw new Error("HYPERSWITCH_SECRET_KEY is not set");
  }

  const res = await fetch(`${BASE_URL}/payments`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "api-key": secretKey,
    },
    body: JSON.stringify(body),
  });

  const data = (await res.json()) as HyperswitchPaymentResponse;
  return { httpStatus: res.status, data };
}

// The only place that builds the CIT body. Both the manual /api/cit route
// and the subscription signup flow call through here — same reasoning as
// chargeOffSessionMandate below: one source of truth for a verified shape.
export async function createMandatePayment(input: {
  customerId: string;
  amount: number;
  currency: string;
  ip: string;
  userAgent: string;
  // The mandate's authorization ceiling for future off-session charges.
  // Defaults to `amount`, but a trial signup charges a small verification
  // amount now while the mandate still needs to cover the real plan price
  // later — Hyperswitch/Braintree allow these to differ (confirmed against
  // a real CIT call: amount=50 charged, ceiling=999 accepted).
  mandateAmount?: number;
}): Promise<{ httpStatus: number; data: HyperswitchPaymentResponse }> {
  const profileId = process.env.HYPERSWITCH_PROFILE_ID;
  if (!profileId) {
    throw new Error("HYPERSWITCH_PROFILE_ID is not set");
  }

  const customerAcceptance = {
    acceptance_type: "online",
    accepted_at: new Date().toISOString(),
    online: {
      ip_address: input.ip,
      user_agent: input.userAgent,
    },
  };

  const body = {
    amount: input.amount,
    currency: input.currency,
    confirm: true,
    customer_id: input.customerId,
    profile_id: profileId,
    setup_future_usage: "off_session",
    authentication_type: "no_three_ds",
    // Pin the connector — this profile also has Stripe attached, and Stripe
    // rejects raw card numbers in test mode, so leaving routing to decide
    // isn't reliable for this demo.
    connector: ["braintree"],
    customer_acceptance: customerAcceptance,
    mandate_data: {
      customer_acceptance: customerAcceptance,
      mandate_type: {
        multi_use: {
          amount: input.mandateAmount ?? input.amount,
          currency: input.currency,
        },
      },
    },
    payment_method: "card",
    payment_method_type: process.env.TEST_CARD_PAYMENT_METHOD_TYPE ?? "credit",
    payment_method_data: {
      card: {
        card_number: process.env.TEST_CARD_NUMBER ?? "4111111111111111",
        card_exp_month: process.env.TEST_CARD_EXP_MONTH ?? "12",
        card_exp_year: process.env.TEST_CARD_EXP_YEAR ?? "2030",
        card_cvc: process.env.TEST_CARD_CVC ?? "123",
        card_holder_name: process.env.TEST_CARD_HOLDER_NAME ?? "Ada Lovelace",
      },
    },
  };

  return createHyperswitchPayment(body);
}

// The only place that builds an off-session MIT body. Nothing but these
// fields: adding payment_method, payment_method_type or connector breaks
// routing with IR_39 on Braintree. Both the manual /api/mit route and the
// renewal scheduler call through here so there's one source of truth for
// that shape.
export async function chargeOffSessionMandate(input: {
  customerId: string;
  mandateId: string;
  amount: number;
  currency: string;
}): Promise<{ httpStatus: number; data: HyperswitchPaymentResponse }> {
  const profileId = process.env.HYPERSWITCH_PROFILE_ID;
  if (!profileId) {
    throw new Error("HYPERSWITCH_PROFILE_ID is not set");
  }

  const body = {
    amount: input.amount,
    currency: input.currency,
    confirm: true,
    customer_id: input.customerId,
    profile_id: profileId,
    off_session: true,
    mandate_id: input.mandateId,
  };

  return createHyperswitchPayment(body);
}

export function requireServerConfig() {
  const profileId = process.env.HYPERSWITCH_PROFILE_ID;
  const customerId = process.env.HYPERSWITCH_CUSTOMER_ID;
  if (!process.env.HYPERSWITCH_SECRET_KEY || !profileId || !customerId) {
    throw new Error(
      "Missing Hyperswitch env config: HYPERSWITCH_SECRET_KEY, HYPERSWITCH_PROFILE_ID, HYPERSWITCH_CUSTOMER_ID must be set in .env.local"
    );
  }
  return { profileId, customerId };
}
