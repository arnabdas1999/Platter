import { NextResponse } from "next/server";
import { getOrCreatePlatterPlans } from "@/lib/billing/plans";

export async function GET() {
  return NextResponse.json({ plans: await getOrCreatePlatterPlans() });
}
