"use client";
// Menggerakkan tulang model GLB (rig Rigify / Mixamo) supaya mengikuti pose sendi dari lib/demo3d.
// Tiap tulang diputar agar arahnya menunjuk ke sendi berikutnya; posisi sendi model lalu dibaca balik,
// jadi angka sudut di layar benar-benar berasal dari sendi 3D model.
import type * as T from "three";
import type { JointName, Joints, V3 } from "./pose.ts";
import type { BodyDims } from "./row.ts";

type Three = typeof T;

// Nama tulang yang dicari (Rigify dulu, lalu Mixamo).
const NAMES: Record<string, string[]> = {
  hips: ["spine", "mixamorigHips", "Hips"],
  spine1: ["spine.001", "mixamorigSpine"],
  spine2: ["spine.002", "mixamorigSpine1"],
  spine3: ["spine.003", "mixamorigSpine2"],
  neck: ["spine.004", "mixamorigNeck", "Neck"],
  head: ["spine.005", "spine.006", "mixamorigHead", "Head"],
  lUpperArm: ["upper_arm.L", "mixamorigLeftArm"],
  lForearm: ["forearm.L", "mixamorigLeftForeArm"],
  lHand: ["hand.L", "mixamorigLeftHand"],
  rUpperArm: ["upper_arm.R", "mixamorigRightArm"],
  rForearm: ["forearm.R", "mixamorigRightForeArm"],
  rHand: ["hand.R", "mixamorigRightHand"],
  lThigh: ["thigh.L", "mixamorigLeftUpLeg"],
  lShin: ["shin.L", "mixamorigLeftLeg"],
  lFoot: ["foot.L", "mixamorigLeftFoot"],
  lToe: ["toe.L", "mixamorigLeftToeBase"],
  rThigh: ["thigh.R", "mixamorigRightUpLeg"],
  rShin: ["shin.R", "mixamorigRightLeg"],
  rFoot: ["foot.R", "mixamorigRightFoot"],
  rToe: ["toe.R", "mixamorigRightToeBase"],
};
type Key = keyof typeof NAMES;

export type MuscleKey = "lat" | "rhomb" | "delt" | "bicep";

export type RigDriver = {
  dims: BodyDims;
  /** Warnai otot di kulit model (0 = tidak aktif, 1 = paling aktif). */
  setMuscles: (level: Record<MuscleKey, number>) => void;
  /** Pose model mengikuti sendi target, lalu kembalikan posisi sendi model yang sebenarnya. */
  apply: (target: Joints) => Joints;
};

export function makeRigDriver(THREE: Three, root: T.Object3D, heightM = 1.75): RigDriver | null {
  // GLTFLoader membuang karakter . : / [ ] dari nama node ("upper_arm.R" -> "upper_armR")
  const clean = (n: string) => n.replace(/[.:/[\]\s]/g, "");
  const bones = new Map<string, T.Bone>();
  root.traverse((o) => {
    if ((o as T.Bone).isBone) bones.set(clean(o.name), o as T.Bone);
  });
  const b = {} as Record<Key, T.Bone>;
  for (const k of Object.keys(NAMES) as Key[]) {
    const found = NAMES[k].map((n) => bones.get(clean(n))).find(Boolean);
    if (!found) return null;
    b[k] = found;
  }
  // ---- peta otot di kulit (dihitung sekali dari pose awal) ----
  root.updateWorldMatrix(true, true);
  const skinned: T.SkinnedMesh[] = [];
  root.traverse((o) => {
    if ((o as T.SkinnedMesh).isSkinnedMesh) skinned.push(o as T.SkinnedMesh);
  });
  if (!skinned.length) return null;
  const GRAY = new THREE.Color(0x6a7078);
  const HOT = new THREE.Color(0xff6a2a);
  const masks = skinned.map((mesh) => {
    const inv = mesh.matrixWorld.clone().invert();
    const loc = (bone: T.Object3D) => bone.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
    const hips = loc(b.hips);
    const top = loc(b.neck);
    const rArm = loc(b.rUpperArm);
    const lArm = loc(b.lUpperArm);
    const up = top.clone().sub(hips);
    const T_LEN = up.length();
    up.normalize();
    const right = rArm.clone().sub(lArm).normalize();
    const fwdFoot = loc(b.rToe).sub(loc(b.rFoot));
    const back = fwdFoot.sub(up.clone().multiplyScalar(fwdFoot.dot(up))).normalize().negate();
    const pos = mesh.geometry.getAttribute("position");
    const si = mesh.geometry.getAttribute("skinIndex");
    const sw = mesh.geometry.getAttribute("skinWeight");
    const boneIdx = (bn: T.Bone) => mesh.skeleton.bones.indexOf(bn);
    const iUpper = boneIdx(b.rUpperArm);
    const n = pos.count;
    const m = { lat: new Float32Array(n), rhomb: new Float32Array(n), delt: new Float32Array(n), bicep: new Float32Array(n) };
    const p = new THREE.Vector3();
    const clamp = (x: number) => Math.max(0, Math.min(1, x));
    for (let i = 0; i < n; i++) {
      p.fromBufferAttribute(pos, i).sub(hips);
      const sx = p.dot(right) / T_LEN; // + = kanan
      const uy = p.dot(up) / T_LEN; // 0 = pinggul, 1 = leher
      const bk = p.dot(back) / T_LEN; // + = punggung
      let wUpper = 0;
      for (let k = 0; k < 4; k++) if (si.getComponent(i, k) === iUpper) wUpper += sw.getComponent(i, k);
      const onTorso = Math.abs(sx) < 0.42 && uy > 0.1 && uy < 1.0;
      m.lat[i] = onTorso ? clamp((sx - 0.08) * 6) * clamp((bk + 0.02) * 12) * clamp((uy - 0.25) * 4) * clamp((0.92 - uy) * 6) : 0;
      m.rhomb[i] = onTorso ? clamp(1 - Math.abs(sx - 0.1) * 10) * clamp(bk * 12) * clamp((uy - 0.68) * 6) : 0;
      m.delt[i] = clamp(wUpper * 2) * clamp(1 - p.clone().add(hips).distanceTo(rArm) / (0.3 * T_LEN)) * clamp(bk * 8 + 0.6);
      m.bicep[i] = clamp(wUpper * 1.5) * clamp(-bk * 10 + 0.2) * clamp(p.clone().add(hips).distanceTo(rArm) / (0.25 * T_LEN) - 0.3);
    }
    const colors = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) GRAY.toArray(colors, i * 3);
    mesh.geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    return { mesh, m, colors };
  });
  const tmpC = new THREE.Color();
  const setMuscles = (lv: Record<MuscleKey, number>) => {
    for (const { mesh, m, colors } of masks) {
      for (let i = 0; i < colors.length / 3; i++) {
        const a = Math.min(1, m.lat[i] * lv.lat + m.rhomb[i] * lv.rhomb + m.delt[i] * lv.delt + m.bicep[i] * lv.bicep);
        tmpC.copy(GRAY).lerp(HOT, a).toArray(colors, i * 3);
      }
      mesh.geometry.getAttribute("color").needsUpdate = true;
    }
  };

  const rest = new Map<T.Bone, T.Quaternion>();
  bones.forEach((bone) => rest.set(bone, bone.quaternion.clone()));

  const wp = (o: T.Object3D) => o.getWorldPosition(new THREE.Vector3());
  const toV3 = (v: T.Vector3): V3 => [v.x, v.y, v.z];

  // 1) skala ke tinggi badan, 2) putar supaya menghadap +x (arah telapak kaki)
  root.updateWorldMatrix(true, true);
  const box = new THREE.Box3().setFromObject(root);
  const h = box.max.y - box.min.y;
  if (h > 0) root.scale.multiplyScalar(heightM / h);
  root.updateWorldMatrix(true, true);
  const footDir = wp(b.rToe).sub(wp(b.rFoot)).setY(0).normalize();
  root.rotateY(Math.atan2(footDir.z, footDir.x)); // putar footDir ke +x
  root.updateWorldMatrix(true, true);
  // sisi kanan model harus di +z; kalau tidak, nama L/R model terbalik
  if (wp(b.rUpperArm).z < wp(b.lUpperArm).z) {
    const swap = (a: Key, c: Key) => ([b[a], b[c]] = [b[c], b[a]]);
    swap("lUpperArm", "rUpperArm"); swap("lForearm", "rForearm"); swap("lHand", "rHand");
    swap("lThigh", "rThigh"); swap("lShin", "rShin"); swap("lFoot", "rFoot"); swap("lToe", "rToe");
  }

  const d = (a: T.Object3D, c: T.Object3D) => wp(a).distanceTo(wp(c));
  const shoulderMid = wp(b.lUpperArm).add(wp(b.rUpperArm)).multiplyScalar(0.5);
  const dims: BodyDims = {
    upperArm: d(b.rUpperArm, b.rForearm),
    forearm: d(b.rForearm, b.rHand),
    thigh: d(b.rThigh, b.rShin),
    shin: d(b.rShin, b.rFoot),
    torso: shoulderMid.distanceTo(wp(b.hips)),
    halfShoulder: d(b.lUpperArm, b.rUpperArm) / 2,
    halfHip: d(b.lThigh, b.rThigh) / 2,
  };

  const qa = new THREE.Quaternion();
  const qb = new THREE.Quaternion();
  const qp = new THREE.Quaternion();
  /** Putar `bone` (dalam ruang dunia) supaya arah bone -> child sama dengan arah from -> to. */
  const aim = (bone: T.Bone, child: T.Object3D, from: V3, to: V3) => {
    bone.updateWorldMatrix(true, true);
    const cur = wp(child).sub(wp(bone)).normalize();
    const want = new THREE.Vector3(to[0] - from[0], to[1] - from[1], to[2] - from[2]).normalize();
    qa.setFromUnitVectors(cur, want);
    bone.getWorldQuaternion(qb);
    qb.premultiply(qa);
    (bone.parent ?? root).getWorldQuaternion(qp);
    bone.quaternion.copy(qp.invert().multiply(qb));
  };

  const apply = (j: Joints): Joints => {
    bones.forEach((bone) => bone.quaternion.copy(rest.get(bone)!));
    // geser seluruh model supaya pinggul di posisi target
    root.updateWorldMatrix(true, true);
    const off = new THREE.Vector3(...j.pelvis).sub(wp(b.hips));
    root.position.add(off);
    // badan: semua ruas tulang belakang searah pinggul -> bahu
    aim(b.hips, b.spine1, j.pelvis, j.chest);
    aim(b.spine1, b.spine2, j.pelvis, j.chest);
    aim(b.spine2, b.spine3, j.pelvis, j.chest);
    aim(b.spine3, b.neck, j.pelvis, j.chest);
    aim(b.neck, b.head, j.neck, j.head);
    // lengan dan kaki
    aim(b.rUpperArm, b.rForearm, j.rShoulder, j.rElbow);
    aim(b.rForearm, b.rHand, j.rElbow, j.rWrist);
    aim(b.lUpperArm, b.lForearm, j.lShoulder, j.lElbow);
    aim(b.lForearm, b.lHand, j.lElbow, j.lWrist);
    aim(b.rThigh, b.rShin, j.rHip, j.rKnee);
    aim(b.rShin, b.rFoot, j.rKnee, j.rAnkle);
    aim(b.rFoot, b.rToe, j.rAnkle, j.rToe);
    aim(b.lThigh, b.lShin, j.lHip, j.lKnee);
    aim(b.lShin, b.lFoot, j.lKnee, j.lAnkle);
    aim(b.lFoot, b.lToe, j.lAnkle, j.lToe);
    root.updateWorldMatrix(true, true);

    // baca balik posisi sendi model
    const P = (o: T.Object3D) => toV3(wp(o));
    const lS = wp(b.lUpperArm);
    const rS = wp(b.rUpperArm);
    const out: Partial<Joints> = {
      pelvis: P(b.hips),
      chest: toV3(lS.clone().add(rS).multiplyScalar(0.5)),
      neck: P(b.neck),
      head: toV3(wp(b.head).add(wp(b.head).sub(wp(b.neck)).multiplyScalar(0.6))),
      lShoulder: toV3(lS), lElbow: P(b.lForearm), lWrist: P(b.lHand),
      rShoulder: toV3(rS), rElbow: P(b.rForearm), rWrist: P(b.rHand),
      lHip: P(b.lThigh), lKnee: P(b.lShin), lAnkle: P(b.lFoot), lToe: P(b.lToe),
      rHip: P(b.rThigh), rKnee: P(b.rShin), rAnkle: P(b.rFoot), rToe: P(b.rToe),
    };
    return out as Record<JointName, V3>;
  };

  return { dims, apply, setMuscles };
}
