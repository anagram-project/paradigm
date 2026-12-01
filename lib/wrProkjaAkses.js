import { ROLES } from "@/lib/roles";

// Aturan hak akses modul Konsolidasi > WR Prokja.
//
// - Halaman WR Prokja terbuka untuk SEMUA pengguna yang login (role apapun)
//   — lihat tambahan path di lib/roles.js (BIASA_ALLOWED_PATHS) — karena PIC
//   tiap program kerja tersebar di berbagai Subdit/Jafung, bukan hanya role
//   tertentu.
// - "Konsolidator" (Seksi KPA-I / Subdit KKPA) & "Administrator" (kelola
//   master data/deadline) dipetakan ke role ADMIN_KKPA yang SUDAH ADA —
//   tidak dibuat role baru — karena role ini sudah menjadi role
//   administratif tertinggi aplikasi ini dan namanya sendiri "KKPA".
// - Siapa boleh MENGUNGGAH ke baris program kerja tertentu: Admin KKPA boleh
//   untuk semua baris. Selain itu, kalau baris itu sudah diisi daftar "Unit
//   Kerja Berwenang" oleh Admin (lib/wrProkjaMaster.js), dicocokkan dengan
//   field unitKerja ATAU es3/es4 akun yang login (data yang SUDAH ADA di
//   sesi — lihat lib/auth.js — bukan asumsi baru). Kalau daftarnya masih
//   kosong (belum diatur Admin), DIBUKA untuk siapa saja yang login, supaya
//   fitur tidak terkunci total sebelum Admin sempat mengisi pemetaan Subdit.

export function isKonsolidator(session) {
  return session?.role === ROLES.ADMIN_KKPA;
}

function normalisasiUnit(text) {
  return String(text || "")
    .trim()
    .toLowerCase();
}

/** Apakah `session` berwenang mengunggah/merevisi file untuk program kerja dengan daftar `unitKerjaBerwenang`? */
export function bolehUnggah(session, unitKerjaBerwenang) {
  if (!session?.nip) return false;
  if (isKonsolidator(session)) return true;
  if (!Array.isArray(unitKerjaBerwenang) || unitKerjaBerwenang.length === 0) return true;

  const kandidat = [session.unitKerja, session.es3, session.es4].map(normalisasiUnit).filter(Boolean);
  const daftar = unitKerjaBerwenang.map(normalisasiUnit);
  return kandidat.some((k) => daftar.includes(k));
}
