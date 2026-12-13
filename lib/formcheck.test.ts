import { test } from "node:test";
import assert from "node:assert/strict";
import { analyze, angle, findReps, type PoseFrame, type Pt } from "./formcheck.ts";

const W = 720;
const H = 1280;

/** Orang berdiri menyamping, curl dengan siku diam. elbowDeg(t) menentukan sudut siku. */
function curlFrames(elbowDeg: (t: number) => number, dur: number, fps = 30): PoseFrame[] {
  const frames: PoseFrame[] = [];
  for (let i = 0; i <= dur * fps; i++) {
    const t = i / fps;
    const lm: Pt[] = Array.from({ length: 33 }, () => ({ x: 0.5, y: 0.5, visibility: 0.9 }));
    const set = (idx: number[], x: number, y: number) => idx.forEach((k) => (lm[k] = { x, y, visibility: 0.95 }));
    set([0], 0.5, 0.15);
    set([11, 12], 0.5, 0.3);
    set([13, 14], 0.5, 0.45);
    set([23, 24], 0.5, 0.55);
    set([25, 26], 0.5, 0.72);
    set([27, 28], 0.5, 0.88);
    set([29, 30, 31, 32], 0.5, 0.9);
    // lengan bawah: sudut siku a -> pergelangan berputar ke depan (x+) dan ke atas
    const a = (elbowDeg(t) * Math.PI) / 180;
    const L = 0.12; // ternormalisasi terhadap tinggi
    const wx = 0.5 + (Math.sin(a) * L * H) / W;
    const wy = 0.45 - Math.cos(a) * L;
    set([15, 16], wx, wy);
    frames.push({ t, lm });
  }
  return frames;
}

/** Satu rep: 1 dtk angkat, 0.3 tahan, `down` dtk turun, 0.5 istirahat di bawah. */
const repProfile = (down: number) => (t: number) => {
  const cyc = 1 + 0.3 + down + 0.5;
  const x = t % cyc;
  const bottom = 170;
  const top = 40;
  if (x < 1) return bottom - (bottom - top) * (x / 1);
  if (x < 1.3) return top;
  if (x < 1.3 + down) return top + (bottom - top) * ((x - 1.3) / down);
  return bottom;
};

test("angle: siku lurus = 180°", () => {
  assert.equal(Math.round(angle({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 0, y: 2 })), 180);
  assert.equal(Math.round(angle({ x: 0, y: 0 }, { x: 0, y: 1 }, { x: 1, y: 1 })), 90);
});

test("findReps menghitung siklus naik-turun", () => {
  const v = Array.from({ length: 400 }, (_, i) => 20 * Math.max(0, Math.sin((i / 100) * 2 * Math.PI)));
  assert.equal(findReps(v, 5).length, 4);
  assert.equal(findReps(v.map(() => 1), 5).length, 0);
});

test("curl turun cepat -> rep terdeteksi dan cue turun lebih pelan", () => {
  const dur = 4 * (1 + 0.3 + 0.6 + 0.5);
  const a = analyze(curlFrames(repProfile(0.6), dur), { exercise: "curl", heightCm: 175, width: W, height: H });
  assert.equal(a.reps.length, 4);
  // kalibrasi: tinggi badan ~175 cm
  assert.ok(Math.abs(a.bodyPx * a.cmPerPx - 175) < 1);
  for (const r of a.reps) {
    assert.ok(Math.abs(r.eccentric - 0.6) < 0.25, `eccentric ${r.eccentric}`);
    assert.equal(r.checks.find((c) => c.key === "ecc")?.ok, false);
    assert.equal(r.checks.find((c) => c.key === "pin")?.ok, true);
    assert.equal(r.checks.find((c) => c.key === "top")?.ok, true);
    assert.match(r.cue ?? "", /Turunkan lebih pelan/);
    assert.ok(r.peakSpeed > 0);
  }
  assert.match(a.summaryCue ?? "", /Turunkan lebih pelan/);
});

test("curl tempo bagus -> skor 100", () => {
  const dur = 3 * (1 + 0.3 + 2 + 0.5);
  const a = analyze(curlFrames(repProfile(2), dur), { exercise: "curl", heightCm: 175, width: W, height: H });
  assert.equal(a.reps.length, 3);
  assert.equal(a.score, 100);
  assert.equal(a.summaryCue, null);
});

test("curl satu tangan: pilih tangan yang bergerak walau tangan diam lebih jelas", () => {
  const frames = curlFrames(repProfile(2), 3 * 3.8).map((f) => {
    const lm = f.lm!.map((p) => ({ ...p }));
    lm[15] = { x: 0.5, y: 0.57, visibility: 0.99 }; // tangan kiri diam di samping paha
    lm[16] = { ...lm[16], visibility: 0.8 };
    return { t: f.t, lm };
  });
  const a = analyze(frames, { exercise: "curl", heightCm: 175, width: W, height: H });
  assert.equal(a.side, "R");
  assert.equal(a.reps.length, 3);
});

test("sendi tidak terlihat tidak dinilai pass/fail", () => {
  const frames = curlFrames(repProfile(2), 3 * 3.8).map((f) => ({
    t: f.t,
    lm: f.lm!.map((p, i) => (i === 23 || i === 24 ? { ...p, visibility: 0.05 } : p)), // pinggul tertutup
  }));
  const a = analyze(frames, { exercise: "curl", heightCm: 175, width: W, height: H });
  assert.equal(a.reps.length, 3);
  const c = a.reps[0].checks.find((x) => x.key === "pin")!;
  assert.equal(c.seen, false);
  assert.equal(c.value, "tidak terlihat");
});
