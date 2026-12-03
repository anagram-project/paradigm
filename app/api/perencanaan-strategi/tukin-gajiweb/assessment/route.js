import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/requireApiRole";
import { getMasterKLList } from "@/lib/tukinGajiWebMaster";
import { simpanAssessment } from "@/lib/tukinGajiWebAssessment";
import { bolehIsiAssessment } from "@/lib/tukinGajiWebAkses";
import { isKategoriValid, isLevelPengukuranValid } from "@/lib/tukinGajiWebReferensi";

export const runtime = "nodejs";

const PATH = "/dashboard/perencanaan-strategi/tukin-gajiweb";
const MAX_TEKS = 1000;

// POST /api/perencanaan-strategi/tukin-gajiweb/assessment
// JSON: { kodeKL, catatanImplementasi, kategoriPermasalahan, pendetilanIsu,
//         analisisOptimalisasi, levelPengukuran }
//
// Menyimpan isian panel "Assessment Strategi 2027" untuk satu baris K/L.
// Wewenang dicocokkan ke Subdit UIC/Seksi UIC baris itu (lib/tukinGajiWebMaster.js)
// lewat lib/tukinGajiWebAkses.js — sama pola dengan WR Prokja.
export async function POST(request) {
  const guard = await requireApiRole(PATH);
  if (guard.response) return guard.response;
  const session = guard.session;

  let body;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  const {
    kodeKL,
    catatanImplementasi = "",
    kategoriPermasalahan = "",
    pendetilanIsu = "",
    analisisOptimalisasi = "",
    levelPengukuran = "",
  } = body || {};

  if (!kodeKL) {
    return NextResponse.json({ error: "Kode K/L tidak valid." }, { status: 400 });
  }
  if (kategoriPermasalahan && !isKategoriValid(kategoriPermasalahan)) {
    return NextResponse.json({ error: "Kategori Permasalahan/Isu Utama tidak valid." }, { status: 400 });
  }
  if (levelPengukuran && !isLevelPengukuranValid(levelPengukuran)) {
    return NextResponse.json({ error: "Level Pengukuran Output tidak valid." }, { status: 400 });
  }
  for (const [label, value] of [
    ["Catatan Implementasi Berjalan", catatanImplementasi],
    ["Pendetilan Permasalahan/Isu Utama", pendetilanIsu],
    ["Analisis Singkat Potensi Optimalisasi di 2027", analisisOptimalisasi],
  ]) {
    if (String(value || "").length > MAX_TEKS) {
      return NextResponse.json({ error: `${label} maksimal ${MAX_TEKS} karakter.` }, { status: 400 });
    }
  }

  try {
    const masterList = await getMasterKLList();
    const target = masterList.find((kl) => kl.kodeKL === String(kodeKL));
    if (!target) {
      return NextResponse.json({ error: "K/L tidak ditemukan." }, { status: 404 });
    }
    if (!bolehIsiAssessment(session, target.subditUIC, target.seksiUIC)) {
      return NextResponse.json(
        { error: "Anda tidak berwenang mengisi assessment untuk K/L ini." },
        { status: 403 }
      );
    }

    const hasil = await simpanAssessment({
      kodeKL: target.kodeKL,
      catatanImplementasi,
      kategoriPermasalahan,
      pendetilanIsu,
      analisisOptimalisasi,
      levelPengukuran,
      nip: session.nip,
      nama: session.nama,
    });

    return NextResponse.json({ ok: true, assessment: hasil });
  } catch (error) {
    console.error("Gagal menyimpan assessment Tukin GajiWeb:", error);
    return NextResponse.json(
      { error: error.message || "Gagal menyimpan assessment. Coba lagi beberapa saat." },
      { status: 500 }
    );
  }
}
