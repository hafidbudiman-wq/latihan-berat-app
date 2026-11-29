"use client";
import { useRouter } from "next/navigation";
import type { ExerciseSummary } from "@/lib/types";
import type { ProgramExercise } from "@/lib/programs";
import { newId, useActiveSession, useSessions } from "@/lib/storage";
import { suggestNext } from "@/lib/progression";
import { buildLoggedExercise } from "@/lib/session";

/** Satu latihan di program, plus kandidat pengganti dumbel (terbaik dulu). */
export type DayItem = ProgramExercise & { exercise: ExerciseSummary; dumbbell: ExerciseSummary[] };

/**
 * Latihan yang benar-benar dipakai untuk satu hari, sesuai mode dumbel.
 * Pengganti yang sudah dipakai di hari yang sama dilewati supaya sebisa mungkin tidak dobel.
 */
export function pickAll(items: DayItem[], dumbbellOnly: boolean): ExerciseSummary[] {
  const used = new Set(items.map((x) => x.exerciseId));
  return items.map((x) => {
    if (!dumbbellOnly || !x.dumbbell.length) return x.exercise;
    // Kalau semua kandidat sudah dipakai, tetap pakai dumbel (lebih baik dobel daripada alat yang tidak ada).
    const alt = x.dumbbell.find((a) => !used.has(a.id)) ?? x.dumbbell[0];
    used.add(alt.id);
    return alt;
  });
}

export default function StartDayButton({ title, items, dumbbellOnly }: { title: string; items: DayItem[]; dumbbellOnly: boolean }) {
  const router = useRouter();
  const [active, setActive] = useActiveSession();
  const [sessions] = useSessions();
  const start = () => {
    if (active && active.exercises.length && !confirmReplace()) return;
    setActive({
      id: newId(),
      date: new Date().toISOString(),
      title,
      exercises: pickAll(items, dumbbellOnly).map((ex, i) => {
        const x = items[i];
        const s = suggestNext(ex.id, x.reps, ex.primaryMuscles, sessions);
        return buildLoggedExercise(ex, x.sets, x.reps, s.weight);
      }),
    });
    router.push("/workout");
  };
  return (
    <button onClick={start} className="btn-primary shrink-0 text-sm">
      Mulai
    </button>
  );
}

function confirmReplace() {
  return window.confirm("Ada sesi yang belum selesai. Ganti dengan sesi baru?");
}
