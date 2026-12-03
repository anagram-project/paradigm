import { google } from "googleapis";
import SEED_DATA_MONITORING from "@/lib/data/tukinGajiWebSeed/dataMonitoring.json";
import SEED_DATA_ANGGOTA_POLRI from "@/lib/data/tukinGajiWebSeed/dataAnggotaPolri.json";
import SEED_DATA_PNS_POLRI from "@/lib/data/tukinGajiWebSeed/dataPnsPolri.json";
import SEED_DATA_ANGGOTA_TNI from "@/lib/data/tukinGajiWebSeed/dataAnggotaTni.json";
import SEED_DATA_PNS_TNI from "@/lib/data/tukinGajiWebSeed/dataPnsTni.json";

// --- Data mentah jumlah ASN per bulan per K/L, modul Perencanaan Strategi >
// Tukin GajiWeb ---
//
// Disimpan sebagai 5 TAB terpisah di SPREADSHEET UTAMA PARADIGM
// (GOOGLE_SHEET_ID), SALINAN PERSIS struktur 5 sheet sumber pada workbook
// ("Data Monitoring", "Data Anggota Polri", "Data PNS Polri", "Data Anggota
// TNI", "Data PNS TNI") — sesuai instruksi pengguna untuk tidak mengubah
// struktur data dari workbook.
//
// SATU BARIS = SATU K/L (kolom A "kddept" dipakai sebagai kunci pencocokan
// dengan Kode K/L di tab master — lihat lib/tukinGajiWebMaster.js). Kolom:
//   A kddept | B nmdept | C jmljan | D jmlfeb | ... | N jmldes
//
// Jumlah ASN per K/L per bulan pada sheet "Assessment" workbook asli DIHITUNG
// dengan rumus (penjumlahan kelima sheet ini, dicocokkan lewat kddept/Kode
// K/L) — BUKAN disalin ulang jadi angka statis. Supaya tetap begitu (dan
// supaya begitu salah satu dari 5 tab ini diperbarui Admin KKPA hasil
// gabungannya otomatis ikut berubah tanpa perlu proses apa pun), fungsi
// gabungannya (`hitungAsnPerBulan` / `hitungTotalAsnSemuaKL`) dihitung di
// KODE (lib ini), bukan rumus Sheets — konsisten dengan cara modul lain di
// PARADIGM (mis. status WR Prokja) menghitung nilai turunan di JS.
//
// Data awal (133 baris per tab) diseed OTOMATIS dari workbook sumber
// ("Konsep Tabel Assessment Tukin GajiWeb KL untuk 2027.xlsx", diunggah
// pengguna 3 Desember 2026) saat tab belum ada sama sekali. Untuk
// memperbarui data bulanan ke depan (mis. ekspor baru), gunakan fitur
// "Perbarui Data Bulanan" khusus Admin KKPA (lihat
// app/api/perencanaan-strategi/tukin-gajiweb/admin/data-mentah) yang
// MENGGANTI PENUH isi satu tab sumber dengan data baru yang ditempel/unggah.

const SOURCES = [
  { key: "dataMonitoring", tab: process.env.TUKIN_GAJIWEB_DATA_MONITORING_TAB || "TukinGW - Data Monitoring", seed: SEED_DATA_MONITORING },
  { key: "dataAnggotaPolri", tab: process.env.TUKIN_GAJIWEB_DATA_ANGGOTA_POLRI_TAB || "TukinGW - Data Anggota Polri", seed: SEED_DATA_ANGGOTA_POLRI },
  { key: "dataPnsPolri", tab: process.env.TUKIN_GAJIWEB_DATA_PNS_POLRI_TAB || "TukinGW - Data PNS Polri", seed: SEED_DATA_PNS_POLRI },
  { key: "dataAnggotaTni", tab: process.env.TUKIN_GAJIWEB_DATA_ANGGOTA_TNI_TAB || "TukinGW - Data Anggota TNI", seed: SEED_DATA_ANGGOTA_TNI },
  { key: "dataPnsTni", tab: process.env.TUKIN_GAJIWEB_DATA_PNS_TNI_TAB || "TukinGW - Data PNS TNI", seed: SEED_DATA_PNS_TNI },
];

const HEADER = ["kddept", "nmdept", "jmljan", "jmlfeb", "jmlmar", "jmlapr", "jmlmei", "jmljun", "jmljul", "jmlagu", "jmlsep", "jmlokt", "jmlnov", "jmldes"];

export const NAMA_BULAN_KEY = ["jan", "feb", "mar", "apr", "mei", "jun", "jul", "agu", "sep", "okt", "nov", "des"];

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
    kddept: toText(arr[0]),
    nmdept: toText(arr[1]),
    bulan: NAMA_BULAN_KEY.map((_, i) => Number(arr[2 + i]) || 0),
  };
}

function objToRow(obj) {
  return [obj.kddept, obj.nmdept, ...obj.bulan];
}

async function writeFullTab(sheets, sheetId, tabName, rows) {
  await sheets.spreadsheets.values.clear({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(tabName, "A1:Z2000"),
  });
  const allRows = [HEADER, ...rows.map(objToRow)];
  await sheets.spreadsheets.values.update({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(tabName, `A1:${colLetter(HEADER.length)}${allRows.length}`),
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
    console.error(`Gagal merapikan format tab ${tabName}:`, formatError);
  }
}

async function ensureSourceTab(sheets, metas, source) {
  const existing = metas.find((m) => m.title === source.tab);
  if (existing) return { sheetId: existing.sheetId, baruDibuat: false };
  const res = await sheets.spreadsheets.batchUpdate({
    spreadsheetId: getSpreadsheetId(),
    requestBody: { requests: [{ addSheet: { properties: { title: source.tab } } }] },
  });
  const sheetId = res.data.replies[0].addSheet.properties.sheetId;
  await writeFullTab(sheets, sheetId, source.tab, source.seed.map(rowToObj));
  return { sheetId, baruDibuat: true };
}

async function getSourceRows(sheets, source) {
  const res = await sheets.spreadsheets.values.get({
    spreadsheetId: getSpreadsheetId(),
    range: quotedRange(source.tab, `A2:${colLetter(HEADER.length)}`),
  });
  return (res.data.values || []).map(rowToObj).filter((r) => r.kddept);
}

/**
 * Mengambil kelima sumber data mentah sekaligus (membuat & mengisi tab yang
 * belum ada dengan data awal dari workbook), dan mengembalikan peta
 * `kodeKL -> { bulan: [jan..des] untuk masing-masing sumber }` yang sudah
 * DIGABUNG (dijumlah) — persis logika rumus pada workbook asli.
 */
export async function getAsnBulananSemuaSumber() {
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);

  const perSumber = {};
  for (const source of SOURCES) {
    await ensureSourceTab(sheets, metas, source);
    perSumber[source.key] = await getSourceRows(sheets, source);
  }

  const gabungan = new Map(); // kodeKL -> [jan..des]
  for (const source of SOURCES) {
    for (const row of perSumber[source.key]) {
      const current = gabungan.get(row.kddept) || new Array(12).fill(0);
      gabungan.set(
        row.kddept,
        current.map((v, i) => v + (row.bulan[i] || 0))
      );
    }
  }
  return gabungan;
}

/** Jumlah ASN gabungan (seluruh K/L) untuk tiap bulan Jan–Des — dipakai chart tren. */
export function hitungTotalAsnSemuaKL(gabungan) {
  const total = new Array(12).fill(0);
  for (const bulan of gabungan.values()) {
    for (let i = 0; i < 12; i += 1) total[i] += bulan[i] || 0;
  }
  return total;
}

/** Mengganti PENUH isi satu tab sumber (dipakai fitur Admin "Perbarui Data Bulanan"). `rows` berbentuk [{kddept,nmdept,bulan:[12 angka]}]. */
export async function gantiDataSumber(sourceKey, rows) {
  const source = SOURCES.find((s) => s.key === sourceKey);
  if (!source) {
    const err = new Error("Sumber data tidak dikenali.");
    err.code = "NOT_FOUND";
    throw err;
  }
  const sheets = getSheetsClient();
  const metas = await getSheetsMeta(sheets);
  const { sheetId } = await ensureSourceTab(sheets, metas, source);
  await writeFullTab(sheets, sheetId, source.tab, rows);
  return { ok: true, jumlahBaris: rows.length };
}

export function daftarSumberData() {
  return SOURCES.map((s) => ({ key: s.key, tab: s.tab }));
}
