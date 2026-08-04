import { NextRequest, NextResponse } from "next/server";
import { chargeOffSessionMandate, requireServerConfig } from "@/lib/hyperswitch";

export async function POST(req: NextRequest) {
  let customerId: string;
  try {
    ({ customerId } = requireServerConfig());
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }

  const { mandateId } = (await req.json()) as { mandateId?: string };
  if (!mandateId) {
    return NextResponse.json({ error: "mandateId is required" }, { status: 400 });
  }

  const amount = Number(process.env.PLATTER_AMOUNT ?? 999);
  const currency = process.env.PLATTER_CURRENCY ?? "USD";

  const { httpStatus, data } = await chargeOffSessionMandate({
    customerId,
    mandateId,
    amount,
    currency,
  });

  return NextResponse.json(
    {
      paymentId: data.payment_id,
      status: data.status,
      raw: data,
    },
    { status: httpStatus }
  );
}
