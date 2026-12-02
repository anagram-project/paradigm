import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/requireApiRole";
import { isKonsolidator } from "@/lib/wrProkjaAkses";
import { simpanWeeklyReportGabungan } from "@/lib/wrProkja";
import { getWeekInfo } from "@/lib/wrProkjaPeriode";
import { getWeeklyReportGabunganFolderId, uploadFileToSharepoint, buildNamaFileWeeklyReportGabungan } from "@/lib/sharepoint";

export const runtime = "nodejs";

const PATH = "/dashboard/konsolidasi/wr-prokja";
const MAX_SIZE_BYTES = Number(process.env.WR_PROKJA_MAX_UPLOAD_MB || 25) * 1024 * 1024;
const EXT_VALID = /\.(ppt|pptx)$/i;
const MIME_VALID = new Set([
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
]);

function getExtension(namaFileAsli) {
  const match = String(namaFileAsli || "").match(/\.(ppt|pptx)$/i);
  return match ? match[0] : ".pptx";
}

// POST /api/konsolidasi/wr-prokja/weekly-report
// multipart/form-data: file, weekOffset
//
// Khusus Konsolidator — mengunggah PPT hasil KONSOLIDASI/GABUNGAN seluruh
// program kerja ke folder "00 Weekly Report" di SharePoint (terpisah dari
// unggahan per-program-kerja lewat /api/konsolidasi/wr-prokja/upload).
export async function POST(request) {
  const guard = await requireApiRole(PATH);
  if (guard.response) return guard.response;
  const session = guard.session;
  if (!isKonsolidator(session)) {
    return NextResponse.json({ error: "Hanya Konsolidator yang dapat mengunggah Weekly Report gabungan." }, { status: 403 });
  }

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  const weekOffsetRaw = formData.get("weekOffset");
  const file = formData.get("file");

  if (!file || typeof file === "string") {
    return NextResponse.json({ error: "File belum dipilih." }, { status: 400 });
  }
  const namaFileAsli = file.name || "";
  const isPpt = MIME_VALID.has(file.type) || EXT_VALID.test(namaFileAsli);
  if (!isPpt) {
    return NextResponse.json({ error: "File harus berformat PPT atau PPTX." }, { status: 400 });
  }
  if (file.size > MAX_SIZE_BYTES) {
    return NextResponse.json(
      { error: `Ukuran file melebihi batas (${Math.round(MAX_SIZE_BYTES / (1024 * 1024))} MB). Perkecil dulu ukuran filenya.` },
      { status: 400 }
    );
  }

  try {
    const weekOffset = Number(weekOffsetRaw || 0);
    const weekInfo = getWeekInfo(Number.isFinite(weekOffset) ? weekOffset : 0);

    const buffer = Buffer.from(await file.arrayBuffer());
    const folderId = await getWeeklyReportGabunganFolderId(weekInfo);
    const filename = buildNamaFileWeeklyReportGabungan(weekInfo, getExtension(namaFileAsli));

    const uploaded = await uploadFileToSharepoint({
      folderId,
      filename,
      mimeType: file.type || "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      buffer,
    });

    const hasil = await simpanWeeklyReportGabungan({
      tabId: weekInfo.tabId,
      isoWeekYear: weekInfo.isoWeekYear,
      isoWeek: weekInfo.isoWeek,
      namaFile: uploaded.name,
      link: uploaded.webUrl,
      itemIdSharepoint: uploaded.id,
      nip: session.nip,
      nama: session.nama,
    });

    return NextResponse.json({ ok: true, ...hasil });
  } catch (error) {
    console.error("Gagal mengunggah Weekly Report gabungan ke SharePoint:", error);
    return NextResponse.json(
      { error: error.message || "Gagal mengunggah file ke SharePoint. Coba lagi beberapa saat." },
      { status: 500 }
    );
  }
}
