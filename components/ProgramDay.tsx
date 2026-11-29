"use client";
import Link from "next/link";
import { muscleLabel } from "@/lib/muscles";
import { useDumbbellOnly } from "@/lib/storage";
import StartDayButton, { pickAll, type DayItem } from "./StartDayButton";

export default function ProgramDay({ title, focus, sessionTitle, items }: { title: string; focus: string; sessionTitle: string; items: DayItem[] }) {
  const [dumbbellOnly] = useDumbbellOnly();
  const chosen = pickAll(items, dumbbellOnly);
  return (
    <div className="card-hover rounded-xl border border-line bg-white/[0.02] p-3">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div>
          <p className="font-semibold">{title}</p>
          <p className="text-xs text-muted">{focus}</p>
        </div>
        <StartDayButton title={sessionTitle} items={items} dumbbellOnly={dumbbellOnly} />
      </div>
      <ul className="divide-y divide-line text-sm">
        {items.map((x, i) => {
          const ex = chosen[i];
          const swapped = ex.id !== x.exerciseId;
          return (
            <li key={x.exerciseId} className="flex items-center justify-between gap-2 py-1.5">
              <Link href={`/latihan/${ex.id}`} className="hover:text-accent">
                <span key={ex.id} className="animate-in inline-block">{ex.name}</span>
                {swapped && <span className="ml-1.5 rounded-full bg-warn/15 px-1.5 py-0.5 text-[10px] text-warn">dumbel</span>}
                <span className="block text-xs text-muted">
                  {swapped ? `ganti dari ${x.exercise.name}` : ex.primaryMuscles.map(muscleLabel).join(", ")}
                </span>
              </Link>
              <span className="shrink-0 text-muted">
                {x.sets} × {x.reps}
                {x.exerciseId === "Plank" ? " dtk" : ""}
              </span>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
