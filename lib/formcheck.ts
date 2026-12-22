// Analisis form dari titik tubuh MediaPipe Pose (33 titik per frame).
// Murni hitungan (tanpa DOM) supaya bisa dites dengan node --test.

export type Pt = { x: number; y: number; z?: number; visibility?: number };
/** Satu frame: waktu (detik) + 33 titik dalam koordinat ternormalisasi 0..1, atau null kalau tubuh tidak terdeteksi. */
export type PoseFrame = { t: number; lm: Pt[] | null };

export const LM = {
  nose: 0,
  lShoulder: 11, rShoulder: 12,
  lElbow: 13, rElbow: 14,
  lWrist: 15, rWrist: 16,
  lHip: 23, rHip: 24,
  lKnee: 25, rKnee: 26,
  lAnkle: 27, rAnkle: 28,
  lHeel: 29, rHeel: 30,
  lFoot: 31, rFoot: 32,
} as const;

export type ExerciseKey = "curl" | "row" | "pullup" | "squat";

type Side = { shoulder: number; elbow: number; wrist: number; hip: number; knee: number; ankle: number };
const SIDES: Record<"L" | "R", Side> = {
  L: { shoulder: 11, elbow: 13, wrist: 15, hip: 23, knee: 25, ankle: 27 },
  R: { shoulder: 12, elbow: 14, wrist: 16, hip: 24, knee: 26, ankle: 28 },
};

/** Titik dalam cm (sumbu y ke bawah, seperti gambar). */
type P = { x: number; y: number };

/** seen = false: sendi yang dibutuhkan tidak terlihat jelas, cek ini tidak ikut dinilai. */
export type CheckResult = { key: string; label: string; ok: boolean; seen: boolean; value: string; target: string; cue: string };
export type Rep = {
  index: number;
  start: number; // detik
  top: number; // puncak gerakan
  holdStart: number;
  holdEnd: number;
  end: number;
  /** Waktu fase pertama (naik untuk curl/row/pull-up, turun untuk squat). */
  phaseA: number;
  hold: number;
  phaseB: number;
  concentric: number;
  eccentric: number;
  peakSpeed: number; // m/s, fase konsentrik
  avgSpeed: number;
  rangeCm: number;
  checks: CheckResult[];
  score: number;
  cue: string | null;
};

export type LiveMetric = { label: string; value: string; color: string };

export type Analysis = {
  exercise: ExerciseKey;
  side: "L" | "R";
  cmPerPx: number;
  bodyPx: number;
  signal: { t: number; v: number }[]; // cm, sudah dihaluskan
  speed: { t: number; v: number }[]; // m/s (positif = fase konsentrik)
  reps: Rep[];
  score: number;
  summaryCue: string | null;
  framesTracked: number;
  framesTotal: number;
};

export type ExerciseDef = {
  key: ExerciseKey;
  name: string;
  angle: string;
  signalLabel: string;
  phaseNames: [string, string, string]; // fase A, tahan, fase B
  /** true -> fase A (sinyal naik) adalah konsentrik. Squat: sinyal = kedalaman, fase A = turun (eksentrik). */
  concentricIsA: boolean;
};

export const EXERCISES: ExerciseDef[] = [
  { key: "curl", name: "Dumbbell Curl", angle: "Rekam dari samping", signalLabel: "Tinggi dumbel dari titik bawah", phaseNames: ["angkat", "squeeze", "turun"], concentricIsA: true },
  { key: "row", name: "Dumbbell Row", angle: "Rekam dari samping / depan-samping", signalLabel: "Tinggi dumbel dari titik bawah", phaseNames: ["tarik", "squeeze", "turun"], concentricIsA: true },
  { key: "pullup", name: "Pull-up", angle: "Rekam dari belakang / samping", signalLabel: "Tinggi bahu dari posisi gantung", phaseNames: ["tarik", "tahan", "turun"], concentricIsA: true },
  { key: "squat", name: "Squat", angle: "Rekam dari samping", signalLabel: "Kedalaman pinggul dari posisi berdiri", phaseNames: ["turun", "bawah", "naik"], concentricIsA: false },
];
export const exerciseDef = (k: ExerciseKey) => EXERCISES.find((e) => e.key === k)!;

// ---------- geometri ----------
const deg = (r: number) => (r * 180) / Math.PI;
/** Sudut ABC dalam derajat. */
export function angle(a: P, b: P, c: P) {
  const v1 = { x: a.x - b.x, y: a.y - b.y };
  const v2 = { x: c.x - b.x, y: c.y - b.y };
  const d = Math.hypot(v1.x, v1.y) * Math.hypot(v2.x, v2.y);
  if (!d) return 0;
  return deg(Math.acos(Math.max(-1, Math.min(1, (v1.x * v2.x + v1.y * v2.y) / d))));
}
/** Kemiringan garis bahu-pinggul terhadap vertikal (derajat, 0 = tegak). */
export const torsoLean = (shoulder: P, hip: P) => deg(Math.atan2(Math.abs(shoulder.x - hip.x), Math.abs(hip.y - shoulder.y)));

const median = (a: number[]) => {
  if (!a.length) return NaN;
  const s = [...a].sort((x, y) => x - y);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
};
const range = (a: number[]) => (a.length ? Math.max(...a) - Math.min(...a) : NaN);
const f1 = (n: number) => n.toFixed(1);
const f2 = (n: number) => n.toFixed(2);

function pickSide(frames: PoseFrame[], ex: ExerciseKey): "L" | "R" {
  const idx = ex === "squat" ? ["hip", "knee", "ankle"] : ["shoulder", "elbow", "wrist"];
  const vis = (s: Side) =>
    frames.reduce((a, f) => a + (f.lm ? idx.reduce((b, k) => b + (f.lm![s[k as keyof Side]].visibility ?? 1), 0) : 0), 0);
  // curl / row satu tangan: pilih tangan yang benar-benar bergerak, bukan yang diam
  if (ex === "curl" || ex === "row") {
    const travel = (s: Side) => {
      const ys = frames.filter((f) => f.lm && (f.lm[s.wrist].visibility ?? 1) > 0.3).map((f) => f.lm![s.wrist].y);
      return ys.length > frames.length * 0.3 ? range(ys) : 0;
    };
    const l = travel(SIDES.L);
    const r = travel(SIDES.R);
    if (Math.max(l, r) > 0 && Math.abs(l - r) > 0.15 * Math.max(l, r)) return l > r ? "L" : "R";
  }
  return vis(SIDES.L) >= vis(SIDES.R) ? "L" : "R";
}

/** Rata-rata bergerak sederhana. */
export function smooth(v: number[], w = 2) {
  return v.map((_, i) => {
    let s = 0;
    let n = 0;
    for (let j = Math.max(0, i - w); j <= Math.min(v.length - 1, i + w); j++) {
      s += v[j];
      n++;
    }
    return s / n;
  });
}

/** Isi frame yang hilang dengan interpolasi linier. */
function fillGaps(v: (number | null)[]): number[] {
  const out = [...v];
  const first = out.findIndex((x) => x != null);
  if (first < 0) return out.map(() => 0);
  for (let i = 0; i < first; i++) out[i] = out[first];
  let last = first;
  for (let i = first + 1; i < out.length; i++) {
    if (out[i] == null) continue;
    for (let k = last + 1; k < i; k++) out[k] = (out[last] as number) + (((out[i] as number) - (out[last] as number)) * (k - last)) / (i - last);
    last = i;
  }
  for (let i = last + 1; i < out.length; i++) out[i] = out[last];
  return out as number[];
}

/**
 * Cari rep: setiap siklus lembah -> puncak -> lembah pada sinyal.
 * Hysteresis 35%/65% dari rentang supaya getaran kecil tidak dihitung.
 */
export function findReps(v: number[], minRange: number): { s: number; p: number; e: number }[] {
  if (v.length < 3) return [];
  const lo = Math.min(...v);
  const hi = Math.max(...v);
  if (hi - lo < minRange) return [];
  const loT = lo + 0.35 * (hi - lo);
  const hiT = lo + 0.65 * (hi - lo);
  const peaks: number[] = [];
  let state: "low" | "high" = v[0] > hiT ? "high" : "low";
  let best = -1;
  for (let i = 0; i < v.length; i++) {
    if (state === "low" && v[i] > hiT) {
      state = "high";
      best = i;
    } else if (state === "high") {
      if (best >= 0 && v[i] > v[best]) best = i;
      if (v[i] < loT) {
        if (best >= 0) peaks.push(best);
        best = -1;
        state = "low";
      }
    }
  }
  if (state === "high" && best >= 0) peaks.push(best); // rep terakhir yang belum turun penuh
  const argmin = (a: number, b: number) => {
    let m = a;
    for (let i = a; i <= b; i++) if (v[i] < v[m]) m = i;
    return m;
  };
  const reps: { s: number; p: number; e: number }[] = [];
  for (let k = 0; k < peaks.length; k++) {
    const p = peaks[k];
    const s = argmin(k === 0 ? 0 : peaks[k - 1], p);
    const e = argmin(p, k === peaks.length - 1 ? v.length - 1 : peaks[k + 1]);
    // rep harus naik dan turun minimal 35% rentang
    if (v[p] - v[s] < 0.35 * (hi - lo)) continue;
    reps.push({ s, p, e });
  }
  return reps;
}

type Ctx = {
  ex: ExerciseDef;
  pts: (i: number) => (P & { ok: boolean })[] | null; // titik sisi terpilih (cm)
  side: Side;
  t: number[];
  sig: number[];
  speed: number[]; // m/s, turunan sinyal
};

const check = (key: string, label: string, ok: boolean, value: string, target: string, cue: string): CheckResult =>
  value.includes("NaN")
    ? { key, label, ok: true, seen: false, value: "tidak terlihat", target, cue }
    : { key, label, ok, seen: true, value, target, cue };

function within(ctx: Ctx, a: number, b: number, fn: (p: Record<keyof Side, P>, raw: (P & { ok: boolean })[]) => number): number[] {
  const out: number[] = [];
  for (let i = a; i <= b; i++) {
    const raw = ctx.pts(i);
    if (!raw) continue;
    const s = ctx.side;
    // lewati frame kalau sendi yang dibutuhkan tidak terlihat jelas (koordinatnya cuma tebakan model)
    const need = ctx.ex.key === "squat" ? [s.shoulder, s.hip, s.knee, s.ankle] : [s.shoulder, s.elbow, s.wrist, s.hip];
    if (need.some((k) => !raw[k].ok)) continue;
    out.push(fn({ shoulder: raw[s.shoulder], elbow: raw[s.elbow], wrist: raw[s.wrist], hip: raw[s.hip], knee: raw[s.knee], ankle: raw[s.ankle] }, raw));
  }
  return out;
}

function repChecks(ctx: Ctx, r: { s: number; p: number; e: number }, timing: { ecc: number; hold: number }): CheckResult[] {
  const { ex } = ctx;
  const lowerCue = (ecc: number, aim: string) => `Turunkan lebih pelan, ${f1(ecc)} dtk turun, target ${aim}`;
  const bottom = (fn: Parameters<typeof within>[3]) => median(within(ctx, Math.max(0, r.s - 1), Math.min(ctx.t.length - 1, r.s + 1), fn));
  const top = (fn: Parameters<typeof within>[3]) => median(within(ctx, Math.max(0, r.p - 1), Math.min(ctx.t.length - 1, r.p + 1), fn));
  const whole = (fn: Parameters<typeof within>[3]) => within(ctx, r.s, r.e, fn);
  const elbowAng = (p: Record<keyof Side, P>) => angle(p.shoulder, p.elbow, p.wrist);
  const kneeAng = (p: Record<keyof Side, P>) => angle(p.hip, p.knee, p.ankle);
  const lean = (p: Record<keyof Side, P>) => torsoLean(p.shoulder, p.hip);

  if (ex.key === "curl") {
    const eb = bottom(elbowAng);
    const et = top(elbowAng);
    const drift = range(whole((p) => p.elbow.x - p.shoulder.x));
    const swing = range(whole(lean));
    return [
      check("ext", "Lurus penuh di bawah", eb >= 150, `${Math.round(eb)}°`, "≥ 150°", "Luruskan tangan penuh di bawah sebelum angkat lagi"),
      check("top", "Curl penuh di atas", et <= 65, `${Math.round(et)}°`, "≤ 65°", "Angkat lebih tinggi sampai biceps kontraksi penuh"),
      check("pin", "Siku diam di samping badan", drift <= 8, `${f1(drift)} cm`, "≤ 8 cm", "Kunci siku di samping badan, jangan maju"),
      check("swing", "Badan tidak mengayun", swing <= 10, `${Math.round(swing)}°`, "≤ 10°", "Jangan ayun badan, kurangi beban kalau perlu"),
      check("squeeze", "Squeeze di atas", timing.hold >= 0.2, `${f1(timing.hold)} dtk`, "≥ 0.2 dtk", "Tahan sebentar di atas, remas biceps"),
      check("ecc", "Waktu turun", timing.ecc >= 1.5, `${f1(timing.ecc)} dtk`, "1.5–2 dtk", lowerCue(timing.ecc, "2 dtk")),
    ];
  }
  if (ex.key === "row") {
    const eb = bottom(elbowAng);
    const et = top(elbowAng);
    const toHip = top((p) => Math.abs(p.wrist.y - p.hip.y));
    const torso = range(whole(lean));
    const hips = Math.max(range(whole((p) => p.hip.x)), range(whole((p) => p.hip.y)));
    return [
      check("ext", "Stretch penuh di bawah", eb >= 150, `${Math.round(eb)}°`, "≥ 150°", "Biarkan lengan lurus penuh di bawah, rasakan stretch di lat"),
      check("top", "Siku menekuk di atas", et <= 100, `${Math.round(et)}°`, "≤ 100°", "Tarik siku lebih jauh ke belakang"),
      check("hip", "Dumbel sampai pinggul", toHip <= 15, `${f1(toHip)} cm`, "≤ 15 cm", "Tarik dumbel ke arah pinggul, bukan ke dada"),
      check("torso", "Badan diam", torso <= 10, `${Math.round(torso)}°`, "≤ 10°", "Jaga dada tetap turun, badan jangan ikut naik saat menarik"),
      check("hips", "Pinggul diam", hips <= 6, `${f1(hips)} cm`, "≤ 6 cm", "Kunci pinggul, jangan ikut berputar"),
      check("squeeze", "Squeeze di atas", timing.hold >= 0.3, `${f1(timing.hold)} dtk`, "≥ 0.3 dtk", "Tahan dan remas punggung di atas"),
      check("ecc", "Waktu turun", timing.ecc >= 1.5, `${f1(timing.ecc)} dtk`, "1.5–2 dtk", lowerCue(timing.ecc, "1.5 sampai 2 dtk")),
    ];
  }
  if (ex.key === "pullup") {
    const eb = bottom(elbowAng);
    const chin = top((p, raw) => p.wrist.y - raw[LM.nose].y); // >0 artinya hidung di atas pergelangan
    const sway = range(whole((p) => p.hip.x));
    return [
      check("hang", "Gantung penuh di bawah", eb >= 155, `${Math.round(eb)}°`, "≥ 155°", "Turun sampai tangan lurus penuh, gantung mati"),
      check("chin", "Dagu lewat bar", chin >= 0, `${f1(chin)} cm`, "≥ 0 cm", "Tarik lebih tinggi sampai dagu lewat bar"),
      check("sway", "Tanpa ayunan / kipping", sway <= 12, `${f1(sway)} cm`, "≤ 12 cm", "Kencangkan core, jangan mengayun"),
      check("pause", "Tahan di atas", timing.hold >= 0.2, `${f1(timing.hold)} dtk`, "≥ 0.2 dtk", "Tahan sebentar di atas"),
      check("ecc", "Waktu turun", timing.ecc >= 1.5, `${f1(timing.ecc)} dtk`, "1.5–2 dtk", lowerCue(timing.ecc, "2 dtk")),
    ];
  }
  // squat: puncak sinyal = posisi terdalam
  const depth = top((p) => p.hip.y - p.knee.y); // >0 artinya pinggul di bawah lutut
  const kb = top(kneeAng);
  const leanBottom = top(lean);
  const lock = bottom(kneeAng);
  return [
    check("depth", "Kedalaman (pinggul ≈ lutut)", depth >= -5, `${f1(depth)} cm`, "≥ -5 cm", "Turun lebih dalam sampai paha sejajar lantai"),
    check("knee", "Lutut menekuk cukup", kb <= 100, `${Math.round(kb)}°`, "≤ 100°", "Tekuk lutut lebih dalam"),
    check("lean", "Badan tidak terlalu condong", leanBottom <= 45, `${Math.round(leanBottom)}°`, "≤ 45°", "Dada tegak, jangan terlalu membungkuk"),
    check("lock", "Berdiri penuh di atas", lock >= 160, `${Math.round(lock)}°`, "≥ 160°", "Berdiri tegak penuh di akhir rep"),
    check("ecc", "Waktu turun", timing.ecc >= 1.5, `${f1(timing.ecc)} dtk`, "1.5–2 dtk", lowerCue(timing.ecc, "2 dtk")),
  ];
}

/** Perkiraan tinggi tubuh dalam piksel: hidung ke kaki, plus ±7% untuk ubun-ubun. */
function bodyPixels(frames: PoseFrame[], w: number, h: number): number {
  const vals: number[] = [];
  for (const f of frames) {
    if (!f.lm) continue;
    const n = f.lm[LM.nose];
    const feet = [LM.lHeel, LM.rHeel, LM.lFoot, LM.rFoot, LM.lAnkle, LM.rAnkle].map((i) => f.lm![i]);
    const foot = feet.reduce((a, b) => (b.y > a.y ? b : a));
    const d = Math.hypot((foot.x - n.x) * w, (foot.y - n.y) * h);
    if (d > 0) vals.push(d);
  }
  return vals.length ? median(vals) * 1.07 : 0;
}

export function analyze(
  frames: PoseFrame[],
  opts: { exercise: ExerciseKey; heightCm: number; width: number; height: number },
): Analysis {
  const ex = exerciseDef(opts.exercise);
  const side = pickSide(frames, opts.exercise);
  const S = SIDES[side];
  const bodyPx = bodyPixels(frames, opts.width, opts.height);
  const cmPerPx = bodyPx > 0 ? opts.heightCm / bodyPx : 0.2;
  const toCm = (p: Pt): P & { ok: boolean } => ({ x: p.x * opts.width * cmPerPx, y: p.y * opts.height * cmPerPx, ok: (p.visibility ?? 1) > 0.3 });
  const cache = frames.map((f) => (f.lm ? f.lm.map(toCm) : null));

  // sinyal utama (cm, makin besar = makin "naik" ke fase A)
  const raw = cache.map((p) => {
    if (!p) return null;
    // titik yang tidak terlihat dianggap hilang lalu diisi interpolasi
    if (ex.key === "curl" || ex.key === "row") return p[S.wrist].ok ? -p[S.wrist].y : null;
    if (ex.key === "pullup") return p[LM.lShoulder].ok || p[LM.rShoulder].ok ? -((p[LM.lShoulder].y + p[LM.rShoulder].y) / 2) : null;
    return p[LM.lHip].ok || p[LM.rHip].ok ? (p[LM.lHip].y + p[LM.rHip].y) / 2 : null; // squat: pinggul turun = sinyal naik
  });
  const filled = smooth(fillGaps(raw), 2);
  const base = Math.min(...filled);
  const sig = filled.map((v) => v - base);
  const t = frames.map((f) => f.t);
  const speed = sig.map((_, i) => {
    const a = Math.max(0, i - 1);
    const b = Math.min(sig.length - 1, i + 1);
    const dt = t[b] - t[a] || 1;
    const v = (sig[b] - sig[a]) / dt / 100; // m/s
    return ex.concentricIsA ? v : -v;
  });

  const ctx: Ctx = { ex, pts: (i) => cache[i], side: S, t, sig, speed };
  const minRange = ex.key === "squat" ? 12 : ex.key === "pullup" ? 12 : 10;
  const segs = findReps(sig, minRange);

  const reps: Rep[] = segs.map((r, k) => {
    const peakV = sig[r.p];
    const startV = sig[r.s];
    const endV = sig[r.e];
    const amp = peakV - Math.min(startV, endV);
    // fase tahan = waktu sinyal di atas 90% dari amplitudo rep
    const holdT = peakV - 0.1 * amp;
    let hs = r.p;
    while (hs > r.s && sig[hs - 1] >= holdT) hs--;
    let he = r.p;
    while (he < r.e && sig[he + 1] >= holdT) he++;
    // awal/akhir gerakan = saat sinyal lewat 5% amplitudo (istirahat di bawah tidak dihitung)
    let ms = r.s;
    while (ms < hs && sig[ms + 1] <= startV + 0.05 * amp) ms++;
    let me = r.e;
    while (me > he && sig[me - 1] <= endV + 0.05 * amp) me--;
    const phaseA = t[hs] - t[ms];
    const hold = t[he] - t[hs];
    const phaseB = t[me] - t[he];
    const concentric = ex.concentricIsA ? phaseA : phaseB;
    const eccentric = ex.concentricIsA ? phaseB : phaseA;
    const [ca, cb] = ex.concentricIsA ? [r.s, hs] : [he, r.e];
    const cs = speed.slice(ca, cb + 1);
    const peakSpeed = cs.length ? Math.max(...cs) : 0;
    const avgSpeed = concentric > 0 ? amp / 100 / concentric : 0;
    const checks = repChecks(ctx, r, { ecc: eccentric, hold });
    const seen = checks.filter((c) => c.seen);
    const score = seen.length ? Math.round((seen.filter((c) => c.ok).length / seen.length) * 100) : 0;
    const fail = checks.find((c) => c.key === "ecc" && !c.ok) ?? checks.find((c) => !c.ok);
    return {
      index: k + 1,
      start: t[r.s],
      top: t[r.p],
      holdStart: t[hs],
      holdEnd: t[he],
      end: t[r.e],
      phaseA,
      hold,
      phaseB,
      concentric,
      eccentric,
      peakSpeed,
      avgSpeed,
      rangeCm: amp,
      checks,
      score,
      cue: fail?.cue ?? null,
    };
  });

  // kesalahan yang paling sering muncul
  const counts = new Map<string, { n: number; cue: string }>();
  for (const r of reps) for (const c of r.checks) if (!c.ok) counts.set(c.key, { n: (counts.get(c.key)?.n ?? 0) + 1, cue: c.cue });
  const worst = [...counts.values()].sort((a, b) => b.n - a.n)[0];
  const ecc = reps.map((r) => r.eccentric);
  const summaryCue = worst
    ? counts.get("ecc") === worst
      ? `Turunkan lebih pelan, rata-rata ${f1(median(ecc))} dtk turun, target 1.5 sampai 2 dtk`
      : worst.cue
    : null;

  return {
    exercise: ex.key,
    side,
    cmPerPx,
    bodyPx,
    signal: sig.map((v, i) => ({ t: t[i], v })),
    speed: speed.map((v, i) => ({ t: t[i], v })),
    reps,
    score: reps.length ? Math.round(reps.reduce((a, r) => a + r.score, 0) / reps.length) : 0,
    summaryCue,
    framesTracked: frames.filter((f) => f.lm).length,
    framesTotal: frames.length,
  };
}

/** Angka "live" untuk frame tertentu (dipakai panel samping saat video diputar). */
export function liveMetrics(a: Analysis, f: PoseFrame | undefined, opts: { width: number; height: number }): LiveMetric[] {
  if (!f?.lm) return [];
  const S = SIDES[a.side];
  const c = (i: number): P => ({ x: f.lm![i].x * opts.width * a.cmPerPx, y: f.lm![i].y * opts.height * a.cmPerPx });
  const elbow = angle(c(S.shoulder), c(S.elbow), c(S.wrist));
  const knee = angle(c(S.hip), c(S.knee), c(S.ankle));
  const lean = torsoLean(c(S.shoulder), c(S.hip));
  const G = "#b5f23d";
  const B = "#9aa6ff";
  if (a.exercise === "squat")
    return [
      { label: "Lutut", value: `${Math.round(knee)}°`, color: G },
      { label: "Condong badan", value: `${Math.round(lean)}°`, color: G },
      { label: "Pinggul vs lutut", value: `${f1(c(S.hip).y - c(S.knee).y)} cm`, color: B },
    ];
  if (a.exercise === "pullup")
    return [
      { label: "Siku", value: `${Math.round(elbow)}°`, color: G },
      { label: "Hidung vs tangan", value: `${f1(c(S.wrist).y - c(LM.nose).y)} cm`, color: B },
      { label: "Badan", value: `${Math.round(lean)}°`, color: G },
    ];
  return [
    { label: "Siku", value: `${Math.round(elbow)}°`, color: G },
    { label: "Condong badan", value: `${Math.round(lean)}°`, color: G },
    { label: a.exercise === "row" ? "Dumbel vs pinggul" : "Siku vs bahu", value: a.exercise === "row" ? `${f1(c(S.wrist).y - c(S.hip).y)} cm` : `${f1(c(S.elbow).x - c(S.shoulder).x)} cm`, color: B },
  ];
}

export const fmt = { f1, f2 };
