"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { EventBanner, Inbox, JoinGate, Screen, fmtMs, useMyTimeout, useNames } from "@/components/games/common";
import { pokesOf, type Market } from "@/lib/games/market";
import { useValue } from "@/lib/show/hooks";
import { buildRows, fmt } from "@/lib/games/leaderboard";
import type { Player, ShowState } from "@/lib/show/types";
import type { Profile } from "@/lib/games/names";
import type { Backend } from "@/lib/show/backend";
import { cn } from "@/lib/utils";

export default function Home() {
  return <JoinGate back={false}>{({ db, me }) => <Hub db={db} me={me} />}</JoinGate>;
}

function Hub({ db, me }: { db: Backend; me: Profile }) {
  const router = useRouter();
  const players = useValue<Record<string, Player>>(db, "players");
  const scores = useValue<Record<string, Record<string, number>>>(db, "scores");
  const show = useValue<ShowState>(db, "show/state");
  const market = useValue<Market>(db, "market");
  const jail = useMyTimeout(db);
  const names = useNames(db);
  const [code, setCode] = useState("");
  const rows = buildRows(players, scores, market?.kauppa, names.nameOf);
  const mine = rows.find((r) => r.uid === db.uid);
  const showLive = show && show.phase !== "lobby" && show.phase !== "final";
  const soolo = mine?.per.soolo;
  const q = db.kind === "local" ? "?local=1" : "";

  return (
    <Screen>
      <div className="mb-1 text-sm uppercase tracking-[0.3em] text-hilla">Oulu2026 · Pikkujouluvisa</div>
      <h1 className="text-3xl font-black">Hei {me.nick}! 🎄</h1>
      <p className="mb-4 text-sm opacity-70">
        {names.top10[db.uid] ? "Olet top-10:ssä, joten nimimerkkisi näkyy kaikille 👀" : names.revealed[db.uid] ? "Nimimerkkisi on paljastunut torilla 👀" : "Nimimerkkisi on vielä salainen 🤫"}
      </p>
      <EventBanner db={db} />

      {jail && (
        <div className="mb-4 rounded-3xl bg-sky-900/80 p-4 text-center">
          <div className="text-2xl font-black">🥶 Jäähyllä {fmtMs(jail.remaining)}</div>
          <div className="text-sm opacity-80">Tökkääjä: {jail.by}</div>
        </div>
      )}
      <Inbox db={db} />
      <Link href="/tulokset" className="mb-5 flex items-center justify-between rounded-3xl bg-white/10 p-5">
        <div>
          <div className="text-sm opacity-70">Kokonaispisteesi</div>
          <div className="text-4xl font-black tabular-nums">{fmt(mine?.total || 0)}</div>
        </div>
        <div className="text-right">
          <div className="text-sm opacity-70">Sijoitus</div>
          <div className="text-4xl font-black">
            {mine?.rank || "–"}
            <span className="text-lg opacity-60">/{rows.length}</span>
          </div>
        </div>
      </Link>

      <div className="flex flex-col gap-3">
        <Link
          href={`/pelaa${q}`}
          className={cn("rounded-3xl p-5", showLive ? "animate-pulse bg-puolukka" : "bg-perameri")}
        >
          <div className="text-2xl font-black">📺 Show-peli</div>
          <div className="opacity-85">{showLive ? "Käynnissä nyt, liity mukaan!" : "Yhteinen peli isolla näytöllä"}</div>
        </Link>

        <Link href="/soolo" className="rounded-3xl bg-metsa p-5">
          <div className="text-2xl font-black">🎄 Soolovisa</div>
          <div className="opacity-85">{soolo !== undefined ? `Pelattu: ${fmt(soolo)} p` : "10 kysymystä, yksi yritys"}</div>
        </Link>

        <div className="rounded-3xl bg-hilla p-5">
          <div className="text-2xl font-black">⚔️ Kaksintaistelu</div>
          <div className="mb-3 opacity-90">
            Haasta 1–3 kaveria. {mine?.per.haaste !== undefined && `Parhaat 3: ${fmt(mine.per.haaste)} p`}
          </div>
          <div className="flex gap-2">
            <Link href="/haaste" className="flex-1 rounded-2xl bg-white/20 py-3 text-center font-bold">
              Luo huone
            </Link>
            <form
              className="flex flex-1 gap-2"
              onSubmit={(e) => {
                e.preventDefault();
                if (code.length === 4) router.push(`/haaste?koodi=${code}`);
              }}
            >
              <input
                inputMode="numeric"
                maxLength={4}
                value={code}
                onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                placeholder="Koodi"
                aria-label="Huoneen koodi"
                className="w-0 flex-1 rounded-2xl px-3 text-center text-lg font-bold text-yotaivas"
              />
              <button disabled={code.length !== 4} className="rounded-2xl bg-white/20 px-3 font-bold disabled:opacity-40">
                →
              </button>
            </form>
          </div>
        </div>

        <Link href="/tori" className="rounded-3xl bg-kanerva p-5">
          <div className="text-2xl font-black">🛒 Tori</div>
          <div className="opacity-90">
            Tökkää kilpailija jäähylle, käy kauppaa ja lyö vetoa. Tökkäyksiä: {"🫵".repeat(pokesOf(market, db.uid)) || "0"}
          </div>
        </Link>

        <Link href="/pulmat" className="rounded-3xl bg-puolukka/80 p-5">
          <div className="text-2xl font-black">🧩 Joulupulmat</div>
          <div className="opacity-90">
            13 pulmaa omaan tahtiin: arvoituksia, salakirjoituksia ja päättelyä. {mine?.per.pulmat !== undefined && `Pisteet: ${fmt(mine.per.pulmat)} p`}
          </div>
        </Link>

        <Link href="/tehtava" className="rounded-3xl bg-metsa p-5">
          <div className="text-2xl font-black">🎯 Salainen tehtävä</div>
          <div className="opacity-90">Etsi kohteesi vihjeen avulla ja pyydä häneltä koodi. Molemmat saavat pisteitä!</div>
        </Link>

        <div className="rounded-3xl bg-perameri p-5">
          <div className="text-2xl font-black">🧝 Tonttujahti</div>
          <div className="opacity-90">Paikalle on piilotettu QR-tonttuja. Skannaa puhelimen kameralla: ensimmäinen löytäjä saa eniten, ja jokainen tonttu kertoo vihjeen jonkun nimimerkistä.</div>
        </div>

        <Link href="/peukut" className="rounded-3xl bg-white/15 p-5">
          <div className="text-2xl font-black">💛 Tonttupeukut</div>
          <div className="opacity-90">Anna nimetön kiitos tai kehu. Eniten peukkuja saanut palkitaan maanantaina.</div>
        </Link>

        <Link href="/tulokset" className="rounded-3xl bg-white/10 p-5">
          <div className="text-2xl font-black">🏆 Tulostaulu</div>
          <div className="opacity-85">Kärjessä: {rows.slice(0, 3).map((r) => r.name).join(", ") || "–"}</div>
        </Link>
      </div>
      <p className="mt-6 text-center text-sm opacity-60">Parhaat palkitaan maanantaina!</p>
    </Screen>
  );
}
