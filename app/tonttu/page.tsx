"use client";
// Tontun kuittaus käsin, jos kamera ei toimi: /tonttu → /tonttu/{koodi}
import { useState } from "react";
import { useRouter } from "next/navigation";
import { JoinGate, Screen } from "@/components/games/common";
import { HeroIcon } from "@/components/brand/icons";
import { tonttuScaleText } from "@/lib/games/social";
import { TONTTU_CODE_LEN, normTonttuCode } from "@/lib/games/social";

export default function TonttuEntryPage() {
  return <JoinGate>{() => <Entry />}</JoinGate>;
}

function Entry() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const clean = normTonttuCode(code);
  const ready = clean.length === TONTTU_CODE_LEN;
  return (
    <Screen back>
      <div className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
        <HeroIcon name="tonttu" className="bg-hilla" />
        <h1 className="text-3xl font-black">Löysitkö tontun?</h1>
        <p className="max-w-xs opacity-85">Kirjoita tontun kortissa oleva 6-merkkinen koodi. Isoilla ja pienillä kirjaimilla ei ole väliä.</p>
        <p className="max-w-xs text-sm opacity-70">Nopein skannaaja saa eniten pisteitä: järjestyksessä {tonttuScaleText()}.</p>
        <form
          className="flex w-full max-w-xs flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault();
            if (ready) router.push(`/tonttu/${clean}`);
          }}
        >
          <input
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase().slice(0, 10))}
            autoCapitalize="characters"
            autoComplete="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder="ABC 123"
            aria-label="Tontun koodi"
            className="rounded-2xl bg-white px-4 py-4 text-center text-3xl font-black tracking-[0.2em] text-yotaivas placeholder:text-yotaivas/30"
          />
          <button disabled={!ready} className="rounded-2xl bg-hilla py-4 text-xl font-black disabled:opacity-40">
            Kuittaa tonttu
          </button>
        </form>
      </div>
    </Screen>
  );
}
