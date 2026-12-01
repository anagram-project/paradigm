import { requireMenuAccess } from "@/lib/requireMenuAccess";
import WrProkjaClient from "./WrProkjaClient";

export default async function WrProkjaPage() {
  // Semua role boleh membuka halaman ini (lihat BIASA_ALLOWED_PATHS di
  // lib/roles.js) — pembatasan siapa boleh unggah ke baris MANA dicek lagi
  // di server (API), bukan cuma disembunyikan di sini.
  await requireMenuAccess("/dashboard/konsolidasi/wr-prokja");

  return <WrProkjaClient />;
}
