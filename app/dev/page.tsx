"use client";

import { useEffect, useState } from "react";
import type { Plan, Subscription, SubscriptionEvent } from "@/lib/db/types";
import { formatMoney } from "@/lib/format";
import { clearStoredSubscriptionId, getStoredSubscriptionId, setStoredSubscriptionId } from "@/lib/client/session";

type Outcome =
  | { outcome: "deferred"; subscription: Subscription; reason: string }
  | { outcome: "charged"; subscription: Subscription; paymentId: string }
  | { outcome: "charge_failed"; subscription: Subscription; paymentId: string | null; error: string }
  | { outcome: "error"; error: string };

const EVENT_COLOR: Record<string, string> = {
  consent_given: "#888",
  notice_due: "#888",
  notice_sent: "#2563eb",
  charge_attempted: "#888",
  charge_succeeded: "#2a6",
  charge_failed: "#c33",
  charge_deferred: "#b8860b",
  cancelled: "#c33",
};

function outcomeBanner(outcome: Outcome) {
  switch (outcome.outcome) {
    case "deferred":
      return { color: "#b8860b", text: `⏸ Deferred — ${outcome.reason}` };
    case "charged":
      return { color: "#2a6", text: `✓ Charged — payment ${outcome.paymentId} succeeded via Hyperswitch` };
    case "charge_failed":
      return { color: "#c33", text: `✗ Charge failed — ${outcome.error}` };
    case "error":
      return { color: "#c33", text: `✗ ${outcome.error}` };
  }
}

export default function DevToolsPage() {
  // --- reviewer-demo state ---
  const [plans, setPlans] = useState<Plan[]>([]);
  const [selectedPlanId, setSelectedPlanId] = useState<string>("");
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [events, setEvents] = useState<SubscriptionEvent[]>([]);
  const [noticeAllowed, setNoticeAllowed] = useState(false);
  const [loadingStart, setLoadingStart] = useState(false);
  const [loadingAdvance, setLoadingAdvance] = useState(false);
  const [lastOutcome, setLastOutcome] = useState<Outcome | null>(null);

  // This page is a time-machine for whatever membership currently exists
  // (the same one localStorage points at for the consumer pages), not an
  // isolated sandbox — so advancing here shows up on Membership/Notifications
  // when you switch back.
  useEffect(() => {
    fetch("/api/plans")
      .then((res) => res.json())
      .then((data: { plans: Plan[] }) => {
        setPlans(data.plans);
        setSelectedPlanId(data.plans[0]?.id ?? "");
      });

    const currentId = getStoredSubscriptionId();
    if (currentId) {
      fetch(`/api/subscriptions/${currentId}`)
        .then((res) => res.json())
        .then((data) => {
          if (data.subscription) {
            setSubscription(data.subscription);
            setEvents(data.events ?? []);
          }
        });
    }
  }, []);

  function startOver() {
    clearStoredSubscriptionId();
    setSubscription(null);
    setEvents([]);
    setLastOutcome(null);
    setNoticeAllowed(false);
  }

  async function startSubscription() {
    if (!selectedPlanId) return;
    setLoadingStart(true);
    setLastOutcome(null);
    try {
      const res = await fetch("/api/subscriptions", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ planId: selectedPlanId }),
      });
      const data = await res.json();
      if (res.ok) {
        setSubscription(data.subscription);
        setEvents(data.events);
        setStoredSubscriptionId(data.subscription.id);
      } else {
        setLastOutcome({ outcome: "error", error: data.error ?? "failed to start subscription" });
      }
    } catch (err) {
      setLastOutcome({ outcome: "error", error: String(err) });
    } finally {
      setLoadingStart(false);
    }
  }

  async function advance() {
    if (!subscription) return;
    setLoadingAdvance(true);
    try {
      if (noticeAllowed) {
        const noticeRes = await fetch(`/api/subscriptions/${subscription.id}/notice`, { method: "POST" });
        const noticeData = await noticeRes.json();
        if (noticeRes.ok) {
          setSubscription(noticeData.subscription);
          setEvents(noticeData.events);
        }
      }
      const res = await fetch(`/api/subscriptions/${subscription.id}/advance`, { method: "POST" });
      const data = await res.json();
      if (res.ok) {
        setSubscription(data.outcome.subscription);
        setEvents(data.events);
        setLastOutcome(data.outcome);
      } else {
        setLastOutcome({ outcome: "error", error: data.error ?? "advance failed" });
      }
    } catch (err) {
      setLastOutcome({ outcome: "error", error: String(err) });
    } finally {
      setLoadingAdvance(false);
    }
  }

  // --- raw payment-call demo state ---
  const [mandateId, setMandateId] = useState<string | null>(null);
  const [paymentMethodId, setPaymentMethodId] = useState<string | null>(null);
  const [loadingCit, setLoadingCit] = useState(false);
  const [loadingMit, setLoadingMit] = useState(false);
  const [rawLog, setRawLog] = useState<{ label: string; ok: boolean; data: unknown }[]>([]);

  async function runCit() {
    setLoadingCit(true);
    try {
      const res = await fetch("/api/cit", { method: "POST" });
      const data = await res.json();
      setRawLog((prev) => [{ label: "CIT — create mandate", ok: res.ok, data }, ...prev]);
      if (res.ok && data.mandateId) {
        setMandateId(data.mandateId);
        setPaymentMethodId(data.paymentMethodId ?? null);
      }
    } catch (err) {
      setRawLog((prev) => [{ label: "CIT — create mandate", ok: false, data: { error: String(err) } }, ...prev]);
    } finally {
      setLoadingCit(false);
    }
  }

  async function runMit() {
    if (!mandateId) return;
    setLoadingMit(true);
    try {
      const res = await fetch("/api/mit", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mandateId }),
      });
      const data = await res.json();
      setRawLog((prev) => [{ label: "MIT — off-session charge", ok: res.ok, data }, ...prev]);
    } catch (err) {
      setRawLog((prev) => [{ label: "MIT — off-session charge", ok: false, data: { error: String(err) } }, ...prev]);
    } finally {
      setLoadingMit(false);
    }
  }

  return (
    <div className="container" style={{ maxWidth: 760, padding: "3rem 1.5rem 5rem", display: "flex", flexDirection: "column", gap: "2.5rem" }}>
      <div className="banner banner-warning">
        ⚠ Developer &amp; QA tools — not part of the Platter product. Everything below hits the
        real Hyperswitch sandbox; nothing here is faked except the passage of time.
      </div>

      {/* ---------------- reviewer demo ---------------- */}
      <section style={{ display: "flex", flexDirection: "column", gap: "1.25rem" }}>
        <div>
          <h1 className="page-title" style={{ fontSize: "1.4rem" }}>
            Pre-debit notice gate
          </h1>
          <p className="page-subtitle">
            A renewal only fires if the customer was sent a notice within the required window
            before the scheduled charge. Miss it, and the charge defers instead of firing blind.
          </p>
          <p
            style={{
              fontSize: "0.78rem",
              marginTop: "0.5rem",
              padding: "0.4rem 0.6rem",
              background: "var(--surface-alt)",
              borderRadius: 6,
              display: "inline-block",
            }}
          >
            ⏱ Simulated clock — every payment call below hits the real Hyperswitch sandbox. Only
            the notice timestamp and the jump to the next billing date are simulated, so a
            1-month cycle can be reviewed in seconds instead of waiting a month.
          </p>
        </div>

        {!subscription ? (
          <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
            <select
              className="form-input"
              style={{ maxWidth: 220 }}
              value={selectedPlanId}
              onChange={(e) => setSelectedPlanId(e.target.value)}
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} — {formatMoney(p.amount, p.currency)}/mo
                </option>
              ))}
            </select>
            <button className="btn btn-primary" onClick={startSubscription} disabled={loadingStart || !selectedPlanId}>
              {loadingStart ? "Starting subscription…" : "Start subscription (real CIT)"}
            </button>
          </div>
        ) : (
          <>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="muted" style={{ fontSize: "0.78rem" }}>
                Operating on your current membership (id: <code>{subscription.id}</code>)
              </span>
              <button
                onClick={startOver}
                className="muted"
                style={{ background: "none", border: "none", fontSize: "0.75rem", textDecoration: "underline", cursor: "pointer" }}
              >
                start over with a different plan
              </button>
            </div>
            <div
              style={{
                fontSize: "0.85rem",
                display: "grid",
                gridTemplateColumns: "auto 1fr",
                columnGap: "0.75rem",
                rowGap: "0.25rem",
                opacity: 0.85,
              }}
            >
              <span>status</span>
              <code>{subscription.status}</code>
              <span>amount</span>
              <code>{formatMoney(subscription.amount, subscription.currency)} / month</code>
              <span>next_billing_at</span>
              <code>{subscription.next_billing_at}</code>
              <span>mandate_id</span>
              <code>{subscription.mandate_id}</code>
            </div>

            <div style={{ display: "flex", alignItems: "center", gap: "0.75rem", flexWrap: "wrap" }}>
              <span style={{ fontSize: "0.85rem", opacity: 0.75 }}>Notice before advancing:</span>
              <div className="toggle-group">
                <button
                  onClick={() => setNoticeAllowed(false)}
                  className={`toggle-option${!noticeAllowed ? " active" : ""}`}
                >
                  Suppressed
                </button>
                <button
                  onClick={() => setNoticeAllowed(true)}
                  className={`toggle-option${noticeAllowed ? " active" : ""}`}
                >
                  Will send
                </button>
              </div>

              <button className="btn btn-primary" onClick={advance} disabled={loadingAdvance}>
                {loadingAdvance ? "Advancing…" : "▶ Advance to next billing event"}
              </button>
            </div>

            {lastOutcome && (
              <div
                style={{
                  border: `1px solid ${outcomeBanner(lastOutcome).color}`,
                  color: outcomeBanner(lastOutcome).color,
                  borderRadius: 8,
                  padding: "0.6rem 0.9rem",
                  fontSize: "0.85rem",
                  fontWeight: 600,
                }}
              >
                {outcomeBanner(lastOutcome).text}
              </div>
            )}

            <div style={{ display: "flex", flexDirection: "column", gap: "0.4rem" }}>
              <div style={{ fontSize: "0.8rem", opacity: 0.6 }}>Event log</div>
              <div style={{ display: "flex", flexDirection: "column", gap: "0.3rem" }}>
                {events.map((e) => (
                  <div
                    key={e.id}
                    style={{
                      fontSize: "0.78rem",
                      display: "flex",
                      gap: "0.6rem",
                      borderLeft: `3px solid ${EVENT_COLOR[e.type] ?? "#888"}`,
                      paddingLeft: "0.6rem",
                    }}
                  >
                    <code style={{ opacity: 0.6, whiteSpace: "nowrap" }}>{e.occurred_at}</code>
                    <code style={{ color: EVENT_COLOR[e.type] ?? "inherit", fontWeight: 600 }}>{e.type}</code>
                    {e.payment_id && <code style={{ opacity: 0.6 }}>{e.payment_id}</code>}
                  </div>
                ))}
              </div>
            </div>
          </>
        )}
      </section>

      <hr className="divider" />

      {/* ---------------- raw payment calls (dev/debug) ---------------- */}
      <section style={{ display: "flex", flexDirection: "column", gap: "1rem" }}>
        <div>
          <h2 style={{ fontSize: "1rem", marginBottom: "0.25rem", fontWeight: 800 }}>Raw payment calls</h2>
          <p className="muted" style={{ fontSize: "0.8rem" }}>
            The original thinnest-slice buttons: CIT and MIT called directly, no subscription
            record involved. Useful for poking at Hyperswitch directly.
          </p>
        </div>

        <div style={{ display: "flex", gap: "0.75rem", flexWrap: "wrap" }}>
          <button className="btn btn-secondary" onClick={runCit} disabled={loadingCit}>
            {loadingCit ? "Running CIT…" : "Run CIT (create mandate)"}
          </button>

          <button className="btn btn-secondary" onClick={runMit} disabled={!mandateId || loadingMit}>
            {loadingMit ? "Running MIT…" : "Run MIT (off-session charge)"}
          </button>
        </div>

        <div className="muted" style={{ fontSize: "0.8rem", display: "flex", flexDirection: "column", gap: 4 }}>
          <div>
            mandate_id: <code>{mandateId ?? "—"}</code>
          </div>
          <div>
            payment_method_id: <code>{paymentMethodId ?? "—"}</code>
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "0.75rem" }}>
          {rawLog.map((entry, i) => (
            <div
              key={i}
              style={{
                border: `1px solid ${entry.ok ? "#2a6" : "#c33"}`,
                borderRadius: 8,
                padding: "0.6rem 0.8rem",
              }}
            >
              <div style={{ fontWeight: 600, marginBottom: "0.3rem", fontSize: "0.85rem" }}>
                {entry.ok ? "✓" : "✗"} {entry.label}
              </div>
              <pre
                style={{
                  fontSize: "0.7rem",
                  overflowX: "auto",
                  whiteSpace: "pre-wrap",
                  wordBreak: "break-word",
                }}
              >
                {JSON.stringify(entry.data, null, 2)}
              </pre>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
