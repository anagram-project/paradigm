import { NAMA_BULAN } from "@/lib/wrProkjaPeriode";

// --- Klien SharePoint (Microsoft Graph API) untuk modul Konsolidasi > WR Prokja ---
//
// Dipakai untuk mengunggah file PPT ke SharePoint (menggantikan Google
// Drive, HANYA untuk modul WR Prokja — modul lain seperti Koreksi Nilai dan
// Naskah Dinas TETAP memakai lib/googleDrive.js, tidak disentuh sama sekali).
//
// PENTING — model autentikasi SENGAJA dipilih "delegated" (OAuth atas nama
// akun Microsoft Anda sendiri), BUKAN "app-only"/client-credentials, supaya
// TIDAK perlu izin "Sites.ReadWrite.All" yang mewajibkan Admin Tenant
// menekan tombol "Grant admin consent". Pola ini PERSIS sama seperti Google
// Drive di lib/googleDrive.js (OAuth atas nama akun Google Anda sendiri,
// lihat komentar di file itu) — izin yang dipakai (`Files.ReadWrite`,
// delegated) TIDAK memerlukan persetujuan admin, cukup persetujuan Anda
// sendiri sekali lewat /api/auth/sharepoint/start.
//
// Supaya tidak perlu izin "Sites.Read.All"/"Sites.ReadWrite.All" (yang JUGA
// mewajibkan admin consent) hanya untuk menemukan site/drive SharePoint-nya,
// folder dasar ditemukan lewat Microsoft Graph "Shares API"
// (GET /shares/{id}/driveItem) dari SATU URL folder yang sudah Anda salin
// sendiri lewat tombol "Copy link" di SharePoint — operasi ini dihitung
// sebagai "file/folder yang bisa diakses pengguna yang sedang login", jadi
// cukup dengan izin Files.ReadWrite biasa.
//
// Variabel environment yang dibutuhkan:
//   AZURE_CLIENT_ID        Application (client) ID hasil registrasi app
//   AZURE_CLIENT_SECRET    Client secret aplikasi tersebut
//   AZURE_TENANT_ID        Opsional — kosongkan untuk memakai "common"
//   SHAREPOINT_OAUTH_REDIRECT_URI
//     URL callback, mis. "https://paradigm-kappa.vercel.app/api/auth/sharepoint/callback"
//     (harus didaftarkan juga di app registration, menu Authentication).
//   SHAREPOINT_OAUTH_REFRESH_TOKEN
//     Diisi OTOMATIS lewat alur /api/auth/sharepoint/start (sekali saja,
//     lalu disalin manual ke env var Vercel) — lihat app/api/auth/sharepoint/.
//   SHAREPOINT_BASE_FOLDER_URL
//     Link ("Copy link") ke folder SharePoint TEPAT DI ATAS folder
//     "Minggu ke-N <Bulan>", mis. folder "Weekly Report Program Kerja 2026 -
//     2027". Ganti isi env var ini (tanpa perlu ubah kode) kalau tahun
//     berganti & folder induk baru dibuat.

const GRAPH_BASE = "https://graph.microsoft.com/v1.0";
const GRAPH_SCOPE = "offline_access https://graph.microsoft.com/Files.ReadWrite";
const NAMA_BULAN_SINGKAT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

// Nama folder "00" tempat Konsolidator mengunggah PPT hasil
// konsolidasi/gabungan seluruh program kerja (BUKAN per-program-kerja).
export const FOLDER_WEEKLY_REPORT_GABUNGAN = "00 Weekly Report";

let cachedToken = null;
let cachedTokenExpiresAt = 0;
let cachedBaseFolder = null; // { driveId, itemId }

async function parseGraphErrorDetail(res) {
  try {
    const body = await res.json();
    return body?.error?.message || body?.error_description || "";
  } catch {
    return "";
  }
}

async function graphError(res, aksi) {
  const detail = await parseGraphErrorDetail(res);
  return new Error(`Gagal ${aksi} (HTTP ${res.status}). ${detail}`.trim());
}

function getTenantSegment() {
  return process.env.AZURE_TENANT_ID || "common";
}

function requireClientCreds() {
  const clientId = process.env.AZURE_CLIENT_ID;
  const clientSecret = process.env.AZURE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new Error(
      "Kredensial aplikasi Azure AD belum diatur. Pastikan AZURE_CLIENT_ID dan AZURE_CLIENT_SECRET sudah diisi (lihat panduan registrasi aplikasi Azure AD / Entra ID)."
    );
  }
  return { clientId, clientSecret };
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

// --- Langkah 1 & 2 alur OAuth "hubungkan akun SharePoint saya" (lihat
// app/api/auth/sharepoint/start & /callback) — PERSIS pola
// getGoogleDriveAuthUrl/exchangeGoogleDriveAuthCode di lib/googleDrive.js.

/** Menghasilkan URL Microsoft untuk meminta izin akses SharePoint (langkah 1 OAuth). */
export function getSharepointAuthUrl() {
  const { clientId } = requireClientCreds();
  const redirectUri = process.env.SHAREPOINT_OAUTH_REDIRECT_URI;
  if (!redirectUri) {
    throw new Error("SHAREPOINT_OAUTH_REDIRECT_URI belum diatur di environment variables.");
  }
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: "code",
    redirect_uri: redirectUri,
    response_mode: "query",
    scope: GRAPH_SCOPE,
    prompt: "consent",
  });
  return `https://login.microsoftonline.com/${getTenantSegment()}/oauth2/v2.0/authorize?${params.toString()}`;
}

/** Menukar kode otorisasi dari Microsoft menjadi token (langkah 2 OAuth). */
export async function exchangeSharepointAuthCode(code) {
  const { clientId, clientSecret } = requireClientCreds();
  const redirectUri = process.env.SHAREPOINT_OAUTH_REDIRECT_URI;
  const res = await fetch(`https://login.microsoftonline.com/${getTenantSegment()}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
      code,
      scope: GRAPH_SCOPE,
    }),
  });
  if (!res.ok) throw await graphError(res, "menukar kode otorisasi SharePoint");
  return res.json();
}

/** Access token Graph yang sedang berlaku, memakai refresh token tersimpan (dicache di memori selama masih berlaku). */
async function getGraphToken() {
  if (cachedToken && Date.now() < cachedTokenExpiresAt - 60_000) return cachedToken;

  const { clientId, clientSecret } = requireClientCreds();
  const refreshToken = process.env.SHAREPOINT_OAUTH_REFRESH_TOKEN;
  if (!refreshToken) {
    throw new Error(
      "SHAREPOINT_OAUTH_REFRESH_TOKEN belum diatur. Buka halaman /api/auth/sharepoint/start (setelah login) untuk menghubungkan akun SharePoint Anda satu kali."
    );
  }

  const res = await fetch(`https://login.microsoftonline.com/${getTenantSegment()}/oauth2/v2.0/token`, {
    method: "POST",
    headers: { "content-type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      scope: GRAPH_SCOPE,
    }),
  });
  if (!res.ok) throw await graphError(res, "memperbarui token akses SharePoint (coba hubungkan ulang lewat /api/auth/sharepoint/start)");
  const json = await res.json();
  cachedToken = json.access_token;
  cachedTokenExpiresAt = Date.now() + (json.expires_in || 3600) * 1000;
  return cachedToken;
}

/** Encode URL sesuai skema "sharing token" Microsoft Graph (awalan "u!", base64url tanpa padding). */
function encodeSharingUrl(url) {
  const base64 = Buffer.from(url, "utf8").toString("base64");
  const base64url = base64.replace(/=+$/, "").replace(/\//g, "_").replace(/\+/g, "-");
  return `u!${base64url}`;
}

/**
 * Menemukan drive + folder dasar SharePoint dari SATU link folder
 * ("Copy link" di SharePoint, env var SHAREPOINT_BASE_FOLDER_URL) — lewat
 * Graph Shares API, supaya TIDAK perlu izin Sites.Read.All. Hasilnya
 * dicache di memori (driveId & itemId folder tidak pernah berubah).
 */
async function resolveBaseFolder() {
  if (cachedBaseFolder) return cachedBaseFolder;

  const folderUrl = process.env.SHAREPOINT_BASE_FOLDER_URL;
  if (!folderUrl) {
    throw new Error(
      "SHAREPOINT_BASE_FOLDER_URL belum diatur. Isi dengan link (\"Copy link\") ke folder \"Weekly Report Program Kerja ...\" di SharePoint."
    );
  }

  const token = await getGraphToken();
  const encoded = encodeSharingUrl(folderUrl);
  const res = await fetch(`${GRAPH_BASE}/shares/${encoded}/driveItem?$select=id,parentReference,folder`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (!res.ok) throw await graphError(res, "menemukan folder dasar SharePoint (cek SHAREPOINT_BASE_FOLDER_URL)");
  const json = await res.json();
  if (!json.folder) {
    throw new Error("SHAREPOINT_BASE_FOLDER_URL tidak mengarah ke sebuah folder di SharePoint.");
  }
  cachedBaseFolder = { driveId: json.parentReference.driveId, itemId: json.id };
  return cachedBaseFolder;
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

/** Menyusuri (atau membuat kalau belum ada) rantai folder sesuai `segments`, dimulai dari folder dasar (SHAREPOINT_BASE_FOLDER_URL), mengembalikan { driveId, itemId } folder terakhir. */
async function ensureFolderPath(segments) {
  const base = await resolveBaseFolder();
  let parentId = base.itemId;
  for (const segment of segments) {
    parentId = await findOrCreateFolder(base.driveId, parentId, segment);
  }
  return { driveId: base.driveId, itemId: parentId };
}

/**
 * Folder tujuan untuk SATU program kerja pada SATU pekan, mis.:
 *   .../Minggu ke-1 Desember/08 Early Warning System
 * `folderSharepointNama` adalah nama folder ASLI (kolom "Folder SharePoint"
 * di master data, lib/wrProkjaMaster.js) — BUKAN hasil derivasi otomatis,
 * karena nomor di nama folder tidak selalu sama dengan nomor di nama file.
 */
export async function getWrProkjaFolderId(weekInfo, folderSharepointNama) {
  return ensureFolderPath([buildNamaFolderPekan(weekInfo), folderSharepointNama]);
}

/** Folder "00 Weekly Report" (laporan gabungan/konsolidasi seluruh program kerja) pada satu pekan. */
export async function getWeeklyReportGabunganFolderId(weekInfo) {
  return ensureFolderPath([buildNamaFolderPekan(weekInfo), FOLDER_WEEKLY_REPORT_GABUNGAN]);
}

const SIMPLE_UPLOAD_MAX_BYTES = 4 * 1024 * 1024; // 4 MiB — di atas ini pakai upload session (chunked)
const UPLOAD_CHUNK_BYTES = 5 * 1024 * 1024; // 5 MiB, kelipatan 320 KiB sesuai syarat Microsoft Graph

/**
 * Mengunggah satu file (buffer) ke dalam folder `{driveId, itemId}` (lihat
 * getWrProkjaFolderId / getWeeklyReportGabunganFolderId di atas), menimpa
 * kalau nama file sama persis sudah ada (conflictBehavior "replace" — revisi
 * PIC tetap tercatat di riwayat versi lewat lib/wrProkja.js, bukan lewat
 * versi bawaan SharePoint). Mengembalikan { id, name, webUrl }.
 */
export async function uploadFileToSharepoint({ folderId, filename, mimeType, buffer }) {
  const { driveId, itemId: folderItemId } = folderId;
  const encodedName = encodeURIComponent(filename);
  const token = await getGraphToken();

  if (buffer.length <= SIMPLE_UPLOAD_MAX_BYTES) {
    const res = await fetch(`${GRAPH_BASE}/drives/${driveId}/items/${folderItemId}:/${encodedName}:/content`, {
      method: "PUT",
      headers: { authorization: `Bearer ${token}`, "content-type": mimeType || "application/octet-stream" },
      body: buffer,
    });
    if (!res.ok) throw await graphError(res, "mengunggah file ke SharePoint");
    return res.json();
  }

  const sessionRes = await fetch(`${GRAPH_BASE}/drives/${driveId}/items/${folderItemId}:/${encodedName}:/createUploadSession`, {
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
  const base = await resolveBaseFolder();
  const token = await getGraphToken();
  const res = await fetch(`${GRAPH_BASE}/drives/${base.driveId}/items/${itemId}/content`, {
    headers: { authorization: `Bearer ${token}` },
  });
  if (res.status === 404) return null;
  if (!res.ok) throw await graphError(res, "mengunduh file dari SharePoint");
  const arrayBuffer = await res.arrayBuffer();
  return Buffer.from(arrayBuffer);
}
