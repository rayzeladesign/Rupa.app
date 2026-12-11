import React, { useMemo } from "react";
import { Wallet } from "lucide-react";
import { C, Card, Badge, rupiah, monthKeyLabel } from "./ui.jsx";
import { setoranByMetode } from "./finance.js";
import { KAS_COLOR } from "./Charts.jsx";

/* Rincian kas anggota (setoran mingguan): total keseluruhan + bulan ini.
   Dihitung langsung dari data Firestore, jadi ikut berubah real-time. */
export default function KasRincian({ kas, anggota, today, perBulan = false }) {
  const nowMonth = today.slice(0, 7);

  const d = useMemo(() => {
    const keys = new Set();
    anggota.forEach((a) => Object.keys(kas?.setoran?.[a.id] || {}).forEach((k) => keys.add(k)));
    const rows = Array.from(keys).sort()
      .map((key) => { const m = setoranByMetode(kas, anggota, key); return { key, ...m, total: m.cash + m.qris + m.belum }; })
      .filter((r) => r.total > 0);
    const all = rows.reduce((s, r) => ({ cash: s.cash + r.cash, qris: s.qris + r.qris, belum: s.belum + r.belum }), { cash: 0, qris: 0, belum: 0 });
    const now = setoranByMetode(kas, anggota, nowMonth);
    const sudah = anggota.filter((a) => {
      const weeks = kas?.setoran?.[a.id]?.[nowMonth] || {};
      return Object.values(weeks).reduce((s, v) => s + (Number(v) || 0), 0) > 0;
    }).length;
    return {
      rows, all, allTotal: all.cash + all.qris + all.belum,
      now, nowTotal: now.cash + now.qris + now.belum, sudah,
    };
  }, [kas, anggota, nowMonth]);

  return (
    <Card>
      <div className="flex items-center gap-2 mb-3">
        <Wallet size={16} style={{ color: KAS_COLOR }} />
        <h3 className="font-display text-base" style={{ color: C.ink }}>Rincian Kas Anggota</h3>
        <span className="font-body text-[11px]" style={{ color: C.inkSoft }}>· update otomatis</span>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div className="rounded-sm p-3" style={{ background: "#FBEBD7", borderLeft: `4px solid ${KAS_COLOR}` }}>
          <p className="font-body text-[11px]" style={{ color: C.inkSoft }}>Total Kas Terkumpul</p>
          <p className="font-display text-2xl" style={{ color: KAS_COLOR }}>{rupiah(d.allTotal)}</p>
          <p className="font-body text-[11px] mt-1" style={{ color: C.inkSoft }}>
            Cash {rupiah(d.all.cash)} · QRIS {rupiah(d.all.qris)}{d.all.belum > 0 ? ` · belum ditandai ${rupiah(d.all.belum)}` : ""}
          </p>
        </div>
        <div className="rounded-sm p-3" style={{ background: "#FBEBD7", borderLeft: `4px solid ${KAS_COLOR}` }}>
          <p className="font-body text-[11px]" style={{ color: C.inkSoft }}>Kas Bulan Ini · {monthKeyLabel(nowMonth)}</p>
          <p className="font-display text-2xl" style={{ color: KAS_COLOR }}>{rupiah(d.nowTotal)}</p>
          <p className="font-body text-[11px] mt-1" style={{ color: C.inkSoft }}>
            Cash {rupiah(d.now.cash)} · QRIS {rupiah(d.now.qris)}{d.now.belum > 0 ? ` · belum ditandai ${rupiah(d.now.belum)}` : ""}
          </p>
          <p className="font-body text-[11px]" style={{ color: C.inkSoft }}>
            {d.sudah} dari {anggota.length} anggota sudah setor
          </p>
        </div>
      </div>

      {perBulan && (
        <div className="mt-4">
          <p className="font-body text-xs mb-2" style={{ color: C.inkSoft }}>Kas per bulan</p>
          {d.rows.length === 0 ? (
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
                  {d.rows.map((r) => (
                    <tr key={r.key} style={{ borderTop: `1px solid ${C.lineSoft}`, background: r.key === nowMonth ? "#FBEBD7" : "transparent" }}>
                      <td className="px-3 py-1.5 whitespace-nowrap">{monthKeyLabel(r.key)} {r.key === nowMonth && <Badge tone="ochre">bulan ini</Badge>}</td>
                      <td className="px-3 py-1.5 font-mono text-xs" style={{ color: C.teal }}>{rupiah(r.cash)}</td>
                      <td className="px-3 py-1.5 font-mono text-xs" style={{ color: C.ochre }}>{rupiah(r.qris)}</td>
                      <td className="px-3 py-1.5 font-mono text-xs" style={{ color: r.belum ? C.rust : C.inkSoft }}>{rupiah(r.belum)}</td>
                      <td className="px-3 py-1.5 font-mono text-xs font-medium" style={{ color: KAS_COLOR }}>{rupiah(r.total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
