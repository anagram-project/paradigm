import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/requireApiRole";
import { isKonsolidator } from "@/lib/wrProkjaAkses";
import { getProgramKerjaList, updateProgramKerja } from "@/lib/wrProkjaMaster";

export const runtime = "nodejs";

const PATH = "/dashboard/konsolidasi/wr-prokja";

// GET /api/konsolidasi/wr-prokja/master — daftar master (dipakai halaman utama juga, lewat route induk; endpoint ini khusus utk layar kelola Admin).
export async function GET() {
  const guard = await requireApiRole(PATH);
  if (guard.response) return guard.response;
  try {
    const list = await getProgramKerjaList();
    return NextResponse.json({ ok: true, programKerja: list });
  } catch (error) {
    console.error("Gagal memuat master program kerja:", error);
    return NextResponse.json({ error: "Gagal memuat master data. Coba lagi beberapa saat." }, { status: 500 });
  }
}

// PUT /api/konsolidasi/wr-prokja/master — khusus Admin KKPA (Konsolidator/Administrator).
// JSON: { id, nama?, pic?, definisi?, unitKerjaBerwenang? (array of string) }
export async function PUT(request) {
  const guard = await requireApiRole(PATH);
  if (guard.response) return guard.response;
  if (!isKonsolidator(guard.session)) {
    return NextResponse.json({ error: "Hanya Administrator yang dapat mengubah master data." }, { status: 403 });
  }

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  const { id, ...perubahan } = body || {};
  if (!id) {
    return NextResponse.json({ error: "Id program kerja wajib diisi." }, { status: 400 });
  }

  try {
    const hasil = await updateProgramKerja(String(id), perubahan);
    return NextResponse.json({ ok: true, programKerja: hasil });
  } catch (error) {
    if (error.code === "NOT_FOUND") {
      return NextResponse.json({ error: error.message }, { status: 404 });
    }
    console.error("Gagal memperbarui master program kerja:", error);
    return NextResponse.json({ error: "Gagal menyimpan perubahan. Coba lagi beberapa saat." }, { status: 500 });
  }
}
