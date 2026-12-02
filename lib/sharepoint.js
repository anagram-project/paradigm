import { NAMA_BULAN } from "@/lib/wrProkjaPeriode";

// --- Klien Microsoft Graph API untuk modul Konsolidasi > WR Prokja ---
//
// Dipakai untuk mengunggah file PPT ke SharePoint (menggantikan Google
// Drive, HANYA untuk modul WR Prokja — modul lain seperti Koreksi Nilai dan
// Naskah Dinas TETAP memakai lib/googleDrive.js, tidak disentuh sama sekali).
//
// Autentikasi memakai alur "client credentials" (aplikasi-ke-aplikasi, TANPA
// login pengguna) lewat Azure AD / Microsoft Entra ID — lihat panduan
// registrasi aplikasi yang diberikan terpisah ke pengguna. Variabel
// environment yang dibutuhkan:
//   AZURE_TENANT_ID      ID tenant (Directory ID) Azure AD Kemenkeu
//   AZURE_CLIENT_ID       ID aplikasi (Application ID) hasil registrasi
//   AZURE_CLIENT_SECRET   Client secret aplikasi tersebut
//   SHAREPOINT_HOSTNAME        default "kemenkeu.sharepoint.com"
//   SHAREPOINT_SITE_PATH       default "/sites/KPAI"
//   WR_PROKJA_SHAREPOINT_BASE_PATH
//     default "2026/Weekly Report Program Kerja 2026 - 2027" — path folder
//     (dipisah "/") TEPAT DI ATAS folder "Minggu ke-N <Bulan>" di SharePoint,
//     sesuai struktur asli yang sudah dibuat (dicek langsung 2 Des 2026).
//     Ganti nilai ini (tanpa perlu ubah kode) kalau tahun berganti & folder
//     induk baru dibuat, mis. untuk 2027: "2027/Weekly Report Program Kerja
//     2026 - 2027" (atau apa pun nama folder tahun berikutnya).

const GRAPH_BASE = "https://graph.microsoft.com/v1.0";
const NAMA_BULAN_SINGKAT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

// Nama folder "00" tempat Konsolidator mengunggah PPT hasil
// konsolidasi/gabungan seluruh program kerja (BUKAN per-program-kerja).
export const FOLDER_WEEKLY_REPORT_GABUNGAN = "00 Weekly Report";

let cachedToken = null;
let cachedTokenExpiresAt = 0;
let cachedSiteId = null;
let cachedDriveId = null;

async function parseGraphErrorDetail(res) {
  try {
    const body = await res.json();
    return body?.error?.message || "";
  } catch {
    return "";
  }
}

async function graphError(res, aksi) {
  const detail = await parseGraphErrorDetail(res);
  return new Error(`Gagal ${aksi} (HTTP ${res.status}). ${detail}`.trim());
}

function getBasePathSegments() {
  return (process.env.WR_PROKJA_SHAREPOINT_BASE_PATH || "2026/Weekly Report Program Kerja 2026 - 2027")
    .split("/")
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Nama folder pekan di SharePoint, mis. "Minggu ke-1 Desember" — sama persis format folder yang sudah ada. */
export function buildNamaFolderPekan(weekInfo) {
  return `Minggu ke-${weekInfo.weekOfMonth} ${NAMA_BULAN[weekInfo.bulanAcuan]}`;
}

/** Nama file sesuai format "NN <Nama Singkat> - Week N <Bulan> 'YY<ext>" persis permintaan pengguna (2 Des 2026). */
export function buildNamaFileSharepoint({ urutan, namaSingkat, weekInfo, extension }) {
  const nomor = String(urutan).padStart(2, "0");
  const bulanSingkat = NAMA_BULAN_SINGKAT[weekInfo.bulanAcuan];
  const tahun2Digit = String(weekInfo.tahunAcuan).slice(-2);
  const ext = extension.startsWith(".") ? extension : `.${extension}`;
  return `${nomor} ${namaSingkat} - Week ${weekInfo.weekOfMonth} ${bulanSingkat} '${tahun2Digit}${ext}`;
}

/** Nama file untuk PPT hasil konsolidasi/gabungan (folder "00 Weekly Report") — tidak memakai nomor "NN" karena bukan bagian dari 9 program kerja. */
export function buildNamaFileWeeklyReportGabungan(weekInfo, extension) {
  const bulanSingkat = NAMA_BULAN_SINGKAT[weekInfo.bulanAcuan];
  const tahun2Digit = String(weekInfo.tahunAcuan).slice(-2);
  const ext = extension.startsWith(".") ? extension : `.${extension}`;
  return `Weekly Report Gabungan - Week ${weekInfo.weekOfMonth} ${bulanSingkat} '${tahun2Digit}${ext}`;
}

async function getGraphToken() {
  if (cachedToken && Date.now() < cachedTokenExpiresAt - 60_000) return cachedToken;

  const tenantId = process.env.AZURE_TENANT_ID;
  const clientId = process.env.AZURE_CLIENT_ID;
  const clientSecret = process.env.AZURE_CLIENT_SECRET;
  if (!tenantId || !clientId || !clientSecret) {
    throw new Error(
      "Kredensial Microsoft Graph belum diatur. Pastikan AZURE_TENANT_ID, AZURE_CLIENT_ID, dan AZURE_CLIENT_SECRET sudah diisi di environment variables (lihat panduan registrasi aplikasi Azure AD / Entra ID)."
    );
  }

  const res = await fetch(`https://login.microsoftonline.com/${tenantId}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      scope: "https://graph.microsoft.com/.default",
      grant_type: "client_credentials",
    }),
  });
  if (!res.ok) throw await graphError(res, "mengambil token akses Microsoft Graph");
  const json = await res.json();
  cachedToken = json.access_token;
  cachedTokenExpiresAt = Date.now() + (json.expires_in || 3600) * 1000;
  return cachedToken;
}

async function getSiteId() {
  if (cachedSiteId) return cachedSiteId;
  const hostname = process.env.SHAREPOINT_HOSTNAME || "kemenkeu.sharepoint.com";
  const sitePath = process.env.SHAREPOINT_SITE_PATH || "/sites/KPAI";
  const token = await getGraphToken();
  const res = await fetch(`${GRAPH_BASE}/sites/${hostname}:${sitePath}`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw await graphError(res, "menemukan site SharePoint (cek SHAREPOINT_HOSTNAME / SHAREPOINT_SITE_PATH)");
  const json = await res.json();
  cachedSiteId = json.id;
  return cachedSiteId;
}

async function getDriveId() {
  if (cachedDriveId) return cachedDriveId;
  const siteId = await getSiteId();
  const token = await getGraphToken();
  const res = await fetch(`${GRAPH_BASE}/sites/${siteId}/drive`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw await graphError(res, "menemukan library dokumen (drive) SharePoint");
  const json = await res.json();
  cachedDriveId = json.id;
  return cachedDriveId;
}

async function listChildren(driveId, parentId) {
  const token = await getGraphToken();
  const res = await fetch(
    `${GRAPH_BASE}/drives/${driveId}/items/${parentId}/children?$select=id,name,folder&$top=200`,
    { headers: { authorization: `Bearer ${token}` } }
  );
  if (!res.ok) throw await graphError(res, "membaca isi folder SharePoint");
  const json = await res.json();
  return json.value || [];
}

/** Mencari sub-folder bernama `name` langsung di dalam `parentId`; kalau belum ada, dibuat. Dipakai berulang oleh ensureFolderPath untuk menyusuri/membuat rantai folder. */
async function findOrCreateFolder(driveId, parentId, name) {
  const children = await listChildren(driveId, parentId);
  const found = children.find((c) => c.folder && c.name === name);
  if (found) return found.id;

  const token = await getGraphToken();
  const res = await fetch(`${GRAPH_BASE}/drives/${driveId}/items/${parentId}/children`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ name, folder: {}, "@microsoft.graph.conflictBehavior": "fail" }),
  });
  if (res.status === 409) {
    // Kemungkinan race (proses lain baru saja membuat folder yang sama) — cari ulang sekali.
    const retry = await listChildren(driveId, parentId);
    const retryFound = retry.find((c) => c.folder && c.name === name);
    if (retryFound) return retryFound.id;
  }
  if (!res.ok) throw await graphError(res, `membuat folder "${name}" di SharePoint`);
  const created = await res.json();
  return created.id;
}

/** Menyusuri (atau membuat kalau belum ada) rantai folder sesuai `segments`, dimulai dari root drive, mengembalikan ID folder terakhir. */
export async function ensureFolderPath(segments) {
  const driveId = await getDriveId();
  let parentId = "root";
  for (const segment of segments) {
    parentId = await findOrCreateFolder(driveId, parentId, segment);
  }
  return parentId;
}

/**
 * ID folder tujuan untuk SATU program kerja pada SATU pekan, mis.:
 *   .../Minggu ke-1 Desember/08 Early Warning System
 * `folderSharepointNama` adalah nama folder ASLI (kolom "Folder SharePoint"
 * di master data, lib/wrProkjaMaster.js) — BUKAN hasil derivasi otomatis,
 * karena nomor di nama folder tidak selalu sama dengan nomor di nama file.
 */
export async function getWrProkjaFolderId(weekInfo, folderSharepointNama) {
  const segments = [...getBasePathSegments(), buildNamaFolderPekan(weekInfo), folderSharepointNama];
  return ensureFolderPath(segments);
}

/** ID folder "00 Weekly Report" (laporan gabungan/konsolidasi seluruh program kerja) pada satu pekan. */
export async function getWeeklyReportGabunganFolderId(weekInfo) {
  const segments = [...getBasePathSegments(), buildNamaFolderPekan(weekInfo), FOLDER_WEEKLY_REPORT_GABUNGAN];
  return ensureFolderPath(segments);
}

const SIMPLE_UPLOAD_MAX_BYTES = 4 * 1024 * 1024; // 4 MiB — di atas ini pakai upload session (chunked)
const UPLOAD_CHUNK_BYTES = 5 * 1024 * 1024; // 5 MiB, kelipatan 320 KiB sesuai syarat Microsoft Graph

/**
 * Mengunggah satu file (buffer) ke dalam folder `folderId`, menimpa kalau
 * nama file sama persis sudah ada (conflictBehavior "replace" — revisi PIC
 * tetap tercatat di riwayat versi lewat lib/wrProkja.js, bukan lewat versi
 * bawaan SharePoint). Mengembalikan { id, name, webUrl }.
 */
export async function uploadFileToSharepoint({ folderId, filename, mimeType, buffer }) {
  const driveId = await getDriveId();
  const encodedName = encodeURIComponent(filename);
  const token = await getGraphToken();

  if (buffer.length <= SIMPLE_UPLOAD_MAX_BYTES) {
    const res = await fetch(`${GRAPH_BASE}/drives/${driveId}/items/${folderId}:/${encodedName}:/content`, {
      method: "PUT",
      headers: { authorization: `Bearer ${token}`, "content-type": mimeType || "application/octet-stream" },
      body: buffer,
    });
    if (!res.ok) throw await graphError(res, "mengunggah file ke SharePoint");
    return res.json();
  }

  const sessionRes = await fetch(`${GRAPH_BASE}/drives/${driveId}/items/${folderId}:/${encodedName}:/createUploadSession`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify({ item: { "@microsoft.graph.conflictBehavior": "replace", name: filename } }),
  });
  if (!sessionRes.ok) throw await graphError(sessionRes, "membuat sesi unggah SharePoint");
  const session = await sessionRes.json();
  const uploadUrl = session.uploadUrl;

  let start = 0;
  let lastJson = null;
  while (start < buffer.length) {
    const end = Math.min(start + UPLOAD_CHUNK_BYTES, buffer.length);
    const chunk = buffer.subarray(start, end);
    const chunkRes = await fetch(uploadUrl, {
      method: "PUT",
      headers: {
        "content-length": String(chunk.length),
        "content-range": `bytes ${start}-${end - 1}/${buffer.length}`,
      },
      body: chunk,
    });
    if (!chunkRes.ok) throw await graphError(chunkRes, "mengunggah bagian file ke SharePoint");
    if (end === buffer.length) lastJson = await chunkRes.json();
    start = end;
  }
  return lastJson;
}

/**
 * Mengunduh isi file (buffer) dari SharePoint berdasarkan ID item-nya —
 * dipakai untuk "Download All (ZIP)" di halaman Konsolidator. Mengembalikan
 * null (tanpa error) kalau `itemId` kosong atau file sudah tidak ada.
 */
export async function downloadFileBufferByItemId(itemId) {
  if (!itemId) return null;
  const driveId = await getDriveId();
  const token = await getGraphToken();
  const res = await fetch(`${GRAPH_BASE}/drives/${driveId}/items/${itemId}/content`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw await graphError(res, "mengunduh file dari SharePoint");
  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
