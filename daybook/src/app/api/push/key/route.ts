import { NextResponse } from "next/server";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { publicVapidKey } from "@/lib/reminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const viewer = await requireViewer();
  if (!viewer) return NextResponse.json({ ok: false }, { status: 401 });
  try {
    const publicKey = await publicVapidKey(await getDb());
    return NextResponse.json({ ok: true, publicKey });
  } catch {
    return NextResponse.json({ ok: false }, { status: 500 });
  }
}
