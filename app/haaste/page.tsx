"use client";
import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { JoinGate, Screen } from "@/components/games/common";
import { QuizRoom } from "@/components/games/quiz-room";
import { gameAction } from "@/lib/games/client";
import { PageTitle } from "@/components/brand/icons";
import type { Backend } from "@/lib/show/backend";

export default function HaastePage() {
  return (
    <Suspense>
      <JoinGate>{({ db }) => <Haaste db={db} />}</JoinGate>
    </Suspense>
  );
}

function Haaste({ db }: { db: Backend }) {
  const params = useSearchParams();
  const router = useRouter();
  const code = params.get("koodi");
  const [input, setInput] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [joined, setJoined] = useState<string | null>(null);

  // Linkistä tultaessa liitytään automaattisesti
  useEffect(() => {
    if (!code || joined === code) return;
    setBusy(true);
    gameAction(db, { action: "join", code })
      .then(() => setJoined(code))
      .catch((e) => {
        setError(e.message);
        router.replace("/haaste");
      })
      .finally(() => setBusy(false));
  }, [code, db, joined, router]);

  const go = (c: string) => router.push(`/haaste?koodi=${c}`);

  if (code && joined === code)
    return (
      <Screen back>
        <QuizRoom db={db} code={code} onNew={() => router.push("/haaste")} />
      </Screen>
    );

  return (
    <Screen back>
      <PageTitle icon="haaste">Kaksintaistelu</PageTitle>
      <p className="mb-6 opacity-80">Haasta 1–3 kaveria samoihin seitsemään kysymykseen. Nopein oikea vastaus vie eniten pisteitä. Viidestä ensimmäisestä kaksintaistelustasi lasketaan kolme parasta, sen jälkeen voit pelata harjoituspelejä.</p>
      <button
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            const r = await gameAction<{ code: string }>(db, { action: "create", mode: "haaste" });
            go(r.code);
          } catch (e: any) {
            setError(e.message);
          }
          setBusy(false);
        }}
        className="mb-8 rounded-2xl bg-hilla py-5 text-2xl font-bold disabled:opacity-40"
      >
        Luo uusi huone
      </button>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (input.length === 4) go(input);
        }}
        className="flex flex-col gap-3"
      >
        <label htmlFor="code" className="opacity-80">
          …tai liity kaverin huoneeseen koodilla
        </label>
        <div className="flex gap-3">
          <input
            id="code"
            inputMode="numeric"
            maxLength={4}
            value={input}
            onChange={(e) => setInput(e.target.value.replace(/\D/g, ""))}
            placeholder="1234"
            className="w-0 flex-1 rounded-2xl px-5 py-4 text-center text-3xl font-bold tracking-[0.3em] text-yotaivas"
          />
          <button disabled={input.length !== 4 || busy} className="rounded-2xl bg-perameri px-6 text-xl font-bold disabled:opacity-40">
            Liity
          </button>
        </div>
      </form>
      {error && <p className="mt-4 rounded-xl bg-puolukka/80 p-3">{error}</p>}
    </Screen>
  );
}
