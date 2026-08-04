import { randomUUID } from "node:crypto";
import { ensureSchema, getSql } from "./client";
import type { EventType, Plan, Subscription, SubscriptionEvent, SubscriptionStatus } from "./types";

function id(prefix: string): string {
  return `${prefix}_${randomUUID().replace(/-/g, "")}`;
}

export async function createPlan(input: {
  name: string;
  description?: string | null;
  amount: number;
  currency: string;
  interval: string;
  intervalCount?: number;
}): Promise<Plan> {
  await ensureSchema();
  const plan: Plan = {
    id: id("plan"),
    name: input.name,
    description: input.description ?? null,
    amount: input.amount,
    currency: input.currency,
    billing_interval: input.interval,
    interval_count: input.intervalCount ?? 1,
    created_at: new Date().toISOString(),
  };
  await getSql()`
    INSERT INTO plans (id, name, description, amount, currency, billing_interval, interval_count, created_at)
    VALUES (${plan.id}, ${plan.name}, ${plan.description}, ${plan.amount}, ${plan.currency}, ${plan.billing_interval}, ${plan.interval_count}, ${plan.created_at})
  `;
  return plan;
}

export async function getPlan(planId: string): Promise<Plan | undefined> {
  await ensureSchema();
  const rows = await getSql()`SELECT * FROM plans WHERE id = ${planId}`;
  return rows[0] as Plan | undefined;
}

export async function getOrCreatePlan(input: {
  name: string;
  description?: string | null;
  amount: number;
  currency: string;
  interval: string;
  intervalCount?: number;
}): Promise<Plan> {
  await ensureSchema();
  const rows = await getSql()`
    SELECT * FROM plans
    WHERE name = ${input.name} AND amount = ${input.amount} AND currency = ${input.currency} AND billing_interval = ${input.interval}
    LIMIT 1
  `;
  if (rows[0]) return rows[0] as Plan;
  return createPlan(input);
}

export async function listPlans(): Promise<Plan[]> {
  await ensureSchema();
  const rows = await getSql()`SELECT * FROM plans ORDER BY amount ASC`;
  return rows as Plan[];
}

export async function createSubscription(input: {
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
}): Promise<Subscription> {
  await ensureSchema();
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
  await getSql()`
    INSERT INTO subscriptions
      (id, customer_id, plan_id, mandate_id, payment_method_id, card_last4, card_brand, status, amount, currency, next_billing_at, created_at, updated_at)
    VALUES
      (${sub.id}, ${sub.customer_id}, ${sub.plan_id}, ${sub.mandate_id}, ${sub.payment_method_id}, ${sub.card_last4}, ${sub.card_brand}, ${sub.status}, ${sub.amount}, ${sub.currency}, ${sub.next_billing_at}, ${sub.created_at}, ${sub.updated_at})
  `;
  return sub;
}

export async function getSubscription(subscriptionId: string): Promise<Subscription | undefined> {
  await ensureSchema();
  const rows = await getSql()`SELECT * FROM subscriptions WHERE id = ${subscriptionId}`;
  return rows[0] as Subscription | undefined;
}

export async function listSubscriptions(): Promise<Subscription[]> {
  await ensureSchema();
  const rows = await getSql()`SELECT * FROM subscriptions ORDER BY created_at DESC`;
  return rows as Subscription[];
}

// trialing subscriptions become due exactly like active ones: next_billing_at
// for a trialing row is the trial-end date, and that first post-trial charge
// goes through the exact same gate as every renewal after it.
export async function listDueSubscriptions(asOf: string = new Date().toISOString()): Promise<Subscription[]> {
  await ensureSchema();
  const rows = await getSql()`
    SELECT * FROM subscriptions
    WHERE status IN ('active', 'trialing') AND next_billing_at <= ${asOf}
    ORDER BY next_billing_at
  `;
  return rows as Subscription[];
}

export async function updateSubscription(
  subscriptionId: string,
  patch: Partial<
    Pick<Subscription, "status" | "mandate_id" | "payment_method_id" | "next_billing_at">
  >
): Promise<Subscription> {
  await ensureSchema();
  const current = await getSubscription(subscriptionId);
  if (!current) {
    throw new Error(`Subscription ${subscriptionId} not found`);
  }
  const next: Subscription = { ...current, ...patch, updated_at: new Date().toISOString() };
  await getSql()`
    UPDATE subscriptions
    SET status = ${next.status},
        mandate_id = ${next.mandate_id},
        payment_method_id = ${next.payment_method_id},
        next_billing_at = ${next.next_billing_at},
        updated_at = ${next.updated_at}
    WHERE id = ${next.id}
  `;
  return next;
}

export async function recordEvent(input: {
  subscriptionId: string;
  type: EventType;
  occurredAt?: string;
  paymentId?: string | null;
  payload?: unknown;
}): Promise<SubscriptionEvent> {
  await ensureSchema();
  const event: SubscriptionEvent = {
    id: id("evt"),
    subscription_id: input.subscriptionId,
    type: input.type,
    occurred_at: input.occurredAt ?? new Date().toISOString(),
    payment_id: input.paymentId ?? null,
    payload: input.payload !== undefined ? JSON.stringify(input.payload) : null,
    created_at: new Date().toISOString(),
  };
  await getSql()`
    INSERT INTO events (id, subscription_id, type, occurred_at, payment_id, payload, created_at)
    VALUES (${event.id}, ${event.subscription_id}, ${event.type}, ${event.occurred_at}, ${event.payment_id}, ${event.payload}, ${event.created_at})
  `;
  return event;
}

export async function listEvents(subscriptionId: string): Promise<SubscriptionEvent[]> {
  await ensureSchema();
  const rows = await getSql()`SELECT * FROM events WHERE subscription_id = ${subscriptionId} ORDER BY occurred_at ASC`;
  return rows as SubscriptionEvent[];
}
