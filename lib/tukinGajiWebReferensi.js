// Data referensi statis untuk modul Perencanaan Strategi > Tukin GajiWeb —
// SALINAN PERSIS dari sheet "Referensi" pada workbook sumber
// ("Konsep Tabel Assessment Tukin GajiWeb KL untuk 2027.xlsx", diunggah
// pengguna 3 Desember 2026). Tidak boleh diubah substansinya tanpa workbook
// baru dari pengguna (lihat instruksi pengguna: "Jangan mengganti substansi,
// struktur data, atau istilah dalam workbook dengan asumsi sendiri").
//
// Dipakai sebagai (a) daftar pilihan dropdown "Kategori Permasalahan/Isu
// Utama" dan "Level Pengukuran Output" di panel Assessment Strategi 2027,
// dan (b) teks bantuan/cakupan yang ditampilkan sebagai keterangan di bawah
// masing-masing pilihan.

export const KATEGORI_PERMASALAHAN = [
  {
    value: "1. Kebijakan dan tata kelola",
    cakupan:
      "Regulasi, dispensasi, skema paralel, pembayaran terpusat, komitmen pimpinan, koordinasi internal K/L",
    contoh: "Dispensasi atau pengecualian; belum ada keputusan pimpinan K/L",
  },
  {
    value: "2. Sistem dan interkoneksi",
    cakupan: "Kesiapan aplikasi, interkoneksi antar sistem, transisi platform",
    contoh: "Interkoneksi SIMPEG, aplikasi kinerja, presensi; aplikasi TNI/Polri; transisi ke PPP",
  },
  {
    value: "3. Data dan proses internal K/L",
    cakupan: "Kualitas data pegawai dan besaran tukin, kesiapan perhitungan, alur internal",
    contoh: "Data referensi belum mutakhir; satker belum siap menghitung",
  },
  {
    value: "4. Kapasitas dan layanan",
    cakupan: "Kemampuan operator dan pejabat, juknis, bimtek, helpdesk",
    contoh: "Salah pilih jenis tukin Induk/Susulan; keterlambatan pengajuan SPM; rotasi operator",
  },
];

export const LEVEL_PENGUKURAN_OUTPUT = [
  { value: "Jumlah Eselon I" },
  { value: "Jumlah Satker" },
  { value: "Jumlah Pegawai" },
  { value: "Nominal Tukin Tersalur" },
];

export function isKategoriValid(value) {
  return KATEGORI_PERMASALAHAN.some((k) => k.value === value);
}

export function isLevelPengukuranValid(value) {
  return LEVEL_PENGUKURAN_OUTPUT.some((l) => l.value === value);
}
