"use client";
import { useEffect, useRef, useState } from "react";
import { BENCH, CYCLE, DEFAULT_DIMS, PEAK_T, phaseAt, rowMetrics, rowPath, rowPose, type Phase, type RowMetrics } from "@/lib/demo3d/row";
import { makeRigDriver, type RigDriver } from "@/lib/demo3d/rigDriver";
import { MUSCLES, MUSCLE_LABEL, rowActivation } from "@/lib/demo3d/muscles";
import { BONES, type JointName, type Joints, type V3 } from "@/lib/demo3d/pose";

type Mode = "rangka" | "sudut" | "arah";
type Status = "mulai" | "puncak" | "orbit" | "pause";

const FPS = 30;
const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";
/** Karakter CC0 (lihat public/models/README.md). Kalau gagal dimuat, dipakai manekin kapsul. */
const MODEL_URL = `${BASE}/models/male_base_mesh.glb`;
const YELLOW = "#ffd166";
const CYAN = "#7fe7ff";
const LIME = "#c6f36b";

// jari-jari "otot" tiap tulang (meter)
const RADIUS: Partial<Record<`${JointName}-${JointName}`, number>> = {
  "lShoulder-lElbow": 0.058, "lElbow-lWrist": 0.046, "rShoulder-rElbow": 0.058, "rElbow-rWrist": 0.046,
  "lHip-lKnee": 0.088, "lKnee-lAnkle": 0.062, "rHip-rKnee": 0.088, "rKnee-rAnkle": 0.062,
  "lAnkle-lToe": 0.04, "rAnkle-rToe": 0.04, "neck-chest": 0.055, "head-neck": 0.05,
};

/**
 * Demo 3D Single-Arm Dumbbell Row (Three.js).
 * Garis rangka dan angka sudut dibaca langsung dari posisi sendi 3D,
 * jadi angkanya sama walau kamera diputar (orbit).
 */
export default function RowDemo3D() {
  const host = useRef<HTMLDivElement>(null);
  const [modes, setModes] = useState<Record<Mode, boolean>>({ rangka: false, sudut: true, arah: false });
  const [playing, setPlaying] = useState(true);
  const [orbit, setOrbit] = useState(false);
  const [status, setStatus] = useState<Status>("mulai");
  const [m, setM] = useState<RowMetrics>(() => rowMetrics(rowPose(0)));
  const [phase, setPhase] = useState<Phase>(() => phaseAt(0));
  const [time, setTime] = useState(0);
  const [failed, setFailed] = useState(false);

  // jembatan state React -> loop animasi
  const ctl = useRef({ playing: true, orbit: false, modes, t: 0, seek: null as number | null });
  ctl.current.playing = playing;
  ctl.current.orbit = orbit;
  ctl.current.modes = modes;

  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    let cleanup = () => {};

    (async () => {
      const THREE = await import("three");
      const { OrbitControls } = await import("three/examples/jsm/controls/OrbitControls.js");
      const { CSS2DRenderer, CSS2DObject } = await import("three/examples/jsm/renderers/CSS2DRenderer.js");
      const { GLTFLoader } = await import("three/examples/jsm/loaders/GLTFLoader.js");
      if (disposed) return;

      let renderer: InstanceType<typeof THREE.WebGLRenderer>;
      try {
        renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
      } catch {
        setFailed(true);
        return;
      }
      const W = () => el.clientWidth;
      const H = () => el.clientHeight;
      renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
      renderer.setSize(W(), H());
      renderer.shadowMap.enabled = true;
      renderer.shadowMap.type = THREE.PCFShadowMap;
      el.appendChild(renderer.domElement);
      const labels = new CSS2DRenderer();
      labels.setSize(W(), H());
      labels.domElement.style.position = "absolute";
      labels.domElement.style.inset = "0";
      labels.domElement.style.pointerEvents = "none";
      el.appendChild(labels.domElement);

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(32, W() / H(), 0.05, 50);
      camera.position.set(0.2, 1.75, 2.9);
      const controls = new OrbitControls(camera, renderer.domElement);
      controls.target.set(0.3, 0.7, 0);
      controls.enableDamping = true;
      controls.minDistance = 1.2;
      controls.maxDistance = 6;
      controls.maxPolarAngle = Math.PI * 0.49;
      controls.autoRotateSpeed = 2.2;
      controls.update();

      scene.add(new THREE.HemisphereLight(0xffffff, 0x9aa0a8, 1.6));
      const sun = new THREE.DirectionalLight(0xffffff, 2.2);
      sun.position.set(1.5, 3.5, -2);
      sun.castShadow = true;
      sun.shadow.mapSize.set(1024, 1024);
      Object.assign(sun.shadow.camera, { left: -2, right: 2, top: 2, bottom: -2 });
      scene.add(sun);
      const floor = new THREE.Mesh(new THREE.CircleGeometry(3, 48), new THREE.ShadowMaterial({ opacity: 0.22 }));
      floor.rotation.x = -Math.PI / 2;
      floor.receiveShadow = true;
      scene.add(floor);

      // ---------- karakter ----------
      const skin = new THREE.MeshStandardMaterial({ color: 0x7d838c, roughness: 0.55, metalness: 0.05 });
      const v = (p: V3) => new THREE.Vector3(p[0], p[1], p[2]);
      const pose0 = rowPose(0);
      const up = new THREE.Vector3(0, 1, 0);
      const limbs: { a: JointName; b: JointName; mesh: InstanceType<typeof THREE.Mesh> }[] = [];
      for (const [a, b] of BONES) {
        const r = RADIUS[`${a}-${b}`];
        if (!r) continue;
        const L = v(pose0[a]).distanceTo(v(pose0[b]));
        const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r, Math.max(0.01, L - r), 6, 14), skin);
        mesh.castShadow = true;
        scene.add(mesh);
        limbs.push({ a, b, mesh });
      }
      const torso = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 20), skin);
      torso.castShadow = true;
      scene.add(torso);
      const hips = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 14), skin);
      hips.castShadow = true;
      scene.add(hips);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.088, 24, 18), skin);
      head.scale.set(1, 1.15, 0.92);
      head.castShadow = true;
      scene.add(head);
      const hands = [0, 1].map(() => {
        const h = new THREE.Mesh(new THREE.SphereGeometry(0.045, 14, 10), skin);
        h.castShadow = true;
        scene.add(h);
        return h;
      });

      // otot ala anatomi: tiap otot elipsoid bertekstur serat, ditempel ke ruas tubuh
      const fiber = (() => {
        const c = document.createElement("canvas");
        c.width = 128;
        c.height = 128;
        const g = c.getContext("2d")!;
        g.fillStyle = "#808080";
        g.fillRect(0, 0, 128, 128);
        for (let x = 0; x < 128; x += 3) {
          g.fillStyle = `rgba(0,0,0,${0.25 + 0.35 * Math.abs(Math.sin(x * 1.7))})`;
          g.fillRect(x, 0, 1.2, 128);
        }
        const t = new THREE.CanvasTexture(c);
        t.wrapS = t.wrapT = THREE.RepeatWrapping;
        t.repeat.set(3, 1);
        return t;
      })();
      const muscleGeo = new THREE.SphereGeometry(1, 28, 20);
      const muscles = MUSCLES.map((def) => {
        const mat = new THREE.MeshStandardMaterial({
          color: 0x9b4f45, roughness: 0.42, metalness: 0.02, bumpMap: fiber, bumpScale: 1.4, emissive: 0xff4a1a, emissiveIntensity: 0,
        });
        const mesh = new THREE.Mesh(muscleGeo, mat);
        mesh.castShadow = true;
        scene.add(mesh);
        return { def, mesh, mat, act: rowActivation(def) };
      });
      const COOL = new THREE.Color(0x9b4f45);
      const HOT = new THREE.Color(0xff5a24);

      // karakter GLB (rig asli); manekin kapsul jadi cadangan
      let rig: RigDriver | null = null;
      let glbMat: InstanceType<typeof THREE.MeshStandardMaterial> | null = null;
      try {
        const gltf = await new GLTFLoader().loadAsync(MODEL_URL);
        if (disposed) return;
        rig = makeRigDriver(THREE, gltf.scene);
        if (rig) {
          const bodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, vertexColors: true, roughness: 0.55, metalness: 0.05 });
          glbMat = bodyMat;
          gltf.scene.traverse((o) => {
            const mesh = o as InstanceType<typeof THREE.Mesh>;
            if (mesh.isMesh) {
              mesh.material = bodyMat;
              mesh.castShadow = true;
              mesh.frustumCulled = false;
            }
          });
          scene.add(gltf.scene);
          for (const o of [...limbs.map((l) => l.mesh), torso, hips, head, ...hands]) o.visible = false;
        }
        else console.warn("[demo3d] rig GLB tidak dikenali, pakai manekin");
      } catch (err) {
        console.warn("[demo3d] gagal memuat GLB, pakai manekin", err);
        rig = null;
      }
      const dims = rig?.dims ?? DEFAULT_DIMS;

      // bangku
      const benchMat = new THREE.MeshStandardMaterial({ color: 0x3a3f46, roughness: 0.7 });
      const bw = BENCH.x1 - BENCH.x0;
      const bd = BENCH.z1 - BENCH.z0;
      const pad = new THREE.Mesh(new THREE.BoxGeometry(bw, 0.07, bd), benchMat);
      pad.position.set((BENCH.x0 + BENCH.x1) / 2, BENCH.top - 0.035, (BENCH.z0 + BENCH.z1) / 2);
      pad.castShadow = pad.receiveShadow = true;
      scene.add(pad);
      for (const lx of [BENCH.x0 + 0.08, BENCH.x1 - 0.08]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.06, BENCH.top - 0.07, 0.06), benchMat);
        leg.position.set(lx, (BENCH.top - 0.07) / 2, (BENCH.z0 + BENCH.z1) / 2);
        leg.castShadow = true;
        scene.add(leg);
        const foot = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.04, bd + 0.06), benchMat);
        foot.position.set(lx, 0.02, (BENCH.z0 + BENCH.z1) / 2);
        scene.add(foot);
      }

      // dumbel (pegangan netral, sejajar badan)
      const dumbbell = new THREE.Group();
      const steel = new THREE.MeshStandardMaterial({ color: 0x23262b, roughness: 0.35, metalness: 0.6 });
      const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.2, 12), steel);
      handle.rotation.z = Math.PI / 2;
      dumbbell.add(handle);
      for (const s of [-1, 1]) {
        const plate = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.06, 20), steel);
        plate.rotation.z = Math.PI / 2;
        plate.position.x = s * 0.11;
        plate.castShadow = true;
        dumbbell.add(plate);
      }
      scene.add(dumbbell);

      // ---------- overlay: rangka ----------
      const overlay = (color: string | number, opacity = 1) =>
        new THREE.LineBasicMaterial({ color, depthTest: false, transparent: true, opacity });
      const skelGeo = new THREE.BufferGeometry();
      skelGeo.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(BONES.length * 6), 3));
      const skeleton = new THREE.LineSegments(skelGeo, overlay(LIME));
      skeleton.renderOrder = 10;
      scene.add(skeleton);
      const dotMat = new THREE.MeshBasicMaterial({ color: 0xffffff, depthTest: false });
      const jointNames = Object.keys(pose0) as JointName[];
      const dots = jointNames.map(() => {
        const d = new THREE.Mesh(new THREE.SphereGeometry(0.014, 10, 8), dotMat);
        d.renderOrder = 11;
        scene.add(d);
        return d;
      });

      // ---------- overlay: sudut ----------
      const ARC_N = 24;
      const makeArc = (color: string) => {
        const g = new THREE.BufferGeometry();
        g.setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array((ARC_N + 1) * 3), 3));
        const line = new THREE.Line(g, overlay(color));
        line.renderOrder = 12;
        scene.add(line);
        const rays = new THREE.LineSegments(new THREE.BufferGeometry().setAttribute("position", new THREE.Float32BufferAttribute(new Float32Array(12), 3)), overlay(color, 0.9));
        rays.renderOrder = 12;
        scene.add(rays);
        const div = document.createElement("div");
        div.style.cssText = `font:800 13px system-ui;color:${color};background:rgba(10,14,12,.78);padding:2px 6px;border-radius:8px;border:1px solid ${color}66;white-space:nowrap`;
        const label = new CSS2DObject(div);
        scene.add(label);
        return { line, rays, label, div };
      };
      const elbowArc = makeArc(YELLOW);
      const shoulderArc = makeArc(CYAN);
      const tmpA = new THREE.Vector3();
      const tmpB = new THREE.Vector3();
      const setArc = (arc: ReturnType<typeof makeArc>, center: V3, to1: V3, to2: V3, r: number, text: string, labelK = 2.4) => {
        const c = v(center);
        const a = v(to1).sub(c).normalize();
        const b = v(to2).sub(c).normalize();
        const ang = a.angleTo(b);
        const axis = tmpA.copy(a).cross(b).normalize();
        const pos = arc.line.geometry.getAttribute("position") as InstanceType<typeof THREE.BufferAttribute>;
        for (let i = 0; i <= ARC_N; i++) {
          tmpB.copy(a).applyAxisAngle(axis, (ang * i) / ARC_N).multiplyScalar(r).add(c);
          pos.setXYZ(i, tmpB.x, tmpB.y, tmpB.z);
        }
        pos.needsUpdate = true;
        const rp = arc.rays.geometry.getAttribute("position") as InstanceType<typeof THREE.BufferAttribute>;
        const e1 = v(to1).sub(c).normalize().multiplyScalar(r * 1.9).add(c);
        const e2 = v(to2).sub(c).normalize().multiplyScalar(r * 1.9).add(c);
        rp.setXYZ(0, c.x, c.y, c.z); rp.setXYZ(1, e1.x, e1.y, e1.z);
        rp.setXYZ(2, c.x, c.y, c.z); rp.setXYZ(3, e2.x, e2.y, e2.z);
        rp.needsUpdate = true;
        const mid = tmpB.copy(a).applyAxisAngle(axis, ang / 2).multiplyScalar(r * labelK).add(c);
        arc.label.position.copy(mid);
        arc.div.textContent = text;
      };

      // ---------- overlay: arah gerak ----------
      const path = rowPath(dims);
      const pathLine = (pts: V3[], color: string) => {
        const g = new THREE.BufferGeometry().setFromPoints(pts.map(v));
        const l = new THREE.Line(g, new THREE.LineDashedMaterial({ color, dashSize: 0.03, gapSize: 0.02, depthTest: false, transparent: true }));
        l.computeLineDistances();
        l.renderOrder = 9;
        scene.add(l);
        const cone = new THREE.Mesh(new THREE.ConeGeometry(0.025, 0.07, 14), new THREE.MeshBasicMaterial({ color, depthTest: false }));
        cone.renderOrder = 9;
        scene.add(cone);
        return { l, cone, pts };
      };
      const elbowPath = pathLine(path.elbow, YELLOW);
      const wristPath = pathLine(path.wrist, CYAN);
      const pointCone = (p: ReturnType<typeof pathLine>, up: boolean) => {
        const n = p.pts.length;
        const [from, to] = up ? [p.pts[n - 3], p.pts[n - 1]] : [p.pts[2], p.pts[0]];
        p.cone.position.copy(v(to));
        p.cone.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), v(to).sub(v(from)).normalize());
      };

      // ---------- update per frame ----------
      const placeLimb = (mesh: InstanceType<typeof THREE.Mesh>, a: V3, b: V3) => {
        const pa = v(a);
        const pb = v(b);
        mesh.position.copy(pa).add(pb).multiplyScalar(0.5);
        mesh.quaternion.setFromUnitVectors(up, pb.sub(pa).normalize());
      };
      // elipsoid badan dengan orientasi penuh: y = sepanjang tulang belakang, z = ke kanan tubuh
      const basis = new THREE.Matrix4();
      const placeTrunk = (mesh: InstanceType<typeof THREE.Mesh>, center: InstanceType<typeof THREE.Vector3>, j: Joints, sx: number, sy: number, sz: number) => {
        const yAx = v(j.chest).sub(v(j.pelvis)).normalize();
        const zRaw = v(j.rShoulder).sub(v(j.lShoulder)).normalize();
        const xAx = new THREE.Vector3().crossVectors(yAx, zRaw).normalize();
        const zAx = new THREE.Vector3().crossVectors(xAx, yAx).normalize();
        basis.makeBasis(xAx, yAx, zAx);
        mesh.quaternion.setFromRotationMatrix(basis);
        mesh.position.copy(center);
        mesh.scale.set(sx, sy, sz);
      };

      const apply = (j: Joints, ph: Phase) => {
        for (const { a, b, mesh } of limbs) placeLimb(mesh, j[a], j[b]);
        placeTrunk(torso, v(j.chest).lerp(v(j.pelvis), 0.42), j, 0.12, 0.27, 0.19);
        placeTrunk(hips, v(j.pelvis), j, 0.11, 0.11, 0.165);
        head.position.copy(v(j.head));
        hands[0].position.copy(v(j.lWrist));
        hands[1].position.copy(v(j.rWrist));
        // dumbel di telapak: sedikit melewati pergelangan searah lengan bawah
        dumbbell.position.copy(v(j.rWrist)).add(v(j.rWrist).sub(v(j.rElbow)).normalize().multiplyScalar(0.07));

        // otot
        const work = ph.key === "tarik" ? 1 : ph.key === "tahan" ? 0.95 : ph.key === "turun" ? 0.6 : 0.15;
        const yT = v(j.chest).sub(v(j.pelvis)).normalize();
        const zT0 = v(j.rShoulder).sub(v(j.lShoulder)).normalize();
        const xT = new THREE.Vector3().crossVectors(yT, zT0).normalize();
        const zT = new THREE.Vector3().crossVectors(xT, yT).normalize();
        const facing = new THREE.Vector3(1, 0, 0);
        for (const { def, mesh, mat, act } of muscles) {
          let ax: InstanceType<typeof THREE.Vector3>, ay: InstanceType<typeof THREE.Vector3>, az: InstanceType<typeof THREE.Vector3>;
          if (def.seg === "trunk") {
            ax = xT; ay = yT; az = zT;
            mesh.position.copy(v(j.pelvis)).addScaledVector(xT, def.at[0] * 1.12).addScaledVector(yT, def.at[1]).addScaledVector(zT, def.at[2] * 1.08);
          } else {
            const A = v(j[def.seg[0]]);
            const B = v(j[def.seg[1]]);
            ay = B.clone().sub(A).normalize();
            // "depan" ruas: arah hadap badan (lengan) atau arah hadap karakter (kaki), tegak lurus tulang
            const ref = def.group === "quad" || def.group === "hamstring" || def.group === "calf" ? facing : xT;
            ax = ref.clone().addScaledVector(ay, -ref.dot(ay));
            if (ax.lengthSq() < 1e-4) ax = zT.clone().cross(ay);
            ax.normalize();
            az = new THREE.Vector3().crossVectors(ax, ay).normalize();
            mesh.position.copy(A).lerp(B, def.at[0]).addScaledVector(ax, def.at[1] * 1.15).addScaledVector(az, def.at[2]);
          }
          basis.makeBasis(ax, ay, az);
          mesh.quaternion.setFromRotationMatrix(basis);
          mesh.scale.set(def.r[0] * 1.18, def.r[1] * 1.05, def.r[2] * 1.15);
          const level = act * work;
          mat.color.copy(COOL).lerp(HOT, Math.min(1, level * 1.2));
          mat.emissiveIntensity = level * 0.55;
        }

        // rangka
        const sp = skelGeo.getAttribute("position") as InstanceType<typeof THREE.BufferAttribute>;
        BONES.forEach(([a, b], i) => {
          sp.setXYZ(i * 2, ...j[a]);
          sp.setXYZ(i * 2 + 1, ...j[b]);
        });
        sp.needsUpdate = true;
        jointNames.forEach((n, i) => dots[i].position.copy(v(j[n])));

        const mt = rowMetrics(j);
        setArc(elbowArc, j.rElbow, j.rShoulder, j.rWrist, 0.06, `${Math.round(mt.elbow)}°`);
        setArc(shoulderArc, j.rShoulder, j.rElbow, j.pelvis, 0.08, `${Math.round(mt.upperArmTorso)}°`, 3.6);
        const goingUp = ph.key === "tarik" || ph.key === "tahan";
        pointCone(elbowPath, goingUp);
        pointCone(wristPath, goingUp);
        return mt;
      };

      const setVisible = () => {
        const md = ctl.current.modes;
        skeleton.visible = md.rangka;
        dots.forEach((d) => (d.visible = md.rangka));
        const bodyOpacity = md.rangka ? 0.35 : 1;
        for (const mat of glbMat ? [skin, glbMat] : [skin]) {
          mat.transparent = md.rangka;
          mat.opacity = bodyOpacity;
        }
        for (const a of [elbowArc, shoulderArc]) {
          a.line.visible = a.rays.visible = a.label.visible = md.sudut;
          a.div.style.display = md.sudut ? "" : "none";
        }
        for (const p of [elbowPath, wristPath]) p.l.visible = p.cone.visible = md.arah;
      };

      const onResize = () => {
        camera.aspect = W() / H();
        camera.updateProjectionMatrix();
        renderer.setSize(W(), H());
        labels.setSize(W(), H());
      };
      const ro = new ResizeObserver(onResize);
      ro.observe(el);

      let last = performance.now();
      let lastUi = 0;
      let raf = 0;
      const loop = (now: number) => {
        const dt = Math.min(0.1, (now - last) / 1000);
        last = now;
        const c = ctl.current;
        if (c.seek != null) {
          c.t = c.seek;
          c.seek = null;
        } else if (c.playing) c.t = (c.t + dt) % CYCLE;
        controls.autoRotate = c.orbit;
        controls.update();
        setVisible();
        const ph = phaseAt(c.t);
        const target = rowPose(c.t, dims);
        const mt = apply(rig ? rig.apply(target) : target, ph);
        renderer.render(scene, camera);
        labels.render(scene, camera);
        if (now - lastUi > 66) {
          lastUi = now;
          setM(mt);
          setPhase(ph);
          setTime(c.t);
        }
        raf = requestAnimationFrame(loop);
      };
      raf = requestAnimationFrame(loop);

      cleanup = () => {
        cancelAnimationFrame(raf);
        ro.disconnect();
        controls.dispose();
        scene.traverse((o) => {
          const mesh = o as InstanceType<typeof THREE.Mesh>;
          mesh.geometry?.dispose?.();
        });
        renderer.dispose();
        renderer.domElement.remove();
        labels.domElement.remove();
      };
    })();

    return () => {
      disposed = true;
      cleanup();
    };
  }, []);

  const frame = Math.round(time * FPS);
  const toggle = (k: Mode) => setModes((s) => ({ ...s, [k]: !s[k] }));
  const activeModes = (Object.keys(modes) as Mode[]).filter((k) => modes[k]);
  const statusText =
    status === "puncak"
      ? `Puncak dibekukan · Frame ${frame} · ${time.toFixed(2).replace(".", ",")} dtk`
      : status === "orbit"
        ? "Orbit · frame dan angka tetap sama"
        : status === "pause"
          ? `Pause · Frame ${frame} · ${time.toFixed(2).replace(".", ",")} dtk`
          : `${phase.label} · ${activeModes.length ? activeModes.map((k) => ({ rangka: "Rangka", sudut: "Sudut", arah: "Arah gerak" })[k]).join(" + ") + " aktif" : "tanpa overlay"}`;

  const btn = (on: boolean) =>
    `rounded-xl border px-2 py-2.5 text-sm font-bold transition active:scale-95 ${on ? "border-[#c6f36b] bg-[#c6f36b] text-[#10170c]" : "border-white/15 bg-white/[0.03] text-text hover:border-white/30"}`;

  return (
    <div className="space-y-3 rounded-2xl border border-[#c6f36b]/25 bg-[#0f1612] p-3">
      <div className="flex items-baseline justify-between gap-2">
        <p className="text-xs text-[#c6f36b]">3D interaktif · satu karakter</p>
        <p className="text-[11px] text-muted">geser untuk memutar · cubit/scroll untuk zoom</p>
      </div>
      <p className="text-sm font-bold">{statusText}</p>
      <div className="grid grid-cols-3 gap-2">
        <button className={btn(modes.rangka)} onClick={() => toggle("rangka")}>Rangka</button>
        <button className={btn(modes.sudut)} onClick={() => toggle("sudut")}>Sudut</button>
        <button className={btn(modes.arah)} onClick={() => toggle("arah")}>Arah Gerak</button>
      </div>

      <div className="rounded-xl border border-[#ffd166]/40 p-3">
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="text-sm text-muted">Sudut siku</div>
            <div className="text-3xl font-black tabular-nums" style={{ color: YELLOW }}>{Math.round(m.elbow)}°</div>
          </div>
          <div className="border-l border-white/10 pl-3">
            <div className="text-sm text-muted">Lengan atas terhadap badan</div>
            <div className="text-3xl font-black tabular-nums" style={{ color: CYAN }}>{Math.round(m.upperArmTorso)}°</div>
          </div>
        </div>
        <p className="mt-1 text-xs text-muted">Jarak siku ke badan {m.elbowToBodyCm.toFixed(1).replace(".", ",")} cm</p>
        <p className="mt-1 text-[11px] text-muted">Ukuran animasi 3D. Sudut latihan tiap orang bisa berbeda.</p>
      </div>

      <div ref={host} className="relative aspect-[4/3.6] w-full touch-none overflow-hidden rounded-xl bg-[radial-gradient(circle_at_50%_35%,#f2f3f5,#c9ccd1_70%,#b5b9bf)]">
        {failed && <p className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-[#333]">Browser ini tidak mendukung WebGL, jadi demo 3D tidak bisa ditampilkan.</p>}
      </div>

      <div className="grid grid-cols-4 gap-2">
        <button
          className={btn(playing && !orbit)}
          onClick={() => {
            setPlaying(true);
            setOrbit(false);
            setStatus("mulai");
          }}
        >
          Putar
        </button>
        <button
          className={btn(!playing && status !== "puncak")}
          onClick={() => {
            setPlaying(false);
            setStatus(orbit ? "orbit" : "pause");
          }}
        >
          Pause
        </button>
        <button
          className={btn(status === "puncak")}
          onClick={() => {
            setPlaying(false);
            ctl.current.seek = PEAK_T;
            setStatus("puncak");
          }}
        >
          Puncak
        </button>
        <button
          className={btn(orbit)}
          onClick={() => {
            const next = !orbit;
            setOrbit(next);
            if (next) {
              setPlaying(false);
              setStatus("orbit");
            } else setStatus(playing ? "mulai" : "pause");
          }}
        >
          Orbit
        </button>
      </div>

      <input
        type="range"
        min={0}
        max={CYCLE}
        step={1 / FPS}
        value={time}
        aria-label="Geser waktu animasi"
        className="w-full accent-[#c6f36b]"
        onChange={(e) => {
          setPlaying(false);
          if (status === "mulai") setStatus("pause");
          ctl.current.seek = Number(e.target.value);
        }}
      />
      <div className="flex flex-wrap gap-1.5 text-xs">
        <span className="chip">Otot aktif:</span>
        {["lat", "rhomboid", "reardelt", "biceps", "trap"].map((k) => MUSCLE_LABEL[k as keyof typeof MUSCLE_LABEL]!).map((x, i) => (
          <span key={x} className="chip" style={{ borderColor: `rgba(255,106,42,${phase.key === "bawah" ? 0.2 : 0.8 - i * 0.15})`, color: "#ffb38a" }}>{x}</span>
        ))}
      </div>
    </div>
  );
}
