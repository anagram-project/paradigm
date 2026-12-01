import { google } from "googleapis";

// --- Master data Program Kerja untuk modul Konsolidasi > WR Prokja ---
// Disimpan sebagai SATU TAB baru ("WRProkja - Master") di SPREADSHEET UTAMA
// PARADIGM (GOOGLE_SHEET_ID yang sama dengan Sheet1 data login pegawai),
// sesuai pola modul lain (lib/iprReferensi.js, lib/koreksiNilai.js) — bukan
// spreadsheet/database terpisah.
//
// SATU BARIS = SATU program kerja. Kolom:
//   A Id | B Nama Program Kerja | C PIC (teks tampilan) | D Definisi
//   E Unit Kerja Berwenang (dipisah "; ", COCOK dengan field unitKerja/Subdit
//     (es3) akun pegawai — dipakai utk membatasi siapa yang boleh unggah ke
//     baris ini. KOSONG = terbuka untuk SEMUA pengguna yang login, belum
//     dibatasi — defaultnya kosong sampai Admin KKPA mengisi lewat menu
//     Pengaturan, supaya tidak menebak nama Subdit yang salah.
//   F Urutan (angka, utk urutan tampil a-j)
//
// Tab ini dibuat & diisi OTOMATIS dengan 10 program kerja + definisi awal
// (persis permintaan pengguna, 1 Des 2026) saat pertama kali dipakai kalau
// tab belum ada sama sekali — supaya tidak perlu input manual dulu. Sesudah
// itu, isinya murni dikelola Admin KKPA (nama/PIC/definisi/unit berwenang
// BOLEH diubah lewat menu Pengaturan; aplikasi tidak pernah menimpa ulang
// data yang sudah diubah Admin).

const TAB_NAME = process.env.WR_PROKJA_MASTER_SHEET_TAB || "WRProkja - Master";
const HEADER = ["Id", "Nama Program Kerja", "PIC", "Definisi", "Unit Kerja Berwenang", "Urutan"];

const NAVY = { red: 0.024, green: 0.141, blue: 0.333 };
const WHITE = { red: 0.98, green: 0.98, blue: 0.98 };

// Data awal persis sesuai permintaan pengguna (1 Desember 2026). Definisi
// untuk A, B, C, H, I SENGAJA dikosongkan ("") — TIDAK dikarang — menunggu
// diisi Admin KKPA lewat menu Pengaturan.
const SEED_ROWS = [
  ["prokja-a", "Evaluasi RKAKL Tahun 2027", "Jafung dan Subdit PA III", "", "", 1],
  ["prokja-b", "Cetak Sawah", "Jafung", "", "", 2],
  ["prokja-c", "TUP Selektif", "Jafung", "", "", 3],
  [
    "prokja-d",
    "Evaluasi Belanja Pendidikan",
    "Subdit PA II",
    "Alokasi Belanja Pendidikan terdiri atas alokasi utama dan alokasi pendukung. Menganalisis profil belanja pendidikan tahun 2022–2026 dan profil berdasarkan RKAKL tahun 2027. Mengidentifikasi perbedaan profil belanja selama periode tersebut. Menentukan research question berdasarkan kondisi indikator pendidikan serta data realisasi belanja beberapa tahun terakhir. Tujuan: memberikan masukan pada Maret 2027 untuk penyusunan anggaran belanja pendidikan tahun 2028.",
    "",
    4,
  ],
  [
    "prokja-e",
    "MBG Terintegrasi",
    "Subdit PA II dan Subdit PA IV",
    "Program pemerintah seharusnya dapat saling terintegrasi. Program MBG memiliki supply hasil pertanian, peternakan, dan perikanan serta demand berupa kebutuhan bahan baku SPPG. Terdapat hub/simpul rantai pasok seperti KDMP, KNMP, BUMD pangan, BUMDes, dan lainnya. Integrasi mencakup belanja K/L, TKD, subsidi, hilirisasi, cadangan beras, dan sebagainya. Dibutuhkan data supply, demand, dan hub untuk strategi piloting serta implementasi tahun 2027. Piloting di Sukabumi, dengan rencana ekspansi ke Grobogan, Blitar, Lampung Tengah, Tanah Laut, Sidenreng Rappang, Sumbawa, dan Merauke.",
    "",
    5,
  ],
  [
    "prokja-f",
    "Analisis Belanja Kewilayahan APBN dan APBD",
    "Subdit KKPA (Seksi KPA III) dan Subdit PA IV",
    "Pada RKAKL tahun 2027 terdapat tagging lokasi belanja K/L yang perlu dikonfirmasi dan dicek lebih lanjut. Data TKD/APBD memiliki detail alokasi per Kabupaten/Kota. Subdit PA IV mendukung data kewilayahan dari sisi TKD/APBD untuk dikaitkan dengan belanja kewilayahan APBN.",
    "",
    6,
  ],
  [
    "prokja-g",
    "Profil Risiko K/L",
    "Seluruh Subdit dan KPA-III (sebagai kompilator)",
    "Subdit PA I, PA II, PA III, dan PA IV membuat Profil Risiko Tahun 2027 untuk seluruh K/L. Analisis melihat data RKAKL 2027 serta tren penyerapan anggaran dan belanja K/L beberapa tahun terakhir. Aspek yang dianalisis antara lain belanja kontraktual, UP TUP, realisasi belanja, RPATA, Dukungan Manajemen, Program Prioritas, dan lainnya. Tujuannya mengidentifikasi risiko yang mungkin terjadi pada setiap K/L tahun 2027.",
    "",
    7,
  ],
  ["prokja-h", "Early Warning System (EWS)", "Subdit APPA", "", "", 8],
  ["prokja-i", "Monev Output Fisik Berbasis Teknologi", "Subdit PA I", "", "", 9],
  [
    "prokja-j",
    "Selektif Jenis Belanja",
    "Subdit APPA",
    "Mengidentifikasi jenis belanja yang dapat diterapkan dengan pagu/RPD tertentu sebagai batas maksimum belanja Satker per triwulan. Contohnya belanja dukungan manajemen (dukman) yang bersifat rutin/reguler. Analisis dapat dilakukan dengan mempelajari penerapan DIK (Daftar Isian Kegiatan) yang pernah diberlakukan pada sistem penganggaran sebelumnya. Kebijakan kemungkinan diberlakukan pada Triwulan III 2027 sehingga perlu disiapkan strategi implementasinya.",
    "",
    10,
  ],
];

function getPrivateKey() {
  const base64Key = process.env.GOOGLE_PRIVATE_KEY_BASE64;
  if (base64Key) return Buffer.from(base64Key, "base64").toString("utf8");
  const rawKey = process.env.GOOGLE_PRIVATE_KEY;
  if (rawKey) return rawKey.replace(/\\n/g, "\n");
  return null;
}

function getWriteAuth() {
  const email = process.env.GOOGLE_SERVICE_ACCOUNT_EMAIL;
  const key = getPrivateKey();
  if (!email || !key) {
    throw new Error(
      "Kredensial Google Service Account belum diatur. Pastikan GOOGLE_SERVICE_ACCOUNT_EMAIL dan GOOGLE_PRIVATE_KEY_BASE64 sudah diisi."
    );
  }
  return new google.auth.JWT({ email, key, scopes: ["https://www.googleapis.com/auth/spreadsheets"] });
}

function getSheetsClient() {
  return google.sheets({ version: "v4", auth: getWriteAuth() });
}

function getSpreadsheetId() {
  const id = process.env.GOOGLE_SHEET_ID;
  if (!id) throw new Error("GOOGLE_SHEET_ID belum diatur di environment variables.");
  return id;
}

function colLetter(oneBasedIndex) {
  let n = oneBasedIndex;
  let s = "";
  while (n > 0) {
    const rem = (n - 1) % 26;
    s = String.fromCharCode(65 + rem) + s;
    n = Math.floor((n - 1) / 26);
  }
  return s;
}

function quotedRange(tabName, a1) {
  return `'${tabName.replace(/'/g, "''")}'!${a1}`;
}

function toText(value) {
  return value === undefined || value === null ? "" : String(value).trim();
}

async function getSheetsMeta(sheets) {
  const res = await sheets.spreadsheets.get({
    spreadsheetId: getSpreadsheetId(),
    fields: "sheets.properties(sheetId,title)",
  });
  return (res.data.sheets || []).map((s) => s.properties);
}

async function writeSeed(sheets, sheetId) {
  const allRows = [HEADER, ...SEED_ROWS];
  await sheets.spreadsheets.values.update({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(TAB_NAME, `A1:${colLetter(HEADER.length)}${allRows.length}`),
    valueInputOption: "RAW",
    requestBody: { values: allRows },
  });
  try {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: getSpreadsheetId(),
      requestBody: {
        requests: [
          {
            updateSheetProperties: {
              properties: { sheetId, gridProperties: { frozenRowCount: 1 } },
              fields: "gridProperties.frozenRowCount",
            },
          },
          {
            repeatCell: {
              range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: HEADER.length },
              cell: { userEnteredFormat: { backgroundColor: NAVY, textFormat: { bold: true, foregroundColor: WHITE } } },
              fields: "userEnteredFormat(backgroundColor,textFormat)",
            },
          },
        ],
      },
    });
  } catch (formatError) {
    console.error("Gagal merapikan format sheet WRProkja - Master:", formatError);
  }
}

/** Memastikan tab master ada; kalau baru dibuat (belum pernah ada sama sekali), langsung diisi 10 program kerja awal. */
async function ensureMasterTab(sheets, metas) {
  const existing = metas.find((m) => m.title === TAB_NAME);
  if (existing) return { sheetId: existing.sheetId, baruDibuat: false };
  const res = await sheets.spreadsheets.batchUpdate({
    spreadsheetId: getSpreadsheetId(),
    requestBody: { requests: [{ addSheet: { properties: { title: TAB_NAME } } }] },
  });
  const sheetId = res.data.replies[0].addSheet.properties.sheetId;
  await writeSeed(sheets, sheetId);
  return { sheetId, baruDibuat: true };
}

function rowToObj(arr) {
  return {
    id: toText(arr[0]),
    nama: toText(arr[1]),
    pic: toText(arr[2]),
    definisi: toText(arr[3]),
    unitKerjaBerwenang: toText(arr[4])
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean),
    urutan: Number(arr[5]) || 0,
  };
}

function objToRow(obj) {
  return [obj.id, obj.nama, obj.pic, obj.definisi, (obj.unitKerjaBerwenang || []).join("; "), obj.urutan];
}

/** Daftar 10 (atau lebih, kalau Admin menambah) program kerja, terurut sesuai kolom Urutan. */
export async function getProgramKerjaList() {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  await ensureMasterTab(sheets, metas);

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(TAB_NAME, `A2:${colLetter(HEADER.length)}`),
  });
  const rows = (res.data.values || []).map(rowToObj);
  rows.sort((a, b) => a.urutan - b.urutan);
  return rows;
}

/**
 * Admin KKPA mengubah satu program kerja (nama/PIC/definisi/unit berwenang).
 * Tidak membuat baris baru kalau `id` tidak ditemukan — pakai
 * `tambahProgramKerja` untuk itu — supaya endpoint ini tetap aman dipanggil
 * berulang (idempotent) tanpa risiko duplikasi baris.
 */
export async function updateProgramKerja(id, perubahan) {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  await ensureMasterTab(sheets, metas);

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(TAB_NAME, `A2:${colLetter(HEADER.length)}`),
  });
  const rows = res.data.values || [];
  const idx = rows.findIndex((r) => toText(r[0]) === toText(id));
  if (idx === -1) {
    const err = new Error("Program kerja tidak ditemukan.");
    err.code = "NOT_FOUND";
    throw err;
  }
  const current = rowToObj(rows[idx]);
  const merged = { ...current, ...perubahan, id: current.id };
  await sheets.spreadsheets.values.update({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(TAB_NAME, `A${idx + 2}:${colLetter(HEADER.length)}${idx + 2}`),
    valueInputOption: "RAW",
    requestBody: { values: [objToRow(merged)] },
  });
  return merged;
}
