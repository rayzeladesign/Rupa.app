import React, { useMemo, useState } from "react";
import { CalendarRange, ChevronLeft, ChevronRight, FileText, UploadCloud, Plus, Trash2, Pencil, Check, X } from "lucide-react";
import { C, Btn, Field, Input, Select, Card, Empty, uid, todayISO, monthKeyLabel, generateMonthRange } from "./ui.jsx";
import { syncKalenderToSheet } from "./sheetSync.js";

/* Kategori kegiatan + warna. `warna` = warna tegas (garis/teks), `fill` = warna cell */
export const KATEGORI = [
  { nama: "Rapat",    warna: "#B9752B", fill: "#EFDCB9" },
  { nama: "Latihan",  warna: "#3C6E62", fill: "#DCE9E2" },
  { nama: "Pameran",  warna: "#A8452B", fill: "#F1D9CD" },
  { nama: "Workshop", warna: "#6B7FA3", fill: "#DCE3F0" },
  { nama: "Deadline", warna: "#9A7B0A", fill: "#F6EBB8" },
  { nama: "Lainnya",  warna: "#7A6A4F", fill: "#E7E0D0" },
];
export const KATEGORI_NAMA = KATEGORI.map((k) => k.nama);

const kategoriOf = (ev) => KATEGORI.find((k) => k.nama === ev.kategori) || KATEGORI[KATEGORI.length - 1];
const HARI = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"];
// data lama masih punya "pj" -> otomatis dianggap keterangan
const ketOf = (e) => e.keterangan ?? e.pj ?? "";
const evLine = (e) => `${e.waktu ? e.waktu + " " : ""}${e.judul}`;

/* Susun bulan jadi array minggu (Senin–Minggu) */
function buildWeeks(agenda, monthKey) {
  const [y, m] = monthKey.split("-").map(Number);
  const offset = (new Date(y, m - 1, 1).getDay() + 6) % 7; // Senin = 0
  const total = new Date(y, m, 0).getDate();
  const byDay = {};
  agenda.forEach((a) => {
    if ((a.tanggal || "").slice(0, 7) !== monthKey) return;
    const d = Number(a.tanggal.slice(8, 10));
    (byDay[d] = byDay[d] || []).push(a);
  });
  Object.values(byDay).forEach((l) => l.sort((a, b) => (a.waktu || "").localeCompare(b.waktu || "")));

  const cells = [];
  for (let i = 0; i < offset; i++) cells.push(null);
  for (let d = 1; d <= total; d++) cells.push({ h: d, events: byDay[d] || [] });
  while (cells.length % 7) cells.push(null);
  const weeks = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

const gridPayload = (weeks) => weeks.map((w) => w.map((c) => c ? {
  h: c.h,
  teks: c.events.map((e) => `${evLine(e)} [${kategoriOf(e).nama}]${ketOf(e) ? " - " + ketOf(e) : ""}`).join("\n"),
  warna: c.events[0] ? kategoriOf(c.events[0]).fill : "",
} : { h: 0, teks: "", warna: "" }));

/* Semua bulan (sesuai periode Kas + bulan yang punya agenda) + daftar agenda urut dari awal */
export function buildKalenderPayload(agenda, config) {
  const cfg = config || {};
  const base = cfg.startMonth && cfg.endMonth ? generateMonthRange(cfg.startMonth, cfg.endMonth) : [];
  const extra = agenda.map((a) => (a.tanggal || "").slice(0, 7)).filter(Boolean);
  let bulan = Array.from(new Set([...base, ...extra])).sort();
  if (!bulan.length) bulan = [todayISO().slice(0, 7)];
  return {
    months: bulan.map((key) => ({ bulan: key, judul: monthKeyLabel(key), grid: gridPayload(buildWeeks(agenda, key)) })),
    legenda: KATEGORI.map((k) => ({ nama: k.nama, warna: k.fill })),
    agenda: [...agenda]
      .sort((a, b) => ((a.tanggal || "") + (a.waktu || "")).localeCompare((b.tanggal || "") + (b.waktu || "")))
      .map((e) => ({
        tanggal: e.tanggal || "", waktu: e.waktu || "", judul: e.judul || "",
        kategori: kategoriOf(e).nama, lokasi: e.lokasi || "", keterangan: ketOf(e),
        warna: kategoriOf(e).fill,
      })),
  };
}

/* Kirim otomatis ke Sheets setiap agenda berubah (ditunda 1,5 detik biar tidak spam) */
let autoTimer = null;
export function autoSyncKalender(agenda, config) {
  clearTimeout(autoTimer);
  autoTimer = setTimeout(() => {
    syncKalenderToSheet(buildKalenderPayload(agenda, config)).catch(() => {});
  }, 1500);
}

export default function KalenderView({ agenda, setAgenda, config }) {
  const [monthKey, setMonthKey] = useState(todayISO().slice(0, 7));
  const [syncState, setSyncState] = useState("idle");

  const kosong = { tanggal: todayISO(), waktu: "", judul: "", kategori: "Rapat", lokasi: "", keterangan: "" };
  const [draft, setDraft] = useState(kosong);
  const [editId, setEditId] = useState(null);

  const weeks = useMemo(() => buildWeeks(agenda, monthKey), [agenda, monthKey]);
  const eventsBulan = useMemo(
    () => agenda
      .filter((a) => (a.tanggal || "").slice(0, 7) === monthKey)
      .sort((a, b) => ((a.tanggal || "") + (a.waktu || "")).localeCompare((b.tanggal || "") + (b.waktu || ""))),
    [agenda, monthKey]
  );
  const hitung = useMemo(() => {
    const m = {};
    eventsBulan.forEach((e) => { const k = kategoriOf(e).nama; m[k] = (m[k] || 0) + 1; });
    return m;
  }, [eventsBulan]);

  function geser(delta) {
    const [y, m] = monthKey.split("-").map(Number);
    const d = new Date(y, m - 1 + delta, 1);
    setMonthKey(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
  }

  function simpan() {
    if (!draft.judul.trim() || !draft.tanggal) return;
    if (editId) {
      setAgenda(agenda.map((a) => (a.id === editId ? { ...a, ...draft } : a)));
      setEditId(null);
      setDraft({ ...kosong, tanggal: draft.tanggal });
    } else {
      setAgenda([...agenda, { id: uid(), ...draft }]);
      setDraft({ ...draft, judul: "", waktu: "", lokasi: "", keterangan: "" });
    }
  }
  function mulaiEdit(e) {
    setEditId(e.id);
    setDraft({
      tanggal: e.tanggal || todayISO(), waktu: e.waktu || "", judul: e.judul || "",
      kategori: e.kategori || "Lainnya", lokasi: e.lokasi || "", keterangan: ketOf(e),
    });
    window.scrollTo({ top: 0, behavior: "smooth" });
  }
  function batalEdit() { setEditId(null); setDraft(kosong); }
  function hapus(id) {
    if (!window.confirm("Hapus kegiatan ini dari agenda?")) return;
    setAgenda(agenda.filter((a) => a.id !== id));
    if (editId === id) batalEdit();
  }

  /* ---------- Kirim ke Google Sheets ---------- */
  async function kirimSheet() {
    setSyncState("sending");
    try {
      await syncKalenderToSheet(buildKalenderPayload(agenda, config));
      setSyncState("sent");
    } catch { setSyncState("error"); }
    setTimeout(() => setSyncState("idle"), 4000);
  }

  /* ---------- Unduh Word (.docx) ---------- */
  async function unduhWord() {
    const {
      Document, Packer, Paragraph, TextRun, Table, TableRow, TableCell,
      WidthType, ShadingType, AlignmentType, PageOrientation, BorderStyle, HeightRule,
    } = await import("docx");

    const line = { style: BorderStyle.SINGLE, size: 4, color: "B8AC8C" };
    const borders = { top: line, bottom: line, left: line, right: line };
    const W = 2199;
    const hex = (c) => c.replace("#", "");

    const headerRow = new TableRow({
      children: HARI.map((h) => new TableCell({
        width: { size: W, type: WidthType.DXA }, borders,
        shading: { type: ShadingType.CLEAR, fill: "EDE5D3", color: "auto" },
        children: [new Paragraph({ alignment: AlignmentType.CENTER, children: [new TextRun({ text: h, bold: true, size: 20 })] })],
      })),
    });

    const bodyRows = weeks.map((w) => new TableRow({
      height: { value: 1100, rule: HeightRule.ATLEAST },
      children: w.map((c) => {
        if (!c) return new TableCell({ width: { size: W, type: WidthType.DXA }, borders, children: [new Paragraph("")] });
        const fill = c.events[0] ? hex(kategoriOf(c.events[0]).fill) : "FFFFFF";
        const kids = [new Paragraph({ children: [new TextRun({ text: String(c.h), bold: true, size: 20 })] })];
        c.events.forEach((e) => {
          const k = kategoriOf(e);
          kids.push(new Paragraph({
            spacing: { before: 40 },
            children: [
              new TextRun({ text: `[${k.nama}] `, bold: true, size: 14, color: hex(k.warna) }),
              new TextRun({ text: evLine(e), size: 16 }),
              ...(e.lokasi ? [new TextRun({ text: ` (${e.lokasi})`, size: 14, color: "5B5347" })] : []),
              ...(ketOf(e) ? [new TextRun({ text: ` — ${ketOf(e)}`, size: 14, italics: true, color: "5B5347" })] : []),
            ],
          }));
        });
        return new TableCell({
          width: { size: W, type: WidthType.DXA }, borders,
          shading: { type: ShadingType.CLEAR, fill, color: "auto" },
          margins: { top: 60, bottom: 60, left: 80, right: 80 },
          children: kids,
        });
      }),
    }));

    const legendRows = KATEGORI.map((k) => new TableRow({
      children: [
        new TableCell({ width: { size: 1000, type: WidthType.DXA }, borders, shading: { type: ShadingType.CLEAR, fill: hex(k.fill), color: "auto" }, children: [new Paragraph("")] }),
        new TableCell({ width: { size: 3500, type: WidthType.DXA }, borders, margins: { left: 100 }, children: [new Paragraph({ children: [new TextRun({ text: `${k.nama} (${hitung[k.nama] || 0} kegiatan)`, size: 20 })] })] }),
      ],
    }));

    const doc = new Document({
      sections: [{
        properties: { page: { size: { width: 11906, height: 16838, orientation: PageOrientation.LANDSCAPE }, margin: { top: 720, bottom: 720, left: 720, right: 720 } } },
        children: [
          new Paragraph({ children: [new TextRun({ text: "Kalender Kegiatan Sub Rupa", bold: true, size: 36 })] }),
          new Paragraph({ spacing: { after: 200 }, children: [new TextRun({ text: monthKeyLabel(monthKey), size: 26, color: "5B5347" })] }),
          new Table({ width: { size: W * 7, type: WidthType.DXA }, columnWidths: Array(7).fill(W), rows: [headerRow, ...bodyRows] }),
          new Paragraph({ spacing: { before: 300, after: 100 }, children: [new TextRun({ text: "Keterangan warna", bold: true, size: 22 })] }),
          new Table({ width: { size: 4500, type: WidthType.DXA }, columnWidths: [1000, 3500], rows: legendRows }),
        ],
      }],
    });

    const blob = await Packer.toBlob(doc);
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Kalender-Sub-Rupa-${monthKey}.docx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  }

  const today = todayISO();

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 flex-wrap">
        <CalendarRange size={20} style={{ color: C.ochre }} />
        <div className="flex-1 min-w-[180px]">
          <h2 className="font-display text-xl" style={{ color: C.ink }}>Kalender Kegiatan</h2>
          <p className="font-body text-xs" style={{ color: C.inkSoft }}>Otomatis dari menu Agenda — warna cell mengikuti kategori kegiatan</p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <div className="flex gap-1 flex-wrap justify-end">
            <Btn variant="ochre" icon={FileText} onClick={unduhWord}>Unduh Word</Btn>
            <Btn variant="ghost" icon={UploadCloud} onClick={kirimSheet} disabled={syncState === "sending"}>
              {syncState === "sending" ? "Mengirim…" : "Kirim ke Sheets"}
            </Btn>
          </div>
          {syncState === "sent" && <span className="font-body text-[11px]" style={{ color: C.teal }}>Terkirim — cek tab "Kalender" & "Agenda" di Sheets</span>}
          {syncState === "error" && <span className="font-body text-[11px]" style={{ color: C.rust }}>Gagal kirim — cek URL di sheetSync.js</span>}
        </div>
      </div>

      {/* Form tambah / edit */}
      <Card>
        {editId && (
          <p className="font-body text-xs mb-2" style={{ color: C.ochre }}>Mode edit — ubah data lalu klik Simpan.</p>
        )}
        <div className="grid grid-cols-2 md:grid-cols-6 gap-2 items-end">
          <Field label="Tanggal"><Input type="date" value={draft.tanggal} onChange={(e) => setDraft({ ...draft, tanggal: e.target.value })} /></Field>
          <Field label="Waktu"><Input type="time" value={draft.waktu} onChange={(e) => setDraft({ ...draft, waktu: e.target.value })} /></Field>
          <Field label="Judul" className="col-span-2"><Input value={draft.judul} placeholder="mis. Rapat persiapan pameran" onChange={(e) => setDraft({ ...draft, judul: e.target.value })} /></Field>
          <Field label="Kategori">
            <Select value={draft.kategori} onChange={(e) => setDraft({ ...draft, kategori: e.target.value })}>
              {KATEGORI_NAMA.map((k) => <option key={k}>{k}</option>)}
            </Select>
          </Field>
          <div className="flex gap-1">
            <Btn variant="ochre" icon={editId ? Check : Plus} onClick={simpan}>{editId ? "Simpan" : "Tambah"}</Btn>
            {editId && <Btn icon={X} onClick={batalEdit} />}
          </div>
        </div>
        <div className="grid grid-cols-2 gap-2 mt-2">
          <Field label="Lokasi"><Input value={draft.lokasi} onChange={(e) => setDraft({ ...draft, lokasi: e.target.value })} /></Field>
          <Field label="Keterangan"><Input value={draft.keterangan} placeholder="catatan tambahan" onChange={(e) => setDraft({ ...draft, keterangan: e.target.value })} /></Field>
        </div>
      </Card>

      {/* Navigasi bulan + legenda */}
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Btn icon={ChevronLeft} onClick={() => geser(-1)} />
          <span className="font-display text-lg px-2" style={{ color: C.ink }}>{monthKeyLabel(monthKey)}</span>
          <Btn icon={ChevronRight} onClick={() => geser(1)} />
        </div>
        <div className="flex gap-x-3 gap-y-1 flex-wrap">
          {KATEGORI.map((k) => (
            <span key={k.nama} className="flex items-center gap-1.5 font-body text-xs" style={{ color: C.inkSoft }}>
              <span className="w-3 h-3 rounded-sm" style={{ background: k.fill, border: `1px solid ${k.warna}` }} />
              {k.nama}{hitung[k.nama] ? ` (${hitung[k.nama]})` : ""}
            </span>
          ))}
        </div>
      </div>

      {/* Grid kalender */}
      <div className="overflow-x-auto rounded-md" style={{ border: `1px solid ${C.line}` }}>
        <div style={{ minWidth: 640, background: C.card }}>
          <div className="grid grid-cols-7" style={{ background: C.paperAlt }}>
            {HARI.map((h) => <div key={h} className="font-body text-xs font-medium text-center py-2" style={{ color: C.inkSoft }}>{h}</div>)}
          </div>
          {weeks.map((w, wi) => (
            <div key={wi} className="grid grid-cols-7">
              {w.map((c, ci) => {
                if (!c) {
                  return <div key={ci} style={{ borderTop: `1px solid ${C.lineSoft}`, borderLeft: ci ? `1px solid ${C.lineSoft}` : "none", background: C.paper, opacity: 0.5 }} />;
                }
                const iso = `${monthKey}-${String(c.h).padStart(2, "0")}`;
                const fill = c.events[0] ? kategoriOf(c.events[0]).fill : "transparent";
                return (
                  <div key={ci} className="p-1.5 min-h-[88px]" style={{ background: fill, borderTop: `1px solid ${C.lineSoft}`, borderLeft: ci ? `1px solid ${C.lineSoft}` : "none" }}>
                    <span className="font-mono text-[11px] inline-block px-1 rounded-sm" style={iso === today ? { background: C.ink, color: C.paper } : { color: C.inkSoft }}>{c.h}</span>
                    <div className="flex flex-col gap-0.5 mt-1">
                      {c.events.map((e) => {
                        const k = kategoriOf(e);
                        return (
                          <div key={e.id}
                            title={`${evLine(e)}${e.lokasi ? " · " + e.lokasi : ""}${ketOf(e) ? " · " + ketOf(e) : ""}`}
                            className="font-body text-[10px] leading-tight px-1 py-0.5 rounded-sm truncate"
                            style={{ background: "rgba(255,255,255,0.6)", borderLeft: `3px solid ${k.warna}`, color: C.ink }}>
                            {evLine(e)}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </div>
      </div>

      {/* Daftar kegiatan bulan ini */}
      <div>
        <h3 className="font-display text-base mb-2" style={{ color: C.ink }}>Kegiatan {monthKeyLabel(monthKey)}</h3>
        {eventsBulan.length === 0 ? <Empty text="Belum ada kegiatan di bulan ini." /> : (
          <div className="flex flex-col gap-1.5">
            {eventsBulan.map((e) => {
              const k = kategoriOf(e);
              return (
                <div key={e.id} className="flex items-center gap-3 px-3 py-2 rounded-sm" style={{ background: k.fill, borderLeft: `4px solid ${k.warna}` }}>
                  <span className="font-mono text-xs shrink-0" style={{ color: C.inkSoft }}>{(e.tanggal || "").slice(8, 10)}{e.waktu ? ` · ${e.waktu}` : ""}</span>
                  <div className="flex-1 min-w-0">
                    <p className="font-body text-sm truncate" style={{ color: C.ink }}>{e.judul}</p>
                    <p className="font-body text-[11px] truncate" style={{ color: C.inkSoft }}>
                      {k.nama}{e.lokasi ? ` · ${e.lokasi}` : ""}{ketOf(e) ? ` · ${ketOf(e)}` : ""}
                    </p>
                  </div>
                  <Btn icon={Pencil} onClick={() => mulaiEdit(e)} />
                  <Btn variant="danger" icon={Trash2} onClick={() => hapus(e.id)} />
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
