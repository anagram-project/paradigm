// Util periode (pekan) untuk modul Konsolidasi > WR Prokja.
// Tidak ada import server-only di sini — aman dipakai dari Client Component
// (sama seperti lib/periodeKinerja.js untuk Triwulan).
//
// Semua perhitungan tanggal/jam memakai zona waktu Asia/Jakarta (WIB, UTC+7,
// TIDAK ada DST) dan SELALU dihitung dari waktu berjalan (bukan hardcode),
// sesuai permintaan. Nomor pekan memakai standar ISO-8601 (pekan dimulai
// Senin; pekan ke-1 tahun ini adalah pekan yang memuat hari Kamis pertama).
//
// Trik yang dipakai: karena WIB tidak kenal DST, "waktu lokal WIB" bisa
// direpresentasikan sebagai objek Date yang kompomen UTC-nya (getUTCFullYear,
// getUTCMonth, dst.) SUDAH mewakili komponen tanggal/jam WIB — cukup dengan
// menggeser epoch +7 jam. Supaya tidak ketukar dengan Date "asli", setiap
// variabel yang memakai trik ini diberi nama berakhiran `Wib`.

const WIB_OFFSET_MS = 7 * 60 * 60 * 1000;

const NAMA_HARI = ["Minggu", "Senin", "Selasa", "Rabu", "Kamis", "Jumat", "Sabtu"];
// Diekspor (dipakai juga oleh lib/sharepoint.js untuk menyusun nama folder
// pekan "Minggu ke-<N> <Bulan>" — satu sumber data supaya nama bulan selalu
// konsisten antara label tampilan & nama folder SharePoint).
export const NAMA_BULAN = [
  "Januari", "Februari", "Maret", "April", "Mei", "Juni",
  "Juli", "Agustus", "September", "Oktober", "November", "Desember",
];

/** Date "semu" yang komponen UTC-nya mewakili tanggal & jam WIB saat ini (atau saat `baseDate` kalau diisi). */
function nowAsWib(baseDate) {
  const base = baseDate instanceof Date ? baseDate : new Date();
  return new Date(base.getTime() + WIB_OFFSET_MS);
}

/** Memotong Date "semu WIB" jadi tengah malam (00:00) pada tanggal yang sama. */
function startOfDayWib(wibDate) {
  return new Date(Date.UTC(wibDate.getUTCFullYear(), wibDate.getUTCMonth(), wibDate.getUTCDate()));
}

/** Senin pada pekan yang memuat `dateOnlyWib` (00:00, masih dalam representasi "semu WIB"). */
function mondayOfWib(dateOnlyWib) {
  const dow = dateOnlyWib.getUTCDay(); // Minggu=0 .. Sabtu=6
  const diff = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(dateOnlyWib);
  monday.setUTCDate(monday.getUTCDate() + diff);
  return monday;
}

/** Nomor & tahun pekan ISO-8601 dari `dateOnlyWib` (00:00, representasi "semu WIB"). Dipakai HANYA untuk `tabId` (kunci internal nama tab Sheets/folder Drive) — supaya tetap stabil & unik walau label yang ditampilkan ke pengguna berubah skema (lihat weekOfMonthInfoWib di bawah). */
function isoWeekOfWib(dateOnlyWib) {
  const thursday = new Date(dateOnlyWib);
  const dow = thursday.getUTCDay() || 7; // Senin=1 .. Minggu=7
  thursday.setUTCDate(thursday.getUTCDate() + 4 - dow);
  const yearStartWib = new Date(Date.UTC(thursday.getUTCFullYear(), 0, 1));
  const isoWeek = Math.ceil(((thursday - yearStartWib) / 86400000 + 1) / 7);
  return { isoWeekYear: thursday.getUTCFullYear(), isoWeek };
}

/**
 * Nomor urut pekan DI DALAM SATU BULAN (bukan di dalam satu tahun), sesuai
 * permintaan pengguna (1 Desember 2026): "Pekan Ke-1/2/3/... <Nama Bulan>
 * <Tahun>" — reset ke 1 tiap awal bulan, bukan lanjut 1-52/53 se-tahun.
 *
 * Satu pekan Senin-Jumat kadang melintasi 2 bulan (mis. Senin 30 Nov - Jumat
 * 4 Des). Pekan itu "dipeluk" ke bulan yang memuat LEBIH BANYAK hari
 * kerjanya (Senin-Jumat) — ditentukan lewat hari Rabu pekan itu, karena Rabu
 * selalu jatuh di bulan yang punya mayoritas (>=3 dari 5) hari kerja pada
 * pekan manapun yang melintasi pergantian bulan. Nomor urutnya dihitung
 * mundur per 7 hari dari Rabu pekan ini, selama Rabu pekan sebelumnya masih
 * di bulan & tahun yang sama.
 */
function weekOfMonthInfoWib(mondayWib) {
  const wednesdayWib = new Date(mondayWib);
  wednesdayWib.setUTCDate(wednesdayWib.getUTCDate() + 2);
  const bulanAcuan = wednesdayWib.getUTCMonth();
  const tahunAcuan = wednesdayWib.getUTCFullYear();

  let urutan = 1;
  const probe = new Date(wednesdayWib);
  for (;;) {
    probe.setUTCDate(probe.getUTCDate() - 7);
    if (probe.getUTCMonth() === bulanAcuan && probe.getUTCFullYear() === tahunAcuan) {
      urutan += 1;
    } else {
      break;
    }
  }
  return { urutan, bulanAcuan, tahunAcuan };
}

/** Mengubah Date "semu WIB" (tanggal + jam WIB) jadi instant UTC yang sesungguhnya. */
function wibToRealUtc(wibDate) {
  return new Date(wibDate.getTime() - WIB_OFFSET_MS);
}

/** Format "Senin, 23 November 2026" dari Date "semu WIB" (tengah malam). */
export function formatTanggalIndo(dateOnlyWib) {
  const hari = NAMA_HARI[dateOnlyWib.getUTCDay()];
  const tgl = dateOnlyWib.getUTCDate();
  const bulan = NAMA_BULAN[dateOnlyWib.getUTCMonth()];
  const tahun = dateOnlyWib.getUTCFullYear();
  return `${hari}, ${tgl} ${bulan} ${tahun}`;
}

const NAMA_BULAN_SINGKAT = ["Jan", "Feb", "Mar", "Apr", "Mei", "Jun", "Jul", "Agu", "Sep", "Okt", "Nov", "Des"];

/**
 * Nama file laporan PPT satu program kerja, format "NN <Nama Singkat> -
 * Week N <Bulan> 'YY<ext>" persis permintaan pengguna (2 Des 2026). Fungsi
 * ini disengaja TIDAK bergantung pada tempat penyimpanan (Google Drive atau
 * SharePoint) — hanya menyusun nama file-nya saja.
 */
export function buildNamaFileProgramKerja({ urutan, namaSingkat, weekInfo, extension }) {
  const nomor = String(urutan).padStart(2, "0");
  const bulanSingkat = NAMA_BULAN_SINGKAT[weekInfo.bulanAcuan];
  const tahun2Digit = String(weekInfo.tahunAcuan).slice(-2);
  const ext = extension.startsWith(".") ? extension : `.${extension}`;
  return `${nomor} ${namaSingkat} - Week ${weekInfo.weekOfMonth} ${bulanSingkat} '${tahun2Digit}${ext}`;
}

/** Nama file untuk PPT hasil konsolidasi/gabungan ("00 Weekly Report") — tanpa nomor "NN" karena bukan bagian dari 9 program kerja. */
export function buildNamaFileWeeklyReportGabungan(weekInfo, extension) {
  const bulanSingkat = NAMA_BULAN_SINGKAT[weekInfo.bulanAcuan];
  const tahun2Digit = String(weekInfo.tahunAcuan).slice(-2);
  const ext = extension.startsWith(".") ? extension : `.${extension}`;
  return `Weekly Report Gabungan - Week ${weekInfo.weekOfMonth} ${bulanSingkat} '${tahun2Digit}${ext}`;
}

/** Format "27 November 2026 23.59 WIB" dari instant UTC (dipakai utk label deadline). */
export function formatWaktuWib(utcDate) {
  const w = nowAsWib(utcDate);
  const tgl = w.getUTCDate();
  const bulan = NAMA_BULAN[w.getUTCMonth()];
  const tahun = w.getUTCFullYear();
  const jam = String(w.getUTCHours()).padStart(2, "0");
  const menit = String(w.getUTCMinutes()).padStart(2, "0");
  return `${tgl} ${bulan} ${tahun}, Pukul ${jam}.${menit} WIB`;
}

/**
 * Info lengkap satu pekan: nomor/tahun pekan ISO, rentang Senin-Jumat,
 * ID unik untuk nama tab Sheets, serta deadline PIC (Jumat 23.59 WIB pekan
 * ini) & deadline Konsolidator (Senin 17.00 WIB pekan BERIKUTNYA).
 *
 * `weekOffset` = 0 untuk pekan berjalan, -1 untuk pekan lalu, dst — dipakai
 * dropdown "Periode Laporan" & tab "Riwayat Pekan" untuk melihat pekan lain
 * tanpa mengubah logika utamanya.
 */
export function getWeekInfo(weekOffset = 0, baseDate) {
  const todayWib = startOfDayWib(nowAsWib(baseDate));
  const mondayThisWeekWib = mondayOfWib(todayWib);
  const mondayWib = new Date(mondayThisWeekWib);
  mondayWib.setUTCDate(mondayWib.getUTCDate() + weekOffset * 7);

  const fridayWib = new Date(mondayWib);
  fridayWib.setUTCDate(fridayWib.getUTCDate() + 4);

  const nextMondayWib = new Date(mondayWib);
  nextMondayWib.setUTCDate(nextMondayWib.getUTCDate() + 7);

  const { isoWeekYear, isoWeek } = isoWeekOfWib(mondayWib);
  const { urutan: weekOfMonth, bulanAcuan, tahunAcuan } = weekOfMonthInfoWib(mondayWib);

  const deadlinePicAt = wibToRealUtc(
    new Date(Date.UTC(fridayWib.getUTCFullYear(), fridayWib.getUTCMonth(), fridayWib.getUTCDate(), 23, 59, 59))
  );
  const deadlineKonsolidasiAt = wibToRealUtc(
    new Date(Date.UTC(nextMondayWib.getUTCFullYear(), nextMondayWib.getUTCMonth(), nextMondayWib.getUTCDate(), 17, 0, 0))
  );

  const tabId = `Pekan${String(isoWeek).padStart(2, "0")}-${isoWeekYear}`;

  return {
    isoWeekYear,
    isoWeek,
    weekOfMonth,
    bulanAcuan, // 0-11
    tahunAcuan,
    tabId, // mis. "Pekan48-2026" — kunci internal (nama tab Sheets & folder Drive), TIDAK ditampilkan ke pengguna & sengaja tidak ikut berubah walau skema label berubah, supaya data yang sudah tersimpan tetap konsisten
    label: `Pekan Ke-${weekOfMonth} ${NAMA_BULAN[bulanAcuan]} ${tahunAcuan}`,
    rentangLabel: `${formatTanggalIndo(mondayWib)} – ${formatTanggalIndo(fridayWib)}`,
    mondayLabel: formatTanggalIndo(mondayWib),
    fridayLabel: formatTanggalIndo(fridayWib),
    mondayDateStr: mondayWib.toISOString().slice(0, 10),
    fridayDateStr: fridayWib.toISOString().slice(0, 10),
    deadlinePicAt, // Date (instant UTC sesungguhnya)
    deadlineKonsolidasiAt, // Date (instant UTC sesungguhnya)
    weekOffset,
  };
}

/** Pekan berjalan (weekOffset 0) — shortcut yang paling sering dipakai. */
export function getCurrentWeekInfo(baseDate) {
  return getWeekInfo(0, baseDate);
}

/**
 * Daftar `count` pekan (dari pekan berjalan mundur ke belakang) untuk
 * dropdown "Periode Laporan" / tab "Riwayat Pekan". Pekan berjalan selalu
 * ada di indeks 0.
 */
export function listWeekOptions(count = 12, baseDate) {
  const list = [];
  for (let i = 0; i < count; i++) {
    list.push(getWeekInfo(-i, baseDate));
  }
  return list;
}

/** Status unggahan satu baris program kerja berdasarkan deadline PIC & waktu unggah aktual (atau null kalau belum unggah). */
export function statusUnggahBaris(deadlinePicAt, uploadedAtIso, now = new Date()) {
  if (uploadedAtIso) {
    const uploadedAt = new Date(uploadedAtIso);
    if (deadlinePicAt && uploadedAt.getTime() > deadlinePicAt.getTime()) return "Terlambat";
    return "Sudah Diunggah";
  }
  if (deadlinePicAt && now.getTime() > deadlinePicAt.getTime()) return "Terlambat";
  return "Belum Diunggah";
}

/**
 * Status konsolidasi keseluruhan satu pekan. "Selesai" HANYA lewat aksi
 * manual Konsolidator (tombol "Tandai Konsolidasi Selesai", dicatat siapa &
 * kapan) — tidak otomatis berubah jadi Selesai walau semua baris sudah
 * diunggah, supaya Konsolidator tetap yang memutuskan kapan laporan pekan
 * itu benar-benar final.
 */
export function statusKonsolidasi(totalBaris, totalSudahUnggah, manualSelesai) {
  if (manualSelesai) return "Selesai";
  if (totalSudahUnggah > 0) return "Dalam Proses";
  return "Belum Dimulai";
}
