// Single-Arm Dumbbell Row: pose 3D per waktu + angka sudut yang dibaca dari sendi.
import {
  add, dist, distToSegment, easeInOut, jointAngle, angleBetween, mul, norm, slerp, sub, twoBoneIK,
  type Joints, type V3,
} from "./pose.ts";

// Ukuran tubuh (meter)
const UPPER_ARM = 0.3;
const FOREARM = 0.28;
const THIGH = 0.45;
const SHIN = 0.44;
const TORSO = 0.52;
const HALF_SHOULDER = 0.19;
const HALF_HIP = 0.1;
const TORSO_TILT = 25; // derajat di atas horizontal

// Karakter menghadap +x, sisi kanan tubuh di +z (sistem koordinat tangan kanan, y ke atas).
export const BENCH = { x0: 0.5, x1: 1.05, z0: -0.42, z1: 0.05, top: 0.66 };

/** Durasi satu rep (detik) dan pembagian fasenya. */
export const TEMPO = { pull: 1.0, hold: 0.45, lower: 1.6, rest: 0.45 };
export const CYCLE = TEMPO.pull + TEMPO.hold + TEMPO.lower + TEMPO.rest;
/** Waktu saat dumbel di titik tertinggi (dipakai tombol "Puncak"). */
export const PEAK_T = TEMPO.pull + TEMPO.hold / 2;

export type Phase = { key: "tarik" | "tahan" | "turun" | "bawah"; label: string; amount: number };

/** Posisi gerak 0 (bawah) .. 1 (puncak) dan fase pada waktu t. */
export function phaseAt(t: number): Phase {
  const x = ((t % CYCLE) + CYCLE) % CYCLE;
  if (x < TEMPO.pull) return { key: "tarik", label: "Tarik siku ke pinggul", amount: easeInOut(x / TEMPO.pull) };
  if (x < TEMPO.pull + TEMPO.hold) return { key: "tahan", label: "Puncak, remas punggung", amount: 1 };
  if (x < TEMPO.pull + TEMPO.hold + TEMPO.lower)
    return { key: "turun", label: "Turunkan perlahan", amount: 1 - easeInOut((x - TEMPO.pull - TEMPO.hold) / TEMPO.lower) };
  return { key: "bawah", label: "Stretch di bawah", amount: 0 };
}

const rad = (d: number) => (d * Math.PI) / 180;

// arah lengan kanan (kerja) di posisi bawah dan puncak
const UA_BOTTOM: V3 = norm([0.06, -1, 0.02]);
const FA_BOTTOM: V3 = norm([0.2, -1, 0.02]);
const UA_TOP: V3 = norm([-1, -0.1, -0.12]);
const FA_TOP: V3 = norm([0.04, -1, 0]);

export function rowPose(t: number): Joints {
  const { amount: p } = phaseAt(t);
  // sedikit rotasi badan saat menarik (dada terbuka ke kanan)
  const twist = rad(6 * p);
  const tilt = rad(TORSO_TILT + 2 * p);
  const pelvis: V3 = [0, 0.86, 0];
  const fwd: V3 = [Math.cos(tilt), Math.sin(tilt), 0];
  const chest = add(pelvis, mul(fwd, TORSO));
  const side: V3 = norm([Math.sin(twist) * 0.3, -Math.sin(twist), -Math.cos(twist)]); // ke kanan tubuh (-z)
  const rShoulder = add(chest, mul(side, HALF_SHOULDER));
  const lShoulder = add(chest, mul(side, -HALF_SHOULDER));
  const neck = add(chest, mul(fwd, 0.08));
  const head = add(neck, mul(norm([1, 0.25, 0]), 0.17));

  // lengan kiri bertumpu di bangku
  const lWrist: V3 = [0.78, BENCH.top + 0.03, 0.2];
  const lElbow = twoBoneIK(lShoulder, lWrist, UPPER_ARM, FOREARM, [-0.3, 0, 1]);

  // lengan kanan: arah tulang diinterpolasi (panjang tetap)
  const ua = slerp(UA_BOTTOM, UA_TOP, p);
  const fa = slerp(FA_BOTTOM, FA_TOP, p);
  const rElbow = add(rShoulder, mul(ua, UPPER_ARM));
  const rWrist = add(rElbow, mul(fa, FOREARM));

  // kaki: kuda-kuda maju-mundur
  const lHip = add(pelvis, [0, 0, HALF_HIP]);
  const rHip = add(pelvis, [0, 0, -HALF_HIP]);
  const lAnkle: V3 = [0.32, 0.08, 0.2];
  const rAnkle: V3 = [-0.36, 0.08, -0.2];
  const lKnee = twoBoneIK(lHip, lAnkle, THIGH, SHIN, [1, 0, 0]);
  const rKnee = twoBoneIK(rHip, rAnkle, THIGH, SHIN, [1, 0, 0]);
  const lToe: V3 = [0.48, 0.02, 0.22];
  const rToe: V3 = [-0.22, 0.02, -0.22];

  // pose di atas disusun dengan sisi kanan di -z; cerminkan supaya kanan = +z
  const j: Joints = {
    head, neck, chest, pelvis,
    lShoulder, lElbow, lWrist, rShoulder, rElbow, rWrist,
    lHip, lKnee, lAnkle, lToe, rHip, rKnee, rAnkle, rToe,
  };
  for (const k of Object.keys(j) as (keyof Joints)[]) j[k] = [j[k][0], j[k][1], -j[k][2]];
  return j;
}

export type RowMetrics = { elbow: number; upperArmTorso: number; elbowToBodyCm: number };

/** Semua angka dihitung dari posisi sendi 3D, jadi tidak tergantung sudut kamera. */
export function rowMetrics(j: Joints): RowMetrics {
  const elbow = jointAngle(j.rShoulder, j.rElbow, j.rWrist);
  const torsoDown = sub(j.pelvis, j.chest);
  const upperArmTorso = angleBetween(sub(j.rElbow, j.rShoulder), torsoDown);
  // jarak siku ke sisi badan (garis bahu kanan - pinggul kanan), dikurangi tebal badan ~6 cm
  const elbowToBodyCm = Math.max(0, distToSegment(j.rElbow, j.rShoulder, j.rHip) * 100 - 6);
  return { elbow, upperArmTorso, elbowToBodyCm };
}

/** Jalur siku dan dumbel selama satu rep (untuk panah "Arah Gerak"). */
export function rowPath(samples = 24): { elbow: V3[]; wrist: V3[] } {
  const elbow: V3[] = [];
  const wrist: V3[] = [];
  for (let i = 0; i <= samples; i++) {
    const t = (i / samples) * TEMPO.pull;
    const j = rowPose(t);
    elbow.push(j.rElbow);
    wrist.push(j.rWrist);
  }
  return { elbow, wrist };
}

export const rowBoneLengthsOk = (j: Joints) =>
  Math.abs(dist(j.rShoulder, j.rElbow) - UPPER_ARM) < 1e-6 && Math.abs(dist(j.rElbow, j.rWrist) - FOREARM) < 1e-6;

