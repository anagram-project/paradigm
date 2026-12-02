import { NextResponse } from "next/server";
import { requireApiRole } from "@/lib/requireApiRole";
import { getWrProkjaFolderId, uploadFileToSharepoint, buildNamaFileSharepoint } from "@/lib/sharepoint";
import { getPekanDetail, catatUnggahan } from "@/lib/wrProkja";
import { bolehUnggah } from "@/lib/wrProkjaAkses";
import { getWeekInfo } from "@/lib/wrProkjaPeriode";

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
// Mengunggah PPT ke SharePoint (s.kemenkeu.go.id/WRprogramkerja), BUKAN lagi
// ke Google Drive — sesuai permintaan pengguna (2 Des 2026). Nama file
// diubah otomatis ke format "NN <Nama Singkat> - Week N <Bulan> 'YY.pptx"
// persis seperti yang diminta; folder tujuan memakai nama folder ASLI yang
// sudah dibuat di SharePoint (kolom "Folder SharePoint" di master data).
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
    if (!target.folderSharepoint) {
      return NextResponse.json(
        {
          error:
            "Folder SharePoint untuk program kerja ini belum diatur. Hubungi Admin KKPA untuk mengisi kolom \"Folder SharePoint\" lewat menu Pengaturan.",
        },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const folderId = await getWrProkjaFolderId(weekInfo, target.folderSharepoint);
    const filename = buildNamaFileSharepoint({
      urutan: target.urutan,
      namaSingkat: target.namaSingkat || target.nama,
      weekInfo,
      extension: getExtension(namaFileAsli),
    });

    const uploaded = await uploadFileToSharepoint({
      folderId,
      filename,
      mimeType: file.type || "application/vnd.openxmlformats-officedocument.presentationml.presentation",
      buffer,
    });

    const hasil = await catatUnggahan({
      tabId: weekInfo.tabId,
      programKerjaId: String(programKerjaId),
      namaFile: uploaded.name,
      link: uploaded.webUrl,
      nip: session.nip,
      nama: session.nama,
      itemIdSharepoint: uploaded.id,
    });

    return NextResponse.json({ ok: true, ...hasil });
  } catch (error) {
    console.error("Gagal mengunggah file WR Prokja ke SharePoint:", error);
    return NextResponse.json(
      { error: error.message || "Gagal mengunggah file ke SharePoint. Coba lagi beberapa saat." },
      { status: 500 }
    );
  }
}
