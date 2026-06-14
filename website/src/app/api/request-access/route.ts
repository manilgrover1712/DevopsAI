import { NextResponse } from "next/server";
import { handleSubmission } from "@/lib/submit";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const result = await handleSubmission("request-access", body);
  if (!result.ok) {
    return NextResponse.json({ error: result.error }, { status: result.status });
  }
  return NextResponse.json({ ok: true });
}
