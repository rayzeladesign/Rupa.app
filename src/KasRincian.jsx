import React from "react";
import { C, Card, Badge, rupiah, monthKeyLabel } from "./ui.jsx";
import { setoranByMetode } from "./finance.js";
import { KAS_COLOR } from "./Charts.jsx";

/* Hitung setoran anggota per bulan + total keseluruhan (Cash / QRIS / belum ditandai).
   Dihitung langsung dari data Firestore, jadi ikut berubah real-time. */
export function hitungKasTotal(kas, anggota) {
  const keys = new Set();
  anggota.forEach((a) => Object.keys(kas?.setoran?.[a.id] || {}).forEach((k) => keys.add(k)));
  const rows = Array.from(keys).sort()
    .map((key) => { const m = setoranByMetode(kas, anggota, key); return { key, ...m, total: m.cash + m.qris + m.belum }; })
    .filter((r) => r.total > 0);
  const all = rows.reduce(
    (s, r) => ({ cash: s.cash + r.cash, qris: s.qris + r.qris, belum: s.belum + r.belum }),
    { cash: 0, qris: 0, belum: 0 }
  );
  return { rows, all, total: all.cash + all.qris + all.belum };
}

/* Tabel "Kas per bulan" */
export default function KasRincian({ kas, anggota, today }) {
  const nowMonth = today.slice(0, 7);
  const { rows, all, total } = hitungKasTotal(kas, anggota);

  return (
    <Card>
      <h3 className="font-display text-base mb-2" style={{ color: C.ink }}>Kas per bulan</h3>
      {rows.length === 0 ? (
        <p className="font-body text-xs" style={{ color: C.inkSoft }}>Belum ada setoran tercatat.</p>
      ) : (
        <div className="overflow-x-auto rounded-sm" style={{ border: `1px solid ${C.line}` }}>
          <table className="w-full text-sm font-body" style={{ background: C.card }}>
            <thead><tr style={{ background: C.paperAlt }}>
              {["Bulan", "Cash", "QRIS", "Belum Ditandai", "Total"].map((h) => (
                <th key={h} className="text-left px-3 py-1.5 font-medium whitespace-nowrap text-xs" style={{ color: C.inkSoft }}>{h}</th>
              ))}
            </tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.key} style={{ borderTop: `1px solid ${C.lineSoft}`, background: r.key === nowMonth ? "#FBEBD7" : "transparent" }}>
                  <td className="px-3 py-1.5 whitespace-nowrap">{monthKeyLabel(r.key)} {r.key === nowMonth && <Badge tone="ochre">bulan ini</Badge>}</td>
                  <td className="px-3 py-1.5 font-mono text-xs" style={{ color: C.teal }}>{rupiah(r.cash)}</td>
                  <td className="px-3 py-1.5 font-mono text-xs" style={{ color: C.ochre }}>{rupiah(r.qris)}</td>
                  <td className="px-3 py-1.5 font-mono text-xs" style={{ color: r.belum ? C.rust : C.inkSoft }}>{rupiah(r.belum)}</td>
                  <td className="px-3 py-1.5 font-mono text-xs font-medium" style={{ color: KAS_COLOR }}>{rupiah(r.total)}</td>
                </tr>
              ))}
              <tr style={{ borderTop: `2px solid ${C.line}`, background: C.paperAlt }}>
                <td className="px-3 py-1.5 font-medium">Total</td>
                <td className="px-3 py-1.5 font-mono text-xs font-medium" style={{ color: C.teal }}>{rupiah(all.cash)}</td>
                <td className="px-3 py-1.5 font-mono text-xs font-medium" style={{ color: C.ochre }}>{rupiah(all.qris)}</td>
                <td className="px-3 py-1.5 font-mono text-xs font-medium" style={{ color: all.belum ? C.rust : C.inkSoft }}>{rupiah(all.belum)}</td>
                <td className="px-3 py-1.5 font-mono text-xs font-medium" style={{ color: KAS_COLOR }}>{rupiah(total)}</td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}
