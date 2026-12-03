"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import styles from "./tukinGajiWeb.module.css";

const ROWS_PER_PAGE = 5;
const MAX_TEKS = 2000;

// Warna kategorikal 4 segmen donut — divalidasi dengan skill dataviz
// (scripts/validate_palette.js, mode light): ALL CHECKS PASS (lightness
// band, chroma floor, pemisahan CVD Deuteranopia/Protanopia/Tritanopia,
// normal-vision floor). Dipakai HANYA lewat titik legenda & arc donut —
// label & angka tetap pakai warna teks biasa, bukan warna seri ini.
const CATEGORY_COLORS = ["#125DD8", "#EC9A3C", "#0E9F6E", "#7C5CFC"];

function formatAngka(n) {
  return new Intl.NumberFormat("id-ID").format(n || 0);
}

function buildDonutArcs(counts, colors, radius) {
  const total = counts.reduce((a, b) => a + b, 0);
  const circumference = 2 * Math.PI * radius;
  if (total === 0) {
    return [{ color: "#EEF2F7", dasharray: `${circumference} ${circumference}`, dashoffset: 0 }];
  }
  let offsetAcc = 0;
  return counts.map((count, i) => {
    const length = (count / total) * circumference;
    const arc = { color: colors[i], dasharray: `${length} ${circumference - length}`, dashoffset: -offsetAcc };
    offsetAcc += length;
    return arc;
  });
}

function DonutSvg({ counts, size = 56, strokeWidth = 8 }) {
  const radius = (size - strokeWidth) / 2;
  const arcs = buildDonutArcs(counts, CATEGORY_COLORS, radius);
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)", flexShrink: 0 }}>
      {arcs.map((arc, i) => (
        <circle
          key={i}
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={arc.color}
          strokeWidth={strokeWidth}
          strokeDasharray={arc.dasharray}
          strokeDashoffset={arc.dashoffset}
        />
      ))}
    </svg>
  );
}

function ProgressRing({ percent, size = 56, strokeWidth = 7 }) {
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const filled = (Math.max(0, Math.min(100, percent)) / 100) * circumference;
  return (
    <div className={styles.progressRingWrap} style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} style={{ transform: "rotate(-90deg)" }}>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="#EEF2F7" strokeWidth={strokeWidth} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#073F97"
          strokeWidth={strokeWidth}
          strokeDasharray={`${filled} ${circumference - filled}`}
          strokeLinecap="round"
        />
      </svg>
      <div className={styles.progressRingPercent}>{percent}%</div>
    </div>
  );
}

function TrenChart({ series, bulanOptions, provisionalIndex }) {
  const width = 760;
  const height = 210;
  const padLeft = 34;
  const padRight = 34;
  // padTop diberi ruang ekstra karena label nominal sekarang ditaruh DI ATAS
  // tiap titik bulan (bukan lagi di bawah sumbu bulan) — permintaan pengguna
  // 3 Desember 2026, supaya angka langsung menempel ke titik datanya.
  const padTop = 30;
  const padBottom = 26;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;
  const n = series.length;
  const maxVal = Math.max(1, ...series) * 1.1;

  const x = (i) => padLeft + (i * plotW) / (n - 1);
  const y = (v) => padTop + (1 - v / maxVal) * plotH;

  const solidPoints = series.slice(0, provisionalIndex + 1).map((v, i) => `${x(i)},${y(v)}`).join(" ");
  const dashedPoints = series
    .slice(provisionalIndex, provisionalIndex + 2)
    .map((v, i) => `${x(provisionalIndex + i)},${y(v)}`)
    .join(" ");

  const labelH = 14;

  return (
    <svg className={styles.chartSvg} viewBox={`0 0 ${width} ${height}`} preserveAspectRatio="none">
      {/* area tersorot untuk bulan provisional */}
      <rect
        x={x(provisionalIndex)}
        y={padTop}
        width={Math.max(0, x(provisionalIndex + 1) - x(provisionalIndex))}
        height={plotH}
        fill="#FEF3D7"
        opacity="0.5"
      />
      <line x1={padLeft} y1={padTop + plotH} x2={width - padRight} y2={padTop + plotH} stroke="var(--border)" strokeWidth="1" />
      <polyline points={solidPoints} fill="none" stroke="#125DD8" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      {dashedPoints && (
        <polyline points={dashedPoints} fill="none" stroke="#92650B" strokeWidth="2.5" strokeDasharray="6 5" strokeLinecap="round" />
      )}
      {series.map((v, i) => (
        <circle
          key={i}
          className={styles.chartPoint}
          cx={x(i)}
          cy={y(v)}
          r={4}
          fill={i >= provisionalIndex ? "#92650B" : "#125DD8"}
          stroke="#fff"
          strokeWidth="1.5"
        >
          <title>
            {bulanOptions[i]?.label}: {formatAngka(v)} ASN{i >= provisionalIndex ? " (data sementara)" : ""}
          </title>
        </circle>
      ))}
      {bulanOptions.map((b, i) => (
        <text
          key={i}
          x={x(i)}
          y={height - 8}
          textAnchor="middle"
          className={i === provisionalIndex ? styles.chartAxisLabelProvisional : styles.chartAxisLabel}
        >
          {b.label.split(" ")[0].slice(0, 3)}
          {i === provisionalIndex ? "*" : ""}
        </text>
      ))}
      {/* label nominal — kotak biru cerah di atas tiap titik, dirender
          setelah lingkaran titik supaya tampil di depannya */}
      {series.map((v, i) => {
        const label = formatAngka(v);
        const labelW = Math.max(26, label.length * 5 + 10);
        const cx = x(i);
        const labelY = Math.max(1, y(v) - 11 - labelH);
        return (
          <g key={`v-${i}`}>
            <rect x={cx - labelW / 2} y={labelY} width={labelW} height={labelH} rx={5} fill="#CFE4FF" />
            <text x={cx} y={labelY + labelH - 4} textAnchor="middle" className={styles.chartValueLabel}>
              {label}
            </text>
          </g>
        );
      })}
    </svg>
  );
}

function KLCombobox({ rows, value, onChange }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const wrapRef = useRef(null);

  const selectedRow = useMemo(() => rows.find((r) => r.kodeKL === value) || null, [rows, value]);
  const displayValue = open ? query : selectedRow ? `${selectedRow.kodeKL} — ${selectedRow.namaKL}` : "Seluruh K/L (Total)";

  useEffect(() => {
    function tutupKalauDiLuar(e) {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false);
        setQuery("");
      }
    }
    document.addEventListener("mousedown", tutupKalauDiLuar);
    return () => document.removeEventListener("mousedown", tutupKalauDiLuar);
  }, []);

  const q = query.trim().toLowerCase();
  const filteredRows = q ? rows.filter((r) => r.namaKL.toLowerCase().includes(q) || r.kodeKL.toLowerCase().includes(q)) : rows;

  function pilih(kodeKL) {
    onChange(kodeKL);
    setOpen(false);
    setQuery("");
  }

  return (
    <div className={styles.chartFilterCombo} ref={wrapRef}>
      <input
        className={styles.chartFilterInput}
        value={displayValue}
        placeholder="Cari K/L (nama atau kode)..."
        onFocus={() => {
          setOpen(true);
          setQuery("");
        }}
        onChange={(e) => {
          setOpen(true);
          setQuery(e.target.value);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
            setQuery("");
          }
        }}
      />
      {open && (
        <div className={styles.chartFilterDropdown}>
          <div
            className={`${styles.chartFilterOption} ${!value ? styles.chartFilterOptionActive : ""}`}
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => pilih("")}
          >
            Seluruh K/L (Total)
          </div>
          {filteredRows.map((r) => (
            <div
              key={r.kodeKL}
              className={`${styles.chartFilterOption} ${r.kodeKL === value ? styles.chartFilterOptionActive : ""}`}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => pilih(r.kodeKL)}
            >
              {r.kodeKL} — {r.namaKL}
            </div>
          ))}
          {filteredRows.length === 0 && <div className={styles.chartFilterEmpty}>Tidak ditemukan.</div>}
        </div>
      )}
    </div>
  );
}

function buildPageList(current, total) {
  if (total <= 1) return [1];
  const delta = 1;
  const range = [];
  for (let i = Math.max(2, current - delta); i <= Math.min(total - 1, current + delta); i += 1) range.push(i);
  const list = [1];
  if (range[0] > 2) list.push("...");
  list.push(...range);
  if (range[range.length - 1] < total - 1) list.push("...");
  if (total > 1) list.push(total);
  return list;
}

function emptyDraft() {
  return { catatanImplementasi: "", kategoriPermasalahan: "", pendetilanIsu: "", analisisOptimalisasi: "", levelPengukuran: "" };
}

export default function TukinGajiWebClient() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  const [subdit, setSubdit] = useState("");
  const [seksi, setSeksi] = useState("");
  const [cari, setCari] = useState("");
  const [page, setPage] = useState(1);
  const [trenKodeKL, setTrenKodeKL] = useState("");

  const [selectedKodeKL, setSelectedKodeKL] = useState(null);
  const [draft, setDraft] = useState(emptyDraft());
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [saveSuccess, setSaveSuccess] = useState("");

  const muatData = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    try {
      const res = await fetch("/api/perencanaan-strategi/tukin-gajiweb");
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memuat data.");
      setData(json);
      setSelectedKodeKL((prev) => prev || (json.rows[0] ? json.rows[0].kodeKL : null));
    } catch (err) {
      setLoadError(err.message || "Gagal memuat data Tukin GajiWeb.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    muatData();
  }, [muatData]);

  const selectedRow = useMemo(() => {
    if (!data || !selectedKodeKL) return null;
    return data.rows.find((r) => r.kodeKL === selectedKodeKL) || null;
  }, [data, selectedKodeKL]);

  useEffect(() => {
    if (selectedRow) {
      setDraft({
        catatanImplementasi: selectedRow.assessment.catatanImplementasi || "",
        kategoriPermasalahan: selectedRow.assessment.kategoriPermasalahan || "",
        pendetilanIsu: selectedRow.assessment.pendetilanIsu || "",
        analisisOptimalisasi: selectedRow.assessment.analisisOptimalisasi || "",
        levelPengukuran: selectedRow.assessment.levelPengukuran || "",
      });
    } else {
      setDraft(emptyDraft());
    }
    setSaveError("");
    setSaveSuccess("");
  }, [selectedRow?.kodeKL]); // eslint-disable-line react-hooks/exhaustive-deps

  const seksiOptionsUntukSubdit = useMemo(() => {
    if (!data) return [];
    if (!subdit) return data.seksiOptions;
    const set = new Set(data.rows.filter((r) => r.subditUIC === subdit).map((r) => r.seksiUIC).filter(Boolean));
    return Array.from(set).sort();
  }, [data, subdit]);

  const filteredRows = useMemo(() => {
    if (!data) return [];
    const q = cari.trim().toLowerCase();
    return data.rows.filter((r) => {
      if (subdit && r.subditUIC !== subdit) return false;
      if (seksi && r.seksiUIC !== seksi) return false;
      if (q && !(r.namaKL.toLowerCase().includes(q) || r.kodeKL.toLowerCase().includes(q))) return false;
      return true;
    });
  }, [data, subdit, seksi, cari]);

  const totalPages = Math.max(1, Math.ceil(filteredRows.length / ROWS_PER_PAGE));
  const pageClamped = Math.min(page, totalPages);
  const pagedRows = filteredRows.slice((pageClamped - 1) * ROWS_PER_PAGE, pageClamped * ROWS_PER_PAGE);

  const ubahFilter = (setter) => (value) => {
    setter(value);
    setPage(1);
  };

  const filledCount = data ? data.rows.filter((r) => r.sudahDiisi).length : 0;
  const totalKL = data ? data.rows.length : 0;
  const progressPercent = totalKL > 0 ? Math.round((filledCount / totalKL) * 100) : 0;

  const kategoriCounts = useMemo(() => {
    if (!data) return [];
    return data.kategoriOptions.map(
      (opt) => data.rows.filter((r) => r.sudahDiisi && r.assessment.kategoriPermasalahan === opt.value).length
    );
  }, [data]);

  const levelCounts = useMemo(() => {
    if (!data) return [];
    return data.levelOptions.map(
      (opt) => data.rows.filter((r) => r.sudahDiisi && r.assessment.levelPengukuran === opt.value).length
    );
  }, [data]);

  // Kartu "Progres per Subdit" — realisasi (K/L yang assessment-nya sudah
  // diisi) dari total K/L binaan tiap Subdit UIC, sesuai permintaan
  // pengguna 3 Desember 2026 (menggantikan kartu "ASN via Gaji Web").
  // data.subditOptions sudah berupa daftar Subdit UIC yang benar-benar ada
  // di data (lib/tukinGajiWebMaster.js) — bukan daftar yang diasumsikan.
  const subditProgress = useMemo(() => {
    if (!data) return [];
    return data.subditOptions.map((s) => {
      const rowsSubdit = data.rows.filter((r) => r.subditUIC === s);
      const terisi = rowsSubdit.filter((r) => r.sudahDiisi).length;
      return { subdit: s, terisi, total: rowsSubdit.length };
    });
  }, [data]);

  // Kolom tabel "ASN via Gaji Web" memakai bulan acuan TETAP (bulanDefaultIndex,
  // lihat app/api/.../route.js — November 2026 karena Desember masih berjalan)
  // — TIDAK terikat pilihan apa pun di tabel. Fitur "Isi Assessment" sendiri
  // memang sudah tidak pernah bergantung pada bulan (lihat
  // lib/tukinGajiWebAkses.js, lib/tukinGajiWebAssessment.js — hanya
  // dicocokkan ke Subdit UIC); filter periode dipindah seluruhnya ke
  // pemilih K/L pada grafik tren di bawah, sesuai masukan pengguna
  // 3 Desember 2026.
  const labelBulanTerpilih = data ? data.bulanOptions[data.bulanDefaultIndex]?.label : "";

  const trenRow = useMemo(() => {
    if (!data || !trenKodeKL) return null;
    return data.rows.find((r) => r.kodeKL === trenKodeKL) || null;
  }, [data, trenKodeKL]);
  const trenSeries = trenRow ? trenRow.asnPerBulan : data ? data.totalAsnPerBulan : [];
  const trenJudul = trenRow ? `${trenRow.kodeKL} — ${trenRow.namaKL}` : "Seluruh K/L (Total)";

  const kategoriHint = useMemo(() => {
    if (!data) return null;
    return data.kategoriOptions.find((k) => k.value === draft.kategoriPermasalahan) || null;
  }, [data, draft.kategoriPermasalahan]);

  const readOnly = selectedRow ? !selectedRow.bolehIsi : false;

  function handlePilihBaris(kodeKL) {
    setSelectedKodeKL(kodeKL);
  }

  function handleReset() {
    if (!selectedRow) return;
    setDraft({
      catatanImplementasi: selectedRow.assessment.catatanImplementasi || "",
      kategoriPermasalahan: selectedRow.assessment.kategoriPermasalahan || "",
      pendetilanIsu: selectedRow.assessment.pendetilanIsu || "",
      analisisOptimalisasi: selectedRow.assessment.analisisOptimalisasi || "",
      levelPengukuran: selectedRow.assessment.levelPengukuran || "",
    });
    setSaveError("");
    setSaveSuccess("");
  }

  async function handleSimpan() {
    if (!selectedRow || readOnly) return;
    setSaving(true);
    setSaveError("");
    setSaveSuccess("");
    try {
      const res = await fetch("/api/perencanaan-strategi/tukin-gajiweb/assessment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ kodeKL: selectedRow.kodeKL, ...draft }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menyimpan assessment.");

      setData((prev) => {
        if (!prev) return prev;
        return {
          ...prev,
          rows: prev.rows.map((r) =>
            r.kodeKL === selectedRow.kodeKL ? { ...r, assessment: json.assessment, sudahDiisi: true } : r
          ),
        };
      });
      setSaveSuccess("Assessment berhasil disimpan.");
    } catch (err) {
      setSaveError(err.message || "Gagal menyimpan assessment.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <div className={styles.breadcrumb}>
        <Link href="/dashboard">Home</Link>
        <span>›</span>
        <span>Perencanaan Strategi</span>
        <span>›</span>
        <span className={styles.breadcrumbCurrent}>Tukin GajiWeb</span>
      </div>

      <div className={styles.textBanner}>
        <div className={styles.textBannerTextWrap}>
          <div className={styles.textBannerIcon}>
            <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
              <ellipse cx="12" cy="6" rx="7" ry="3" />
              <path d="M5 6v5c0 1.7 3.1 3 7 3s7-1.3 7-3V6" />
              <path d="M5 11v5c0 1.7 3.1 3 7 3s7-1.3 7-3v-5" />
            </svg>
          </div>
          <div>
            <div className={styles.textBannerTitle}>Tukin GajiWeb</div>
            <div className={styles.textBannerSubtitle}>
              Assessment Penggunaan Tukin melalui Gaji Web oleh K/L — Tahun 2026 dan Potensi Optimalisasi 2027
            </div>
          </div>
        </div>
      </div>

      {loadError && <div className={styles.errorText}>{loadError}</div>}
      {loading && !data && <div className={styles.emptyState}>Memuat data…</div>}

      {data && (
        <div className={styles.layoutGrid}>
          <div>
            <div className={styles.summaryGrid}>
              <div className={styles.summaryCard}>
                <div className={styles.summaryCardHead}>
                  <div className={`${styles.summaryIcon} ${styles.summaryIconBlue}`}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <path d="M9 12l2 2 4-4" />
                      <circle cx="12" cy="12" r="9" />
                    </svg>
                  </div>
                  <div className={styles.summaryTitle}>Progres Assessment</div>
                </div>
                <div className={styles.summaryBig}>
                  <ProgressRing percent={progressPercent} />
                  <div>
                    <div className={styles.summaryBigNumber}>
                      {filledCount} dari {totalKL} K/L
                    </div>
                    <div className={styles.summaryMeta}>{progressPercent}% terisi</div>
                  </div>
                </div>
                <div className={styles.progressBarTrack}>
                  <div className={styles.progressBarFill} style={{ width: `${progressPercent}%` }} />
                </div>
              </div>

              <div className={styles.summaryCard}>
                <div className={styles.summaryCardHead}>
                  <div className={`${styles.summaryIcon} ${styles.summaryIconGreen}`}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="4" width="18" height="4" rx="1" />
                      <rect x="3" y="10" width="12" height="4" rx="1" />
                      <rect x="3" y="16" width="16" height="4" rx="1" />
                    </svg>
                  </div>
                  <div className={styles.summaryTitle}>Progres per Subdit</div>
                </div>
                <div className={styles.subditProgressList}>
                  {subditProgress.map((sp) => {
                    const pct = sp.total > 0 ? Math.round((sp.terisi / sp.total) * 100) : 0;
                    return (
                      <div className={styles.subditProgressItem} key={sp.subdit}>
                        <div className={styles.subditProgressHead}>
                          <span className={styles.subditProgressLabel}>{sp.subdit}</span>
                          <span className={styles.subditProgressValue}>
                            {sp.terisi}/{sp.total} K/L binaan
                          </span>
                        </div>
                        <div className={styles.progressBarTrack} style={{ marginTop: 0 }}>
                          <div className={styles.progressBarFill} style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className={styles.summaryCard}>
                <div className={styles.summaryCardHead}>
                  <div className={`${styles.summaryIcon} ${styles.summaryIconPurple}`}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <rect x="3" y="3" width="7" height="7" rx="1.5" />
                      <rect x="14" y="3" width="7" height="7" rx="1.5" />
                      <rect x="3" y="14" width="7" height="7" rx="1.5" />
                      <rect x="14" y="14" width="7" height="7" rx="1.5" />
                    </svg>
                  </div>
                  <div className={styles.summaryTitle}>Kategori Permasalahan Terisi</div>
                </div>
                <div className={styles.donutWrap}>
                  <div className={styles.donutRingWrap}>
                    <DonutSvg counts={kategoriCounts} />
                    <div className={styles.donutRingCenter}>
                      <div className={styles.donutRingCenterNum}>{filledCount}</div>
                      <div className={styles.donutRingCenterLabel}>K/L</div>
                    </div>
                  </div>
                  <div className={styles.donutLegend}>
                    {data.kategoriOptions.map((opt, i) => (
                      <div className={styles.donutLegendItem} key={opt.value}>
                        <span className={styles.donutDot} style={{ background: CATEGORY_COLORS[i] }} />
                        <span className={styles.donutLegendLabel}>{opt.value.replace(/^\d+\.\s*/, "")}</span>
                        <span className={styles.donutLegendValue}>
                          {kategoriCounts[i]} ({filledCount > 0 ? Math.round((kategoriCounts[i] / filledCount) * 100) : 0}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>

              <div className={styles.summaryCard}>
                <div className={styles.summaryCardHead}>
                  <div className={`${styles.summaryIcon} ${styles.summaryIconAmber}`}>
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="12" cy="12" r="9" />
                      <path d="M12 7v5l3 3" />
                    </svg>
                  </div>
                  <div className={styles.summaryTitle}>Rekomendasi Pengukuran 2027</div>
                </div>
                <div className={styles.donutWrap}>
                  <div className={styles.donutRingWrap}>
                    <DonutSvg counts={levelCounts} />
                    <div className={styles.donutRingCenter}>
                      <div className={styles.donutRingCenterNum}>{filledCount}</div>
                      <div className={styles.donutRingCenterLabel}>K/L</div>
                    </div>
                  </div>
                  <div className={styles.donutLegend}>
                    {data.levelOptions.map((opt, i) => (
                      <div className={styles.donutLegendItem} key={opt.value}>
                        <span className={styles.donutDot} style={{ background: CATEGORY_COLORS[i] }} />
                        <span className={styles.donutLegendLabel}>{opt.value}</span>
                        <span className={styles.donutLegendValue}>
                          {levelCounts[i]} ({filledCount > 0 ? Math.round((levelCounts[i] / filledCount) * 100) : 0}%)
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>

            <div className={styles.chartCard}>
              <div className={styles.chartHeader}>
                <div className={styles.chartTitle}>
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="var(--cobalt)" strokeWidth="2">
                    <path d="M3 3v18h18" />
                    <path d="M7 15l4-5 3 3 5-7" />
                  </svg>
                  Tren Jumlah ASN via Gaji Web Tahun {data.tahun} — {trenJudul}
                </div>
                <div className={styles.chartNote}>
                  <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.3">
                    <circle cx="12" cy="12" r="9" />
                    <path d="M12 8v5M12 16.5h.01" />
                  </svg>
                  Data {data.bulanOptions[data.bulanProvisionalIndex]?.label} masih berjalan — gunakan sebagai data sementara.
                </div>
              </div>
              <div className={styles.chartFilterRow}>
                <label className={styles.chartFilterLabel}>Tampilkan untuk</label>
                <KLCombobox rows={data.rows} value={trenKodeKL} onChange={setTrenKodeKL} />
              </div>
              <TrenChart series={trenSeries} bulanOptions={data.bulanOptions} provisionalIndex={data.bulanProvisionalIndex} />
            </div>

            <div className={styles.filterRow}>
              <div className={styles.filterField}>
                <label className={styles.filterLabel}>Subdit UIC</label>
                <select className={styles.filterSelect} value={subdit} onChange={(e) => { ubahFilter(setSubdit)(e.target.value); setSeksi(""); }}>
                  <option value="">Semua Subdit</option>
                  {data.subditOptions.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className={styles.filterField}>
                <label className={styles.filterLabel}>Seksi UIC</label>
                <select className={styles.filterSelect} value={seksi} onChange={(e) => ubahFilter(setSeksi)(e.target.value)}>
                  <option value="">Semua Seksi</option>
                  {seksiOptionsUntukSubdit.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </div>
              <div className={styles.filterSearchWrap}>
                <label className={styles.filterLabel}>Cari K/L</label>
                <div style={{ position: "relative" }}>
                  <span className={styles.filterSearchIcon}>
                    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                      <circle cx="11" cy="11" r="7" />
                      <path d="M21 21l-4.3-4.3" />
                    </svg>
                  </span>
                  <input
                    className={styles.filterSearchInput}
                    placeholder="Cari K/L (nama atau kode)..."
                    value={cari}
                    onChange={(e) => ubahFilter(setCari)(e.target.value)}
                  />
                </div>
              </div>
            </div>

            <div className={styles.tableCard}>
              <div className={styles.tableScroll}>
                <table className={styles.table}>
                  <thead>
                    <tr>
                      <th>No.</th>
                      <th>Kode K/L</th>
                      <th>Kementerian/Lembaga</th>
                      <th>Subdit / Seksi UIC</th>
                      <th>ASN via Gaji Web ({labelBulanTerpilih})</th>
                      <th>Status Assessment</th>
                      <th>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRows.map((row) => (
                      <tr key={row.kodeKL} className={row.kodeKL === selectedKodeKL ? styles.tableRowActive : ""}>
                        <td>{row.no}</td>
                        <td>{row.kodeKL}</td>
                        <td className={styles.namaKL}>{row.namaKL}</td>
                        <td className={styles.subditSeksi}>
                          {row.subditUIC ? `${row.subditUIC}${row.seksiUIC ? ` / ${row.seksiUIC}` : ""}` : "-"}
                        </td>
                        <td>{formatAngka(row.asnPerBulan[data.bulanDefaultIndex])}</td>
                        <td>
                          <span className={`${styles.statusPill} ${row.sudahDiisi ? styles.pillHijau : styles.pillKuning}`}>
                            {row.sudahDiisi ? "Sudah Diisi" : "Belum Diisi"}
                          </span>
                        </td>
                        <td>
                          <div className={styles.actionGroup}>
                            {row.bolehIsi && (
                              <button type="button" className={styles.btnPrimary} onClick={() => handlePilihBaris(row.kodeKL)}>
                                {row.sudahDiisi ? "Ubah Assessment" : "Isi Assessment"}
                              </button>
                            )}
                            <button
                              type="button"
                              className={styles.iconBtn}
                              title="Lihat"
                              onClick={() => handlePilihBaris(row.kodeKL)}
                            >
                              <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                                <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
                                <circle cx="12" cy="12" r="3" />
                              </svg>
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))}
                    {pagedRows.length === 0 && (
                      <tr>
                        <td colSpan={7}>
                          <div className={styles.emptyState}>Tidak ada K/L yang cocok dengan filter/pencarian ini.</div>
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
              <div className={styles.paginationRow}>
                <div className={styles.paginationInfo}>
                  Menampilkan {pagedRows.length === 0 ? 0 : (pageClamped - 1) * ROWS_PER_PAGE + 1}–
                  {Math.min(pageClamped * ROWS_PER_PAGE, filteredRows.length)} dari {filteredRows.length} K/L
                </div>
                <div className={styles.paginationNav}>
                  <button type="button" className={styles.pageBtn} disabled={pageClamped <= 1} onClick={() => setPage(pageClamped - 1)}>
                    ‹
                  </button>
                  {buildPageList(pageClamped, totalPages).map((p, i) =>
                    p === "..." ? (
                      <span key={`dots-${i}`} className={styles.pageEllipsis}>
                        …
                      </span>
                    ) : (
                      <button
                        key={p}
                        type="button"
                        className={`${styles.pageBtn} ${p === pageClamped ? styles.pageBtnActive : ""}`}
                        onClick={() => setPage(p)}
                      >
                        {p}
                      </button>
                    )
                  )}
                  <button
                    type="button"
                    className={styles.pageBtn}
                    disabled={pageClamped >= totalPages}
                    onClick={() => setPage(pageClamped + 1)}
                  >
                    ›
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className={styles.panelCard}>
            <div className={styles.panelHeader}>
              <div className={styles.panelHeaderIcon}>
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                  <circle cx="8" cy="8" r="5" />
                  <circle cx="15" cy="15" r="5" />
                </svg>
              </div>
              <div className={styles.panelTitle}>Assessment Strategi 2027</div>
            </div>
            <div className={styles.panelSubtitle}>
              Isian assessment untuk masing-masing K/L dalam rangka evaluasi implementasi dan identifikasi potensi
              optimalisasi penggunaan Tukin melalui Gaji Web pada tahun 2027.
            </div>

            {!selectedRow && <div className={styles.panelEmpty}>Pilih salah satu K/L pada tabel untuk mengisi atau melihat assessment.</div>}

            {selectedRow && (
              <>
                <div className={styles.panelKLBadge}>
                  <span className={styles.panelKLBadgeKode}>
                    {selectedRow.kodeKL} · {selectedRow.subditUIC || "-"}
                    {selectedRow.seksiUIC ? ` / ${selectedRow.seksiUIC}` : ""}
                  </span>
                  <span className={styles.panelKLBadgeNama}>{selectedRow.namaKL}</span>
                </div>

                {readOnly && (
                  <div className={styles.panelReadonlyNote}>
                    Anda hanya bisa melihat assessment K/L ini — pengisian dibatasi untuk pegawai Subdit pembina K/L
                    ini atau Admin KKPA.
                  </div>
                )}

                <div className={styles.panelSection}>
                  <div className={styles.panelSectionLabel}>
                    <span className={styles.panelSectionNum}>1</span>
                    Catatan Implementasi Berjalan
                  </div>
                  <textarea
                    className={styles.panelTextarea}
                    maxLength={MAX_TEKS}
                    disabled={readOnly}
                    placeholder="Tuliskan catatan implementasi penggunaan Tukin melalui Gaji Web pada K/L ini..."
                    value={draft.catatanImplementasi}
                    onChange={(e) => setDraft((d) => ({ ...d, catatanImplementasi: e.target.value }))}
                  />
                  <div className={styles.panelCharCount}>{draft.catatanImplementasi.length}/{MAX_TEKS}</div>
                </div>

                <div className={styles.panelSection}>
                  <div className={styles.panelSectionLabel}>
                    <span className={styles.panelSectionNum}>2</span>
                    Kategori Permasalahan/Isu Utama
                  </div>
                  <select
                    className={styles.panelSelect}
                    disabled={readOnly}
                    value={draft.kategoriPermasalahan}
                    onChange={(e) => setDraft((d) => ({ ...d, kategoriPermasalahan: e.target.value }))}
                  >
                    <option value="">Pilih kategori isu utama...</option>
                    {data.kategoriOptions.map((opt) => (
                      <option key={opt.value} value={opt.value}>
                        {opt.value}
                      </option>
                    ))}
                  </select>
                  {kategoriHint && <div className={styles.panelSelectHint}>Cakupan: {kategoriHint.cakupan}</div>}
                </div>

                <div className={styles.panelSection}>
                  <div className={styles.panelSectionLabel}>
                    <span className={styles.panelSectionNum}>3</span>
                    Pendetilan Permasalahan/Isu Utama
                  </div>
                  <textarea
                    className={styles.panelTextarea}
                    maxLength={MAX_TEKS}
                    disabled={readOnly}
                    placeholder="Uraikan secara lebih rinci permasalahan/isu utama yang dihadapi..."
                    value={draft.pendetilanIsu}
                    onChange={(e) => setDraft((d) => ({ ...d, pendetilanIsu: e.target.value }))}
                  />
                  <div className={styles.panelCharCount}>{draft.pendetilanIsu.length}/{MAX_TEKS}</div>
                </div>

                <div className={styles.panelSection}>
                  <div className={styles.panelSectionLabel}>
                    <span className={styles.panelSectionNum}>4</span>
                    Analisis Singkat Potensi Optimalisasi di 2027
                  </div>
                  <textarea
                    className={styles.panelTextarea}
                    maxLength={MAX_TEKS}
                    disabled={readOnly}
                    placeholder="Tuliskan analisis singkat potensi optimalisasi penggunaan Tukin melalui Gaji Web pada tahun 2027..."
                    value={draft.analisisOptimalisasi}
                    onChange={(e) => setDraft((d) => ({ ...d, analisisOptimalisasi: e.target.value }))}
                  />
                  <div className={styles.panelCharCount}>{draft.analisisOptimalisasi.length}/{MAX_TEKS}</div>
                </div>

                <div className={styles.panelSection}>
                  <div className={styles.panelSectionLabel}>
                    <span className={styles.panelSectionNum}>5</span>
                    Rekomendasi Pengukuran 2027
                  </div>
                  <div className={styles.panelRadioGrid}>
                    {data.levelOptions.map((opt) => (
                      <label className={styles.panelRadioItem} key={opt.value}>
                        <input
                          type="radio"
                          name="levelPengukuran"
                          disabled={readOnly}
                          checked={draft.levelPengukuran === opt.value}
                          onChange={() => setDraft((d) => ({ ...d, levelPengukuran: opt.value }))}
                        />
                        {opt.value}
                      </label>
                    ))}
                  </div>
                </div>

                {saveError && <div className={styles.errorText}>{saveError}</div>}
                {saveSuccess && <div className={styles.panelSuccess}>{saveSuccess}</div>}

                {!readOnly && (
                  <div className={styles.panelActions}>
                    <button type="button" className={styles.btnOutline} onClick={handleReset} disabled={saving}>
                      Reset
                    </button>
                    <button type="button" className={styles.btnPrimary} onClick={handleSimpan} disabled={saving}>
                      {saving ? "Menyimpan..." : "Simpan Assessment"}
                    </button>
                  </div>
                )}

                {selectedRow.assessment.waktuUpdateIso && (
                  <div className={styles.panelMeta}>
                    Terakhir diisi oleh {selectedRow.assessment.diisiOlehNama || "-"} ·{" "}
                    {new Date(selectedRow.assessment.waktuUpdateIso).toLocaleString("id-ID")}
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
