"use client";
// QR-tonttujen luonti ja tulostus (vain juontaja). Tulosta selaimesta, leikkaa ja piilota.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useBackend, useHost, useValue } from "@/lib/show/hooks";
import { Qr } from "@/components/show/ui";

const ELVES = ["🧝", "🎅", "🤶", "⛄", "🦌", "🎄", "🍪", "🔔", "⭐", "🎁", "🕯️", "🧦"];

export default function TontutPage() {
  const { db } = useBackend();
  const host = useHost(db);
  const tontut = useValue<Record<string, { n: number }>>(db, host.isHost ? "private/tontut" : null);
  const hunt = useValue<Record<string, Record<string, number>>>(db, "hunt");
  const [count, setCount] = useState(8);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  if (!db || host.checking) return <div className="p-8">Ladataan…</div>;
  if (!host.isHost)
    return (
      <div className="p-8">
        Kirjaudu ensin juontajaksi: <Link href="/juonto" className="underline">/juonto</Link>
      </div>
    );

  const list = Object.entries(tontut || {}).sort((a, b) => a[1].n - b[1].n);
  const create = async () => {
    const start = list.length;
    const updates: Record<string, any> = {};
    for (let i = 0; i < count; i++) {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(6)))
        .map((b) => "abcdefghjkmnpqrstuvwxyz23456789"[b % 31])
        .join("");
      updates[`private/tontut/${code}`] = { n: start + i + 1 };
    }
    await db.update(updates);
  };

  return (
    <div className="min-h-screen bg-white p-6 text-yotaivas">
      <div className="mb-6 flex flex-wrap items-center gap-3 print:hidden">
        <Link href="/juonto" className="underline">
          ← Juonto
        </Link>
        <h1 className="text-2xl font-black">QR-tontut</h1>
        <input type="number" min={1} max={30} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-20 rounded border px-2 py-1" />
        <button onClick={create} className="rounded bg-hilla px-4 py-2 font-bold text-white">
          Luo tonttuja
        </button>
        <button onClick={() => window.print()} className="rounded bg-perameri px-4 py-2 font-bold text-white">
          Tulosta
        </button>
        <span className="text-sm opacity-70">Ensimmäinen löytäjä saa 300 p, seuraavat 225, 150, 100 ja loput 50 p.</span>
      </div>
      <div className="grid grid-cols-2 gap-6 md:grid-cols-3 print:grid-cols-3">
        {list.map(([code, t]) => (
          <div key={code} className="flex break-inside-avoid flex-col items-center gap-2 rounded-2xl border-4 border-dashed border-hilla p-4 text-center">
            <div className="text-5xl">{ELVES[(t.n - 1) % ELVES.length]}</div>
            <div className="text-xl font-black">Tonttu #{t.n}</div>
            {origin && <Qr url={`${origin}/tonttu/${code}`} size={160} />}
            <div className="text-sm">Skannaa ja saat pisteitä!</div>
            <div className="text-xs opacity-60 print:hidden">Löytäjiä: {Object.keys(hunt?.[code] || {}).length}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
