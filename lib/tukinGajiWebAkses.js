import { ROLES } from "@/lib/roles";

// Aturan hak akses modul Perencanaan Strategi > Tukin GajiWeb.
//
// - Halaman Tukin GajiWeb terbuka untuk SEMUA pengguna yang login (role
//   apapun) — lihat tambahan path di lib/roles.js (BIASA_ALLOWED_PATHS) —
//   karena PIC tiap K/L tersebar di berbagai Subdit/Seksi UIC, bukan hanya
//   role tertentu. Sama persis pola modul Konsolidasi > WR Prokja.
// - Siapa boleh MENGISI/MENGUBAH assessment untuk baris K/L tertentu: Admin
//   KKPA boleh untuk semua baris. Selain itu, dicocokkan Subdit UIC/Seksi UIC
//   baris itu (lib/tukinGajiWebMaster.js) dengan field unitKerja ATAU es3/es4
//   akun yang login (data yang SUDAH ADA di sesi — lihat lib/auth.js — bukan
//   asumsi baru) — PERSIS logika lib/wrProkjaAkses.js.

export function isAdminKKPA(session) {
  return session?.role === ROLES.ADMIN_KKPA;
}

function normalisasiUnit(text) {
  return String(text || "")
    .trim()
    .toLowerCase();
}

/** Apakah `session` berwenang mengisi/mengubah assessment untuk K/L dengan `subditUIC`/`seksiUIC` tertentu? */
export function bolehIsiAssessment(session, subditUIC, seksiUIC) {
  if (!session?.nip) return false;
  if (isAdminKKPA(session)) return true;

  const daftar = [subditUIC, seksiUIC].map(normalisasiUnit).filter(Boolean);
  if (daftar.length === 0) return true; // belum dipetakan Admin — jangan terkunci total

  const kandidat = [session.unitKerja, session.es3, session.es4].map(normalisasiUnit).filter(Boolean);
  return kandidat.some((k) => daftar.includes(k));
}
