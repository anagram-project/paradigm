"use client";

import { useState } from "react";
import Carousel from "./Carousel";
import styles from "./page.module.css";

// Pop up pengumuman Pegawai Teladan di menu Home. Ini Client Component yang
// di-mount ulang tiap kali route "/dashboard" dibuka (termasuk langsung
// setelah login, karena login mengarahkan ke sana) — jadi popup otomatis
// "segar" lagi tiap kali menu Home diakses, tanpa perlu menyimpan status
// "pernah ditutup" di mana pun. Isi popup memakai komponen Carousel yang
// sama (banner Pegawai Teladan + 2 slide info lain), cukup dibungkus overlay
// + tombol tutup (X).
export default function TeladanPopupModal() {
  const [open, setOpen] = useState(true);

  if (!open) return null;

  function handleClose() {
    setOpen(false);
  }

  return (
    <div className={styles.teladanPopupOverlay} role="dialog" aria-modal="true" aria-label="Pengumuman Pegawai Teladan" onClick={handleClose}>
      <div className={styles.teladanPopupCard} onClick={(e) => e.stopPropagation()}>
        <button
          type="button"
          className={styles.teladanPopupClose}
          onClick={handleClose}
          aria-label="Tutup pengumuman"
          title="Tutup"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
            <path d="M18 6L6 18M6 6l12 12" />
          </svg>
        </button>
        <Carousel />
      </div>
    </div>
  );
}
