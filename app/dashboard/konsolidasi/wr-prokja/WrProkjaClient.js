"use client";

import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { listWeekOptions, formatWaktuWib } from "@/lib/wrProkjaPeriode";
import styles from "./wrProkja.module.css";

const WEEK_OPTIONS_COUNT = 10; // pekan berjalan + 9 pekan terakhir, cukup utk dropdown "Periode Laporan"

function ChevronIcon({ open }) {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.3"
      className={open ? styles.chevronOpen : ""}
    >
      <path d="M6 9l6 6 6-6" />
    </svg>
  );
}

function statusPillClass(status) {
  if (status === "Sudah Diunggah") return styles.pillHijau;
  if (status === "Terlambat") return styles.pillMerah;
  return styles.pillKuning;
}

function statusKonsolidasiPillClass(status) {
  if (status === "Selesai") return styles.pillHijau;
  if (status === "Dalam Proses") return styles.pillHijau;
  return styles.pillAbu;
}

function formatUkuran(bytes) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  return `${Math.ceil(bytes / 1024)} KB`;
}

function formatWaktuSingkat(iso) {
  if (!iso) return "-";
  const d = new Date(iso);
  const wib = new Date(d.getTime() + 7 * 60 * 60 * 1000);
  const tgl = String(wib.getUTCDate()).padStart(2, "0");
  const bulan = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const tahun = wib.getUTCFullYear();
  const jam = String(wib.getUTCHours()).padStart(2, "0");
  const menit = String(wib.getUTCMinutes()).padStart(2, "0");
  return `${tgl}/${bulan}/${tahun} ${jam}.${menit} WIB`;
}

function uploadWithProgress(url, formData, onProgress) {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("POST", url);
    xhr.upload.onprogress = (e) => {
      if (e.lengthComputable) onProgress(Math.round((e.loaded / e.total) * 100));
    };
    xhr.onload = () => {
      let data = {};
      try {
        data = JSON.parse(xhr.responseText);
      } catch {
        data = {};
      }
      if (xhr.status >= 200 && xhr.status < 300) resolve(data);
      else reject(new Error(data.error || "Gagal mengunggah file."));
    };
    xhr.onerror = () => reject(new Error("Gagal mengunggah file. Periksa koneksi Anda."));
    xhr.send(formData);
  });
}

export default function WrProkjaClient() {
  const weekOptions = listWeekOptions(WEEK_OPTIONS_COUNT);

  const [weekOffset, setWeekOffset] = useState(0);
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [activeTab, setActiveTab] = useState("daftar");

  const [openRowId, setOpenRowId] = useState(null);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [uploadTarget, setUploadTarget] = useState(null); // { id, nama }
  const [selectedFile, setSelectedFile] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [uploadError, setUploadError] = useState("");
  const [uploadSuccess, setUploadSuccess] = useState("");

  const [riwayat, setRiwayat] = useState(null);
  const [riwayatLoading, setRiwayatLoading] = useState(false);

  const fileInputRef = useRef(null);
  const menuWrapRef = useRef(null);

  const muatData = useCallback(async (offset) => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch(`/api/konsolidasi/wr-prokja?weekOffset=${offset}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memuat data.");
      setData(json);
    } catch (err) {
      setLoadError(err.message || "Gagal memuat data WR Prokja.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muatData(weekOffset);
  }, [weekOffset, muatData]);

  const muatRiwayat = useCallback(async () => {
    setRiwayatLoading(true);
    try {
      const res = await fetch("/api/konsolidasi/wr-prokja?mode=riwayat");
      const json = await res.json();
      if (res.ok) setRiwayat(json);
    } catch {
      // diamkan — tab riwayat cukup tampil kosong kalau gagal, tidak mengganggu tab utama
    } finally {
      setRiwayatLoading(false);
    }
  }, []);

  useEffect(() => {
    if (activeTab === "riwayat" && !riwayat) muatRiwayat();
  }, [activeTab, riwayat, muatRiwayat]);

  useEffect(() => {
    function handleClickOutside(e) {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target)) setOpenMenuId(null);
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  function toggleRow(id) {
    setOpenRowId((prev) => (prev === id ? null : id));
  }

  function bukaModalUnggah(row) {
    setOpenMenuId(null);
    setUploadTarget(row);
    setSelectedFile(null);
    setUploadError("");
    setUploadSuccess("");
    setUploadProgress(0);
  }

  function tutupModal() {
    if (uploading) return;
    setUploadTarget(null);
  }

  function handlePilihFile(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    const isPpt = /\.(ppt|pptx)$/i.test(file.name);
    if (!isPpt) {
      setUploadError("File harus berformat PPT atau PPTX.");
      return;
    }
    setUploadError("");
    setSelectedFile(file);
  }

  async function handleKonfirmasiUnggah() {
    if (!selectedFile || !uploadTarget) return;
    setUploading(true);
    setUploadError("");
    setUploadSuccess("");
    setUploadProgress(0);
    try {
      const formData = new FormData();
      formData.append("file", selectedFile);
      formData.append("programKerjaId", uploadTarget.id);
      formData.append("weekOffset", String(weekOffset));
      await uploadWithProgress("/api/konsolidasi/wr-prokja/upload", formData, setUploadProgress);
      setUploadSuccess("Berkas berhasil diunggah.");
      await muatData(weekOffset);
      setTimeout(() => setUploadTarget(null), 900);
    } catch (err) {
      setUploadError(err.message || "Gagal mengunggah file.");
    } finally {
      setUploading(false);
    }
  }

  const rows = data?.programKerja || [];

  return (
    <div>
      <div className={styles.breadcrumb}>
        <Link href="/dashboard">Home</Link>
        <span>›</span>
        <span>Konsolidasi</span>
        <span>›</span>
        <span className={styles.breadcrumbCurrent}>WR Prokja</span>
      </div>

      <div className={styles.headerBanner}>
        <div className={styles.headerTextWrap}>
          <div className={styles.headerIcon}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#FAFAFA" strokeWidth="2">
              <rect x="3" y="4" width="18" height="17" rx="2" />
              <path d="M3 9h18M8 2v4M16 2v4M8 14h8M8 17.5h5" />
            </svg>
          </div>
          <div>
            <div className={styles.headerTitle}>WR Prokja</div>
            <div className={styles.headerSubtitle}>
              Weekly Report Program Kerja Direktorat Pelaksanaan Anggaran 2026–2027
            </div>
          </div>
        </div>
        <div className={styles.headerIllustration} aria-hidden>
          📋📊
        </div>
      </div>

      {loadError && <div className={styles.errorText}>{loadError}</div>}

      {data && (
        <>
          <div className={styles.summaryGrid}>
            <div className={styles.summaryCard}>
              <div className={`${styles.summaryIcon} ${styles.summaryIconBlue}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="4" width="18" height="17" rx="2" />
                  <path d="M3 9h18M8 2v4M16 2v4" />
                </svg>
              </div>
              <div>
                <div className={styles.summaryLabel}>Periode Laporan</div>
                <select
                  className={styles.weekSelect}
                  value={weekOffset}
                  onChange={(e) => setWeekOffset(Number(e.target.value))}
                >
                  {weekOptions.map((w) => (
                    <option key={w.weekOffset} value={w.weekOffset}>
                      {w.label}
                    </option>
                  ))}
                </select>
                <div className={styles.summaryMeta}>{data.periode.rentangLabel}</div>
              </div>
            </div>

            <div className={styles.summaryCard}>
              <div className={`${styles.summaryIcon} ${styles.summaryIconOrange}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M12 3v12m0 0l-4-4m4 4l4-4" />
                  <path d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
                </svg>
              </div>
              <div>
                <div className={styles.summaryLabel}>Batas Unggah PIC</div>
                <div className={styles.summaryValue}>{data.periode.fridayLabel}</div>
                <div className={styles.summaryMeta}>Pukul 23.59 WIB</div>
              </div>
            </div>

            <div className={styles.summaryCard}>
              <div className={`${styles.summaryIcon} ${styles.summaryIconYellow}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <rect x="3" y="3" width="7" height="7" rx="1.5" />
                  <rect x="14" y="3" width="7" height="7" rx="1.5" />
                  <rect x="3" y="14" width="7" height="7" rx="1.5" />
                  <rect x="14" y="14" width="7" height="7" rx="1.5" />
                </svg>
              </div>
              <div>
                <div className={styles.summaryLabel}>Batas Konsolidasi Seksi KPA-I (KKPA)</div>
                <div className={styles.summaryValue}>{formatWaktuWib(new Date(data.periode.deadlineKonsolidasiAt)).replace(", Pukul", "")}</div>
                <div className={styles.summaryMeta}>Pukul 17.00 WIB</div>
              </div>
            </div>

            <div className={styles.summaryCard}>
              <div className={`${styles.summaryIcon} ${styles.summaryIconGreen}`}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M9 12l2 2 4-4" />
                  <circle cx="12" cy="12" r="9" />
                </svg>
              </div>
              <div>
                <div className={styles.summaryLabel}>Status Konsolidasi</div>
                <span className={`${styles.statusPill} ${statusKonsolidasiPillClass(data.statusKonsolidasi)}`}>
                  {data.statusKonsolidasi}
                </span>
              </div>
            </div>
          </div>

          <div className={styles.tabsRow}>
            <div className={styles.tabButtons}>
              <button
                type="button"
                className={`${styles.tabButton} ${activeTab === "daftar" ? styles.tabButtonActive : ""}`}
                onClick={() => setActiveTab("daftar")}
              >
                Daftar Program Kerja ({rows.length})
              </button>
              <button
                type="button"
                className={`${styles.tabButton} ${activeTab === "riwayat" ? styles.tabButtonActive : ""}`}
                onClick={() => setActiveTab("riwayat")}
              >
                Riwayat Pekan
              </button>
            </div>
            {data.sayaKonsolidator && (
              <Link
                href={`/dashboard/konsolidasi/wr-prokja/konsolidator?weekOffset=${weekOffset}`}
                className={styles.btnPrimary}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <path d="M3 17l5-5 4 4 8-8" />
                </svg>
                Lihat Konsolidasi
              </Link>
            )}
          </div>

          {activeTab === "daftar" && (
            <div className={styles.tableCard}>
              <table className={styles.table}>
                <thead>
                  <tr>
                    <th>No.</th>
                    <th>Program Kerja</th>
                    <th>PIC</th>
                    <th>Status Unggah</th>
                    <th>Terakhir Diunggah</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row, idx) => {
                    const huruf = String.fromCharCode(97 + idx);
                    const open = openRowId === row.id;
                    const versiLalu = (row.riwayatVersi || []).slice(0, -1).reverse();
                    return (
                      <Fragment key={row.id}>
                        <tr>
                          <td>{huruf}.</td>
                          <td>
                            <div className={styles.actionGroup}>
                              <button type="button" className={styles.chevronBtn} onClick={() => toggleRow(row.id)} aria-label="Lihat definisi">
                                <ChevronIcon open={open} />
                              </button>
                              <span className={styles.namaProgram}>{row.nama}</span>
                            </div>
                          </td>
                          <td>{row.pic}</td>
                          <td>
                            <span className={`${styles.statusPill} ${statusPillClass(row.statusUnggah)}`}>{row.statusUnggah}</span>
                          </td>
                          <td>{formatWaktuSingkat(row.waktuUnggahIso)}</td>
                          <td>
                            <div className={styles.actionGroup}>
                              {row.namaFile ? (
                                <a className={styles.btnOutline} href={row.link} target="_blank" rel="noreferrer">
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M1 12s4-7 11-7 11 7 11 7-4 7-11 7-11-7-11-7z" />
                                    <circle cx="12" cy="12" r="3" />
                                  </svg>
                                  Lihat
                                </a>
                              ) : row.bolehUnggah ? (
                                <button type="button" className={styles.btnPrimary} onClick={() => bukaModalUnggah(row)}>
                                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                    <path d="M12 16V4m0 0L7 9m5-5l5 5" />
                                    <path d="M4 17v2a2 2 0 002 2h12a2 2 0 002-2v-2" />
                                  </svg>
                                  Unggah
                                </button>
                              ) : (
                                <span className={styles.defEmpty}>Bukan wewenang Anda</span>
                              )}

                              {row.bolehUnggah && (
                                <div className={styles.menuWrap} ref={openMenuId === row.id ? menuWrapRef : null}>
                                  <button
                                    type="button"
                                    className={styles.menuDots}
                                    onClick={() => setOpenMenuId((prev) => (prev === row.id ? null : row.id))}
                                    aria-label="Opsi lain"
                                  >
                                    <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor">
                                      <circle cx="12" cy="5" r="1.6" />
                                      <circle cx="12" cy="12" r="1.6" />
                                      <circle cx="12" cy="19" r="1.6" />
                                    </svg>
                                  </button>
                                  {openMenuId === row.id && (
                                    <div className={styles.menuDropdown}>
                                      <button type="button" className={styles.menuDropdownItem} onClick={() => bukaModalUnggah(row)}>
                                        {row.namaFile ? "Unggah Ulang / Revisi" : "Unggah"}
                                      </button>
                                      {row.namaFile && (
                                        <button
                                          type="button"
                                          className={styles.menuDropdownItem}
                                          onClick={() => {
                                            setOpenMenuId(null);
                                            setOpenRowId(row.id);
                                          }}
                                        >
                                          Lihat Riwayat Versi
                                        </button>
                                      )}
                                    </div>
                                  )}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                        {open && (
                          <tr className={styles.defRow}>
                            <td colSpan={6}>
                              <div className={styles.defTitle}>Definisi / Penjelasan Program Kerja</div>
                              {row.definisi ? (
                                <div className={styles.defText}>{row.definisi}</div>
                              ) : (
                                <div className={styles.defEmpty}>Definisi atau penjelasan program kerja belum tersedia.</div>
                              )}

                              {row.catatanKonsolidator && (
                                <div style={{ marginTop: 12 }}>
                                  <div className={styles.defTitle}>Catatan Konsolidator</div>
                                  <div className={styles.defText}>{row.catatanKonsolidator}</div>
                                </div>
                              )}

                              {versiLalu.length > 0 && (
                                <div className={styles.versiList}>
                                  <div className={styles.defTitle}>Riwayat Versi File</div>
                                  {versiLalu.map((v, i) => (
                                    <div className={styles.versiItem} key={i}>
                                      <a href={v.link} target="_blank" rel="noreferrer" className={styles.linkBtn}>
                                        {v.namaFile}
                                      </a>
                                      <span>
                                        {v.nama} · {formatWaktuSingkat(v.waktuIso)}
                                      </span>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    );
                  })}
                  {rows.length === 0 && !loading && (
                    <tr>
                      <td colSpan={6} className={styles.emptyState}>
                        Belum ada program kerja pada pekan ini.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          {activeTab === "riwayat" && (
            <div className={styles.tableCard}>
              <table className={`${styles.table} ${styles.riwayatTable}`}>
                <thead>
                  <tr>
                    <th>Pekan</th>
                    <th>Rentang Tanggal</th>
                    <th>Dokumen Diunggah</th>
                    <th>Status Konsolidasi</th>
                    <th>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {(riwayat?.riwayat || []).map((w) => (
                    <tr key={w.tabId}>
                      <td>{w.label}</td>
                      <td>{w.rentangLabel}</td>
                      <td>
                        {w.totalSudahUnggah} / {w.totalProgramKerja}
                      </td>
                      <td>
                        <span className={`${styles.statusPill} ${statusKonsolidasiPillClass(w.statusKonsolidasi)}`}>
                          {w.statusKonsolidasi}
                        </span>
                      </td>
                      <td>
                        <div className={styles.actionGroup}>
                          <button
                            type="button"
                            className={styles.btnOutline}
                            onClick={() => {
                              setWeekOffset(w.weekOffset);
                              setActiveTab("daftar");
                            }}
                          >
                            Lihat Detail
                          </button>
                          {riwayat?.sayaKonsolidator && w.totalSudahUnggah > 0 && (
                            <a
                              className={styles.btnOutline}
                              href={`/api/konsolidasi/wr-prokja/download-all?weekOffset=${w.weekOffset}`}
                            >
                              Download
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                  {riwayatLoading && (
                    <tr>
                      <td colSpan={5} className={styles.emptyState}>
                        Memuat riwayat pekan...
                      </td>
                    </tr>
                  )}
                  {!riwayatLoading && (!riwayat?.riwayat || riwayat.riwayat.length === 0) && (
                    <tr>
                      <td colSpan={5} className={styles.emptyState}>
                        Belum ada riwayat pekan.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          )}

          <div className={styles.footerNote}>
            <ul className={styles.footerNoteList}>
              <li>
                Setiap PIC mengunggah laporan perkembangan Program Kerja (PPT) paling lambat <strong>Jumat pekan berjalan</strong> (pukul 23.59 WIB).
              </li>
              <li>
                Konsolidasi WR Prokja oleh Seksi KPA-I (Subdit KKPA) diselesaikan paling lambat <strong>Senin pekan berikutnya</strong> (pukul 17.00 WIB).
              </li>
            </ul>
          </div>
        </>
      )}

      {uploadTarget && (
        <div className={styles.modalOverlay} onClick={tutupModal}>
          <div className={styles.modalCard} onClick={(e) => e.stopPropagation()}>
            <button type="button" className={styles.modalClose} onClick={tutupModal} aria-label="Tutup" disabled={uploading}>
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5">
                <path d="M18 6L6 18M6 6l12 12" />
              </svg>
            </button>
            <div className={styles.modalTitle}>Unggah Laporan Program Kerja</div>
            <div className={styles.modalSub}>{uploadTarget.nama}</div>

            {!selectedFile ? (
              <div className={styles.fileDrop} onClick={() => fileInputRef.current?.click()}>
                Klik untuk memilih file PPT / PPTX
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".ppt,.pptx,application/vnd.ms-powerpoint,application/vnd.openxmlformats-officedocument.presentationml.presentation"
                  style={{ display: "none" }}
                  onChange={handlePilihFile}
                />
              </div>
            ) : (
              <div className={styles.filePreview}>
                <span>
                  {selectedFile.name} · {formatUkuran(selectedFile.size)}
                </span>
                {!uploading && (
                  <button type="button" className={styles.linkBtn} onClick={() => setSelectedFile(null)}>
                    Ganti
                  </button>
                )}
              </div>
            )}

            {uploading && (
              <div className={styles.progressTrack}>
                <div className={styles.progressFill} style={{ width: `${uploadProgress}%` }} />
              </div>
            )}

            {uploadError && <div className={styles.errorText}>{uploadError}</div>}
            {uploadSuccess && <div className={styles.successText}>{uploadSuccess}</div>}

            <div className={styles.modalActions}>
              <button type="button" className={styles.btnOutline} onClick={tutupModal} disabled={uploading}>
                Batal
              </button>
              <button
                type="button"
                className={styles.btnPrimary}
                onClick={handleKonfirmasiUnggah}
                disabled={!selectedFile || uploading}
              >
                {uploading ? `Mengunggah... ${uploadProgress}%` : "Unggah"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
