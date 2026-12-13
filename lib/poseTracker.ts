"use client";
// Melacak 33 titik tubuh di setiap frame video dengan MediaPipe Pose Landmarker (Apache-2.0).
// Semua jalan di browser: file wasm disajikan dari /mediapipe (disalin dari node_modules saat build),
// model diunduh dari Google Cloud Storage milik MediaPipe. Video tidak pernah di-upload.
import type { PoseFrame } from "./formcheck.ts";

export type Accuracy = "akurat" | "cepat";

const BASE = process.env.NEXT_PUBLIC_BASE_PATH || "";
const MODEL: Record<Accuracy, string> = {
  akurat: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_full/float16/latest/pose_landmarker_full.task",
  cepat: "https://storage.googleapis.com/mediapipe-models/pose_landmarker/pose_landmarker_lite/float16/latest/pose_landmarker_lite.task",
};
export const FPS: Record<Accuracy, number> = { akurat: 30, cepat: 15 };

/** Batas panjang video supaya HP tidak kepanasan. */
export const MAX_SECONDS = 120;

type Landmarker = {
  detectForVideo: (v: HTMLVideoElement, ts: number) => { landmarks: { x: number; y: number; z: number; visibility?: number }[][] };
  close: () => void;
};

async function createLandmarker(acc: Accuracy): Promise<Landmarker> {
  const { FilesetResolver, PoseLandmarker } = await import("@mediapipe/tasks-vision");
  const files = await FilesetResolver.forVisionTasks(`${BASE}/mediapipe`);
  const make = (delegate: "GPU" | "CPU") =>
    PoseLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: MODEL[acc], delegate },
      runningMode: "VIDEO",
      numPoses: 1,
      minPoseDetectionConfidence: 0.5,
      minTrackingConfidence: 0.5,
    });
  try {
    return (await make("GPU")) as unknown as Landmarker;
  } catch {
    return (await make("CPU")) as unknown as Landmarker;
  }
}

const once = (el: HTMLVideoElement, ev: string) =>
  new Promise<void>((res, rej) => {
    const ok = () => {
      el.removeEventListener(ev, ok);
      el.removeEventListener("error", bad);
      res();
    };
    const bad = () => {
      el.removeEventListener(ev, ok);
      el.removeEventListener("error", bad);
      rej(new Error("Video tidak bisa dibaca browser ini"));
    };
    el.addEventListener(ev, ok);
    el.addEventListener("error", bad);
  });

/** Siapkan elemen video tersembunyi untuk dibaca frame per frame. Panggil langsung dari klik (iOS butuh gesture). */
export function prepareVideo(url: string) {
  const v = document.createElement("video");
  v.muted = true;
  v.playsInline = true;
  v.preload = "auto";
  v.src = url;
  v.play().then(() => v.pause()).catch(() => {});
  return v;
}

export async function trackVideo(
  v: HTMLVideoElement,
  acc: Accuracy,
  onProgress: (done: number, total: number, stage: "model" | "track") => void,
  isCancelled: () => boolean,
): Promise<{ frames: PoseFrame[]; width: number; height: number; duration: number }> {
  if (v.readyState < 1) await once(v, "loadedmetadata");
  onProgress(0, 1, "model");
  const lm = await createLandmarker(acc);
  try {
    v.pause();
    const duration = Math.min(v.duration || 0, MAX_SECONDS);
    const step = 1 / FPS[acc];
    const total = Math.max(1, Math.floor(duration / step));
    const frames: PoseFrame[] = [];
    let lastTs = -1;
    for (let i = 0; i < total; i++) {
      if (isCancelled()) throw new Error("dibatalkan");
      const t = i * step;
      if (Math.abs(v.currentTime - t) > 1e-4) {
        const seek = once(v, "seeked");
        v.currentTime = t;
        await seek;
      }
      const ts = Math.max(lastTs + 1, Math.round(t * 1000));
      lastTs = ts;
      const res = lm.detectForVideo(v, ts);
      const p = res.landmarks?.[0];
      frames.push({ t, lm: p ? p.map((q) => ({ x: q.x, y: q.y, z: q.z, visibility: q.visibility })) : null });
      if (i % 3 === 0 || i === total - 1) onProgress(i + 1, total, "track");
      if (i % 10 === 0) await new Promise((r) => setTimeout(r, 0)); // beri waktu UI menggambar ulang
    }
    return { frames, width: v.videoWidth, height: v.videoHeight, duration };
  } finally {
    lm.close();
  }
}
