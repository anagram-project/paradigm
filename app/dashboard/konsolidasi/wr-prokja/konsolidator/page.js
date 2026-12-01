import { requireMenuAccess } from "@/lib/requireMenuAccess";
import KonsolidatorClient from "./KonsolidatorClient";

export default async function KonsolidatorWrProkjaPage() {
  // Khusus Admin KKPA (Konsolidator / Seksi KPA-I, Subdit KKPA) — lihat
  // ADMIN_ONLY_PATHS di lib/roles.js. LO Subdit & Biasa diarahkan balik ke
  // Home kalau mencoba membuka lewat URL langsung.
  await requireMenuAccess("/dashboard/konsolidasi/wr-prokja/konsolidator");

  return <KonsolidatorClient />;
}
