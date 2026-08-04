import { NextRequest, NextResponse } from "next/server";
import { listEvents } from "@/lib/db/queries";
import { startSubscription } from "@/lib/billing/signup";

export async function POST(req: NextRequest) {
  const { planId } = (await req.json().catch(() => ({}))) as { planId?: string };
  if (!planId) {
    return NextResponse.json({ error: "planId is required" }, { status: 400 });
  }

  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "127.0.0.1";
  const userAgent = req.headers.get("user-agent") ?? "Platter/1.0";

  const result = await startSubscription({ planId, ip, userAgent });

  if (!result.ok) {
    return NextResponse.json({ error: result.error, raw: result.payment }, { status: 502 });
  }

  return NextResponse.json({
    subscription: result.subscription,
    events: await listEvents(result.subscription.id),
    raw: result.payment,
  });
}
