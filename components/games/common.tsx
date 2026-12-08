"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import type { Backend } from "@/lib/show/backend";
import { useBackend, useNow, useValue } from "@/lib/show/hooks";
import type { Player } from "@/lib/show/types";

export function Screen({ children, back }: { children: React.ReactNode; back?: boolean }) {
  return (
    <div className="show-bg flex min-h-[100dvh] w-full flex-col text-white">
      {back && (
        <div className="px-4 pt-3">
          <Link href="/" className="text-sm text-jakala">
            ← Etusivulle
          </Link>
        </div>
      )}
      <main className="mx-auto flex w-full max-w-lg flex-1 flex-col px-4 pb-6 pt-3">{children}</main>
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

/** Varmistaa yhteyden ja pelaajan nimen ennen sisältöä. */
export function JoinGate({
  children,
  back = true,
}: {
  children: (ctx: { db: Backend; me: Player }) => React.ReactNode;
  back?: boolean;
}) {
  const { db, error } = useBackend();
  const me = useValue<Player>(db, db ? `players/${db.uid}` : null);
  if (error) return <Screen back={back}>Yhteysvirhe: {error}</Screen>;
  if (!db || me === undefined)
    return (
      <Screen back={back}>
        <Spinner />
      </Screen>
    );
  if (!me) return <JoinForm db={db} />;
  return <>{children({ db, me })}</>;
}

function JoinForm({ db }: { db: Backend }) {
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    const saved = localStorage.getItem("playerName");
    if (saved) setName(saved.slice(0, 24));
  }, []);
  return (
    <Screen>
      <form
        className="flex flex-1 flex-col justify-center gap-5"
        onSubmit={async (e) => {
          e.preventDefault();
          const n = name.trim();
          if (!n) return;
          setBusy(true);
          localStorage.setItem("playerName", n);
          try {
            await db.set(`players/${db.uid}`, { name: n, joinedAt: db.ts() });
          } catch (err: any) {
            alert("Liittyminen epäonnistui: " + err.message);
          }
          setBusy(false);
        }}
      >
        <div className="text-sm uppercase tracking-[0.3em] text-hilla">Oulu2026</div>
        <h1 className="text-4xl font-black">Pikkujouluvisa</h1>
        <label className="text-lg opacity-80" htmlFor="name">
          Nimesi (näkyy tulostaululla)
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
        <button disabled={busy || !name.trim()} className="rounded-2xl bg-hilla py-4 text-2xl font-bold disabled:opacity-40">
          Liity mukaan
        </button>
      </form>
    </Screen>
  );
}

/** Oma jäähy: palauttaa jäljellä olevan ajan ja tökkääjän nimen, tai null. */
export function useMyTimeout(db: Backend | null) {
  const t = useValue<{ until: number; by: string }>(db, db ? `market/timeouts/${db.uid}` : null);
  const by = useValue<Player>(db, t?.by ? `players/${t.by}` : null);
  const now = useNow(db, 1000);
  if (!t || t.until <= now) return null;
  return { remaining: t.until - now, by: by?.name || "joku" };
}

export function fmtMs(ms: number) {
  const s = Math.max(0, Math.ceil(ms / 1000));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

export function JailScreen({ remaining, by }: { remaining: number; by: string }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <div className="text-7xl">🥶</div>
      <div className="text-3xl font-black">Olet jäähyllä!</div>
      <div className="text-6xl font-black tabular-nums text-hilla">{fmtMs(remaining)}</div>
      <div className="opacity-80">Tökkääjä: {by}. Et voi pelata etkä käydä kauppaa ennen kuin jäähy päättyy.</div>
    </div>
  );
}
