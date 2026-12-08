"use client";
// Juontajan torin ohjaus ja palkintolista (/juonto).
import Link from "next/link";
import { useState } from "react";
import type { Backend } from "@/lib/show/backend";
import { useValue } from "@/lib/show/hooks";
import { gameAction } from "@/lib/games/client";
import { EVENT_MS, type HostEvent, type Market } from "@/lib/games/market";
import { buildRows, fmt } from "@/lib/games/leaderboard";
import { feedEntry, type Profile } from "@/lib/games/names";
import type { Player } from "@/lib/show/types";
import { useHostEvent } from "./common";
import { cn } from "@/lib/utils";

export function HostPanel({ db }: { db: Backend }) {
  const profiles = useValue<Record<string, Profile>>(db, "profiles");
  const players = useValue<Record<string, Player>>(db, "players");
  const scores = useValue<Record<string, Record<string, number>>>(db, "scores");
  const market = useValue<Market>(db, "market");
  const kudos = useValue<Record<string, Record<string, unknown>>>(db, "kudos");
  const pokesPaused = useValue<boolean>(db, "marketConfig/pokesPaused");
  const ev = useHostEvent(db);
  const [title, setTitle] = useState("Kuka johtaa tulostaulua klo 23.00?");
  const [winner, setWinner] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  const realOf = (uid?: string | null) => (uid ? profiles?.[uid]?.realName || "?" : "–");
  const nickOf = (uid: string) => profiles?.[uid]?.nick || "?";
  const rows = buildRows(players, scores, market?.kauppa, nickOf);

  const act = async (a: Parameters<typeof gameAction>[1], ok: string) => {
    setMsg(null);
    try {
      await gameAction(db, a);
      setMsg(ok);
    } catch (e: any) {
      setMsg("⚠️ " + e.message);
    }
  };

  const startEvent = async (type: HostEvent["type"]) => {
    const now = db.now();
    const e: HostEvent = { type, until: now + EVENT_MS, startedAt: now };
    await db.update({
      "marketConfig/event": e,
      [`feed/${now}-event`]: feedEntry(now, type === "tupla" ? "⚡ TUPLAPISTEET 10 minuutiksi! Pelaa nyt!" : "🕊️ Joulurauha 10 minuutiksi: ei tökkäyksiä eikä vetoja"),
    });
  };

  const pools = Object.values(market?.pools || {}).sort((a, b) => b.createdAt - a.createdAt);
  const kudosRows = Object.entries(kudos || {})
    .map(([uid, k]) => ({ uid, n: Object.keys(k || {}).length }))
    .sort((a, b) => b.n - a.n)
    .slice(0, 5);

  return (
    <div className="flex flex-col gap-4">
      <div className="rounded-2xl bg-white/5 p-3">
        <div className="mb-2 text-xs uppercase tracking-widest opacity-60">Tori ja tapahtumat</div>
        {msg && <p className="mb-2 rounded-lg bg-white/10 p-2 text-sm">{msg}</p>}
        <div className="grid grid-cols-2 gap-2">
          <button
            onClick={() => db.set("marketConfig/pokesPaused", !pokesPaused)}
            className={cn("col-span-2 rounded-xl py-3 font-semibold", pokesPaused ? "bg-puolukka" : "bg-white/10")}
          >
            {pokesPaused ? "🫵 Tökkäykset TAUOLLA, salli" : "🫵 Tökkäykset sallittu, tauota"}
          </button>
          <button disabled={!!ev} onClick={() => startEvent("tupla")} className="rounded-xl bg-jakala py-3 font-bold text-yotaivas disabled:opacity-40">
            ⚡ Tuplapisteet 10 min
          </button>
          <button disabled={!!ev} onClick={() => startEvent("rauha")} className="rounded-xl bg-sky-700 py-3 font-bold disabled:opacity-40">
            🕊️ Joulurauha 10 min
          </button>
          <button
            onClick={() => confirm("Annetaanko kaikille yksi tökkäys lisää?") && act({ action: "gift" }, "Lahjasade jaettu 🎁")}
            className="rounded-xl bg-puolukka py-3 font-bold"
          >
            🎁 Lahjasade +1 🫵
          </button>
          {ev ? (
            <button onClick={() => db.set("marketConfig/event", null)} className="rounded-xl bg-white/10 py-3 text-sm">
              Lopeta tapahtuma
            </button>
          ) : (
            <Link href="/juonto/tontut" className="rounded-xl bg-white/10 py-3 text-center font-semibold">
              🧝 QR-tontut
            </Link>
          )}
        </div>
      </div>

      <div className="rounded-2xl bg-white/5 p-3">
        <div className="mb-2 text-xs uppercase tracking-widest opacity-60">🔮 Tulosvedot</div>
        <form
          className="mb-3 flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            act({ action: "poolCreate", title }, "Tulosveto avattu");
          }}
        >
          <input value={title} onChange={(e) => setTitle(e.target.value)} className="w-0 flex-1 rounded-lg px-3 py-2 text-yotaivas" />
          <button className="rounded-lg bg-hilla px-3 font-bold">Avaa</button>
        </form>
        {pools.map((p) => {
          const bets = market?.poolBets?.[p.id] || {};
          const pot = Object.values(bets).reduce((s, b) => s + b.stake, 0);
          return (
            <div key={p.id} className="mb-2 rounded-xl bg-white/10 p-3 text-sm">
              <div className="font-bold">{p.title}</div>
              <div className="opacity-70">
                {p.status} · potti {pot} p · {Object.keys(bets).length} veikkausta
                {p.status === "resolved" && ` · oikein: ${realOf(p.winner)}`}
              </div>
              {p.status !== "resolved" && (
                <div className="mt-2 flex flex-wrap gap-2">
                  {p.status === "open" && (
                    <button onClick={() => act({ action: "poolClose", id: p.id }, "Veikkaus suljettu")} className="rounded-lg bg-white/15 px-3 py-1">
                      Sulje veikkaus
                    </button>
                  )}
                  <select
                    value={winner[p.id] ?? rows[0]?.uid ?? ""}
                    onChange={(e) => setWinner((w) => ({ ...w, [p.id]: e.target.value }))}
                    className="rounded-lg px-2 py-1 text-yotaivas"
                  >
                    {rows.map((r) => (
                      <option key={r.uid} value={r.uid}>
                        {r.rank}. {realOf(r.uid)} ({r.name})
                      </option>
                    ))}
                  </select>
                  <button
                    onClick={() => {
                      const w = winner[p.id] ?? rows[0]?.uid;
                      if (w && confirm(`Ratkaistaanko: ${realOf(w)}?`)) act({ action: "poolResolve", id: p.id, winner: w }, "Tulosveto ratkaistu");
                    }}
                    className="rounded-lg bg-metsa px-3 py-1 font-bold"
                  >
                    Ratkaise
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div className="rounded-2xl bg-white/5 p-3">
        <div className="mb-2 text-xs uppercase tracking-widest opacity-60">🏆 Palkintolista (oikeat nimet)</div>
        {rows.slice(0, 10).map((r) => (
          <div key={r.uid} className="flex justify-between gap-2 py-0.5 text-sm">
            <span className="truncate">
              {r.rank}. {realOf(r.uid)} <span className="opacity-60">({r.name})</span>
            </span>
            <span className="tabular-nums">{fmt(r.total)}</span>
          </div>
        ))}
        {kudosRows.length > 0 && (
          <>
            <div className="mb-1 mt-3 text-xs uppercase tracking-widest opacity-60">💛 Lämpimin tonttu</div>
            {kudosRows.map((k) => (
              <div key={k.uid} className="flex justify-between py-0.5 text-sm">
                <span>{realOf(k.uid)}</span>
                <span>{k.n} 💛</span>
              </div>
            ))}
          </>
        )}
      </div>
    </div>
  );
}
