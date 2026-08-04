import { NextResponse } from "next/server";
import { listEvents } from "@/lib/db/queries";
import { cancelSubscription } from "@/lib/billing/cancel";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const subscription = await cancelSubscription(id);
    return NextResponse.json({ subscription, events: await listEvents(id) });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }
}
