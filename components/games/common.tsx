"use client";
import { AvatarPicker } from "@/components/show/avatar";
import { DRAWN_ID, randomAvatarId } from "@/lib/show/avatars";
import { useEffect, useMemo, useState } from "react";
import type { Backend } from "@/lib/show/backend";
import { useBackend, useNow, useValue } from "@/lib/show/hooks";
import { gameAction } from "@/lib/games/client";
import { NICK_MAX, NICK_MIN, handleOf, shortName, type Profile } from "@/lib/games/names";
import { activeEvent, type HostEvent } from "@/lib/games/market";
import { cn } from "@/lib/utils";
import { HeroIcon, Icon } from "@/components/brand/icons";
import { BottomNav } from "./bottom-nav";

/** Pelaajan sivun runko. back = sivu kuuluu päävalikon alle: näytetään alanavigaatio. */
export function Screen({ children, back }: { children: React.ReactNode; back?: boolean }) {
  return (
    <div className="show-bg flex min-h-[100dvh] w-full flex-col text-white">
      <main
        className={cn(
          "mx-auto flex w-full max-w-lg flex-1 flex-col px-4",
          back ? "pb-[calc(6.5rem+env(safe-area-inset-bottom))] pt-[calc(1rem+env(safe-area-inset-top))]" : "pb-6 pt-3"
        )}
      >
        {children}
      </main>
      {back && <BottomNav />}
    </div>
  );
}

export function Spinner() {
  return (
    <div className="flex flex-1 items-center justify-center">
      <div className="h-12 w-12 animate-spin rounded-full border-4 border-white/20 border-t-hilla" />
    </div>
  );
}

/** Varmistaa yhteyden ja pelaajan profiilin ennen sisältöä. */
export function JoinGate({
  children,
  back = true,
}: {
  children: (ctx: { db: Backend; me: Profile }) => React.ReactNode;
  back?: boolean;
}) {
  const { db, error } = useBackend();
  const me = useValue<Profile>(db, db ? `profiles/${db.uid}` : null);
  const menuOpen = useMenuOpen(db);
  if (error) return <Screen back={back}>Yhteysvirhe: {error}</Screen>;
  if (!db || me === undefined)
    return (
      <Screen back={back}>
        <Spinner />
      </Screen>
    );
  if (menuOpen === undefined)
    return (
      <Screen back={back}>
        <Spinner />
      </Screen>
    );
  if (!menuOpen) return <ShowFirst db={db} registered={!!me} />;
  if (!me) return <JoinForm db={db} />;
  return <>{children({ db, me })}</>;
}

/** Onko päävalikko auki (show-peli ohi)? undefined = ladataan. */
export function useMenuOpen(db: Backend | null) {
  const v = useValue<boolean>(db, db ? "gate/menuOpen" : null);
  return v === undefined ? undefined : !!v;
}

/** Ennen show-pelin loppua kaikki ohjataan show-peliin, jossa myös rekisteröidytään. */
function ShowFirst({ db, registered }: { db: Backend; registered: boolean }) {
  const href = `/pelaa${db.kind === "local" ? "?local=1" : ""}`;
  useEffect(() => {
    const t = setTimeout(() => window.location.replace(href), 2500);
    return () => clearTimeout(t);
  }, [href]);
  return (
    <Screen>
      <div className="flex flex-1 flex-col items-center justify-center text-center">
        <HeroIcon name="show" className="bg-hilla" />
        <h1 className="mt-4 text-3xl font-black">Ilta alkaa show-pelillä!</h1>
        <p className="mt-2 max-w-xs opacity-85">
          {registered
            ? "Olet jo mukana. Päävalikko ja muut pelit aukeavat, kun show-peli on ohi."
            : "Liity show-peliin ja valitse salainen nimimerkkisi. Päävalikko ja muut pelit aukeavat, kun show on ohi."}
        </p>
        <a href={href} className="mt-6 rounded-full bg-hilla px-8 py-4 text-lg font-black">
          Show-peliin →
        </a>
      </div>
    </Screen>
  );
}

export function JoinForm({ db }: { db: Backend }) {
  const [nick, setNick] = useState("");
  const [realName, setRealName] = useState("");
  const [hint, setHint] = useState("");
  const [avatar, setAvatar] = useState(randomAvatarId);
  const [drawing, setDrawing] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  useEffect(() => {
    const saved = localStorage.getItem("playerName");
    if (saved) setRealName(shortName(saved));
  }, []);
  return (
    <Screen>
      <form
        className="flex flex-1 flex-col justify-center gap-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setErr(null);
          localStorage.setItem("playerName", shortName(realName));
          try {
            // Profiilikuva on julkinen (näkyy show'n aulassa), joten se kirjoitetaan suoraan omaan polkuun
            if (avatar === DRAWN_ID && drawing) await db.set(`drawings/${db.uid}`, drawing).catch(() => {});
            await db.set(`avatars/${db.uid}`, avatar).catch(() => {});
            await gameAction(db, { action: "register", nick, realName, hint });
          } catch (er: any) {
            setErr(er.message);
          }
          setBusy(false);
        }}
      >
        <div className="text-sm uppercase tracking-[0.3em] text-hilla">Oulu2026</div>
        <h1 className="text-4xl font-black">Pikkujouluvisa</h1>
        <p className="opacity-85">
          Pelaat koko illan <b>salaisella nimimerkillä</b>. Jos tiedät kollegan nimimerkin, voit heittää kapuloita hänen rattaisiinsa, joten
          varjele omaasi! 🤫
        </p>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-semibold">Valitse profiilikuva</span>
          <AvatarPicker value={avatar} onChange={setAvatar} drawing={drawing} onDrawn={setDrawing} />
          <span className="text-xs leading-snug opacity-70">
            Kuvasi pääsee show-pelin odotusaulaan isolle näytölle, jossa voit liikutella sitä puhelimella. Kuva ei näy nimimerkkisi kanssa.
          </span>
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">Salainen nimimerkki</span>
          <input
            aria-describedby="help-nick"
            maxLength={NICK_MAX}
            value={nick}
            onChange={(e) => setNick(e.target.value)}
            className="rounded-2xl px-5 py-3 text-2xl text-yotaivas"
            placeholder="esim. Kuusenkerkkä"
          />
          <span id="help-nick" className="text-xs leading-snug opacity-70">
            Keksi hauska nimi, jolla pelaat koko illan ({NICK_MIN}–{NICK_MAX} merkkiä). Älä käytä omaa nimeäsi äläkä kerro nimimerkkiä muille.
          </span>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">Etunimesi ja sukunimen alkukirjain</span>
          <input
            aria-describedby="help-name"
            maxLength={40}
            autoComplete="off"
            value={realName}
            onChange={(e) => setRealName(e.target.value)}
            className="rounded-2xl px-5 py-3 text-xl text-yotaivas"
            placeholder="esim. Maija M."
          />
          <span id="help-name" className="text-xs leading-snug opacity-70">
            Juontaja tarvitsee sen palkintojen jakamiseen. Muut eivät näe sitä nimimerkkisi yhteydessä. Sukunimestä tallennetaan vain
            alkukirjain.
          </span>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-sm font-semibold">
            Tuntomerkkisi <span className="font-normal opacity-70">(vapaaehtoinen)</span>
          </span>
          <input
            aria-describedby="help-hint"
            maxLength={80}
            value={hint}
            onChange={(e) => setHint(e.target.value)}
            className="rounded-2xl px-5 py-3 text-lg text-yotaivas"
            placeholder="esim. punainen villapaita"
          />
          <span id="help-hint" className="text-xs leading-snug opacity-70">
            Show-pelin jälkeen alkaa <b>Salainen tehtävä</b>: muut pelaajat saavat sinut etsittäväkseen pelkän tämän vihjeen perusteella, ja kun he
            löytävät sinut, saatte molemmat pisteitä. Kirjoita jotain, mistä sinut tunnistaa juhlissa, mutta älä nimeäsi. Voit muuttaa vihjettä
            myöhemmin.
          </span>
        </label>
        {err && <p className="rounded-xl bg-puolukka/80 p-3">{err}</p>}
        <button disabled={busy || nick.trim().length < 2 || !realName.trim()} className="rounded-2xl bg-hilla py-4 text-2xl font-bold disabled:opacity-40">
          Liity mukaan
        </button>
      </form>
    </Screen>
  );
}

/**
 * Nimet katsojan näkökulmasta: top-10, paljastetut, itse opitut ja oma nimimerkki.
 * Muut näytetään anonyymillä tunnisteella.
 */
export function useNames(db: Backend | null) {
  const top10 = useValue<Record<string, string>>(db, "top10");
  const revealed = useValue<Record<string, { nick: string; why: string }>>(db, "revealed");
  const known = useValue<Record<string, string>>(db, db ? `known/${db.uid}` : null);
  const me = useValue<Profile>(db, db ? `profiles/${db.uid}` : null);
  return useMemo(() => {
    const map: Record<string, string> = {};
    Object.entries(revealed || {}).forEach(([u, r]) => (map[u] = r.nick));
    Object.assign(map, known || {}, top10 || {});
    if (db && me?.nick) map[db.uid] = me.nick;
    const nameOf = (uid?: string | null) => (uid ? map[uid] || handleOf(uid) : "Kuka tahansa");
    return { map, nameOf, isKnown: (uid: string) => !!map[uid], top10: top10 || {}, revealed: revealed || {} };
  }, [top10, revealed, known, me, db]);
}

export type NameOf = (uid?: string | null) => string;

export interface FeedItem {
  at: number;
  text: string;
  uids?: string[];
}

export function feedText(f: FeedItem, nameOf: NameOf) {
  return f.text.replace(/\{(\d+)\}/g, (_, i) => nameOf(f.uids?.[Number(i)]));
}

/** Oma saldovapaa: palauttaa jäljellä olevan ajan ja tökkääjän nimen, tai null. */
export function useMyTimeout(db: Backend | null) {
  const t = useValue<{ until: number; by: string }>(db, db ? `market/timeouts/${db.uid}` : null);
  const by = useValue<string>(db, db && t?.by ? `known/${db.uid}/${t.by}` : null);
  const now = useNow(db, 1000);
  if (!t || t.until <= now) return null;
  return { remaining: t.until - now, by: by || handleOf(t.by) };
}

/** Juontajan käynnissä oleva tapahtuma (tuplapisteet / joulurauha) */
export function useHostEvent(db: Backend | null) {
  const ev = useValue<HostEvent>(db, "marketConfig/event");
  const now = useNow(db, 1000);
  const active = activeEvent(ev, now);
  return active ? { ...active, remaining: active.until - now } : null;
}

export function EventBanner({ db, big }: { db: Backend | null; big?: boolean }) {
  const ev = useHostEvent(db);
  if (!ev) return null;
  return (
    <div
      className={cn(
        "rounded-3xl text-center font-black",
        ev.type === "tupla" ? "animate-pulse bg-jakala text-yotaivas" : "bg-perameri",
        big ? "px-8 py-4 text-4xl" : "mb-4 px-4 py-3 text-xl"
      )}
    >
      <Icon name={ev.type === "tupla" ? "tupla" : "rauha"} className="mr-1.5 inline h-5 w-5 -translate-y-0.5" />
      {ev.type === "tupla" ? "TUPLAPISTEET" : "JOULURAUHA"} {fmtMs(ev.remaining)}
      <div className={cn("font-semibold opacity-80", big ? "text-2xl" : "text-sm")}>
        {ev.type === "tupla" ? "Tontut, salaiset tehtävät ja pulmat tuplana!" : "Ei tökkäyksiä eikä vetoja"}
      </div>
    </div>
  );
}

/** Henkilökohtaiset viestit (tökkäykset, piilokiitokset, vihjeet) */
export function Inbox({ db, limit = 5 }: { db: Backend; limit?: number }) {
  const items = useValue<Record<string, { at: number; text: string }>>(db, `inbox/${db.uid}`);
  const list = Object.values(items || {})
    .sort((a, b) => b.at - a.at)
    .slice(0, limit);
  if (!list.length) return null;
  return (
    <div className="mb-5 rounded-3xl bg-white/10 p-4">
      <div className="mb-2 flex items-center gap-1.5 text-sm uppercase tracking-widest opacity-60">
        <Icon name="viestit" className="h-4 w-4" /> Viestit
      </div>
      <div className="flex flex-col gap-2">
        {list.map((m) => (
          <div key={m.at + m.text} className="leading-snug">
            <span className="mr-2 text-xs opacity-50">{new Date(m.at).toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" })}</span>
            {m.text}
          </div>
        ))}
      </div>
    </div>
  );
}

export function fmtMs(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function JailScreen({ remaining, by }: { remaining: number; by: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <HeroIcon name="saldovapaa" className="bg-perameri" />
      <div className="text-3xl font-black">Olet saldovapaalla!</div>
      <div className="text-6xl font-black tabular-nums text-hilla">{fmtMs(remaining)}</div>
      <div className="opacity-80">Tökkääjä: {by}. Et voi pelata etkä käydä kauppaa ennen kuin saldovapaa päättyy. Saldotunnit on pidettävä, vaikka töitä olisi kuinka paljon.</div>
    </div>
  );
}
