"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Plan, Subscription } from "@/lib/db/types";
import { formatDate, formatMoney } from "@/lib/format";
import { getStoredSubscriptionId } from "@/lib/client/session";

const STATUS_BADGE: Record<string, { label: string; className: string }> = {
  trialing: { label: "Free trial", className: "badge-info" },
  active: { label: "Active", className: "badge-success" },
  paused: { label: "Paused", className: "badge-warning" },
  cancelled: { label: "Cancelled", className: "badge-neutral" },
};

export default function MembershipPage() {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [loading, setLoading] = useState(true);
  const [cancelling, setCancelling] = useState(false);
  const [confirmingCancel, setConfirmingCancel] = useState(false);

  function load() {
    const id = getStoredSubscriptionId();
    const result = id ? fetch(`/api/subscriptions/${id}`).then((res) => res.json()) : Promise.resolve(null);

    result.then((data) => {
      if (data?.subscription) {
        setSubscription(data.subscription);
        setPlan(data.plan);
      }
      setLoading(false);
    });
  }

  useEffect(load, []);

  async function cancel() {
    if (!subscription) return;
    setCancelling(true);
    const res = await fetch(`/api/subscriptions/${subscription.id}/cancel`, { method: "POST" });
    const data = await res.json();
    if (res.ok) {
      setSubscription(data.subscription);
    }
    setCancelling(false);
    setConfirmingCancel(false);
  }

  if (loading) {
    return <div className="container" style={{ padding: "4rem 1.5rem" }} />;
  }

  if (!subscription || !plan) {
    return (
      <div className="container" style={{ padding: "4rem 1.5rem" }}>
        <div className="empty-state">
          <p style={{ marginBottom: "1rem" }}>You don&apos;t have a Platter membership yet.</p>
          <Link href="/" className="btn btn-primary">
            Choose a plan
          </Link>
        </div>
      </div>
    );
  }

  const badge = STATUS_BADGE[subscription.status] ?? STATUS_BADGE.active;
  const isCancelled = subscription.status === "cancelled";

  return (
    <div className="container" style={{ maxWidth: 560, padding: "3rem 1.5rem 5rem", display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "1rem" }}>
        <div>
          <h1 className="page-title">Your membership</h1>
          <p className="page-subtitle">{plan.name}</p>
        </div>
        <span className={`badge ${badge.className}`}>{badge.label}</span>
      </div>

      <div className="card">
        <div className="stat-list">
          <div className="stat-row">
            <span className="stat-label">Plan</span>
            <span className="stat-value">{plan.name}</span>
          </div>
          <div className="stat-row">
            <span className="stat-label">Amount</span>
            <span className="stat-value">
              {formatMoney(subscription.amount, subscription.currency)} / month
            </span>
          </div>
          <div className="stat-row">
            <span className="stat-label">
              {isCancelled ? "Ended" : subscription.status === "trialing" ? "Trial ends" : "Next charge"}
            </span>
            <span className="stat-value">{formatDate(subscription.next_billing_at)}</span>
          </div>
          <div className="stat-row">
            <span className="stat-label">Payment method</span>
            <span className="stat-value">
              {subscription.card_brand ?? "Card"} •••• {subscription.card_last4 ?? "----"}
            </span>
          </div>
        </div>
      </div>

      {subscription.status === "trialing" && (
        <div className="banner banner-info">
          You&apos;re in your free trial. We&apos;ll send a notice before your card is charged —
          you can cancel any time before {formatDate(subscription.next_billing_at)}.
        </div>
      )}

      {!isCancelled && (
        <div>
          {!confirmingCancel ? (
            <button className="btn btn-danger" onClick={() => setConfirmingCancel(true)}>
              Cancel membership
            </button>
          ) : (
            <div className="card" style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
              <p style={{ fontSize: "0.88rem" }}>
                Cancel your {plan.name} membership? You&apos;ll keep access until{" "}
                {formatDate(subscription.next_billing_at)} and won&apos;t be charged again.
              </p>
              <div style={{ display: "flex", gap: "0.6rem" }}>
                <button className="btn btn-danger" onClick={cancel} disabled={cancelling}>
                  {cancelling ? "Cancelling…" : "Yes, cancel"}
                </button>
                <button className="btn btn-secondary" onClick={() => setConfirmingCancel(false)}>
                  Never mind
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {isCancelled && (
        <div className="banner banner-neutral" style={{ background: "var(--surface-alt)", color: "var(--text-muted)" }}>
          This membership is cancelled.{" "}
          <Link href="/" style={{ textDecoration: "underline" }}>
            Start a new plan
          </Link>
        </div>
      )}
    </div>
  );
}
