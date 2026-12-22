// Matematika pose 3D (tanpa three.js) supaya bisa dites dengan node --test.
// Satuan meter, sumbu y ke atas, karakter menghadap +x, sisi kanan tubuh di -z.

export type V3 = [number, number, number];

export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, s: number): V3 => [a[0] * s, a[1] * s, a[2] * s];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
export const lerp = (a: V3, b: V3, t: number): V3 => add(a, mul(sub(b, a), t));
export const dist = (a: V3, b: V3) => len(sub(a, b));

/** Interpolasi arah di permukaan bola (arah tetap satuan, panjang tulang tidak berubah). */
export function slerp(a: V3, b: V3, t: number): V3 {
  const u = norm(a);
  const v = norm(b);
  const d = Math.max(-1, Math.min(1, dot(u, v)));
  const th = Math.acos(d);
  if (th < 1e-5) return u;
  const s = Math.sin(th);
  return add(mul(u, Math.sin((1 - t) * th) / s), mul(v, Math.sin(t * th) / s));
}

/** Sudut antara dua vektor (derajat). */
export function angleBetween(a: V3, b: V3) {
  const d = dot(norm(a), norm(b));
  return (Math.acos(Math.max(-1, Math.min(1, d))) * 180) / Math.PI;
}

/** Sudut di sendi B dari titik A-B-C (derajat). */
export const jointAngle = (a: V3, b: V3, c: V3) => angleBetween(sub(a, b), sub(c, b));

/** Jarak titik P ke ruas garis AB. */
export function distToSegment(p: V3, a: V3, b: V3) {
  const ab = sub(b, a);
  const t = Math.max(0, Math.min(1, dot(sub(p, a), ab) / (dot(ab, ab) || 1)));
  return dist(p, add(a, mul(ab, t)));
}

/**
 * IK dua tulang: cari posisi sendi tengah (siku/lutut) dari pangkal ke target,
 * ditekuk ke arah `pole`. Kalau target terlalu jauh, lengan/kaki lurus ke arah target.
 */
export function twoBoneIK(root: V3, target: V3, l1: number, l2: number, pole: V3): V3 {
  const d = Math.min(dist(root, target), l1 + l2 - 1e-4);
  const dir = norm(sub(target, root));
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  // komponen pole yang tegak lurus arah
  const p = norm(sub(pole, mul(dir, dot(pole, dir))));
  return add(add(root, mul(dir, a)), mul(p, h));
}

export const easeInOut = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

export type JointName =
  | "head" | "neck" | "chest" | "pelvis"
  | "lShoulder" | "lElbow" | "lWrist"
  | "rShoulder" | "rElbow" | "rWrist"
  | "lHip" | "lKnee" | "lAnkle" | "lToe"
  | "rHip" | "rKnee" | "rAnkle" | "rToe";
export type Joints = Record<JointName, V3>;

export const BONES: [JointName, JointName][] = [
  ["head", "neck"], ["neck", "chest"], ["chest", "pelvis"],
  ["chest", "lShoulder"], ["lShoulder", "lElbow"], ["lElbow", "lWrist"],
  ["chest", "rShoulder"], ["rShoulder", "rElbow"], ["rElbow", "rWrist"],
  ["pelvis", "lHip"], ["lHip", "lKnee"], ["lKnee", "lAnkle"], ["lAnkle", "lToe"],
  ["pelvis", "rHip"], ["rHip", "rKnee"], ["rKnee", "rAnkle"], ["rAnkle", "rToe"],
];
