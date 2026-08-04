import { NextResponse } from "next/server";
import { getPlan, getSubscription, listEvents } from "@/lib/db/queries";

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  const subscription = await getSubscription(id);
  if (!subscription) {
    return NextResponse.json({ error: "not found" }, { status: 404 });
  }

  return NextResponse.json({
    subscription,
    plan: (await getPlan(subscription.plan_id)) ?? null,
    events: await listEvents(id),
  });
}
