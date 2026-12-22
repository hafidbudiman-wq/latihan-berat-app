// Kalkulator data tubuh (diadaptasi dari prototipe di branch codex/create-knowledge-graph).
// Rumus: BMI standar WHO, kebutuhan kalori Mifflin-St Jeor x faktor aktivitas dari jumlah hari latihan.

export type BodyInput = {
  weightKg?: number;
  heightCm?: number;
  age?: number;
  sex?: "pria" | "wanita";
  goal?: string;
  daysPerWeek?: number;
};

export type BodyStats = {
  bmi: number;
  bmiLabel: string;
  maintenance: number;
  calories: number;
  calorieNote: string;
  proteinLow: number;
  proteinHigh: number;
  waterL: number;
  note: string;
};

export function bmiLabel(bmi: number) {
  return bmi < 18.5 ? "Berat badan kurang" : bmi < 25 ? "Ideal" : bmi < 30 ? "Berlebih" : "Obesitas";
}

export function bodyStats(p: BodyInput): BodyStats | null {
  const w = p.weightKg ?? 0;
  const h = p.heightCm ?? 0;
  const age = p.age ?? 0;
  if (w < 30 || w > 300 || h < 100 || h > 250 || age < 12 || age > 100) return null;
  const bmi = w / (h / 100) ** 2;
  const days = Math.max(0, Math.min(7, p.daysPerWeek ?? 3));
  const bmr = 10 * w + 6.25 * h - 5 * age + (p.sex === "wanita" ? -161 : 5);
  const maintenance = Math.round(bmr * (1.35 + days * 0.045));
  const g = (p.goal ?? "").toLowerCase();
  const [delta, calorieNote] = g.includes("lemak")
    ? [-400, "defisit ringan untuk turun lemak"]
    : g.includes("hipertrofi") || g.includes("otot")
      ? [250, "surplus ringan untuk bangun otot"]
      : g.includes("kekuatan")
        ? [150, "sedikit surplus untuk kekuatan"]
        : [0, "kalori pemeliharaan"];
  const note =
    bmi >= 30
      ? "Mulai dengan beban moderat, utamakan sendi aman, dan tambahkan jalan kaki."
      : bmi < 18.5
        ? "Prioritaskan surplus kalori dan progres beban perlahan."
        : "Kondisi awal cukup baik untuk progres latihan terstruktur.";
  return {
    bmi,
    bmiLabel: bmiLabel(bmi),
    maintenance,
    calories: maintenance + delta,
    calorieNote,
    proteinLow: Math.round(w * 1.6),
    proteinHigh: Math.round(w * 2.2),
    waterL: Math.round(w * 0.035 * 10) / 10,
    note,
  };
}
