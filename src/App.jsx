import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  LayoutDashboard, Users, Package, ArrowLeftRight, Wallet,
  CalendarDays, CalendarRange, Plus, Pencil, Trash2, Check, X, Clock, AlertTriangle,
  Loader2, Menu, ChevronLeft, ChevronRight, ClipboardCheck, LogOut,
  Receipt, TrendingUp
} from "lucide-react";
import { doc, setDoc, onSnapshot } from "firebase/firestore";
import { db } from "./firebase.js";
import Login from "./Login.jsx";
import InstallButton from "./InstallButton.jsx";
import TransaksiView from "./Transaksi.jsx";
import { InventarisView, autoSyncInventaris } from "./Inventaris.jsx";
import KasRincian, { hitungKasTotal } from "./KasRincian.jsx";
import KalenderView, { KATEGORI_NAMA, autoSyncKalender } from "./Kalender.jsx";
import { BarMasukKeluar, LineSaldo, DonutKebutuhan, Legend, KAS_COLOR } from "./Charts.jsx";
import { buildFinance, DANA_DARURAT, monthOf, setoranByMetode, saldoSaatIni } from "./finance.js";
import {
  C, FONTS, MONTHS_ID, todayISO, uid, rupiah, monthKeyLabel, generateMonthRange,
  Btn, Field, Input, Select, Card, Empty, Badge, SearchBox,
} from "./ui.jsx";
import logo from "./assets/logo-256.png";

const SEED_INVENTARIS = [
  ["Kain kanvas","Bahan",8,"lembar"],["Kain satin putih","Bahan",2,"lembar"],
  ["Kain kostum","Bahan",13,"lembar"],["Double tip","Alat Tulis/Lem",1,"buah"],
  ["Gunting","Alat",2,"buah"],["Selotip busa","Alat Tulis/Lem",1,"buah"],
  ["Benang senar","Bahan Kerajinan",1,"gulung"],["Lem stik","Alat Tulis/Lem",1,"buah"],
  ["Lem fox","Alat Tulis/Lem",2,"pack"],["Benang wol merah","Bahan Kerajinan",1,"gulung"],
  ["Nail glue","Alat Tulis/Lem",1,"pack"],["Kantong plastik kecil","Perlengkapan",1,"pack"],
  ["Benang kasur","Bahan Kerajinan",1,"gulung"],["Lampu lilin","Properti",3,"buah"],
  ["Tutup minuman","Bahan Kerajinan",1,"pack"],["Kuas","Alat Lukis",13,"buah"],
  ["Krayon","Alat Lukis",1,"pak"],["Tutup tepak","Perlengkapan",3,"buah"],
  ["Palet","Alat Lukis",1,"buah"],["Payung","Properti",1,"buah"],
  ["Penghapus papan tulis","Alat Tulis",1,"buah"],["Acrylic cat","Alat Lukis",1,"pak"],
  ["Dusgrib dan seisinya","Perlengkapan",1,"set"],["Washi tape","Alat Tulis/Lem",1,"pak"],
  ["Spidol Flamingo","Alat Tulis",1,"pak"],["Gayung","Perlengkapan",1,"buah"],
  ["Pensil warna","Alat Lukis",1,"pak"],["Hand sanitizer","Perlengkapan",1,"botol"],
  ["HVS","Alat Tulis",1,"pak"],["Water color paper","Bahan",1,"pak"],
  ["Kertas warna dan kokoru","Bahan",1,"pak"],["Keranjang","Perlengkapan",1,"buah"],
  ["Container kecil","Perlengkapan",1,"buah"],["Container besar","Perlengkapan",1,"buah"],
  ["Pemotong kertas","Alat",1,"buah"],["Pemotong kertas kecil","Alat",1,"buah"],
  ["Peralatan clay pahat","Alat Kerajinan",1,"pak"],["Clay","Bahan Kerajinan",1,"pak"],
  ["Pilox","Alat Lukis",3,"buah"],["Cat minyak","Alat Lukis",1,"plastik"],
  ["Stand lukis","Properti",4,"buah"],["Pasir warna","Bahan Kerajinan",1,"plastik"],
  ["Lukisan cardboard","Karya Seni",11,"buah"],["Lukisan canvas","Karya Seni",32,"buah"],
  ["Lukisan kaca","Karya Seni",1,"buah"],
].map(([nama, kategori, jumlah, satuan], i) => ({
  id: uid(), kode: `INV-${String(i + 1).padStart(3, "0")}`, nama, kategori,
  jumlah, satuan, kondisi: "Baik", lokasi: "", catatan: "",
}));

const DEFAULT_KAS = { config: { startMonth: "2026-08", endMonth: "2027-04" }, setoran: {}, bulanan: {} };

/* ---------------------------------------------------------
   STORAGE HOOK — Firestore realtime, semua data bersama
   supaya kasub/wakasub/humas lihat data yang sama, live.
--------------------------------------------------------- */
const KEYS = { anggota: "sr-anggota", inventaris: "sr-inventaris", peminjaman: "sr-peminjaman", kas: "sr-kas", agenda: "sr-agenda", absensi: "sr-absensi", transaksi: "sr-transaksi", invlog: "sr-invlog" };
const COLLECTION = "subrupa-data";

function useSharedStore() {
  const [data, setData] = useState({ anggota: [], inventaris: [], peminjaman: [], kas: DEFAULT_KAS, agenda: [], absensi: {}, transaksi: [], invlog: [] });
  const [loaded, setLoaded] = useState({});
  const [error, setError] = useState(null);

  useEffect(() => {
    const unsubs = Object.keys(KEYS).map((k) => {
      const ref = doc(db, COLLECTION, KEYS[k]);
      return onSnapshot(
        ref,
        (snap) => {
          if (snap.exists() && snap.data().json) {
            setData((prev) => ({ ...prev, [k]: JSON.parse(snap.data().json) }));
          } else if (k === "inventaris") {
            setData((prev) => ({ ...prev, inventaris: SEED_INVENTARIS }));
            setDoc(ref, { json: JSON.stringify(SEED_INVENTARIS) }).catch(() => {});
          }
          setLoaded((prev) => ({ ...prev, [k]: true }));
          setError(null);
        },
        (e) => { setError("Gagal konek ke Firebase. Cek koneksi internet / konfigurasi."); setLoaded((prev) => ({ ...prev, [k]: true })); }
      );
    });
    return () => unsubs.forEach((u) => u());
  }, []);

  const loading = Object.keys(KEYS).some((k) => !loaded[k]);

  const save = useCallback(async (key, value) => {
    setData((prev) => ({ ...prev, [key]: value }));
    try {
      await setDoc(doc(db, COLLECTION, KEYS[key]), { json: JSON.stringify(value) });
      setError(null);
    } catch (e) { setError(`Gagal menyimpan ${key}. Cek koneksi.`); }
  }, []);

  return { data, save, loading, error };
}

/* ---------------------------------------------------------
   GENERIC CRUD SECTION (Anggota, Pengurus, Agenda)
--------------------------------------------------------- */
function emptyRow(columns) {
  const o = {};
  columns.forEach((c) => (o[c.key] = c.default ?? ""));
  return o;
}
function CrudSection({ title, subtitle, icon: Icon, columns, rows, onChange, extraCol, sortKey }) {
  const [draft, setDraft] = useState(emptyRow(columns));
  const [editId, setEditId] = useState(null);
  const [editDraft, setEditDraft] = useState(null);
  const [q, setQ] = useState("");

  const sorted = useMemo(() => {
    if (!sortKey) return rows;
    return [...rows].sort((a, b) => String(a[sortKey] || "").localeCompare(String(b[sortKey] || "")));
  }, [rows, sortKey]);

  const shown = useMemo(() => {
    if (!q.trim()) return sorted;
    const needle = q.trim().toLowerCase();
    return sorted.filter((row) => columns.some((c) => String(row[c.key] || "").toLowerCase().includes(needle)));
  }, [sorted, q, columns]);

  function add() {
    if (!draft[columns[0].key]) return;
    onChange([...rows, { id: uid(), ...draft }]);
    setDraft(emptyRow(columns));
  }
  function startEdit(row) { setEditId(row.id); setEditDraft({ ...row }); }
  function saveEdit() { onChange(rows.map((r) => (r.id === editId ? editDraft : r))); setEditId(null); }
  function remove(id) { onChange(rows.filter((r) => r.id !== id)); }

  function renderInput(col, val, setVal) {
    if (col.type === "select") return <Select value={val} onChange={(e) => setVal(e.target.value)}><option value="">—</option>{col.options.map((o) => <option key={o} value={o}>{o}</option>)}</Select>;
    return <Input type={col.type || "text"} value={val} placeholder={col.label} onChange={(e) => setVal(e.target.value)} />;
  }

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Icon size={20} style={{ color: C.ochre }} />
          <div>
            <h2 className="font-display text-xl" style={{ color: C.ink }}>{title}</h2>
            <p className="font-body text-xs" style={{ color: C.inkSoft }}>{subtitle}</p>
          </div>
        </div>
        <div className="w-full sm:w-56"><SearchBox value={q} onChange={(e) => setQ(e.target.value)} placeholder={`Cari ${title.toLowerCase()}...`} /></div>
      </div>

      <Card>
        <div className={`grid gap-2 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-${columns.length + 1}`}>
          {columns.map((c) => <Field key={c.key} label={c.label}>{renderInput(c, draft[c.key], (v) => setDraft({ ...draft, [c.key]: v }))}</Field>)}
          <div className="flex items-end col-span-2 sm:col-span-1"><Btn variant="ochre" icon={Plus} onClick={add}>Tambah</Btn></div>
        </div>
      </Card>

      {shown.length === 0 ? (
        <Empty text={rows.length === 0 ? `Belum ada data. Tambahkan ${title.toLowerCase()} pertama lewat form di atas.` : `Tidak ada ${title.toLowerCase()} yang cocok dengan pencarian.`} />
      ) : (
        <div className="overflow-x-auto rounded-md" style={{ border: `1px solid ${C.line}` }}>
          <table className="w-full text-sm font-body" style={{ background: C.card }}>
            <thead><tr style={{ background: C.paperAlt }}>
              <th className="text-left px-3 py-2 font-medium w-10" style={{ color: C.inkSoft }}>No</th>
              {columns.map((c) => <th key={c.key} className="text-left px-3 py-2 font-medium" style={{ color: C.inkSoft }}>{c.label}</th>)}
              {extraCol && <th className="text-left px-3 py-2 font-medium" style={{ color: C.inkSoft }}>{extraCol.label}</th>}
              <th className="px-3 py-2"></th>
            </tr></thead>
            <tbody>
              {shown.map((row, i) => (
                <tr key={row.id} style={{ borderTop: `1px solid ${C.lineSoft}` }}>
                  <td className="px-3 py-2 font-mono text-xs" style={{ color: C.inkSoft }}>{i + 1}</td>
                  {columns.map((c) => (
                    <td key={c.key} className="px-3 py-2">
                      {editId === row.id ? renderInput(c, editDraft[c.key], (v) => setEditDraft({ ...editDraft, [c.key]: v })) : (row[c.key] || <span style={{ color: C.line }}>—</span>)}
                    </td>
                  ))}
                  {extraCol && <td className="px-3 py-2">{extraCol.render(row)}</td>}
                  <td className="px-3 py-2">
                    <div className="flex gap-1 justify-end">
                      {editId === row.id ? (
                        <><Btn variant="ochre" icon={Check} onClick={saveEdit}>Simpan</Btn><Btn icon={X} onClick={() => setEditId(null)}>Batal</Btn></>
                      ) : (
                        <><Btn icon={Pencil} onClick={() => startEdit(row)} /><Btn variant="danger" icon={Trash2} onClick={() => remove(row.id)} /></>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   PEMINJAMAN
--------------------------------------------------------- */
function PeminjamanView({ peminjaman, setPeminjaman, inventaris, anggota }) {
  const [form, setForm] = useState({ barangId: "", jumlah: 1, namaPeminjam: "", keperluan: "", rencanaKembali: "" });
  const [kembaliFor, setKembaliFor] = useState(null);
  const [kondisiKembali, setKondisiKembali] = useState("Baik");

  const dipinjamMap = useMemo(() => {
    const m = {};
    peminjaman.filter((p) => p.status === "Dipinjam").forEach((p) => { m[p.barangId] = (m[p.barangId] || 0) + Number(p.jumlah || 0); });
    return m;
  }, [peminjaman]);

  function submit() {
    if (!form.barangId || !form.namaPeminjam) return;
    setPeminjaman([...peminjaman, { id: uid(), ...form, tglPinjam: todayISO(), tglKembaliAktual: "", status: "Menunggu", kondisiKembali: "" }]);
    setForm({ barangId: "", jumlah: 1, namaPeminjam: "", keperluan: "", rencanaKembali: "" });
  }
  function approve(id) { setPeminjaman(peminjaman.map((p) => (p.id === id ? { ...p, status: "Dipinjam", tglPinjam: todayISO() } : p))); }
  function tolak(id) { setPeminjaman(peminjaman.map((p) => (p.id === id ? { ...p, status: "Ditolak" } : p))); }
  function confirmKembali() {
    setPeminjaman(peminjaman.map((p) => (p.id === kembaliFor ? { ...p, status: "Dikembalikan", tglKembaliAktual: todayISO(), kondisiKembali } : p)));
    setKembaliFor(null); setKondisiKembali("Baik");
  }

  const barangName = (id) => inventaris.find((b) => b.id === id)?.nama || "—";
  const isTerlambat = (p) => p.status === "Dipinjam" && p.rencanaKembali && p.rencanaKembali < todayISO();

  const sorted = [...peminjaman].sort((a, b) => (b.tglPinjam || "").localeCompare(a.tglPinjam || ""));

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <ArrowLeftRight size={20} style={{ color: C.ochre }} />
        <div><h2 className="font-display text-xl" style={{ color: C.ink }}>Peminjaman</h2>
        <p className="font-body text-xs" style={{ color: C.inkSoft }}>Ajukan &amp; kelola peminjaman barang inventaris</p></div>
      </div>

      <Card>
        <div className="grid grid-cols-2 md:grid-cols-5 gap-2 items-end">
          <Field label="Barang">
            <Select value={form.barangId} onChange={(e) => setForm({ ...form, barangId: e.target.value })}>
              <option value="">Pilih barang</option>
              {inventaris.map((b) => { const tersedia = Number(b.jumlah) - (dipinjamMap[b.id] || 0); return <option key={b.id} value={b.id} disabled={tersedia <= 0}>{b.nama} ({tersedia} tersedia)</option>; })}
            </Select>
          </Field>
          <Field label="Jumlah"><Input type="number" min="1" value={form.jumlah} onChange={(e) => setForm({ ...form, jumlah: e.target.value })} /></Field>
          <Field label="Peminjam">
            <Input value={form.namaPeminjam} onChange={(e) => setForm({ ...form, namaPeminjam: e.target.value })} placeholder="Nama peminjam" />
          </Field>
          <Field label="Rencana Kembali"><Input type="date" value={form.rencanaKembali} onChange={(e) => setForm({ ...form, rencanaKembali: e.target.value })} /></Field>
          <Btn variant="ochre" icon={Plus} onClick={submit}>Ajukan</Btn>
        </div>
        <div className="mt-2"><Field label="Keperluan"><Input value={form.keperluan} onChange={(e) => setForm({ ...form, keperluan: e.target.value })} placeholder="mis. properti pameran" /></Field></div>
      </Card>

      {sorted.length === 0 ? <Empty text="Belum ada pengajuan peminjaman." /> : (
        <div className="overflow-x-auto rounded-md" style={{ border: `1px solid ${C.line}` }}>
          <table className="w-full text-sm font-body" style={{ background: C.card }}>
            <thead><tr style={{ background: C.paperAlt }}>
              {["Barang","Jml","Peminjam","Keperluan","Rencana Kembali","Status","Aksi"].map((h) => <th key={h} className="text-left px-3 py-2 font-medium" style={{ color: C.inkSoft }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {sorted.map((p) => (
                <tr key={p.id} style={{ borderTop: `1px solid ${C.lineSoft}` }}>
                  <td className="px-3 py-2">{barangName(p.barangId)}</td>
                  <td className="px-3 py-2 font-mono">{p.jumlah}</td>
                  <td className="px-3 py-2">{p.namaPeminjam}</td>
                  <td className="px-3 py-2" style={{ color: C.inkSoft }}>{p.keperluan || "—"}</td>
                  <td className="px-3 py-2 font-mono text-xs">{p.rencanaKembali || "—"}</td>
                  <td className="px-3 py-2">
                    {isTerlambat(p) ? <Badge tone="rust">Terlambat</Badge> :
                     p.status === "Dipinjam" ? <Badge tone="ochre">Dipinjam</Badge> :
                     p.status === "Menunggu" ? <Badge tone="ink">Menunggu</Badge> :
                     p.status === "Dikembalikan" ? <Badge tone="teal">Dikembalikan</Badge> : <Badge tone="rust">Ditolak</Badge>}
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex gap-1 justify-end">
                      {p.status === "Menunggu" && <><Btn variant="ochre" icon={Check} onClick={() => approve(p.id)}>Setujui</Btn><Btn variant="danger" icon={X} onClick={() => tolak(p.id)}>Tolak</Btn></>}
                      {p.status === "Dipinjam" && <Btn variant="ghost" onClick={() => setKembaliFor(p.id)}>Kembalikan</Btn>}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {kembaliFor && (
        <div className="fixed inset-0 flex items-center justify-center z-50" style={{ background: "rgba(33,28,22,0.4)" }}>
          <Card className="w-80">
            <h3 className="font-display text-lg mb-3" style={{ color: C.ink }}>Konfirmasi Pengembalian</h3>
            <Field label="Kondisi barang saat kembali">
              <Select value={kondisiKembali} onChange={(e) => setKondisiKembali(e.target.value)}>
                <option>Baik</option><option>Rusak Ringan</option><option>Rusak Berat</option><option>Hilang</option>
              </Select>
            </Field>
            <div className="flex gap-2 mt-4 justify-end">
              <Btn onClick={() => setKembaliFor(null)}>Batal</Btn>
              <Btn variant="ochre" icon={Check} onClick={confirmKembali}>Konfirmasi</Btn>
            </div>
          </Card>
        </div>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   KAS
--------------------------------------------------------- */
const IURAN_MINGGUAN = 3000;
// Pengurus tidak ikut dalam peringkat "anggota tersemangat"
const PENGURUS_NAMA = ["Zahra Auliya", "Siti Rohani (Hani)", "Asrina Febry Az Zahro (Febry)"];
const normNama = (s) => (s || "").toLowerCase().replace(/\s+/g, " ").trim();

function MetodePills({ value, onChange }) {
  return (
    <div className="flex gap-1 mt-1" title={value ? "" : "Belum ditandai — pilih Cash atau QRIS"}>
      {[["cash", "Cash", C.teal], ["qris", "QRIS", C.ochre]].map(([k, label, col]) => {
        const on = value === k;
        return (
          <button key={k} type="button" onClick={() => onChange(k)}
            className="font-mono text-[10px] px-1.5 py-0.5 rounded-full border transition-opacity hover:opacity-80"
            style={on ? { background: col, color: "#fff", borderColor: col } : { background: "transparent", color: C.inkSoft, borderColor: C.line }}>
            {label}
          </button>
        );
      })}
    </div>
  );
}

function KasView({ kas, setKas, anggota, transaksi }) {
  const months = useMemo(() => generateMonthRange(kas.config.startMonth, kas.config.endMonth), [kas.config]);
  const [tab, setTab] = useState("mingguan");
  const [monthIdx, setMonthIdx] = useState(() => {
    const idx = months.indexOf(months.find((m) => m >= (todayISO().slice(0, 7))));
    return idx >= 0 ? idx : 0;
  });
  const monthKey = months[monthIdx] || months[0];
  const [qAnggota, setQAnggota] = useState("");
  const [qBulan, setQBulan] = useState("");

  function setStatus(anggotaId, week, value) {
    const setoran = { ...kas.setoran };
    setoran[anggotaId] = { ...(setoran[anggotaId] || {}) };
    setoran[anggotaId][monthKey] = { ...(setoran[anggotaId][monthKey] || {}) };
    setoran[anggotaId][monthKey][week] = value;
    // Setoran baru otomatis ditandai Cash kalau belum ada metodenya (bisa diganti ke QRIS)
    let metode = kas.metode;
    if (Number(value) > 0 && !kas.metode?.[anggotaId]?.[monthKey]?.[week]) {
      metode = { ...(kas.metode || {}) };
      metode[anggotaId] = { ...(metode[anggotaId] || {}) };
      metode[anggotaId][monthKey] = { ...(metode[anggotaId][monthKey] || {}), [week]: "cash" };
    }
    setKas({ ...kas, setoran, ...(metode ? { metode } : {}) });
  }
  function setMetode(anggotaId, week, metodeBayar) {
    const metode = { ...(kas.metode || {}) };
    metode[anggotaId] = { ...(metode[anggotaId] || {}) };
    metode[anggotaId][monthKey] = { ...(metode[anggotaId][monthKey] || {}), [week]: metodeBayar };
    setKas({ ...kas, metode });
  }
  function setBulanan(key, field, value) {
    const bulanan = { ...kas.bulanan, [key]: { ...(kas.bulanan[key] || {}), [field]: value } };
    setKas({ ...kas, bulanan });
  }
  function setConfig(field, value) { setKas({ ...kas, config: { ...kas.config, [field]: value } }); }

  const monthlyMasukAnggota = (key) => {
    let total = 0;
    anggota.forEach((a) => {
      const weeks = kas.setoran[a.id]?.[key] || {};
      total += Object.values(weeks).reduce((s, v) => s + (Number(v) || 0), 0);
    });
    return total;
  };

  const finance = useMemo(() => buildFinance({ kas, anggota, transaksi }), [kas, anggota, transaksi]);
  const rekapRows = finance.rows;
  const metodeBulan = useMemo(() => setoranByMetode(kas, anggota, monthKey), [kas, anggota, monthKey]);
  const kasTotal = useMemo(() => hitungKasTotal(kas, anggota), [kas, anggota]);
  // saldo kas saat ini setelah pengeluaran (tidak termasuk dana darurat yang disimpan terpisah)
  const saldoKas = saldoSaatIni({ kas, anggota, transaksi, today: todayISO() }) - DANA_DARURAT;

  const anggotaShown = useMemo(() => {
    if (!qAnggota.trim()) return anggota;
    const needle = qAnggota.trim().toLowerCase();
    return anggota.filter((a) => (a.nama || "").toLowerCase().includes(needle));
  }, [anggota, qAnggota]);

  const rekapShown = useMemo(() => {
    if (!qBulan.trim()) return rekapRows;
    const needle = qBulan.trim().toLowerCase();
    return rekapRows.filter((r) => monthKeyLabel(r.key).toLowerCase().includes(needle));
  }, [rekapRows, qBulan]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between flex-wrap gap-2">
        <div className="flex items-center gap-2">
          <Wallet size={20} style={{ color: C.ochre }} />
          <div><h2 className="font-display text-xl" style={{ color: C.ink }}>Kas</h2>
          <p className="font-body text-xs" style={{ color: C.inkSoft }}>Isi jumlah setoran tiap minggu secara manual (cth: {IURAN_MINGGUAN.toLocaleString("id-ID")}) &middot; periode {monthKeyLabel(months[0])} – {monthKeyLabel(months[months.length - 1])}</p></div>
        </div>
        <div className="flex gap-1">
          <Btn variant={tab === "mingguan" ? "ochre" : "ghost"} onClick={() => setTab("mingguan")}>Setoran Mingguan</Btn>
          <Btn variant={tab === "bulanan" ? "ochre" : "ghost"} onClick={() => setTab("bulanan")}>Rekap Bulanan</Btn>
          <Btn variant={tab === "config" ? "ochre" : "ghost"} onClick={() => setTab("config")}>Periode</Btn>
        </div>
      </div>

      <div className="flex flex-col gap-2">
        <p className="font-body text-xs font-medium uppercase tracking-wider" style={{ color: C.inkSoft }}>Total keseluruhan</p>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <Card className="!p-3">
            <p className="font-body text-[11px]" style={{ color: C.inkSoft }}>Total Kas (saldo)</p>
            <p className="font-mono text-base md:text-lg mt-0.5" style={{ color: saldoKas < 0 ? C.rust : KAS_COLOR }}>{rupiah(saldoKas)}</p>
            <p className="font-body text-[10px] mt-0.5" style={{ color: C.inkSoft }}>setelah dikurangi pengeluaran</p>
          </Card>
          <Card className="!p-3">
            <p className="font-body text-[11px]" style={{ color: C.inkSoft }}>Total Kas Cash</p>
            <p className="font-mono text-base md:text-lg mt-0.5" style={{ color: C.teal }}>{rupiah(kasTotal.all.cash)}</p>
            <p className="font-body text-[10px] mt-0.5" style={{ color: C.inkSoft }}>semua bulan</p>
          </Card>
          <Card className="!p-3">
            <p className="font-body text-[11px]" style={{ color: C.inkSoft }}>Total Kas QRIS</p>
            <p className="font-mono text-base md:text-lg mt-0.5" style={{ color: C.ochre }}>{rupiah(kasTotal.all.qris)}</p>
            <p className="font-body text-[10px] mt-0.5" style={{ color: C.inkSoft }}>semua bulan</p>
          </Card>
        </div>
        <p className="font-body text-[11px]" style={{ color: C.inkSoft }}>
          Saldo = setoran anggota + pemasukan lain − pengeluaran (sampai hari ini), belum termasuk dana darurat {rupiah(DANA_DARURAT)}. Cash &amp; QRIS dihitung dari setoran anggota saja.
          {kasTotal.all.belum > 0 ? ` Ada setoran ${rupiah(kasTotal.all.belum)} yang belum ditandai Cash/QRIS.` : ""}
        </p>
      </div>

      {tab === "config" && (
        <Card>
          <div className="grid grid-cols-2 gap-3 max-w-sm">
            <Field label="Bulan Mulai"><Input type="month" value={kas.config.startMonth} onChange={(e) => setConfig("startMonth", e.target.value)} /></Field>
            <Field label="Bulan Selesai"><Input type="month" value={kas.config.endMonth} onChange={(e) => setConfig("endMonth", e.target.value)} /></Field>
          </div>
          <p className="font-body text-xs mt-2" style={{ color: C.inkSoft }}>Ubah rentang ini kapan saja — daftar minggu &amp; rekap bulanan otomatis menyesuaikan, tidak perlu tambah kolom manual.</p>
        </Card>
      )}

      {tab === "mingguan" && (
        <>
          {anggota.length === 0 ? <Empty text="Tambahkan anggota dulu di menu Anggota sebelum mencatat setoran kas." /> : (
            <>
              <div className="flex items-center justify-between flex-wrap gap-2">
                <div className="flex items-center gap-2">
                  <Btn icon={ChevronLeft} onClick={() => setMonthIdx(Math.max(0, monthIdx - 1))} />
                  <span className="font-display text-lg px-2" style={{ color: C.ink }}>{monthKeyLabel(monthKey)}</span>
                  <Btn icon={ChevronRight} onClick={() => setMonthIdx(Math.min(months.length - 1, monthIdx + 1))} />
                </div>
                <div className="w-full sm:w-56"><SearchBox value={qAnggota} onChange={(e) => setQAnggota(e.target.value)} placeholder="Cari anggota..." /></div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  ["Cash", metodeBulan.cash, C.teal],
                  ["QRIS", metodeBulan.qris, C.ochre],
                  ["Total Setoran", metodeBulan.cash + metodeBulan.qris + metodeBulan.belum, C.ink],
                ].map(([label, val, col]) => (
                  <Card key={label} className="!p-3">
                    <p className="font-body text-[11px]" style={{ color: C.inkSoft }}>{label} · {monthKeyLabel(monthKey)}</p>
                    <p className="font-mono text-sm md:text-base mt-0.5" style={{ color: col }}>{rupiah(val)}</p>
                  </Card>
                ))}
                {metodeBulan.belum > 0 && (
                  <Card className="!p-3">
                    <p className="font-body text-[11px]" style={{ color: C.inkSoft }}>Belum ditandai</p>
                    <p className="font-mono text-sm md:text-base mt-0.5" style={{ color: C.rust }}>{rupiah(metodeBulan.belum)}</p>
                    <p className="font-body text-[10px] mt-0.5" style={{ color: C.inkSoft }}>pilih Cash/QRIS di tiap setoran</p>
                  </Card>
                )}
              </div>
              {anggotaShown.length === 0 ? <Empty text="Tidak ada anggota yang cocok dengan pencarian." /> : (
              <div className="overflow-x-auto rounded-md" style={{ border: `1px solid ${C.line}` }}>
                <table className="w-full text-sm font-body" style={{ background: C.card }}>
                  <thead><tr style={{ background: C.paperAlt }}>
                    <th className="text-left px-3 py-2 font-medium w-10" style={{ color: C.inkSoft }}>No</th>
                    <th className="text-left px-3 py-2 font-medium" style={{ color: C.inkSoft }}>Anggota</th>
                    {[1, 2, 3, 4].map((w) => <th key={w} className="text-left px-2 py-2 font-medium whitespace-nowrap" style={{ color: C.inkSoft }}>Mgu {w}</th>)}
                    <th className="text-left px-3 py-2 font-medium whitespace-nowrap" style={{ color: C.inkSoft }}>Total Bayar</th>
                  </tr></thead>
                  <tbody>
                    {anggotaShown.map((a, i) => {
                      const weeks = kas.setoran[a.id]?.[monthKey] || {};
                      const bayarAnggota = Object.values(kas.setoran[a.id] || {}).reduce((s, wk) => s + Object.values(wk).reduce((ss, v) => ss + (Number(v) || 0), 0), 0);
                      return (
                        <tr key={a.id} style={{ borderTop: `1px solid ${C.lineSoft}` }}>
                          <td className="px-3 py-2 font-mono text-xs" style={{ color: C.inkSoft }}>{i + 1}</td>
                          <td className="px-3 py-2">{a.nama}</td>
                          {[1, 2, 3, 4].map((w) => (
                            <td key={w} className="px-2 py-2 min-w-[96px]">
                              <Input type="number" min="0" placeholder="0" value={weeks[w] || ""} onChange={(e) => setStatus(a.id, w, e.target.value)} />
                              {Number(weeks[w]) > 0 && <MetodePills value={kas.metode?.[a.id]?.[monthKey]?.[w]} onChange={(m) => setMetode(a.id, w, m)} />}
                            </td>
                          ))}
                          <td className="px-3 py-2 font-mono text-xs">{rupiah(bayarAnggota)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              )}
            </>
          )}
        </>
      )}

      {tab === "mingguan" && anggota.length > 0 && <KasRincian kas={kas} anggota={anggota} today={todayISO()} />}

      {tab === "bulanan" && (
        <>
        <Card className="!py-3">
          <p className="font-body text-xs" style={{ color: C.inkSoft }}>
            Kolom <b>Transaksi</b> terisi otomatis dari menu Transaksi. Kolom <b>Penyesuaian</b> dipakai kalau ada angka lama atau koreksi yang tidak punya catatan transaksi.
          </p>
        </Card>
        <div className="flex justify-end"><div className="w-full sm:w-56"><SearchBox value={qBulan} onChange={(e) => setQBulan(e.target.value)} placeholder="Cari bulan..." /></div></div>
        {rekapShown.length === 0 ? <Empty text="Tidak ada bulan yang cocok dengan pencarian." /> : (
        <div className="overflow-x-auto rounded-md" style={{ border: `1px solid ${C.line}` }}>
          <table className="w-full text-sm font-body" style={{ background: C.card }}>
            <thead><tr style={{ background: C.paperAlt }}>
              <th className="text-left px-3 py-2 font-medium w-10" style={{ color: C.inkSoft }}>No</th>
              {["Bulan","Setoran Anggota","Cash","QRIS","Belum Ditandai","Pemasukan (Transaksi)","Pengeluaran (Transaksi)","Penyesuaian Masuk","Penyesuaian Keluar","Total Masuk","Total Keluar","Saldo Bulan","Saldo Kumulatif","Bendahara/PJ"].map((h) => <th key={h} className="text-left px-3 py-2 font-medium whitespace-nowrap" style={{ color: C.inkSoft }}>{h}</th>)}
            </tr></thead>
            <tbody>
              {rekapShown.map((r, i) => (
                <tr key={r.key} style={{ borderTop: `1px solid ${C.lineSoft}` }}>
                  <td className="px-3 py-2 font-mono text-xs" style={{ color: C.inkSoft }}>{i + 1}</td>
                  <td className="px-3 py-2 whitespace-nowrap">{monthKeyLabel(r.key)}</td>
                  <td className="px-3 py-2 font-mono">{rupiah(r.masukAnggota)}</td>
                  <td className="px-3 py-2 font-mono" style={{ color: C.teal }}>{rupiah(r.setoranCash)}</td>
                  <td className="px-3 py-2 font-mono" style={{ color: C.ochre }}>{rupiah(r.setoranQris)}</td>
                  <td className="px-3 py-2 font-mono" style={{ color: r.setoranBelum ? C.rust : C.inkSoft }}>{rupiah(r.setoranBelum)}</td>
                  <td className="px-3 py-2 font-mono" style={{ color: C.teal }}>{rupiah(r.masukTrans)}</td>
                  <td className="px-3 py-2 font-mono" style={{ color: C.rust }}>{rupiah(r.keluarTrans)}</td>
                  <td className="px-2 py-2 w-24"><Input type="number" value={r.manualMasuk} onChange={(e) => setBulanan(r.key, "masukLain", e.target.value)} /></td>
                  <td className="px-2 py-2 w-24"><Input type="number" value={r.manualKeluar} onChange={(e) => setBulanan(r.key, "keluar", e.target.value)} /></td>
                  <td className="px-3 py-2 font-mono font-medium">{rupiah(r.masuk)}</td>
                  <td className="px-3 py-2 font-mono font-medium">{rupiah(r.keluar)}</td>
                  <td className="px-3 py-2 font-mono">{rupiah(r.saldoBulan)}</td>
                  <td className="px-3 py-2 font-mono font-medium" style={{ color: C.teal }}>{rupiah(r.saldoKum)}</td>
                  <td className="px-2 py-2 w-32"><Input value={r.bendahara} onChange={(e) => setBulanan(r.key, "bendahara", e.target.value)} /></td>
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

/* ---------------------------------------------------------
   DASHBOARD
--------------------------------------------------------- */
function DashboardView({ data, goto, session }) {
  const today = todayISO();
  const agendaHariIni = data.agenda.filter((a) => a.tanggal === today).sort((a, b) => (a.waktu || "").localeCompare(b.waktu || ""));
  const barangDipinjam = data.peminjaman.filter((p) => p.status === "Dipinjam");
  const totalUnitInventaris = data.inventaris.reduce((s, i) => s + (Number(i.jumlah) || 0), 0);
  const barangTerlambat = barangDipinjam.filter((p) => p.rencanaKembali && p.rencanaKembali < today);
  const pengajuanMenunggu = data.peminjaman.filter((p) => p.status === "Menunggu");

  const finance = buildFinance({ kas: data.kas, anggota: data.anggota, transaksi: data.transaksi || [] });
  const months = finance.months;
  const curMonth = months.find((m) => m >= today.slice(0, 7)) || months[months.length - 1];
  const saldoTotal = finance.totals.saldo + DANA_DARURAT;
  const saldoSekarang = saldoSaatIni({ kas: data.kas, anggota: data.anggota, transaksi: data.transaksi || [], today });

  // 3 anggota tersemangat = kehadiran (status "Hadir") terbanyak di seluruh agenda
  const pengurusSet = new Set(PENGURUS_NAMA.map(normNama));
  const topSemangat = data.anggota
    .filter((a) => !pengurusSet.has(normNama(a.nama)))
    .map((a) => {
      let hadir = 0, tercatat = 0;
      data.agenda.forEach((ag) => {
        const st = data.absensi?.[ag.id]?.[a.id]?.status;
        if (st) { tercatat++; if (st === "Hadir") hadir++; }
      });
      return { id: a.id, nama: a.nama, hadir, tercatat };
    })
    .filter((x) => x.hadir > 0)
    .sort((x, y) => y.hadir - x.hadir || (y.hadir / y.tercatat) - (x.hadir / x.tercatat) || (x.nama || "").localeCompare(y.nama || ""))
    .slice(0, 3);
  let masukBulanIni = 0;
  data.anggota.forEach((a) => {
    const weeks = data.kas.setoran[a.id]?.[curMonth] || {};
    masukBulanIni += Object.values(weeks).reduce((s, v) => s + (Number(v) || 0), 0);
  });
  const belumLunasCount = data.anggota.filter((a) => {
    const weeks = data.kas.setoran[a.id]?.[curMonth] || {};
    const total = Object.values(weeks).reduce((s, v) => s + (Number(v) || 0), 0);
    return total === 0;
  }).length;

  // Total kas anggota dari SEMUA bulan, dipecah Cash / QRIS (ikut berubah real-time)
  const kasMonthKeys = new Set();
  data.anggota.forEach((a) => Object.keys(data.kas.setoran?.[a.id] || {}).forEach((k) => kasMonthKeys.add(k)));
  let totalCash = 0, totalQris = 0, totalBelum = 0;
  kasMonthKeys.forEach((k) => {
    const m = setoranByMetode(data.kas, data.anggota, k);
    totalCash += m.cash; totalQris += m.qris; totalBelum += m.belum;
  });
  const totalKas = totalCash + totalQris + totalBelum;

  /* ---- Filter Bulan & Minggu untuk blok Keuangan ---- */
  const [filterMonth, setFilterMonth] = useState("Semua");
  const [filterWeek, setFilterWeek] = useState("Semua");
  const weekOfMonth = (tanggal) => {
    const d = Number((tanggal || "").slice(8, 10));
    if (d <= 7) return 1;
    if (d <= 14) return 2;
    if (d <= 21) return 3;
    return 4;
  };
  const rowBulanTerpilih = filterMonth !== "Semua" ? finance.rows.find((r) => r.key === filterMonth) : null;

  let keuangan; // { masuk, keluar, kasAnggota, saldo, label }
  if (filterMonth === "Semua") {
    const m = setoranByMetode(data.kas, data.anggota, curMonth);
    keuangan = { masuk: finance.totals.masuk, keluar: finance.totals.keluar, kasAnggota: masukBulanIni, saldo: saldoTotal, label: null, cash: m.cash, qris: m.qris };
  } else if (filterWeek === "Semua") {
    keuangan = {
      masuk: rowBulanTerpilih?.masuk || 0, keluar: rowBulanTerpilih?.keluar || 0,
      kasAnggota: rowBulanTerpilih?.masukAnggota || 0, saldo: (rowBulanTerpilih?.saldoKum || 0) + DANA_DARURAT,
      label: monthKeyLabel(filterMonth), cash: rowBulanTerpilih?.setoranCash || 0, qris: rowBulanTerpilih?.setoranQris || 0,
    };
  } else {
    const trans = (data.transaksi || []).filter((t) => monthOf(t.tanggal) === filterMonth && weekOfMonth(t.tanggal) === Number(filterWeek));
    const transMasuk = trans.filter((t) => (t.jenis || "Pemasukan") !== "Pengeluaran").reduce((s, t) => s + (Number(t.nominal) || 0), 0);
    const transKeluar = trans.filter((t) => t.jenis === "Pengeluaran").reduce((s, t) => s + (Number(t.nominal) || 0), 0);
    const setoranMinggu = data.anggota.reduce((s, a) => s + (Number(data.kas.setoran?.[a.id]?.[filterMonth]?.[filterWeek]) || 0), 0);
    const mm = setoranByMetode(data.kas, data.anggota, filterMonth, filterWeek);
    keuangan = {
      masuk: transMasuk + setoranMinggu, keluar: transKeluar, kasAnggota: setoranMinggu, cash: mm.cash, qris: mm.qris,
      saldo: (rowBulanTerpilih?.saldoKum || 0) + DANA_DARURAT,
      label: `${monthKeyLabel(filterMonth)} · Minggu ${filterWeek}`,
    };
  }

  const MENU_TINT = [C.lavSoft, C.ochreSoft, C.tealSoft, C.rustSoft];
  const nextAgenda = data.agenda.filter((a) => a.tanggal >= today).sort((a, b) => `${a.tanggal}${a.waktu || ""}`.localeCompare(`${b.tanggal}${b.waktu || ""}`))[0];
  // minggu kalender (Senin–Minggu) ke berapa dalam bulan ini
  const geser = (new Date(today.slice(0, 7) + "-01T00:00:00Z").getUTCDay() + 6) % 7;
  const mingguKe = Math.ceil((Number(today.slice(8, 10)) + geser) / 7);
  const jumlahMinggu = Math.ceil((new Date(Date.UTC(Number(today.slice(0, 4)), Number(today.slice(5, 7)), 0)).getUTCDate() + geser) / 7);
  const senin = new Date(today + "T00:00:00Z"); senin.setUTCDate(senin.getUTCDate() - ((senin.getUTCDay() + 6) % 7));
  const minggu = ["Sen", "Sel", "Rab", "Kam", "Jum", "Sab", "Min"].map((hari, n) => {
    const d = new Date(senin); d.setUTCDate(d.getUTCDate() + n);
    const iso = d.toISOString().slice(0, 10);
    return { hari, iso, tgl: d.getUTCDate(), jml: data.agenda.filter((a) => a.tanggal === iso).length };
  });

  return (
    <div className="flex flex-col gap-6">
      <div>
        <div className="rounded-md px-5 pt-5 pb-14 relative overflow-hidden" style={{ background: C.lavSoft }}>
          <div className="absolute rounded-full" style={{ width: 88, height: 88, right: 20, top: 16, background: C.sun }} />
          <div className="relative">
            <p className="font-body text-xs" style={{ color: C.inkSoft }}>{new Date().toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" })}</p>
            <h1 className="font-display text-3xl mt-2" style={{ color: C.ink }}>Halo, {session.name}</h1>
            <p className="font-body text-sm mt-1" style={{ color: C.inkSoft }}>Login sebagai {session.role}</p>
          </div>
        </div>
        <div className="relative -mt-9 mx-3 rounded-md p-4 flex items-center justify-between gap-3 flex-wrap" style={{ background: C.card, boxShadow: "0 10px 24px rgba(45,42,110,0.12)" }}>
          <div>
            <p className="font-body text-xs" style={{ color: C.inkSoft }}>Saldo saat ini</p>
            <p className="font-display text-2xl" style={{ color: saldoSekarang < 0 ? C.rust : C.ink }}>{rupiah(saldoSekarang)}</p>
          </div>
          <div className="flex gap-4">
            {[["transaksi", "Catat", Plus]].map(([k, label, Icon]) => (
              <button key={k} onClick={() => goto(k)} className="flex flex-col items-center gap-1 font-body text-xs font-semibold" style={{ color: C.ink }}>
                <span className="w-10 h-10 rounded-sm flex items-center justify-center" style={{ background: C.ochre, color: "#fff" }}><Icon size={18} /></span>{label}
              </button>
            ))}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-4 gap-y-4 md:hidden">
        {NAV.filter((n) => n.key !== "dashboard").map((n, idx) => (
          <button key={n.key} onClick={() => goto(n.key)} className="flex flex-col items-center gap-1.5 font-body text-xs" style={{ color: C.ink }}>
            <span className="w-14 h-14 rounded-md flex items-center justify-center" style={{ background: MENU_TINT[idx % 4] }}><n.icon size={24} /></span>{n.label}
          </button>
        ))}
      </div>

      <div className="rounded-md p-5" style={{ background: C.lav, color: C.ink }}>
        <p className="font-body text-xs">Kegiatan berikutnya</p>
        <p className="font-display text-xl mt-1">{nextAgenda ? nextAgenda.judul : "Belum ada jadwal"}</p>
        <p className="font-body text-sm mt-0.5 mb-3">{nextAgenda ? [nextAgenda.tanggal, nextAgenda.waktu, nextAgenda.lokasi].filter(Boolean).join(", ") : "Tambahkan kegiatan lewat Agenda."}</p>
        <button onClick={() => goto("agenda")} className="font-body text-sm font-semibold px-5 py-2 rounded-full" style={{ background: C.ink, color: "#fff" }}>Buka Agenda</button>
      </div>

      <Card>
        <h3 className="font-display text-base mb-3" style={{ color: C.ink }}>Minggu ke-{mingguKe} dari {jumlahMinggu}, {monthKeyLabel(today.slice(0, 7))}</h3>
        <div className="grid grid-cols-7 items-end text-center font-body text-xs" style={{ color: C.inkSoft }}>
          {minggu.map((d) => (
            <div key={d.iso} className="flex flex-col items-center gap-1.5">
              <div title={`${d.jml} kegiatan`} className="w-3 rounded-full" style={{ height: 10 + Math.min(d.jml, 4) * 14, background: d.iso === today ? C.sun : C.lav }} />
              <span>{d.hari}</span><b style={{ color: C.ink }}>{d.tgl}</b>
            </div>
          ))}
        </div>
      </Card>

      <Card>
        <div className="flex items-center gap-2 mb-3"><CalendarDays size={16} style={{ color: C.ochre }} /><h3 className="font-display text-base" style={{ color: C.ink }}>Agenda Hari Ini</h3></div>
        {agendaHariIni.length === 0 ? <p className="font-body text-sm" style={{ color: C.inkSoft }}>Tidak ada agenda terjadwal hari ini.</p> : (
          <div className="flex flex-col gap-2">
            {agendaHariIni.map((a) => (
              <div key={a.id} className="flex items-start gap-3 pb-2" style={{ borderBottom: `1px solid ${C.lineSoft}` }}>
                <span className="font-mono text-xs mt-0.5 shrink-0" style={{ color: C.ochre }}>{a.waktu || "--:--"}</span>
                <div><p className="font-body text-sm font-medium" style={{ color: C.ink }}>{a.judul}</p>
                <p className="font-body text-xs" style={{ color: C.inkSoft }}>{a.lokasi}{(a.keterangan ?? a.pj) ? ` · ${a.keterangan ?? a.pj}` : ""}</p></div>
              </div>
            ))}
          </div>
        )}
      </Card>

      {/* INVENTARIS & ANGGOTA */}
      <div className="grid md:grid-cols-2 gap-4">
        <Card>
          <div className="flex items-center gap-2 mb-2"><Package size={16} style={{ color: C.ochre }} /><h3 className="font-display text-base" style={{ color: C.ink }}>Inventaris</h3></div>
          <p className="font-display text-2xl" style={{ color: C.ink }}>{totalUnitInventaris}<span className="font-body text-sm" style={{ color: C.inkSoft }}> unit barang</span></p>
          <p className="font-body text-xs mt-1" style={{ color: C.inkSoft }}>
            {data.inventaris.length} jenis barang · {barangDipinjam.length} sedang dipinjam
          </p>
          <p className="font-body text-xs" style={{ color: barangTerlambat.length ? C.rust : C.inkSoft }}>
            {barangTerlambat.length} telat kembali · {pengajuanMenunggu.length} pengajuan menunggu
          </p>
          <div className="mt-3 flex gap-2 flex-wrap">
            <Btn onClick={() => goto("inventaris")}>Buka Inventaris →</Btn>
            <Btn onClick={() => goto("peminjaman")}>Peminjaman →</Btn>
          </div>
        </Card>
        <Card>
          <div className="flex items-center gap-2 mb-2"><Users size={16} style={{ color: C.ochre }} /><h3 className="font-display text-base" style={{ color: C.ink }}>Anggota</h3></div>
          <p className="font-display text-2xl" style={{ color: C.ink }}>{data.anggota.length}</p>
          <p className="font-body text-xs mt-1" style={{ color: C.inkSoft }}>anggota aktif tercatat</p>
          <div className="mt-3 pt-3" style={{ borderTop: `1px solid ${C.lineSoft}` }}>
            <p className="font-body text-[11px] mb-1.5" style={{ color: C.inkSoft }}>3 anggota tersemangat (akumulasi kehadiran)</p>
            {topSemangat.length === 0 ? (
              <p className="font-body text-xs" style={{ color: C.inkSoft }}>Belum ada data absensi.</p>
            ) : (
              <ol className="flex flex-col gap-1">
                {topSemangat.map((x, i) => (
                  <li key={x.id} className="flex items-center gap-2 font-body text-sm">
                    <span className="font-mono text-[11px] w-4" style={{ color: C.ochre }}>{i + 1}</span>
                    <span className="flex-1 truncate" style={{ color: C.ink }}>{x.nama}</span>
                    <Badge tone="teal">{x.hadir}× hadir</Badge>
                  </li>
                ))}
              </ol>
            )}
            <p className="font-body text-[10px] mt-1.5" style={{ color: C.inkSoft }}>tidak termasuk pengurus</p>
          </div>
          <div className="mt-3 flex gap-2 flex-wrap">
            <Btn onClick={() => goto("anggota")}>Buka Anggota →</Btn>
            <Btn onClick={() => goto("absensi")}>Absensi →</Btn>
          </div>
        </Card>
      </div>

      {/* RINGKASAN KEUANGAN */}
      <Card>
        <div className="flex items-center justify-between flex-wrap gap-2 mb-3">
          <div className="flex items-center gap-2">
            <TrendingUp size={16} style={{ color: C.ochre }} />
            <h3 className="font-display text-base" style={{ color: C.ink }}>Keuangan Sub Rupa</h3>
          </div>
          <Legend />
        </div>

        <div className="flex items-center gap-2 flex-wrap mb-4">
          <span className="font-body text-xs" style={{ color: C.inkSoft }}>Filter:</span>
          <Select className="!w-auto" value={filterMonth} onChange={(e) => { setFilterMonth(e.target.value); setFilterWeek("Semua"); }}>
            <option value="Semua">Semua Bulan</option>
            {finance.months.map((m) => <option key={m} value={m}>{monthKeyLabel(m)}</option>)}
          </Select>
          <Select className="!w-auto" value={filterWeek} onChange={(e) => setFilterWeek(e.target.value)} disabled={filterMonth === "Semua"}>
            <option value="Semua">Semua Minggu</option>
            {[1, 2, 3, 4].map((w) => <option key={w} value={w}>Minggu {w}</option>)}
          </Select>
          {filterMonth !== "Semua" && (
            <button onClick={() => { setFilterMonth("Semua"); setFilterWeek("Semua"); }} className="font-body text-xs underline hover:opacity-70" style={{ color: C.ochre }}>Reset</button>
          )}
        </div>

        <div className={"grid grid-cols-2 gap-3 mb-5 " + (filterMonth === "Semua" ? "md:grid-cols-5" : "md:grid-cols-4")}>
          <div>
            <p className="font-body text-[11px]" style={{ color: C.inkSoft }}>Total Pemasukan</p>
            <p className="font-display text-lg md:text-xl" style={{ color: C.teal }}>{rupiah(keuangan.masuk)}</p>
          </div>
          <div>
            <p className="font-body text-[11px]" style={{ color: C.inkSoft }}>Total Pengeluaran</p>
            <p className="font-display text-lg md:text-xl" style={{ color: C.rust }}>{rupiah(keuangan.keluar)}</p>
          </div>
          <div>
            <p className="font-body text-[11px]" style={{ color: C.inkSoft }}>{filterMonth === "Semua" ? "Total Kas Anggota" : "Kas Anggota"}</p>
            <p className="font-display text-lg md:text-xl" style={{ color: filterMonth === "Semua" ? KAS_COLOR : C.ink }}>
              {rupiah(filterMonth === "Semua" ? totalKas : keuangan.kasAnggota)}
            </p>
            {filterMonth === "Semua" ? (
              <>
                <p className="font-body text-[10px] mt-0.5" style={{ color: C.inkSoft }}>
                  Cash {rupiah(totalCash)} · QRIS {rupiah(totalQris)}{totalBelum > 0 ? ` · belum ditandai ${rupiah(totalBelum)}` : ""}
                </p>
                <p className="font-body text-[10px]" style={{ color: C.inkSoft }}>
                  Bulan ini ({monthKeyLabel(curMonth)}): {rupiah(keuangan.kasAnggota)} · {belumLunasCount} belum setor
                </p>
              </>
            ) : (
              <>
                <p className="font-body text-[10px] mt-0.5" style={{ color: C.inkSoft }}>{keuangan.label}</p>
                <p className="font-body text-[10px]" style={{ color: C.inkSoft }}>Cash {rupiah(keuangan.cash)} · QRIS {rupiah(keuangan.qris)}</p>
              </>
            )}
          </div>
          <div>
            <p className="font-body text-[11px]" style={{ color: C.inkSoft }}>Saldo{filterMonth === "Semua" ? " Total" : " s/d Bulan Ini"}</p>
            <p className="font-display text-lg md:text-xl" style={{ color: keuangan.saldo < 0 ? C.rust : C.ink }}>{rupiah(keuangan.saldo)}</p>
            <p className="font-body text-[10px] mt-0.5" style={{ color: C.inkSoft }}>termasuk dana darurat {rupiah(DANA_DARURAT)}</p>
          </div>
          {filterMonth === "Semua" && (
            <div>
              <p className="font-body text-[11px]" style={{ color: C.inkSoft }}>Saldo Saat Ini</p>
              <p className="font-display text-lg md:text-xl" style={{ color: saldoSekarang < 0 ? C.rust : C.ink }}>{rupiah(saldoSekarang)}</p>
              <p className="font-body text-[10px] mt-0.5" style={{ color: C.inkSoft }}>sampai hari ini, tanpa entri tanggal ke depan</p>
            </div>
          )}
        </div>

        {filterMonth !== "Semua" && filterWeek !== "Semua" && (
          <p className="font-body text-[11px] mb-4 -mt-3" style={{ color: C.inkSoft }}>
            *Pemasukan &amp; pengeluaran khusus {keuangan.label}. Belum termasuk penyesuaian manual bulanan (lihat tab Rekap Bulanan di menu Kas).
          </p>
        )}

        {finance.totals.masuk === 0 && finance.totals.keluar === 0 ? (
          <p className="font-body text-sm" style={{ color: C.inkSoft }}>Belum ada data keuangan. Catat setoran di menu Kas atau pemasukan/pengeluaran di menu Transaksi.</p>
        ) : (
          <div className="flex flex-col gap-6">
            <div>
              <p className="font-body text-xs mb-2" style={{ color: C.inkSoft }}>Pemasukan vs pengeluaran per bulan</p>
              <BarMasukKeluar rows={finance.rows} />
            </div>
            <div className="grid md:grid-cols-2 gap-6">
              <div>
                <p className="font-body text-xs mb-2" style={{ color: C.inkSoft }}>Saldo kumulatif</p>
                <LineSaldo rows={finance.rows} />
              </div>
              {finance.keluarPerKebutuhan.length > 0 && (
                <div>
                  <p className="font-body text-xs mb-2" style={{ color: C.inkSoft }}>Pengeluaran per kebutuhan</p>
                  <DonutKebutuhan items={finance.keluarPerKebutuhan} title="Pengeluaran per kebutuhan" />
                </div>
              )}
            </div>
          </div>
        )}

        <div className="mt-4 flex gap-2 flex-wrap">
          <Btn variant="ochre" onClick={() => goto("transaksi")}>Catat Transaksi →</Btn>
          <Btn onClick={() => goto("kas")}>Buka Kas →</Btn>
        </div>
      </Card>

      {barangTerlambat.length > 0 && (
        <Card>
          <div className="flex items-center gap-2 mb-2"><AlertTriangle size={16} style={{ color: C.rust }} /><h3 className="font-display text-base" style={{ color: C.rust }}>Barang Terlambat Kembali</h3></div>
          <ul className="font-body text-sm flex flex-col gap-1">
            {barangTerlambat.slice(0, 5).map((p) => <li key={p.id} style={{ color: C.inkSoft }}>Peminjaman lewat rencana kembali ({p.rencanaKembali})</li>)}
          </ul>
        </Card>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   AGENDA VIEW
--------------------------------------------------------- */
function AgendaView({ agenda, setAgenda, peminjaman, inventaris }) {
  const columns = [
    { key: "tanggal", label: "Tanggal", type: "date", default: todayISO() },
    { key: "waktu", label: "Waktu", type: "time" },
    { key: "judul", label: "Judul" },
    { key: "kategori", label: "Kategori", type: "select", options: KATEGORI_NAMA, default: "Lainnya" },
    { key: "lokasi", label: "Lokasi" },
    { key: "keterangan", label: "Keterangan" },
  ];
  // data lama yang masih punya "pj" -> dipindah ke keterangan
  const rows = agenda.map((a) => (a.keterangan === undefined && a.pj ? { ...a, keterangan: a.pj } : a));

  const barangName = (id) => inventaris.find((b) => b.id === id)?.nama || "barang";
  const belumTersinkron = peminjaman.filter(
    (p) => p.rencanaKembali && (p.status === "Menunggu" || p.status === "Dipinjam") && !agenda.some((a) => a.sourceId === p.id)
  );

  function sync() {
    const baru = belumTersinkron.map((p) => ({
      id: uid(), sourceId: p.id, tanggal: p.rencanaKembali, waktu: "",
      judul: `Kembalikan: ${barangName(p.barangId)}`, kategori: "Deadline", lokasi: "",
      keterangan: p.namaPeminjam ? `Peminjam: ${p.namaPeminjam}` : "",
    }));
    setAgenda([...agenda, ...baru]);
  }

  return (
    <div className="flex flex-col gap-4">
      {belumTersinkron.length > 0 && (
        <Card>
          <div className="flex items-center justify-between flex-wrap gap-2">
            <p className="font-body text-sm" style={{ color: C.inkSoft }}>
              Ada {belumTersinkron.length} rencana pengembalian barang dari Peminjaman yang belum masuk Agenda.
            </p>
            <Btn variant="ochre" icon={ArrowLeftRight} onClick={sync}>Tarik ke Agenda</Btn>
          </div>
        </Card>
      )}
      <CrudSection title="Agenda" subtitle="Jadwal kegiatan Sub Rupa — bisa diisi manual atau ditarik dari Peminjaman, semua bisa diedit ulang" icon={CalendarDays} columns={columns} rows={rows} onChange={setAgenda} sortKey="tanggal" />
    </div>
  );
}

/* ---------------------------------------------------------
   ABSENSI
--------------------------------------------------------- */
const STATUS_ABSEN = ["Hadir", "Izin", "Sakit", "Alpa"];
const STATUS_TONE = { Hadir: "teal", Izin: "ochre", Sakit: "ochre", Alpa: "rust" };

function AbsensiView({ agenda, absensi, setAbsensi, anggota }) {
  const sortedAgenda = useMemo(() => [...agenda].sort((a, b) => (b.tanggal || "").localeCompare(a.tanggal || "")), [agenda]);
  const [agendaId, setAgendaId] = useState(() => sortedAgenda.find((a) => a.tanggal === todayISO())?.id || sortedAgenda[0]?.id || "");
  const [qAbsen, setQAbsen] = useState("");
  const [qRekap, setQRekap] = useState("");

  useEffect(() => {
    if (!agendaId && sortedAgenda.length) setAgendaId(sortedAgenda[0].id);
  }, [sortedAgenda, agendaId]);

  const current = sortedAgenda.find((a) => a.id === agendaId);
  const rows = absensi[agendaId] || {};

  function setStatus(anggotaId, status) {
    setAbsensi({ ...absensi, [agendaId]: { ...rows, [anggotaId]: { ...(rows[anggotaId] || {}), status } } });
  }
  function setKet(anggotaId, keterangan) {
    setAbsensi({ ...absensi, [agendaId]: { ...rows, [anggotaId]: { ...(rows[anggotaId] || {}), keterangan } } });
  }

  const rekap = useMemo(() => {
    const totalKegiatan = agenda.filter((a) => absensi[a.id] && Object.keys(absensi[a.id]).length > 0).length;
    return anggota.map((a) => {
      let hadir = 0, tercatat = 0;
      agenda.forEach((ag) => {
        const st = absensi[ag.id]?.[a.id]?.status;
        if (st) { tercatat++; if (st === "Hadir") hadir++; }
      });
      return { nama: a.nama, hadir, tercatat, totalKegiatan, pct: tercatat ? Math.round((hadir / tercatat) * 100) : null };
    });
  }, [agenda, absensi, anggota]);

  const anggotaShown = useMemo(() => {
    if (!qAbsen.trim()) return anggota;
    const needle = qAbsen.trim().toLowerCase();
    return anggota.filter((a) => (a.nama || "").toLowerCase().includes(needle));
  }, [anggota, qAbsen]);

  const rekapShown = useMemo(() => {
    if (!qRekap.trim()) return rekap;
    const needle = qRekap.trim().toLowerCase();
    return rekap.filter((r) => (r.nama || "").toLowerCase().includes(needle));
  }, [rekap, qRekap]);

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-2">
        <ClipboardCheck size={20} style={{ color: C.ochre }} />
        <div><h2 className="font-display text-xl" style={{ color: C.ink }}>Absensi</h2>
        <p className="font-body text-xs" style={{ color: C.inkSoft }}>Pengurus/PJ menandai kehadiran anggota per kegiatan</p></div>
      </div>

      {agenda.length === 0 ? <Empty text="Belum ada kegiatan di Agenda. Tambahkan agenda dulu sebelum mengisi absensi." /> : anggota.length === 0 ? <Empty text="Belum ada anggota. Tambahkan anggota dulu di menu Anggota." /> : (
        <>
          <Card>
            <Field label="Pilih kegiatan">
              <Select value={agendaId} onChange={(e) => setAgendaId(e.target.value)}>
                {sortedAgenda.map((a) => <option key={a.id} value={a.id}>{a.tanggal} — {a.judul || "(tanpa judul)"}</option>)}
              </Select>
            </Field>
          </Card>

          {current && (
            <>
            <div className="flex justify-end"><div className="w-full sm:w-56"><SearchBox value={qAbsen} onChange={(e) => setQAbsen(e.target.value)} placeholder="Cari anggota..." /></div></div>
            {anggotaShown.length === 0 ? <Empty text="Tidak ada anggota yang cocok dengan pencarian." /> : (
            <div className="overflow-x-auto rounded-md" style={{ border: `1px solid ${C.line}` }}>
              <table className="w-full text-sm font-body" style={{ background: C.card }}>
                <thead><tr style={{ background: C.paperAlt }}>
                  <th className="text-left px-3 py-2 font-medium w-10" style={{ color: C.inkSoft }}>No</th>
                  <th className="text-left px-3 py-2 font-medium" style={{ color: C.inkSoft }}>Anggota</th>
                  <th className="text-left px-3 py-2 font-medium" style={{ color: C.inkSoft }}>Status</th>
                  <th className="text-left px-3 py-2 font-medium" style={{ color: C.inkSoft }}>Keterangan</th>
                </tr></thead>
                <tbody>
                  {anggotaShown.map((a, i) => {
                    const st = rows[a.id]?.status || "";
                    return (
                      <tr key={a.id} style={{ borderTop: `1px solid ${C.lineSoft}` }}>
                        <td className="px-3 py-2 font-mono text-xs" style={{ color: C.inkSoft }}>{i + 1}</td>
                        <td className="px-3 py-2">{a.nama}</td>
                        <td className="px-3 py-2">
                          <div className="flex gap-1 flex-wrap">
                            {STATUS_ABSEN.map((s) => (
                              <button key={s} onClick={() => setStatus(a.id, s)}
                                className="font-mono text-[11px] px-2 py-1 rounded-full border transition-opacity hover:opacity-75"
                                style={st === s ? { background: STATUS_TONE[s] === "teal" ? C.teal : STATUS_TONE[s] === "rust" ? C.rust : C.ochre, color: "#fff", borderColor: "transparent" } : { background: "transparent", color: C.inkSoft, borderColor: C.line }}>
                                {s}
                              </button>
                            ))}
                          </div>
                        </td>
                        <td className="px-2 py-2"><Input value={rows[a.id]?.keterangan || ""} onChange={(e) => setKet(a.id, e.target.value)} placeholder="opsional" /></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            )}
            </>
          )}

          <div>
            <div className="flex items-center justify-between flex-wrap gap-2 mb-2">
              <h3 className="font-display text-base" style={{ color: C.ink }}>Rekap Kehadiran</h3>
              <div className="w-full sm:w-56"><SearchBox value={qRekap} onChange={(e) => setQRekap(e.target.value)} placeholder="Cari anggota..." /></div>
            </div>
            {rekapShown.length === 0 ? <Empty text="Tidak ada anggota yang cocok dengan pencarian." /> : (
            <div className="overflow-x-auto rounded-md" style={{ border: `1px solid ${C.line}` }}>
              <table className="w-full text-sm font-body" style={{ background: C.card }}>
                <thead><tr style={{ background: C.paperAlt }}>
                  <th className="text-left px-3 py-2 font-medium w-10" style={{ color: C.inkSoft }}>No</th>
                  {["Anggota","Hadir","Kegiatan Tercatat","Persentase"].map((h) => <th key={h} className="text-left px-3 py-2 font-medium" style={{ color: C.inkSoft }}>{h}</th>)}
                </tr></thead>
                <tbody>
                  {rekapShown.map((r, i) => (
                    <tr key={r.nama} style={{ borderTop: `1px solid ${C.lineSoft}` }}>
                      <td className="px-3 py-2 font-mono text-xs" style={{ color: C.inkSoft }}>{i + 1}</td>
                      <td className="px-3 py-2">{r.nama}</td>
                      <td className="px-3 py-2 font-mono">{r.hadir}</td>
                      <td className="px-3 py-2 font-mono">{r.tercatat}</td>
                      <td className="px-3 py-2">{r.pct === null ? <span style={{ color: C.line }}>—</span> : <Badge tone={r.pct >= 75 ? "teal" : r.pct >= 50 ? "ochre" : "rust"}>{r.pct}%</Badge>}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/* ---------------------------------------------------------
   APP SHELL
--------------------------------------------------------- */
const NAV = [
  { key: "dashboard", label: "Beranda", icon: LayoutDashboard },
  { key: "anggota", label: "Anggota", icon: Users },
  { key: "inventaris", label: "Inventaris", icon: Package },
  { key: "peminjaman", label: "Peminjaman", icon: ArrowLeftRight },
  { key: "kas", label: "Kas", icon: Wallet },
  { key: "transaksi", label: "Transaksi", icon: Receipt },
  { key: "agenda", label: "Agenda", icon: CalendarDays },
  { key: "kalender", label: "Kalender", icon: CalendarRange },
  { key: "absensi", label: "Absensi", icon: ClipboardCheck },
];

function MainApp({ session, onLogout }) {
  const { data, save, loading, error } = useSharedStore();
  const [active, setActive] = useState("dashboard");
  const [navOpen, setNavOpen] = useState(false);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center font-body" style={{ background: C.paper }}>
        <style>{FONTS}</style>
        <div className="flex items-center gap-2" style={{ color: C.inkSoft }}><img src={logo} alt="" className="w-10 h-10 rounded-sm" /> Memuat data Sub Rupa…</div>
      </div>
    );
  }

  // simpan agenda + kirim otomatis ke Google Sheets (kalender semua bulan & daftar agenda)
  const saveAgenda = (v) => {
    save("agenda", v);
    autoSyncKalender(v, data.kas?.config);
  };

  // simpan inventaris + riwayat, lalu kirim otomatis ke Google Sheets
  const saveInventaris = (inv, log) => {
    save("inventaris", inv);
    if (log) save("invlog", log);
    autoSyncInventaris(inv, log || data.invlog || [], data.peminjaman);
  };
  // perubahan peminjaman memengaruhi kolom "Dipinjam/Tersedia" di Sheets
  const savePeminjaman = (v) => {
    save("peminjaman", v);
    autoSyncInventaris(data.inventaris, data.invlog || [], v);
  };

  const anggotaCols = [
    { key: "nama", label: "Nama" }, { key: "nim", label: "NIM" }, { key: "jurusan", label: "Jurusan" },
    { key: "kelas", label: "Kelas" }, { key: "angkatan", label: "Angkatan" }, { key: "kontak", label: "No. HP/WA" },
    { key: "status", label: "Status", type: "select", options: ["Aktif", "Tidak Aktif"], default: "Aktif" },
  ];
  return (
    <div className="min-h-screen font-body flex overflow-x-hidden" style={{ background: C.paper }}>
      <style>{FONTS}</style>

      {/* Sidebar */}
      <aside className={`shrink-0 flex flex-col ${navOpen ? "fixed inset-0 z-40 overflow-y-auto" : "hidden"} md:static md:flex md:w-60`} style={{ background: C.card, borderRight: `1px solid ${C.lineSoft}` }}>
        <div className="p-5 flex items-center gap-2" style={{ borderBottom: `1px solid ${C.lineSoft}` }}>
          <img src={logo} alt="Sub Rupa" className="w-8 h-8 rounded-sm object-cover" />
          <div><p className="font-display text-lg leading-none" style={{ color: C.ink }}>Sub Rupa</p><p className="font-mono text-[10px]" style={{ color: C.inkSoft }}>UKM Kesenian</p></div>
          <button className="ml-auto md:hidden" onClick={() => setNavOpen(false)}><X size={18} color={C.ink} /></button>
        </div>
        <nav className="flex flex-col gap-0.5 p-2">
          {NAV.map((n) => {
            const Icon = n.icon; const isActive = active === n.key;
            return (
              <button key={n.key} onClick={() => { setActive(n.key); setNavOpen(false); }}
                className="flex items-center gap-2.5 px-3 py-2 rounded-sm text-sm text-left transition-colors"
                style={{ background: isActive ? C.ochre : "transparent", color: isActive ? "#fff" : C.ink }}>
                <Icon size={16} />{n.label}
              </button>
            );
          })}
        </nav>
        <div className="mt-auto p-4 flex flex-col gap-3">
          <InstallButton />
          <p className="font-mono text-[10px]" style={{ color: C.inkSoft }}>Login: {session.name} ({session.role})</p>
          <button onClick={onLogout} className="flex items-center gap-1.5 text-xs" style={{ color: C.ink, opacity: 0.75 }}>
            <LogOut size={13} /> Keluar
          </button>
        </div>
      </aside>

      {/* Main */}
      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden flex items-center gap-3 p-4" style={{ borderBottom: `1px solid ${C.line}` }}>
          <button onClick={() => setNavOpen(true)}><Menu size={20} color={C.ink} /></button>
          <p className="font-display text-lg" style={{ color: C.ink }}>Sub Rupa</p>
        </header>

        {error && <div className="px-4 py-2 font-body text-xs" style={{ background: C.rustSoft, color: C.rust }}>{error}</div>}

        <main className="flex-1 p-4 pb-28 md:p-8 max-w-5xl w-full min-w-0">
          {active === "dashboard" && <DashboardView data={data} goto={setActive} session={session} />}
          {active === "anggota" && <CrudSection title="Anggota" subtitle="Daftar anggota aktif Sub Rupa" icon={Users} columns={anggotaCols} rows={data.anggota} onChange={(v) => save("anggota", v)} sortKey="nama" />}
          {active === "inventaris" && <InventarisView inventaris={data.inventaris} peminjaman={data.peminjaman} invlog={data.invlog || []} onChange={saveInventaris} session={session} />}
          {active === "peminjaman" && <PeminjamanView peminjaman={data.peminjaman} setPeminjaman={savePeminjaman} inventaris={data.inventaris} anggota={data.anggota} />}
          {active === "kas" && <KasView kas={data.kas} setKas={(v) => save("kas", v)} anggota={data.anggota} transaksi={data.transaksi || []} />}
          {active === "transaksi" && <TransaksiView transaksi={data.transaksi || []} setTransaksi={(v) => save("transaksi", v)} anggota={data.anggota} kas={data.kas} />}
          {active === "agenda" && <AgendaView agenda={data.agenda} setAgenda={saveAgenda} peminjaman={data.peminjaman} inventaris={data.inventaris} />}
          {active === "kalender" && <KalenderView agenda={data.agenda} setAgenda={saveAgenda} config={data.kas?.config} />}
          {active === "absensi" && <AbsensiView agenda={data.agenda} absensi={data.absensi} setAbsensi={(v) => save("absensi", v)} anggota={data.anggota} />}
        </main>

        <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 grid grid-cols-4 pt-2" style={{ background: C.card, borderTop: `1px solid ${C.line}`, paddingBottom: "calc(8px + env(safe-area-inset-bottom, 0px))" }}>
          {[["dashboard", "Beranda", LayoutDashboard], ["kalender", "Kalender", CalendarRange], ["transaksi", "Transaksi", Receipt], ["kas", "Kas", Wallet]].map(([k, label, Icon]) => (
            <button key={k} onClick={() => setActive(k)} className="flex flex-col items-center gap-1 text-xs" style={{ color: active === k ? C.ochre : C.inkSoft, fontWeight: active === k ? 700 : 500 }}>
              <Icon size={20} />{label}
            </button>
          ))}
        </nav>
      </div>
    </div>
  );
}

export default function App() {
  const [session, setSession] = useState(() => {
    try { return JSON.parse(localStorage.getItem("subrupa-session")); } catch { return null; }
  });

  function handleLogout() {
    localStorage.removeItem("subrupa-session");
    setSession(null);
  }

  if (!session) return <Login onLogin={setSession} />;
  return <MainApp session={session} onLogout={handleLogout} />;
}
