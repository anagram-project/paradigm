import { google } from "googleapis";
import SEED_MASTER_ROWS from "@/lib/data/tukinGajiWebSeed/master.json";

// --- Master data K/L untuk modul Perencanaan Strategi > Tukin GajiWeb ---
// Disimpan sebagai SATU TAB baru ("TukinGW - Master KL") di SPREADSHEET
// UTAMA PARADIGM (GOOGLE_SHEET_ID yang sama), sesuai pola modul lain
// (lib/wrProkjaMaster.js) — bukan spreadsheet/database terpisah.
//
// SATU BARIS = SATU Kementerian/Lembaga. Kolom:
//   A No | B Kode K/L | C Nama K/L | D Subdit UIC | E Seksi UIC
//
// Data awal (98 K/L) diseed OTOMATIS dari sheet "KL-Subdit-Seksi UIC" pada
// workbook sumber ("Konsep Tabel Assessment Tukin GajiWeb KL untuk 2027.xlsx",
// diunggah pengguna 3 Desember 2026) saat tab belum ada sama sekali — supaya
// tidak perlu input manual dulu. Sesudah itu, isinya murni dikelola Admin
// KKPA lewat menu Pengaturan (mis. kalau ada K/L baru atau Subdit UIC
// berubah) — aplikasi tidak pernah menimpa ulang data yang sudah diubah
// Admin.

const TAB_NAME = process.env.TUKIN_GAJIWEB_MASTER_SHEET_TAB || "TukinGW - Master KL";
const HEADER = ["No", "Kode K/L", "Nama K/L", "Subdit UIC", "Seksi UIC"];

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

function rowToObj(arr) {
  return {
    no: Number(arr[0]) || 0,
    kodeKL: toText(arr[1]),
    namaKL: toText(arr[2]),
    subditUIC: toText(arr[3]),
    seksiUIC: toText(arr[4]),
  };
}

function objToRow(obj) {
  return [obj.no, obj.kodeKL, obj.namaKL, obj.subditUIC, obj.seksiUIC];
}

async function writeSeed(sheets, sheetId) {
  const seedRows = SEED_MASTER_ROWS.map((r) => objToRow(rowToObj(r)));
  const allRows = [HEADER, ...seedRows];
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
    console.error("Gagal merapikan format sheet TukinGW - Master KL:", formatError);
  }
}

/** Memastikan tab master ada; kalau baru dibuat (belum pernah ada sama sekali), langsung diisi 98 K/L awal dari workbook sumber. */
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

/** Daftar seluruh K/L (98, atau lebih kalau Admin menambah), terurut sesuai kolom No. */
export async function getMasterKLList() {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  await ensureMasterTab(sheets, metas);

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(TAB_NAME, `A2:${colLetter(HEADER.length)}`),
  });
  const rows = (res.data.values || []).map(rowToObj).filter((r) => r.kodeKL);
  rows.sort((a, b) => a.no - b.no);
  return rows;
}

/** Admin KKPA mengubah satu baris K/L (nama/Subdit UIC/Seksi UIC). Tidak membuat baris baru kalau `kodeKL` tidak ditemukan. */
export async function updateMasterKL(kodeKL, perubahan) {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  await ensureMasterTab(sheets, metas);

  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(TAB_NAME, `A2:${colLetter(HEADER.length)}`),
  });
  const rows = res.data.values || [];
  const idx = rows.findIndex((r) => toText(r[1]) === toText(kodeKL));
  if (idx === -1) {
    const err = new Error("Kode K/L tidak ditemukan.");
    err.code = "NOT_FOUND";
    throw err;
  }
  const current = rowToObj(rows[idx]);
  const merged = { ...current, ...perubahan, kodeKL: current.kodeKL };
  await sheets.spreadsheets.values.update({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(TAB_NAME, `A${idx + 2}:${colLetter(HEADER.length)}${idx + 2}`),
    valueInputOption: "RAW",
    requestBody: { values: [objToRow(merged)] },
  });
  return merged;
}
