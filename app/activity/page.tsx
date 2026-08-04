"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Subscription, SubscriptionEvent } from "@/lib/db/types";
import { formatDateTime } from "@/lib/format";
import { getStoredSubscriptionId } from "@/lib/client/session";

const EVENT_COLOR: Record<string, string> = {
  consent_given: "var(--text-muted)",
  notice_due: "var(--text-muted)",
  notice_sent: "var(--info)",
  charge_attempted: "var(--text-muted)",
  charge_succeeded: "var(--success)",
  charge_failed: "var(--danger)",
  charge_deferred: "var(--warning)",
  cancelled: "var(--danger)",
};

export default function ActivityPage() {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [events, setEvents] = useState<SubscriptionEvent[]>([]);
  const [loading, setLoading] = useState(true);
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  useEffect(() => {
    const id = getStoredSubscriptionId();
    const result = id ? fetch(`/api/subscriptions/${id}`).then((res) => res.json()) : Promise.resolve(null);

    result.then((data) => {
      if (data?.subscription) {
        setSubscription(data.subscription);
        setEvents(data.events ?? []);
      }
      setLoading(false);
    });
  }, []);

  function toggle(id: string) {
    setExpanded((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  if (loading) {
    return <div className="container" style={{ padding: "4rem 1.5rem" }} />;
  }

  if (!subscription) {
    return (
      <div className="container" style={{ padding: "4rem 1.5rem" }}>
        <div className="empty-state">
          <p style={{ marginBottom: "1rem" }}>No membership yet — nothing to show here.</p>
          <Link href="/" className="btn btn-primary">
            Choose a plan
          </Link>
        </div>
      </div>
    );
  }

  const ordered = [...events].reverse();

  return (
    <div className="container" style={{ maxWidth: 640, padding: "3rem 1.5rem 5rem", display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div>
        <h1 className="page-title">Consent &amp; activity log</h1>
        <p className="page-subtitle">
          The full record for this membership — consent, notices, and every charge attempt,
          exactly as it would be produced in a billing dispute.
        </p>
      </div>

      <div className="card" style={{ padding: "0 1.5rem" }}>
        {ordered.length === 0 ? (
          <div className="empty-state">No activity yet.</div>
        ) : (
          ordered.map((event) => {
            const isOpen = expanded.has(event.id);
            return (
              <div className="activity-item" key={event.id} style={{ flexDirection: "column" }}>
                <div style={{ display: "flex", gap: "0.75rem", width: "100%" }}>
                  <span className="activity-dot" style={{ background: EVENT_COLOR[event.type] ?? "var(--text-muted)" }} />
                  <div style={{ flex: 1 }}>
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "0.5rem", flexWrap: "wrap" }}>
                      <span className="activity-type">{event.type}</span>
                      <span className="activity-time">{formatDateTime(event.occurred_at)}</span>
                    </div>
                    {event.payment_id && <div className="muted" style={{ fontSize: "0.75rem" }}>{event.payment_id}</div>}
                    {event.payload && (
                      <button
                        onClick={() => toggle(event.id)}
                        className="muted"
                        style={{
                          background: "none",
                          border: "none",
                          padding: 0,
                          marginTop: "0.3rem",
                          fontSize: "0.72rem",
                          textDecoration: "underline",
                          cursor: "pointer",
                        }}
                      >
                        {isOpen ? "Hide details" : "View details"}
                      </button>
                    )}
                    {isOpen && event.payload && (
                      <pre className="activity-payload">{JSON.stringify(JSON.parse(event.payload), null, 2)}</pre>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
