import { NextResponse } from "next/server";
import { getSubscription, listEvents } from "@/lib/db/queries";
import { sendSimulatedNotice } from "@/lib/billing/notice";

export async function POST(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;

  try {
    await sendSimulatedNotice(id);
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 404 });
  }

  return NextResponse.json({ subscription: await getSubscription(id), events: await listEvents(id) });
}
