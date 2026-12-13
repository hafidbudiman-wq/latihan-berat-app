"use client";
import { useEffect, useRef, useState } from "react";
import { EXERCISES, analyze, type Analysis, type ExerciseKey, type PoseFrame } from "@/lib/formcheck";
import { FPS, MAX_SECONDS, prepareVideo, trackVideo, type Accuracy } from "@/lib/poseTracker";
import FormCheckResult from "@/components/FormCheckResult";
import { useProfile } from "@/lib/storage";

const HEIGHT_KEY = "wta.heightCm.v1";

type Done = { url: string; frames: PoseFrame[]; width: number; height: number; analysis: Analysis };

export default function CekFormPage() {
  const [exercise, setExercise] = useState<ExerciseKey>("curl");
  const [unit, setUnit] = useState<"cm" | "ft">("cm");
  const [cm, setCm] = useState("170");
  const [ft, setFt] = useState("5");
  const [inch, setInch] = useState("7");
  const [acc, setAcc] = useState<Accuracy>("akurat");
  const [file, setFile] = useState<{ url: string; name: string; dur: number; w: number; h: number } | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; stage: "model" | "track" } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Done | null>(null);
  const cancel = useRef(false);
  const [profile, setProfile, profileLoaded] = useProfile();

  // tinggi badan diambil dari profil (diisi di Coach), atau dari analisis terakhir
  useEffect(() => {
    if (!profileLoaded) return;
    const saved = profile.heightCm || Number(localStorage.getItem(HEIGHT_KEY));
    if (saved > 100 && saved < 250) setCm(String(Math.round(saved)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profileLoaded]);

  const heightCm = unit === "cm" ? Number(cm) : (Number(ft) * 12 + Number(inch)) * 2.54;
  const heightOk = heightCm > 100 && heightCm < 250;

  const pickFile = (f: File | undefined) => {
    setError(null);
    setResult(null);
    if (!f) return;
    if (file) URL.revokeObjectURL(file.url);
    const url = URL.createObjectURL(f);
    const v = document.createElement("video");
    v.preload = "metadata";
    v.muted = true;
    v.src = url;
    v.onloadedmetadata = () => setFile({ url, name: f.name, dur: v.duration, w: v.videoWidth, h: v.videoHeight });
    v.onerror = () => setError("Browser ini tidak bisa membuka video itu. Coba MP4 (H.264) atau rekam ulang.");
  };

  const run = async () => {
    if (!file || !heightOk) return;
    localStorage.setItem(HEIGHT_KEY, String(heightCm));
    if (!profile.heightCm) setProfile({ ...profile, heightCm: Math.round(heightCm) });
    setError(null);
    cancel.current = false;
    const v = prepareVideo(file.url); // dipanggil langsung dari klik supaya iOS mau decode
    try {
      setProgress({ done: 0, total: 1, stage: "model" });
      const out = await trackVideo(v, acc, (done, total, stage) => setProgress({ done, total, stage }), () => cancel.current);
      if (out.frames.filter((f) => f.lm).length < out.frames.length * 0.3)
        throw new Error("Tubuh tidak terdeteksi di sebagian besar video. Pastikan badan kelihatan penuh dari kepala sampai kaki.");
      const analysis = analyze(out.frames, { exercise, heightCm, width: out.width, height: out.height });
      setResult({ url: file.url, frames: out.frames, width: out.width, height: out.height, analysis });
    } catch (e) {
      if (!cancel.current) setError(e instanceof Error ? e.message : String(e));
    } finally {
      setProgress(null);
      v.removeAttribute("src");
      v.load();
    }
  };

  if (result)
    return (
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <button className="btn-ghost text-sm" onClick={() => setResult(null)}>← Video lain</button>
          <span className="chip">{result.analysis.framesTracked} dari {result.analysis.framesTotal} frame terlacak</span>
        </div>
        <FormCheckResult {...result} />
      </div>
    );

  const def = EXERCISES.find((e) => e.key === exercise)!;
  const pct = progress ? Math.round((progress.done / progress.total) * 100) : 0;

  return (
    <div className="space-y-4">
      <section className="hero-gradient animate-in relative overflow-hidden rounded-3xl border border-line/60 p-5">
        <div className="pointer-events-none absolute -right-4 -top-4 text-[96px] opacity-20 animate-float">🎥</div>
        <p className="text-sm text-muted">AI personal trainer</p>
        <h1 className="mt-1 text-3xl font-extrabold leading-tight tracking-tight">
          Cek <span className="text-gradient">form</span> dari video
        </h1>
        <p className="mt-2 max-w-xl text-sm text-muted">
          Upload video latihanmu. AI melacak 33 titik tubuh di setiap frame, memecah tiap rep jadi fase angkat, tahan, dan turun,
          lalu memberi skor 0–100 per rep plus koreksi yang spesifik.
        </p>
      </section>

      <section className="card animate-in space-y-3" style={{ "--d": "60ms" } as React.CSSProperties}>
        <h2 className="font-bold"><span className="text-accent">1</span> Latihan</h2>
        <div className="flex flex-wrap gap-2">
          {EXERCISES.map((e) => (
            <button
              key={e.key}
              onClick={() => setExercise(e.key)}
              className={`rounded-xl border px-3 py-2 text-sm transition ${exercise === e.key ? "border-accent bg-accent/15 text-accent" : "border-line text-muted hover:text-text"}`}
            >
              {e.name}
            </button>
          ))}
        </div>
        <p className="text-xs text-muted">📐 {def.angle}. Badan kelihatan penuh, HP diam (tripod atau disandarkan).</p>
      </section>

      <section className="card animate-in space-y-3" style={{ "--d": "120ms" } as React.CSSProperties}>
        <h2 className="font-bold"><span className="text-accent">2</span> Tinggi badan</h2>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-line p-0.5 text-sm">
            {(["cm", "ft"] as const).map((u) => (
              <button key={u} onClick={() => setUnit(u)} className={`rounded-lg px-3 py-1 ${unit === u ? "bg-accent/20 text-accent" : "text-muted"}`}>
                {u === "cm" ? "cm" : "ft / in"}
              </button>
            ))}
          </div>
          {unit === "cm" ? (
            <label className="flex items-center gap-2">
              <input className="input w-24" inputMode="numeric" value={cm} onChange={(e) => setCm(e.target.value)} />
              <span className="text-sm text-muted">cm</span>
            </label>
          ) : (
            <div className="flex items-center gap-2">
              <input className="input w-16" inputMode="numeric" value={ft} onChange={(e) => setFt(e.target.value)} />
              <span className="text-sm text-muted">ft</span>
              <input className="input w-16" inputMode="numeric" value={inch} onChange={(e) => setInch(e.target.value)} />
              <span className="text-sm text-muted">in</span>
            </div>
          )}
        </div>
        <p className="text-xs text-muted">Dipakai untuk mengubah piksel jadi sentimeter dan kecepatan (m/s) yang beneran.</p>
      </section>

      <section className="card animate-in space-y-3" style={{ "--d": "180ms" } as React.CSSProperties}>
        <h2 className="font-bold"><span className="text-accent">3</span> Video kamu</h2>
        <label className="flex cursor-pointer items-center gap-3 rounded-2xl border border-dashed border-line p-4 transition hover:border-accent/60">
          <span className="grid h-12 w-12 shrink-0 place-items-center rounded-xl bg-accent/15 text-2xl">⬆️</span>
          <span className="min-w-0 text-sm">
            {file ? (
              <>
                <span className="block truncate font-semibold">{file.name}</span>
                <span className="text-muted">
                  {file.dur.toFixed(1)} dtk · {file.w}×{file.h}
                  {file.dur > MAX_SECONDS && <span className="text-warn"> · hanya {MAX_SECONDS} dtk pertama yang dianalisis</span>}
                </span>
              </>
            ) : (
              <>
                <span className="block font-semibold">Pilih atau rekam video</span>
                <span className="text-muted">MP4 / MOV, 2–6 rep sudah cukup</span>
              </>
            )}
          </span>
          <input type="file" accept="video/*" className="hidden" onChange={(e) => pickFile(e.target.files?.[0])} />
        </label>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <span className="text-muted">Akurasi</span>
          {(["akurat", "cepat"] as const).map((a) => (
            <button key={a} onClick={() => setAcc(a)} className={`rounded-lg border px-3 py-1 ${acc === a ? "border-accent bg-accent/15 text-accent" : "border-line text-muted"}`}>
              {a === "akurat" ? "Akurat" : "Cepat"}
            </button>
          ))}
          <span className="text-xs text-muted">{FPS[acc]} frame per detik</span>
        </div>

        {progress ? (
          <div className="space-y-2">
            <div className="relative h-10 overflow-hidden rounded-xl border border-accent/40 bg-bg/60">
              <div className="absolute inset-y-0 left-0 bg-accent/40 transition-all" style={{ width: `${progress.stage === "model" ? 4 : pct}%` }} />
              <div className="relative grid h-full place-items-center text-sm font-semibold">
                {progress.stage === "model" ? "Memuat model AI (MediaPipe Pose)…" : `Melacak 33 titik · frame ${progress.done} dari ${progress.total}`}
              </div>
            </div>
            <button className="btn-ghost w-full text-sm" onClick={() => (cancel.current = true)}>Batal</button>
          </div>
        ) : (
          <button className="btn-primary w-full" disabled={!file || !heightOk} onClick={run}>
            🔍 Analisis form
          </button>
        )}
        {error && <p className="rounded-xl border border-danger/40 bg-danger/10 p-3 text-sm text-danger">{error}</p>}
        <p className="text-center text-xs text-muted">🔒 Semua diproses di browser kamu. Video tidak pernah di-upload.</p>
      </section>
    </div>
  );
}
