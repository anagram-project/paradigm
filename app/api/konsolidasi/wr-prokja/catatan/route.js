import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/requireApiRole";
import { isKonsolidator } from "@/lib/wrProkjaAkses";
import { simpanCatatanKonsolidator } from "@/lib/wrProkja";
import { getWeekInfo } from "@/lib/wrProkjaPeriode";

export const runtime = "nodejs";

const PATH = "/dashboard/konsolidasi/wr-prokja";

// POST /api/konsolidasi/wr-prokja/catatan
// JSON: { programKerjaId, weekOffset, catatan }
export async function POST(request) {
  const guard = await requireApiRole(PATH);
  if (guard.response) return guard.response;
  if (!isKonsolidator(guard.session)) {
    return NextResponse.json({ error: "Hanya Konsolidator yang dapat memberi catatan." }, { status: 403 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  const { programKerjaId, weekOffset, catatan } = body || {};
  if (!programKerjaId) {
    return NextResponse.json({ error: "Program kerja tidak valid." }, { status: 400 });
  }

  try {
    const weekInfo = getWeekInfo(Number(weekOffset) || 0);
    const hasil = await simpanCatatanKonsolidator({
      tabId: weekInfo.tabId,
      programKerjaId: String(programKerjaId),
      catatan: String(catatan || ""),
    });
    return NextResponse.json({ ok: true, ...hasil });
  } catch (error) {
    console.error("Gagal menyimpan catatan konsolidator:", error);
    return NextResponse.json({ error: "Gagal menyimpan catatan. Coba lagi beberapa saat." }, { status: 500 });
  }
}
