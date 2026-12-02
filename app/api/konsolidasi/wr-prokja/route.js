import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/requireApiRole";
import { getWeekInfo, listWeekOptions, statusUnggahBaris, statusKonsolidasi } from "@/lib/wrProkjaPeriode";
import { getPekanDetail, getPekanMeta } from "@/lib/wrProkja";
import { isKonsolidator, bolehUnggah } from "@/lib/wrProkjaAkses";

export const runtime = "nodejs";

const PATH = "/dashboard/konsolidasi/wr-prokja";
const RIWAYAT_JUMLAH_PEKAN = 12;

function baseRowSummary(pk, now) {
  const status = statusUnggahBaris(pk.deadlinePicAt, pk.unggahan.waktuUnggahIso, now);
  return {
    id: pk.id,
    nama: pk.nama,
    pic: pk.pic,
    definisi: pk.definisi,
    urutan: pk.urutan,
    statusUnggah: status,
    namaFile: pk.unggahan.namaFile,
    link: pk.unggahan.link,
    diunggahOlehNip: pk.unggahan.diunggahOlehNip,
    diunggahOlehNama: pk.unggahan.diunggahOlehNama,
    waktuUnggahIso: pk.unggahan.waktuUnggahIso,
    riwayatVersi: pk.unggahan.riwayatVersi,
    catatanKonsolidator: pk.unggahan.catatanKonsolidator,
  };
}

async function buildPekanPayload(weekInfo, session) {
  const now = new Date();
  const rows = await getPekanDetail(weekInfo.tabId);
  const meta = await getPekanMeta(weekInfo.tabId, weekInfo.isoWeekYear, weekInfo.isoWeek);

  const baris = rows.map((pk) => ({
    ...pk,
    deadlinePicAt: weekInfo.deadlinePicAt,
  }));

  const totalSudahUnggah = baris.filter((b) => b.unggahan.waktuUnggahIso).length;

  return {
    periode: {
      tabId: weekInfo.tabId,
      isoWeekYear: weekInfo.isoWeekYear,
      isoWeek: weekInfo.isoWeek,
      label: weekInfo.label,
      rentangLabel: weekInfo.rentangLabel,
      mondayLabel: weekInfo.mondayLabel,
      fridayLabel: weekInfo.fridayLabel,
      deadlinePicAt: weekInfo.deadlinePicAt,
      deadlineKonsolidasiAt: weekInfo.deadlineKonsolidasiAt,
      weekOffset: weekInfo.weekOffset,
    },
    statusKonsolidasi: statusKonsolidasi(baris.length, totalSudahUnggah, meta.selesai),
    konsolidasiSelesai: meta.selesai,
    diselesaikanOlehNama: meta.diselesaikanOlehNama,
    waktuSelesaiIso: meta.waktuSelesaiIso,
    catatanUmum: meta.catatanUmum,
    weeklyReportGabungan: {
      namaFile: meta.wrGabunganNamaFile,
      link: meta.wrGabunganLink,
      diunggahOlehNama: meta.wrGabunganDiunggahOlehNama,
      waktuUnggahIso: meta.wrGabunganWaktuUnggahIso,
    },
    totalProgramKerja: baris.length,
    totalSudahUnggah,
    programKerja: baris.map((pk) => ({
      ...baseRowSummary(pk, now),
      bolehUnggah: bolehUnggah(session, pk.unitKerjaBerwenang),
    })),
    sayaKonsolidator: isKonsolidator(session),
  };
}

// GET /api/konsolidasi/wr-prokja?weekOffset=0            -> detail satu pekan
// GET /api/konsolidasi/wr-prokja?mode=riwayat             -> ringkasan N pekan terakhir
export async function GET(request) {
  const guard = await requireApiRole(PATH);
  if (guard.response) return guard.response;

  const { searchParams } = new URL(request.url);
  const mode = searchParams.get("mode") || "pekan";

  try {
    if (mode === "riwayat") {
      const weeks = listWeekOptions(RIWAYAT_JUMLAH_PEKAN);
      const riwayat = [];
      for (const w of weeks) {
        const rows = await getPekanDetail(w.tabId);
        const meta = await getPekanMeta(w.tabId, w.isoWeekYear, w.isoWeek);
        const totalSudahUnggah = rows.filter((r) => r.unggahan.waktuUnggahIso).length;
        riwayat.push({
          tabId: w.tabId,
          label: w.label,
          rentangLabel: w.rentangLabel,
          weekOffset: w.weekOffset,
          totalProgramKerja: rows.length,
          totalSudahUnggah,
          statusKonsolidasi: statusKonsolidasi(rows.length, totalSudahUnggah, meta.selesai),
        });
      }
      return NextResponse.json({ ok: true, riwayat, sayaKonsolidator: isKonsolidator(guard.session) });
    }

    const weekOffset = Number(searchParams.get("weekOffset") || 0);
    const weekInfo = getWeekInfo(Number.isFinite(weekOffset) ? weekOffset : 0);
    const payload = await buildPekanPayload(weekInfo, guard.session);
    return NextResponse.json({ ok: true, ...payload });
  } catch (error) {
    console.error("Gagal memuat data WR Prokja:", error);
    return NextResponse.json({ error: "Gagal memuat data WR Prokja. Coba lagi beberapa saat." }, { status: 500 });
  }
}
