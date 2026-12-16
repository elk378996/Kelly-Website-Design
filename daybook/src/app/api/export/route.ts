import { NextResponse } from "next/server";
import { requireViewer } from "@/lib/auth";
import { backupCsv, backupForUser, historyCsv, importDocumentForUser } from "@/lib/backup";
import { getDb } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer();
  if (!viewer) return new NextResponse("Sign in to export.", { status: 401 });
  const url = new URL(request.url);
  const format = url.searchParams.get("format") ?? "json";
  const photos = url.searchParams.get("photos") === "1";
  try {
    const db = await getDb();
    if (format === "import" || format === "import-csv") {
      const document = await importDocumentForUser(db, viewer.id);
      if (format === "import-csv") return file(historyCsv(document), "text/csv; charset=utf-8", "daybook-import.csv");
      return file(`${JSON.stringify(document, null, 2)}\n`, "application/json; charset=utf-8", "daybook-import.json");
    }
    const backup = await backupForUser(db, viewer, photos);
    if (format === "csv") return file(backupCsv(backup), "text/csv; charset=utf-8", "daybook-backup.csv");
    return file(`${JSON.stringify(backup, null, 2)}\n`, "application/json; charset=utf-8", "daybook-backup.json");
  } catch {
    return new NextResponse("Export could not be built.", { status: 500 });
  }
}

function file(body: string, type: string, name: string) {
  return new NextResponse(body, {
    headers: {
      "content-type": type,
      "content-disposition": `attachment; filename="${name}"`,
      "cache-control": "no-store",
    },
  });
}
