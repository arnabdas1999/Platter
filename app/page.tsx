import Link from "next/link";
import { getOrCreatePlatterPlans } from "@/lib/billing/plans";
import { formatMoney } from "@/lib/format";

// This page touches the db (seeding/reading plans) — force it to run per
// request rather than let Next statically prerender it at build time.
export const dynamic = "force-dynamic";

const FEATURED_PLAN_NAME = "Platter+";

export default async function Home() {
  const plans = await getOrCreatePlatterPlans();

  return (
    <div className="container" style={{ padding: "3.5rem 1.5rem 5rem", display: "flex", flexDirection: "column", gap: "2.5rem" }}>
      <section style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: "0.75rem", alignItems: "center" }}>
        <span className="badge badge-neutral">7-day free trial · cancel anytime</span>
        <h1 className="page-title" style={{ fontSize: "2.1rem" }}>
          Free delivery. Member pricing.
          <br />
          No surprise charges.
        </h1>
        <p className="page-subtitle" style={{ maxWidth: 480 }}>
          Every Platter membership renewal is preceded by a notice — if we can&apos;t confirm you
          were told, we don&apos;t charge you. Pick a plan to start your free trial.
        </p>
      </section>

      <section className="plan-grid">
        {plans.map((plan) => {
          const featured = plan.name === FEATURED_PLAN_NAME;
          return (
            <div key={plan.id} className={`plan-card${featured ? " plan-card--featured" : ""}`}>
              {featured && <span className="plan-badge">Most popular</span>}
              <div className="plan-name">{plan.name}</div>
              <div className="plan-price">
                {formatMoney(plan.amount, plan.currency)}
                <small> / month</small>
              </div>
              <p className="plan-description">{plan.description}</p>
              <Link
                href={`/signup?plan=${plan.id}`}
                className={`btn btn-block ${featured ? "btn-primary" : "btn-secondary"}`}
              >
                Start free trial
              </Link>
            </div>
          );
        })}
      </section>

      <section className="card" style={{ display: "flex", flexDirection: "column", gap: "0.5rem" }}>
        <div style={{ fontWeight: 800 }}>How the free trial works</div>
        <p className="muted" style={{ fontSize: "0.88rem", lineHeight: 1.6 }}>
          We verify your card with a small $0.50 charge today — not your membership fee. Your
          plan price is charged once, after your 7-day trial ends, and only after we&apos;ve sent
          you a renewal notice. You can cancel from the Membership page any time before then.
        </p>
      </section>
    </div>
  );
}
