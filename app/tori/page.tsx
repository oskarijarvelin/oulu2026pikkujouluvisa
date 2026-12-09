"use client";
// Tori: tökkäykset, pisteiden ja tökkäysten kauppa, vedot, palkkiot ja tulosvedot.
// Kohde annetaan nimimerkillä: tunnetut nimet (top-10, paljastuneet, itse opitut) voi valita listasta.
import { useMemo, useState } from "react";
import { EventBanner, JailScreen, JoinGate, Screen, fmtMs, useHostEvent, useMyTimeout, useNames, type NameOf } from "@/components/games/common";
import { gameAction } from "@/lib/games/client";
import { useNow, useValue } from "@/lib/show/hooks";
import type { Backend } from "@/lib/show/backend";
import type { Player } from "@/lib/show/types";
import { GUESS_PENALTY } from "@/lib/games/names";
import {
  TORI_LIMIT,
  BET_MAX,
  BET_MIN,
  BOUNTY_MAX,
  BOUNTY_MIN,
  KPS,
  KPS_EMOJI,
  MAX_OPEN_PER_PLAYER,
  POOL_MAX,
  POOL_MIN,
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
import { buildRows, fmt, type Row } from "@/lib/games/leaderboard";
import { PageTitle } from "@/components/brand/icons";
import { cn } from "@/lib/utils";

type Tab = "tokkaa" | "kauppa" | "vedot" | "palkkiot";

export default function ToriPage() {
  return <JoinGate>{({ db }) => <Tori db={db} />}</JoinGate>;
}

function Tori({ db }: { db: Backend }) {
  const market = useValue<Market>(db, "market");
  const players = useValue<Record<string, Player>>(db, "players");
  const scores = useValue<Record<string, Record<string, number>>>(db, "scores");
  const paused = useValue<boolean>(db, "marketConfig/pokesPaused");
  const ev = useHostEvent(db);
  const now = useNow(db, 1000);
  const jail = useMyTimeout(db);
  const names = useNames(db);
  const [tab, setTab] = useState<Tab>("tokkaa");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  const rows = buildRows(players, scores, market?.kauppa, names.nameOf);
  const balance = rows.find((r) => r.uid === db.uid)?.total || 0;
  const myPokes = pokesOf(market, db.uid);
  const known = useMemo(
    () =>
      Object.entries(names.map)
        .filter(([uid]) => uid !== db.uid)
        .sort((a, b) => a[1].localeCompare(b[1], "fi")),
    [names.map, db.uid]
  );
  const rauha = ev?.type === "rauha";

  const act: Act = async (a, okText) => {
    setBusy(true);
    setMsg(null);
    try {
      const r = await gameAction(db, a);
      setMsg({ ok: true, text: typeof okText === "function" ? okText(r) : okText });
      setBusy(false);
      return true;
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
      setBusy(false);
      return false;
    }
  };

  return (
    <Screen back>
      <PageTitle icon="tori">Tori</PageTitle>
      <div className="mb-4 mt-2 flex flex-wrap gap-2 text-sm">
        <span className="rounded-full bg-white/10 px-3 py-1">
          Saldo <b className="tabular-nums">{fmt(balance)} p</b>
        </span>
        <span className="rounded-full bg-white/10 px-3 py-1" title={`Torin nettosaldo voi olla enintään ±${fmt(TORI_LIMIT)} p`}>
          Tori <b className="tabular-nums">{(market?.kauppa?.[db.uid] || 0) > 0 ? "+" : ""}{fmt(market?.kauppa?.[db.uid] || 0)}</b>
          <span className="opacity-60"> / ±{fmt(TORI_LIMIT)}</span>
        </span>
        <span className="rounded-full bg-white/10 px-3 py-1">
          Tökkäykset <b>{"🫵".repeat(myPokes) || "0"}</b>
        </span>
        <span className="rounded-full bg-white/10 px-3 py-1">
          Tunnet <b>{known.length}</b> nimimerkkiä
        </span>
      </div>
      <EventBanner db={db} />

      {jail ? (
        <JailScreen remaining={jail.remaining} by={jail.by} />
      ) : (
        <>
          <datalist id="known-nicks">
            {known.map(([uid, nick]) => (
              <option key={uid} value={nick} />
            ))}
          </datalist>
          <div className="mb-4 grid grid-cols-4 gap-1 rounded-2xl bg-white/10 p-1 text-sm">
            {(
              [
                ["tokkaa", "🫵 Tökkää"],
                ["kauppa", "🤝 Kauppa"],
                ["vedot", "🎲 Vedot"],
                ["palkkiot", "💰 Palkkiot"],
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
              known={known}
              myPokes={myPokes}
              paused={!!paused || rauha}
              now={now}
              busy={busy}
              onPoke={(nick) => {
                if (confirm(`Tökätäänkö ${nick} 15 minuutin saldovapaalle?`))
                  return act({ action: "poke", nick }, (r) => `${r.nick} on nyt saldovapaalla 🏖️${r.paid ? ` Kuittasit palkkiot: ${r.paid} p 💰` : ""}`);
                return Promise.resolve(false);
              }}
            />
          )}
          {tab === "kauppa" && <TradeTab db={db} market={market} nameOf={names.nameOf} busy={busy} act={act} />}
          {tab === "vedot" && (
            <BetTab db={db} market={market} nameOf={names.nameOf} busy={busy} act={act} balance={balance} rows={rows} rauha={rauha} />
          )}
          {tab === "palkkiot" && <BountyTab db={db} market={market} rows={rows} nameOf={names.nameOf} busy={busy} act={act} balance={balance} />}
        </>
      )}
    </Screen>
  );
}

function PokeTab({
  market,
  known,
  myPokes,
  paused,
  now,
  busy,
  onPoke,
}: {
  market: Market | null | undefined;
  known: [string, string][];
  myPokes: number;
  paused: boolean;
  now: number;
  busy: boolean;
  onPoke: (nick: string) => Promise<boolean>;
}) {
  const [nick, setNick] = useState("");
  return (
    <div className="flex flex-col gap-3">
      <p className="text-sm opacity-80">
        Tökkäys lähettää pelaajan 15 minuutin saldovapaalle: hän ei voi vastata show-peliin, pelata eikä käydä kauppaa. Saldovapaan jälkeen hän on 15 min suojassa.
        Tökätäksesi tarvitset kohteen <b>nimimerkin</b>. Tökätty saa tietää, kuka hänet tökkäsi!
      </p>
      {paused && <p className="rounded-xl bg-puolukka/60 p-3">Tökkäykset ovat juuri nyt tauolla.</p>}
      <form
        className="flex flex-col gap-2 rounded-3xl bg-white/5 p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await onPoke(nick.trim())) setNick("");
        }}
      >
        <h2 className="font-bold">Tökkää nimimerkillä</h2>
        <div className="flex gap-2">
          <input
            value={nick}
            onChange={(e) => setNick(e.target.value)}
            list="known-nicks"
            placeholder="Nimimerkki…"
            className="w-0 flex-1 rounded-xl px-4 py-3 text-lg text-yotaivas"
          />
          <button disabled={busy || paused || myPokes < 1 || !nick.trim()} className="rounded-xl bg-puolukka px-4 font-bold disabled:opacity-30">
            Tökkää
          </button>
        </div>
        <p className="text-xs opacity-60">Väärä arvaus maksaa {GUESS_PENALTY} p, ja uutta voi yrittää 15 sekunnin päästä.</p>
      </form>
      {known.length > 0 && <h2 className="mt-2 font-bold">Tuntemasi pelaajat</h2>}
      <div className="flex flex-col gap-2">
        {known.map(([uid, n]) => {
          const t = timeoutOf(market, uid, now);
          const immune = isImmune(market, uid, now);
          return (
            <div key={uid} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3">
              <span className="flex-1 truncate font-semibold">{n}</span>
              {t && <span className="text-sm text-jakala">🥶 {fmtMs(t.until - now)}</span>}
              {immune && <span className="text-sm text-jakala">🛡️ {fmtMs(market!.timeouts![uid].immuneUntil - now)}</span>}
              <button
                disabled={busy || paused || myPokes < 1 || !!t || immune}
                onClick={() => onPoke(n)}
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

type Act = (a: Parameters<typeof gameAction>[1], ok: string | ((r: any) => string)) => Promise<boolean>;

function TargetInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-col gap-1">
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        list="known-nicks"
        placeholder="Kenelle? Tyhjä = kuka tahansa"
        className="rounded-xl px-4 py-3 text-lg text-yotaivas"
      />
      <span className="text-xs opacity-60">
        {value.trim()
          ? `Vastaanottaja näkee nimimerkkisi. Väärä nimimerkki maksaa ${GUESS_PENALTY} p.`
          : "Julkinen tarjous paljastaa nimimerkkisi kaikille torikauppiaana."}
      </span>
    </div>
  );
}

function TradeTab({
  db,
  market,
  nameOf,
  busy,
  act,
}: {
  db: Backend;
  market: Market | null | undefined;
  nameOf: NameOf;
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
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act({ action: "offer", to: to.trim() || null, give, want }, "Tarjous julkaistu torille")) setTo("");
        }}
      >
        <h2 className="font-bold">Uusi tarjous</h2>
        <TargetInput value={to} onChange={setTo} />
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
  nameOf,
  busy,
  act,
  balance,
  rows,
  rauha,
}: {
  db: Backend;
  market: Market | null | undefined;
  nameOf: NameOf;
  busy: boolean;
  act: Act;
  balance: number;
  rows: Row[];
  rauha: boolean;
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
      <Pools db={db} market={market} rows={rows} nameOf={nameOf} busy={busy} act={act} />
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
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act({ action: "bet", to: to.trim() || null, stake, game, choice: game === "kps" ? choice : undefined }, "Haaste julkaistu torille"))
            setTo("");
        }}
      >
        <h2 className="font-bold">Uusi veto</h2>
        {rauha && <p className="rounded-xl bg-perameri p-2 text-sm">🕊️ Joulurauha: uusia vetoja ei voi tehdä juuri nyt.</p>}
        <TargetInput value={to} onChange={setTo} />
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

/** Pelaajavalinta tulostaulun järjestyksessä. Tuntemattomat näkyvät tunnisteella. */
function RowSelect({ rows, value, onChange, exclude }: { rows: Row[]; value: string; onChange: (v: string) => void; exclude?: string }) {
  return (
    <select value={value} onChange={(e) => onChange(e.target.value)} className="rounded-xl px-3 py-3 text-lg text-yotaivas">
      <option value="">Valitse pelaaja…</option>
      {rows
        .filter((r) => r.uid !== exclude)
        .map((r) => (
          <option key={r.uid} value={r.uid}>
            {r.rank}. {r.name} ({fmt(r.total)} p)
          </option>
        ))}
    </select>
  );
}

function Pools({ db, market, rows, nameOf, busy, act }: { db: Backend; market: Market | null | undefined; rows: Row[]; nameOf: NameOf; busy: boolean; act: Act }) {
  const [pick, setPick] = useState<Record<string, string>>({});
  const [stake, setStake] = useState<Record<string, number>>({});
  const pools = Object.values(market?.pools || {})
    .filter((p) => p.status !== "resolved" || Object.keys(market?.poolBets?.[p.id] || {}).includes(db.uid))
    .sort((a, b) => b.createdAt - a.createdAt)
    .slice(0, 4);
  if (!pools.length) return null;
  return (
    <section className="flex flex-col gap-2">
      <h2 className="font-bold">🔮 Tulosvedot</h2>
      {pools.map((p) => {
        const bets = market?.poolBets?.[p.id] || {};
        const pot = Object.values(bets).reduce((s, b) => s + b.stake, 0);
        const mine = bets[db.uid];
        const byPick: Record<string, number> = {};
        Object.values(bets).forEach((b) => (byPick[b.pick] = (byPick[b.pick] || 0) + b.stake));
        const top = Object.entries(byPick)
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3);
        return (
          <div key={p.id} className="rounded-2xl bg-kanerva/40 p-4">
            <div className="text-lg font-bold">{p.title}</div>
            <div className="mb-2 text-sm opacity-80">
              Potti {fmt(pot)} p · {Object.keys(bets).length} veikkaajaa
              {p.status === "closed" && " · suljettu"}
            </div>
            {top.length > 0 && p.status !== "resolved" && (
              <div className="mb-2 text-sm opacity-80">Suosituimmat: {top.map(([u, v]) => `${nameOf(u)} (${v} p)`).join(", ")}</div>
            )}
            {p.status === "resolved" && (
              <div className="rounded-xl bg-white/10 p-2">
                Oikein: <b>{nameOf(p.winner)}</b>.{" "}
                {mine && (mine.pick === p.winner ? `Voitit ${fmt(mine.payout || 0)} p! 🎉` : mine.payout ? `Panos palautettiin.` : "Ei osunut tällä kertaa.")}
              </div>
            )}
            {mine && p.status !== "resolved" && (
              <div className="rounded-xl bg-white/10 p-2">
                Veikkasit: <b>{nameOf(mine.pick)}</b>, {mine.stake} p
              </div>
            )}
            {!mine && p.status === "open" && (
              <div className="flex flex-col gap-2">
                <RowSelect rows={rows} value={pick[p.id] || ""} onChange={(v) => setPick((c) => ({ ...c, [p.id]: v }))} />
                <div className="flex items-center gap-2">
                  <input
                    type="range"
                    min={POOL_MIN}
                    max={POOL_MAX}
                    step={50}
                    value={stake[p.id] || 100}
                    onChange={(e) => setStake((c) => ({ ...c, [p.id]: Number(e.target.value) }))}
                    className="flex-1 accent-hilla"
                  />
                  <span className="w-16 text-right font-bold">{stake[p.id] || 100} p</span>
                </div>
                <button
                  disabled={busy || !pick[p.id]}
                  onClick={() => act({ action: "poolBet", id: p.id, pick: pick[p.id], stake: stake[p.id] || 100 }, "Veikkaus jätetty 🔮")}
                  className="rounded-xl bg-hilla py-2 font-bold disabled:opacity-40"
                >
                  Veikkaa
                </button>
              </div>
            )}
          </div>
        );
      })}
      <p className="text-xs opacity-60">Potti jaetaan oikein veikanneiden kesken panosten suhteessa. Jos kukaan ei osu, panokset palautetaan.</p>
    </section>
  );
}

function BountyTab({
  db,
  market,
  rows,
  nameOf,
  busy,
  act,
  balance,
}: {
  db: Backend;
  market: Market | null | undefined;
  rows: Row[];
  nameOf: NameOf;
  busy: boolean;
  act: Act;
  balance: number;
}) {
  const [target, setTarget] = useState("");
  const [amount, setAmount] = useState(100);
  const open = Object.values(market?.bounties || {}).filter((b) => b.status === "open");
  const byTarget: Record<string, number> = {};
  open.forEach((b) => (byTarget[b.target] = (byTarget[b.target] || 0) + b.amount));
  const sorted = Object.entries(byTarget).sort((a, b) => b[1] - a[1]);
  const mine = open.filter((b) => b.by === db.uid);
  const maxAmount = Math.max(BOUNTY_MIN, Math.min(BOUNTY_MAX, Math.floor(balance / 50) * 50));
  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm opacity-80">
        Aseta palkkio jonkun päähän: seuraava, joka tökkää hänet, kuittaa kaikki hänen palkkionsa. Kohteen voi valita tulostaululta, vaikka et
        tietäisi nimimerkkiä. Tökkääjä sen sijaan tarvitsee nimimerkin.
      </p>
      {sorted.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">Etsintäkuulutetut</h2>
          {sorted.map(([uid, sum]) => (
            <div key={uid} className="flex items-center justify-between rounded-2xl bg-white/10 px-4 py-3">
              <span className="font-semibold">{uid === db.uid ? "Sinä 😱" : nameOf(uid)}</span>
              <span className="text-xl font-black text-jakala">💰 {fmt(sum)} p</span>
            </div>
          ))}
        </section>
      )}
      <form
        className="flex flex-col gap-3 rounded-3xl bg-white/5 p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          if (await act({ action: "bounty", target, amount }, "Palkkio asetettu 💰")) setTarget("");
        }}
      >
        <h2 className="font-bold">Uusi palkkio</h2>
        <RowSelect rows={rows} value={target} onChange={setTarget} exclude={db.uid} />
        <label className="text-sm opacity-80">
          Palkkio: <b className="text-lg">{amount} p</b>
        </label>
        <input
          type="range"
          min={BOUNTY_MIN}
          max={maxAmount}
          step={50}
          value={Math.min(amount, maxAmount)}
          onChange={(e) => setAmount(Number(e.target.value))}
          className="accent-hilla"
        />
        <button disabled={busy || !target || balance < BOUNTY_MIN} className="rounded-2xl bg-hilla py-3 text-lg font-bold disabled:opacity-40">
          Aseta palkkio
        </button>
        <p className="text-xs opacity-60">Pisteet otetaan saldostasi heti. Voit perua palkkion ja saada pisteet takaisin, kunnes joku kuittaa sen.</p>
      </form>
      {mine.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">Omat palkkiot</h2>
          {mine.map((b) => (
            <div key={b.id} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3">
              <span className="flex-1">
                {nameOf(b.target)}: {b.amount} p
              </span>
              <button disabled={busy} onClick={() => act({ action: "bountyCancel", id: b.id }, "Palkkio peruttu, pisteet palautettu")} className="rounded-xl bg-white/10 px-3 py-1">
                Peru
              </button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
