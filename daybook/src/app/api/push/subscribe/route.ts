import { NextResponse } from "next/server";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { saveSubscription } from "@/lib/reminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer();
  if (!viewer) return NextResponse.json({ ok: false }, { status: 401 });
  const body = await request.json().catch(() => null) as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint : "";
  const p256dh = typeof body?.keys?.p256dh === "string" ? body.keys.p256dh : "";
  const auth = typeof body?.keys?.auth === "string" ? body.keys.auth : "";
  if (!endpoint.startsWith("https://") || endpoint.length > 2000 || p256dh.length < 8 || p256dh.length > 200 || auth.length < 8 || auth.length > 200) {
    return NextResponse.json({ ok: false }, { status: 400 });
  }
  await saveSubscription(await getDb(), viewer.id, { endpoint, p256dh, auth });
  return NextResponse.json({ ok: true });
}
