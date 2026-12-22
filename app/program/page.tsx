import { PROGRAMS } from "@/lib/programs";
import { getAlternatives, getExercise, toSummary } from "@/lib/exercises";
import type { DayItem } from "@/components/StartDayButton";
import ProgramDay from "@/components/ProgramDay";
import DumbbellToggle from "@/components/DumbbellToggle";

export const metadata = { title: "Program | Weight Training Agent" };

export default function ProgramPage() {
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-3xl font-extrabold tracking-tight">Program <span className="text-gradient">Latihan</span></h1>
        <p className="text-sm text-muted">
          Pilih program, lalu tekan Mulai. Beban awal diisi otomatis dari riwayat kamu (progressive overload).
        </p>
      </div>
      <DumbbellToggle />
      {PROGRAMS.map((p, pi) => (
        <section key={p.id} className="card animate-in space-y-3" style={{ "--d": `${pi * 120}ms` } as React.CSSProperties}>
          <div>
            <h2 className="text-lg font-semibold">{p.name}</h2>
            <p className="text-sm text-muted">{p.daysPerWeek}x / minggu · {p.description}</p>
          </div>
          <div className="grid gap-3 md:grid-cols-2">
            {p.days.map((d) => {
              const items: DayItem[] = d.exercises.flatMap((x) => {
                const e = getExercise(x.exerciseId);
                if (!e) return [];
                return [{ ...x, exercise: toSummary(e), dumbbell: getAlternatives(e.id).map(toSummary) }];
              });
              return <ProgramDay key={d.key} title={d.title} focus={d.focus} sessionTitle={`${p.name}: ${d.title}`} items={items} />;
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
