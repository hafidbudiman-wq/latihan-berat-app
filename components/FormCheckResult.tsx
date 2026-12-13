"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { exerciseDef, fmt, liveMetrics, type Analysis, type PoseFrame } from "@/lib/formcheck";

// Garis kerangka tubuh (tanpa titik wajah).
const BONES: [number, number][] = [
  [11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24],
  [23, 25], [25, 27], [24, 26], [26, 28], [27, 29], [29, 31], [27, 31], [28, 30], [30, 32], [28, 32],
];
const LIME = "#b5f23d";
const CYAN = "#4be3d6";
const VIOLET = "#9aa6ff";
const PINK = "#ff3d8b";

type Props = { url: string; frames: PoseFrame[]; width: number; height: number; analysis: Analysis };

/** Elemen terakhir dengan waktu <= t (array harus urut). */
function atTime<T extends { t: number }>(arr: T[], t: number): T | undefined {
  let lo = 0;
  let hi = arr.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (arr[m].t <= t) lo = m;
    else hi = m - 1;
  }
  return arr[lo];
}

const scoreColor = (s: number) => (s >= 85 ? LIME : s >= 60 ? "#ffc77b" : PINK);

export default function FormCheckResult({ url, frames, width, height, analysis: a }: Props) {
  const ex = exerciseDef(a.exercise);
  const video = useRef<HTMLVideoElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [t, setT] = useState(0);
  const [picked, setPicked] = useState<number | null>(null);

  // ikuti waktu video dengan halus saat diputar
  useEffect(() => {
    let raf = 0;
    const loop = () => {
      if (video.current) setT(video.current.currentTime);
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const frame = atTime(frames, t);
  const keyJoints = useMemo(() => {
    const L = a.side === "L";
    if (a.exercise === "squat") return L ? [23, 25, 27] : [24, 26, 28];
    return L ? [13, 11, 23, 15] : [14, 12, 24, 16];
  }, [a]);

  // gambar kerangka + titik bernomor
  useEffect(() => {
    const c = canvas.current;
    if (!c) return;
    const dpr = window.devicePixelRatio || 1;
    const cw = c.clientWidth;
    const ch = c.clientHeight;
    if (c.width !== Math.round(cw * dpr)) c.width = Math.round(cw * dpr);
    if (c.height !== Math.round(ch * dpr)) c.height = Math.round(ch * dpr);
    const g = c.getContext("2d")!;
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.clearRect(0, 0, cw, ch);
    const lm = frame?.lm;
    if (!lm) return;
    const P = (i: number) => [lm[i].x * cw, lm[i].y * ch] as const;
    // garis pinggul putus-putus
    const hipY = ((lm[23].y + lm[24].y) / 2) * ch;
    g.setLineDash([4, 6]);
    g.strokeStyle = "rgba(255,255,255,.55)";
    g.lineWidth = 1;
    g.beginPath();
    g.moveTo(0, hipY);
    g.lineTo(cw, hipY);
    g.stroke();
    g.setLineDash([]);
    g.font = "10px system-ui";
    g.fillStyle = "rgba(255,255,255,.8)";
    g.fillText("garis pinggul", 6, hipY - 4);
    // tulang
    g.lineWidth = 2.5;
    g.strokeStyle = LIME;
    g.shadowColor = "rgba(0,0,0,.6)";
    g.shadowBlur = 4;
    for (const [i, j] of BONES) {
      if ((lm[i].visibility ?? 1) < 0.3 || (lm[j].visibility ?? 1) < 0.3) continue;
      const [x1, y1] = P(i);
      const [x2, y2] = P(j);
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.stroke();
    }
    g.shadowBlur = 0;
    for (let i = 11; i < 33; i++) {
      if ((lm[i].visibility ?? 1) < 0.3) continue;
      const [x, y] = P(i);
      g.fillStyle = "#fff";
      g.beginPath();
      g.arc(x, y, 2.5, 0, Math.PI * 2);
      g.fill();
    }
    keyJoints.forEach((i, k) => {
      const [x, y] = P(i);
      const last = k === keyJoints.length - 1 && a.exercise !== "squat";
      g.fillStyle = last ? VIOLET : "#ffb02e";
      g.beginPath();
      g.arc(x, y, 9, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#111";
      g.font = "bold 11px system-ui";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(k + 1), x, y + 0.5);
      g.textAlign = "start";
      g.textBaseline = "alphabetic";
    });
  }, [frame, keyJoints, a.exercise]);

  const curRepIdx = a.reps.findIndex((r) => t >= r.start && t <= r.end);
  const shown = picked ?? (curRepIdx >= 0 ? curRepIdx : a.reps.length ? 0 : -1);
  const rep = shown >= 0 ? a.reps[shown] : undefined;
  const repDone = rep ? t >= rep.end || picked != null : false;

  const vNow = atTime(a.speed, t)?.v ?? 0;
  const sNow = Math.abs(vNow) < 0.03 ? 0 : vNow;
  const movingWord = a.exercise === "pullup" ? "badan" : a.exercise === "squat" ? "pinggul" : "dumbel";
  const dirWord = sNow === 0 ? "diam" : sNow > 0 ? "naik" : "turun";

  // fase saat ini
  let phase = -1;
  if (rep && t >= rep.start && t <= rep.end) {
    const holdStart = rep.top - rep.hold / 2;
    phase = t < holdStart ? 0 : t <= holdStart + rep.hold ? 1 : 2;
  }

  const live = liveMetrics(a, frame, { width, height });
  const seek = (s: number) => {
    if (video.current) video.current.currentTime = s;
  };

  return (
    <div className="grid gap-3 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)]">
      {/* video + kerangka */}
      <div className="space-y-2">
        <div className="relative mx-auto overflow-hidden rounded-2xl border border-line bg-black" style={{ aspectRatio: `${width} / ${height}`, maxHeight: "78vh" }}>
          <video ref={video} src={url} className="absolute inset-0 h-full w-full" playsInline controls muted loop />
          <canvas ref={canvas} className="pointer-events-none absolute inset-0 h-full w-full" />
        </div>
        <div className="flex flex-wrap gap-1.5 text-xs">
          {keyJoints.map((j, k) => (
            <span key={j} className="chip">
              <b className="text-text">{k + 1}</b> {({ 11: "bahu", 12: "bahu", 13: "siku", 14: "siku", 15: "dumbel", 16: "dumbel", 23: "pinggul", 24: "pinggul", 25: "lutut", 26: "lutut", 27: "pergelangan kaki", 28: "pergelangan kaki" } as Record<number, string>)[j]}
            </span>
          ))}
          <span className="chip">sisi {a.side === "L" ? "kiri" : "kanan"}</span>
        </div>
      </div>

      {/* panel analisis */}
      <div className="card space-y-4 bg-[#121212]/80">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-baseline gap-2">
              <h2 className="text-2xl font-black uppercase tracking-tight">{ex.name}</h2>
              <span className="text-4xl font-black tabular-nums" style={{ color: scoreColor(rep && repDone ? rep.score : a.score) }}>
                {rep && repDone ? rep.score : a.score}
              </span>
              <span className="text-xs text-accent">/100</span>
            </div>
            <p className="text-xs text-muted">
              {rep ? `rep ${rep.index} dari ${a.reps.length}` : "belum ada rep terdeteksi"} · skor rata-rata {a.score}
            </p>
          </div>
          <div className="text-right">
            <div className="text-4xl font-black tabular-nums">
              {fmt.f2(Math.abs(sNow))}
              <span className="ml-1 text-sm font-semibold text-muted">m/s</span>
            </div>
            <p className="text-xs text-muted">kecepatan {movingWord}: <span className="text-accent">{movingWord} {dirWord}</span></p>
          </div>
        </div>

        {/* fase */}
        <div className="grid grid-cols-3 gap-1.5 text-center text-xs font-semibold">
          {ex.phaseNames.map((p, i) => (
            <span key={p} className={`rounded-md py-1.5 transition ${phase === i ? "bg-accent text-bg" : "bg-white/5 text-muted"}`}>{p}</span>
          ))}
        </div>

        {/* kotak rep */}
        {a.reps.length > 0 && (
          <div className="grid grid-cols-4 gap-1.5 sm:grid-cols-6">
            {a.reps.map((r, i) => {
              const done = t >= r.end || picked != null;
              return (
                <button
                  key={r.index}
                  onClick={() => {
                    setPicked(picked === i ? null : i);
                    seek(r.start);
                  }}
                  className={`rounded-lg border p-1.5 text-left transition ${i === shown ? "border-accent" : "border-line"}`}
                >
                  <div className="flex items-baseline justify-between">
                    <span className="text-[10px] text-muted">rep {r.index}</span>
                    <span className="text-lg font-black tabular-nums">{done ? r.score : "–"}</span>
                  </div>
                  <div className="mt-1 flex gap-0.5">
                    {r.checks.map((c) => (
                      <span key={c.key} className="h-1 flex-1 rounded-full" style={{ background: done ? (c.ok ? LIME : PINK) : "#333" }} />
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        )}

        <Chart a={a} t={t} onSeek={seek} label={ex.signalLabel} />

        {(rep && repDone ? rep.cue : a.summaryCue) && (
          <div className="rounded-md px-3 py-2 text-sm font-semibold text-white" style={{ background: PINK }}>
            {rep && repDone ? rep.cue : a.summaryCue}
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <h3 className="mb-1 text-sm font-bold">Live <span className="float-right text-xs font-normal text-muted">sekarang</span></h3>
            <ul className="space-y-1 text-sm">
              {live.map((m, i) => (
                <li key={m.label} className="flex justify-between">
                  <span><span className="mr-1.5 inline-grid h-4 w-4 place-items-center rounded-full text-[10px] font-bold text-black" style={{ background: m.color }}>{i + 1}</span>{m.label}</span>
                  <span className="font-bold tabular-nums" style={{ color: m.color }}>{m.value}</span>
                </li>
              ))}
              {!live.length && <li className="text-muted">Tubuh tidak terlihat di frame ini</li>}
            </ul>
          </div>
          {rep && (
            <div>
              <h3 className="mb-1 text-sm font-bold">Cek rep {rep.index} <span className="float-right text-xs font-normal text-muted">{repDone ? "dinilai" : "menunggu"}</span></h3>
              <ul className="space-y-1 text-xs">
                {rep.checks.map((c) => (
                  <li key={c.key} className="flex items-center justify-between gap-2">
                    <span className={repDone ? "" : "text-muted"}>
                      <span className="mr-1.5 inline-block h-2 w-2 rounded-sm" style={{ background: repDone ? (c.ok ? LIME : PINK) : "#555" }} />
                      {c.label}
                    </span>
                    <span className="tabular-nums text-muted" title={`target ${c.target}`}>{repDone ? c.value : "menunggu"}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>

        {rep && (
          <div>
            <h3 className="mb-1 text-sm font-bold">Angka rep {rep.index}</h3>
            <div className="grid grid-cols-3 gap-2 text-xs">
              {[
                [`Waktu ${ex.concentricIsA ? ex.phaseNames[0] : ex.phaseNames[2]}`, `${fmt.f1(rep.concentric)} dtk`],
                [`Waktu ${ex.concentricIsA ? ex.phaseNames[2] : ex.phaseNames[0]}`, `${fmt.f1(rep.eccentric)} dtk`],
                ["Kecepatan puncak", `${fmt.f2(rep.peakSpeed)} m/s`],
                ["Kecepatan rata-rata", `${fmt.f2(rep.avgSpeed)} m/s`],
                [`${ex.phaseNames[1][0].toUpperCase()}${ex.phaseNames[1].slice(1)}`, `${fmt.f1(rep.hold)} dtk`],
                [
                  "Puncak vs rep 1",
                  a.reps[0].peakSpeed > 0 ? `${rep.peakSpeed >= a.reps[0].peakSpeed ? "+" : ""}${Math.round((rep.peakSpeed / a.reps[0].peakSpeed - 1) * 100)}%` : "–",
                ],
              ].map(([k, v]) => (
                <div key={k}>
                  <div className="text-muted">{k}</div>
                  <div className="font-bold tabular-nums">{repDone ? v : "…"}</div>
                </div>
              ))}
            </div>
          </div>
        )}

        <details className="rounded-xl border border-line p-3 text-xs text-muted">
          <summary className="cursor-pointer text-text">Ringkasan semua rep</summary>
          <table className="mt-2 w-full tabular-nums">
            <thead>
              <tr className="text-left">
                <th>Rep</th><th>Skor</th><th>{ex.phaseNames[0]}</th><th>{ex.phaseNames[1]}</th><th>{ex.phaseNames[2]}</th><th>Rentang</th>
              </tr>
            </thead>
            <tbody>
              {a.reps.map((r) => (
                <tr key={r.index}>
                  <td>{r.index}</td>
                  <td style={{ color: scoreColor(r.score) }}>{r.score}</td>
                  <td>{fmt.f1(r.phaseA)} dtk</td>
                  <td>{fmt.f1(r.hold)} dtk</td>
                  <td>{fmt.f1(r.phaseB)} dtk</td>
                  <td>{Math.round(r.rangeCm)} cm</td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="mt-2">Skala: 1 piksel ≈ {a.cmPerPx.toFixed(3)} cm (tinggi badan di video {Math.round(a.bodyPx)} px). Angka cm dan m/s adalah perkiraan dari video 2D.</p>
        </details>
      </div>
    </div>
  );
}

function Chart({ a, t, onSeek, label }: { a: Analysis; t: number; onSeek: (s: number) => void; label: string }) {
  const W = 600;
  const H = 120;
  const SH = 36;
  const dur = a.signal.at(-1)?.t || 1;
  const maxV = Math.max(5, ...a.signal.map((s) => s.v));
  const maxS = Math.max(0.2, ...a.speed.map((s) => Math.abs(s.v)));
  const x = (s: number) => (s / dur) * W;
  const y = (v: number) => H - 6 - (v / maxV) * (H - 18);
  const sig = a.signal.map((s) => `${x(s.t).toFixed(1)},${y(s.v).toFixed(1)}`).join(" ");
  const area = `0,${H} ${sig} ${W},${H}`;
  const spPos = a.speed.map((s) => `${x(s.t).toFixed(1)},${(SH - (Math.max(0, s.v) / maxS) * SH).toFixed(1)}`).join(" ");
  const spNeg = a.speed.map((s) => `${x(s.t).toFixed(1)},${(SH - (Math.max(0, -s.v) / maxS) * SH).toFixed(1)}`).join(" ");
  return (
    <div>
      <div className="mb-1 flex justify-between text-xs">
        <span className="font-bold">{label}</span>
        <span className="text-muted tabular-nums">{t.toFixed(1)} dari {dur.toFixed(1)} dtk</span>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H + SH + 4}`}
        className="w-full cursor-pointer select-none"
        onClick={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          onSeek(((e.clientX - r.left) / r.width) * dur);
        }}
      >
        <defs>
          <linearGradient id="fc-area" x1="0" x2="0" y1="0" y2="1">
            <stop offset="0" stopColor={CYAN} stopOpacity=".45" />
            <stop offset="1" stopColor={CYAN} stopOpacity="0" />
          </linearGradient>
        </defs>
        {a.reps.map((r) => (
          <g key={r.index}>
            <line x1={x(r.start)} x2={x(r.start)} y1={0} y2={H} stroke="#fff" strokeOpacity=".12" />
            <text x={x(r.start) + 4} y={12} fill="#fff" fillOpacity=".6" fontSize="11">{r.index}</text>
          </g>
        ))}
        <text x={W - 2} y={H - 8} textAnchor="end" fill="#fff" fillOpacity=".5" fontSize="10">0</text>
        <text x={W - 2} y={14} textAnchor="end" fill="#fff" fillOpacity=".5" fontSize="10">{Math.round(maxV)} cm</text>
        <polygon points={area} fill="url(#fc-area)" />
        <polyline points={sig} fill="none" stroke={CYAN} strokeWidth="2" />
        <g transform={`translate(0 ${H + 4})`}>
          <polygon points={`0,${SH} ${spPos} ${W},${SH}`} fill={CYAN} fillOpacity=".7" />
          <polygon points={`0,${SH} ${spNeg} ${W},${SH}`} fill={PINK} fillOpacity=".6" />
          <text x={W - 2} y={10} textAnchor="end" fill="#fff" fillOpacity=".5" fontSize="10">m/s</text>
        </g>
        <line x1={x(t)} x2={x(t)} y1={0} y2={H + SH + 4} stroke="#fff" strokeWidth="1.5" />
        <circle cx={x(t)} cy={y(atTime(a.signal, t)?.v ?? 0)} r="5" fill={CYAN} stroke="#fff" strokeWidth="2" />
      </svg>
      <div className="mt-1 flex gap-3 text-[10px] text-muted">
        <span><span className="mr-1 inline-block h-2 w-2 rounded-sm" style={{ background: CYAN }} />fase kerja</span>
        <span><span className="mr-1 inline-block h-2 w-2 rounded-sm" style={{ background: PINK }} />fase turun / balik</span>
      </div>
    </div>
  );
}
