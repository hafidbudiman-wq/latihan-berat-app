"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import MotionDemo from "./MotionDemo";
import { STEP_LABEL, stepVisual } from "@/lib/steps";
import { useDumbbellOnly } from "@/lib/storage";

export interface HowToVariant {
  id: string;
  name: string;
  equipmentLabel: string;
  instructions: string[];
  frames: string[];
}

function StepImage({ kind, frames, name }: { kind: ReturnType<typeof stepVisual>; frames: string[]; name: string }) {
  if (!frames.length) return null;
  if (kind === "motion" && frames.length > 1) return <MotionDemo frames={frames} name={name} compact hideBadge />;
  const src = kind === "end" ? (frames[1] ?? frames[0]) : frames[0];
  return (
    <div className="overflow-hidden rounded-xl bg-white">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={src} alt={`${name}: ${STEP_LABEL[kind]}`} loading="lazy" className="aspect-[4/3] w-full object-cover" />
    </div>
  );
}

export default function HowTo({ original, alternatives }: { original: HowToVariant; alternatives: HowToVariant[] }) {
  const [dumbbellOnly, setDumbbellOnly] = useDumbbellOnly();
  const [altIdx, setAltIdx] = useState(0);
  const [useAlt, setUseAlt] = useState(false);
  useEffect(() => setUseAlt(dumbbellOnly && alternatives.length > 0), [dumbbellOnly, alternatives.length]);

  const v = useAlt ? alternatives[altIdx] : original;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Cara melakukan</h2>
        {alternatives.length > 0 && (
          <div className="flex overflow-hidden rounded-full border border-line text-xs">
            <button onClick={() => setUseAlt(false)} className={`px-3 py-1.5 transition ${!useAlt ? "bg-accent text-bg" : "text-muted"}`}>
              {original.equipmentLabel}
            </button>
            <button onClick={() => setUseAlt(true)} className={`px-3 py-1.5 transition ${useAlt ? "bg-accent text-bg" : "text-muted"}`}>
              🏋️ Versi dumbel
            </button>
          </div>
        )}
      </div>

      {alternatives.length > 0 && !useAlt && (
        <button
          onClick={() => setUseAlt(true)}
          className="w-full rounded-xl border border-dashed border-warn/50 bg-warn/5 px-3 py-2 text-left text-sm text-warn transition hover:bg-warn/10"
        >
          Gak punya {original.equipmentLabel.toLowerCase()}? Ganti ke dumbel: <b>{alternatives[0].name}</b> →
        </button>
      )}

      {useAlt && (
        <div className="space-y-2 rounded-xl border border-accent/40 bg-accent/5 p-3 text-sm">
          <p>
            Pengganti pakai dumbel untuk otot yang sama:{" "}
            <Link href={`/latihan/${v.id}`} className="font-semibold text-accent underline-offset-2 hover:underline">{v.name}</Link>
          </p>
          {alternatives.length > 1 && (
            <div className="flex flex-wrap gap-1.5">
              {alternatives.map((a, i) => (
                <button
                  key={a.id}
                  onClick={() => setAltIdx(i)}
                  className={`chip ${i === altIdx ? "border-accent text-accent" : "hover:text-text"}`}
                >
                  {a.name}
                </button>
              ))}
            </div>
          )}
          <label className="flex items-center gap-2 text-xs text-muted">
            <input type="checkbox" checked={dumbbellOnly} onChange={(e) => setDumbbellOnly(e.target.checked)} className="h-4 w-4 accent-[var(--accent)]" />
            Aku cuma punya dumbel (selalu tampilkan versi dumbel)
          </label>
        </div>
      )}

      <ol key={v.id} className="space-y-3">
        {v.instructions.map((s, i) => {
          const kind = stepVisual(i, s);
          return (
            <li key={i} className="animate-in flex gap-3 rounded-xl border border-line/60 bg-white/[0.02] p-2.5" style={{ "--d": `${i * 70}ms` } as React.CSSProperties}>
              <div className="w-24 shrink-0 sm:w-36">
                <StepImage kind={kind} frames={v.frames} name={v.name} />
                <p className="mt-1 text-center text-[10px] uppercase tracking-wide text-muted">{STEP_LABEL[kind]}</p>
              </div>
              <div className="flex min-w-0 gap-2 text-[13px] leading-relaxed sm:text-sm">
                <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent/15 text-xs font-bold text-accent">{i + 1}</span>
                <span>{s}</span>
              </div>
            </li>
          );
        })}
      </ol>
      <p className="text-xs text-muted">Gambar tiap langkah diambil dari foto posisi awal & akhir. Instruksi masih bahasa Inggris dari dataset asli.</p>
    </div>
  );
}
