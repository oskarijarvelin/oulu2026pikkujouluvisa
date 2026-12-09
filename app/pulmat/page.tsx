"use client";
// Joulupulmat: itsenäinen pulmasarja. Pulmat avautuvat yksi kerrallaan.
import { useCallback, useEffect, useState } from "react";
import { EventBanner, JailScreen, JoinGate, Screen, Spinner, useMyTimeout } from "@/components/games/common";
import { gameAction } from "@/lib/games/client";
import type { Backend } from "@/lib/show/backend";
import { type PuzzleView } from "@/lib/games/pulmat";
import { fmt } from "@/lib/games/leaderboard";
import { HeroIcon, Icon, PageTitle } from "@/components/brand/icons";
import { cn } from "@/lib/utils";

export default function PulmatPage() {
  return <JoinGate>{({ db }) => <Pulmat db={db} />}</JoinGate>;
}

type ListRes = { total: number; items: PuzzleView[]; done: boolean };

function Pulmat({ db }: { db: Backend }) {
  const jail = useMyTimeout(db);
  const [data, setData] = useState<ListRes | null>(null);
  const [answer, setAnswer] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [shake, setShake] = useState(0);

  const load = useCallback(() => {
    gameAction<ListRes>(db, { action: "pulmat" })
      .then(setData)
      .catch((e) => setMsg({ ok: false, text: e.message }));
  }, [db]);
  useEffect(load, [load]);

  if (!data)
    return (
      <Screen back>
        {msg ? <p className="rounded-xl bg-puolukka/80 p-3">{msg.text}</p> : <Spinner />}
      </Screen>
    );

  const cur = data.items.find((p) => p.status === "open");
  const past = data.items.filter((p) => p.status !== "open").reverse();
  const earned = data.items.reduce((s, p) => s + (p.earned || 0), 0);
  const solved = data.items.filter((p) => p.status === "solved").length;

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

  return (
    <Screen back>
      <PageTitle icon="pulmat">Joulupulmat</PageTitle>
      <p className="mb-3 opacity-80">
        Arvoituksia, salakirjoituksia, päättelyä ja Oulu-tietoutta. Pulmat avautuvat yksi kerrallaan. Vihje puolittaa pisteet, ja luovuttamalla näet
        vastauksen mutta et saa pisteitä.
      </p>
      <div className="mb-4 flex flex-wrap gap-2 text-sm">
        <span className="rounded-full bg-white/10 px-3 py-1">
          Ratkaistu <b>{solved}</b>/{data.total}
        </span>
        <span className="rounded-full bg-white/10 px-3 py-1">
          Pisteet <b>{fmt(earned)} p</b>
        </span>
      </div>
      <div className="mb-4 h-2 overflow-hidden rounded-full bg-white/10">
        <div className="h-full bg-jakala transition-all" style={{ width: `${(data.items.filter((p) => p.status !== "open").length / data.total) * 100}%` }} />
      </div>
      <EventBanner db={db} />

      {jail ? (
        <JailScreen remaining={jail.remaining} by={jail.by} />
      ) : cur ? (
        <div key={cur.id + shake} className={cn("mb-5 rounded-3xl bg-kanerva/50 p-5", shake > 0 && "animate-[shake_0.4s]")}>
          <div className="mb-1 flex items-center justify-between text-sm opacity-80">
            <span>
              Pulma {cur.n}/{data.total} · {cur.kind}
            </span>
            <span className="font-bold">{cur.hint ? `${cur.points / 2} p (vihje käytetty)` : `${cur.points} p`}</span>
          </div>
          <h2 className="mb-2 text-2xl font-black">{cur.title}</h2>
          <p className="mb-4 whitespace-pre-line text-lg leading-snug">{cur.text}</p>
          {cur.hint && (
            <p className="mb-4 flex gap-2 rounded-xl bg-white/10 p-3">
              <Icon name="vihje" className="mt-0.5 text-jakala" /> {cur.hint}
            </p>
          )}
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                const r = await gameAction<{ correct: boolean; points?: number; double?: boolean }>(db, { action: "pulmaGuess", id: cur.id, answer });
                if (r.correct) {
                  setMsg({ ok: true, text: `Oikein! +${r.points} p${r.double ? " ⚡" : ""} 🎉` });
                  setAnswer("");
                  load();
                } else {
                  setMsg({ ok: false, text: "Ei aivan… yritä uudelleen!" });
                  setShake((s) => s + 1);
                }
              });
            }}
          >
            <input
              value={answer}
              onChange={(e) => setAnswer(e.target.value)}
              placeholder="Vastauksesi"
              autoComplete="off"
              autoCapitalize="none"
              className="w-0 flex-1 rounded-xl px-4 py-3 text-xl text-yotaivas"
            />
            <button disabled={busy || !answer.trim()} className="rounded-xl bg-hilla px-5 text-lg font-bold disabled:opacity-40">
              Vastaa
            </button>
          </form>
          <div className="mt-3 flex gap-2">
            {!cur.hint && (
              <button
                disabled={busy}
                onClick={() =>
                  confirm("Vihje puolittaa tämän pulman pisteet. Otetaanko vihje?") &&
                  run(async () => {
                    await gameAction(db, { action: "pulmaHint", id: cur.id });
                    load();
                  })
                }
                className="flex-1 rounded-xl bg-white/15 py-2 font-semibold"
              >
                <Icon name="vihje" className="mr-1 inline h-4 w-4" /> Vihje
              </button>
            )}
            <button
              disabled={busy}
              onClick={() =>
                confirm("Luovutetaanko? Näet vastauksen, mutta et saa tästä pulmasta pisteitä.") &&
                run(async () => {
                  const r = await gameAction<{ answer: string }>(db, { action: "pulmaSkip", id: cur.id });
                  setMsg({ ok: true, text: `Vastaus oli: ${r.answer}` });
                  load();
                })
              }
              className="flex-1 rounded-xl bg-white/10 py-2 text-sm opacity-80"
            >
              <Icon name="luovuta" className="mr-1 inline h-4 w-4" /> Luovuta
            </button>
          </div>
          {data.total - cur.n > 0 && <div className="mt-3 flex items-center justify-center gap-1.5 text-sm opacity-60">
              <Icon name="lukko" className="h-4 w-4" /> Vielä {data.total - cur.n} pulmaa jäljellä
            </div>}
        </div>
      ) : (
        <div className="mb-5 rounded-3xl bg-metsa p-6 text-center">
          <HeroIcon name="tulokset" className="mb-2 bg-white/20" />
          <div className="text-2xl font-black">Koko sarja käyty läpi!</div>
          <div className="opacity-85">
            Ratkaisit {solved}/{data.total} pulmaa ja sait {fmt(earned)} p.
          </div>
          <div className="mt-3 text-sm opacity-70">Psst… pulmamestari ansaitsee lämmikettä. Kirjoita chattiin /glögi</div>
        </div>
      )}

      {msg && <p className={cn("mb-4 rounded-xl p-3", msg.ok ? "bg-metsa" : "bg-puolukka/80")}>{msg.text}</p>}

      {past.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className="font-bold">Aiemmat pulmat</h2>
          {past.map((p) => (
            <div key={p.id} className="flex items-center gap-3 rounded-2xl bg-white/10 px-4 py-3">
              <Icon name={p.status === "solved" ? "valmis" : "luovuta"} className={p.status === "solved" ? "text-jakala" : "opacity-60"} />
              <span className="flex-1">
                <b>{p.title}</b>
                <span className="block text-sm opacity-70">Vastaus: {p.answer}</span>
              </span>
              <span className="font-bold tabular-nums">{p.status === "solved" ? `+${p.earned}` : "0"}</span>
            </div>
          ))}
        </section>
      )}
    </Screen>
  );
}
