"use client";
// QR-tonttujen luonti ja tulostus (vain juontaja).
// Pienet mustavalkoiset tarrat: 12 tai 24 A4-arkille. Jokaisessa on QR-koodi ja sama koodi
// kirjoitettuna, jotta tontun voi kuitata myös ilman kameraa osoitteessa /tonttu.
import Link from "next/link";
import { useEffect, useState } from "react";
import { useBackend, useHost, useValue } from "@/lib/show/hooks";
import { Qr } from "@/components/show/ui";
import { gameAction } from "@/lib/games/client";
import { TONTTU_ALPHABET, TONTTU_CODE_LEN, fmtTonttuCode, tonttuScaleText } from "@/lib/games/social";

/** Tarrakoot A4-arkille (210 × 297 mm), mitat millimetreinä */
const SIZES = {
  12: { cols: 3, w: 70, h: 74.25, qr: 38, pad: 5, title: 11, code: 15, small: 6.5 },
  24: { cols: 4, w: 52.5, h: 49.5, qr: 27, pad: 3.5, title: 9, code: 11.5, small: 5.5 },
} as const;
type SizeKey = keyof typeof SIZES;

export default function TontutPage() {
  const { db } = useBackend();
  const host = useHost(db);
  const tontut = useValue<Record<string, { n: number }>>(db, host.isHost ? "private/tontut" : null);
  const hunt = useValue<Record<string, Record<string, number>>>(db, "hunt");
  const [count, setCount] = useState(8);
  const [origin, setOrigin] = useState("");
  const [sizeKey, setSizeKey] = useState<SizeKey>(12);
  useEffect(() => setOrigin(window.location.origin), []);
  // Salasanan kirjaimet haetaan palvelimelta, jotta sana ei ole sivun koodissa
  const maxN = Object.values(tontut || {}).reduce((m, t) => Math.max(m, t.n), 0);
  const [letters, setLetters] = useState<(Letter | null)[]>([]);
  useEffect(() => {
    if (!db || !host.isHost || !maxN) return;
    gameAction<{ letters: (Letter | null)[] }>(db, { action: "tonttuLetters", count: maxN })
      .then((r) => setLetters(r.letters))
      .catch(() => setLetters([]));
  }, [db, host.isHost, maxN]);

  if (!db || host.checking) return <div className="p-8">Ladataan…</div>;
  if (!host.isHost)
    return (
      <div className="p-8">
        Kirjaudu ensin juontajaksi: <Link href="/juonto" className="underline">/juonto</Link>
      </div>
    );

  const list = Object.entries(tontut || {}).sort((a, b) => a[1].n - b[1].n);
  const site = origin.replace(/^https?:\/\//, "");
  const size = SIZES[sizeKey];
  const create = async () => {
    const start = list.length;
    const updates: Record<string, any> = {};
    for (let i = 0; i < count; i++) {
      const code = Array.from(crypto.getRandomValues(new Uint8Array(TONTTU_CODE_LEN)))
        .map((b) => TONTTU_ALPHABET[b % TONTTU_ALPHABET.length])
        .join("");
      updates[`private/tontut/${code}`] = { n: start + i + 1 };
    }
    await db.update(updates);
  };

  return (
    <div className="min-h-screen bg-harmaa p-6 text-black print:bg-white print:p-0">
      <style>{`
        @page { size: A4 portrait; margin: 0; }
        @media print { html, body { background: #fff !important; } }
      `}</style>

      <div className="mb-6 flex flex-wrap items-center gap-3 text-yotaivas print:hidden">
        <Link href="/juonto" className="underline">
          ← Juonto
        </Link>
        <h1 className="text-2xl font-black">QR-tontut</h1>
        <input type="number" min={1} max={30} value={count} onChange={(e) => setCount(Number(e.target.value))} className="w-20 rounded border px-2 py-1" />
        <button onClick={create} className="rounded-full bg-hilla px-5 py-2 font-bold text-valkoinen">
          Luo tonttuja
        </button>
        <select value={sizeKey} onChange={(e) => setSizeKey(Number(e.target.value) as SizeKey)} className="rounded border px-2 py-2" aria-label="Tarrakoko">
          <option value={12}>12 arkille (70 × 74 mm)</option>
          <option value={24}>24 arkille (52 × 50 mm)</option>
        </select>
        <button onClick={() => window.print()} className="rounded-full bg-perameri px-5 py-2 font-bold text-valkoinen">
          Tulosta
        </button>
        <p className="w-full text-sm opacity-70">
          Mustavalkoiset tarrat A4-arkille: tulosta 100 %:n koossa ilman reunuksia ja leikkaa pisteviivoja pitkin. Löytäjät saavat järjestyksessä{" "}
          {tonttuScaleText()}. Kirjoitetun koodin voi syöttää osoitteessa {site}/tonttu, jos kamera ei toimi.
          Jokaisessa tarrassa on yksi salasanan kirjain: kun pelaaja kirjoittaa koko sanan chattiin, hän löytää pääsiäismunan.
        </p>
      </div>

      <div className="flex flex-wrap print:w-[210mm]" style={{ width: `${size.cols * size.w}mm` }}>
        {list.map(([code, t]) => (
          <div key={code} className="relative">
            <Label n={t.n} letter={letters[t.n - 1] || null} code={code} url={origin ? `${origin}/tonttu/${code}` : ""} site={site} size={size} />
            <div className="absolute bottom-1 right-1.5 rounded bg-harmaa px-1 text-[10px] print:hidden">
              {Object.keys(hunt?.[code] || {}).length} löytäjää
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

type Letter = { letter: string; pos: number; total: number };

function Label({
  n,
  letter,
  code,
  url,
  site,
  size,
}: {
  n: number;
  letter: Letter | null;
  code: string;
  url: string;
  site: string;
  size: (typeof SIZES)[SizeKey];
}) {
  const mm = (v: number) => `${v}mm`;
  return (
    <div
      className="flex break-inside-avoid flex-col items-center justify-between bg-valkoinen text-center text-black outline-dotted outline-[0.3mm] -outline-offset-[0.15mm] outline-black/40"
      style={{ width: mm(size.w), height: mm(size.h), padding: mm(size.pad) }}
    >
      <div className="flex w-full items-center justify-between">
        <span className="font-black leading-none" style={{ fontSize: `${size.title}pt` }}>
          Tonttu #{n}
        </span>
        {letter ? (
          <span className="flex items-center gap-[1mm] leading-none" title="Salasanan kirjain">
            <span style={{ fontSize: `${size.small - 0.5}pt` }}>
              {letter.pos}/{letter.total}
            </span>
            <span
              className="flex items-center justify-center rounded-full bg-black font-black text-white"
              style={{ width: mm(size.title * 0.62), height: mm(size.title * 0.62), fontSize: `${size.title}pt` }}
            >
              {letter.letter}
            </span>
          </span>
        ) : (
          <span className="font-semibold uppercase tracking-[0.15em]" style={{ fontSize: `${size.small - 0.5}pt` }}>
            Oulu2026
          </span>
        )}
      </div>

      <div style={{ width: mm(size.qr), height: mm(size.qr) }} className="[&_img]:h-full [&_img]:w-full [&_img]:rounded-none">
        {url && <Qr url={url} size={360} dark="#000000" margin={1} />}
      </div>

      <div className="w-full leading-tight">
        <div style={{ fontSize: `${size.small}pt` }}>
          Ei kameraa? <b>{site}/tonttu</b>
        </div>
        <div
          className="mx-auto mt-[0.8mm] w-fit rounded-[1.2mm] border-[0.35mm] border-black px-[2mm] font-black tracking-[0.15em] tabular-nums"
          style={{ fontSize: `${size.code}pt` }}
        >
          {fmtTonttuCode(code)}
        </div>
      </div>
    </div>
  );
}
