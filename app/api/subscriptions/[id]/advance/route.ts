import { NextResponse } from "next/server";
import { listEvents } from "@/lib/db/queries";
import { runRenewal } from "@/lib/billing/renew";

// "Advancing the clock" to the next billing event means exactly one thing:
// call the same runRenewal a real scheduler would call once next_billing_at
// actually arrives. Nothing here is demo-only except the timing of the call.
export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    const outcome = await runRenewal(id);
    return NextResponse.json({ outcome, events: await listEvents(id) });
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 400 });
  }
}
