import { NextRequest, NextResponse } from "next/server";
import { createMandatePayment, requireServerConfig } from "@/lib/hyperswitch";

export async function POST(req: NextRequest) {
  let customerId: string;
  try {
    ({ customerId } = requireServerConfig());
  } catch (err) {
    return NextResponse.json({ error: (err as Error).message }, { status: 500 });
  }

  const amount = Number(process.env.PLATTER_AMOUNT ?? 999);
  const currency = process.env.PLATTER_CURRENCY ?? "USD";
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "127.0.0.1";
  const userAgent = req.headers.get("user-agent") ?? "Platter/1.0";

  const { httpStatus, data } = await createMandatePayment({ customerId, amount, currency, ip, userAgent });

  return NextResponse.json(
    {
      paymentId: data.payment_id,
      status: data.status,
      mandateId: data.mandate_id ?? null,
      paymentMethodId: data.payment_method_id ?? null,
      raw: data,
    },
    { status: httpStatus }
  );
}
