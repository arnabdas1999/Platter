import { randomUUID } from "node:crypto";
import { getDb } from "./client";
import type { EventType, Plan, Subscription, SubscriptionEvent, SubscriptionStatus } from "./types";

function id(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, "")}`;
}

export function createPlan(input: {
  name: string;
  description?: string | null;
  amount: number;
  currency: string;
  interval: string;
  intervalCount?: number;
}): Plan {
  const plan: Plan = {
    id: id("plan"),
    name: input.name,
    description: input.description ?? null,
    amount: input.amount,
    currency: input.currency,
    interval: input.interval,
    interval_count: input.intervalCount ?? 1,
    created_at: new Date().toISOString(),
  };
  getDb()
    .prepare(
      `INSERT INTO plans (id, name, description, amount, currency, interval, interval_count, created_at)
       VALUES (@id, @name, @description, @amount, @currency, @interval, @interval_count, @created_at)`
    )
    .run(plan);
  return plan;
}

export function getPlan(planId: string): Plan | undefined {
  return getDb().prepare(`SELECT * FROM plans WHERE id = ?`).get(planId) as Plan | undefined;
}

export function getOrCreatePlan(input: {
  name: string;
  description?: string | null;
  amount: number;
  currency: string;
  interval: string;
  intervalCount?: number;
}): Plan {
  const existing = getDb()
    .prepare(
      `SELECT * FROM plans WHERE name = ? AND amount = ? AND currency = ? AND interval = ? LIMIT 1`
    )
    .get(input.name, input.amount, input.currency, input.interval) as Plan | undefined;
  return existing ?? createPlan(input);
}

export function listPlans(): Plan[] {
  return getDb().prepare(`SELECT * FROM plans ORDER BY amount ASC`).all() as Plan[];
}

export function createSubscription(input: {
  customerId: string;
  planId: string;
  status: SubscriptionStatus;
  amount: number;
  currency: string;
  nextBillingAt: string;
  mandateId?: string | null;
  paymentMethodId?: string | null;
  cardLast4?: string | null;
  cardBrand?: string | null;
}): Subscription {
  const now = new Date().toISOString();
  const sub: Subscription = {
    id: id("sub"),
    customer_id: input.customerId,
    plan_id: input.planId,
    mandate_id: input.mandateId ?? null,
    payment_method_id: input.paymentMethodId ?? null,
    card_last4: input.cardLast4 ?? null,
    card_brand: input.cardBrand ?? null,
    status: input.status,
    amount: input.amount,
    currency: input.currency,
    next_billing_at: input.nextBillingAt,
    created_at: now,
    updated_at: now,
  };
  getDb()
    .prepare(
      `INSERT INTO subscriptions
         (id, customer_id, plan_id, mandate_id, payment_method_id, card_last4, card_brand, status, amount, currency, next_billing_at, created_at, updated_at)
       VALUES (@id, @customer_id, @plan_id, @mandate_id, @payment_method_id, @card_last4, @card_brand, @status, @amount, @currency, @next_billing_at, @created_at, @updated_at)`
    )
    .run(sub);
  return sub;
}

export function getSubscription(subscriptionId: string): Subscription | undefined {
  return getDb().prepare(`SELECT * FROM subscriptions WHERE id = ?`).get(subscriptionId) as
    | Subscription
    | undefined;
}

export function listSubscriptions(): Subscription[] {
  return getDb().prepare(`SELECT * FROM subscriptions ORDER BY created_at DESC`).all() as Subscription[];
}

// trialing subscriptions become due exactly like active ones: next_billing_at
// for a trialing row is the trial-end date, and that first post-trial charge
// goes through the exact same gate as every renewal after it.
export function listDueSubscriptions(asOf: string = new Date().toISOString()): Subscription[] {
  return getDb()
    .prepare(
      `SELECT * FROM subscriptions WHERE status IN ('active', 'trialing') AND next_billing_at <= ? ORDER BY next_billing_at`
    )
    .all(asOf) as Subscription[];
}

export function updateSubscription(
  subscriptionId: string,
  patch: Partial<
    Pick<Subscription, "status" | "mandate_id" | "payment_method_id" | "next_billing_at">
  >
): Subscription {
  const current = getSubscription(subscriptionId);
  if (!current) {
    throw new Error(`Subscription ${subscriptionId} not found`);
  }
  const next: Subscription = { ...current, ...patch, updated_at: new Date().toISOString() };
  getDb()
    .prepare(
      `UPDATE subscriptions
       SET status = @status,
           mandate_id = @mandate_id,
           payment_method_id = @payment_method_id,
           next_billing_at = @next_billing_at,
           updated_at = @updated_at
       WHERE id = @id`
    )
    .run(next);
  return next;
}

export function recordEvent(input: {
  subscriptionId: string;
  type: EventType;
  occurredAt?: string;
  paymentId?: string | null;
  payload?: unknown;
}): SubscriptionEvent {
  const event: SubscriptionEvent = {
    id: id("evt"),
    subscription_id: input.subscriptionId,
    type: input.type,
    occurred_at: input.occurredAt ?? new Date().toISOString(),
    payment_id: input.paymentId ?? null,
    payload: input.payload !== undefined ? JSON.stringify(input.payload) : null,
    created_at: new Date().toISOString(),
  };
  getDb()
    .prepare(
      `INSERT INTO events (id, subscription_id, type, occurred_at, payment_id, payload, created_at)
       VALUES (@id, @subscription_id, @type, @occurred_at, @payment_id, @payload, @created_at)`
    )
    .run(event);
  return event;
}

export function listEvents(subscriptionId: string): SubscriptionEvent[] {
  return getDb()
    .prepare(`SELECT * FROM events WHERE subscription_id = ? ORDER BY occurred_at ASC`)
    .all(subscriptionId) as SubscriptionEvent[];
}
