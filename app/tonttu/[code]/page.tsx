"use client";
// QR-tontun löytäminen: /tonttu/{koodi}
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { JoinGate, Screen, Spinner } from "@/components/games/common";
import { gameAction } from "@/lib/games/client";
import { HeroIcon } from "@/components/brand/icons";
import type { Backend } from "@/lib/show/backend";

export default function TonttuPage({ params }: { params: { code: string } }) {
  return <JoinGate>{({ db }) => <Claim db={db} code={params.code} />}</JoinGate>;
}

function Claim({ db, code }: { db: Backend; code: string }) {
  const [res, setRes] = useState<{
    n: number;
    points: number;
    pos: number;
    clue: string | null;
    double: boolean;
    letter?: { letter: string; pos: number; total: number } | null;
  } | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const done = useRef(false);
  useEffect(() => {
    if (done.current) return;
    done.current = true;
    gameAction(db, { action: "tonttu", code })
      .then(setRes)
      .catch((e) => setErr(e.message));
  }, [db, code]);

  return (
    <Screen back>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        {!res && !err && <Spinner />}
        {res && (
          <>
            <HeroIcon name="tonttu" className="bg-hilla" />
            <h1 className="text-4xl font-black">Löysit tontun #{res.n}!</h1>
            <div className="text-6xl font-black text-jakala">+{res.points} p</div>
            <p className="opacity-80">
              Olit {res.pos}. löytäjä.{res.double && " Tuplapisteet!"}
            </p>
            {res.letter && (
              <div className="rounded-2xl border-2 border-dashed border-jakala/60 p-4">
                <div className="text-sm opacity-80">Tontun salainen kirjain</div>
                <div className="text-5xl font-black text-jakala">{res.letter.letter}</div>
                <div className="text-sm opacity-80">
                  Kirjain {res.letter.pos}/{res.letter.total}. Kerää kaikki ja kirjoita sana chattiin.
                </div>
              </div>
            )}
            {res.clue && <p className="rounded-2xl bg-white/10 p-4 text-lg">{res.clue}</p>}
            <p className="text-sm opacity-70">{res.clue ? "Vihje tallentui viesteihisi etusivulle. " : ""}Etsi lisää tonttuja!</p>
          </>
        )}
        {err && (
          <>
            <HeroIcon name="kysymys" />
            <p className="text-xl">{err}</p>
          </>
        )}
        <Link href="/" className="mt-4 rounded-2xl bg-hilla px-8 py-3 text-xl font-bold">
          Etusivulle
        </Link>
      </div>
    </Screen>
  );
}
