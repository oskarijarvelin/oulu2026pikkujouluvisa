"use client";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { animate, motion, useReducedMotion } from "framer-motion";
import { BottomNav } from "@/components/games/bottom-nav";
import { Guide, guideSeen } from "@/components/games/guide";
import { EventBanner, Inbox, JoinGate, feedText, fmtMs, useMyTimeout, useNames, type FeedItem } from "@/components/games/common";
import { pokesOf, type Market } from "@/lib/games/market";
import { useNow, useValue } from "@/lib/show/hooks";
import { buildRows, fmt } from "@/lib/games/leaderboard";
import { SCORES_LOCK_AT } from "@/lib/games/base";
import { PULMAT_TOTAL, SANAT_TOTAL, achievements, levelOf } from "@/lib/games/progress";
import { handleOf, type Profile } from "@/lib/games/names";
import { MISSION_FIND, MISSION_FOUND, type Mission } from "@/lib/games/social";
import type { SalatState } from "@/lib/games/chat";
import type { Player, ShowState } from "@/lib/show/types";
import type { Backend } from "@/lib/show/backend";
import { cn } from "@/lib/utils";
import { Icon, IconBadge, type IconName } from "@/components/brand/icons";

export default function Home() {
  return <JoinGate back={false}>{({ db, me }) => <Hub db={db} me={me} />}</JoinGate>;
}

/** Mitalien värit sijoille 1–3 */
const MEDAL_CLS = ["bg-jakala text-yotaivas", "bg-valkoinen text-yotaivas", "bg-hilla text-valkoinen"];

function Hub({ db, me }: { db: Backend; me: Profile }) {
  const router = useRouter();
  const players = useValue<Record<string, Player>>(db, "players");
  const scores = useValue<Record<string, Record<string, number>>>(db, "scores");
  const show = useValue<ShowState>(db, "show/state");
  const market = useValue<Market>(db, "market");
  const kudos = useValue<Record<string, unknown>>(db, `kudos/${db.uid}`);
  const kudosN = kudos ? Object.keys(kudos).length : 0;
  const pulmat = useValue<{ i?: number; solved?: Record<string, unknown> }>(db, `pulmat/${db.uid}`);
  const sanat = useValue<{ a?: number; found?: Record<string, unknown> }>(db, `sanat/${db.uid}`);
  const salat = useValue<SalatState>(db, `salat/${db.uid}`);
  const mission = useValue<Mission>(db, `missions/${db.uid}`);
  const hunt = useValue<Record<string, Record<string, number>>>(db, "hunt");
  const feed = useValue<Record<string, FeedItem>>(db, "feed");
  const jail = useMyTimeout(db);
  const names = useNames(db);
  const now = useNow(db, 1000);
  const [code, setCode] = useState("");
  // Opas näytetään kerran, kun pelaaja tulee show-pelin jälkeen ensimmäistä kertaa päävalikkoon
  const [guide, setGuide] = useState(false);
  useEffect(() => {
    if (!guideSeen()) setGuide(true);
  }, []);

  const rows = buildRows(players, scores, market?.kauppa, names.nameOf);
  const idx = rows.findIndex((r) => r.uid === db.uid);
  const mine = idx >= 0 ? rows[idx] : null;
  const above = idx > 0 ? rows.slice(0, idx).reverse().find((r) => r.total > (mine?.total || 0)) : null;
  const total = mine?.total || 0;
  const per = mine?.per || {};
  const lvl = levelOf(total);
  const showLive = !!show && show.phase !== "lobby" && show.phase !== "final";
  const pulmatSolved = Object.keys(pulmat?.solved || {}).length;
  const pulmatDone = (pulmat?.i || 0) >= PULMAT_TOTAL;
  const sanatDone = (sanat?.a || 0) + Object.keys(sanat?.found || {}).length;
  const tontut = Object.values(hunt || {}).filter((h) => h?.[db.uid]).length;
  const missionsFound = Object.keys(mission?.found || {}).length;
  const pokes = pokesOf(market, db.uid);
  const q = db.kind === "local" ? "?local=1" : "";
  const isTop10 = !!names.top10[db.uid];
  const badges = achievements({ per, rank: mine?.rank ?? null, pulmatSolved, sanatDone, salat: [salat?.sana, salat?.glogi, salat?.poliisi].filter(Boolean).length, tontut, missionsFound, top10: isTop10 });
  const unlocked = badges.filter((b) => b.done).length;
  const latest = useMemo(() => Object.values(feed || {}).sort((a, b) => b.at - a.at)[0], [feed]);
  const lockLeft = SCORES_LOCK_AT - now;

  // Seuraava siirto: tärkein tekemätön asia ensin.
  const next = jail
    ? null
    : showLive
      ? { href: `/pelaa${q}`, icon: "show" as IconName, title: "Show-peli on käynnissä!", sub: "Liity heti mukaan", cls: "bg-puolukka" }
      : per.soolo === undefined
        ? { href: "/soolo", icon: "soolo" as IconName, title: "Pelaa soolovisa", sub: "10 kysymystä, jopa 10 000 p", cls: "bg-metsa" }
        : !pulmatDone
          ? { href: "/pulmat", icon: "pulmat" as IconName, title: `Ratkaise pulma ${Math.min((pulmat?.i || 0) + 1, PULMAT_TOTAL)}/${PULMAT_TOTAL}`, sub: "Arvoituksia omaan tahtiin", cls: "bg-puolukka" }
          : sanatDone < SANAT_TOTAL
            ? { href: "/sanat", icon: "sanat" as IconName, title: "Avaa Sanapaja", sub: "Sanasekoitus ja sanahaku", cls: "bg-perameri" }
          : missionsFound === 0
            ? { href: "/tehtava", icon: "tehtava" as IconName, title: "Suorita salainen tehtävä", sub: `+${MISSION_FIND} p sinulle, +${MISSION_FOUND} p kohteelle`, cls: "bg-metsa" }
            : { href: "/haaste", icon: "haaste" as IconName, title: "Haasta kaveri", sub: "3 parasta 5 ensimmäisestä lasketaan", cls: "bg-hilla" };

  const games: TileProps[] = [
    {
      href: "/soolo", cls: "bg-metsa", icon: "soolo", title: "Soolovisa",
      status: per.soolo !== undefined ? `${fmt(per.soolo)} p` : "1 yritys · 10 000 p", done: per.soolo !== undefined, fresh: per.soolo === undefined,
    },
    {
      href: "/pulmat", cls: "bg-puolukka", icon: "pulmat", title: "Joulupulmat",
      status: `${pulmatSolved}/${PULMAT_TOTAL} ratkaistu`, progress: (pulmat?.i || 0) / PULMAT_TOTAL, done: pulmatDone,
    },
    {
      href: "/sanat", cls: "bg-perameri", icon: "sanat", title: "Sanapaja",
      status: `${sanatDone}/${SANAT_TOTAL} sanaa`, progress: sanatDone / SANAT_TOTAL, done: sanatDone >= SANAT_TOTAL, fresh: !sanat,
    },
    {
      href: "/tehtava", cls: "bg-kanerva text-yotaivas", icon: "tehtava", title: "Salainen tehtävä",
      status: missionsFound ? `${missionsFound} löydetty` : `+${MISSION_FIND} p / kohde`,
    },
  ];

  return (
    <div className="show-bg min-h-[100dvh] w-full text-white">
      {/* Yläpalkki: pysyy näkyvissä, pisteet aina silmien edessä */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-yotaivas/75 pt-[env(safe-area-inset-top)] backdrop-blur-xl">
        <div className="mx-auto flex max-w-lg items-center gap-2 px-4 py-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-hilla">
            <Icon name={lvl.icon} />
          </div>
          <div className="min-w-0 flex-1 leading-tight">
            <div className="truncate font-black">{me.nick}</div>
            <div className="truncate text-[11px] font-semibold uppercase tracking-[0.12em] text-jakala">Taso {lvl.n}</div>
          </div>
          {lockLeft > 0 && (
            <div className="flex items-center gap-1 rounded-full bg-white/10 px-2.5 py-1 text-xs font-semibold tabular-nums" title="Peliaikaa on pe 11.12. klo 23.59 asti">
              <Icon name="aika" className="h-3.5 w-3.5" /> {fmtLeft(lockLeft)}
            </div>
          )}
          {kudosN > 0 && (
            <Link
              href={`/peukut${q}`}
              className="flex items-center gap-1 rounded-full bg-puolukka px-2.5 py-1 text-xs font-black tabular-nums"
              title={`Olet saanut ${kudosN} piilokiitosta`}
              aria-label={`Saadut piilokiitokset: ${kudosN}`}
            >
              <Icon name="peukut" className="h-3.5 w-3.5 fill-current" /> {kudosN}
            </Link>
          )}
          <Link href="/tulokset" className="rounded-full bg-valkoinen px-3 py-1 text-sm font-black tabular-nums text-yotaivas">
            {fmt(total)} p
          </Link>
        </div>
      </header>

      <main className="mx-auto w-full max-w-lg px-4 pb-[calc(7rem+env(safe-area-inset-bottom))] pt-4">
        {/* Pelaajakortti */}
        <Pop i={0}>
          <section className="relative overflow-hidden rounded-[2rem] bg-gradient-to-br from-perameri via-perameri to-kanerva/70 p-5 shadow-2xl shadow-black/30">
            <svg aria-hidden className="pointer-events-none absolute -right-10 -top-12 h-56 w-56 opacity-25" viewBox="-4 -4 608 808">
              <path d="M100,0 H500 A100,100 0 0 1 600,100 A100,100 0 0 1 500,200 A100,100 0 0 0 400,300 A100,100 0 0 1 300,400 H100 A100,100 0 0 1 0,300 V100 A100,100 0 0 1 100,0 Z" fill="none" stroke="#fff" strokeWidth="3" vectorEffect="non-scaling-stroke" />
            </svg>
            <div className="relative flex items-center gap-4">
              <LevelRing frac={lvl.frac} icon={lvl.icon} />
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold uppercase tracking-widest opacity-75">Taso {lvl.n}</div>
                <div className="text-xl font-black leading-tight">{lvl.title}</div>
                <div className="mt-0.5 text-xs opacity-85">
                  {lvl.next ? `${fmt(lvl.toNext)} p seuraavaan: ${lvl.next.title}` : "Huipulla!"}
                </div>
              </div>
            </div>

            <div className="relative mt-5 grid grid-cols-2 gap-2">
              <Link href="/tulokset" className="rounded-2xl bg-yotaivas/45 px-4 py-3 active:scale-[0.97]">
                <div className="text-[11px] font-semibold uppercase tracking-widest opacity-75">Pisteet</div>
                <div className="text-3xl font-black tabular-nums">
                  <CountUp value={total} />
                </div>
              </Link>
              <Link href="/tulokset" className="rounded-2xl bg-yotaivas/45 px-4 py-3 active:scale-[0.97]">
                <div className="text-[11px] font-semibold uppercase tracking-widest opacity-75">Sijoitus</div>
                <div className="text-3xl font-black tabular-nums">
                  {mine?.rank && mine.rank <= 3 && <Icon name="kruunu" className="mr-1 inline h-6 w-6 -translate-y-0.5 text-jakala" />}
                  {mine?.rank || "–"}
                  <span className="text-base font-bold opacity-60"> / {rows.length}</span>
                </div>
              </Link>
            </div>

            <div className="relative mt-3 flex flex-wrap gap-2 text-xs">
              {above && mine && (
                <span className="flex items-center gap-1.5 rounded-full bg-valkoinen px-3 py-1 font-bold text-yotaivas">
                  <Icon name="tehtava" className="h-3.5 w-3.5" /> {fmt(above.total - mine.total + 1)} p ja ohitat sijan {above.rank}
                </span>
              )}
              <span className="flex items-center gap-1.5 rounded-full bg-yotaivas/45 px-3 py-1 font-semibold">
                <Icon name={isTop10 || names.revealed[db.uid] ? "nakyy" : "piilossa"} className="h-3.5 w-3.5" />
                {isTop10 ? "Nimimerkkisi näkyy kaikille" : names.revealed[db.uid] ? "Nimimerkkisi on paljastunut" : `Muille olet ${handleOf(db.uid)}`}
              </span>
            </div>
          </section>
        </Pop>

        <div className="mt-4 empty:hidden">
          <EventBanner db={db} />
        </div>
        {jail && (
          <div className="mt-4 rounded-3xl bg-perameri p-4 text-center">
            <div className="text-2xl font-black">🏖️ Saldovapaalla {fmtMs(jail.remaining)}</div>
            <div className="text-sm opacity-80">Tökkääjä: {jail.by}</div>
          </div>
        )}

        {/* Seuraava siirto */}
        {next && (
          <Pop i={1}>
            <Link
              href={next.href}
              className={cn("group mt-4 flex items-center gap-4 rounded-3xl p-4 shadow-xl shadow-black/20 active:scale-[0.98]", next.cls, showLive && "animate-pulse")}
            >
              <IconBadge name={next.icon} className="h-14 w-14" iconClass="h-7 w-7" />
              <div className="min-w-0 flex-1">
                <div className="text-[11px] font-semibold uppercase tracking-widest opacity-80">Seuraava siirto</div>
                <div className="text-lg font-black leading-tight">{next.title}</div>
                <div className="text-sm leading-snug opacity-90">{next.sub}</div>
              </div>
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-valkoinen text-yotaivas transition-transform group-active:translate-x-1">
                <Icon name="nuoli" />
              </div>
            </Link>
          </Pop>
        )}

        {/* Pikatoiminnot */}
        <div className="-mx-4 mt-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
          <button
            onClick={() => setGuide(true)}
            className="flex shrink-0 items-center gap-2 rounded-full bg-valkoinen px-4 py-2 text-sm font-bold text-yotaivas active:scale-95"
          >
            <Icon name="kysymys" className="h-4 w-4" />
            Näin pelaat
          </button>
          <Chip href="/tonttu" icon="koodi">Tonttukoodi</Chip>
          <Chip href="/haaste" icon="haaste">Uusi kaksintaistelu</Chip>
          <Chip href="/peukut" icon="peukut">Anna piilokiitos</Chip>
          <Chip href="/noppa" icon="noppa">Juttunoppa</Chip>
          <Chip href="/chat" icon="chat">Chat</Chip>
        </div>

        <div className="mt-4">
          <Inbox db={db} limit={3} />
        </div>

        {/* Show-peli */}
        <SectionTitle>Pelaa</SectionTitle>
        <Pop i={2}>
          <Link
            href={`/pelaa${q}`}
            className={cn("relative flex items-center gap-4 overflow-hidden rounded-3xl p-4 active:scale-[0.98]", showLive ? "bg-puolukka" : "bg-white/10")}
          >
            <IconBadge name="show" className="h-12 w-12 bg-white/15" />
            <div className="min-w-0 flex-1">
              <div className="font-black">Show-peli</div>
              <div className="text-sm opacity-85">
                {showLive ? "Käynnissä nyt, liity mukaan!" : per.show !== undefined ? `Sait ${fmt(per.show)} p` : "Yhteinen peli isolla näytöllä"}
              </div>
            </div>
            {showLive ? (
              <span className="flex items-center gap-1.5 rounded-full bg-valkoinen px-2.5 py-1 text-xs font-black text-puolukka">
                <span className="h-2 w-2 animate-ping rounded-full bg-puolukka" /> LIVE
              </span>
            ) : per.show !== undefined ? (
              <Check />
            ) : null}
          </Link>
        </Pop>

        <div className="mt-3 grid grid-cols-2 gap-3">
          {games.map((g, k) => (
            <Tile key={g.href} i={3 + k} {...g} />
          ))}
        </div>

        {/* Kaksintaistelu */}
        <Pop i={8}>
          <div className="mt-3 rounded-3xl bg-hilla p-4">
            <div className="flex items-center gap-3">
              <IconBadge name="haaste" className="h-12 w-12" />
              <div className="min-w-0 flex-1">
                <div className="font-black">Kaksintaistelu</div>
                <div className="text-sm opacity-90">{per.haaste !== undefined ? `Parhaat 3 yhteensä: ${fmt(per.haaste)} p` : "Haasta 1–3 kaveria, 3 parasta 5 ensimmäisestä lasketaan"}</div>
              </div>
            </div>
            <div className="mt-3 flex gap-2">
              <Link href="/haaste" className="flex flex-1 items-center justify-center rounded-2xl bg-valkoinen py-3 font-bold text-yotaivas active:scale-95">
                Luo huone
              </Link>
              <form
                className="flex flex-1 gap-1.5"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (code.length === 4) router.push(`/haaste?koodi=${code}`);
                }}
              >
                <input
                  inputMode="numeric"
                  maxLength={4}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="Koodi"
                  aria-label="Huoneen koodi"
                  className="w-0 flex-1 rounded-2xl bg-yotaivas px-2 text-center text-lg font-bold tracking-widest text-white placeholder:text-white/50"
                />
                <button disabled={code.length !== 4} aria-label="Liity huoneeseen" className="flex w-11 items-center justify-center rounded-2xl bg-yotaivas disabled:opacity-40">
                  <Icon name="nuoli" />
                </button>
              </form>
            </div>
          </div>
        </Pop>

        {/* Tonttujahti */}
        <Pop i={9}>
          <Link href="/tonttu" className="mt-3 flex items-center gap-4 rounded-3xl border-2 border-dashed border-jakala/50 p-4 active:scale-[0.98]">
            <IconBadge name="tonttu" className="h-12 w-12 bg-white/10" />
            <div className="min-w-0 flex-1">
              <div className="font-black">
                Tonttujahti {tontut > 0 && <span className="text-hilla">· {tontut} löydetty</span>}
              </div>
              <div className="text-sm opacity-85">Etsi QR-tonttuja ja skannaa kameralla. Nopein skannaaja saa eniten pisteitä!</div>
              {!!salat?.pituus && (
                <div className="mt-2 flex flex-wrap gap-1" aria-label="Kerätyt salaiset kirjaimet">
                  {Array.from({ length: salat.pituus }, (_, k) => (
                    <span
                      key={k}
                      className={cn(
                        "flex h-7 w-6 items-center justify-center rounded-md text-sm font-black",
                        salat.kirjaimet?.[k + 1] ? "bg-jakala text-yotaivas" : "bg-white/10 text-white/40"
                      )}
                    >
                      {salat.kirjaimet?.[k + 1] || "?"}
                    </span>
                  ))}
                  {salat.sana ? <Icon name="revontulet" className="ml-1 h-4 w-4 self-center text-jakala" /> : null}
                </div>
              )}
            </div>
            <Icon name="avaa" className="opacity-60" />
          </Link>
        </Pop>

        {/* Yhdessä */}
        <SectionTitle>Yhdessä</SectionTitle>
        <div className="overflow-hidden rounded-3xl bg-white/10">
          <Row href="/chat" icon="chat" title="Chat" sub="Juttele kaikkien kanssa" />
          <Row href="/tori" icon="tori" title="Tori" sub={`Kauppaa ja vetoja · ${pokes} tökkäystä`} />
          <Row href="/noppa" icon="noppa" title="Juttunoppa" sub="Kenen kanssa ja mistä jutellaan" />
          <Row href="/peukut" icon="peukut" title="Piilokiitos" sub="Kiitä työkaveria nimettömänä" />
        </div>

        {/* Saavutukset */}
        <SectionTitle right={`${unlocked}/${badges.length}`}>Saavutukset</SectionTitle>
        <div className="-mx-4 flex snap-x gap-2 overflow-x-auto px-4 pb-2 [scrollbar-width:none]">
          {[...badges].sort((a, b) => Number(b.done) - Number(a.done)).map((b) => (
            <div
              key={b.id}
              className={cn("flex w-[5.5rem] shrink-0 snap-start flex-col items-center rounded-2xl p-3 text-center", b.done ? "bg-jakala text-yotaivas" : "bg-white/10")}
              title={b.how}
            >
              <span className={cn("flex h-11 w-11 items-center justify-center rounded-2xl", b.done ? "bg-yotaivas text-jakala" : "bg-white/10 opacity-60")}>
                <Icon name={b.done ? b.icon : "lukko"} className="h-6 w-6" />
              </span>
              <div className="mt-1 text-[11px] font-bold leading-tight">{b.title}</div>
              {!b.done && <div className="mt-0.5 text-[10px] leading-tight opacity-70">{b.how}</div>}
            </div>
          ))}
        </div>

        {/* Kärki: palkintopalli */}
        <SectionTitle right={<Link href="/tulokset" className="flex items-center gap-1 text-jakala">Koko taulu <Icon name="nuoli" className="h-4 w-4" /></Link>}>Kärki</SectionTitle>
        {rows.length ? (
          <div className="grid grid-cols-3 items-end gap-2">
            {[1, 0, 2].map((k) => {
              const r = rows[k];
              if (!r) return <div key={k} />;
              return (
                <div key={r.uid} className="flex min-w-0 flex-col items-center text-center">
                  <span className={cn("flex h-9 w-9 items-center justify-center rounded-full text-sm font-black", MEDAL_CLS[k])}>
                    {k === 0 ? <Icon name="kruunu" className="h-5 w-5" /> : k + 1}
                  </span>
                  <div className="w-full truncate text-sm font-bold">{r.name}</div>
                  <div className="text-xs tabular-nums opacity-80">{fmt(r.total)} p</div>
                  <div
                    className={cn(
                      "mt-1 w-full rounded-t-2xl",
                      r.uid === db.uid ? "bg-hilla" : k === 0 ? "bg-jakala/80" : "bg-white/15",
                      k === 0 ? "h-20" : k === 1 ? "h-14" : "h-10"
                    )}
                  />
                </div>
              );
            })}
          </div>
        ) : (
          <div className="rounded-2xl bg-white/10 px-4 py-3 opacity-70">Ei vielä pisteitä</div>
        )}

        {latest && (
          <div className="mt-6 flex items-center gap-2 overflow-hidden rounded-full bg-yotaivas/70 px-4 py-2 text-sm">
            <span className="shrink-0 rounded-full bg-puolukka px-2 py-0.5 text-[10px] font-bold uppercase tracking-widest">Live</span>
            <motion.span key={latest.at} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="truncate">
              {feedText(latest, names.nameOf)}
            </motion.span>
          </div>
        )}
        <p className="mt-6 flex items-center justify-center gap-1.5 text-sm opacity-60">
          <Icon name="lahja" className="h-4 w-4" /> Parhaat palkitaan maanantaina!
        </p>
      </main>

      <BottomNav />
      {guide && <Guide nick={me.nick} handle={handleOf(db.uid)} onClose={() => setGuide(false)} />}
    </div>
  );
}

function fmtLeft(ms: number) {
  const h = Math.floor(ms / 3_600_000);
  const d = Math.floor(h / 24);
  if (d >= 1) return `${d} pv ${h % 24} h`;
  const m = Math.floor((ms % 3_600_000) / 60_000);
  return h ? `${h} h ${m} min` : `${m} min`;
}

function SectionTitle({ children, right }: { children: React.ReactNode; right?: React.ReactNode }) {
  return (
    <div className="mb-2 mt-7 flex items-baseline justify-between">
      <h2 className="text-xs font-bold uppercase tracking-[0.25em] text-jakala">{children}</h2>
      {right && <div className="text-sm font-semibold">{right}</div>}
    </div>
  );
}

function Pop({ i, children, className }: { i: number; children: React.ReactNode; className?: string }) {
  const reduce = useReducedMotion();
  return (
    <motion.div
      className={className}
      initial={reduce ? false : { opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ delay: i * 0.04, type: "spring", stiffness: 260, damping: 22 }}
    >
      {children}
    </motion.div>
  );
}

function Check() {
  return (
    <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-valkoinen text-metsa">
      <Icon name="valmis" className="h-4 w-4" strokeWidth={3} />
    </span>
  );
}

/** Tason edistyminen renkaana tasomerkin ympärillä */
function LevelRing({ frac, icon }: { frac: number; icon: IconName }) {
  const r = 34,
    c = 2 * Math.PI * r;
  return (
    <div className="relative h-20 w-20 shrink-0">
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90">
        <circle cx="40" cy="40" r={r} fill="none" stroke="currentColor" strokeOpacity={0.15} strokeWidth={6} />
        <motion.circle
          cx="40"
          cy="40"
          r={r}
          fill="none"
          className="stroke-hilla"
          strokeWidth={6}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - frac) }}
          transition={{ type: "spring", stiffness: 50, damping: 16 }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-hilla">
          <Icon name={icon} className="h-6 w-6" />
        </span>
      </div>
    </div>
  );
}

function Chip({ href, icon, children }: { href: string; icon: IconName; children: React.ReactNode }) {
  return (
    <Link href={href} className="flex shrink-0 items-center gap-2 rounded-full border border-white/15 bg-white/10 px-4 py-2 text-sm font-semibold active:scale-95">
      <Icon name={icon} className="h-4 w-4 text-jakala" />
      {children}
    </Link>
  );
}

function Row({ href, icon, title, sub }: { href: string; icon: IconName; title: string; sub: string }) {
  return (
    <Link href={href} className="flex items-center gap-3 border-b border-white/10 px-4 py-3 last:border-0 active:bg-white/10">
      <IconBadge name={icon} className="h-10 w-10 rounded-xl bg-white/10" iconClass="h-5 w-5" />
      <div className="min-w-0 flex-1">
        <div className="font-bold">{title}</div>
        <div className="truncate text-sm opacity-75">{sub}</div>
      </div>
      <Icon name="avaa" className="opacity-50" />
    </Link>
  );
}

type TileProps = {
  href: string;
  cls: string;
  icon: IconName;
  title: string;
  status: string;
  progress?: number;
  done?: boolean;
  fresh?: boolean;
};

function Tile({ i, href, cls, icon, title, status, progress, done, fresh }: TileProps & { i: number }) {
  return (
    <Pop i={i}>
      <Link href={href} className={cn("relative flex h-full min-h-[8.5rem] flex-col rounded-3xl p-4 transition-transform active:scale-95", cls)}>
        <div className="flex items-start justify-between">
          <IconBadge name={icon} />
          {done ? <Check /> : fresh ? <span className="rounded-full bg-valkoinen px-2 py-0.5 text-[10px] font-black uppercase text-puolukka">Uusi</span> : null}
        </div>
        <div className="mt-auto pt-3 font-black leading-tight">{title}</div>
        <div className="text-sm opacity-90">{status}</div>
        {progress !== undefined && (
          <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-black/20">
            <div className="h-full rounded-full bg-valkoinen" style={{ width: `${Math.min(1, progress) * 100}%` }} />
          </div>
        )}
      </Link>
    </Pop>
  );
}

function CountUp({ value }: { value: number }) {
  const [shown, setShown] = useState(0);
  const from = useRef(0);
  useEffect(() => {
    const ctl = animate(from.current, value, {
      duration: 0.9,
      ease: "easeOut",
      onUpdate: (v) => setShown(v),
    });
    from.current = value;
    return () => ctl.stop();
  }, [value]);
  return <>{fmt(shown)}</>;
}
