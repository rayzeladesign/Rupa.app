import React, { useMemo, useState } from "react";
import { Package, Plus, Pencil, Trash2, Check, X, History as HistoryIcon, UploadCloud } from "lucide-react";
import { C, Btn, Field, Input, Select, Card, Empty, Badge, SearchBox, uid } from "./ui.jsx";
import { syncInventarisToSheet } from "./sheetSync.js";

/* Pilihan kategori awal. Kategori lain yang sudah ada di data otomatis ikut muncul,
   dan bisa menambah kategori baru lewat "+ Tulis sendiri…" */
const KATEGORI_DEFAULT = [
  "Alat", "Alat Kerajinan", "Alat Lukis", "Alat Tulis", "Alat Tulis/Lem",
  "Bahan", "Bahan Kerajinan", "Karya Seni", "Perlengkapan", "Properti", "Lainnya",
];
const KONDISI = ["Baik", "Rusak Ringan", "Rusak Berat", "Hilang"];

const AKSI_TONE = { "Tambah": "teal", "Tambah Stok": "teal", "Kurangi Stok": "rust", "Hapus": "rust", "Ubah": "ochre" };
const AKSI_FILL = { "Tambah": "#DCE9E2", "Tambah Stok": "#DCE9E2", "Kurangi Stok": "#F1D9CD", "Hapus": "#F1D9CD", "Ubah": "#EFDCB9" };
const AKSI_LIST = Object.keys(AKSI_TONE);
const KONDISI_FILL = { "Baik": "", "Rusak Ringan": "#F6EBB8", "Rusak Berat": "#F1D9CD", "Hilang": "#F1D9CD" };

const FIELD_LABEL = { nama: "Nama", kategori: "Kategori", jumlah: "Jumlah", satuan: "Satuan", kondisi: "Kondisi", lokasi: "Lokasi" };

const blank = () => ({ nama: "", kategori: "", jumlah: 1, satuan: "", kondisi: "Baik", lokasi: "" });

const fmtWaktu = (iso) => {
  const d = new Date(iso);
  if (isNaN(d)) return iso || "—";
  return d.toLocaleString("id-ID", { day: "2-digit", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

function nextKode(list) {
  let max = 0;
  list.forEach((i) => { const m = /INV-(\d+)/.exec(i.kode || ""); if (m) max = Math.max(max, Number(m[1])); });
  return `INV-${String(max + 1).padStart(3, "0")}`;
}

function dipinjamMapOf(peminjaman) {
  const m = {};
  (peminjaman || []).filter((p) => p.status === "Dipinjam").forEach((p) => { m[p.barangId] = (m[p.barangId] || 0) + Number(p.jumlah || 0); });
  return m;
}

function diffItem(a, b) {
  return Object.keys(FIELD_LABEL)
    .filter((k) => String(a[k] ?? "") !== String(b[k] ?? ""))
    .map((k) => ({ key: k, text: `${FIELD_LABEL[k]}: ${a[k] || "—"} → ${b[k] || "—"}` }));
}

/* ---------- Payload & auto-sync ke Google Sheets ---------- */
export function buildInventarisPayload(inventaris, invlog, peminjaman) {
  const dip = dipinjamMapOf(peminjaman);
  return {
    inventaris: [...inventaris]
      .sort((a, b) => (a.kategori || "").localeCompare(b.kategori || "") || (a.nama || "").localeCompare(b.nama || ""))
      .map((i) => {
        const dipinjam = dip[i.id] || 0;
        return {
          kode: i.kode || "", nama: i.nama || "", kategori: i.kategori || "", jumlah: Number(i.jumlah) || 0,
          satuan: i.satuan || "", kondisi: i.kondisi || "", lokasi: i.lokasi || "",
          dipinjam, tersedia: (Number(i.jumlah) || 0) - dipinjam, warna: KONDISI_FILL[i.kondisi] || "",
        };
      }),
    history: (invlog || []).map((l) => ({
      waktu: fmtWaktu(l.waktu), aksi: l.aksi || "", kode: l.kode || "", nama: l.nama || "", kategori: l.kategori || "",
      sebelum: l.sebelum ?? "", sesudah: l.sesudah ?? "", detail: l.detail || "", oleh: l.oleh || "",
      warna: AKSI_FILL[l.aksi] || "",
    })),
  };
}

let autoTimer = null;
export function autoSyncInventaris(inventaris, invlog, peminjaman) {
  clearTimeout(autoTimer);
  autoTimer = setTimeout(() => {
    syncInventarisToSheet(buildInventarisPayload(inventaris || [], invlog || [], peminjaman || [])).catch(() => {});
  }, 1500);
}

/* ---------- Input kategori: dropdown + opsi tulis sendiri ---------- */
function KategoriInput({ value, onChange, opsi }) {
  const isCustom = value !== "" && !opsi.includes(value);
  const [manual, setManual] = useState(isCustom);
  return manual ? (
    <div className="flex gap-1">
      <Input value={value} placeholder="Tulis kategori baru" onChange={(e) => onChange(e.target.value)} />
      <Btn icon={X} onClick={() => { setManual(false); onChange(""); }} />
    </div>
  ) : (
    <Select value={value} onChange={(e) => { if (e.target.value === "__custom") { setManual(true); onChange(""); } else onChange(e.target.value); }}>
      <option value="">Pilih kategori</option>
      {opsi.map((o) => <option key={o} value={o}>{o}</option>)}
      <option value="__custom">+ Tulis sendiri…</option>
    </Select>
  );
}

export function InventarisView({ inventaris, peminjaman, invlog = [], onChange, session }) {
  const [tab, setTab] = useState("daftar");
  const [draft, setDraft] = useState(blank);
  const [editId, setEditId] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [q, setQ] = useState("");
  const [fKategori, setFKategori] = useState("Semua");
  const [qLog, setQLog] = useState("");
  const [fAksi, setFAksi] = useState("Semua");
  const [syncState, setSyncState] = useState("idle");

  const dipinjamMap = useMemo(() => dipinjamMapOf(peminjaman), [peminjaman]);

  const opsiKategori = useMemo(
    () => Array.from(new Set([...KATEGORI_DEFAULT, ...inventaris.map((i) => i.kategori).filter(Boolean)])).sort((a, b) => a.localeCompare(b)),
    [inventaris]
  );

  const shown = useMemo(() => {
    const needle = q.trim().toLowerCase();
    return [...inventaris]
      .filter((i) => (fKategori === "Semua" ? true : i.kategori === fKategori))
      .filter((i) => !needle || `${i.kode} ${i.nama} ${i.kategori} ${i.lokasi}`.toLowerCase().includes(needle))
      .sort((a, b) => (a.kategori || "").localeCompare(b.kategori || "") || (a.nama || "").localeCompare(b.nama || ""));
  }, [inventaris, q, fKategori]);

  const logShown = useMemo(() => {
    const needle = qLog.trim().toLowerCase();
    return invlog
      .filter((l) => (fAksi === "Semua" ? true : l.aksi === fAksi))
      .filter((l) => !needle || `${l.nama} ${l.kode} ${l.kategori} ${l.detail} ${l.oleh}`.toLowerCase().includes(needle));
  }, [invlog, qLog, fAksi]);

  const totalUnit = inventaris.reduce((s, i) => s + (Number(i.jumlah) || 0), 0);

  function logEntry(aksi, item, extra) {
    return {
      id: uid(), waktu: new Date().toISOString(), aksi, barangId: item.id, kode: item.kode,
      nama: item.nama, kategori: item.kategori, oleh: session?.name || "", ...extra,
    };
  }

  function add() {
    const jumlah = Number(draft.jumlah) || 0;
    if (!draft.nama.trim() || !draft.kategori.trim() || jumlah <= 0) return;
    const item = {
      id: uid(), kode: nextKode(inventaris), nama: draft.nama.trim(), kategori: draft.kategori.trim(),
      jumlah, satuan: draft.satuan.trim(), kondisi: draft.kondisi, lokasi: draft.lokasi.trim(), catatan: "",
    };
    const entry = logEntry("Tambah", item, { sebelum: 0, sesudah: jumlah, detail: `Barang baru: ${jumlah} ${item.satuan}`.trim() });
    onChange([...inventaris, item], [entry, ...invlog]);
    setDraft({ ...blank(), kategori: draft.kategori });
  }

  function startEdit(row) { setEditId(row.id); setEditDraft({ ...row }); }

  function saveEdit() {
    const old = inventaris.find((i) => i.id === editId);
    const item = { ...editDraft, nama: (editDraft.nama || "").trim(), kategori: (editDraft.kategori || "").trim(), jumlah: Number(editDraft.jumlah) || 0 };
    if (!item.nama || !item.kategori) return;
    const diffs = diffItem(old, item);
    if (diffs.length === 0) { setEditId(null); setEditDraft(null); return; }

    let aksi = "Ubah";
    let detail = diffs.map((d) => d.text).join("; ");
    if (diffs.length === 1 && diffs[0].key === "jumlah") {
      const sel = item.jumlah - (Number(old.jumlah) || 0);
      aksi = sel > 0 ? "Tambah Stok" : "Kurangi Stok";
      detail = `${sel > 0 ? "+" : ""}${sel} ${item.satuan || ""}`.trim();
    }
    const entry = logEntry(aksi, item, { sebelum: Number(old.jumlah) || 0, sesudah: item.jumlah, detail });
    onChange(inventaris.map((i) => (i.id === editId ? item : i)), [entry, ...invlog]);
    setEditId(null); setEditDraft(null);
  }

  function remove(row) {
    if (!window.confirm(`Hapus "${row.nama}" dari inventaris? Riwayatnya tetap tersimpan.`)) return;
    const entry = logEntry("Hapus", row, { sebelum: Number(row.jumlah) || 0, sesudah: 0, detail: "Dihapus dari inventaris" });
    onChange(inventaris.filter((i) => i.id !== row.id), [entry, ...invlog]);
  }

  async function kirimSheet() {
    setSyncState("sending");
    try {
      await syncInventarisToSheet(buildInventarisPayload(inventaris, invlog, peminjaman));
      setSyncState("sent");
    } catch { setSyncState("error"); }
    setTimeout(() => setSyncState("idle"), 4000);
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2 flex-wrap">
        <Package size={20} style={{ color: C.ochre }} />
        <div className="flex-1 min-w-[180px]">
          <h2 className="font-display text-xl" style={{ color: C.ink }}>Inventaris</h2>
          <p className="font-body text-xs" style={{ color: C.inkSoft }}>
            {inventaris.length} jenis · {totalUnit} unit · setiap perubahan tercatat di Riwayat &amp; otomatis masuk Sheets
          </p>
        </div>
        <div className="flex flex-col items-end gap-1">
          <Btn variant="ghost" icon={UploadCloud} onClick={kirimSheet} disabled={syncState === "sending"}>
            {syncState === "sending" ? "Mengirim…" : "Kirim ke Sheets"}
          </Btn>
          {syncState === "sent" && <span className="font-body text-[11px]" style={{ color: C.teal }}>Terkirim — cek tab "Inventaris" &amp; "Inventaris History"</span>}
          {syncState === "error" && <span className="font-body text-[11px]" style={{ color: C.rust }}>Gagal kirim — cek URL di sheetSync.js</span>}
        </div>
      </div>

      <div className="flex gap-1">
        <Btn variant={tab === "daftar" ? "ochre" : "ghost"} icon={Package} onClick={() => setTab("daftar")}>Daftar Barang</Btn>
        <Btn variant={tab === "riwayat" ? "ochre" : "ghost"} icon={HistoryIcon} onClick={() => setTab("riwayat")}>Riwayat ({invlog.length})</Btn>
      </div>

      {tab === "daftar" && (
        <>
          <Card>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
              <Field label="Nama Barang"><Input value={draft.nama} placeholder="mis. Kuas ukuran 6" onChange={(e) => setDraft({ ...draft, nama: e.target.value })} /></Field>
              <Field label="Kategori"><KategoriInput value={draft.kategori} opsi={opsiKategori} onChange={(v) => setDraft({ ...draft, kategori: v })} /></Field>
              <Field label="Jumlah"><Input type="number" min="1" value={draft.jumlah} onChange={(e) => setDraft({ ...draft, jumlah: e.target.value })} /></Field>
              <Field label="Satuan"><Input value={draft.satuan} placeholder="buah / pak / set" onChange={(e) => setDraft({ ...draft, satuan: e.target.value })} /></Field>
              <Field label="Kondisi">
                <Select value={draft.kondisi} onChange={(e) => setDraft({ ...draft, kondisi: e.target.value })}>
                  {KONDISI.map((k) => <option key={k}>{k}</option>)}
                </Select>
              </Field>
              <Field label="Lokasi"><Input value={draft.lokasi} placeholder="mis. Lemari A" onChange={(e) => setDraft({ ...draft, lokasi: e.target.value })} /></Field>
              <div className="flex items-end col-span-2"><Btn variant="ochre" icon={Plus} onClick={add}>Tambah Barang</Btn></div>
            </div>
          </Card>

          <div className="grid grid-cols-2 gap-2">
            <Field label="Filter kategori">
              <Select value={fKategori} onChange={(e) => setFKategori(e.target.value)}>
                <option value="Semua">Semua kategori</option>
                {opsiKategori.map((k) => <option key={k} value={k}>{k}</option>)}
              </Select>
            </Field>
            <Field label="Cari"><SearchBox value={q} onChange={(e) => setQ(e.target.value)} placeholder="kode / nama / lokasi" /></Field>
          </div>

          {shown.length === 0 ? (
            <Empty text={inventaris.length === 0 ? "Belum ada barang. Tambahkan barang pertama lewat form di atas." : "Tidak ada barang yang cocok."} />
          ) : (
            <div className="overflow-x-auto rounded-md" style={{ border: `1px solid ${C.line}` }}>
              <table className="w-full text-sm font-body" style={{ background: C.card }}>
                <thead><tr style={{ background: C.paperAlt }}>
                  {["Kode", "Nama", "Kategori", "Jumlah", "Satuan", "Kondisi", "Lokasi", "Tersedia", ""].map((h) => (
                    <th key={h} className="text-left px-3 py-2 font-medium whitespace-nowrap" style={{ color: C.inkSoft }}>{h}</th>
                  ))}
                </tr></thead>
                <tbody>
                  {shown.map((row) => {
                    const ed = editId === row.id;
                    const tersedia = Number(row.jumlah || 0) - (dipinjamMap[row.id] || 0);
                    return (
                      <tr key={row.id} style={{ borderTop: `1px solid ${C.lineSoft}` }}>
                        <td className="px-3 py-2 font-mono text-xs whitespace-nowrap" style={{ color: C.inkSoft }}>{row.kode || "—"}</td>
                        <td className="px-3 py-2 min-w-[140px]">{ed ? <Input value={editDraft.nama} onChange={(e) => setEditDraft({ ...editDraft, nama: e.target.value })} /> : row.nama}</td>
                        <td className="px-3 py-2 min-w-[150px]">{ed ? <KategoriInput value={editDraft.kategori} opsi={opsiKategori} onChange={(v) => setEditDraft({ ...editDraft, kategori: v })} /> : row.kategori}</td>
                        <td className="px-3 py-2 font-mono w-24">{ed ? <Input type="number" min="0" value={editDraft.jumlah} onChange={(e) => setEditDraft({ ...editDraft, jumlah: e.target.value })} /> : row.jumlah}</td>
                        <td className="px-3 py-2 w-24">{ed ? <Input value={editDraft.satuan} onChange={(e) => setEditDraft({ ...editDraft, satuan: e.target.value })} /> : row.satuan}</td>
                        <td className="px-3 py-2 min-w-[120px]">
                          {ed ? (
                            <Select value={editDraft.kondisi} onChange={(e) => setEditDraft({ ...editDraft, kondisi: e.target.value })}>
                              {KONDISI.map((k) => <option key={k}>{k}</option>)}
                            </Select>
                          ) : <Badge tone={row.kondisi === "Baik" ? "teal" : row.kondisi === "Rusak Ringan" ? "ochre" : "rust"}>{row.kondisi || "—"}</Badge>}
                        </td>
                        <td className="px-3 py-2 min-w-[110px]">{ed ? <Input value={editDraft.lokasi} onChange={(e) => setEditDraft({ ...editDraft, lokasi: e.target.value })} /> : (row.lokasi || <span style={{ color: C.line }}>—</span>)}</td>
                        <td className="px-3 py-2"><Badge tone={tersedia <= 0 ? "rust" : "teal"}>{tersedia}/{row.jumlah}</Badge></td>
                        <td className="px-3 py-2">
                          <div className="flex gap-1 justify-end">
                            {ed ? (
                              <><Btn variant="ochre" icon={Check} onClick={saveEdit}>Simpan</Btn><Btn icon={X} onClick={() => { setEditId(null); setEditDraft(null); }} /></>
                            ) : (
                              <><Btn icon={Pencil} onClick={() => startEdit(row)} /><Btn variant="danger" icon={Trash2} onClick={() => remove(row)} /></>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {tab === "riwayat" && (
        <>
          <div className="grid grid-cols-2 gap-2">
            <Field label="Jenis aksi">
              <Select value={fAksi} onChange={(e) => setFAksi(e.target.value)}>
                <option value="Semua">Semua aksi</option>
                {AKSI_LIST.map((a) => <option key={a}>{a}</option>)}
              </Select>
            </Field>
            <Field label="Cari"><SearchBox value={qLog} onChange={(e) => setQLog(e.target.value)} placeholder="nama barang / keterangan / petugas" /></Field>
          </div>

          {logShown.length === 0 ? (
            <Empty text={invlog.length === 0 ? "Belum ada riwayat. Setiap barang yang ditambah, diubah, atau dihapus mulai sekarang akan tercatat di sini." : "Tidak ada riwayat yang cocok."} />
          ) : (
            <div className="overflow-x-auto rounded-md" style={{ border: `1px solid ${C.line}` }}>
              <table className="w-full text-sm font-body" style={{ background: C.card }}>
                <thead><tr style={{ background: C.paperAlt }}>
                  {["Waktu", "Aksi", "Barang", "Jumlah", "Perubahan", "Oleh"].map((h) => (
                    <th key={h} className="text-left px-3 py-2 font-medium whitespace-nowrap" style={{ color: C.inkSoft }}>{h}</th>
                  ))}
                </tr></thead>
                <tbody>
                  {logShown.map((l) => (
                    <tr key={l.id} style={{ borderTop: `1px solid ${C.lineSoft}`, background: AKSI_FILL[l.aksi] ? AKSI_FILL[l.aksi] + "55" : "transparent" }}>
                      <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">{fmtWaktu(l.waktu)}</td>
                      <td className="px-3 py-2"><Badge tone={AKSI_TONE[l.aksi] || "ink"}>{l.aksi}</Badge></td>
                      <td className="px-3 py-2">
                        <p style={{ color: C.ink }}>{l.nama}</p>
                        <p className="font-mono text-[10px]" style={{ color: C.inkSoft }}>{l.kode}{l.kategori ? ` · ${l.kategori}` : ""}</p>
                      </td>
                      <td className="px-3 py-2 font-mono text-xs whitespace-nowrap">{l.sebelum} → {l.sesudah}</td>
                      <td className="px-3 py-2 text-xs" style={{ color: C.inkSoft }}>{l.detail || "—"}</td>
                      <td className="px-3 py-2 text-xs whitespace-nowrap">{l.oleh || "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </div>
  );
}

export default InventarisView;
