import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/requireApiRole";
import { getMasterKLList } from "@/lib/tukinGajiWebMaster";
import { getAsnBulananSemuaSumber, hitungTotalAsnSemuaKL } from "@/lib/tukinGajiWebData";
import { getAssessmentMap, getAssessmentOrDefault } from "@/lib/tukinGajiWebAssessment";
import { bolehIsiAssessment } from "@/lib/tukinGajiWebAkses";
import { KATEGORI_PERMASALAHAN, LEVEL_PENGUKURAN_OUTPUT } from "@/lib/tukinGajiWebReferensi";

export const runtime = "nodejs";

const PATH = "/dashboard/perencanaan-strategi/tukin-gajiweb";

const TAHUN = 2026;
const NAMA_BULAN = ["Januari", "Februari", "Maret", "April", "Mei", "Juni", "Juli", "Agustus", "September", "Oktober", "November", "Desember"];

// Bulan Desember 2026 masih berjalan saat modul ini dibangun (3 Desember
// 2026) — workbook sumber sendiri menandai datanya sebagai "data sementara"
// (lihat sheet Referensi). Supaya kartu ringkasan & default filter periode
// tidak memakai data yang belum lengkap, default-nya dipatok ke November
// (index 10) dan Desember (index 11) selalu ditandai "provisional" di
// respons ini, terlepas dari tanggal hari ini. Kalau tahun berganti (2027+),
// nilai-nilai ini perlu ditinjau ulang bersama workbook tahun berjalan yang
// baru.
const BULAN_DEFAULT_INDEX = 10;
const BULAN_PROVISIONAL_INDEX = 11;

// GET /api/perencanaan-strategi/tukin-gajiweb
// Mengembalikan seluruh data yang dibutuhkan halaman dashboard Tukin
// GajiWeb dalam SATU response (98 baris K/L + ASN per bulan gabungan +
// assessment tersimpan + opsi referensi) — penyaringan Subdit/Seksi/bulan/
// pencarian & paginasi dilakukan di client, sama seperti pola WR Prokja.
export async function GET(request) {
  const guard = await requireApiRole(PATH);
  if (guard.response) return guard.response;
  const session = guard.session;

  try {
    const [masterList, asnGabungan, assessmentMap] = await Promise.all([
      getMasterKLList(),
      getAsnBulananSemuaSumber(),
      getAssessmentMap(),
    ]);

    const rows = masterList.map((kl) => {
      const asnPerBulan = asnGabungan.get(kl.kodeKL) || new Array(12).fill(0);
      const assessment = getAssessmentOrDefault(assessmentMap, kl.kodeKL);
      const sudahDiisi = Boolean(assessment.waktuUpdateIso);
      return {
        no: kl.no,
        kodeKL: kl.kodeKL,
        namaKL: kl.namaKL,
        subditUIC: kl.subditUIC,
        seksiUIC: kl.seksiUIC,
        asnPerBulan,
        assessment,
        sudahDiisi,
        bolehIsi: bolehIsiAssessment(session, kl.subditUIC, kl.seksiUIC),
      };
    });

    const totalAsnPerBulan = hitungTotalAsnSemuaKL(asnGabungan);

    const subditOptions = Array.from(new Set(rows.map((r) => r.subditUIC).filter(Boolean))).sort();
    const seksiOptions = Array.from(new Set(rows.map((r) => r.seksiUIC).filter(Boolean))).sort();

    return NextResponse.json({
      tahun: TAHUN,
      bulanOptions: NAMA_BULAN.map((label, index) => ({ index, label: `${label} ${TAHUN}` })),
      bulanDefaultIndex: BULAN_DEFAULT_INDEX,
      bulanProvisionalIndex: BULAN_PROVISIONAL_INDEX,
      totalAsnPerBulan,
      kategoriOptions: KATEGORI_PERMASALAHAN,
      levelOptions: LEVEL_PENGUKURAN_OUTPUT,
      subditOptions,
      seksiOptions,
      rows,
    });
  } catch (error) {
    console.error("Gagal mengambil data Tukin GajiWeb:", error);
    return NextResponse.json(
      { error: error.message || "Gagal mengambil data. Coba lagi beberapa saat." },
      { status: 500 }
    );
  }
}
