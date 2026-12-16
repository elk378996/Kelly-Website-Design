import { revalidatePath } from "next/cache";
import { NextResponse } from "next/server";
import { requireViewer } from "@/lib/auth";
import { getDb } from "@/lib/db";
import { IMPORT_MAX_BYTES, applyImport, parseImport } from "@/lib/import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const viewer = await requireViewer();
  if (!viewer) return NextResponse.json({ ok: false, error: "Sign in to import." }, { status: 401 });
  if (viewer.role !== "owner") return NextResponse.json({ ok: false, error: "Only the owner can import history." }, { status: 403 });
  const url = new URL(request.url);
  const dryRun = url.searchParams.get("dryRun") !== "0";
  let text = "";
  const type = request.headers.get("content-type") ?? "";
  try {
    if (type.includes("multipart/form-data")) {
      const form = await request.formData();
      const file = form.get("file") ?? form.get("body");
      if (!(file instanceof File)) return NextResponse.json({ ok: false, error: "Choose a JSON or CSV file." }, { status: 400 });
      if (file.size > IMPORT_MAX_BYTES) return NextResponse.json({ ok: false, error: "File is larger than 2 MB." }, { status: 400 });
      text = await file.text();
    } else {
      text = await request.text();
      if (text.length > IMPORT_MAX_BYTES) return NextResponse.json({ ok: false, error: "File is larger than 2 MB." }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ ok: false, error: "That file could not be read." }, { status: 400 });
  }
  const parsed = parseImport(text);
  if (!parsed.ok) return NextResponse.json({ ok: false, errors: parsed.errors, counts: parsed.counts }, { status: 400 });
  if (dryRun) return NextResponse.json({ ok: true, dryRun: true, counts: parsed.counts });
  try {
    const db = await getDb();
    const counts = await db.transaction((sql) => applyImport(sql, viewer.id, parsed.document));
    revalidatePath("/", "layout");
    return NextResponse.json({ ok: true, dryRun: false, counts });
  } catch {
    return NextResponse.json({ ok: false, error: "The import could not be saved. Nothing was written." }, { status: 500 });
  }
}
