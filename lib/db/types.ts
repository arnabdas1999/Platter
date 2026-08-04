export type SubscriptionStatus = "trialing" | "active" | "paused" | "cancelled";

export type EventType =
  | "consent_given"
  | "notice_due"
  | "notice_sent"
  | "charge_attempted"
  | "charge_succeeded"
  | "charge_failed"
  | "charge_deferred"
  | "cancelled";

export type Plan = {
  id: string;
  name: string;
  description: string | null;
  amount: number;
  currency: string;
  billing_interval: string;
  interval_count: number;
  created_at: string;
};

export type Subscription = {
  id: string;
  customer_id: string;
  plan_id: string;
  mandate_id: string | null;
  payment_method_id: string | null;
  card_last4: string | null;
  card_brand: string | null;
  status: SubscriptionStatus;
  amount: number;
  currency: string;
  next_billing_at: string;
  created_at: string;
  updated_at: string;
};

export type SubscriptionEvent = {
  id: string;
  subscription_id: string;
  type: EventType;
  occurred_at: string;
  payment_id: string | null;
  payload: string | null;
  created_at: string;
};
