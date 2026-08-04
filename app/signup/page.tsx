"use client";

import { useEffect, useState, Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import type { Plan } from "@/lib/db/types";
import { formatMoney } from "@/lib/format";
import { setStoredSubscriptionId } from "@/lib/client/session";

function SignupForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const planId = searchParams.get("plan");

  const [plan, setPlan] = useState<Plan | null>(null);
  const [loadingPlan, setLoadingPlan] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetch("/api/plans")
      .then((res) => res.json())
      .then((data: { plans: Plan[] }) => {
        setPlan(data.plans.find((p) => p.id === planId) ?? data.plans[0] ?? null);
        setLoadingPlan(false);
      });
  }, [planId]);

  async function submit() {
    if (!plan) return;
    setSubmitting(true);
    setError(null);
    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: plan.id }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Something went wrong starting your trial.");
        setSubmitting(false);
        return;
      }
      setStoredSubscriptionId(data.subscription.id);
      router.push("/membership");
    } catch (err) {
      setError(String(err));
      setSubmitting(false);
    }
  }

  if (loadingPlan) {
    return <div className="container" style={{ padding: "4rem 1.5rem" }} />;
  }

  if (!plan) {
    return (
      <div className="container" style={{ padding: "4rem 1.5rem" }}>
        <p>Couldn&apos;t find that plan. Head back and pick one from the plans page.</p>
      </div>
    );
  }

  return (
    <div className="container" style={{ maxWidth: 520, padding: "3rem 1.5rem 5rem", display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div>
        <h1 className="page-title">Start your free trial</h1>
        <p className="page-subtitle">
          {plan.name} — {formatMoney(plan.amount, plan.currency)}/month after your 7-day trial.
        </p>
      </div>

      <div className="card" style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div className="form-field">
          <label className="form-label">Name on card</label>
          <input className="form-input" value="Arnab Mukherjee" disabled />
        </div>
        <div className="form-field">
          <label className="form-label">Card number</label>
          <input className="form-input" value="4111 1111 1111 1111" disabled />
        </div>
        <div className="form-row">
          <div className="form-field">
            <label className="form-label">Expiry</label>
            <input className="form-input" value="12 / 2030" disabled />
          </div>
          <div className="form-field">
            <label className="form-label">CVC</label>
            <input className="form-input" value="123" disabled />
          </div>
        </div>
        <p className="muted" style={{ fontSize: "0.75rem" }}>
          Sandbox demo — this form uses Hyperswitch&apos;s test card and won&apos;t process real
          payment details.
        </p>
      </div>

      <div className="banner banner-info">
        We&apos;ll verify your card with a $0.50 charge today. Your {formatMoney(plan.amount, plan.currency)}{" "}
        membership fee is charged once your trial ends — and only after we&apos;ve sent you a notice.
      </div>

      {error && <div className="banner banner-danger">{error}</div>}

      <button className="btn btn-primary btn-block" onClick={submit} disabled={submitting}>
        {submitting ? "Starting your trial…" : "Start my free trial"}
      </button>

      <p className="muted" style={{ fontSize: "0.75rem", textAlign: "center" }}>
        By continuing you agree to be charged {formatMoney(plan.amount, plan.currency)}/month after
        your trial, and consent to renewal notices and off-session charges on your card on file.
      </p>
    </div>
  );
}

export default function SignupPage() {
  return (
    <Suspense fallback={<div className="container" style={{ padding: "4rem 1.5rem" }} />}>
      <SignupForm />
    </Suspense>
  );
}
