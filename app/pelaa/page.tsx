"use client";
import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useBackend, useNow, useValue } from "@/lib/show/hooks";
import type { Answer, Player, PlayerScore, PublicQuestion, Reveal, ShowState } from "@/lib/show/types";
import { COLORS, SHAPES } from "@/lib/show/types";
import { cn } from "@/lib/utils";
import { JailScreen, useMyTimeout } from "@/components/games/common";

export default function PelaaPage() {
  const { db, error } = useBackend();
  const me = useValue<Player>(db, db ? `players/${db.uid}` : null);
  const state = useValue<ShowState>(db, "show/state");
  const question = useValue<PublicQuestion>(db, "show/question");
  const reveal = useValue<Reveal>(db, "show/reveal");
  const myScore = useValue<PlayerScore>(db, db ? `show/scores/${db.uid}` : null);
  const myAnswer = useValue<Answer>(db, db && state?.qid ? `show/answers/${state.qid}/${db.uid}` : null);
  const now = useNow(db, 250);
  const jail = useMyTimeout(db);

  if (error) return <Shell>Yhteysvirhe: {error}</Shell>;
  if (!db || me === undefined) return <Shell><Spinner /></Shell>;
  if (!me) return <Join onJoin={(name) => db.set(`players/${db.uid}`, { name, joinedAt: db.ts() })} />;

  const phase = state?.phase || "lobby";
  const live = phase === "question" && question && question.qid === state?.qid;
  const remaining = live && state?.startedAt && state.durationMs ? state.startedAt + state.durationMs - now : 0;

  return (
    <Shell>
      <header className="flex items-center justify-between px-4 py-3 text-sm">
        <span className="font-semibold">{me.name}</span>
        <span className="tabular-nums">
          {myScore ? (
            <>
              <b className="text-hilla">{myScore.total}</b> p · {myScore.rank}. sija
            </>
          ) : (
            "0 p"
          )}
        </span>
      </header>
      <main className="flex flex-1 flex-col px-4 pb-6">
        <AnimatePresence mode="wait">
          <motion.div
            key={`${phase}-${state?.index}-${myAnswer ? "a" : ""}`}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="flex flex-1 flex-col"
          >
            {jail && phase !== "final" && <JailScreen remaining={jail.remaining} by={jail.by} />}
            {!jail && phase === "lobby" && (
              <Message big="Olet mukana! 🎄" small="Peli alkaa pian. Katso isoa näyttöä." />
            )}
            {!jail && phase === "round" && <Message big={state?.roundTitle || ""} small={state?.roundSubtitle || "Valmistaudu!"} />}
            {!jail && live && myAnswer && <Message big="Vastaus lähetetty ✔︎" small="Odotetaan muita…" />}
            {!jail && live && myAnswer === null && remaining <= 0 && <Message big="Aika loppui ⏰" small="" />}
            {!jail && live && myAnswer === null && remaining > 0 && (
              <AnswerInput
                q={question!}
                remaining={remaining}
                onAnswer={(v) =>
                  db.set(`show/answers/${state!.qid}/${db.uid}`, { v, at: db.ts() }).catch(() => alert("Vastausta ei hyväksytty (aika loppui?)"))
                }
              />
            )}
            {!jail && phase === "reveal" && <MyResult score={myScore} reveal={reveal} qid={state?.qid} />}
            {!jail && phase === "scoreboard" && myScore && (
              <Message big={`${myScore.rank}. sija`} small={`${myScore.total} pistettä. Katso tilanne isolta näytöltä!`} />
            )}
            {phase === "final" && (
              <Message
                big={myScore ? `${myScore.rank}. sija 🎉` : "Kiitos pelistä!"}
                small="Show päättyi. Illan muut pelit kerryttävät vielä pisteitä. Palkinnot jaetaan maanantaina!"
              />
            )}
          </motion.div>
        </AnimatePresence>
      </main>
    </Shell>
  );
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <div className="show-bg flex min-h-[100dvh] w-full flex-col text-white select-none">{children}</div>
  );
}

function Spinner() {
  return (
    <div className="flex flex-1 items-center justify-center">
      <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/20 border-t-hilla" />
    </div>
  );
}

function Message({ big, small }: { big: string; small: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <div className="text-4xl font-black">{big}</div>
      <div className="text-lg opacity-75">{small}</div>
    </div>
  );
}

function Join({ onJoin }: { onJoin: (name: string) => Promise<void> }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const saved = localStorage.getItem("playerName");
    if (saved) setName(saved.slice(0, 24));
  }, []);
  return (
    <Shell>
      <form
        className="flex flex-1 flex-col justify-center gap-5 px-6"
        onSubmit={async (e) => {
          e.preventDefault();
          const n = name.trim();
          if (!n) return;
          setBusy(true);
          localStorage.setItem("playerName", n);
          try {
            await onJoin(n);
          } catch (err: any) {
            alert("Liittyminen epäonnistui: " + err.message);
          }
          setBusy(false);
        }}
      >
        <div className="text-sm uppercase tracking-[0.3em] text-hilla">Oulu2026</div>
        <h1 className="text-4xl font-black">Pikkujouluvisa</h1>
        <label className="text-lg opacity-80" htmlFor="name">
          Nimesi (näkyy isolla näytöllä)
        </label>
        <input
          id="name"
          autoFocus
          maxLength={24}
          value={name}
          onChange={(e) => setName(e.target.value)}
          className="rounded-2xl px-5 py-4 text-2xl text-yotaivas"
          placeholder="Etunimi S."
        />
        <button
          disabled={busy || !name.trim()}
          className="rounded-2xl bg-hilla py-4 text-2xl font-bold disabled:opacity-40"
        >
          Liity peliin
        </button>
      </form>
    </Shell>
  );
}

function TimerBar({ remaining, q }: { remaining: number; q: PublicQuestion }) {
  return (
    <div className="mb-4 flex items-center justify-between text-sm opacity-80">
      <span>
        {q.number}/{q.total} {q.double && <b className="ml-1 text-puolukka">x2</b>}
      </span>
      <span className="tabular-nums">{Math.ceil(remaining / 1000)} s</span>
    </div>
  );
}

function AnswerInput({
  q,
  remaining,
  onAnswer,
}: {
  q: PublicQuestion;
  remaining: number;
  onAnswer: (v: number | number[]) => void;
}) {
  const [sent, setSent] = useState(false);
  const send = (v: number | number[]) => {
    if (sent) return;
    setSent(true);
    navigator.vibrate?.(30);
    onAnswer(v);
  };

  if (q.type === "choice" || (q.type === "vote" && (q.options?.length || 0) <= 6)) {
    return (
      <div className="flex flex-1 flex-col">
        <TimerBar remaining={remaining} q={q} />
        <p className="mb-4 text-lg font-semibold leading-snug">{q.text}</p>
        <div className="grid flex-1 grid-cols-1 gap-3">
          {q.options?.map((o, i) => (
            <button
              key={i}
              disabled={sent}
              onClick={() => send(i)}
              className="flex items-center gap-4 rounded-2xl px-5 text-left text-xl font-bold active:scale-95 transition disabled:opacity-50"
              style={{ background: COLORS[i % COLORS.length] }}
            >
              <span className="text-3xl">{SHAPES[i % SHAPES.length]}</span>
              {o}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (q.type === "vote") {
    return <VoteList q={q} remaining={remaining} disabled={sent} onPick={send} />;
  }

  if (q.type === "closest") return <NumberInput q={q} remaining={remaining} disabled={sent} onSend={send} />;

  return <OrderInput q={q} remaining={remaining} disabled={sent} onSend={send} />;
}

function VoteList({
  q,
  remaining,
  disabled,
  onPick,
}: {
  q: PublicQuestion;
  remaining: number;
  disabled: boolean;
  onPick: (i: number) => void;
}) {
  const [filter, setFilter] = useState("");
  const list = (q.options || []).map((o, i) => ({ o, i })).filter((x) => x.o.toLowerCase().includes(filter.toLowerCase()));
  return (
    <div className="flex flex-1 flex-col">
      <TimerBar remaining={remaining} q={q} />
      <p className="mb-3 text-lg font-semibold leading-snug">{q.text}</p>
      <input
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        placeholder="Hae nimeä…"
        className="mb-3 rounded-xl px-4 py-3 text-lg text-yotaivas"
      />
      <div className="flex max-h-[60dvh] flex-col gap-2 overflow-y-auto">
        {list.map(({ o, i }) => (
          <button
            key={i}
            disabled={disabled}
            onClick={() => onPick(i)}
            className="rounded-xl bg-white/10 px-4 py-3 text-left text-lg font-semibold active:bg-hilla"
          >
            {o}
          </button>
        ))}
      </div>
    </div>
  );
}

function NumberInput({
  q,
  remaining,
  disabled,
  onSend,
}: {
  q: PublicQuestion;
  remaining: number;
  disabled: boolean;
  onSend: (v: number) => void;
}) {
  const [val, setVal] = useState("");
  const num = Number(val.replace(/\s/g, "").replace(",", "."));
  return (
    <form
      className="flex flex-1 flex-col"
      onSubmit={(e) => {
        e.preventDefault();
        if (val.trim() && Number.isFinite(num)) onSend(num);
      }}
    >
      <TimerBar remaining={remaining} q={q} />
      <p className="mb-6 text-lg font-semibold leading-snug">{q.text}</p>
      <input
        autoFocus
        inputMode="decimal"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        className="rounded-2xl px-5 py-5 text-center text-4xl font-bold tabular-nums text-yotaivas"
        placeholder="0"
      />
      {q.unit && <div className="mt-2 text-center opacity-70">{q.unit}</div>}
      <button
        disabled={disabled || !val.trim() || !Number.isFinite(num)}
        className="mt-auto rounded-2xl bg-hilla py-5 text-2xl font-bold disabled:opacity-40"
      >
        Lähetä
      </button>
    </form>
  );
}

function OrderInput({
  q,
  remaining,
  disabled,
  onSend,
}: {
  q: PublicQuestion;
  remaining: number;
  disabled: boolean;
  onSend: (v: number[]) => void;
}) {
  const [seq, setSeq] = useState<number[]>([]);
  const items = q.items || [];
  const toggle = (i: number) =>
    setSeq((s) => (s.includes(i) ? s.filter((x) => x !== i) : [...s, i]));
  return (
    <div className="flex flex-1 flex-col">
      <TimerBar remaining={remaining} q={q} />
      <p className="mb-1 text-lg font-semibold leading-snug">{q.text}</p>
      {q.orderHint && <p className="mb-4 text-sm text-jakala">{q.orderHint}. Napauta järjestyksessä.</p>}
      <div className="flex flex-col gap-3">
        {items.map((it, i) => {
          const pos = seq.indexOf(i);
          return (
            <button
              key={i}
              disabled={disabled}
              onClick={() => toggle(i)}
              className={cn(
                "flex items-center gap-4 rounded-2xl px-4 py-4 text-left text-xl font-semibold transition",
                pos >= 0 ? "bg-hilla" : "bg-white/10"
              )}
            >
              <span
                className={cn(
                  "flex h-10 w-10 items-center justify-center rounded-full text-lg font-black",
                  pos >= 0 ? "bg-white text-hilla" : "border-2 border-white/30"
                )}
              >
                {pos >= 0 ? pos + 1 : ""}
              </span>
              {it}
            </button>
          );
        })}
      </div>
      <div className="mt-auto flex gap-3 pt-4">
        <button onClick={() => setSeq([])} className="rounded-2xl bg-white/10 px-5 py-4 text-lg">
          Tyhjennä
        </button>
        <button
          disabled={disabled || seq.length !== items.length}
          onClick={() => onSend(seq)}
          className="flex-1 rounded-2xl bg-hilla py-4 text-2xl font-bold disabled:opacity-40"
        >
          Lähetä
        </button>
      </div>
    </div>
  );
}

function MyResult({
  score,
  reveal,
  qid,
}: {
  score: PlayerScore | null | undefined;
  reveal: Reveal | null | undefined;
  qid?: string;
}) {
  const last = score?.last && score.last.qid === qid ? score.last : null;
  if (!last || !last.answered)
    return <Message big="Ei vastausta 😴" small="Ehdit seuraavaan! Katso oikea vastaus isolta näytöltä." />;
  const good = last.points > 0;
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <motion.div
        initial={{ scale: 0.4 }}
        animate={{ scale: 1 }}
        transition={{ type: "spring", stiffness: 200, damping: 10 }}
        className={cn("flex h-32 w-32 items-center justify-center rounded-full text-6xl", good ? "bg-metsa" : "bg-puolukka")}
      >
        {good ? "✔︎" : "✘"}
      </motion.div>
      <div className="text-4xl font-black">{good ? `+${last.points}` : reveal?.type === "vote" ? "Eri mieltä kuin muut" : "Ei pisteitä"}</div>
      {score && score.streak >= 2 && <div className="text-lg text-hilla">🔥 {score.streak} oikein putkeen</div>}
      {score && (
        <div className="text-lg opacity-80">
          Olet {score.rank}. sijalla ({score.total} p)
        </div>
      )}
    </div>
  );
}
