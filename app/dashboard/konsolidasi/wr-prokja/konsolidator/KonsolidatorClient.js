"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import styles from "../wrProkja.module.css";

function statusPillClass(status) {
  if (status === "Sudah Diunggah") return styles.pillHijau;
  if (status === "Terlambat") return styles.pillMerah;
  return styles.pillKuning;
}

function statusKonsolidasiPillClass(status) {
  if (status === "Selesai" || status === "Dalam Proses") return styles.pillHijau;
  return styles.pillAbu;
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

function KonsolidatorInner() {
  const searchParams = useSearchParams();
  const weekOffset = Number(searchParams.get("weekOffset") || 0);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [catatanDraft, setCatatanDraft] = useState({});
  const [savingCatatanId, setSavingCatatanId] = useState(null);
  const [catatanUmumDraft, setCatatanUmumDraft] = useState("");
  const [savingUmum, setSavingUmum] = useState(false);
  const [markingDone, setMarkingDone] = useState(false);
  const [actionMsg, setActionMsg] = useState("");
  const [uploadingGabungan, setUploadingGabungan] = useState(false);
  const gabunganInputRef = useRef(null);

  const muat = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const res = await fetch(`/api/konsolidasi/wr-prokja?weekOffset=${weekOffset}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memuat data.");
      if (!json.sayaKonsolidator) throw new Error("Anda tidak memiliki akses ke halaman Konsolidator.");
      setData(json);
      setCatatanUmumDraft(json.catatanUmum || "");
    } catch (err) {
      setError(err.message || "Gagal memuat data.");
    } finally {
      setLoading(false);
    }
  }, [weekOffset]);

  useEffect(() => {
    muat();
  }, [muat]);

  async function simpanCatatanBaris(programKerjaId) {
    setSavingCatatanId(programKerjaId);
    try {
      await fetch("/api/konsolidasi/wr-prokja/catatan", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ programKerjaId, weekOffset, catatan: catatanDraft[programKerjaId] ?? "" }),
      });
      await muat();
    } finally {
      setSavingCatatanId(null);
    }
  }

  async function simpanCatatanUmum() {
    setSavingUmum(true);
    try {
      await fetch("/api/konsolidasi/wr-prokja/selesai", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ weekOffset, aksi: "catatan-umum", catatanUmum: catatanUmumDraft }),
      });
      setActionMsg("Catatan umum tersimpan.");
    } finally {
      setSavingUmum(false);
    }
  }

  async function tandaiSelesai() {
    if (!window.confirm("Tandai konsolidasi WR Prokja pekan ini sebagai Selesai?")) return;
    setMarkingDone(true);
    try {
      const res = await fetch("/api/konsolidasi/wr-prokja/selesai", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ weekOffset, aksi: "selesai", catatanUmum: catatanUmumDraft }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error);
      setActionMsg("Konsolidasi pekan ini ditandai Selesai.");
      await muat();
    } catch (err) {
      setActionMsg(err.message || "Gagal menandai selesai.");
    } finally {
      setMarkingDone(false);
    }
  }

  async function handleUploadGabungan(e) {
    const f = e.target.files?.[0];
    if (!f) return;
    setUploadingGabungan(true);
    setActionMsg("");
    try {
      const fd = new FormData();
      fd.append("file", f);
      fd.append("weekOffset", String(weekOffset));
      const res = await fetch("/api/konsolidasi/wr-prokja/weekly-report", { method: "POST", body: fd });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal mengunggah Weekly Report gabungan.");
      setActionMsg("Weekly Report gabungan berhasil diunggah.");
      await muat();
    } catch (err) {
      setActionMsg(err.message || "Gagal mengunggah Weekly Report gabungan.");
    } finally {
      setUploadingGabungan(false);
      e.target.value = "";
    }
  }

  if (loading) return <div className={styles.emptyState}>Memuat halaman Konsolidator...</div>;
  if (error) return <div className={styles.errorText}>{error}</div>;
  if (!data) return null;

  const rows = data.programKerja || [];

  return (
    <div>
      <div className={styles.breadcrumb}>
        <Link href="/dashboard">Home</Link>
        <span>›</span>
        <Link href="/dashboard/konsolidasi/wr-prokja">WR Prokja</Link>
        <span>›</span>
        <span className={styles.breadcrumbCurrent}>Konsolidator</span>
      </div>

      <div className={styles.textBanner}>
        <div className={styles.textBannerTextWrap}>
          <div className={styles.textBannerIcon}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="#FAFAFA" strokeWidth="2">
              <path d="M3 17l5-5 4 4 8-8" />
            </svg>
          </div>
          <div>
            <div className={styles.textBannerTitle}>Konsolidasi WR Prokja</div>
            <div className={styles.textBannerSubtitle}>{data.periode.label} · {data.periode.rentangLabel}</div>
          </div>
        </div>
      </div>

      <div className={styles.summaryGrid}>
        <div className={styles.summaryCard}>
          <div>
            <div className={styles.summaryLabel}>Progres Pengumpulan</div>
            <div className={styles.summaryValue}>
              {data.totalSudahUnggah} / {data.totalProgramKerja} program kerja
            </div>
          </div>
        </div>
        <div className={styles.summaryCard}>
          <div>
            <div className={styles.summaryLabel}>Status Konsolidasi</div>
            <span className={`${styles.statusPill} ${statusKonsolidasiPillClass(data.statusKonsolidasi)}`}>
              {data.statusKonsolidasi}
            </span>
          </div>
        </div>
        {data.konsolidasiSelesai && (
          <div className={styles.summaryCard}>
            <div>
              <div className={styles.summaryLabel}>Diselesaikan Oleh</div>
              <div className={styles.summaryValue}>{data.diselesaikanOlehNama}</div>
              <div className={styles.summaryMeta}>{formatWaktuSingkat(data.waktuSelesaiIso)}</div>
            </div>
          </div>
        )}
      </div>

      <div
        className={styles.tableCard}
        style={{ padding: 18, marginBottom: 20, display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, flexWrap: "wrap" }}
      >
        <div>
          <div className={styles.defTitle}>Weekly Report Gabungan (PPT Konsolidasi)</div>
          {data.weeklyReportGabungan?.namaFile ? (
            <div style={{ fontSize: 13, color: "var(--navy)" }}>
              <a className={styles.linkBtn} href={data.weeklyReportGabungan.link} target="_blank" rel="noreferrer">
                {data.weeklyReportGabungan.namaFile}
              </a>
              <span className={styles.summaryMeta} style={{ marginLeft: 8 }}>
                diunggah {data.weeklyReportGabungan.diunggahOlehNama} · {formatWaktuSingkat(data.weeklyReportGabungan.waktuUnggahIso)}
              </span>
            </div>
          ) : (
            <div className={styles.defEmpty}>Belum ada file gabungan diunggah untuk pekan ini.</div>
          )}
        </div>
        <div>
          <input
            ref={gabunganInputRef}
            type="file"
            accept=".ppt,.pptx"
            style={{ display: "none" }}
            onChange={handleUploadGabungan}
          />
          <button
            type="button"
            className={styles.btnOutline}
            onClick={() => gabunganInputRef.current?.click()}
            disabled={uploadingGabungan}
          >
            {uploadingGabungan ? "Mengunggah..." : data.weeklyReportGabungan?.namaFile ? "Ganti File" : "Unggah File Gabungan"}
          </button>
        </div>
      </div>

      <div className={styles.tabsRow}>
        <div />
        <div className={styles.actionGroup}>
          {data.totalSudahUnggah > 0 && (
            <a className={styles.btnOutline} href={`/api/konsolidasi/wr-prokja/download-all?weekOffset=${weekOffset}`}>
              Download All (ZIP)
            </a>
          )}
          <button type="button" className={styles.btnPrimary} onClick={tandaiSelesai} disabled={markingDone || data.konsolidasiSelesai}>
            {data.konsolidasiSelesai ? "Sudah Selesai" : markingDone ? "Menyimpan..." : "Tandai Konsolidasi Selesai"}
          </button>
        </div>
      </div>

      <div className={styles.tableCard}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th>Program Kerja</th>
              <th>PIC</th>
              <th>Status</th>
              <th>File</th>
              <th>Catatan Perbaikan</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <td>{row.nama}</td>
                <td>{row.pic}</td>
                <td>
                  <span className={`${styles.statusPill} ${statusPillClass(row.statusUnggah)}`}>{row.statusUnggah}</span>
                </td>
                <td>
                  {row.link ? (
                    <a className={styles.linkBtn} href={row.link} target="_blank" rel="noreferrer">
                      {row.namaFile}
                    </a>
                  ) : (
                    <span className={styles.defEmpty}>-</span>
                  )}
                </td>
                <td>
                  <textarea
                    rows={2}
                    style={{ width: "100%", fontFamily: "inherit", fontSize: 12.5, borderRadius: 8, border: "1px solid var(--border)", padding: 6 }}
                    placeholder="Catatan perbaikan untuk PIC..."
                    value={catatanDraft[row.id] ?? row.catatanKonsolidator ?? ""}
                    onChange={(e) => setCatatanDraft((prev) => ({ ...prev, [row.id]: e.target.value }))}
                  />
                  <button
                    type="button"
                    className={styles.linkBtn}
                    onClick={() => simpanCatatanBaris(row.id)}
                    disabled={savingCatatanId === row.id}
                  >
                    {savingCatatanId === row.id ? "Menyimpan..." : "Simpan catatan"}
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className={styles.footerNote} style={{ flexDirection: "column", alignItems: "stretch" }}>
        <div className={styles.defTitle}>Catatan Umum Konsolidator</div>
        <textarea
          rows={3}
          style={{ width: "100%", fontFamily: "inherit", fontSize: 13, borderRadius: 10, border: "1px solid var(--border)", padding: 10, marginTop: 6 }}
          value={catatanUmumDraft}
          onChange={(e) => setCatatanUmumDraft(e.target.value)}
        />
        <div style={{ marginTop: 10 }}>
          <button type="button" className={styles.btnOutline} onClick={simpanCatatanUmum} disabled={savingUmum}>
            {savingUmum ? "Menyimpan..." : "Simpan Catatan Umum"}
          </button>
          {actionMsg && <span className={styles.successText} style={{ marginLeft: 12 }}>{actionMsg}</span>}
        </div>
      </div>
    </div>
  );
}

export default function KonsolidatorClient() {
  return (
    <Suspense fallback={<div className={styles.emptyState}>Memuat...</div>}>
      <KonsolidatorInner />
    </Suspense>
  );
}
