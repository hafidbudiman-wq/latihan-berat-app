"use client";
import { bodyStats } from "@/lib/body";
import type { CoachProfile } from "@/lib/coach";

/** Ringkasan kebutuhan harian dari data tubuh di profil. */
export default function BodyStatsCard({ profile, onEdit }: { profile: CoachProfile; onEdit?: () => void }) {
  const s = bodyStats(profile);
  if (!s)
    return (
      <button onClick={onEdit} className="card w-full text-left text-sm text-muted transition hover:border-accent/60">
        ⚖️ Isi <b className="text-text">berat, tinggi, dan umur</b> di Profil untuk lihat BMI, target kalori, protein, dan air harian.
      </button>
    );
  const tiles: [string, string, string][] = [
    ["BMI", s.bmi.toFixed(1), s.bmiLabel],
    ["Kalori / hari", `${s.calories}`, s.calorieNote],
    ["Protein / hari", `${s.proteinLow}–${s.proteinHigh} g`, "1.6–2.2 g per kg"],
    ["Air / hari", `±${s.waterL} L`, "35 ml per kg"],
  ];
  return (
    <div className="card space-y-2">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {tiles.map(([k, v, sub]) => (
          <div key={k} className="rounded-xl border border-line/70 bg-white/[0.02] p-2">
            <div className="text-xs text-muted">{k}</div>
            <div className="text-xl font-extrabold tabular-nums">{v}</div>
            <div className="text-[11px] text-muted">{sub}</div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted">{s.note} Perkiraan awal, bukan pengganti dokter atau ahli gizi.</p>
    </div>
  );
}
