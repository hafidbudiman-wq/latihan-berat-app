export type StepVisual = "start" | "end" | "motion";

/**
 * Pilih ilustrasi untuk tiap langkah instruksi, karena dataset hanya punya
 * 2 frame (posisi awal & akhir):
 * - langkah posisi awal -> frame awal
 * - langkah ulangi / kembali -> animasi bolak-balik
 * - langkah gerakan utama -> frame akhir
 */
export function stepVisual(index: number, text: string): StepVisual {
  const t = text.toLowerCase();
  if (/\b(repeat|return|reverse|lower .* back|go back)\b/.test(t)) return "motion";
  if (index === 0 || /starting position|start position|get into|begin by|stand with|lie (down|on)|sit (down|on)/.test(t)) return "start";
  return "end";
}

export const STEP_LABEL: Record<StepVisual, string> = {
  start: "Posisi awal",
  end: "Gerakan",
  motion: "Ulangi",
};
