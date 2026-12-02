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
//   F Urutan (angka, urutan tampil DAN nomor file "NN" saat diunggah ke
//     SharePoint, lihat lib/sharepoint.js)
//   G Nama Singkat (dipakai utk nama file SharePoint, mis. "Early Warning
//     System" — TANPA nomor di depan, nomornya diambil dari kolom F)
//   H Folder SharePoint (nama folder ASLI yang sudah dibuat di SharePoint
//     untuk program kerja ini — SENGAJA field terpisah dari kolom G karena
//     nomor di nama folder SharePoint tidak selalu sama dengan kolom F;
//     lihat catatan di bawah SEED_ROWS)
//
// Tab ini dibuat & diisi OTOMATIS dengan 9 program kerja + definisi awal saat
// pertama kali dipakai kalau tab belum ada sama sekali — supaya tidak perlu
// input manual dulu. Sesudah itu, isinya murni dikelola Admin KKPA
// (nama/PIC/definisi/unit berwenang BOLEH diubah lewat menu Pengaturan;
// aplikasi tidak pernah menimpa ulang data yang sudah diubah Admin, KECUALI
// migrasi satu-kali di bawah).

const TAB_NAME = process.env.WR_PROKJA_MASTER_SHEET_TAB || "WRProkja - Master";
const HEADER = [
  "Id",
  "Nama Program Kerja",
  "PIC",
  "Definisi",
  "Unit Kerja Berwenang",
  "Urutan",
  "Nama Singkat",
  "Folder SharePoint",
];

const NAVY = { red: 0.024, green: 0.141, blue: 0.333 };
const WHITE = { red: 0.98, green: 0.98, blue: 0.98 };

// Data awal SETELAH konfirmasi final pengguna (2 Desember 2026): 9 program
// kerja — "Profil Risiko K/L" DIHAPUS TOTAL, dan item terakhir berganti nama
// jadi "RPD Triwulanan" (sebelumnya "Selektif Jenis Belanja", definisinya
// tetap sama karena memang membahas batas RPD per triwulan). Definisi untuk
// A, B, C, H (Early Warning), I (Monev Output Fisik) SENGAJA dikosongkan
// ("") — TIDAK dikarang — menunggu diisi Admin KKPA lewat menu Pengaturan.
//
// PENTING soal nomor folder SharePoint vs nomor file: folder fisik yang
// sudah dibuat di SharePoint (lihat struktur nyata hasil pengecekan langsung
// 2 Des 2026) memakai nomor 01-10 TERMASUK "07 Profil Risiko KL" yang kini
// tidak dipakai lagi — jadi 3 folder terakhir (Early Warning System, Monev
// Output Fisik, RPD Triwulanan) tetap bernomor 08/09/10 di SharePoint,
// walau nomor pada NAMA FILE yang diunggah aplikasi memakai urutan baru
// 07/08/09 (sesuai permintaan eksplisit pengguna). Karena itu kolom "Folder
// SharePoint" (nama folder ASLI, dengan nomornya sendiri) disimpan terpisah
// dari kolom "Urutan" (dipakai utk nomor di NAMA FILE).
const SEED_ROWS = [
  ["prokja-a", "Evaluasi RKAKL Tahun 2027", "Jafung dan Subdit PA III", "", "", 1, "Evaluasi RKAKL 2027", "01 Evaluasi RKAKL 2027"],
  ["prokja-b", "Cetak Sawah", "Jafung", "", "", 2, "Cetak Sawah", "02 Cetak Sawah"],
  ["prokja-c", "TUP Selektif", "Jafung", "", "", 3, "TUP Selektif", "03 TUP Selektif"],
  [
    "prokja-d",
    "Evaluasi Belanja Pendidikan",
    "Subdit PA II",
    "Alokasi Belanja Pendidikan terdiri atas alokasi utama dan alokasi pendukung. Menganalisis profil belanja pendidikan tahun 2022–2026 dan profil berdasarkan RKAKL tahun 2027. Mengidentifikasi perbedaan profil belanja selama periode tersebut. Menentukan research question berdasarkan kondisi indikator pendidikan serta data realisasi belanja beberapa tahun terakhir. Tujuan: memberikan masukan pada Maret 2027 untuk penyusunan anggaran belanja pendidikan tahun 2028.",
    "",
    4,
    "Evaluasi Belanja Pendidikan",
    "04 Evaluasi Belanja Pendidikan",
  ],
  [
    "prokja-e",
    "MBG Terintegrasi",
    "Subdit PA II dan Subdit PA IV",
    "Program pemerintah seharusnya dapat saling terintegrasi. Program MBG memiliki supply hasil pertanian, peternakan, dan perikanan serta demand berupa kebutuhan bahan baku SPPG. Terdapat hub/simpul rantai pasok seperti KDMP, KNMP, BUMD pangan, BUMDes, dan lainnya. Integrasi mencakup belanja K/L, TKD, subsidi, hilirisasi, cadangan beras, dan sebagainya. Dibutuhkan data supply, demand, dan hub untuk strategi piloting serta implementasi tahun 2027. Piloting di Sukabumi, dengan rencana ekspansi ke Grobogan, Blitar, Lampung Tengah, Tanah Laut, Sidenreng Rappang, Sumbawa, dan Merauke.",
    "",
    5,
    "MBG Terintegrasi",
    "05 MBG Terintegrasi",
  ],
  [
    "prokja-f",
    "Analisis Belanja Kewilayahan APBN dan APBD",
    "Subdit KKPA (Seksi KPA III) dan Subdit PA IV",
    "Pada RKAKL tahun 2027 terdapat tagging lokasi belanja K/L yang perlu dikonfirmasi dan dicek lebih lanjut. Data TKD/APBD memiliki detail alokasi per Kabupaten/Kota. Subdit PA IV mendukung data kewilayahan dari sisi TKD/APBD untuk dikaitkan dengan belanja kewilayahan APBN.",
    "",
    6,
    "Belanja Kewilayahan",
    "06 Belanja Kewilayahan",
  ],
  ["prokja-h", "Early Warning System (EWS)", "Subdit APPA", "", "", 7, "Early Warning System", "08 Early Warning System"],
  ["prokja-i", "Monev Output Fisik Berbasis Teknologi", "Subdit PA I", "", "", 8, "Monev Output Fisik", "09 Monev Output Fisik"],
  [
    "prokja-j",
    "RPD Triwulanan",
    "Subdit APPA",
    "Mengidentifikasi jenis belanja yang dapat diterapkan dengan pagu/RPD tertentu sebagai batas maksimum belanja Satker per triwulan. Contohnya belanja dukungan manajemen (dukman) yang bersifat rutin/reguler. Analisis dapat dilakukan dengan mempelajari penerapan DIK (Daftar Isian Kegiatan) yang pernah diberlakukan pada sistem penganggaran sebelumnya. Kebijakan kemungkinan diberlakukan pada Triwulan III 2027 sehingga perlu disiapkan strategi implementasinya.",
    "",
    9,
    "RPD Triwulanan",
    "10 RPD Triwulanan",
  ],
];

// Migrasi satu-kali dari skema LAMA (10 item, termasuk "Profil Risiko K/L",
// belum ada kolom Nama Singkat/Folder SharePoint) ke skema BARU di atas —
// dijalankan otomatis oleh ensureMasterTab kalau tab sudah lebih dulu
// terbentuk (lihat di bawah). `null` berarti baris itu DIHAPUS TOTAL.
const MIGRATION_PATCH = {
  "prokja-g": null,
  "prokja-a": { urutan: 1, namaSingkat: "Evaluasi RKAKL 2027", folderSharepoint: "01 Evaluasi RKAKL 2027" },
  "prokja-b": { urutan: 2, namaSingkat: "Cetak Sawah", folderSharepoint: "02 Cetak Sawah" },
  "prokja-c": { urutan: 3, namaSingkat: "TUP Selektif", folderSharepoint: "03 TUP Selektif" },
  "prokja-d": { urutan: 4, namaSingkat: "Evaluasi Belanja Pendidikan", folderSharepoint: "04 Evaluasi Belanja Pendidikan" },
  "prokja-e": { urutan: 5, namaSingkat: "MBG Terintegrasi", folderSharepoint: "05 MBG Terintegrasi" },
  "prokja-f": { urutan: 6, namaSingkat: "Belanja Kewilayahan", folderSharepoint: "06 Belanja Kewilayahan" },
  "prokja-h": { urutan: 7, namaSingkat: "Early Warning System", folderSharepoint: "08 Early Warning System" },
  "prokja-i": { urutan: 8, namaSingkat: "Monev Output Fisik", folderSharepoint: "09 Monev Output Fisik" },
  "prokja-j": { urutan: 9, namaSingkat: "RPD Triwulanan", folderSharepoint: "10 RPD Triwulanan", namaBaru: "RPD Triwulanan" },
};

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
    namaSingkat: toText(arr[6]),
    folderSharepoint: toText(arr[7]),
  };
}

function objToRow(obj) {
  return [
    obj.id,
    obj.nama,
    obj.pic,
    obj.definisi,
    (obj.unitKerjaBerwenang || []).join("; "),
    obj.urutan,
    obj.namaSingkat || "",
    obj.folderSharepoint || "",
  ];
}

/**
 * Memigrasikan isi tab master dari skema LAMA (10 item, termasuk "Profil
 * Risiko K/L", tanpa kolom Nama Singkat/Folder SharePoint) ke skema BARU (9
 * item + 2 kolom baru) — HANYA kalau memang masih skema lama. Idempotent:
 * dipanggil tiap request lewat ensureMasterTab, tapi begitu sudah
 * bermigrasi, pengecekan di awal langsung false dan tidak menyentuh apa-apa
 * lagi (termasuk perubahan manual Admin KKPA sesudahnya).
 */
async function migrasiJikaPerlu(sheets, existingSheetTitle) {
  const current = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(existingSheetTitle, "A1:Z1000"),
  });
  const rows = current.data.values || [];
  const header = rows[0] || [];
  const dataRows = rows.slice(1).filter((r) => toText(r[0]));

  const perluMigrasi = header.length < HEADER.length || dataRows.some((r) => toText(r[0]) === "prokja-g");
  if (!perluMigrasi) return;

  const migratedRows = [];
  for (const oldRow of dataRows) {
    const obj = rowToObj(oldRow);
    const patch = MIGRATION_PATCH[obj.id];
    if (patch === null) continue; // prokja-g: dihapus total
    migratedRows.push(
      objToRow({
        ...obj,
        nama: patch?.namaBaru || obj.nama,
        urutan: patch ? patch.urutan : obj.urutan,
        namaSingkat: patch ? patch.namaSingkat : obj.namaSingkat,
        folderSharepoint: patch ? patch.folderSharepoint : obj.folderSharepoint,
      })
    );
  }
  migratedRows.sort((a, b) => Number(a[5]) - Number(b[5]));

  await sheets.spreadsheets.values.clear({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(existingSheetTitle, "A1:Z1000"),
  });
  await sheets.spreadsheets.values.update({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(existingSheetTitle, `A1:${colLetter(HEADER.length)}${migratedRows.length + 1}`),
    valueInputOption: "RAW",
    requestBody: { values: [HEADER, ...migratedRows] },
  });
}

/** Memastikan tab master ada; kalau baru dibuat (belum pernah ada sama sekali), langsung diisi 9 program kerja awal. Kalau sudah ada tapi masih skema lama (10 item), dimigrasikan otomatis ke skema baru. */
async function ensureMasterTab(sheets, metas) {
  const existing = metas.find((m) => m.title === TAB_NAME);
  if (existing) {
    await migrasiJikaPerlu(sheets, existing.title);
    return { sheetId: existing.sheetId, baruDibuat: false };
  }
  const res = await sheets.spreadsheets.batchUpdate({
    spreadsheetId: getSpreadsheetId(),
    requestBody: { requests: [{ addSheet: { properties: { title: TAB_NAME } } }] },
  });
  const sheetId = res.data.replies[0].addSheet.properties.sheetId;
  await writeSeed(sheets, sheetId);
  return { sheetId, baruDibuat: true };
}

/** Daftar 9 (atau lebih, kalau Admin menambah) program kerja, terurut sesuai kolom Urutan. */
export async function getProgramKerjaList() {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  await ensureMasterTab(sheets, metas);

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(TAB_NAME, `A2:${colLetter(HEADER.length)}`),
  });
  const rows = (res.data.values || []).map(rowToObj).filter((r) => r.id);
  rows.sort((a, b) => a.urutan - b.urutan);
  return rows;
}

/**
 * Admin KKPA mengubah satu program kerja (nama/PIC/definisi/unit berwenang/
 * nama singkat/folder SharePoint). Tidak membuat baris baru kalau `id` tidak
 * ditemukan — pakai `tambahProgramKerja` untuk itu — supaya endpoint ini
 * tetap aman dipanggil berulang (idempotent) tanpa risiko duplikasi baris.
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
