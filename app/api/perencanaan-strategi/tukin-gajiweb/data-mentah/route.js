import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/requireApiRole";
import { daftarSumberData, gantiDataSumber } from "@/lib/tukinGajiWebData";

export const runtime = "nodejs";

// Khusus Admin KKPA — lihat lib/roles.js ADMIN_ONLY_PATHS.
const PATH = "/dashboard/perencanaan-strategi/tukin-gajiweb/data-mentah";

// GET /api/perencanaan-strategi/tukin-gajiweb/data-mentah — daftar 5 sumber data mentah (nama tab).
export async function GET() {
  const guard = await requireApiRole(PATH);
  if (guard.response) return guard.response;
  return NextResponse.json({ sumber: daftarSumberData() });
}

// POST /api/perencanaan-strategi/tukin-gajiweb/data-mentah
// JSON: { sourceKey, teks } — `teks` adalah data yang ditempel (TSV: kddept,
// nmdept, jmljan..jmldes dipisah TAB, satu baris per K/L, TANPA header).
// MENGGANTI PENUH isi tab sumber terkait (bukan menambah/menggabung) — sesuai
// catatan di sheet Referensi workbook asli ("tempel ekspor baru di sheet
// masing-masing dengan format kolom yang sama").
export async function POST(request) {
  const guard = await requireApiRole(PATH);
  if (guard.response) return guard.response;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  const { sourceKey, teks } = body || {};
  if (!sourceKey || typeof teks !== "string" || !teks.trim()) {
    return NextResponse.json({ error: "Sumber data dan teks data wajib diisi." }, { status: 400 });
  }

  const rows = [];
  const baris = teks.split(/\r?\n/).filter((line) => line.trim());
  for (const line of baris) {
    const kolom = line.split("\t");
    if (kolom.length < 14) {
      return NextResponse.json(
        { error: `Baris "${line.slice(0, 40)}..." tidak lengkap. Setiap baris harus punya 14 kolom (kddept, nmdept, 12 bulan) dipisah TAB.` },
        { status: 400 }
      );
    }
    const kddept = String(kolom[0]).trim();
    const nmdept = String(kolom[1]).trim();
    const bulan = kolom.slice(2, 14).map((v) => Number(String(v).replace(/\./g, "").trim()) || 0);
    if (!kddept) continue;
    rows.push({ kddept, nmdept, bulan });
  }

  if (rows.length === 0) {
    return NextResponse.json({ error: "Tidak ada baris data yang valid." }, { status: 400 });
  }

  try {
    const hasil = await gantiDataSumber(sourceKey, rows);
    return NextResponse.json({ ok: true, ...hasil });
  } catch (error) {
    console.error("Gagal memperbarui data mentah Tukin GajiWeb:", error);
    return NextResponse.json(
      { error: error.message || "Gagal memperbarui data. Coba lagi beberapa saat." },
      { status: 500 }
    );
  }
}
