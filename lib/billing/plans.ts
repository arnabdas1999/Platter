import { getOrCreatePlan } from "../db/queries";
import type { Plan } from "../db/types";

const CURRENCY = process.env.PLATTER_CURRENCY ?? "USD";

const TIERS: { name: string; description: string; amount: number }[] = [
  { name: "Basic", description: "Free delivery on orders over $20", amount: 699 },
  { name: "Platter+", description: "Free delivery, no minimums, 5% back in credits", amount: 999 },
  { name: "Family", description: "Everything in Platter+, shared across 5 members", amount: 1499 },
];

export async function getOrCreatePlatterPlans(): Promise<Plan[]> {
  return Promise.all(
    TIERS.map((tier) =>
      getOrCreatePlan({
        name: tier.name,
        description: tier.description,
        amount: tier.amount,
        currency: CURRENCY,
        interval: "month",
      })
    )
  );
}
