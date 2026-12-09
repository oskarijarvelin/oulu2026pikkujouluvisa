"use client";
import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import type { Backend } from "@/lib/show/backend";
import { useNow, useValue } from "@/lib/show/hooks";
import { COLORS, SHAPES } from "@/lib/show/types";
import { gameAction } from "@/lib/games/client";
import { HAASTE_COUNTED, HAASTE_MAX_PLAYERS, HAASTE_SCORED_GAMES, WIN_BONUS, type RoomPublic } from "@/lib/games/logic";
import { cn } from "@/lib/utils";
import { PageTitle } from "@/components/brand/icons";
import { JailScreen, Spinner, useMyTimeout } from "./common";

export function QuizRoom({ db, code, onNew }: { db: Backend; code: string; onNew?: () => void }) {
  const room = useValue<RoomPublic>(db, `rooms/${code}`);
  const now = useNow(db, 150);
  const [error, setError] = useState<string | null>(null);
  const [picked, setPicked] = useState<{ i: number; c: number } | null>(null);
  const jail = useMyTimeout(db);
  const myDuels = useValue<Record<string, number>>(db, `history/${db.uid}/haaste`);
  const duelsPlayed = myDuels ? Object.keys(myDuels).length : 0;

  const act = async (a: Parameters<typeof gameAction>[1]) => {
    setError(null);
    try {
      return await gameAction(db, a);
    } catch (e: any) {
      setError(e.message);
    }
  };

  // Siirrä peliä eteenpäin, kun vaiheen aika on kulunut (uusi yritys 2 s välein)
  const lastTick = useRef<number>(0);
  useEffect(() => {
    if (!room || room.status !== "running") return;
    if (now >= room.phaseEnd + 250 && Date.now() - lastTick.current > 2000) {
      lastTick.current = Date.now();
      gameAction(db, { action: "tick", code }).catch(() => {});
    }
  }, [now, room, db, code]);

  if (room === undefined) return <Spinner />;
  if (room === null)
    return (
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <div className="text-2xl font-bold">Huonetta {code} ei löydy</div>
        <Link href="/" className="text-jakala underline">
          Etusivulle
        </Link>
      </div>
    );

  const me = room.players?.[db.uid];
  const players = Object.entries(room.players || {});
  const remaining = Math.max(0, room.phaseEnd - now);

  // ---------- Aula ----------
  if (room.status === "lobby") {
    const isCreator = room.creator === db.uid;
    const share = typeof window !== "undefined" ? `${window.location.origin}/haaste?koodi=${code}` : "";
    return (
      <div className="flex flex-1 flex-col gap-5">
        <PageTitle icon="haaste">Kaksintaistelu</PageTitle>
        <div className="rounded-3xl bg-white/10 p-5 text-center">
          <div className="text-sm uppercase tracking-widest opacity-70">Huoneen koodi</div>
          <div className="text-7xl font-black tracking-[0.2em] text-hilla tabular-nums">{code}</div>
          <div className="mt-1 text-sm opacity-70">Kaverit liittyvät etusivulta tällä koodilla</div>
          {typeof navigator !== "undefined" && "share" in navigator && (
            <button
              onClick={() => navigator.share({ title: "Kaksintaistelu", text: `Haasta minut! Koodi ${code}`, url: share }).catch(() => {})}
              className="mt-3 text-sm text-jakala underline"
            >
              Jaa linkki
            </button>
          )}
        </div>
        <div>
          <div className="mb-2 text-sm opacity-70">
            Pelaajat {players.length}/{HAASTE_MAX_PLAYERS}
          </div>
          <div className="flex flex-col gap-2">
            {players.map(([uid, p], i) => (
              <motion.div
                key={uid}
                initial={{ scale: 0.8, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                className="flex items-center gap-3 rounded-2xl px-4 py-3 text-xl font-semibold"
                style={{ background: COLORS[i % 4] }}
              >
                {p.name}
                {uid === room.creator && <span className="ml-auto text-sm opacity-80">luoja</span>}
              </motion.div>
            ))}
          </div>
        </div>
        <div className="text-sm opacity-70">
          {room.qCount} kysymystä, nopeus palkitaan. Voittaja saa +{WIN_BONUS} bonuksen, jos jokainen pelaaja sai pisteitä. Tulostauluun lasketaan {HAASTE_COUNTED} parasta {HAASTE_SCORED_GAMES} ensimmäisestä kaksintaistelustasi.
        </div>
        {room.mode === "haaste" && (
          <div className={cn("rounded-2xl px-4 py-3 text-sm", duelsPlayed >= HAASTE_SCORED_GAMES ? "bg-jakala/90 font-semibold text-yotaivas" : "bg-white/10")}>
            {duelsPlayed >= HAASTE_SCORED_GAMES
              ? `Olet pelannut jo ${HAASTE_SCORED_GAMES} kaksintaistelua, joten tämä on harjoituspeli: pisteet eivät muuta tulostaulua. Vastustajillesi peli voi silti laskea.`
              : `Pisteitä tuottavia kaksintaisteluja jäljellä: ${HAASTE_SCORED_GAMES - duelsPlayed}/${HAASTE_SCORED_GAMES}`}
          </div>
        )}
        {error && <p className="rounded-xl bg-puolukka/80 p-3">{error}</p>}
        <div className="mt-auto flex flex-col gap-3">
          {isCreator ? (
            <button
              onClick={() => act({ action: "start", code })}
              disabled={players.length < 2}
              className="rounded-2xl bg-hilla py-5 text-2xl font-bold disabled:opacity-40"
            >
              {players.length < 2 ? "Odotetaan vastustajaa…" : "Aloita!"}
            </button>
          ) : (
            <div className="rounded-2xl bg-white/10 py-5 text-center text-xl">Odotetaan, että {room.players[room.creator]?.name} aloittaa…</div>
          )}
          <button
            onClick={async () => {
              await act({ action: "leave", code });
              onNew?.();
            }}
            className="text-sm opacity-70 underline"
          >
            Poistu
          </button>
        </div>
      </div>
    );
  }

  // ---------- Tulokset ----------
  if (room.status === "finished" && room.results) {
    const mine = room.results.find((r) => r.uid === db.uid);
    const won = mine && mine.bonus > 0;
    return (
      <div className="flex flex-1 flex-col gap-5">
        <div className="pt-6 text-center">
          <motion.div initial={{ scale: 0.3 }} animate={{ scale: 1 }} transition={{ type: "spring", stiffness: 180, damping: 10 }} className="text-7xl">
            {room.mode === "soolo" ? "🎄" : won ? "🏆" : "🎅"}
          </motion.div>
          <h1 className="mt-2 text-4xl font-black">
            {room.mode === "soolo" ? `${mine?.total ?? 0} pistettä` : won ? "Voitit!" : "Hyvä yritys!"}
          </h1>
          {room.mode === "soolo" && <p className="mt-2 opacity-75">Pisteet on lisätty tulostauluun.</p>}
          {room.mode === "haaste" && mine?.practice && (
            <p className="mt-2 opacity-75">Harjoituspeli: {HAASTE_SCORED_GAMES} kaksintaistelun kiintiösi on täynnä, joten tulostaulu ei muuttunut.</p>
          )}
        </div>
        {room.mode === "haaste" && (
          <div className="flex flex-col gap-2">
            {room.results.map((r, i) => (
              <div key={r.uid} className={cn("flex items-center gap-3 rounded-2xl px-4 py-3 text-xl", i === 0 ? "bg-hilla" : "bg-white/10", r.uid === db.uid && "ring-2 ring-jakala")}>
                <span className="w-6 font-bold">{i + 1}.</span>
                <span className="flex-1 font-semibold">{r.name}</span>
                {r.bonus > 0 && <span className="text-sm">+{r.bonus} bonus</span>}
                <span className="font-bold tabular-nums">{r.total}</span>
              </div>
            ))}
          </div>
        )}
        <div className="mt-auto flex flex-col gap-3">
          {room.mode === "haaste" && onNew && (
            <button onClick={onNew} className="rounded-2xl bg-hilla py-4 text-xl font-bold">
              Uusi kaksintaistelu
            </button>
          )}
          <Link href="/tulokset" className="rounded-2xl bg-white/10 py-4 text-center text-xl font-semibold">
            Tulostaulu
          </Link>
          <Link href="/" className="py-2 text-center text-jakala underline">
            Etusivulle
          </Link>
        </div>
      </div>
    );
  }

  if (!me) return <div className="flex flex-1 items-center justify-center text-xl">Peli on jo käynnissä ilman sinua.</div>;

  if (jail)
    return (
      <div className="flex flex-1 flex-col">
        <JailScreen remaining={jail.remaining} by={jail.by} />
        <p className="pb-4 text-center text-sm opacity-70">Peli jatkuu ilman sinua. Saat pisteet vain vastaamistasi kysymyksistä.</p>
      </div>
    );

  // ---------- Käynnissä ----------
  const header = (
    <div className="mb-3 flex items-center justify-between text-sm">
      <span className="opacity-80">
        {room.mode === "soolo" ? "Soolovisa" : "Kaksintaistelu"} · {Math.min(room.i + 1, room.qCount)}/{room.qCount}
      </span>
      <span className="font-bold tabular-nums text-hilla">{me.score} p</span>
    </div>
  );

  if (room.phase === "countdown") {
    return (
      <div className="flex flex-1 flex-col">
        {header}
        <div className="flex flex-1 flex-col items-center justify-center">
          <div className="mb-4 text-xl opacity-75">Valmiina?</div>
          <AnimatePresence mode="popLayout">
            <motion.div
              key={Math.ceil(remaining / 1000)}
              initial={{ scale: 2, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.5, opacity: 0 }}
              className="text-9xl font-black text-hilla"
            >
              {Math.max(1, Math.ceil(remaining / 1000))}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    );
  }

  const q = room.question;
  if (!q) return <Spinner />;
  const myPick = picked && picked.i === room.i ? picked.c : null;
  const answered = !!room.answered?.[db.uid] || myPick !== null;
  const reveal = room.phase === "reveal" ? room.reveal : null;
  const frac = room.phase === "question" ? remaining / (room.phaseEnd - room.phaseStart || 1) : 0;

  return (
    <div className="flex flex-1 flex-col">
      {header}
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-white/10">
        <div
          className={cn("h-full rounded-full transition-[width] duration-150 ease-linear", frac < 0.3 ? "bg-puolukka" : "bg-hilla")}
          style={{ width: `${frac * 100}%` }}
        />
      </div>
      <p className="mb-5 text-2xl font-bold leading-snug">{q.text}</p>
      <div className="grid flex-1 grid-cols-1 content-start gap-3">
        {q.options.map((o, i) => {
          const isAnswer = reveal && reveal.answer === i;
          const mine = myPick === i;
          return (
            <button
              key={i}
              disabled={answered || !!reveal}
              onClick={() => {
                setPicked({ i: room.i, c: i });
                navigator.vibrate?.(30);
                act({ action: "answer", code, i: room.i, choice: i });
              }}
              className={cn(
                "flex min-h-[64px] items-center gap-4 rounded-2xl px-5 py-3 text-left text-lg font-bold transition",
                reveal && !isAnswer && "opacity-30",
                !reveal && answered && !mine && "opacity-40",
                mine && "ring-4 ring-white"
              )}
              style={{ background: COLORS[i % COLORS.length] }}
            >
              <span className="text-2xl">{SHAPES[i % SHAPES.length]}</span>
              <span className="flex-1">{o}</span>
              {reveal && <span className="tabular-nums opacity-80">{reveal.counts?.[i] || 0}</span>}
              {isAnswer && <span>✅</span>}
            </button>
          );
        })}
      </div>
      {error && <p className="mt-3 rounded-xl bg-puolukka/80 p-3">{error}</p>}
      <div className="mt-4 min-h-[88px]">
        {reveal ? (
          <div className="flex flex-col gap-2">
            <div className={cn("rounded-2xl py-2 text-center text-2xl font-black", me.last?.correct ? "bg-metsa" : "bg-puolukka")}>
              {me.last?.correct ? `Oikein! +${me.last.points}` : "Ei pisteitä"}
            </div>
            {room.mode === "haaste" && (
              <div className="flex flex-wrap justify-center gap-2 text-sm">
                {players
                  .sort((a, b) => b[1].score - a[1].score)
                  .map(([uid, p]) => (
                    <span key={uid} className={cn("rounded-full px-3 py-1", uid === db.uid ? "bg-white text-yotaivas" : "bg-white/10")}>
                      {p.name} {p.score}
                    </span>
                  ))}
              </div>
            )}
          </div>
        ) : answered ? (
          <div className="text-center text-lg opacity-80">
            Vastaus lukittu.{" "}
            {room.mode === "haaste" &&
              `Odotetaan ${players.filter(([uid]) => !room.answered?.[uid]).map(([, p]) => p.name).join(", ") || "…"}`}
          </div>
        ) : (
          <div className="text-center tabular-nums opacity-70">{Math.ceil(remaining / 1000)} s</div>
        )}
      </div>
    </div>
  );
}
