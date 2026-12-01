import TeladanPopupModal from "./TeladanPopupModal";

// Halaman Home SEMENTARA dikosongkan jadi tampilan putih kosong, atas
// permintaan pengguna (1 Desember 2026). Konten asli (welcome bar, carousel
// pengumuman Pegawai Teladan inline, widget Monitoring Dokumentasi Koreksi
// Nilai & Reminder Deadline Evaluasi Kinerja) masih utuh di riwayat git —
// commit sebelum perubahan ini — tinggal dikembalikan kapan saja saat
// dibutuhkan, tidak perlu ditulis ulang dari nol.
//
// KECUALI pop up pengumuman Pegawai Teladan (TeladanPopupModal) di bawah —
// ini diminta tetap tampil tiap kali menu Home diakses/baru login, terlepas
// dari status "kosong sementara" di atas.
export default function DashboardHomePage() {
  return <TeladanPopupModal />;
}
