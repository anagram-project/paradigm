import { ROLES } from "@/lib/roles";

// Aturan hak akses modul Perencanaan Strategi > Tukin GajiWeb.
//
// - Halaman Tukin GajiWeb terbuka untuk SEMUA pengguna yang login (role
//   apapun) — lihat tambahan path di lib/roles.js (BIASA_ALLOWED_PATHS) —
//   karena PIC tiap K/L tersebar di berbagai Subdit/Seksi UIC, bukan hanya
//   role tertentu. Sama persis pola modul Konsolidasi > WR Prokja.
// - Siapa boleh MENGISI/MENGUBAH assessment untuk baris K/L tertentu: HANYA
//   Admin KKPA, ATAU pegawai dari Subdit UIC pembina K/L itu (lib/tukinGajiWebMaster.js)
//   — sesuai masukan pengguna 3 Desember 2026: "Untuk pengisian Assesment,
//   hanya dapat dilakukan dan diedit oleh pegawai dari Subdit pembina K/L.
//   serta role Admin KKPA". Dicocokkan di level Subdit (Eselon III) saja —
//   field unitKerja ATAU es3 akun yang login (data yang SUDAH ADA di sesi,
//   lihat lib/auth.js — bukan asumsi baru; es3 = "Unit Eselon III" sesuai
//   lib/generateIprDocx.js, setara Subdit). Seksi UIC (es4/Eselon IV) TIDAK
//   lagi ikut dicocokkan, dan baris yang belum dipetakan Subdit UIC-nya
//   (tidak ada di data saat ini — seluruh 98 K/L di master.json sudah terisi)
//   TIDAK dibuka ke sembarang pengguna lagi, supaya konsisten dengan kata
//   "hanya" pada permintaan di atas.

export function isAdminKKPA(session) {
  return session?.role === ROLES.ADMIN_KKPA;
}

function normalisasiUnit(text) {
  return String(text || "")
    .trim()
    .toLowerCase();
}

/** Apakah `session` berwenang mengisi/mengubah assessment untuk K/L dengan Subdit pembina `subditUIC` tertentu? */
export function bolehIsiAssessment(session, subditUIC) {
  if (!session?.nip) return false;
  if (isAdminKKPA(session)) return true;

  const subdit = normalisasiUnit(subditUIC);
  if (!subdit) return false; // tidak ada Subdit pembina yang terpetakan — hanya Admin KKPA yang boleh

  const kandidat = [session.unitKerja, session.es3].map(normalisasiUnit).filter(Boolean);
  return kandidat.includes(subdit);
}
