"use client";
import { useDumbbellOnly } from "@/lib/storage";

export default function DumbbellToggle() {
  const [on, setOn] = useDumbbellOnly();
  return (
    <button
      onClick={() => setOn(!on)}
      className={`card flex w-full items-center gap-3 text-left transition ${on ? "border-accent/60" : ""}`}
      aria-pressed={on}
    >
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? "bg-accent" : "bg-white/10"}`}>
        <span className={`absolute top-1 h-5 w-5 rounded-full bg-white shadow transition-all ${on ? "left-6" : "left-1"}`} />
      </span>
      <span>
        <span className="block font-semibold">🏋️ Aku cuma punya dumbel</span>
        <span className="block text-xs text-muted">
          {on ? "Aktif: latihan barbel, mesin, kabel & kettlebell otomatis diganti versi dumbel." : "Nyalakan kalau gak ada barbel/mesin. Latihan otomatis diganti versi dumbel."}
        </span>
      </span>
    </button>
  );
}
