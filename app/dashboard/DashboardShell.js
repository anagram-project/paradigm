"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import Image from "next/image";
import { usePathname, useRouter } from "next/navigation";
import { canAccessPath } from "@/lib/roles";
import styles from "./layout.module.css";

const SIDEBAR_COLLAPSED_KEY = "paradigm.sidebarCollapsed";

const HOME_ITEM = {
  href: "/dashboard",
  label: "Home",
  icon: (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <path d="M3 11l9-8 9 8M5 10v10h4v-6h6v6h4V10" />
    </svg>
  ),
};

// Klasifikasi menu di sidebar: tiap grup dirender sebagai kartu berwarna
// dengan judul + ikon di atasnya.
// - "Menu Reguler": menu yang bisa diakses semua role (termasuk role Biasa).
// - "Menu Khusus LO": menu yang hanya untuk role dengan akses penuh
//   (Admin KKPA & LO Subdit) — lihat lib/roles.js. Kalau semua item dalam
//   satu grup tersembunyi untuk role yang login, kartu grupnya juga ikut
//   disembunyikan (lihat filter di komponen DashboardShell).
const NAV_GROUPS = [
  {
    // Menu utama berdiri sendiri (BUKAN bagian Menu Reguler/LO/Admin) — harus
    // tampil tepat di bawah Home dan di atas "Konsolidasi", sesuai mockup
    // modul Tukin GajiWeb (3 Desember 2026). Terbuka untuk semua role — lihat
    // BIASA_ALLOWED_PATHS di lib/roles.js.
    label: "Perencanaan Strategi",
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <path d="M3 17l6-6 4 4 8-8" />
        <path d="M15 7h6v6" />
      </svg>
    ),
    items: [
      {
        href: "/dashboard/perencanaan-strategi/tukin-gajiweb",
        label: "Tukin GajiWeb",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="8" cy="8" r="5" />
            <circle cx="15" cy="15" r="5" />
            <path d="M8 3v1M8 12v1M4.5 8h1M10.5 8h1" />
          </svg>
        ),
      },
    ],
  },
  {
    // Menu utama berdiri sendiri (BUKAN bagian Menu Reguler/LO/Admin) — harus
    // tampil tepat di bawah Home dan di atas Menu Reguler, sesuai permintaan
    // (1 Desember 2026). Terbuka untuk semua role — lihat BIASA_ALLOWED_PATHS
    // di lib/roles.js.
    label: "Konsolidasi",
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    ),
    items: [
      {
        href: "/dashboard/konsolidasi/wr-prokja",
        label: "WR Prokja",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="4" width="18" height="17" rx="2" />
            <path d="M3 9h18M8 2v4M16 2v4M8 14h8M8 17.5h5" />
          </svg>
        ),
      },
    ],
  },
  {
    label: "Menu Reguler",
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="9" cy="8" r="3" />
        <path d="M2 20c0-3.5 3-6 7-6s7 2.5 7 6" />
        <circle cx="17" cy="8" r="2.5" />
        <path d="M16 14.2c2.8.6 4.5 2.6 4.5 5.8" />
      </svg>
    ),
    items: [
      {
        href: "/dashboard/buat-ipr",
        label: "Buat IPR",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M8 2h6l4 4v14a2 2 0 01-2 2H8a2 2 0 01-2-2V4a2 2 0 012-2z" />
            <path d="M9 12h6M9 16h6M9 8h2" />
          </svg>
        ),
      },
      {
        href: "/dashboard/koreksi-nilai",
        label: "Manajemen Koreksi Nilai",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M4 20h4l10-10-4-4L4 16v4z" />
            <path d="M13 6l4 4" />
          </svg>
        ),
      },
      {
        href: "/dashboard/pegawai-teladan",
        label: "Pemilihan Pegawai Teladan",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M12 2l2.5 6.5L21 9l-5 4.5L17.5 21 12 17l-5.5 4L8 13.5 3 9l6.5-0.5z" />
          </svg>
        ),
      },
      {
        href: "/dashboard/timeline",
        label: "Timeline Kinerja Triwulanan",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="4" width="18" height="17" rx="2" />
            <path d="M3 9h18M8 2v4M16 2v4" />
          </svg>
        ),
      },
    ],
  },
  {
    label: "Menu Khusus LO",
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="8" r="4" />
        <path d="M4 20c0-4.4 3.6-7 8-7s8 2.6 8 7" />
      </svg>
    ),
    items: [
      {
        href: "/dashboard/verifikasi-koreksi",
        label: "Verifikasi Koreksi Nilai",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M9 12l2 2 4-4" />
            <path d="M12 3l7 3v6c0 4.5-3 8-7 9-4-1-7-4.5-7-9V6l7-3z" />
          </svg>
        ),
      },
      {
        href: "/dashboard/kualitas-iku",
        label: "Design Kualitas IKU",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="12" r="8" />
            <circle cx="12" cy="12" r="4" />
            <circle cx="12" cy="12" r="0.7" fill="currentColor" />
          </svg>
        ),
      },
    ],
  },
  {
    // Menu khusus Admin KKPA — LO Subdit & Biasa TIDAK melihat grup ini.
    // Pembatasannya diatur lewat ADMIN_ONLY_PATHS di lib/roles.js (dicek
    // lebih dulu sebelum shortcut akses-penuh LO Subdit), bukan di sini —
    // di sini cuma menyaring tampilan lewat canAccessPath seperti biasa.
    label: "Menu Khusus Admin Aplikasi",
    icon: (
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
        <circle cx="12" cy="12" r="3" />
        <path d="M19.4 15a1.7 1.7 0 00.34 1.87l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.7 1.7 0 00-1.87-.34 1.7 1.7 0 00-1 1.55V21a2 2 0 11-4 0v-.09a1.7 1.7 0 00-1-1.55 1.7 1.7 0 00-1.87.34l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.7 1.7 0 00.34-1.87 1.7 1.7 0 00-1.55-1H3a2 2 0 110-4h.09a1.7 1.7 0 001.55-1 1.7 1.7 0 00-.34-1.87l-.06-.06a2 2 0 112.83-2.83l.06.06a1.7 1.7 0 001.87.34H9a1.7 1.7 0 001-1.55V3a2 2 0 114 0v.09a1.7 1.7 0 001 1.55 1.7 1.7 0 001.87-.34l.06-.06a2 2 0 112.83 2.83l-.06.06a1.7 1.7 0 00-.34 1.87V9a1.7 1.7 0 001.55 1H21a2 2 0 110 4h-.09a1.7 1.7 0 00-1.55 1z" />
      </svg>
    ),
    items: [
      {
        href: "/dashboard/notifikasi-admin",
        label: "Update/Edit Notifikasi",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
            <path d="M13.7 21a2 2 0 01-3.4 0" />
          </svg>
        ),
      },
      {
        href: "/dashboard/update-timeline-kinerja",
        label: "Update Timeline Kinerja",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <rect x="3" y="4" width="18" height="17" rx="2" />
            <path d="M3 9h18M8 2v4M16 2v4M8 14h3M8 17.5h6" />
          </svg>
        ),
      },
      {
        href: "/dashboard/penilaian-pegawai-teladan",
        label: "Penilaian Pegawai Teladan",
        icon: (
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
            <circle cx="12" cy="9" r="6" />
            <path d="M8.5 14.3L7 22l5-3 5 3-1.5-7.7" />
          </svg>
        ),
      },
    ],
  },
];

const SETTINGS_ITEM = {
  href: "/dashboard/pengaturan",
  label: "Pengaturan",
  icon: (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.7 1.7 0 00.34 1.87l.06.06a2 2 0 11-2.83 2.83l-.06-.06a1.7 1.7 0 00-1.87-.34 1.7 1.7 0 00-1 1.55V21a2 2 0 11-4 0v-.09a1.7 1.7 0 00-1-1.55 1.7 1.7 0 00-1.87.34l-.06.06a2 2 0 11-2.83-2.83l.06-.06a1.7 1.7 0 00.34-1.87 1.7 1.7 0 00-1.55-1H3a2 2 0 110-4h.09a1.7 1.7 0 001.55-1 1.7 1.7 0 00-.34-1.87l-.06-.06a2 2 0 112.83-2.83l.06.06a1.7 1.7 0 001.87.34H9a1.7 1.7 0 001-1.55V3a2 2 0 114 0v.09a1.7 1.7 0 001 1.55 1.7 1.7 0 001.87-.34l.06-.06a2 2 0 112.83 2.83l-.06.06a1.7 1.7 0 00-.34 1.87V9a1.7 1.7 0 001.55 1H21a2 2 0 110 4h-.09a1.7 1.7 0 00-1.55 1z" />
    </svg>
  ),
};

function NavLink({ item, pathname, collapsed }) {
  const isActive = pathname === item.href;
  return (
    <Link
      href={item.href}
      className={`${styles.navItem} ${isActive ? styles.navItemActive : ""} ${
        collapsed ? styles.navItemCollapsed : ""
      }`}
      title={collapsed ? item.label : undefined}
    >
      {item.icon}
      {!collapsed && <span className={styles.navItemLabel}>{item.label}</span>}
    </Link>
  );
}

// `user` datang dari sesi login (dibaca di layout.js, Server Component) —
// berisi { nama, jabatan }, dipakai untuk menampilkan identitas pegawai yang
// sedang login di pojok kanan atas (bukan lagi teks statis "Syakti").
export default function DashboardShell({ user, children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);

  // --- Pencarian menu di header ---
  // Sesuai permintaan: search ini mencari MENU/HALAMAN yang bisa diakses
  // pengguna yang login (bukan data pegawai/IPR/dokumen) — daftar sumbernya
  // dibangun dari menu yang sama persis dengan yang dirender di sidebar
  // (lihat canSeeHome/visibleNavGroups/canSeeSettings di bawah).
  const [searchQuery, setSearchQuery] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const searchBoxRef = useRef(null);

  // --- Notifikasi di header ---
  // Angka di lonceng = jumlah notifikasi AKTIF saat ini, sama untuk semua
  // pengguna (tidak ada status terbaca per-pengguna). Isinya dikelola Admin
  // KKPA lewat menu "Menu Khusus Admin Aplikasi" > "Update/Edit Notifikasi".
  const [notifList, setNotifList] = useState([]);
  const [notifLoading, setNotifLoading] = useState(true);
  const [notifOpen, setNotifOpen] = useState(false);
  const bellRef = useRef(null);

  // Preferensi buka/tutup sidebar disimpan di localStorage per-browser saja
  // (bukan di sesi/akun), murni supaya tampilan tetap sesuai pilihan
  // terakhir pengguna saat halaman di-refresh.
  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY);
      if (saved === "1") setCollapsed(true);
    } catch (err) {
      // localStorage bisa saja tidak tersedia (mode privat dsb.) — abaikan.
    }
  }, []);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, next ? "1" : "0");
      } catch (err) {
        // abaikan jika localStorage tidak tersedia
      }
      return next;
    });
  }

  // Ambil daftar notifikasi aktif sekali saat shell dimuat — dipakai baik
  // untuk angka di lonceng maupun isi dropdown-nya, supaya tidak perlu
  // fetch dua kali untuk dua hal yang sama.
  useEffect(() => {
    let cancelled = false;
    async function loadNotifikasi() {
      try {
        const res = await fetch("/api/notifikasi");
        const data = await res.json();
        if (!cancelled && res.ok) {
          setNotifList(Array.isArray(data.notifikasi) ? data.notifikasi : []);
        }
      } catch (err) {
        // Diamkan — kalau gagal, lonceng cukup tampil tanpa angka/isi,
        // tidak perlu mengganggu pengguna dengan pesan error di header.
      } finally {
        if (!cancelled) setNotifLoading(false);
      }
    }
    loadNotifikasi();
    return () => {
      cancelled = true;
    };
  }, []);

  // Tutup dropdown pencarian/notifikasi saat pengguna klik di luar kotaknya.
  useEffect(() => {
    function handleClickOutside(event) {
      if (searchBoxRef.current && !searchBoxRef.current.contains(event.target)) {
        setSearchOpen(false);
      }
      if (bellRef.current && !bellRef.current.contains(event.target)) {
        setNotifOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const nama = user?.nama || "Pengguna";
  const jabatan = user?.jabatan || "";
  const role = user?.role || "biasa";
  const initial = nama.trim().charAt(0).toUpperCase() || "?";

  // Menu (termasuk Pengaturan) disaring sesuai kewenangan role yang login —
  // lihat lib/roles.js. Ini cuma menyembunyikan link-nya; akses langsung
  // lewat URL ke halaman yang dibatasi tetap ditutup di sisi server lewat
  // lib/requireMenuAccess.js.
  const canSeeHome = canAccessPath(role, HOME_ITEM.href);
  const visibleNavGroups = NAV_GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => canAccessPath(role, item.href)),
  })).filter((group) => group.items.length > 0);
  const canSeeSettings = canAccessPath(role, SETTINGS_ITEM.href);

  // Sumber data pencarian menu: persis daftar menu yang sudah disaring
  // sesuai akses role di atas — jadi search tidak pernah menampilkan menu
  // yang memang tidak boleh diakses pengguna yang login.
  const searchableMenuItems = useMemo(() => {
    const list = [];
    if (canSeeHome) list.push(HOME_ITEM);
    visibleNavGroups.forEach((group) => {
      group.items.forEach((item) => list.push(item));
    });
    if (canSeeSettings) list.push(SETTINGS_ITEM);
    return list;
  }, [canSeeHome, visibleNavGroups, canSeeSettings]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return [];
    return searchableMenuItems.filter((item) => item.label.toLowerCase().includes(q));
  }, [searchQuery, searchableMenuItems]);

  function handleSearchChange(event) {
    setSearchQuery(event.target.value);
    setSearchOpen(true);
  }

  function handleSearchFocus() {
    setSearchOpen(true);
    setNotifOpen(false);
  }

  function handleSearchSelect(item) {
    router.push(item.href);
    setSearchQuery("");
    setSearchOpen(false);
  }

  function toggleNotif() {
    setNotifOpen((prev) => !prev);
    setSearchOpen(false);
  }

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/");
  }

  return (
    <div className={styles.shell}>
      <aside className={`${styles.sidebar} ${collapsed ? styles.sidebarCollapsed : ""}`}>
        <button
          type="button"
          onClick={toggleCollapsed}
          aria-label={collapsed ? "Buka sidebar" : "Tutup sidebar"}
          title={collapsed ? "Buka sidebar" : "Tutup sidebar"}
          className={`${styles.collapseToggle} ${collapsed ? styles.collapseToggleFlipped : ""}`}
        >
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>

        <div className={`${styles.sidebarBrand} ${collapsed ? styles.sidebarBrandCollapsed : ""}`}>
          <div className={styles.sidebarBrandMark}>
            <Image src="/images/logo.png" alt="Logo PARADIGMA" width={34} height={34} />
          </div>
          {!collapsed && (
            <div className={styles.sidebarBrandText}>
              <div className={styles.sidebarBrandName}>PARADIGMA</div>
              <div className={styles.sidebarBrandSub}>Dit. Pelaksanaan Anggaran</div>
            </div>
          )}
        </div>

        <nav className={styles.navList}>
          {canSeeHome && <NavLink item={HOME_ITEM} pathname={pathname} collapsed={collapsed} />}

          {visibleNavGroups.map((group) => (
            <div
              key={group.label}
              className={`${styles.navGroup} ${!collapsed ? styles.navGroupBox : ""}`}
            >
              {!collapsed && (
                <div className={styles.navGroupHeader}>
                  <span className={styles.navGroupIcon}>{group.icon}</span>
                  <span>{group.label}</span>
                </div>
              )}
              {group.items.map((item) => (
                <NavLink key={item.href} item={item} pathname={pathname} collapsed={collapsed} />
              ))}
            </div>
          ))}
        </nav>

        {canSeeSettings && (
          <div className={styles.sidebarFooter}>
            {!collapsed && <div className={styles.navGroupLabel}>Settings</div>}
            <NavLink item={SETTINGS_ITEM} pathname={pathname} collapsed={collapsed} />
          </div>
        )}

        <div className={`${styles.sidebarPoweredBy} ${collapsed ? styles.sidebarPoweredByCollapsed : ""}`}>
          <svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor">
            <path d="M13 2 3 14h7l-1 8 11-14h-7l1-6z" />
          </svg>
          {!collapsed && "powered by KPA1"}
        </div>
      </aside>

      <div className={styles.main}>
        <header className={styles.header}>
          <div className={styles.searchBox} ref={searchBoxRef}>
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#7C93B3" strokeWidth="2">
              <circle cx="11" cy="11" r="7" />
              <path d="M21 21l-4.3-4.3" />
            </svg>
            <input
              type="text"
              aria-label="Cari menu"
              placeholder="Cari menu yang dapat diakses..."
              value={searchQuery}
              onChange={handleSearchChange}
              onFocus={handleSearchFocus}
            />

            {searchOpen && searchQuery.trim() && (
              <div className={styles.searchDropdown}>
                {searchResults.length === 0 ? (
                  <div className={styles.searchEmpty}>Menu tidak ditemukan.</div>
                ) : (
                  searchResults.map((item) => (
                    <button
                      type="button"
                      key={item.href}
                      className={styles.searchResultItem}
                      onClick={() => handleSearchSelect(item)}
                    >
                      <span className={styles.searchResultIcon}>{item.icon}</span>
                      <span>{item.label}</span>
                    </button>
                  ))
                )}
              </div>
            )}
          </div>

          <div className={styles.headerRight}>
            <div className={styles.bellWrap} ref={bellRef}>
              <button type="button" aria-label="Notifikasi" className={styles.bellButton} onClick={toggleNotif}>
                <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="#062455" strokeWidth="2">
                  <path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9" />
                  <path d="M13.7 21a2 2 0 01-3.4 0" />
                </svg>
                {notifList.length > 0 && (
                  <span className={styles.bellBadge}>{notifList.length > 9 ? "9+" : notifList.length}</span>
                )}
              </button>

              {notifOpen && (
                <div className={styles.notifDropdown}>
                  <div className={styles.notifDropdownHeader}>Notifikasi</div>
                  {notifLoading ? (
                    <div className={styles.notifEmpty}>Memuat notifikasi...</div>
                  ) : notifList.length === 0 ? (
                    <div className={styles.notifEmpty}>Tidak ada notifikasi aktif saat ini.</div>
                  ) : (
                    <div className={styles.notifList}>
                      {notifList.map((n) => (
                        <div key={n.id} className={styles.notifListItem}>
                          <div className={styles.notifListItemTitle}>{n.judul}</div>
                          {n.isi && <div className={styles.notifListItemBody}>{n.isi}</div>}
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            <div className={styles.profile}>
              <div className={styles.avatar}>{initial}</div>
              <div className={styles.profileText}>
                <div className={styles.profileName}>{nama}</div>
                <div className={styles.profileRole}>{jabatan}</div>
              </div>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="#5F7699" strokeWidth="2">
                <path d="M6 9l6 6 6-6" />
              </svg>
            </div>

            <button
              type="button"
              onClick={handleLogout}
              aria-label="Keluar"
              className={styles.logoutButton}
              title="Keluar"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="#5F7699" strokeWidth="2">
                <path d="M9 21H5a2 2 0 01-2-2V5a2 2 0 012-2h4" />
                <path d="M16 17l5-5-5-5M21 12H9" />
              </svg>
            </button>
          </div>
        </header>

        <main className={styles.content}>{children}</main>
      </div>
    </div>
  );
}
