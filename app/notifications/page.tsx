"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Plan, Subscription, SubscriptionEvent } from "@/lib/db/types";
import { eventToNotification } from "@/lib/notifications";
import { formatDateTime } from "@/lib/format";
import { getStoredSubscriptionId } from "@/lib/client/session";

const TONE_STYLE: Record<string, { bg: string; fg: string }> = {
  success: { bg: "var(--success-bg)", fg: "var(--success)" },
  warning: { bg: "var(--warning-bg)", fg: "var(--warning)" },
  danger: { bg: "var(--danger-bg)", fg: "var(--danger)" },
  info: { bg: "var(--info-bg)", fg: "var(--info)" },
};

export default function NotificationsPage() {
  const [subscription, setSubscription] = useState<Subscription | null>(null);
  const [plan, setPlan] = useState<Plan | null>(null);
  const [events, setEvents] = useState<SubscriptionEvent[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const id = getStoredSubscriptionId();
    const result = id ? fetch(`/api/subscriptions/${id}`).then((res) => res.json()) : Promise.resolve(null);

    result.then((data) => {
      if (data?.subscription) {
        setSubscription(data.subscription);
        setPlan(data.plan);
        setEvents(data.events ?? []);
      }
      setLoading(false);
    });
  }, []);

  if (loading) {
    return <div className="container" style={{ padding: "4rem 1.5rem" }} />;
  }

  if (!subscription || !plan) {
    return (
      <div className="container" style={{ padding: "4rem 1.5rem" }}>
        <div className="empty-state">
          <p style={{ marginBottom: "1rem" }}>No membership yet — no notifications to show.</p>
          <Link href="/" className="btn btn-primary">
            Choose a plan
          </Link>
        </div>
      </div>
    );
  }

  const notifications = events
    .map((e) => ({ event: e, notification: eventToNotification(e, plan.name) }))
    .filter((n): n is { event: SubscriptionEvent; notification: NonNullable<typeof n.notification> } => n.notification !== null)
    .reverse();

  return (
    <div className="container" style={{ maxWidth: 560, padding: "3rem 1.5rem 5rem", display: "flex", flexDirection: "column", gap: "1.5rem" }}>
      <div>
        <h1 className="page-title">Notifications</h1>
        <p className="page-subtitle">Everything we&apos;ve told you about your membership.</p>
      </div>

      <div className="card" style={{ padding: "0 1.5rem" }}>
        {notifications.length === 0 ? (
          <div className="empty-state">Nothing here yet.</div>
        ) : (
          notifications.map(({ event, notification }) => {
            const tone = TONE_STYLE[notification.tone];
            return (
              <div className="notification-item" key={event.id}>
                <div className="notification-icon" style={{ background: tone.bg, color: tone.fg }}>
                  {notification.icon}
                </div>
                <div>
                  <div className="notification-title">{notification.title}</div>
                  <div className="notification-body">{notification.body}</div>
                  <div className="notification-time">{formatDateTime(event.occurred_at)}</div>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
