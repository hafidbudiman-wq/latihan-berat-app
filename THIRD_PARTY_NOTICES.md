# Third-party notices

Aplikasi ini memakai atau merujuk proyek open source berikut. Semua berlisensi permisif.

## Dipakai langsung

### free-exercise-db (data latihan & foto)
- Sumber: https://github.com/yuhonas/free-exercise-db
- Lisensi: The Unlicense (public domain)
- Dipakai untuk: `data/exercises.json` dan foto latihan (dimuat dari raw.githubusercontent.com).

### react-body-highlighter (peta otot)
- Sumber: https://github.com/giavinh79/react-body-highlighter
- Lisensi: MIT, Copyright (c) giavinh79
- Dipakai sebagai dependensi npm untuk komponen `components/BodyMap.tsx`.

### Anthropic TypeScript SDK
- Sumber: https://github.com/anthropics/anthropic-sdk-typescript
- Lisensi: MIT
- Dipakai sebagai dependensi npm untuk AI coach.

### three.js (demo 3D)
- Sumber: https://github.com/mrdoob/three.js
- Lisensi: MIT
- Dipakai sebagai dependensi npm untuk `components/RowDemo3D.tsx`.

### Male Base Mesh (karakter 3D)
- Sumber: https://github.com/BoQsc/Godot-Male-Base-Mesh, dibuat oleh orange-juice-games
- Lisensi: CC0 1.0 (public domain)
- Dipakai sebagai `public/models/male_base_mesh.glb`. Gerakan row dan warna otot dibuat di kode.

### MediaPipe Tasks Vision (cek form dari video)
- Sumber: https://github.com/google-ai-edge/mediapipe
- Lisensi: Apache-2.0
- Dipakai sebagai dependensi npm `@mediapipe/tasks-vision`. File wasm disalin ke `public/mediapipe` saat build; model Pose Landmarker dimuat dari storage.googleapis.com/mediapipe-models.

### Kalkulator data tubuh
- Diadaptasi dari prototipe di branch `codex/create-knowledge-graph` repo ini (milik sendiri).

### Next.js, React, Tailwind CSS
- Lisensi: MIT. Dipakai sebagai framework.

## Dijadikan referensi desain (tidak ada kode yang disalin)

- **workout-cool** (MIT): https://github.com/Snouzy/workout-cool, alur program & sesi latihan.
- **Fitness-OS** (Apache-2.0): https://github.com/liuchuan01/Fitness-OS, ide AI coach & tampilan tubuh 3D.
- **coach** oleh watt-mind (Apache-2.0): https://github.com/watt-mind/coach, ide coach berbasis data latihan.

Proyek berlisensi AGPL (wger, Liftosaur, LiftLog, ExerciseDB API) sengaja tidak dipakai.

---

### Teks lisensi MIT (react-body-highlighter)

Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated documentation files (the "Software"), to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and to permit persons to whom the Software is furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE SOFTWARE.
