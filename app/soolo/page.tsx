"use client";
import { useState } from "react";
import Link from "next/link";
import { JoinGate, Screen } from "@/components/games/common";
import { QuizRoom } from "@/components/games/quiz-room";
import { gameAction } from "@/lib/games/client";
import { useValue } from "@/lib/show/hooks";
import { HeroIcon, PageTitle } from "@/components/brand/icons";
import type { Backend } from "@/lib/show/backend";

export default function SooloPage() {
  return <JoinGate>{({ db }) => <Soolo db={db} />}</JoinGate>;
}

function Soolo({ db }: { db: Backend }) {
  const done = useValue<number>(db, `scores/${db.uid}/soolo`);
  const existing = useValue<string>(db, `soloRoom/${db.uid}`);
  const [code, setCode] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const active = code || existing;

  if (active)
    return (
      <Screen back>
        <QuizRoom db={db} code={active} />
      </Screen>
    );

  if (done !== undefined && done !== null)
    return (
      <Screen back>
        <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <HeroIcon name="soolo" />
          <h1 className="text-3xl font-black">Soolovisa pelattu: {done} p</h1>
          <Link href="/tulokset" className="text-jakala underline">
            Katso tulostaulu
          </Link>
        </div>
      </Screen>
    );

  return (
    <Screen back>
      <PageTitle icon="soolo">Soolovisa</PageTitle>
      <p className="mb-4 opacity-80">10 kysymystä, 15 sekuntia kuhunkin. Nopea oikea vastaus antaa jopa 1000 pistettä.</p>
      <p className="mb-8 rounded-2xl bg-puolukka/30 p-4">
        Voit pelata soolovisan <b>vain kerran</b>, joten aloita vasta, kun olet valmis!
      </p>
      <button
        disabled={busy || existing === undefined}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const r = await gameAction<{ code: string }>(db, { action: "create", mode: "soolo" });
            setCode(r.code);
          } catch (e: any) {
            setError(e.message);
          }
          setBusy(false);
        }}
        className="mt-auto rounded-2xl bg-hilla py-5 text-2xl font-bold disabled:opacity-40"
      >
        Aloita soolovisa
      </button>
      {error && <p className="mt-4 rounded-xl bg-puolukka/80 p-3">{error}</p>}
    </Screen>
  );
}
