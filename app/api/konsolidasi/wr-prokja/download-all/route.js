import archiver from "archiver";
import { requireApiRole } from "@/lib/requireApiRole";
import { isKonsolidator } from "@/lib/wrProkjaAkses";
import { getPekanDetail } from "@/lib/wrProkja";
import { getWeekInfo } from "@/lib/wrProkjaPeriode";
import { downloadFileBufferByItemId } from "@/lib/sharepoint";

export const runtime = "nodejs";

const PATH = "/dashboard/konsolidasi/wr-prokja";

function sanitizeFilename(name) {
  return String(name || "file").replace(/[\\/:*?"<>|]+/g, "_");
}

// GET /api/konsolidasi/wr-prokja/download-all?weekOffset=0
// Hanya Konsolidator — mengunduh seluruh PPT yang sudah diunggah pada satu
// pekan sebagai satu file ZIP (program kerja yang belum diunggah dilewati).
export async function GET(request) {
  const guard = await requireApiRole(PATH);
  if (guard.response) return guard.response;
  if (!isKonsolidator(guard.session)) {
    return new Response(JSON.stringify({ error: "Hanya Konsolidator yang dapat mengunduh seluruh berkas." }), {
      status: 403,
      headers: { "content-type": "application/json" },
    });
  }

  const { searchParams } = new URL(request.url);
  const weekOffset = Number(searchParams.get("weekOffset") || 0);

  try {
    const weekInfo = getWeekInfo(Number.isFinite(weekOffset) ? weekOffset : 0);
    const rows = await getPekanDetail(weekInfo.tabId);
    const terunggah = rows.filter((r) => r.unggahan.link);

    if (terunggah.length === 0) {
      return new Response(JSON.stringify({ error: "Belum ada file yang diunggah pada pekan ini." }), {
        status: 404,
        headers: { "content-type": "application/json" },
      });
    }

    const archive = archiver("zip", { zlib: { level: 9 } });
    const chunks = [];
    archive.on("data", (chunk) => chunks.push(chunk));

    const archiveDone = new Promise((resolve, reject) => {
      archive.on("end", resolve);
      archive.on("error", reject);
    });

    for (const row of terunggah) {
      try {
        const buffer = await downloadFileBufferByItemId(row.unggahan.itemIdSharepoint);
        if (buffer) {
          archive.append(buffer, { name: `${sanitizeFilename(row.nama)}_${sanitizeFilename(row.unggahan.namaFile)}` });
        }
      } catch (err) {
        console.error(`Gagal mengambil file untuk ZIP (${row.nama}):`, err);
      }
    }

    archive.finalize();
    await archiveDone;

    const zipBuffer = Buffer.concat(chunks);
    return new Response(zipBuffer, {
      status: 200,
      headers: {
        "content-type": "application/zip",
        "content-disposition": `attachment; filename="WR-Prokja_${weekInfo.tabId}.zip"`,
      },
    });
  } catch (error) {
    console.error("Gagal membuat ZIP WR Prokja:", error);
    return new Response(JSON.stringify({ error: "Gagal membuat berkas ZIP. Coba lagi beberapa saat." }), {
      status: 500,
      headers: { "content-type": "application/json" },
    });
  }
}
