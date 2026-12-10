"use client";
// Sanapaja: sanasekoitus (kirjaimet oikeaan järjestykseen) ja sanahaku (piilosanat ruudukossa).
import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "next/navigation";
import { motion } from "framer-motion";
import { EventBanner, JailScreen, JoinGate, Screen, Spinner, useMyTimeout } from "@/components/games/common";
import { gameAction } from "@/lib/games/client";
import type { Backend } from "@/lib/show/backend";
import type { AnagramView, SanatView } from "@/lib/games/sanat";
import { fmt } from "@/lib/games/leaderboard";
import { HeroIcon, Icon, PageTitle } from "@/components/brand/icons";
import { cn } from "@/lib/utils";

export default function SanatPage() {
  return (
    <Suspense>
      <JoinGate>{({ db }) => <Sanapaja db={db} />}</JoinGate>
    </Suspense>
  );
}

type Msg = { ok: boolean; text: string } | null;

function Sanapaja({ db }: { db: Backend }) {
  const jail = useMyTimeout(db);
  const params = useSearchParams();
  const [tab, setTab] = useState<"sekoitus" | "haku">(params.get("peli") === "haku" ? "haku" : "sekoitus");
  const [data, setData] = useState<SanatView | null>(null);
  const [err, setErr] = useState<string | null>(null);

  const load = useCallback(() => {
    gameAction<SanatView>(db, { action: "sanat" })
      .then(setData)
      .catch((e) => setErr(e.message));
  }, [db]);
  useEffect(load, [load]);

  if (!data)
    return <Screen back>{err ? <p className="rounded-xl bg-puolukka/80 p-3">{err}</p> : <Spinner />}</Screen>;

  const sDone = data.sekoitus.items.filter((p) => p.status !== "open").length;
  const hFound = Object.keys(data.haku.found).length;

  return (
    <Screen back>
      <PageTitle icon="sanat">Sanapaja</PageTitle>
      <p className="mb-3 opacity-80">Kaksi sanapeliä omaan tahtiin. Jokainen sana tuo pisteitä.</p>
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <span className="rounded-full bg-white/10 px-3 py-1">
          Pisteet <b>{fmt(data.earned)} p</b>
        </span>
      </div>
      <EventBanner db={db} />

      <div className="mb-4 grid grid-cols-2 gap-2 rounded-2xl bg-white/10 p-1">
        {(
          [
            ["sekoitus", "Sanasekoitus", `${sDone}/${data.sekoitus.total}`],
            ["haku", "Sanahaku", `${hFound}/${data.haku.words.length}`],
          ] as const
        ).map(([k, label, sub]) => (
          <button
            key={k}
            onClick={() => setTab(k)}
            className={cn("rounded-xl px-3 py-2 font-bold transition-colors", tab === k ? "bg-valkoinen text-yotaivas" : "opacity-80")}
          >
            {label}
            <span className="block text-xs font-semibold opacity-70">{sub}</span>
          </button>
        ))}
      </div>

      {jail ? (
        <JailScreen remaining={jail.remaining} by={jail.by} />
      ) : tab === "sekoitus" ? (
        <Sekoitus db={db} data={data.sekoitus} reload={load} />
      ) : (
        <Haku db={db} data={data.haku} reload={load} />
      )}
    </Screen>
  );
}

// ---------------- Sanasekoitus ----------------

function Sekoitus({ db, data, reload }: { db: Backend; data: SanatView["sekoitus"]; reload: () => void }) {
  const cur = data.items.find((p) => p.status === "open");
  const past = data.items.filter((p) => p.status !== "open").reverse();
  const [msg, setMsg] = useState<Msg>(null);

  return (
    <>
      <p className="mb-3 text-sm opacity-80">
        Napauta kirjaimet oikeaan järjestykseen. Sanat avautuvat yksi kerrallaan ja pitenevät loppua kohti. Vihje puolittaa sanan pisteet.
      </p>
      {cur ? (
        <AnagramCard key={cur.id} db={db} cur={cur} total={data.total} setMsg={setMsg} reload={reload} />
      ) : (
        <div className="mb-5 rounded-3xl bg-metsa p-6 text-center">
          <HeroIcon name="tulokset" className="mb-2 bg-white/20" />
          <div className="text-2xl font-black">Kaikki sanat käyty läpi!</div>
          <div className="mt-2 text-sm opacity-75">Yksi sana jäi vielä: G-L-Ö-G-I. Kokeile chatissa kauttaviivan kanssa.</div>
        </div>
      )}
      {msg && <p className={cn("mb-4 rounded-xl p-3", msg.ok ? "bg-metsa" : "bg-puolukka/80")}>{msg.text}</p>}
      {past.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">Ratkotut</h2>
          {past.map((p) => (
            <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-2">
              <Icon name={p.status === "solved" ? "valmis" : "luovuta"} className={p.status === "solved" ? "text-jakala" : "opacity-60"} />
              <span className="flex-1 font-bold tracking-wider">{p.answer}</span>
              <span className="font-bold tabular-nums">{p.status === "solved" ? `+${p.earned}` : "0"}</span>
            </div>
          ))}
        </section>
      )}
    </>
  );
}

function AnagramCard({
  db,
  cur,
  total,
  setMsg,
  reload,
}: {
  db: Backend;
  cur: AnagramView;
  total: number;
  setMsg: (m: Msg) => void;
  reload: () => void;
}) {
  // Kirjainlaatat järjestetään paikallisesti; picked = laattojen indeksit valintajärjestyksessä
  const [order, setOrder] = useState(() => Array.from(cur.letters).map((_, i) => i));
  const [picked, setPicked] = useState<number[]>([]);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);
  const letters = Array.from(cur.letters);
  const guess = picked.map((i) => letters[i]).join("");

  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    }
    setBusy(false);
  };

  const submit = (word: string) =>
    run(async () => {
      const r = await gameAction<{ correct: boolean; points?: number }>(db, { action: "anagramGuess", id: cur.id, answer: word });
      if (r.correct) {
        setMsg({ ok: true, text: `${word} – oikein! +${r.points} p 🎉` });
        reload();
      } else {
        setMsg({ ok: false, text: "Ei aivan… kokeile toista järjestystä!" });
        setShake((s) => s + 1);
        setPicked([]);
      }
    });

  const pick = (i: number) => {
    if (busy || picked.includes(i)) return;
    const next = [...picked, i];
    setPicked(next);
    if (next.length === letters.length) submit(next.map((j) => letters[j]).join(""));
  };

  const tile = "flex h-11 min-w-[2.4rem] items-center justify-center rounded-xl text-2xl font-black";

  return (
    <motion.div
      key={shake}
      animate={shake ? { x: [0, -10, 10, -6, 6, 0] } : undefined}
      transition={{ duration: 0.4 }}
      className="mb-5 rounded-3xl bg-kanerva/50 p-5"
    >
      <div className="mb-3 flex items-center justify-between text-sm opacity-80">
        <span>
          Sana {cur.n}/{total} · {letters.length} kirjainta
        </span>
        <span className="font-bold">{cur.hint ? `${Math.round(cur.points / 2)} p (vihje)` : `${cur.points} p`}</span>
      </div>

      {/* Vastausrivi */}
      <div className="mb-4 flex min-h-[3.25rem] flex-wrap justify-center gap-1.5 rounded-2xl bg-yotaivas/60 p-1.5">
        {letters.map((_, k) => (
          <button
            key={k}
            onClick={() => k < picked.length && setPicked(picked.slice(0, k))}
            className={cn(tile, "w-9 min-w-0", k < picked.length ? "bg-jakala text-yotaivas" : "border-2 border-dashed border-white/25")}
            aria-label={k < picked.length ? `Poista ${guess[k]}` : "Tyhjä"}
          >
            {guess[k] || ""}
          </button>
        ))}
      </div>

      {/* Kirjainlaatat */}
      <div className="mb-4 flex flex-wrap justify-center gap-2">
        {order.map((i) => (
          <motion.button
            layout
            key={i}
            disabled={picked.includes(i) || busy}
            onClick={() => pick(i)}
            whileTap={{ scale: 0.85 }}
            className={cn(tile, "bg-valkoinen px-2 text-yotaivas shadow-lg transition-opacity disabled:opacity-20")}
          >
            {letters[i]}
          </motion.button>
        ))}
      </div>

      {cur.hint && (
        <p className="mb-3 flex gap-2 rounded-xl bg-white/10 p-3">
          <Icon name="vihje" className="mt-0.5 text-jakala" /> {cur.hint}
        </p>
      )}

      <div className="grid grid-cols-3 gap-2">
        <button disabled={busy || !picked.length} onClick={() => setPicked(picked.slice(0, -1))} className="rounded-xl bg-white/15 py-2 font-semibold disabled:opacity-40">
          <Icon name="poista" className="mr-1 inline h-4 w-4" /> Poista
        </button>
        <button
          disabled={busy}
          onClick={() => {
            const o = [...order];
            for (let i = o.length - 1; i > 0; i--) {
              const j = Math.floor(Math.random() * (i + 1));
              [o[i], o[j]] = [o[j], o[i]];
            }
            setOrder(o);
          }}
          className="rounded-xl bg-white/15 py-2 font-semibold"
        >
          <Icon name="sekoita" className="mr-1 inline h-4 w-4" /> Sekoita
        </button>
        {!cur.hint ? (
          <button
            disabled={busy}
            onClick={() =>
              confirm("Vihje puolittaa tämän sanan pisteet. Otetaanko vihje?") &&
              run(async () => {
                await gameAction(db, { action: "anagramHint", id: cur.id });
                reload();
              })
            }
            className="rounded-xl bg-white/15 py-2 font-semibold"
          >
            <Icon name="vihje" className="mr-1 inline h-4 w-4" /> Vihje
          </button>
        ) : (
          <button
            disabled={busy}
            onClick={() =>
              confirm("Luovutetaanko? Näet sanan, mutta et saa siitä pisteitä.") &&
              run(async () => {
                const r = await gameAction<{ answer: string }>(db, { action: "anagramSkip", id: cur.id });
                setMsg({ ok: true, text: `Sana oli: ${r.answer}` });
                reload();
              })
            }
            className="rounded-xl bg-white/10 py-2 text-sm opacity-80"
          >
            <Icon name="luovuta" className="mr-1 inline h-4 w-4" /> Luovuta
          </button>
        )}
      </div>
    </motion.div>
  );
}

// ---------------- Sanahaku ----------------

type Cell = { x: number; y: number };

/** Suora viiva a→b (vaaka, pysty tai 45°) ruutuina, muuten null */
function lineCells(a: Cell, b: Cell): Cell[] | null {
  const dx = Math.sign(b.x - a.x),
    dy = Math.sign(b.y - a.y);
  const adx = Math.abs(b.x - a.x),
    ady = Math.abs(b.y - a.y);
  if (adx && ady && adx !== ady) return null;
  const len = Math.max(adx, ady) + 1;
  return Array.from({ length: len }, (_, i) => ({ x: a.x + dx * i, y: a.y + dy * i }));
}

const FOUND_COLORS = [
  "bg-jakala text-yotaivas",
  "bg-hilla text-valkoinen",
  "bg-kanerva text-yotaivas",
  "bg-metsa text-valkoinen",
  "bg-puolukka text-valkoinen",
  "bg-perameri text-valkoinen",
];

function Haku({ db, data, reload }: { db: Backend; data: SanatView["haku"]; reload: () => void }) {
  const { n } = data;
  const grid = useMemo(() => Array.from(data.grid), [data.grid]);
  const [start, setStart] = useState<Cell | null>(null);
  const [end, setEnd] = useState<Cell | null>(null);
  const [msg, setMsg] = useState<Msg>(null);
  // Tarkistettavana oleva viiva näkyy heti, ja löydetty sana väritetään ennen palvelimen uudelleenlatausta
  const [pending, setPending] = useState<Cell[] | null>(null);
  const [localFound, setLocalFound] = useState<Record<string, number[]>>({});
  const dragging = useRef(false);
  const moved = useRef(false);
  useEffect(() => setLocalFound({}), [data.found]);

  // Löydettyjen sanojen ruudut → värin indeksi
  const foundCells = useMemo(() => {
    const m = new Map<string, number>();
    data.words.forEach((w, wi) => {
      const l = data.found[w] || localFound[w];
      if (!l) return;
      lineCells({ x: l[0], y: l[1] }, { x: l[2], y: l[3] })?.forEach((c) => m.set(`${c.x},${c.y}`, wi));
    });
    return m;
  }, [data.found, data.words, localFound]);

  const sel = start && end ? lineCells(start, end) : start ? [start] : null;
  const selSet = new Set((sel || []).map((c) => `${c.x},${c.y}`));
  const pendingSet = new Set((pending || []).map((c) => `${c.x},${c.y}`));
  const selWord = (sel || []).map((c) => grid[c.y * n + c.x]).join("");

  const cellAt = (e: React.PointerEvent): Cell | null => {
    const el = document.elementFromPoint(e.clientX, e.clientY) as HTMLElement | null;
    const x = el?.dataset?.x,
      y = el?.dataset?.y;
    return x !== undefined && y !== undefined ? { x: +x, y: +y } : null;
  };

  const submit = async (a: Cell, b: Cell) => {
    const cells = lineCells(a, b);
    setStart(null);
    setEnd(null);
    if (!cells || cells.length < 2) return;
    setPending(cells);
    setMsg(null);
    try {
      const r = await gameAction<{ found: string | null; points?: number; bonus?: number; already?: boolean }>(db, {
        action: "hakuFind",
        line: [a.x, a.y, b.x, b.y],
      });
      if (!r.found) setMsg({ ok: false, text: `${cells.map((c) => grid[c.y * n + c.x]).join("")} ei ole listalla` });
      else if (r.already) setMsg({ ok: false, text: `${r.found} on jo löydetty` });
      else {
        setLocalFound((cur) => ({ ...cur, [r.found as string]: [a.x, a.y, b.x, b.y] }));
        setMsg({ ok: true, text: r.bonus ? `${r.found}! Kaikki löydetty: +${r.points} p ja bonus +${r.bonus} p 🏆` : `${r.found}! +${r.points} p 🎉` });
        reload();
      }
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    }
    setPending((cur) => (cur === cells ? null : cur));
  };

  const onDown = (e: React.PointerEvent) => {
    const c = cellAt(e);
    if (!c) return;
    (e.currentTarget as HTMLElement).setPointerCapture?.(e.pointerId);
    dragging.current = true;
    moved.current = false;
    // Toinen napautus: viiva edellisestä valinnasta tähän
    if (start && !end && (c.x !== start.x || c.y !== start.y)) {
      dragging.current = false;
      submit(start, c);
      return;
    }
    setStart(c);
    setEnd(null);
  };
  const onMove = (e: React.PointerEvent) => {
    if (!dragging.current || !start) return;
    const c = cellAt(e);
    if (!c || (c.x === start.x && c.y === start.y)) return;
    moved.current = true;
    // Piirrä uudelleen vain, kun sormi siirtyy toiseen ruutuun
    if (end && end.x === c.x && end.y === c.y) return;
    if (lineCells(start, c)) setEnd(c);
  };
  const onUp = () => {
    if (!dragging.current) return;
    dragging.current = false;
    if (moved.current && start && end) submit(start, end);
  };

  return (
    <>
      <p className="mb-3 text-sm opacity-80">
        Etsi sanat ruudukosta: vedä sormella sanan yli tai napauta ensimmäistä ja viimeistä kirjainta. Sanat voivat olla vaakaan, pystyyn tai vinottain.{" "}
        <b>{data.points} p</b> / sana ja <b>{data.bonus} p</b> bonus, kun kaikki on löydetty.
      </p>

      <div className="mb-2 h-8 text-center text-2xl font-black tracking-[0.2em]">{sel && sel.length > 1 ? selWord : ""}</div>

      <div
        onPointerDown={onDown}
        onPointerMove={onMove}
        onPointerUp={onUp}
        onPointerCancel={onUp}
        className="mx-auto mb-4 grid w-full max-w-md touch-none select-none gap-[2px] rounded-2xl bg-valkoinen p-1.5"
        style={{ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` }}
      >
        {grid.map((ch, k) => {
          const x = k % n,
            y = Math.floor(k / n);
          const f = foundCells.get(`${x},${y}`);
          const s = selSet.has(`${x},${y}`);
          const p = !s && pendingSet.has(`${x},${y}`);
          return (
            <div
              key={k}
              data-x={x}
              data-y={y}
              className={cn(
                "flex aspect-square items-center justify-center rounded-md text-[clamp(0.8rem,4.2vw,1.25rem)] font-bold text-yotaivas",
                s ? "scale-110 bg-yotaivas text-valkoinen" : p ? "bg-yotaivas/40 text-valkoinen" : f !== undefined ? FOUND_COLORS[f % FOUND_COLORS.length] : ""
              )}
            >
              {ch}
            </div>
          );
        })}
      </div>

      {msg && <p className={cn("mb-4 rounded-xl p-3", msg.ok ? "bg-metsa" : "bg-puolukka/80")}>{msg.text}</p>}

      {data.done && (
        <div className="mb-4 rounded-3xl bg-metsa p-4 text-center">
          <HeroIcon name="tulokset" className="mb-2 h-16 w-16 bg-white/20" />
          <div className="text-xl font-black">Kaikki sanat löydetty!</div>
        </div>
      )}

      <div className="flex flex-wrap justify-center gap-2">
        {data.words.map((w, wi) => {
          const f = !!data.found[w];
          return (
            <span
              key={w}
              className={cn(
                "rounded-full px-3 py-1 font-bold tracking-wider",
                f ? cn(FOUND_COLORS[wi % FOUND_COLORS.length], "line-through decoration-2") : "bg-white/10"
              )}
            >
              {w}
            </span>
          );
        })}
      </div>
    </>
  );
}
