import Link from "next/link";
import RowDemo3D from "@/components/RowDemo3D";

export const metadata = { title: "Demo 3D · Single-Arm Dumbbell Row" };

export default function Demo3DPage() {
  return (
    <div className="mx-auto max-w-xl space-y-3">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight">Single-Arm Dumbbell Row</h1>
        <p className="text-sm text-muted">Tangan kiri bertumpu di bangku. Tarik siku kanan ke arah pinggul, lalu turunkan perlahan.</p>
      </div>
      <RowDemo3D />
      <div className="card space-y-1 text-sm">
        <p className="font-semibold">Cara baca angkanya</p>
        <p className="text-muted">
          <b style={{ color: "#ffd166" }}>Sudut siku</b> sekitar 165–175° di bawah (lengan lurus, lat ter-stretch) dan sekitar 90° di puncak.
          <b style={{ color: "#7fe7ff" }}> Lengan atas terhadap badan</b> mengecil saat siku ditarik ke pinggul; di puncak biasanya 15–25°.
          Semua angka dihitung dari posisi sendi 3D, jadi tetap sama walau kamera diputar.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link href="/latihan/One-Arm_Dumbbell_Row" className="btn-ghost text-sm">📚 Detail latihan</Link>
        <Link href="/cek-form" className="btn-ghost text-sm">🎥 Cek form video kamu</Link>
      </div>
    </div>
  );
}
