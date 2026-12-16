import { NextResponse } from "next/server";
import { requireViewer } from "@/lib/auth";
import { csvTemplate, emptyImportDocument } from "@/lib/import";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const viewer = await requireViewer();
  if (!viewer || viewer.role !== "owner") {
    return new NextResponse("Owner sign-in required.", { status: 401 });
  }
  const format = new URL(request.url).searchParams.get("format");
  if (format === "csv") {
    return new NextResponse(csvTemplate(), {
      headers: {
        "content-type": "text/csv; charset=utf-8",
        "content-disposition": "attachment; filename=\"daybook-import.csv\"",
        "cache-control": "no-store",
      },
    });
  }
  return new NextResponse(`${JSON.stringify(emptyImportDocument(), null, 2)}\n`, {
    headers: {
      "content-type": "application/json; charset=utf-8",
      "content-disposition": "attachment; filename=\"daybook-import.json\"",
      "cache-control": "no-store",
    },
  });
}
