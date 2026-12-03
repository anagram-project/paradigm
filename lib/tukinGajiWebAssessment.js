import { google } from "googleapis";

// --- Isian assessment per K/L, modul Perencanaan Strategi > Tukin GajiWeb ---
// Disimpan sebagai SATU TAB baru ("TukinGW - Assessment") di SPREADSHEET
// UTAMA PARADIGM (GOOGLE_SHEET_ID). SATU BARIS = SATU K/L (kunci: Kode K/L,
// harus ada di tab master — lihat lib/tukinGajiWebMaster.js). Kolom:
//   A Kode K/L | B Catatan Implementasi Berjalan | C Kategori Permasalahan/
//   Isu Utama | D Pendetilan Permasalahan/Isu Utama | E Analisis Singkat
//   Potensi Optimalisasi di 2027 | F Level Pengukuran Output
//   | G Diisi Oleh NIP | H Diisi Oleh Nama | I Waktu Update (ISO)
//
// Tab ini TIDAK diseed dari workbook — semua 98 baris kolom isiannya memang
// masih kosong di workbook sumber (dikonfirmasi lewat inspeksi langsung
// sebelum modul ini dibangun), jadi tab dimulai kosong dan terisi satu-satu
// lewat form "Isi Assessment" / "Assessment Strategi 2027" di halaman.

const TAB_NAME = process.env.TUKIN_GAJIWEB_ASSESSMENT_SHEET_TAB || "TukinGW - Assessment";
const HEADER = [
  "Kode K/L",
  "Catatan Implementasi Berjalan",
  "Kategori Permasalahan/Isu Utama",
  "Pendetilan Permasalahan/Isu Utama",
  "Analisis Singkat Potensi Optimalisasi di 2027",
  "Level Pengukuran Output",
  "Diisi Oleh NIP",
  "Diisi Oleh Nama",
  "Waktu Update",
];

const NAVY = { red: 0.024, green: 0.141, blue: 0.333 };
const WHITE = { red: 0.98, green: 0.98, blue: 0.98 };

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

async function ensureAssessmentTab(sheets, metas) {
  const existing = metas.find((m) => m.title === TAB_NAME);
  if (existing) return existing.sheetId;
  const res = await sheets.spreadsheets.batchUpdate({
    spreadsheetId: getSpreadsheetId(),
    requestBody: { requests: [{ addSheet: { properties: { title: TAB_NAME } } }] },
  });
  const sheetId = res.data.replies[0].addSheet.properties.sheetId;
  await sheets.spreadsheets.values.update({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(TAB_NAME, `A1:${colLetter(HEADER.length)}1`),
    valueInputOption: "RAW",
    requestBody: { values: [HEADER] },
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
    console.error("Gagal merapikan format sheet TukinGW - Assessment:", formatError);
  }
  return sheetId;
}

function rowToObj(arr) {
  return {
    kodeKL: toText(arr[0]),
    catatanImplementasi: toText(arr[1]),
    kategoriPermasalahan: toText(arr[2]),
    pendetilanIsu: toText(arr[3]),
    analisisOptimalisasi: toText(arr[4]),
    levelPengukuran: toText(arr[5]),
    diisiOlehNip: toText(arr[6]),
    diisiOlehNama: toText(arr[7]),
    waktuUpdateIso: toText(arr[8]) || null,
  };
}

function objToRow(obj) {
  return [
    obj.kodeKL,
    obj.catatanImplementasi || "",
    obj.kategoriPermasalahan || "",
    obj.pendetilanIsu || "",
    obj.analisisOptimalisasi || "",
    obj.levelPengukuran || "",
    obj.diisiOlehNip || "",
    obj.diisiOlehNama || "",
    obj.waktuUpdateIso || "",
  ];
}

function emptyAssessment(kodeKL) {
  return {
    kodeKL,
    catatanImplementasi: "",
    kategoriPermasalahan: "",
    pendetilanIsu: "",
    analisisOptimalisasi: "",
    levelPengukuran: "",
    diisiOlehNip: "",
    diisiOlehNama: "",
    waktuUpdateIso: null,
  };
}

/** Peta `kodeKL -> assessment` untuk SEMUA baris yang sudah pernah diisi (baris yang belum diisi tidak akan muncul di sini — pemanggil menggabungkan dengan `emptyAssessment` lewat `getAssessmentOrDefault`). */
export async function getAssessmentMap() {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  await ensureAssessmentTab(sheets, metas);

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(TAB_NAME, `A2:${colLetter(HEADER.length)}`),
  });
  const byKode = new Map();
  (res.data.values || []).forEach((row) => {
    const obj = rowToObj(row);
    if (obj.kodeKL) byKode.set(obj.kodeKL, obj);
  });
  return byKode;
}

export function getAssessmentOrDefault(map, kodeKL) {
  return map.get(kodeKL) || emptyAssessment(kodeKL);
}

/** Menyimpan (membuat atau mengganti) isian assessment untuk satu K/L. */
export async function simpanAssessment({
  kodeKL,
  catatanImplementasi,
  kategoriPermasalahan,
  pendetilanIsu,
  analisisOptimalisasi,
  levelPengukuran,
  nip,
  nama,
}) {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  await ensureAssessmentTab(sheets, metas);

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(TAB_NAME, "A2:A"),
  });
  const rows = res.data.values || [];
  const idx = rows.findIndex((r) => toText(r[0]) === toText(kodeKL));

  const next = {
    kodeKL,
    catatanImplementasi: catatanImplementasi || "",
    kategoriPermasalahan: kategoriPermasalahan || "",
    pendetilanIsu: pendetilanIsu || "",
    analisisOptimalisasi: analisisOptimalisasi || "",
    levelPengukuran: levelPengukuran || "",
    diisiOlehNip: nip || "",
    diisiOlehNama: nama || "",
    waktuUpdateIso: new Date().toISOString(),
  };

  if (idx === -1) {
    await sheets.spreadsheets.values.append({
      spreadsheetId: getSpreadsheetId(),
      range: quotedRange(TAB_NAME, "A2"),
      valueInputOption: "RAW",
      insertDataOption: "INSERT_ROWS",
      requestBody: { values: [objToRow(next)] },
    });
  } else {
    await sheets.spreadsheets.values.update({
      spreadsheetId: getSpreadsheetId(),
      range: quotedRange(TAB_NAME, `A${idx + 2}:${colLetter(HEADER.length)}${idx + 2}`),
      valueInputOption: "RAW",
      requestBody: { values: [objToRow(next)] },
    });
  }
  return next;
}
