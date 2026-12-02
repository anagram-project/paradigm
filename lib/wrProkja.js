import { google } from "googleapis";
import { getProgramKerjaList } from "@/lib/wrProkjaMaster";

// --- Data pengumpulan WR Prokja per pekan ---
// Disimpan di SPREADSHEET UTAMA PARADIGM (GOOGLE_SHEET_ID), DUA jenis tab:
//
// 1) SATU TAB per pekan, nama "WRProkja - <tabId>" mis. "WRProkja - Pekan48-2026"
//    (tabId dari lib/wrProkjaPeriode.js). SATU BARIS = SATU program kerja.
//    Kolom:
//      A Id Program Kerja | B Nama File Terakhir | C Link File Terakhir
//      D Diunggah Oleh NIP | E Diunggah Oleh Nama | F Waktu Unggah Terakhir (ISO)
//      G Riwayat Versi (JSON array, terbaru di akhir)
//      H Catatan Konsolidator
//    Baris otomatis dibuat (kosong) untuk setiap program kerja yang ada di
//    master data — lihat ensurePekanTab.
//
// 2) SATU TAB bersama "WRProkja - Riwayat" untuk status di level PEKAN
//    (bukan per program kerja): tandai "Konsolidasi Selesai" + catatan umum.
//    Kolom: A TabId | B Tahun ISO | C Nomor Pekan ISO | D Status Selesai
//    (TRUE/FALSE) | E Diselesaikan Oleh NIP | F Diselesaikan Oleh Nama
//    | G Waktu Selesai (ISO) | H Catatan Umum Konsolidator

const TAB_PREFIX = process.env.WR_PROKJA_SHEET_TAB_PREFIX || "WRProkja - ";
const RIWAYAT_TAB_NAME = process.env.WR_PROKJA_RIWAYAT_SHEET_TAB || "WRProkja - Riwayat";
const DETAIL_HEADER = [
  "Id Program Kerja",
  "Nama File Terakhir",
  "Link File Terakhir",
  "Diunggah Oleh NIP",
  "Diunggah Oleh Nama",
  "Waktu Unggah Terakhir",
  "Riwayat Versi",
  "Catatan Konsolidator",
  "Id Item SharePoint", // dipakai untuk unduh ulang (ZIP "Download All") — lihat lib/sharepoint.js
];
const RIWAYAT_HEADER = [
  "Tab Id",
  "Tahun ISO",
  "Nomor Pekan ISO",
  "Status Selesai",
  "Diselesaikan Oleh NIP",
  "Diselesaikan Oleh Nama",
  "Waktu Selesai",
  "Catatan Umum Konsolidator",
  // Kolom I-N: PPT hasil KONSOLIDASI/GABUNGAN seluruh program kerja, yang
  // diunggah Konsolidator ke folder "00 Weekly Report" di SharePoint (lihat
  // lib/sharepoint.js) — terpisah dari unggahan per-program-kerja di tab
  // "WRProkja - <tabId>".
  "WR Gabungan - Nama File",
  "WR Gabungan - Link",
  "WR Gabungan - Id Item SharePoint",
  "WR Gabungan - Diunggah Oleh NIP",
  "WR Gabungan - Diunggah Oleh Nama",
  "WR Gabungan - Waktu Unggah",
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

async function createTab(sheets, tabName, header) {
  const res = await sheets.spreadsheets.batchUpdate({
    spreadsheetId: getSpreadsheetId(),
    requestBody: { requests: [{ addSheet: { properties: { title: tabName } } }] },
  });
  const sheetId = res.data.replies[0].addSheet.properties.sheetId;
  await sheets.spreadsheets.values.update({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(tabName, `A1:${colLetter(header.length)}1`),
    valueInputOption: "RAW",
    requestBody: { values: [header] },
  });
  try {
    await sheets.spreadsheets.batchUpdate({
      spreadsheetId: getSpreadsheetId(),
      requestBody: {
        requests: [
          { updateSheetProperties: { properties: { sheetId, gridProperties: { frozenRowCount: 1 } }, fields: "gridProperties.frozenRowCount" } },
          {
            repeatCell: {
              range: { sheetId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: header.length },
              cell: {
                userEnteredFormat: {
                  backgroundColor: { red: 0.024, green: 0.141, blue: 0.333 },
                  textFormat: { bold: true, foregroundColor: { red: 0.98, green: 0.98, blue: 0.98 } },
                },
              },
              fields: "userEnteredFormat(backgroundColor,textFormat)",
            },
          },
        ],
      },
    });
  } catch (formatError) {
    console.error(`Gagal merapikan format tab ${tabName}:`, formatError);
  }
  return sheetId;
}

/** Memastikan tab pekan `tabId` ada dan sudah punya baris untuk SEMUA program kerja di master data saat ini (menambah baris baru kalau master bertambah, tidak pernah menghapus/menimpa baris yang sudah ada). */
async function ensurePekanTab(sheets, metas, tabId) {
  const tabName = `${TAB_PREFIX}${tabId}`;
  const existing = metas.find((m) => m.title === tabName);
  const masterList = await getProgramKerjaList();

  if (!existing) {
    await createTab(sheets, tabName, DETAIL_HEADER);
    const seedRows = masterList.map((pk) => [pk.id, "", "", "", "", "", "[]", ""]);
    if (seedRows.length > 0) {
      await sheets.spreadsheets.values.update({
        spreadsheetId: getSpreadsheetId(),
        range: quotedRange(tabName, `A2:${colLetter(DETAIL_HEADER.length)}${seedRows.length + 1}`),
        valueInputOption: "RAW",
        requestBody: { values: seedRows },
      });
    }
    return { tabName, masterList };
  }

  // Tab sudah ada — cek apakah ada program kerja baru di master yang belum punya baris, tambahkan kalau ada.
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(tabName, `A2:A`),
  });
  const existingIds = new Set((res.data.values || []).map((r) => toText(r[0])));
  const missing = masterList.filter((pk) => !existingIds.has(pk.id));
  if (missing.length > 0) {
    await sheets.spreadsheets.values.append({
      spreadsheetId: getSpreadsheetId(),
      range: quotedRange(tabName, "A2"),
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: missing.map((pk) => [pk.id, "", "", "", "", "", "[]", ""]) },
    });
  }
  return { tabName, masterList };
}

function detailRowToObj(arr) {
  let riwayat = [];
  try {
    riwayat = JSON.parse(arr[6] || "[]");
  } catch {
    riwayat = [];
  }
  return {
    programKerjaId: toText(arr[0]),
    namaFile: toText(arr[1]),
    link: toText(arr[2]),
    diunggahOlehNip: toText(arr[3]),
    diunggahOlehNama: toText(arr[4]),
    waktuUnggahIso: toText(arr[5]) || null,
    riwayatVersi: riwayat,
    catatanKonsolidator: toText(arr[7]),
    itemIdSharepoint: toText(arr[8]),
  };
}

/** Semua baris (program kerja) pada satu pekan, terurut sesuai master data. */
export async function getPekanDetail(tabId) {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  const { tabName, masterList } = await ensurePekanTab(sheets, metas, tabId);

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(tabName, `A2:${colLetter(DETAIL_HEADER.length)}`),
  });
  const byId = new Map();
  (res.data.values || []).forEach((row) => {
    const obj = detailRowToObj(row);
    byId.set(obj.programKerjaId, obj);
  });

  return masterList.map((pk) => ({
    ...pk,
    unggahan: byId.get(pk.id) || {
      programKerjaId: pk.id,
      namaFile: "",
      link: "",
      diunggahOlehNip: "",
      diunggahOlehNama: "",
      waktuUnggahIso: null,
      riwayatVersi: [],
      catatanKonsolidator: "",
      itemIdSharepoint: "",
    },
  }));
}

async function findDetailRowIndex(sheets, tabName, programKerjaId) {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(tabName, "A2:A"),
  });
  const rows = res.data.values || [];
  return rows.findIndex((r) => toText(r[0]) === toText(programKerjaId));
}

/** Mencatat satu unggahan PPT baru (revisi menambah ke riwayat versi, bukan menghapus versi lama). */
export async function catatUnggahan({ tabId, programKerjaId, namaFile, link, nip, nama, itemIdSharepoint }) {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  const { tabName } = await ensurePekanTab(sheets, metas, tabId);

  const idx = await findDetailRowIndex(sheets, tabName, programKerjaId);
  if (idx === -1) {
    const err = new Error("Program kerja tidak ditemukan pada pekan ini.");
    err.code = "NOT_FOUND";
    throw err;
  }

  const current = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(tabName, `A${idx + 2}:${colLetter(DETAIL_HEADER.length)}${idx + 2}`),
  });
  const existing = detailRowToObj((current.data.values || [[]])[0] || []);

  const waktuIso = new Date().toISOString();
  const entryVersi = { namaFile, link, nip, nama, waktuIso };
  const riwayatBaru = [...existing.riwayatVersi, entryVersi];

  await sheets.spreadsheets.values.update({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(tabName, `A${idx + 2}:${colLetter(DETAIL_HEADER.length)}${idx + 2}`),
    valueInputOption: "RAW",
    requestBody: {
      values: [
        [
          programKerjaId,
          namaFile,
          link,
          nip,
          nama,
          waktuIso,
          JSON.stringify(riwayatBaru),
          existing.catatanKonsolidator,
          itemIdSharepoint || existing.itemIdSharepoint || "",
        ],
      ],
    },
  });

  return {
    namaFile,
    link,
    diunggahOlehNip: nip,
    diunggahOlehNama: nama,
    waktuUnggahIso: waktuIso,
    riwayatVersi: riwayatBaru,
    itemIdSharepoint: itemIdSharepoint || existing.itemIdSharepoint || "",
  };
}

/** Konsolidator memberi/mengubah catatan perbaikan untuk satu baris program kerja pada satu pekan. */
export async function simpanCatatanKonsolidator({ tabId, programKerjaId, catatan }) {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  const { tabName } = await ensurePekanTab(sheets, metas, tabId);
  const idx = await findDetailRowIndex(sheets, tabName, programKerjaId);
  if (idx === -1) {
    const err = new Error("Program kerja tidak ditemukan pada pekan ini.");
    err.code = "NOT_FOUND";
    throw err;
  }
  await sheets.spreadsheets.values.update({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(tabName, `H${idx + 2}`),
    valueInputOption: "RAW",
    requestBody: { values: [[catatan]] },
  });
  return { catatan };
}

function riwayatRowToObj(arr) {
  return {
    tabId: toText(arr[0]),
    isoWeekYear: Number(arr[1]) || null,
    isoWeek: Number(arr[2]) || null,
    selesai: toText(arr[3]) === "TRUE",
    diselesaikanOlehNip: toText(arr[4]),
    diselesaikanOlehNama: toText(arr[5]),
    waktuSelesaiIso: toText(arr[6]) || null,
    catatanUmum: toText(arr[7]),
    wrGabunganNamaFile: toText(arr[8]),
    wrGabunganLink: toText(arr[9]),
    wrGabunganItemId: toText(arr[10]),
    wrGabunganDiunggahOlehNip: toText(arr[11]),
    wrGabunganDiunggahOlehNama: toText(arr[12]),
    wrGabunganWaktuUnggahIso: toText(arr[13]) || null,
  };
}

async function ensureRiwayatTab(sheets, metas) {
  const existing = metas.find((m) => m.title === RIWAYAT_TAB_NAME);
  if (existing) return existing.sheetId;
  return createTab(sheets, RIWAYAT_TAB_NAME, RIWAYAT_HEADER);
}

/** Meta level-pekan (status selesai konsolidasi + catatan umum) untuk satu `tabId`, atau default kalau belum pernah ada aktivitas. */
export async function getPekanMeta(tabId, isoWeekYear, isoWeek) {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  await ensureRiwayatTab(sheets, metas);

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(RIWAYAT_TAB_NAME, `A2:${colLetter(RIWAYAT_HEADER.length)}`),
  });
  const rows = res.data.values || [];
  const found = rows.find((r) => toText(r[0]) === toText(tabId));
  if (found) return riwayatRowToObj(found);
  return {
    tabId,
    isoWeekYear,
    isoWeek,
    selesai: false,
    diselesaikanOlehNip: "",
    diselesaikanOlehNama: "",
    waktuSelesaiIso: null,
    catatanUmum: "",
    wrGabunganNamaFile: "",
    wrGabunganLink: "",
    wrGabunganItemId: "",
    wrGabunganDiunggahOlehNip: "",
    wrGabunganDiunggahOlehNama: "",
    wrGabunganWaktuUnggahIso: null,
  };
}

/** Semua pekan yang PERNAH ada aktivitas konsolidasi (untuk tab "Riwayat Pekan"), terbaru dulu. */
export async function listPekanMeta() {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  await ensureRiwayatTab(sheets, metas);
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(RIWAYAT_TAB_NAME, `A2:${colLetter(RIWAYAT_HEADER.length)}`),
  });
  const rows = (res.data.values || []).map(riwayatRowToObj);
  rows.sort((a, b) => (b.isoWeekYear - a.isoWeekYear) || (b.isoWeek - a.isoWeek));
  return rows;
}

async function upsertPekanMetaRow(sheets, metas, obj) {
  await ensureRiwayatTab(sheets, metas);
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(RIWAYAT_TAB_NAME, "A2:A"),
  });
  const rows = res.data.values || [];
  const idx = rows.findIndex((r) => toText(r[0]) === toText(obj.tabId));
  const rowValues = [
    obj.tabId,
    obj.isoWeekYear,
    obj.isoWeek,
    obj.selesai ? "TRUE" : "FALSE",
    obj.diselesaikanOlehNip,
    obj.diselesaikanOlehNama,
    obj.waktuSelesaiIso || "",
    obj.catatanUmum || "",
    obj.wrGabunganNamaFile || "",
    obj.wrGabunganLink || "",
    obj.wrGabunganItemId || "",
    obj.wrGabunganDiunggahOlehNip || "",
    obj.wrGabunganDiunggahOlehNama || "",
    obj.wrGabunganWaktuUnggahIso || "",
  ];
  if (idx === -1) {
    await sheets.spreadsheets.values.append({
      spreadsheetId: getSpreadsheetId(),
      range: quotedRange(RIWAYAT_TAB_NAME, "A2"),
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [rowValues] },
    });
  } else {
    await sheets.spreadsheets.values.update({
      spreadsheetId: getSpreadsheetId(),
      range: quotedRange(RIWAYAT_TAB_NAME, `A${idx + 2}:${colLetter(RIWAYAT_HEADER.length)}${idx + 2}`),
      valueInputOption: "RAW",
      requestBody: { values: [rowValues] },
    });
  }
}

/** Konsolidator menandai satu pekan selesai dikonsolidasi (dicatat siapa & kapan). */
export async function tandaiKonsolidasiSelesai({ tabId, isoWeekYear, isoWeek, nip, nama, catatanUmum }) {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  const current = await getPekanMeta(tabId, isoWeekYear, isoWeek);
  const next = {
    ...current,
    isoWeekYear,
    isoWeek,
    selesai: true,
    diselesaikanOlehNip: nip,
    diselesaikanOlehNama: nama,
    waktuSelesaiIso: new Date().toISOString(),
    catatanUmum: catatanUmum !== undefined ? catatanUmum : current.catatanUmum,
  };
  await upsertPekanMetaRow(sheets, metas, next);
  return next;
}

/** Konsolidator menyimpan catatan umum pekan (tanpa menandai selesai). */
export async function simpanCatatanUmumPekan({ tabId, isoWeekYear, isoWeek, catatanUmum }) {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  const current = await getPekanMeta(tabId, isoWeekYear, isoWeek);
  const next = { ...current, isoWeekYear, isoWeek, catatanUmum };
  await upsertPekanMetaRow(sheets, metas, next);
  return next;
}

/** Konsolidator mengunggah/mengganti PPT hasil KONSOLIDASI/GABUNGAN seluruh program kerja (folder "00 Weekly Report" di SharePoint) untuk satu pekan. */
export async function simpanWeeklyReportGabungan({ tabId, isoWeekYear, isoWeek, namaFile, link, itemIdSharepoint, nip, nama }) {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  const current = await getPekanMeta(tabId, isoWeekYear, isoWeek);
  const next = {
    ...current,
    isoWeekYear,
    isoWeek,
    wrGabunganNamaFile: namaFile,
    wrGabunganLink: link,
    wrGabunganItemId: itemIdSharepoint,
    wrGabunganDiunggahOlehNip: nip,
    wrGabunganDiunggahOlehNama: nama,
    wrGabunganWaktuUnggahIso: new Date().toISOString(),
  };
  await upsertPekanMetaRow(sheets, metas, next);
  return next;
}
