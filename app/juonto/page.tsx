"use client";
// Juontajan kaukosäädin puhelimelle: ohjaa isoa näyttöä ja näyttää oikean vastauksen etukäteen.
import { useState } from "react";
import { useBackend, useHost, useNow, useValue } from "@/lib/show/hooks";
import { flatten } from "@/lib/show/driver";
import type { Player, PlayerScore, ShowContent, ShowState } from "@/lib/show/types";
import { PHASE_LABEL } from "@/lib/show/types";
import { cn } from "@/lib/utils";

export default function JuontoPage() {
  const { db, error } = useBackend();
  const host = useHost(db);
  const [key, setKey] = useState("");
  const state = useValue<ShowState>(db, "show/state");
  const content = useValue<ShowContent>(db, host.isHost ? "private/show" : null);
  const players = useValue<Record<string, Player>>(db, "players");
  const scores = useValue<Record<string, PlayerScore>>(db, "show/scores");
  const driver = useValue<string>(db, "show/driver");
  const answers = useValue<Record<string, unknown>>(db, host.isHost && state?.qid ? `show/answers/${state.qid}` : null);
  const now = useNow(db, 500);
  const pokesPaused = useValue<boolean>(db, "marketConfig/pokesPaused");

  if (error) return <Wrap>Yhteysvirhe: {error}</Wrap>;
  if (!db || host.checking) return <Wrap>Ladataan…</Wrap>;
  if (!host.isHost)
    return (
      <Wrap>
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            host.login(key);
          }}
        >
          <h1 className="text-3xl font-black">Juontajan kaukosäädin</h1>
          <input
            type="password"
            value={key}
            onChange={(e) => setKey(e.target.value)}
            placeholder="Juontaja-avain"
            className="rounded-xl px-4 py-3 text-xl text-yotaivas"
          />
          <button className="rounded-xl bg-hilla py-3 text-xl font-bold">Kirjaudu</button>
          {host.error && <p className="text-puolukka">{host.error}</p>}
        </form>
      </Wrap>
    );

  const flat = flatten(content ?? null);
  const phase = state?.phase || "lobby";
  const cur = state ? flat[state.index] : undefined;
  const upcoming =
    phase === "reveal" && cur && !cur.lastInRound
      ? flat[(state?.index ?? 0) + 1]
      : phase === "round"
      ? cur
      : undefined;
  const playerCount = players ? Object.keys(players).length : 0;
  const answered = answers ? Object.keys(answers).length : 0;
  const remaining =
    phase === "question" && state?.startedAt && state.durationMs
      ? Math.max(0, Math.ceil((state.startedAt + state.durationMs - now) / 1000))
      : null;

  const send = (cmd: string) =>
    db.set("show/control", { cmd, id: Math.random().toString(36).slice(2), at: db.ts() });

  const nextLabel: Record<string, string> = {
    lobby: "Aloita peli",
    round: "Näytä kysymys",
    question: "Paljasta nyt",
    reveal: cur?.lastInRound ? "Näytä tilanne" : "Seuraava kysymys",
    scoreboard: state && state.index >= flat.length - 1 ? "Finaali!" : "Seuraava kierros",
    final: "Peli päättyi",
  };

  const def = phase === "round" ? cur?.def : phase === "question" || phase === "reveal" ? cur?.def : upcoming?.def;
  const top = Object.values(scores || {}).sort((a, b) => b.total - a.total).slice(0, 5);

  return (
    <Wrap>
      <div className="flex items-center justify-between text-sm opacity-80">
        <span>
          {PHASE_LABEL[phase].toUpperCase()} · {state ? state.index + 1 : 0}/{flat.length}
        </span>
        <span>{playerCount} pelaajaa</span>
      </div>
      {!driver && <p className="rounded-xl bg-puolukka p-3 text-sm">Iso näyttö ei ole käynnissä. Avaa /show ja paina Käynnistä.</p>}
      {!flat.length && <p className="rounded-xl bg-puolukka p-3 text-sm">Kysymyksiä ei ole ladattu. Lataa ne isolta näytöltä.</p>}

      {cur && phase !== "lobby" && (
        <div className="rounded-2xl bg-white/10 p-4">
          <div className="mb-1 text-xs uppercase tracking-widest text-hilla">{cur.roundTitle}</div>
          {phase === "round" && <div className="mb-2 text-sm opacity-70">Seuraavaksi:</div>}
          <div className="text-lg font-semibold">{def?.text}</div>
          {def && <AnswerKey def={def} />}
          {phase === "question" && (
            <div className="mt-3 flex justify-between text-2xl font-bold tabular-nums">
              <span>{answered}/{playerCount} vastannut</span>
              <span>{remaining} s</span>
            </div>
          )}
        </div>
      )}
      {upcoming && phase === "reveal" && (
        <div className="rounded-2xl bg-white/5 p-3 text-sm">
          <span className="opacity-60">Seuraava: </span>
          {upcoming.def.text}
        </div>
      )}

      <button
        onClick={() => send("next")}
        disabled={phase === "final"}
        className="rounded-3xl bg-hilla py-8 text-3xl font-black active:scale-95 transition disabled:opacity-40"
      >
        {nextLabel[phase]}
      </button>
      <div className="grid grid-cols-2 gap-3">
        <SmallBtn onClick={() => send("replay")}>🔁 Toista ääni</SmallBtn>
        <SmallBtn onClick={() => send("speak")}>🗣 Lue kysymys</SmallBtn>
        <SmallBtn onClick={() => send("music")}>🎵 Musiikki on/off</SmallBtn>
        <SmallBtn onClick={() => send("speech")}>🔇 Puhe on/off</SmallBtn>
      </div>

      <button
        onClick={() => db.set("marketConfig/pokesPaused", !pokesPaused)}
        className={cn("rounded-2xl py-3 font-semibold", pokesPaused ? "bg-puolukka" : "bg-white/10")}
      >
        {pokesPaused ? "🫵 Tökkäykset TAUOLLA, salli" : "🫵 Tökkäykset sallittu, tauota"}
      </button>

      {top.length > 0 && (
        <div className="rounded-2xl bg-white/5 p-3">
          <div className="mb-2 text-xs uppercase tracking-widest opacity-60">Kärki</div>
          {top.map((s, i) => (
            <div key={i} className="flex justify-between py-0.5">
              <span>
                {s.rank}. {s.name}
              </span>
              <span className="tabular-nums">{s.total}</span>
            </div>
          ))}
        </div>
      )}
      <button
        onClick={() => {
          if (confirm("Nollataanko koko show-peli? Kaikki show-pisteet poistetaan.")) send("reset");
        }}
        className="mt-6 text-sm text-puolukka underline"
      >
        Nollaa peli
      </button>
    </Wrap>
  );
}

function AnswerKey({ def }: { def: NonNullable<ReturnType<typeof flatten>[number]["def"]> }) {
  let txt = "";
  if (def.type === "choice") txt = def.options?.[def.answer ?? -1] || "?";
  if (def.type === "closest") txt = `${def.correct?.toLocaleString("fi-FI")} ${def.unit || ""}`;
  if (def.type === "order") txt = (def.items || []).join(" → ");
  if (def.type === "vote") txt = "Äänestys: enemmistö voittaa";
  return <div className={cn("mt-2 rounded-lg bg-metsa/70 px-3 py-2 text-sm")}>✅ {txt}</div>;
}

function Wrap({ children }: { children: React.ReactNode }) {
  return (
    <div className="show-bg flex min-h-[100dvh] flex-col gap-4 p-5 text-white">{children}</div>
  );
}

function SmallBtn({ children, onClick }: { children: React.ReactNode; onClick: () => void }) {
  return (
    <button onClick={onClick} className="rounded-2xl bg-white/10 py-4 text-base font-semibold active:bg-white/20">
      {children}
    </button>
  );
}
