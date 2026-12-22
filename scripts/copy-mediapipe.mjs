// Salin file wasm MediaPipe ke public/mediapipe supaya bisa disajikan dari situs sendiri
// (juga di GitHub Pages). Dijalankan otomatis sebelum `dev` dan `build`.
import { cp, mkdir } from "node:fs/promises";

const src = "node_modules/@mediapipe/tasks-vision/wasm";
const dst = "public/mediapipe";
await mkdir(dst, { recursive: true });
for (const f of ["vision_wasm_internal.js", "vision_wasm_internal.wasm"]) await cp(`${src}/${f}`, `${dst}/${f}`);
console.log("MediaPipe wasm disalin ke", dst);
