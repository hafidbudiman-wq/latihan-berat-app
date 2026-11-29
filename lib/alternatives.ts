import type { Exercise } from "./types";

/** Alat yang tidak perlu dicarikan pengganti. */
const NO_ALT_NEEDED = new Set(["dumbbell", "body only"]);
/** Kategori yang masuk akal diganti versi dumbel. */
const ALT_CATEGORIES = new Set(["strength", "powerlifting", "olympic weightlifting", "strongman", "plyometrics"]);
const STOP = new Set([
  "dumbbell", "dumbbells", "barbell", "machine", "cable", "cables", "smith", "kettlebell", "kettlebells",
  "band", "bands", "lever", "with", "the", "and", "a", "on", "to", "of", "-", "ez", "e-z", "bar", "one",
  "two", "arm", "single", "alternating", "alternate", "seated", "standing", "lying", "close", "wide", "grip",
  "medium", "plate", "loaded",
]);

/** Otot "satu keluarga" untuk cadangan kalau tidak ada dumbel dengan otot utama yang sama. */
const RELATED: Record<string, string[]> = {
  lats: ["middle back"],
  "middle back": ["lats"],
  "lower back": ["hamstrings", "glutes"],
  glutes: ["hamstrings", "quadriceps"],
  hamstrings: ["glutes", "lower back"],
  quadriceps: ["glutes"],
  traps: ["shoulders"],
  adductors: ["quadriceps", "glutes"],
  abductors: ["glutes"],
};
const EXPLOSIVE = /\b(clean|snatch|swing|jerk)\b/i;

const words = (name: string) =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9 ]+/g, " ")
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w));

export function needsDumbbellAlternative(e: Pick<Exercise, "equipment" | "category">): boolean {
  return !NO_ALT_NEEDED.has(e.equipment) && ALT_CATEGORIES.has(e.category);
}

/**
 * Cari latihan versi dumbel yang melatih otot yang sama dengan pola gerak mirip.
 * Skor: nama mirip (bench press, squat, row...) > otot utama > arah gaya > compound/isolasi > level.
 */
export function dumbbellAlternatives(e: Exercise, all: Exercise[], limit = 3): Exercise[] {
  if (!needsDumbbellAlternative(e)) return [];
  const myWords = new Set(words(e.name));
  const explosiveOk = EXPLOSIVE.test(e.name);
  const pool = all.filter(
    (c) => c.id !== e.id && c.equipment === "dumbbell" && c.category === "strength" && (explosiveOk || !EXPLOSIVE.test(c.name)),
  );
  const score = (c: Exercise, related: boolean) => {
    let s = related ? -3 : 0;
    for (const w of words(c.name)) s += myWords.has(w) ? 4 : -1;
    s += c.primaryMuscles.filter((m) => e.primaryMuscles.includes(m)).length * 3;
    s += c.secondaryMuscles.filter((m) => e.secondaryMuscles.includes(m)).length * 0.5;
    if (c.force && c.force === e.force) s += 2;
    if (c.mechanic && c.mechanic === e.mechanic) s += 2;
    if (c.level === e.level) s += 1;
    if (c.level === "beginner") s += 0.5;
    return s;
  };
  const main = e.primaryMuscles[0];
  let scored = pool.filter((c) => c.primaryMuscles.includes(main)).map((c) => ({ c, score: score(c, false) }));
  if (scored.length < limit) {
    const rel = new Set(e.primaryMuscles.flatMap((m) => RELATED[m] ?? []));
    const have = new Set(scored.map((x) => x.c.id));
    scored = scored.concat(
      pool
        .filter((c) => !have.has(c.id) && c.primaryMuscles.some((m) => rel.has(m)))
        .map((c) => ({ c, score: score(c, true) })),
    );
  }
  scored.sort((a, b) => b.score - a.score || a.c.name.localeCompare(b.c.name));
  return scored.slice(0, limit).map((x) => x.c);
}
