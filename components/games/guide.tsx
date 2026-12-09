"use client";
// Pelin opas: näytetään kerran, kun pelaaja tulee show-pelin jälkeen päävalikkoon,
// ja sen voi avata uudelleen etusivulta. Diat vaihtuvat pyyhkäisemällä tai napeilla.
import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion, useReducedMotion, type PanInfo } from "framer-motion";
import { Icon, type IconName } from "@/components/brand/icons";
import { POKES_START } from "@/lib/games/market";
import { cn } from "@/lib/utils";

export const GUIDE_KEY = "guideSeen-v1";

export function guideSeen() {
  try {
    return !!localStorage.getItem(GUIDE_KEY);
  } catch {
    return true;
  }
}

type Slide = {
  key: string;
  bg: string;
  kicker: string;
  title: string;
  art: React.ReactNode;
  points: { icon: IconName; text: React.ReactNode }[];
};

export function Guide({ nick, handle, onClose }: { nick: string; handle: string; onClose: () => void }) {
  const reduce = useReducedMotion();
  const [[i, dir], setPage] = useState<[number, number]>([0, 0]);

  const slides: Slide[] = [
    {
      key: "alku",
      bg: "from-perameri to-yotaivas",
      kicker: "Show on ohi",
      title: "Nyt alkaa varsinainen peli",
      art: <ArtClock />,
      points: [
        { icon: "aika", text: <>Muita pelejä voi pelata <b>tänään klo 23.59</b> asti. Pelaa omaan tahtiin koko illan.</> },
        { icon: "tulokset", text: <>Kaikki pisteet, show-pelin pisteet mukaan lukien, lasketaan yhteen samaan tulostauluun.</> },
        { icon: "lahja", text: <>Parhaat palkitaan <b>maanantaina</b>.</> },
      ],
    },
    {
      key: "nimimerkki",
      bg: "from-kanerva/80 to-yotaivas",
      kicker: "Tärkein sääntö",
      title: "Nimimerkkisi on salaisuus",
      art: <ArtNick nick={nick} handle={handle} />,
      points: [
        { icon: "piilossa", text: <>Muut näkevät sinut vain tunnuksena <b>{handle}</b>. Nimimerkkisi <b>{nick}</b> tiedät vain sinä.</> },
        { icon: "saldovapaa", text: <>Joka tietää nimimerkkisi, voi <b>tökätä sinut 15 minuutin saldovapaalle</b>. Saldovapaalla et voi pelata etkä käydä kauppaa.</> },
        { icon: "nakyy", text: <><b>Top-10</b> näkyy kaikille. Tarjous tai veto kertoo nimimerkkisi vastapuolelle, ja salaisessa tehtävässä opitte toistenne nimimerkit.</> },
      ],
    },
    {
      key: "tori",
      bg: "from-hilla/80 to-yotaivas",
      kicker: "Tori",
      title: "Tökkää, käy kauppaa ja lyö vetoa",
      art: <ArtPoke />,
      points: [
        { icon: "tehtava", text: <>Sinulla on aluksi <b>{POKES_START} tökkäystä</b>. Väärä nimimerkkiarvaus maksaa 25 p.</> },
        { icon: "poliisi", text: <>Saldovapaan jälkeen pelaaja on 15 minuuttia suojassa uusilta tökkäyksiltä.</> },
        { icon: "tori", text: <>Vaihda pisteitä ja tökkäyksiä, lyö vetoa tai laita palkkio jonkun päähän. Torilla voi voittaa tai hävitä enintään 2 000 p.</> },
      ],
    },
    {
      key: "pelit",
      bg: "from-metsa to-yotaivas",
      kicker: "Pistepelit",
      title: "Kerää pisteitä omaan tahtiin",
      art: <ArtGames />,
      points: [
        { icon: "soolo", text: <><b>Soolovisa:</b> 10 kysymystä ja vain yksi yritys. Nopeus palkitaan.</> },
        { icon: "haaste", text: <><b>Kaksintaistelu:</b> haasta 1–3 kaveria. Viidestä ensimmäisestä pelistäsi lasketaan kolme parasta, sen jälkeen voit pelata harjoituspelejä.</> },
        { icon: "pulmat", text: <><b>Joulupulmat</b> ja <b>Sanapaja</b>: arvoituksia, sanasekoituksia ja sanahaku. Vihje puolittaa pisteet.</> },
      ],
    },
    {
      key: "liike",
      bg: "from-puolukka/80 to-yotaivas",
      kicker: "Liiku ja tutustu",
      title: "Pelit, joissa pitää nousta tuolilta",
      art: <ArtHunt />,
      points: [
        { icon: "tonttu", text: <><b>Tonttujahti:</b> etsi piilotetut QR-tontut ja skannaa ne. Kunkin tontun nopein skannaaja saa eniten pisteitä: ensimmäinen 500 p, seuraavat vähemmän.</> },
        { icon: "tehtava", text: <><b>Salainen tehtävä:</b> etsi kohteesi vihjeen avulla ja pyydä häneltä hänen salainen koodinsa. Molemmat saavat pisteitä.</> },
        { icon: "kipina", text: <>Pidä silmät auki: jokaisessa tontussa on myös <b>salaisuus</b>.</> },
      ],
    },
    {
      key: "yhdessa",
      bg: "from-perameri to-kanerva/60",
      kicker: "Yhdessä",
      title: "Juttele, kiitä ja nauti illasta",
      art: <ArtChat />,
      points: [
        { icon: "chat", text: <><b>Chat</b> on kaikille yhteinen. Siellä kuulemma tapahtuu muutakin kuin juttelua…</> },
        { icon: "peukut", text: <><b>Piilokiitoksella</b> voit kiittää työkaveria nimettömänä. Lämpimin tonttu palkitaan.</> },
        { icon: "noppa", text: <><b>Juttunoppa</b> keksii sinulle seuraavan keskustelukumppanin ja aiheen.</> },
      ],
    },
  ];

  const last = slides.length - 1;
  const go = useCallback((d: number) => setPage(([p]) => [Math.max(0, Math.min(last, p + d)), d]), [last]);
  const finish = useCallback(() => {
    try {
      localStorage.setItem(GUIDE_KEY, String(Date.now()));
    } catch {}
    onClose();
  }, [onClose]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") go(1);
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "Escape") finish();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, finish]);

  const s = slides[i];
  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x < -60 || info.velocity.x < -400) go(1);
    else if (info.offset.x > 60 || info.velocity.x > 400) go(-1);
  };

  return (
    <div className="fixed inset-0 z-[60] flex flex-col bg-yotaivas text-white" role="dialog" aria-modal="true" aria-label="Näin pelaat">
      <div className={cn("absolute inset-0 bg-gradient-to-b transition-colors duration-500", s.bg)} />

      {/* Yläpalkki: edistyminen ja ohitus */}
      <div className="relative z-10 mx-auto flex w-full max-w-lg items-center gap-3 px-4 pt-[calc(1rem+env(safe-area-inset-top))]">
        <div className="flex flex-1 gap-1.5">
          {slides.map((x, k) => (
            <button key={x.key} onClick={() => setPage([k, k > i ? 1 : -1])} aria-label={`Dia ${k + 1}`} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/20">
              <motion.div className="h-full bg-valkoinen" initial={false} animate={{ width: k <= i ? "100%" : "0%" }} transition={{ duration: 0.35 }} />
            </button>
          ))}
        </div>
        <button onClick={finish} className="text-sm font-semibold opacity-80">
          Ohita
        </button>
      </div>

      {/* Dia */}
      <div className="relative z-10 flex flex-1 overflow-hidden">
        <AnimatePresence initial={false} custom={dir} mode="popLayout">
          <motion.div
            key={s.key}
            custom={dir}
            variants={{
              enter: (d: number) => ({ x: reduce ? 0 : d >= 0 ? "60%" : "-60%", opacity: 0 }),
              center: { x: 0, opacity: 1 },
              exit: (d: number) => ({ x: reduce ? 0 : d >= 0 ? "-60%" : "60%", opacity: 0 }),
            }}
            initial="enter"
            animate="center"
            exit="exit"
            transition={{ type: "spring", stiffness: 260, damping: 30 }}
            drag="x"
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.25}
            onDragEnd={onDragEnd}
            className="mx-auto flex w-full max-w-lg touch-pan-y flex-col px-6 pt-4"
          >
            <div className="flex h-[34vh] min-h-[200px] items-center justify-center">{s.art}</div>
            <div className="text-xs font-bold uppercase tracking-[0.25em] text-jakala">{s.kicker}</div>
            <h2 className="mb-4 mt-1 text-3xl font-black leading-tight">{s.title}</h2>
            <ul className="flex flex-col gap-3">
              {s.points.map((p, k) => (
                <motion.li
                  key={k}
                  initial={reduce ? false : { opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ delay: 0.15 + k * 0.1 }}
                  className="flex gap-3 leading-snug"
                >
                  <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-white/15">
                    <Icon name={p.icon} className="h-4 w-4" />
                  </span>
                  <span className="opacity-95">{p.text}</span>
                </motion.li>
              ))}
            </ul>
          </motion.div>
        </AnimatePresence>
      </div>

      {/* Napit */}
      <div className="relative z-10 mx-auto flex w-full max-w-lg gap-3 px-6 pb-[calc(1.25rem+env(safe-area-inset-bottom))] pt-3">
        {i > 0 && (
          <button onClick={() => go(-1)} aria-label="Edellinen" className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15">
            <Icon name="nuoli" className="rotate-180" />
          </button>
        )}
        <button
          onClick={() => (i < last ? go(1) : finish())}
          className="flex h-14 flex-1 items-center justify-center gap-2 rounded-2xl bg-valkoinen text-lg font-black text-yotaivas active:scale-[0.98]"
        >
          {i < last ? "Seuraava" : "Aloitetaan!"}
          <Icon name="nuoli" />
        </button>
      </div>
    </div>
  );
}

// ---------------- Kuvitukset ----------------

const float = (delay = 0) => ({
  animate: { y: [0, -8, 0] },
  transition: { duration: 3, repeat: Infinity, ease: "easeInOut" as const, delay },
});

function Bubble({ icon, className, delay = 0, size = "h-16 w-16" }: { icon: IconName; className?: string; delay?: number; size?: string }) {
  return (
    <motion.span
      initial={{ scale: 0, rotate: -15 }}
      animate={{ scale: 1, rotate: 0 }}
      transition={{ type: "spring", stiffness: 260, damping: 15, delay }}
      className={cn("absolute", className)}
    >
      <motion.span {...float(delay)} className={cn("flex items-center justify-center rounded-3xl shadow-xl", size)}>
        <Icon name={icon} className="h-1/2 w-1/2" />
      </motion.span>
    </motion.span>
  );
}

function ArtClock() {
  return (
    <div className="relative h-48 w-64">
      <div className="absolute inset-0 flex items-center justify-center">
        <motion.div
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200, damping: 14 }}
          className="flex h-36 w-36 flex-col items-center justify-center rounded-full bg-valkoinen text-yotaivas shadow-2xl"
        >
          <Icon name="aika" className="h-10 w-10" />
          <div className="mt-1 text-2xl font-black">23.59</div>
          <div className="text-xs font-bold uppercase tracking-widest">tänään</div>
        </motion.div>
      </div>
      <Bubble icon="tulokset" className="left-0 top-2 [&>span]:bg-jakala [&>span]:text-yotaivas" size="h-14 w-14" delay={0.2} />
      <Bubble icon="lahja" className="bottom-0 right-0 [&>span]:bg-hilla" size="h-14 w-14" delay={0.35} />
    </div>
  );
}

function ArtNick({ nick, handle }: { nick: string; handle: string }) {
  const reduce = useReducedMotion();
  return (
    <div className="relative h-44 w-64" style={{ perspective: 900 }}>
      <motion.div
        className="absolute inset-x-4 top-4 h-32"
        style={{ transformStyle: "preserve-3d" }}
        animate={reduce ? undefined : { rotateY: [0, 0, 180, 180, 360] }}
        transition={{ duration: 6, times: [0, 0.3, 0.45, 0.8, 0.95], repeat: Infinity }}
      >
        <div className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl bg-valkoinen text-yotaivas shadow-2xl [backface-visibility:hidden]">
          <div className="text-xs font-bold uppercase tracking-widest opacity-60">Vain sinä näet</div>
          <div className="max-w-full truncate px-4 text-3xl font-black">{nick}</div>
        </div>
        <div
          className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl bg-yotaivas shadow-2xl ring-2 ring-white/20 [backface-visibility:hidden]"
          style={{ transform: "rotateY(180deg)" }}
        >
          <div className="text-xs font-bold uppercase tracking-widest opacity-60">Muut näkevät</div>
          <div className="text-3xl font-black">{handle}</div>
        </div>
      </motion.div>
      <Bubble icon="lukko" className="-right-1 -top-1 [&>span]:bg-hilla" size="h-14 w-14" delay={0.3} />
    </div>
  );
}

function ArtPoke() {
  const reduce = useReducedMotion();
  return (
    <div className="relative h-48 w-64">
      <motion.div
        className="absolute left-2 top-10 flex h-20 w-20 items-center justify-center rounded-3xl bg-valkoinen text-yotaivas shadow-xl"
        animate={reduce ? undefined : { x: [0, 70, 0] }}
        transition={{ duration: 1.8, repeat: Infinity, repeatDelay: 1, ease: "easeInOut" }}
      >
        <Icon name="tehtava" className="h-9 w-9" />
      </motion.div>
      <motion.div
        className="absolute right-2 top-10 flex h-20 w-20 items-center justify-center rounded-3xl bg-perameri shadow-xl"
        animate={reduce ? undefined : { rotate: [0, 0, -12, 12, 0], scale: [1, 1, 0.9, 0.9, 1] }}
        transition={{ duration: 2.8, times: [0, 0.3, 0.38, 0.46, 0.6], repeat: Infinity }}
      >
        <Icon name="saldovapaa" className="h-9 w-9" />
      </motion.div>
      <div className="absolute inset-x-0 bottom-2 text-center text-sm font-black uppercase tracking-widest text-jakala">15 min saldovapaa</div>
    </div>
  );
}

function ArtGames() {
  const items: { icon: IconName; cls: string }[] = [
    { icon: "soolo", cls: "bg-metsa" },
    { icon: "haaste", cls: "bg-hilla" },
    { icon: "pulmat", cls: "bg-puolukka" },
    { icon: "sanat", cls: "bg-perameri" },
  ];
  return (
    <div className="grid grid-cols-2 gap-3">
      {items.map((it, k) => (
        <motion.div
          key={it.icon}
          initial={{ scale: 0, rotate: k % 2 ? 12 : -12 }}
          animate={{ scale: 1, rotate: 0 }}
          transition={{ type: "spring", stiffness: 260, damping: 15, delay: 0.1 + k * 0.1 }}
        >
          <motion.div {...float(k * 0.3)} className={cn("flex h-20 w-20 items-center justify-center rounded-3xl shadow-xl ring-2 ring-white/10", it.cls)}>
            <Icon name={it.icon} className="h-9 w-9" />
          </motion.div>
        </motion.div>
      ))}
    </div>
  );
}

function ArtHunt() {
  const reduce = useReducedMotion();
  return (
    <div className="relative h-48 w-64">
      <div className="absolute left-1/2 top-1/2 flex h-32 w-32 -translate-x-1/2 -translate-y-1/2 items-center justify-center overflow-hidden rounded-3xl bg-valkoinen text-yotaivas shadow-2xl">
        <Icon name="tonttu" className="h-20 w-20" strokeWidth={1.6} />
        {!reduce && (
          <motion.div
            className="absolute inset-x-2 h-1 rounded-full bg-hilla shadow-[0_0_12px_2px] shadow-hilla"
            animate={{ top: ["12%", "86%", "12%"] }}
            transition={{ duration: 2.2, repeat: Infinity, ease: "easeInOut" }}
          />
        )}
      </div>
      <Bubble icon="tehtava" className="left-0 top-0 [&>span]:bg-kanerva [&>span]:text-yotaivas" size="h-14 w-14" delay={0.2} />
      <Bubble icon="kipina" className="bottom-0 right-0 [&>span]:bg-jakala [&>span]:text-yotaivas" size="h-14 w-14" delay={0.4} />
    </div>
  );
}

function ArtChat() {
  const lines = [
    { side: "left", w: "w-36", cls: "bg-white/20" },
    { side: "right", w: "w-28", cls: "bg-hilla" },
    { side: "left", w: "w-44", cls: "bg-white/20" },
  ];
  return (
    <div className="relative flex w-64 flex-col gap-2">
      {lines.map((l, k) => (
        <motion.div
          key={k}
          initial={{ opacity: 0, y: 14, scale: 0.9 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ delay: 0.2 + k * 0.35, type: "spring", stiffness: 260, damping: 18 }}
          className={cn("h-10 rounded-3xl", l.w, l.cls, l.side === "right" ? "self-end rounded-br-lg" : "rounded-bl-lg")}
        />
      ))}
      <Bubble icon="peukut" className="-right-2 -top-10 [&>span]:bg-puolukka" size="h-12 w-12" delay={1.2} />
      <Bubble icon="noppa" className="-bottom-12 left-6 [&>span]:bg-jakala [&>span]:text-yotaivas" size="h-12 w-12" delay={1.4} />
    </div>
  );
}
