import { requireMenuAccess } from "@/lib/requireMenuAccess";
import TukinGajiWebClient from "./TukinGajiWebClient";

export default async function TukinGajiWebPage() {
  // Semua role boleh membuka halaman ini (lihat BIASA_ALLOWED_PATHS di
  // lib/roles.js) — pembatasan siapa boleh mengisi assessment baris K/L MANA
  // dicek lagi di server (API), bukan cuma disembunyikan di sini. Sama pola
  // dengan WR Prokja.
  await requireMenuAccess("/dashboard/perencanaan-strategi/tukin-gajiweb");

  return <TukinGajiWebClient />;
}
