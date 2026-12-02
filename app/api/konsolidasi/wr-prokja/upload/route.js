import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/requireApiRole";
import { getWrProkjaFolderId, uploadFileToDrive } from "@/lib/googleDrive";
import { getPekanDetail, catatUnggahan } from "@/lib/wrProkja";
import { bolehUnggah } from "@/lib/wrProkjaAkses";
import { getWeekInfo, buildNamaFileProgramKerja } from "@/lib/wrProkjaPeriode";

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

// POST /api/konsolidasi/wr-prokja/upload
// multipart/form-data: file, programKerjaId, weekOffset
//
// Mengunggah PPT ke Google Drive (akun pribadi lewat OAuth — lihat
// lib/googleDrive.js), DI BAWAH folder "WR Prokja" terpisah dari modul lain.
// Integrasi SharePoint (lib/sharepoint.js) sudah sempat dibangun tapi
// ditunda karena perlu registrasi aplikasi Azure AD dari IT Kemenkeu — kode
// itu dibiarkan ada (tidak dipakai) kalau suatu saat mau diaktifkan lagi.
// Nama file tetap dirapikan ke format "NN <Nama Singkat> - Week N <Bulan>
// 'YY.pptx" sesuai permintaan, terlepas dari tempat penyimpanannya.
export async function POST(request) {
  const guard = await requireApiRole(PATH);
  if (guard.response) return guard.response;
  const session = guard.session;

  let formData;
  try {
    formData = await request.formData();
  } catch {
    return NextResponse.json({ error: "Permintaan tidak valid." }, { status: 400 });
  }

  const programKerjaId = formData.get("programKerjaId");
  const weekOffsetRaw = formData.get("weekOffset");
  const file = formData.get("file");

  if (!programKerjaId) {
    return NextResponse.json({ error: "Program kerja tidak valid." }, { status: 400 });
  }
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

    const rows = await getPekanDetail(weekInfo.tabId);
    const target = rows.find((r) => r.id === String(programKerjaId));
    if (!target) {
      return NextResponse.json({ error: "Program kerja tidak ditemukan." }, { status: 404 });
    }
    if (!bolehUnggah(session, target.unitKerjaBerwenang)) {
      return NextResponse.json(
        { error: "Anda tidak berwenang mengunggah untuk program kerja ini." },
        { status: 403 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const folderId = await getWrProkjaFolderId(weekInfo.tabId, target.nama);
    const filename = buildNamaFileProgramKerja({
      urutan: target.urutan,
      namaSingkat: target.namaSingkat || target.nama,
      weekInfo,
      extension: getExtension(namaFileAsli),
    });

    const uploaded = await uploadFileToDrive({
      folderId,
      filename,
      mimeType: file.type || "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      buffer,
    });

    const hasil = await catatUnggahan({
      tabId: weekInfo.tabId,
      programKerjaId: String(programKerjaId),
      namaFile: uploaded.name,
      link: uploaded.link,
      nip: session.nip,
      nama: session.nama,
    });

    return NextResponse.json({ ok: true, ...hasil });
  } catch (error) {
    console.error("Gagal mengunggah file WR Prokja ke Google Drive:", error);
    return NextResponse.json(
      { error: error.message || "Gagal mengunggah file ke Google Drive. Coba lagi beberapa saat." },
      { status: 500 }
    );
  }
}
