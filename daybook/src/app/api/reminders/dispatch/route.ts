import { NextResponse } from "next/server";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { dispatchAll, dispatchUser } from "@/lib/reminders";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  return dispatch(request, false);
}

export async function POST(request: Request) {
  return dispatch(request, true);
}

async function dispatch(request: Request, allowUser: boolean) {
  const secret = process.env.CRON_SECRET?.trim();
  const header = request.headers.get("authorization") ?? "";
  if (secret && header === `Bearer ${secret}`) {
    const sent = await dispatchAll(await getDb());
    return NextResponse.json({ ok: true, sent });
  }
  if (!allowUser) return NextResponse.json({ ok: false }, { status: 401 });
  const viewer = await requireViewer();
  if (!viewer) return NextResponse.json({ ok: false }, { status: 401 });
  const sent = await dispatchUser(await getDb(), viewer);
  return NextResponse.json({ ok: true, sent });
}
