import { NextResponse } from "next/server";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { mealPhoto } from "@/lib/records";
import { isUuid } from "@/lib/validate";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const viewer = await requireViewer();
  if (!viewer) return new NextResponse(null, { status: 401 });
  const { id } = await context.params;
  if (!isUuid(id)) return new NextResponse(null, { status: 404 });
  const photo = await mealPhoto(await getDb(), viewer.id, id);
  if (!photo) return new NextResponse(null, { status: 404 });
  return new NextResponse(new Uint8Array(photo.bytes), {
    headers: {
      "content-type": photo.type,
      "cache-control": "private, max-age=3600",
      "x-content-type-options": "nosniff",
    },
  });
}
