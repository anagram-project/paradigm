import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/requireApiRole";
import { isKonsolidator } from "@/lib/wrProkjaAkses";
import { tandaiKonsolidasiSelesai, simpanCatatanUmumPekan } from "@/lib/wrProkja";
import { getWeekInfo } from "@/lib/wrProkjaPeriode";

export const runtime = "nodejs";

const PATH = "/dashboard/konsolidasi/wr-prokja";

// POST /api/konsolidasi/wr-prokja/selesai
// JSON: { weekOffset, aksi: "selesai" | "catatan-umum", catatanUmum? }
export async function POST(request) {
  const guard = await requireApiRole(PATH);
  if (guard.response) return guard.response;
  const session = guard.session;
  if (!isKonsolidator(session)) {
    return NextResponse.json({ error: "Hanya Konsolidator yang dapat melakukan ini." }, { status: 403 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  const { weekOffset, aksi, catatanUmum } = body || {};

  try {
    const weekInfo = getWeekInfo(Number(weekOffset) || 0);

    if (aksi === "catatan-umum") {
      const hasil = await simpanCatatanUmumPekan({
        tabId: weekInfo.tabId,
        isoWeekYear: weekInfo.isoWeekYear,
        isoWeek: weekInfo.isoWeek,
        catatanUmum: String(catatanUmum || ""),
      });
      return NextResponse.json({ ok: true, ...hasil });
    }

    const hasil = await tandaiKonsolidasiSelesai({
      tabId: weekInfo.tabId,
      isoWeekYear: weekInfo.isoWeekYear,
      isoWeek: weekInfo.isoWeek,
      nip: session.nip,
      nama: session.nama,
      catatanUmum,
    });
    return NextResponse.json({ ok: true, ...hasil });
  } catch (error) {
    console.error("Gagal memperbarui status konsolidasi WR Prokja:", error);
    return NextResponse.json({ error: "Gagal menyimpan status konsolidasi. Coba lagi beberapa saat." }, { status: 500 });
  }
}
