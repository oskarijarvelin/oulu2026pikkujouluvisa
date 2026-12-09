"use client";
import { BottomNav } from "@/components/games/bottom-nav";
// Reaaliaikainen tulostaulu. Toimii puhelimessa ja isolla näytöllä (leveä asettelu + QR-koodi).
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useBackend, useNow, useValue } from "@/lib/show/hooks";
import { buildRows, fmt, GAMES } from "@/lib/games/leaderboard";
import { SCORES_LOCK_AT } from "@/lib/games/logic";
import type { Player } from "@/lib/show/types";
import { Qr, Snow } from "@/components/show/ui";
import { EventBanner, feedText, useNames, type FeedItem } from "@/components/games/common";
import { cn } from "@/lib/utils";

const COLS = `3rem 1fr repeat(${GAMES.length}, 6rem) 7rem`;

export default function Tulokset() {
  const { db, error } = useBackend();
  const players = useValue<Record<string, Player>>(db, "players");
  const scores = useValue<Record<string, Record<string, number>>>(db, "scores");
  const kauppa = useValue<Record<string, number>>(db, "market/kauppa");
  const timeouts = useValue<Record<string, { until: number }>>(db, "market/timeouts");
  const feed = useValue<Record<string, FeedItem>>(db, "feed");
  const names = useNames(db);
  const now = useNow(db, 1000);
  const [wide, setWide] = useState(false);
  useEffect(() => {
    const mq = window.matchMedia("(min-width: 768px)");
    const on = () => setWide(mq.matches);
    on();
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);
  const [origin, setOrigin] = useState("");
  useEffect(() => setOrigin(window.location.origin), []);

  const rows = buildRows(players, scores, kauppa, names.nameOf).filter((r) => r.total > 0 || Object.keys(r.per).length > 0);
  const feedItems = Object.values(feed || {})
    .sort((a, b) => b.at - a.at)
    .slice(0, 8);
  const locked = now > SCORES_LOCK_AT;

  if (error) return <div className="show-bg min-h-screen p-8 text-white">Yhteysvirhe: {error}</div>;

  return (
    <div className="show-bg relative min-h-[100dvh] w-full text-white">
      <Snow count={30} />
      <div className="relative z-10 mx-auto flex max-w-[1600px] gap-8 px-4 pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-6 lg:px-10 lg:py-10">
        <div className="min-w-0 flex-1">
          <div className="mt-2 text-sm uppercase tracking-[0.3em] text-hilla">Oulu2026 · Pikkujouluvisa</div>
          <h1 className="mb-1 text-4xl font-black lg:text-6xl">Tulostaulu</h1>
          <p className="mb-6 opacity-70 lg:text-xl">
            {locked
              ? "Pisteet on lukittu. Palkinnot jaetaan maanantaina!"
              : `Päivittyy reaaliajassa · pisteet lukitaan ${new Date(SCORES_LOCK_AT).toLocaleString("fi-FI", {
                  weekday: "short",
                  day: "numeric",
                  month: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                })}`}
          </p>

          <EventBanner db={db} />
          <p className="mb-4 opacity-70 lg:text-lg">🤫 Nimimerkit ovat salaisia: vain top-10 ja paljastuneet näkyvät nimellä.</p>
          <div style={{ gridTemplateColumns: COLS }} className="mb-2 hidden gap-3 px-5 text-sm uppercase tracking-wider opacity-60 md:grid">
            <span>#</span>
            <span>Nimi</span>
            {GAMES.map((g) => (
              <span key={g.key} className="text-right">
                {g.short}
              </span>
            ))}
            <span className="text-right">Yhteensä</span>
          </div>
          {rows.length === 0 && <p className="rounded-2xl bg-white/10 p-6 text-xl">Ei vielä pisteitä. Peli alkaa pian!</p>}
          <div className="flex flex-col gap-2">
            <AnimatePresence>
              {rows.map((r, i) => (
                <motion.div
                  layout
                  key={r.uid}
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  transition={{ type: "spring", stiffness: 140, damping: 20 }}
                  style={wide ? { gridTemplateColumns: COLS } : undefined}
                  className={cn(
                    "grid grid-cols-[2.5rem_1fr_auto] items-center gap-3 rounded-2xl px-4 py-3 md:px-5",
                    r.rank === 1 ? "bg-hilla" : r.rank === 2 ? "bg-white/25" : r.rank === 3 ? "bg-kanerva/60" : "bg-white/10",
                    db && r.uid === db.uid && "ring-2 ring-jakala",
                    i < 3 ? "text-xl lg:text-3xl" : "text-lg lg:text-2xl"
                  )}
                >
                  <span className="font-black tabular-nums">{r.rank <= 3 ? ["🥇", "🥈", "🥉"][r.rank - 1] : r.rank}</span>
                  <span className="truncate font-semibold">
                    <span className={cn(!names.isKnown(r.uid) && "opacity-70")}>{r.name}</span>
                    {(timeouts?.[r.uid]?.until || 0) > now && <span className="ml-2" title="Saldovapaalla">🏖️</span>}
                  </span>
                  {GAMES.map((g) => (
                    <span key={g.key} className="hidden text-right tabular-nums opacity-80 md:block">
                      {r.per[g.key] !== undefined ? fmt(r.per[g.key]) : "–"}
                    </span>
                  ))}
                  <span className="text-right font-black tabular-nums">{fmt(r.total)}</span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>

        <aside className="hidden w-[340px] shrink-0 flex-col gap-6 lg:flex">
          {origin && (
            <div className="flex flex-col items-center gap-3 rounded-3xl bg-white/10 p-6">
              <Qr url={`${origin}/`} size={240} />
              <div className="text-center">
                <div className="opacity-70">Pelaa lisää ja nouse listalla</div>
                <div className="text-xl font-bold">{origin.replace(/^https?:\/\//, "")}</div>
              </div>
            </div>
          )}
          <div className="rounded-3xl bg-white/10 p-6">
            <div className="mb-3 text-sm uppercase tracking-widest opacity-60">Tapahtumat</div>
            <div className="flex flex-col gap-3">
              <AnimatePresence initial={false}>
                {feedItems.map((f) => (
                  <motion.div key={f.at + f.text} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} className="text-lg leading-snug">
                    <span className="mr-2 text-sm opacity-50">
                      {new Date(f.at).toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" })}
                    </span>
                    {feedText(f, names.nameOf)}
                  </motion.div>
                ))}
              </AnimatePresence>
              {feedItems.length === 0 && <div className="opacity-60">Ei vielä tapahtumia</div>}
            </div>
          </div>
        </aside>
      </div>
      {/* Puhelimella alanavigaatio; isolla näytöllä ei */}
      <div className="lg:hidden">
        <BottomNav />
      </div>
    </div>
  );
}
