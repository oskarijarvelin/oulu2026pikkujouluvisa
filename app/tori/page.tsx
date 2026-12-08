"use client";
// Tori: tökkäykset, pisteiden ja tökkäysten kauppa sekä vedot pelaajien välillä.
import { useMemo, useState } from "react";
import { JailScreen, JoinGate, Screen, fmtMs, useMyTimeout } from "@/components/games/common";
import { gameAction } from "@/lib/games/client";
import { useNow, useValue } from "@/lib/show/hooks";
import type { Backend } from "@/lib/show/backend";
import type { Player } from "@/lib/show/types";
import {
  BET_MAX,
  BET_MIN,
  KPS,
  KPS_EMOJI,
  MAX_OPEN_PER_PLAYER,
  TRADE_MAX_POINTS,
  TRADE_MAX_POKES,
  isImmune,
  pokesOf,
  timeoutOf,
  type Bet,
  type BetGame,
  type Bundle,
  type Kps,
  type Market,
  type Offer,
} from "@/lib/games/market";
import { fmt } from "@/lib/games/leaderboard";
import { cn } from "@/lib/utils";

type Tab = "tokkaa" | "kauppa" | "vedot";

export default function ToriPage() {
  return <JoinGate>{({ db }) => <Tori db={db} />}</JoinGate>;
}

function Tori({ db }: { db: Backend }) {
  const market = useValue<Market>(db, "market");
  const players = useValue<Record<string, Player>>(db, "players");
  const myScores = useValue<Record<string, number>>(db, `scores/${db.uid}`);
  const paused = useValue<boolean>(db, "marketConfig/pokesPaused");
  const now = useNow(db, 1000);
  const jail = useMyTimeout(db);
  const [tab, setTab] = useState<Tab>("tokkaa");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const gameTotal = Object.values(myScores || {}).reduce((s, v) => s + (typeof v === "number" ? v : 0), 0);
  const balance = gameTotal + (market?.kauppa?.[db.uid] || 0);
  const myPokes = pokesOf(market, db.uid);
  const nameOf = (uid?: string | null) => (uid ? players?.[uid]?.name || "?" : "Kuka tahansa");
  const others = useMemo(
    () =>
      Object.entries(players || {})
        .filter(([uid]) => uid !== db.uid)
        .sort((a, b) => a[1].name.localeCompare(b[1].name, "fi")),
    [players, db.uid]
  );

  const act = async (a: Parameters<typeof gameAction>[1], okText: string | ((r: any) => string)) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await gameAction(db, a);
      setMsg({ ok: true, text: typeof okText === "function" ? okText(r) : okText });
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    }
    setBusy(false);
  };

  return (
    <Screen back>
      <h1 className="text-4xl font-black">🛒 Tori</h1>
      <div className="mb-4 mt-2 flex gap-3 text-sm">
        <span className="rounded-full bg-white/10 px-3 py-1">
          Saldo <b className="tabular-nums">{fmt(balance)} p</b>
        </span>
        <span className="rounded-full bg-white/10 px-3 py-1">
          Tökkäykset <b>{"🫵".repeat(myPokes) || "0"}</b>
        </span>
      </div>

      {jail ? (
        <JailScreen remaining={jail.remaining} by={jail.by} />
      ) : (
        <>
          <div className="mb-4 grid grid-cols-3 gap-1 rounded-2xl bg-white/10 p-1">
            {(
              [
                ["tokkaa", "🫵 Tökkää"],
                ["kauppa", "🤝 Kauppa"],
                ["vedot", "🎲 Vedot"],
              ] as [Tab, string][]
            ).map(([k, label]) => (
              <button
                key={k}
                onClick={() => {
                  setTab(k);
                  setMsg(null);
                }}
                className={cn("rounded-xl py-2 font-bold", tab === k ? "bg-hilla" : "opacity-70")}
              >
                {label}
              </button>
            ))}
          </div>

          {msg && <p className={cn("mb-3 rounded-xl p-3", msg.ok ? "bg-metsa" : "bg-puolukka/80")}>{msg.text}</p>}

          {tab === "tokkaa" && (
            <PokeTab
              market={market}
              others={others}
              myPokes={myPokes}
              paused={!!paused}
              now={now}
              busy={busy}
              onPoke={(uid, name) => {
                if (confirm(`Tökätäänkö ${name} jäähylle 15 minuutiksi?`)) act({ action: "poke", target: uid }, `${name} on nyt jäähyllä 🥶`);
              }}
            />
          )}
          {tab === "kauppa" && <TradeTab db={db} market={market} others={others} nameOf={nameOf} busy={busy} act={act} />}
          {tab === "vedot" && <BetTab db={db} market={market} others={others} nameOf={nameOf} busy={busy} act={act} balance={balance} />}
        </>
      )}
    </Screen>
  );
}

function PokeTab({
  market,
  others,
  myPokes,
  paused,
  now,
  busy,
  onPoke,
}: {
  market: Market | null | undefined;
  others: [string, Player][];
  myPokes: number;
  paused: boolean;
  now: number;
  busy: boolean;
  onPoke: (uid: string, name: string) => void;
}) {
  const [q, setQ] = useState("");
  const list = others.filter(([, p]) => p.name.toLowerCase().includes(q.toLowerCase()));
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm opacity-80">
        Tökkäys lähettää pelaajan 15 minuutin jäähylle: hän ei voi vastata show-peliin, pelata eikä käydä kauppaa. Jäähyn jälkeen hän on 15 min suojassa.
        Tökkäyksiä voi myös myydä ja vaihtaa Kauppa-välilehdellä.
      </p>
      {paused && <p className="rounded-xl bg-puolukka/60 p-3">Juontaja on tauottanut tökkäykset hetkeksi.</p>}
      <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Hae pelaajaa…" className="rounded-xl px-4 py-3 text-lg text-yotaivas" />
      <div className="flex flex-col gap-2">
        {list.map(([uid, p]) => {
          const t = timeoutOf(market, uid, now);
          const immune = isImmune(market, uid, now);
          return (
            <div key={uid} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3">
              <span className="flex-1 truncate font-semibold">{p.name}</span>
              {t && <span className="text-sm text-sky-200">🥶 {fmtMs(t.until - now)}</span>}
              {immune && <span className="text-sm text-green-200">🛡️ {fmtMs(market!.timeouts![uid].immuneUntil - now)}</span>}
              <button
                disabled={busy || paused || myPokes < 1 || !!t || immune}
                onClick={() => onPoke(uid, p.name)}
                className="rounded-xl bg-puolukka px-4 py-2 font-bold disabled:opacity-30"
              >
                Tökkää
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BundleInput({ label, value, onChange }: { label: string; value: Bundle; onChange: (b: Bundle) => void }) {
  return (
    <div className="rounded-2xl bg-white/5 p-3">
      <div className="mb-2 text-sm opacity-70">{label}</div>
      <div className="flex items-center gap-2">
        <input
          inputMode="numeric"
          value={value.points || ""}
          onChange={(e) => onChange({ ...value, points: Math.min(TRADE_MAX_POINTS, Number(e.target.value.replace(/\D/g, "")) || 0) })}
          placeholder="0"
          className="w-0 flex-1 rounded-xl px-3 py-2 text-lg text-yotaivas"
          aria-label={`${label}: pisteet`}
        />
        <span className="text-sm">p +</span>
        <button type="button" onClick={() => onChange({ ...value, pokes: Math.max(0, value.pokes - 1) })} className="h-10 w-10 rounded-xl bg-white/10 text-xl">
          −
        </button>
        <span className="w-10 text-center">🫵{value.pokes}</span>
        <button
          type="button"
          onClick={() => onChange({ ...value, pokes: Math.min(TRADE_MAX_POKES, value.pokes + 1) })}
          className="h-10 w-10 rounded-xl bg-white/10 text-xl"
        >
          +
        </button>
      </div>
    </div>
  );
}

function bundleLabel(b: Bundle) {
  const parts = [];
  if (b.points) parts.push(`${fmt(b.points)} p`);
  if (b.pokes) parts.push(`🫵×${b.pokes}`);
  return parts.join(" + ");
}

type Act = (a: Parameters<typeof gameAction>[1], ok: string | ((r: any) => string)) => Promise<void>;

function PlayerSelect({ value, onChange, others }: { value: string; onChange: (v: string) => void; others: [string, Player][] }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="rounded-xl px-3 py-3 text-lg text-yotaivas">
      <option value="">Kuka tahansa</option>
      {others.map(([uid, p]) => (
        <option key={uid} value={uid}>
          {p.name}
        </option>
      ))}
    </select>
  );
}

function TradeTab({
  db,
  market,
  others,
  nameOf,
  busy,
  act,
}: {
  db: Backend;
  market: Market | null | undefined;
  others: [string, Player][];
  nameOf: (uid?: string | null) => string;
  busy: boolean;
  act: Act;
}) {
  const [to, setTo] = useState("");
  const [give, setGive] = useState<Bundle>({ points: 0, pokes: 1 });
  const [want, setWant] = useState<Bundle>({ points: 200, pokes: 0 });
  const offers = Object.values(market?.offers || {}).filter((o) => o.status === "open").sort((a, b) => b.createdAt - a.createdAt);
  const forMe = offers.filter((o) => o.from !== db.uid && (o.to === db.uid || !o.to));
  const mine = offers.filter((o) => o.from === db.uid);

  const card = (o: Offer, own: boolean) => (
    <div key={o.id} className="rounded-2xl bg-white/10 p-4">
      <div className="mb-1 text-sm opacity-70">
        {own ? `Sinä → ${nameOf(o.to)}` : `${nameOf(o.from)} → ${o.to ? "sinulle" : "kaikille"}`}
      </div>
      <div className="text-lg">
        {own ? "Annat" : "Saat"} <b>{bundleLabel(o.give)}</b>
      </div>
      <div className="mb-3 text-lg">
        {own ? "Pyydät" : "Maksat"} <b>{bundleLabel(o.want)}</b>
      </div>
      {own ? (
        <button disabled={busy} onClick={() => act({ action: "offerClose", id: o.id }, "Tarjous peruttu")} className="rounded-xl bg-white/10 px-4 py-2">
          Peru
        </button>
      ) : (
        <div className="flex gap-2">
          <button disabled={busy} onClick={() => act({ action: "offerAccept", id: o.id }, "Kaupat tehty! 🤝")} className="flex-1 rounded-xl bg-metsa py-2 font-bold">
            Hyväksy
          </button>
          {o.to === db.uid && (
            <button disabled={busy} onClick={() => act({ action: "offerClose", id: o.id }, "Tarjous hylätty")} className="rounded-xl bg-white/10 px-4 py-2">
              Hylkää
            </button>
          )}
        </div>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      {forMe.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">Tarjoukset sinulle</h2>
          {forMe.map((o) => card(o, false))}
        </section>
      )}
      <form
        className="flex flex-col gap-2 rounded-3xl bg-white/5 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          act({ action: "offer", to: to || null, give, want }, "Tarjous julkaistu torille");
        }}
      >
        <h2 className="font-bold">Uusi tarjous</h2>
        <PlayerSelect value={to} onChange={setTo} others={others} />
        <BundleInput label="Annan" value={give} onChange={setGive} />
        <BundleInput label="Pyydän vastineeksi" value={want} onChange={setWant} />
        <button disabled={busy} className="rounded-2xl bg-hilla py-3 text-lg font-bold disabled:opacity-40">
          Julkaise tarjous
        </button>
        <p className="text-xs opacity-60">
          Kummallakin puolella oltava jotain (ei lahjoituksia). Enintään {TRADE_MAX_POINTS} p ja {TRADE_MAX_POKES} tökkäystä per puoli,
          {" "}{MAX_OPEN_PER_PLAYER} avointa tarjousta/vetoa kerrallaan.
        </p>
      </form>
      {mine.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">Omat avoimet tarjoukset</h2>
          {mine.map((o) => card(o, true))}
        </section>
      )}
    </div>
  );
}

function BetTab({
  db,
  market,
  others,
  nameOf,
  busy,
  act,
  balance,
}: {
  db: Backend;
  market: Market | null | undefined;
  others: [string, Player][];
  nameOf: (uid?: string | null) => string;
  busy: boolean;
  act: Act;
  balance: number;
}) {
  const [to, setTo] = useState("");
  const [stake, setStake] = useState(100);
  const [game, setGame] = useState<BetGame>("kolikko");
  const [choice, setChoice] = useState<Kps>("kivi");
  const [acceptChoice, setAcceptChoice] = useState<Record<string, Kps>>({});
  const bets = Object.values(market?.bets || {}).sort((a, b) => b.createdAt - a.createdAt);
  const open = bets.filter((b) => b.status === "open");
  const forMe = open.filter((b) => b.from !== db.uid && (b.to === db.uid || !b.to));
  const mine = open.filter((b) => b.from === db.uid);
  const results = bets.filter((b) => b.status === "done" && (b.from === db.uid || b.acceptedBy === db.uid)).slice(0, 5);
  const maxStake = Math.max(BET_MIN, Math.min(BET_MAX, Math.floor(balance / 50) * 50));

  const resultText = (b: Bet) => {
    const opp = b.from === db.uid ? b.acceptedBy : b.from;
    const how =
      b.game === "kolikko"
        ? `🪙 ${b.coin}`
        : `${KPS_EMOJI[b.choices?.[db.uid] as Kps] || "?"} vs ${KPS_EMOJI[b.choices?.[opp || ""] as Kps] || "?"}`;
    if (!b.winner) return `Tasapeli vs ${nameOf(opp)} (${how})`;
    return b.winner === db.uid ? `Voitit ${b.stake} p vs ${nameOf(opp)} (${how})` : `Hävisit ${b.stake} p vs ${nameOf(opp)} (${how})`;
  };

  return (
    <div className="flex flex-col gap-4">
      {forMe.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">Haasteet sinulle</h2>
          {forMe.map((b) => (
            <div key={b.id} className="rounded-2xl bg-white/10 p-4">
              <div className="mb-2">
                <b>{nameOf(b.from)}</b> haastaa {b.to ? "sinut" : "kenet tahansa"}: <b>{b.game === "kolikko" ? "🪙 kolikonheitto" : "✊✌️✋ kivi-sakset-paperi"}</b>,
                panos <b>{b.stake} p</b>
              </div>
              {b.game === "kps" && (
                <div className="mb-2 flex gap-2">
                  {KPS.map((k) => (
                    <button
                      key={k}
                      onClick={() => setAcceptChoice((c) => ({ ...c, [b.id]: k }))}
                      className={cn("flex-1 rounded-xl py-2 text-2xl", acceptChoice[b.id] === k ? "bg-hilla" : "bg-white/10")}
                      aria-label={k}
                    >
                      {KPS_EMOJI[k]}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex gap-2">
                <button
                  disabled={busy || (b.game === "kps" && !acceptChoice[b.id])}
                  onClick={() =>
                    act({ action: "betAccept", id: b.id, choice: acceptChoice[b.id] }, (r) =>
                      r.winner === db.uid ? `Voitit ${b.stake} p! 🎉` : r.winner ? `Hävisit ${b.stake} p 😬` : "Tasapeli, kukaan ei maksa"
                    )
                  }
                  className="flex-1 rounded-xl bg-metsa py-2 font-bold disabled:opacity-40"
                >
                  Ota haaste vastaan
                </button>
                {b.to === db.uid && (
                  <button disabled={busy} onClick={() => act({ action: "betCancel", id: b.id }, "Haaste hylätty")} className="rounded-xl bg-white/10 px-4 py-2">
                    Hylkää
                  </button>
                )}
              </div>
            </div>
          ))}
        </section>
      )}

      <form
        className="flex flex-col gap-3 rounded-3xl bg-white/5 p-4"
        onSubmit={(e) => {
          e.preventDefault();
          act({ action: "bet", to: to || null, stake, game, choice: game === "kps" ? choice : undefined }, "Haaste julkaistu torille");
        }}
      >
        <h2 className="font-bold">Uusi veto</h2>
        <PlayerSelect value={to} onChange={setTo} others={others} />
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              ["kolikko", "🪙 Kolikko"],
              ["kps", "✊ Kivi-sakset-paperi"],
            ] as [BetGame, string][]
          ).map(([g, label]) => (
            <button type="button" key={g} onClick={() => setGame(g)} className={cn("rounded-xl py-2 font-semibold", game === g ? "bg-hilla" : "bg-white/10")}>
              {label}
            </button>
          ))}
        </div>
        {game === "kps" && (
          <div className="flex gap-2">
            {KPS.map((k) => (
              <button type="button" key={k} onClick={() => setChoice(k)} className={cn("flex-1 rounded-xl py-2 text-2xl", choice === k ? "bg-hilla" : "bg-white/10")} aria-label={k}>
                {KPS_EMOJI[k]}
              </button>
            ))}
          </div>
        )}
        <label className="text-sm opacity-80">
          Panos: <b className="text-lg">{stake} p</b>
        </label>
        <input
          type="range"
          min={BET_MIN}
          max={maxStake}
          step={50}
          value={Math.min(stake, maxStake)}
          onChange={(e) => setStake(Number(e.target.value))}
          className="accent-hilla"
        />
        <button disabled={busy || balance < BET_MIN} className="rounded-2xl bg-hilla py-3 text-lg font-bold disabled:opacity-40">
          Haasta
        </button>
        <p className="text-xs opacity-60">
          Panos {BET_MIN}–{BET_MAX} p. Voittaja vie häviäjän panoksen. Kolikossa haastaja on kruuna. Kivi-sakset-paperissa valintasi pysyy piilossa.
        </p>
      </form>

      {mine.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">Omat avoimet haasteet</h2>
          {mine.map((b) => (
            <div key={b.id} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3">
              <span className="flex-1">
                {b.game === "kolikko" ? "🪙" : "✊"} {b.stake} p → {nameOf(b.to)}
              </span>
              <button disabled={busy} onClick={() => act({ action: "betCancel", id: b.id }, "Haaste peruttu")} className="rounded-xl bg-white/10 px-3 py-1">
                Peru
              </button>
            </div>
          ))}
        </section>
      )}
      {results.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">Viimeisimmät vetosi</h2>
          {results.map((b) => (
            <div key={b.id} className={cn("rounded-2xl px-4 py-3", b.winner === db.uid ? "bg-metsa" : b.winner ? "bg-puolukka/50" : "bg-white/10")}>
              {resultText(b)}
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
