// Daftar otot untuk tampilan "écorché" di demo 3D.
// Tiap otot = elipsoid yang ditempel ke ruas tubuh, posisinya dihitung ulang tiap frame dari sendi.
import type { JointName } from "./pose.ts";

export type MuscleGroup =
  | "lat" | "trap" | "rhomboid" | "reardelt" | "delt" | "biceps" | "triceps" | "forearm"
  | "pec" | "abs" | "oblique" | "glute" | "quad" | "hamstring" | "calf";

export type MuscleDef = {
  group: MuscleGroup;
  side: "L" | "R" | "C";
  /** "trunk" = rangka badan (x depan, y pinggul->bahu, z kanan); selain itu ruas tulang A->B. */
  seg: "trunk" | [JointName, JointName];
  /** trunk: [depan, atas dari pinggul, kanan] meter. Ruas: [t sepanjang 0..1, depan, samping]. */
  at: [number, number, number];
  /** jari-jari [depan, sepanjang, samping] meter */
  r: [number, number, number];
};

const both = (d: Omit<MuscleDef, "side">, mirror: (d: MuscleDef) => MuscleDef): MuscleDef[] => {
  const R: MuscleDef = { ...d, side: "R" };
  return [R, mirror({ ...d, side: "L" })];
};
const mirrorTrunk = (d: MuscleDef): MuscleDef => ({ ...d, at: [d.at[0], d.at[1], -d.at[2]] });
const swapSeg = (d: MuscleDef): MuscleDef => {
  if (d.seg === "trunk") return d;
  const sw = (n: JointName) => (n.startsWith("r") ? (("l" + n.slice(1)) as JointName) : (("r" + n.slice(1)) as JointName));
  return { ...d, seg: [sw(d.seg[0]), sw(d.seg[1])], at: [d.at[0], d.at[1], -d.at[2]] };
};

export const MUSCLES: MuscleDef[] = [
  // badan
  ...both({ group: "pec", seg: "trunk", at: [0.07, 0.4, 0.07], r: [0.03, 0.07, 0.075] }, mirrorTrunk),
  { group: "abs", side: "C", seg: "trunk", at: [0.075, 0.2, 0], r: [0.028, 0.13, 0.06] },
  ...both({ group: "oblique", seg: "trunk", at: [0.04, 0.17, 0.085], r: [0.03, 0.09, 0.035] }, mirrorTrunk),
  ...both({ group: "lat", seg: "trunk", at: [-0.035, 0.29, 0.095], r: [0.035, 0.14, 0.05] }, mirrorTrunk),
  { group: "trap", side: "C", seg: "trunk", at: [-0.055, 0.46, 0], r: [0.032, 0.09, 0.1] },
  ...both({ group: "rhomboid", seg: "trunk", at: [-0.065, 0.37, 0.045], r: [0.026, 0.07, 0.04] }, mirrorTrunk),
  ...both({ group: "glute", seg: "trunk", at: [-0.05, -0.01, 0.065], r: [0.045, 0.075, 0.062] }, mirrorTrunk),
  // lengan
  ...both({ group: "delt", seg: ["rShoulder", "rElbow"], at: [0.08, 0.03, 0.01], r: [0.05, 0.07, 0.055] }, swapSeg),
  ...both({ group: "reardelt", seg: ["rShoulder", "rElbow"], at: [0.1, -0.035, 0.01], r: [0.035, 0.06, 0.045] }, swapSeg),
  ...both({ group: "biceps", seg: ["rShoulder", "rElbow"], at: [0.55, 0.022, 0], r: [0.028, 0.1, 0.03] }, swapSeg),
  ...both({ group: "triceps", seg: ["rShoulder", "rElbow"], at: [0.5, -0.024, 0], r: [0.03, 0.11, 0.032] }, swapSeg),
  ...both({ group: "forearm", seg: ["rElbow", "rWrist"], at: [0.3, 0.005, 0], r: [0.037, 0.1, 0.04] }, swapSeg),
  // kaki
  ...both({ group: "quad", seg: ["rHip", "rKnee"], at: [0.5, 0.03, 0], r: [0.05, 0.17, 0.055] }, swapSeg),
  ...both({ group: "hamstring", seg: ["rHip", "rKnee"], at: [0.5, -0.03, 0], r: [0.045, 0.16, 0.048] }, swapSeg),
  ...both({ group: "calf", seg: ["rKnee", "rAnkle"], at: [0.3, -0.025, 0], r: [0.036, 0.1, 0.04] }, swapSeg),
];

/** Seberapa kuat tiap otot bekerja saat one-arm dumbbell row (lengan kanan). 0..1 */
export function rowActivation(m: MuscleDef): number {
  const work = m.side !== "L";
  switch (m.group) {
    case "lat": return work ? 1 : 0.15;
    case "rhomboid": return work ? 0.85 : 0.2;
    case "trap": return 0.6;
    case "reardelt": return work ? 0.8 : 0.1;
    case "biceps": return work ? 0.6 : 0.1;
    case "forearm": return work ? 0.45 : 0.2;
    case "oblique": return 0.2;
    default: return 0;
  }
}

export const MUSCLE_LABEL: Partial<Record<MuscleGroup, string>> = {
  lat: "Latissimus dorsi", rhomboid: "Rhomboid", trap: "Trapezius", reardelt: "Rear delt", biceps: "Biceps", forearm: "Lengan bawah",
};
