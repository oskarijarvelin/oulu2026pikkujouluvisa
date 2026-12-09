"use client";
// Tutustumisnoppa: kolme tekstinoppaa (kenen kanssa, mitä, ja lopuksi). Ei pisteitä eikä kirjautumista,
// joten toimii myös juontajan isolla näytöllä. Puhelinta ravistamalla heität kaikki nopat.
import { useCallback, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Screen } from "@/components/games/common";
import { Icon, PageTitle } from "@/components/brand/icons";
import { cn } from "@/lib/utils";

const DICE: { name: string; cls: string; sides: string[] }[] = [
  {
    name: "Kenen kanssa?",
    cls: "bg-jakala text-yotaivas",
    sides: [
      "Joku, jota et vielä tunne",
      "Joku toisesta tiimistä",
      "Lähin ihminen vasemmalla",
      "Joku, jolla on jotain punaista",
      "Joku, jonka kanssa et ole jutellut tänä vuonna",
      "Joku, joka aloitti tänä vuonna",
      "Kolmas ihminen, jonka näet",
      "Joku, jolla on lasi kädessä",
    ],
  },
  {
    name: "Mitä?",
    cls: "bg-kanerva text-yotaivas",
    sides: [
      "Kertokaa paras joulumuistonne",
      "Etsikää kolme yhteistä asiaa",
      "Mikä oli vuotesi kohokohta?",
      "Lempipaikkanne Oulussa",
      "Mitä odotat vuodelta 2027?",
      "Paras ja huonoin joululahja ikinä",
      "Mikä on salainen taitosi?",
      "Mikä joulupöydän ruoka on yliarvostettu?",
      "Kerro asia, jota kukaan täällä ei tiedä sinusta",
      "Mikä kulttuurivuoden tapahtuma jäi mieleen?",
    ],
  },
  {
    name: "Ja lopuksi",
    cls: "bg-hilla",
    sides: ["Yhteiskuva! 📸", "High five ✋", "Keksikää yhteinen kättely", "Maljat 🥂", "Kumartakaa toisillenne", "Kehukaa toisianne"],
  },
];

const ROLL_MS = 1100;

function pick(n: number, not: number) {
  if (n < 2) return 0;
  let i;
  do i = Math.floor(Math.random() * n);
  while (i === not);
  return i;
}

export default function NoppaPage() {
  const reduce = useReducedMotion();
  const [vals, setVals] = useState<number[]>(() => DICE.map(() => -1));
  const [rolling, setRolling] = useState<boolean[]>(() => DICE.map(() => false));
  const [spins, setSpins] = useState<number[]>(() => DICE.map(() => 0));
  const [flicker, setFlicker] = useState<number[]>(() => DICE.map(() => 0));
  const timers = useRef<number[]>([]);

  const roll = useCallback(
    (which: number[]) => {
      if (which.some((d) => rolling[d])) return;
      navigator.vibrate?.(40);
      setRolling((r) => r.map((v, i) => v || which.includes(i)));
      setSpins((s) => s.map((v, i) => (which.includes(i) ? v + 1 : v)));
      const iv = window.setInterval(
        () => setFlicker((f) => f.map((v, i) => (which.includes(i) ? Math.floor(Math.random() * DICE[i].sides.length) : v))),
        90
      );
      timers.current.push(iv);
      which.forEach((d, k) => {
        window.setTimeout(
          () => {
            setVals((v) => v.map((x, i) => (i === d ? pick(DICE[d].sides.length, x) : x)));
            setRolling((r) => r.map((x, i) => (i === d ? false : x)));
            if (k === which.length - 1) window.clearInterval(iv);
          },
          reduce ? 0 : ROLL_MS + k * 250
        );
      });
    },
    [rolling, reduce]
  );

  useEffect(() => () => timers.current.forEach((t) => window.clearInterval(t)), []);

  // Ravistus heittää kaikki
  const rollAll = useRef(() => {});
  rollAll.current = () => roll(DICE.map((_, i) => i));
  useEffect(() => {
    let last = 0;
    const onMotion = (e: DeviceMotionEvent) => {
      const a = e.accelerationIncludingGravity;
      if (!a) return;
      const g = Math.sqrt((a.x || 0) ** 2 + (a.y || 0) ** 2 + (a.z || 0) ** 2);
      if (g > 25 && Date.now() - last > 2000) {
        last = Date.now();
        rollAll.current();
      }
    };
    window.addEventListener("devicemotion", onMotion);
    return () => window.removeEventListener("devicemotion", onMotion);
  }, []);

  const any = rolling.some(Boolean);
  const first = vals.every((v) => v < 0);

  return (
    <Screen back>
      <PageTitle icon="noppa">Juttunoppa</PageTitle>
      <p className="mb-5 opacity-80">
        Heitä nopat ja tee mitä ne sanovat. Napauta yksittäistä noppaa heittääksesi vain sen, tai ravista puhelinta.
      </p>

      <div className="mb-6 flex flex-col gap-4">
        {DICE.map((d, i) => {
          const shown = rolling[i] ? d.sides[flicker[i]] : vals[i] >= 0 ? d.sides[vals[i]] : "?";
          return (
            <button key={d.name} onClick={() => roll([i])} className="text-left" aria-label={`Heitä noppa: ${d.name}`}>
              <div className="mb-1 text-xs font-semibold uppercase tracking-widest opacity-75">{d.name}</div>
              <motion.div
                animate={reduce ? undefined : { rotateX: spins[i] * 720, scale: rolling[i] ? 0.94 : 1 }}
                transition={{ duration: ROLL_MS / 1000 + i * 0.25, ease: [0.2, 0.8, 0.3, 1] }}
                style={{ transformPerspective: 600 }}
                className={cn(
                  "flex min-h-[5.5rem] items-center justify-center rounded-3xl px-5 py-4 text-center text-2xl font-black leading-tight shadow-xl",
                  d.cls,
                  rolling[i] && "opacity-80"
                )}
              >
                {shown}
              </motion.div>
            </button>
          );
        })}
      </div>

      <button
        disabled={any}
        onClick={() => roll(DICE.map((_, i) => i))}
        className="w-full rounded-3xl bg-valkoinen py-4 text-2xl font-black text-yotaivas shadow-xl transition-transform active:scale-95 disabled:opacity-60"
      >
        <span className="inline-flex items-center gap-2">
          <Icon name="noppa" className="h-7 w-7" /> {any ? "Pyörii…" : first ? "Heitä nopat" : "Heitä uudelleen"}
        </span>
      </button>
    </Screen>
  );
}
