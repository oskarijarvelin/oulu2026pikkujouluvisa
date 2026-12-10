"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useBackend, useHost, useNow, useValue } from "@/lib/show/hooks";
import { ShowDriver, flatten } from "@/lib/show/driver";
import type {
  Player,
  PlayerScore,
  PublicQuestion,
  Reveal,
  ShowContent,
  ShowState,
} from "@/lib/show/types";
import { COLORS, PHASE_LABEL } from "@/lib/show/types";
import {
  isMusicMuted,
  isSpeechOn,
  playFile,
  playMelody,
  playMusic,
  setMusicMuted,
  setSpeech,
  sfx,
  speak,
  stopFile,
  stopMusic,
  unlockAudio,
} from "@/lib/show/sound";
import { Confetti, CountdownRing, CountUp, Leaderboard, OptionBadge, Qr, Snow } from "@/components/show/ui";
import { EventBanner, feedText, useNames, type FeedItem, type NameOf } from "@/components/games/common";
import type { Profile } from "@/lib/games/names";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/show/avatar";
import type { Backend } from "@/lib/show/backend";
import { avatarOf, defaultSpot, type LobbySpot } from "@/lib/show/avatars";

export default function ShowPage() {
  const { db, error } = useBackend();
  const host = useHost(db);
  const [started, setStarted] = useState(false);
  const [keyInput, setKeyInput] = useState("");

  const state = useValue<ShowState>(db, "show/state");
  const question = useValue<PublicQuestion>(db, "show/question");
  const reveal = useValue<Reveal>(db, "show/reveal");
  const scores = useValue<Record<string, PlayerScore>>(db, "show/scores");
  const players = useValue<Record<string, Player>>(db, "players");
  const profiles = useValue<Record<string, Profile>>(db, host.isHost ? "profiles" : null);
  const names = useNames(db);
  const driverUid = useValue<string>(db, "show/driver");
  const control = useValue<{ cmd: string; id: string }>(db, "show/control");
  const content = useValue<ShowContent>(db, host.isHost ? "private/show" : null);
  const answers = useValue<Record<string, unknown>>(
    db,
    host.isHost && state?.qid ? `show/answers/${state.qid}` : null
  );
  const now = useNow(db, 100);
  const feed = useValue<Record<string, FeedItem>>(db, "feed");

  const isDriver = !!db && host.isHost && driverUid === db.uid;
  const answeredCount = answers ? Object.keys(answers).length : 0;
  const playerCount = players ? Object.keys(players).length : 0;

  // ----- Moottori -----
  const refs = useRef({ content, state, profiles, scores });
  refs.current = { content, state, profiles, scores };
  const driver = useMemo(
    () =>
      db
        ? new ShowDriver(
            db,
            () => refs.current.content ?? null,
            () => refs.current.state ?? null,
            () => refs.current.profiles ?? {},
            () => refs.current.scores ?? {}
          )
        : null,
    [db]
  );
  const [toast, setToast] = useState<string | null>(null);
  const run = useCallback(
    (fn: () => Promise<void> | undefined) => {
      Promise.resolve(fn()).catch((e) => {
        console.error(e);
        setToast(e?.message || "Virhe");
        setTimeout(() => setToast(null), 4000);
      });
    },
    []
  );

  const claimDriver = useCallback(() => {
    if (db) db.set("show/driver", db.uid);
  }, [db]);

  useEffect(() => {
    if (started && host.isHost && db && driverUid === null) claimDriver();
  }, [started, host.isHost, db, driverUid, claimDriver]);

  // ----- Äänet (vain ohjaava näyttö) -----
  const stopMelodyRef = useRef<(() => void) | null>(null);
  const playQuestionAudio = useCallback(() => {
    if (!question) return;
    stopMelodyRef.current?.();
    stopMelodyRef.current = null;
    const fq = flatten(refs.current.content ?? null)[refs.current.state?.index ?? -1];
    if (question.audio) playFile(question.audio);
    else if (fq?.def.melody) stopMelodyRef.current = playMelody(fq.def.melody);
  }, [question]);

  const lastSeq = useRef<number | null>(null);
  useEffect(() => {
    if (!started || !isDriver || !state) return;
    if (lastSeq.current === state.seq) return;
    // odota, että kysymyksen sisältö on saapunut
    if (state.phase === "question" && question?.qid !== state.qid) return;
    const first = lastSeq.current === null;
    lastSeq.current = state.seq;
    stopMelodyRef.current?.();
    stopMelodyRef.current = null;
    stopFile();
    window.speechSynthesis?.cancel();
    switch (state.phase) {
      case "lobby":
        playMusic("aula");
        break;
      case "round":
        stopMusic();
        sfx.whoosh();
        setTimeout(() => speak(`${state.roundTitle}. ${state.roundSubtitle || ""}`), 600);
        break;
      case "question": {
        if (first) break;
        sfx.questionStart();
        const hasAudio = question?.audio || question?.hasMelody;
        if (hasAudio) {
          stopMusic();
          // pieni viive, jotta kysymys ehtii näkyä
          setTimeout(() => playQuestionAudio(), 900);
        } else {
          playMusic("miettiminen");
          setTimeout(() => question && speak(question.text), 700);
        }
        break;
      }
      case "reveal":
        stopMusic();
        sfx.reveal();
        break;
      case "scoreboard":
        sfx.drumroll(1.2);
        break;
      case "final":
        // Finaalin äänet ajoittaa Final-näkymä itse julkistusten tahdissa
        stopMusic();
        break;
    }
  }, [started, isDriver, state, question, playQuestionAudio]);

  // Tikitys viimeiset 5 sekuntia
  const remaining =
    state?.phase === "question" && state.startedAt && state.durationMs
      ? state.startedAt + state.durationMs - now
      : 0;
  const secLeft = Math.ceil(remaining / 1000);
  const lastTick = useRef<number>(-1);
  useEffect(() => {
    if (!started || !isDriver || state?.phase !== "question") return;
    if (secLeft !== lastTick.current) {
      lastTick.current = secLeft;
      if (secLeft <= 5 && secLeft >= 1) sfx.tick(secLeft <= 3);
      if (secLeft === 0) {
        stopMusic();
        sfx.timeUp();
      }
    }
  }, [secLeft, started, isDriver, state?.phase]);

  // Vastausten "pop"
  const lastCount = useRef(0);
  useEffect(() => {
    if (!started || !isDriver) return;
    if (answeredCount > lastCount.current && state?.phase === "question") sfx.pop();
    lastCount.current = answeredCount;
  }, [answeredCount, started, isDriver, state?.phase]);

  // Automaattinen paljastus: aika loppui tai kaikki vastasivat
  useEffect(() => {
    if (!isDriver || !driver || state?.phase !== "question" || !state.startedAt) return;
    const allAnswered = playerCount > 0 && answeredCount >= playerCount;
    const wait = allAnswered ? 1200 : Math.max(0, remaining + 600);
    const t = setTimeout(() => run(() => driver.reveal()), wait);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isDriver, driver, state?.phase, state?.startedAt, state?.seq, answeredCount, playerCount]);

  // ----- Komennot (näppäimistö + kaukosäädin) -----
  const [, force] = useState(0);
  const exec = useCallback(
    (cmd: string, fromRemote = false) => {
      if (!driver) return;
      switch (cmd) {
        case "next":
          return run(() => driver.next());
        case "reveal":
          return run(() => driver.reveal());
        case "replay":
          return playQuestionAudio();
        case "speak":
          if (question && state?.phase === "question") speak(question.text);
          return;
        case "music":
          setMusicMuted(!isMusicMuted());
          if (!isMusicMuted() && state?.phase === "lobby") playMusic("aula");
          force((x) => x + 1);
          return;
        case "speech":
          setSpeech(!isSpeechOn());
          force((x) => x + 1);
          return;
        case "reset":
          // kaukosäädin kysyy vahvistuksen itse
          if (fromRemote || confirm("Nollataanko koko show-peli? Pisteet poistetaan.")) run(() => driver.reset());
          return;
      }
    },
    [driver, run, playQuestionAudio, question, state?.phase]
  );

  useEffect(() => {
    if (!isDriver) return;
    const onKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement)?.tagName === "INPUT" || (e.target as HTMLElement)?.tagName === "TEXTAREA") return;
      if (e.key === " " || e.key === "ArrowRight") {
        e.preventDefault();
        exec("next");
      } else if (e.key === "Enter") exec("reveal");
      else if (e.key === "r" || e.key === "R") exec("replay");
      else if (e.key === "m" || e.key === "M") exec("music");
      else if (e.key === "t" || e.key === "T") exec("speech");
      else if (e.key === "f" || e.key === "F") document.documentElement.requestFullscreen?.();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isDriver, exec]);

  const lastControl = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    if (control === undefined) return;
    if (lastControl.current === undefined) {
      lastControl.current = control?.id ?? null; // ohita aloitushetken vanha komento
      return;
    }
    if (!control || control.id === lastControl.current) return;
    lastControl.current = control.id;
    if (isDriver) exec(control.cmd, true);
  }, [control, isDriver, exec]);

  // ----- Näkymä -----
  const joinUrl =
    typeof window !== "undefined"
      ? `${window.location.origin}/pelaa${db?.kind === "local" ? "?local=1" : ""}`
      : "";

  if (error) return <Center>Yhteysvirhe: {error}</Center>;

  if (!started) {
    return (
      <Center>
        <Snow />
        <h1 className="text-6xl font-bold mb-10">Pikkujoulupeli: Showtime</h1>
        {!host.isHost && !host.checking && (
          <form
            className="flex gap-3 mb-6"
            onSubmit={async (e) => {
              e.preventDefault();
              await host.login(keyInput);
            }}
          >
            <input
              type="password"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="Juontaja-avain"
              className="rounded-xl px-5 py-3 text-xl text-yotaivas"
            />
            <button className="rounded-xl bg-perameri px-6 py-3 text-xl font-bold">Kirjaudu</button>
          </form>
        )}
        {host.error && <p className="text-puolukka mb-4">{host.error}</p>}
        <button
          onClick={async () => {
            await unlockAudio();
            setStarted(true);
            if (host.isHost) claimDriver();
          }}
          disabled={!db}
          className="rounded-2xl bg-hilla px-10 py-5 text-3xl font-bold shadow-xl hover:scale-105 transition disabled:opacity-40"
        >
          {host.isHost ? "Käynnistä show" : "Näytä ilman ohjausta"}
        </button>
        {db?.kind === "local" && <p className="mt-6 text-jakala">Paikallinen testitila (?local=1)</p>}
      </Center>
    );
  }

  const phase = state?.phase || "lobby";

  return (
    <div className="show-bg relative min-h-screen w-full overflow-hidden text-white">
      <Snow count={phase === "final" ? 140 : 50} />
      <AnimatePresence mode="wait">
        <motion.main
          key={`${phase}-${state?.index ?? 0}`}
          initial={{ opacity: 0, y: 30 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -30 }}
          transition={{ duration: 0.45 }}
          className="relative z-10 flex min-h-screen flex-col px-[5vw] py-[4vh]"
        >
          {phase === "lobby" && <Lobby db={db} players={players} joinUrl={joinUrl} />}
          {phase === "round" && state && <RoundIntro state={state} />}
          {phase === "question" && state && question && (
            <QuestionView
              q={question}
              remaining={remaining}
              total={state.durationMs || 20000}
              answered={answeredCount}
              players={playerCount}
              showCount={host.isHost}
            />
          )}
          {phase === "reveal" && question && reveal && <RevealView q={question} r={reveal} />}
          {phase === "scoreboard" && (
            <Scoreboard scores={scores} roundTitle={state?.roundTitle} sound={isDriver} />
          )}
          {phase === "final" && <Final scores={scores} sound={isDriver} />}
        </motion.main>
      </AnimatePresence>

      {host.isHost && (
        <HostBar
          isDriver={isDriver}
          onClaim={claimDriver}
          exec={exec}
          state={state}
          hasContent={!!content?.rounds?.length}
          totalQuestions={flatten(content ?? null).length}
          onUpload={async (c) => {
            if (!db) return;
            await db.set("private/show", c);
            setToast(`Ladattu ${flatten(c).length} kysymystä`);
            setTimeout(() => setToast(null), 3000);
          }}
          joinUrl={joinUrl}
        />
      )}
      {started && (
        <div className="pointer-events-none fixed bottom-20 left-1/2 z-40 -translate-x-1/2">
          <EventBanner db={db} big />
        </div>
      )}
      {started && <FeedToasts feed={feed} sound={isDriver} nameOf={names.nameOf} />}
      {toast && (
        <div className="fixed left-1/2 top-6 z-50 -translate-x-1/2 rounded-xl bg-puolukka px-6 py-3 text-xl font-bold">
          {toast}
        </div>
      )}
    </div>
  );
}

function Center({ children }: { children: React.ReactNode }) {
  return (
    <div className="show-bg flex min-h-screen flex-col items-center justify-center p-8 text-center text-white">
      {children}
    </div>
  );
}

function Lobby({ db, players, joinUrl }: { db: Backend | null; players: Record<string, Player> | null | undefined; joinUrl: string }) {
  const avatars = useValue<Record<string, string>>(db, "avatars");
  const spots = useValue<Record<string, LobbySpot>>(db, "lobby");
  const drawings = useValue<Record<string, string>>(db, "drawings");
  const list = Object.entries(players || {}).sort((a, b) => (a[1].joinedAt || 0) - (b[1].joinedAt || 0));
  const display = joinUrl.replace(/^https?:\/\//, "");
  return (
    <div className="grid flex-1 grid-cols-[auto_1fr] gap-[4vw]">
      <div className="flex flex-col items-center justify-center gap-6 self-center rounded-3xl bg-white/10 p-8 backdrop-blur">
        <Qr url={joinUrl} size={340} />
        <div className="text-center">
          <div className="text-xl opacity-70">Liity puhelimella</div>
          <div className="text-3xl font-bold">{display}</div>
        </div>
      </div>
      <div className="flex min-h-0 flex-col">
        <div className="text-2xl uppercase tracking-[0.3em] text-hilla">Oulu2026</div>
        <h1 className="mb-3 text-[5.5vw] font-black leading-none">Pikkujoulupeli</h1>
        <div className="mb-3 text-3xl">
          <span className="font-bold text-hilla">{list.length}</span> pelaajaa mukana
          <div className="text-xl opacity-60">{list.length > 0 ? "Liikuta kuvaasi puhelimella ja paina Hyppää!" : "Ensimmäinen liittyjä pääsee näyttämölle"}</div>
        </div>
        {/* Näyttämö: kuvat ilman nimiä tai tunnisteita, ks. lib/show/avatars.ts */}
        <div className="relative min-h-[40vh] flex-1 rounded-[2rem] border-2 border-white/10 bg-white/[0.03]">
          <AnimatePresence>
            {list.map(([uid]) => (
              <LobbyAvatar key={uid} uid={uid} avatarId={avatars?.[uid]} drawing={drawings?.[uid]} spot={spots?.[uid]} />
            ))}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

function LobbyAvatar({ uid, avatarId, drawing, spot }: { uid: string; avatarId?: string; drawing?: string; spot?: LobbySpot }) {
  const a = avatarOf(avatarId, uid, drawing);
  const p = spot && Number.isFinite(spot.x) ? spot : defaultSpot(uid);
  // Hyppy vain, jos se tapahtui tämän näkymän aikana (ei vanhoja hyppyjä sivun latauksessa)
  const [mountedAt] = useState(() => Date.now());
  const jumpKey = spot?.j && spot.j > mountedAt - 2000 ? spot.j : 0;
  const bob = useMemo(() => 2 + ((uid.charCodeAt(uid.length - 1) || 0) % 10) / 5, [uid]);
  return (
    <motion.div
      className="absolute"
      style={{ x: "-50%", y: "-50%" }}
      initial={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, scale: 0, opacity: 0 }}
      animate={{ left: `${p.x * 100}%`, top: `${p.y * 100}%`, scale: 1, opacity: 1 }}
      exit={{ scale: 0, opacity: 0 }}
      transition={{ type: "spring", stiffness: 120, damping: 16 }}
    >
      <motion.div animate={{ y: [0, -8, 0] }} transition={{ duration: bob, repeat: Infinity, ease: "easeInOut" }}>
        <motion.div
          key={jumpKey}
          animate={jumpKey ? { y: [0, -70, 0], rotate: [0, -12, 12, 0], scale: [1, 1.25, 1] } : undefined}
          transition={{ duration: 0.6, ease: "easeOut" }}
        >
          <motion.div key={a.img ? a.img.length : a.id} initial={{ rotateY: 90 }} animate={{ rotateY: 0 }} transition={{ duration: 0.35 }}>
            <Avatar a={a} className="w-[9vmin] text-[9vmin]" />
          </motion.div>
        </motion.div>
      </motion.div>
    </motion.div>
  );
}

function RoundIntro({ state }: { state: ShowState }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center text-center">
      <motion.div
        initial={{ scale: 0.6, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 90, damping: 12, delay: 0.2 }}
        className="mb-4 text-3xl uppercase tracking-[0.4em] text-hilla"
      >
        Kierros {state.roundIndex + 1}
      </motion.div>
      <motion.h1
        initial={{ y: 60, opacity: 0 }}
        animate={{ y: 0, opacity: 1 }}
        transition={{ delay: 0.5, duration: 0.6 }}
        className="text-[8vw] font-black leading-none"
      >
        {state.roundTitle}
      </motion.h1>
      {state.roundSubtitle && (
        <motion.p
          initial={{ opacity: 0 }}
          animate={{ opacity: 0.8 }}
          transition={{ delay: 1.1 }}
          className="mt-8 max-w-4xl text-3xl"
        >
          {state.roundSubtitle}
        </motion.p>
      )}
    </div>
  );
}

function QuestionHeader({ q }: { q: PublicQuestion }) {
  return (
    <div className="mb-[3vh] flex items-center gap-4 text-2xl">
      <span className="rounded-full bg-white/10 px-4 py-1">{q.roundTitle}</span>
      <span className="opacity-60">
        Kysymys {q.number}/{q.total}
      </span>
      {q.double && <span className="rounded-full bg-puolukka px-4 py-1 font-bold">TUPLAPISTEET</span>}
    </div>
  );
}

function QuestionView({
  q,
  remaining,
  total,
  answered,
  players,
  showCount,
}: {
  q: PublicQuestion;
  remaining: number;
  total: number;
  answered: number;
  players: number;
  showCount: boolean;
}) {
  const manyOptions = (q.options?.length || 0) > 6;
  return (
    <div className="flex flex-1 flex-col">
      <QuestionHeader q={q} />
      <div className="flex items-start gap-8">
        <h1 className="flex-1 text-[3.6vw] font-bold leading-tight">{q.text}</h1>
        <div className="flex flex-col items-center gap-2">
          <CountdownRing remainingMs={remaining} totalMs={total} size={160} />
          {showCount && (
            <div className="text-xl tabular-nums opacity-80">
              {answered}/{players} vastannut
            </div>
          )}
        </div>
      </div>

      {(q.audio || q.hasMelody) && <Equalizer />}
      {q.image && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={q.image} alt="" className="mx-auto my-4 max-h-[35vh] rounded-2xl" />
      )}

      <div className="mt-auto">
        {q.type === "choice" || (q.type === "vote" && !manyOptions) ? (
          <div className="grid grid-cols-2 gap-5">
            {q.options?.map((o, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, y: 20 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: 0.3 + i * 0.1 }}
                className="flex items-center gap-5 rounded-2xl px-6 py-6 text-[2.2vw] font-semibold"
                style={{ background: COLORS[i % COLORS.length] }}
              >
                <span className="text-4xl opacity-80">{["▲", "◆", "●", "■", "★", "✚"][i % 6]}</span>
                {o}
              </motion.div>
            ))}
          </div>
        ) : null}
        {q.type === "vote" && manyOptions && (
          <div className="flex flex-wrap gap-3">
            {q.options?.map((o, i) => (
              <span key={i} className="rounded-full bg-white/10 px-5 py-2 text-2xl">
                {o}
              </span>
            ))}
          </div>
        )}
        {q.type === "order" && (
          <div>
            {q.orderHint && <div className="mb-4 text-2xl text-jakala">{q.orderHint}</div>}
            <div className="grid grid-cols-2 gap-4">
              {q.items?.map((it, i) => (
                <div key={i} className="flex items-center gap-4 rounded-2xl bg-white/10 px-6 py-5 text-[2vw] font-semibold">
                  <OptionBadge i={i} className="h-12 w-12 text-2xl" />
                  {it}
                </div>
              ))}
            </div>
          </div>
        )}
        {q.type === "closest" && (
          <div className="flex items-center justify-center gap-6 py-10 text-[4vw] font-black text-jakala">
            <span>🔢</span> Kirjoita arvauksesi puhelimeen{q.unit ? ` (${q.unit})` : ""}
          </div>
        )}
      </div>
    </div>
  );
}

function Equalizer() {
  return (
    <div className="my-6 flex items-end justify-center gap-2" aria-label="Ääni soi">
      {Array.from({ length: 14 }).map((_, i) => (
        <motion.span
          key={i}
          className="w-4 rounded-full bg-hilla"
          animate={{ height: [12, 40 + ((i * 37) % 60), 18, 70 - ((i * 13) % 40), 12] }}
          transition={{ duration: 1.2 + (i % 4) * 0.2, repeat: Infinity, ease: "easeInOut" }}
        />
      ))}
      <span className="ml-4 text-4xl">Kuuntele!</span>
    </div>
  );
}

function RevealView({ q, r }: { q: PublicQuestion; r: Reveal }) {
  const max = Math.max(1, ...(r.counts || [0]));
  return (
    <div className="flex flex-1 flex-col">
      <QuestionHeader q={q} />
      <h1 className="mb-8 text-[3vw] font-bold leading-tight">{q.text}</h1>

      {(q.type === "choice" || q.type === "vote") && (
        <div className={cn("grid gap-4", (q.options?.length || 0) > 6 ? "grid-cols-3" : "grid-cols-1")}>
          {(q.options || [])
            .map((o, i) => ({ o, i, c: r.counts?.[i] || 0 }))
            .filter((x) => (q.options!.length > 6 ? x.c > 0 || r.correctIndexes?.includes(x.i) : true))
            .sort((a, b) => (q.options!.length > 6 ? b.c - a.c : 0))
            .slice(0, 12)
            .map(({ o, i, c }) => {
              const ok = r.correctIndexes?.includes(i);
              return (
                <div key={i} className={cn("relative overflow-hidden rounded-2xl bg-white/5 transition", !ok && "opacity-40")}>
                  <motion.div
                    initial={{ width: 0 }}
                    animate={{ width: `${(c / max) * 100}%` }}
                    transition={{ duration: 1, delay: 0.3 }}
                    className="absolute inset-y-0 left-0"
                    style={{ background: COLORS[i % COLORS.length] }}
                  />
                  <div className="relative flex items-center gap-4 px-6 py-4 text-[2vw] font-semibold">
                    {ok && <span>✅</span>}
                    <span className="flex-1">{o}</span>
                    <span className="tabular-nums">{c}</span>
                  </div>
                </div>
              );
            })}
        </div>
      )}
      {q.type === "vote" && (
        <p className="mt-6 text-2xl text-jakala">
          {r.correctIndexes?.length ? "Enemmistön kanssa samaa mieltä olleet saivat 500 pistettä." : "Kukaan ei äänestänyt."}
        </p>
      )}

      {q.type === "closest" && (
        <div className="flex flex-1 flex-col items-center justify-center gap-8">
          <motion.div
            initial={{ scale: 0.3, opacity: 0 }}
            animate={{ scale: 1, opacity: 1 }}
            transition={{ type: "spring", stiffness: 120, damping: 10 }}
            className="text-[9vw] font-black tabular-nums text-hilla"
          >
            {r.correctValue?.toLocaleString("fi-FI")} <span className="text-[3vw]">{r.unit}</span>
          </motion.div>
          <div className="flex w-full max-w-4xl flex-col gap-3">
            {(r.closest || []).map((c, i) => (
              <motion.div
                key={i}
                initial={{ opacity: 0, x: -40 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: 0.8 + i * 0.3 }}
                className="flex items-center gap-4 rounded-2xl bg-white/10 px-6 py-3 text-3xl"
              >
                <span>{["🥇", "🥈", "🥉"][i]}</span>
                <span className="flex-1 font-semibold">{c.name}</span>
                <span className="tabular-nums opacity-80">{c.value.toLocaleString("fi-FI")}</span>
                <span className="w-32 text-right font-bold text-jakala">+{c.points}</span>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {q.type === "order" && (
        <div className="flex flex-col gap-3">
          {(r.correctOrder || []).map((it, i) => (
            <motion.div
              key={i}
              initial={{ opacity: 0, x: -40 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ delay: 0.3 + i * 0.25 }}
              className="flex items-center gap-5 rounded-2xl bg-white/10 px-6 py-4 text-[2.2vw] font-semibold"
            >
              <span className="w-12 text-hilla">{i + 1}.</span>
              {it}
            </motion.div>
          ))}
          <p className="mt-4 text-2xl text-jakala">
            Täysin oikein: {r.fullyCorrect || 0}/{r.answered} vastaajaa
          </p>
        </div>
      )}

      <div className="mt-auto flex items-end justify-between gap-6 pt-6 text-2xl">
        {r.fact ? <p className="max-w-[70%] rounded-2xl bg-white/10 px-6 py-4">💡 {r.fact}</p> : <span />}
        {r.fastest && (
          <p className="text-right">
            ⚡ Nopein oikea: <b>{r.fastest.name}</b> ({(r.fastest.ms / 1000).toFixed(1)} s)
          </p>
        )}
      </div>
    </div>
  );
}

/** Välitilanne: rivit järjestyvät uudelleen ja perään nostetaan kärkikahinan tarinat */
function Scoreboard({ scores, roundTitle, sound }: { scores: Record<string, PlayerScore> | null | undefined; roundTitle?: string; sound: boolean }) {
  const stories = useMemo(() => storylines(scores), [scores]);
  const [shown, setShown] = useState(0);
  useEffect(() => {
    setShown(0);
    const ts = stories.map((_, i) =>
      setTimeout(() => {
        setShown(i + 1);
        if (sound) (i === 0 && stories[0].big ? sfx.reveal : sfx.pop)();
      }, 3000 + i * 1100)
    );
    return () => ts.forEach(clearTimeout);
  }, [stories, sound]);
  return (
    <div className="flex flex-1 flex-col items-center">
      <motion.h2
        initial={{ scale: 0.8, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ type: "spring", stiffness: 160, damping: 14 }}
        className="mb-6 text-center text-5xl font-black"
      >
        Tilanne{roundTitle ? ` ${roundTitle} -kierroksen jälkeen` : ""}
      </motion.h2>
      <div className="flex w-full max-w-6xl flex-1 items-start gap-8">
        <div className="min-w-0 flex-1">
          <Leaderboard scores={scores} limit={10} />
        </div>
        <div className="flex w-[30%] shrink-0 flex-col gap-4">
          <AnimatePresence>
            {stories.slice(0, shown).map((st) => (
              <motion.div
                key={st.key}
                initial={{ x: 120, opacity: 0, rotate: 4 }}
                animate={{ x: 0, opacity: 1, rotate: 0 }}
                transition={{ type: "spring", stiffness: 160, damping: 15 }}
                className={cn("rounded-3xl p-5 shadow-2xl", st.big ? "bg-hilla" : "bg-white/15 backdrop-blur")}
              >
                <div className="text-sm font-bold uppercase tracking-[0.2em] opacity-80">{st.kicker}</div>
                <div className="mt-1 text-3xl font-black leading-tight">{st.title}</div>
                {st.sub && <div className="mt-1 text-xl opacity-85">{st.sub}</div>}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}

type Story = { key: string; kicker: string; title: string; sub?: string; big?: boolean };

/** Poimii pistetilanteesta kiinnostavimmat käänteet */
function storylines(scores: Record<string, PlayerScore> | null | undefined): Story[] {
  const rows = Object.entries(scores || {}).map(([uid, r]) => ({ uid, ...r }));
  if (rows.length < 2) return [];
  const now = rows.slice().sort((a, b) => b.total - a.total);
  const before = rows.slice().sort((a, b) => b.prevTotal - a.prevTotal);
  const out: Story[] = [];
  const leader = now[0];
  if (before[0].prevTotal > 0 && before[0].uid !== leader.uid && leader.total > now[1].total)
    out.push({ key: "lead", kicker: "Uusi kärki!", title: `👑 ${leader.name}`, sub: `ohitti pelaajan ${before[0].name}`, big: true });
  const gap = leader.total - now[1].total;
  if (gap <= 400)
    out.push({
      key: "gap",
      kicker: "Kärkikahina",
      title: gap === 0 ? "Tasapisteet kärjessä!" : `Ero vain ${gap.toLocaleString("fi-FI")} p`,
      sub: `${leader.name} vs. ${now[1].name}`,
      big: !out.length,
    });
  else if (leader.total > 0) out.push({ key: "lead2", kicker: "Kärjessä", title: leader.name, sub: `etumatkaa ${gap.toLocaleString("fi-FI")} p` });
  const climber = rows.filter((r) => r.prevRank && r.prevRank - r.rank >= 2).sort((a, b) => b.prevRank - b.rank - (a.prevRank - a.rank))[0];
  if (climber) out.push({ key: "climb", kicker: "Päivän kiipijä", title: `▲${climber.prevRank - climber.rank} ${climber.name}`, sub: `nyt sijalla ${climber.rank}` });
  const hot = rows.filter((r) => r.streak >= 3).sort((a, b) => b.streak - a.streak)[0];
  if (hot) out.push({ key: "hot", kicker: "Liekeissä", title: `🔥 ${hot.name}`, sub: `${hot.streak} oikein putkeen` });
  return out.slice(0, 3);
}

/** Finaali: sijat 10–4 vauhdilla, sitten 3., 2. ja rumpujen jälkeen voittaja */
function Final({ scores, sound }: { scores: Record<string, PlayerScore> | null | undefined; sound: boolean }) {
  const sorted = Object.values(scores || {}).sort((a, b) => b.total - a.total);
  const rest = sorted.slice(3, 10).reverse(); // 10. → 4.
  const T_REST = 900;
  const T3 = T_REST + rest.length * 450 + 1200;
  const T2 = T3 + 2600;
  const T1 = T2 + 4200;
  const [stage, setStage] = useState(0);
  const [restShown, setRestShown] = useState(0);
  useEffect(() => {
    const ts: ReturnType<typeof setTimeout>[] = [];
    rest.forEach((_, i) => ts.push(setTimeout(() => { setRestShown(i + 1); if (sound) sfx.pop(); }, T_REST + i * 450)));
    ts.push(setTimeout(() => { setStage(1); if (sound) sfx.reveal(); }, T3));
    ts.push(setTimeout(() => { setStage(2); if (sound) sfx.reveal(); }, T2));
    ts.push(setTimeout(() => { setStage(3); if (sound) sfx.drumroll(3); }, T2 + 1200));
    ts.push(setTimeout(() => { setStage(4); if (sound) sfx.fanfare(); }, T1));
    return () => ts.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sound]);

  const podium = [
    { p: sorted[1], h: "30vh", place: 2, show: stage >= 2, color: "#D4D1C6" },
    { p: sorted[0], h: "38vh", place: 1, show: stage >= 4, color: "#F06721" },
    { p: sorted[2], h: "22vh", place: 3, show: stage >= 1, color: "#C882A0" },
  ];
  const heading = stage >= 4 ? "Show-pelin voittaja!" : stage === 3 ? "Ja voittaja on…" : stage >= 1 ? "Mitalisijat" : "Show-pelin lopputulokset";
  return (
    <div className="relative flex flex-1 flex-col items-center">
      {stage >= 4 && <Confetti count={160} />}
      <AnimatePresence mode="wait">
        <motion.h1
          key={heading}
          initial={{ y: -30, opacity: 0, scale: 0.9 }}
          animate={{ y: 0, opacity: 1, scale: stage === 3 ? [1, 1.06, 1] : 1 }}
          exit={{ y: 30, opacity: 0 }}
          transition={stage === 3 ? { scale: { repeat: Infinity, duration: 0.6 } } : { type: "spring", stiffness: 160, damping: 14 }}
          className="mb-4 text-center text-6xl font-black"
        >
          {heading}
        </motion.h1>
      </AnimatePresence>

      {/* Sijat 4–10 */}
      <div className="flex min-h-[4.5rem] flex-wrap justify-center gap-3">
        {rest.slice(0, restShown).map((p, i) => (
          <motion.div
            key={p.name + i}
            initial={{ y: 30, opacity: 0, scale: 0.8 }}
            animate={{ y: 0, opacity: stage >= 1 ? 0.55 : 1, scale: 1 }}
            transition={{ type: "spring", stiffness: 200, damping: 16 }}
            className="flex items-center gap-2 rounded-2xl bg-white/10 px-4 py-2 text-2xl"
          >
            <span className="font-black text-jakala">{3 + rest.length - i}.</span>
            <span className="font-semibold">{p.name}</span>
            <span className="tabular-nums opacity-70">{p.total.toLocaleString("fi-FI")}</span>
          </motion.div>
        ))}
      </div>

      <div className="mt-auto flex w-full max-w-6xl items-end justify-center gap-6">
        {podium.map(({ p, h, place, show, color }) => (
          <div key={place} className="relative flex flex-1 flex-col items-center">
            {place === 1 && stage === 3 && (
              <motion.div
                className="absolute bottom-0 h-[70vh] w-[120%] rounded-t-full bg-gradient-to-t from-jakala/40 to-transparent blur-2xl"
                animate={{ opacity: [0.2, 0.7, 0.2] }}
                transition={{ repeat: Infinity, duration: 0.8 }}
              />
            )}
            {place === 1 && stage >= 4 && (
              <motion.div
                className="absolute bottom-0 h-[80vh] w-[140%] rounded-t-full bg-gradient-to-t from-hilla/60 via-jakala/25 to-transparent blur-2xl"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
              />
            )}
            <AnimatePresence>
              {show && p && (
                <motion.div
                  initial={{ opacity: 0, y: -80, scale: 0.3 }}
                  animate={{ opacity: 1, y: 0, scale: place === 1 ? 1.15 : 1 }}
                  transition={{ type: "spring", stiffness: 140, damping: 10 }}
                  className="relative mb-4 text-center"
                >
                  <motion.div
                    className={place === 1 ? "text-8xl" : "text-6xl"}
                    animate={place === 1 ? { rotate: [0, -8, 8, 0] } : undefined}
                    transition={{ repeat: Infinity, duration: 2, repeatDelay: 0.6 }}
                  >
                    {["🥇", "🥈", "🥉"][place - 1]}
                  </motion.div>
                  <div className={cn("font-black", place === 1 ? "text-6xl" : "text-4xl")}>{p.name}</div>
                  <div className="text-3xl font-bold tabular-nums opacity-90">
                    <CountUp from={0} to={p.total} duration={place === 1 ? 2 : 1.2} /> p
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
            <motion.div
              initial={{ height: "4vh" }}
              animate={{ height: show ? h : "4vh" }}
              transition={{ type: "spring", stiffness: 60, damping: 14 }}
              className="relative flex w-full items-start justify-center rounded-t-3xl pt-4 text-7xl font-black text-yotaivas shadow-2xl"
              style={{ background: color }}
            >
              {place}
            </motion.div>
          </div>
        ))}
      </div>
    </div>
  );
}

function HostBar({
  isDriver,
  onClaim,
  exec,
  state,
  hasContent,
  totalQuestions,
  onUpload,
  joinUrl,
}: {
  isDriver: boolean;
  onClaim: () => void;
  exec: (cmd: string) => void;
  state: ShowState | null | undefined;
  hasContent: boolean;
  totalQuestions: number;
  onUpload: (c: ShowContent) => Promise<void>;
  joinUrl: string;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const phase = state?.phase || "lobby";
  const nextLabel: Record<string, string> = {
    lobby: "Aloita",
    round: "Kysymys",
    question: "Paljasta",
    reveal: "Seuraava",
    scoreboard: "Jatka",
    final: "Valmis",
  };
  return (
    <div className="group fixed inset-x-0 bottom-0 z-40 flex justify-center pb-3">
      <div
        className={cn(
          "flex items-center gap-2 rounded-2xl bg-black/60 px-4 py-2 text-sm backdrop-blur transition",
          hasContent && isDriver ? "opacity-0 group-hover:opacity-100" : "opacity-100"
        )}
      >
        {!isDriver ? (
          <>
            <span className="opacity-70">Toinen näyttö ohjaa peliä.</span>
            <Btn onClick={onClaim}>Ota ohjaus</Btn>
          </>
        ) : (
          <>
            <span className="opacity-60">
              {PHASE_LABEL[phase]} · {state ? state.index + 1 : 0}/{totalQuestions}
            </span>
            <Btn onClick={() => exec("next")} primary>
              {nextLabel[phase]} ␣
            </Btn>
            <Btn onClick={() => exec("replay")}>Toista ääni R</Btn>
            <Btn onClick={() => exec("music")}>{isMusicMuted() ? "Musiikki pois" : "Musiikki päällä"} M</Btn>
            <Btn onClick={() => exec("speech")}>{isSpeechOn() ? "Puhe päällä" : "Puhe pois"} T</Btn>
            <Btn onClick={() => document.documentElement.requestFullscreen?.()}>Koko näyttö F</Btn>
            <Btn onClick={() => fileRef.current?.click()}>{hasContent ? "Vaihda kysymykset" : "⚠ Lataa kysymykset"}</Btn>
            <Btn onClick={() => window.open(joinUrl.replace("/pelaa", "/juonto"), "_blank")}>Kaukosäädin</Btn>
            <Btn onClick={() => exec("reset")}>Nollaa</Btn>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              className="hidden"
              onChange={async (e) => {
                const f = e.target.files?.[0];
                if (!f) return;
                try {
                  const c = JSON.parse(await f.text()) as ShowContent;
                  if (!Array.isArray(c.rounds)) throw new Error("rounds puuttuu");
                  await onUpload(c);
                } catch (err: any) {
                  alert("Virheellinen kysymystiedosto: " + err.message);
                }
                e.target.value = "";
              }}
            />
          </>
        )}
      </div>
    </div>
  );
}

function Btn({ children, onClick, primary }: { children: React.ReactNode; onClick: () => void; primary?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={cn("rounded-lg px-3 py-1.5 font-semibold transition hover:bg-white/20", primary ? "bg-hilla" : "bg-white/10")}
    >
      {children}
    </button>
  );
}

/** Torin tapahtumat (tökkäykset, kaupat, vedot) ponnahtavat isolle näytölle. */
function FeedToasts({ feed, sound, nameOf }: { feed: Record<string, FeedItem> | null | undefined; sound: boolean; nameOf: NameOf }) {
  const seen = useRef<Set<string> | null>(null);
  const [items, setItems] = useState<{ id: string; text: string }[]>([]);
  useEffect(() => {
    if (feed === undefined) return;
    const keys = Object.keys(feed || {});
    if (!seen.current) {
      seen.current = new Set(keys); // ei näytetä vanhoja
      return;
    }
    const fresh = keys.filter((k) => !seen.current!.has(k));
    fresh.forEach((k) => seen.current!.add(k));
    const show = fresh.map((k) => ({ id: k, text: feedText(feed![k], nameOf) })).filter((x) => !x.text.startsWith("📺"));
    if (!show.length) return;
    if (sound) show.some((x) => x.text.startsWith("🫵")) ? sfx.timeUp() : sfx.pop();
    setItems((cur) => [...cur, ...show].slice(-3));
    show.forEach((x) => setTimeout(() => setItems((cur) => cur.filter((c) => c.id !== x.id)), 7000));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [feed, sound]);
  return (
    <div className="pointer-events-none fixed right-6 top-6 z-40 flex w-[34vw] flex-col gap-3">
      <AnimatePresence>
        {items.map((x) => (
          <motion.div
            key={x.id}
            initial={{ opacity: 0, x: 80, scale: 0.9 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            exit={{ opacity: 0, x: 80 }}
            className={cn(
              "rounded-2xl px-6 py-4 text-2xl font-semibold shadow-2xl",
              x.text.startsWith("🫵") ? "bg-puolukka" : "bg-perameri"
            )}
          >
            {x.text}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>
  );
}
