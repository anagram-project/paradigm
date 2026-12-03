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
// - PERBAIKAN 3 Desember 2026 (tahap 1): pencocokan semula mensyaratkan teks
//   Unit Kerja/Es3 akun SAMA PERSIS dengan "Subdit UIC" di data Tukin
//   GajiWeb (mis. harus persis "PA II"). Diganti jadi pencocokan berbasis
//   KATA (urutan kata "Subdit UIC" muncul berurutan di dalam Unit Kerja/Es3
//   akun, atau sebaliknya) — supaya "PA II" tidak ikut kecocok dengan
//   "PA III"/"PA II-A".
// - PERBAIKAN 3 Desember 2026 (tahap 2): tahap 1 ternyata masih belum cukup
//   karena kolom Es3 di data pegawai sesungguhnya memakai NAMA LENGKAP,
//   bukan singkatan — contoh nyata (NIP 198007132001121001): Es3-nya
//   tertulis "Subdirektorat Pelaksanaan Anggaran II", sedangkan "Subdit
//   UIC" di Tukin GajiWeb memakai singkatan "PA II". Dikonfirmasi pengguna:
//   "Subdirektorat Pelaksanaan Anggaran II" = "Subdit PA II" (begitu juga
//   "Seksi Pelaksanaan Anggaran II-A" = "Seksi PA II-A") — "PA" adalah
//   singkatan resmi "Pelaksanaan Anggaran" dalam struktur Direktorat
//   Pelaksanaan Anggaran (Dit PA) itu sendiri. Sebelum ditokenisasi, frasa
//   "pelaksanaan anggaran" pada kedua sisi disingkat dulu jadi "pa" supaya
//   nama lengkap maupun singkatan sama-sama bisa cocok.

export function isAdminKKPA(session) {
  return session?.role === ROLES.ADMIN_KKPA;
}

function normalisasiUnit(text) {
  return String(text || "")
    .trim()
    .toLowerCase()
    .replace(/\s+/g, " ")
    // "Pelaksanaan Anggaran" adalah kepanjangan resmi singkatan "PA" dalam
    // struktur Direktorat Pelaksanaan Anggaran — disamakan dulu supaya nama
    // lengkap di data pegawai (mis. "Subdirektorat Pelaksanaan Anggaran II")
    // bisa dicocokkan dengan singkatan di Tukin GajiWeb (mis. "PA II").
    .replace(/pelaksanaan\s+anggaran/g, "pa");
}

function tokenisasiUnit(text) {
  return normalisasiUnit(text)
    .split(/[^a-z0-9]+/)
    .filter(Boolean);
}

/** Apakah urutan kata `kecil` muncul berurutan (contiguous) di dalam `besar`? */
function mengandungUrutanKata(besar, kecil) {
  if (kecil.length === 0 || kecil.length > besar.length) return false;
  for (let i = 0; i <= besar.length - kecil.length; i += 1) {
    let cocok = true;
    for (let j = 0; j < kecil.length; j += 1) {
      if (besar[i + j] !== kecil[j]) {
        cocok = false;
        break;
      }
    }
    if (cocok) return true;
  }
  return false;
}

/** Apakah teks unit pegawai (`punyaPegawai`) cocok dengan Subdit UIC (`subditUIC`)? */
function cocokSubdit(punyaPegawai, subditUIC) {
  const tokenPegawai = tokenisasiUnit(punyaPegawai);
  const tokenSubdit = tokenisasiUnit(subditUIC);
  if (tokenPegawai.length === 0 || tokenSubdit.length === 0) return false;
  return mengandungUrutanKata(tokenPegawai, tokenSubdit) || mengandungUrutanKata(tokenSubdit, tokenPegawai);
}

/** Apakah `session` berwenang mengisi/mengubah assessment untuk K/L dengan Subdit pembina `subditUIC` tertentu? */
export function bolehIsiAssessment(session, subditUIC) {
  if (!session?.nip) return false;
  if (isAdminKKPA(session)) return true;

  if (!normalisasiUnit(subditUIC)) return false; // tidak ada Subdit pembina yang terpetakan — hanya Admin KKPA yang boleh

  const kandidat = [session.unitKerja, session.es3].filter(Boolean);
  return kandidat.some((k) => cocokSubdit(k, subditUIC));
}
