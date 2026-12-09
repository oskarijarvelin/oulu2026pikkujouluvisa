"use client";
// Salainen tehtävä: etsi kohteesi vihjeen perusteella ja pyydä häneltä koodi.
import { useEffect, useState } from "react";
import { EventBanner, JailScreen, JoinGate, Screen, useMyTimeout, useNames } from "@/components/games/common";
import { gameAction } from "@/lib/games/client";
import { useValue } from "@/lib/show/hooks";
import type { Backend } from "@/lib/show/backend";
import { MISSION_FIND, MISSION_FOUND, MISSION_FULL_COUNT, MISSION_LATER, missionPoints, type Mission } from "@/lib/games/social";
import type { Profile } from "@/lib/games/names";
import { PageTitle } from "@/components/brand/icons";
import { cn } from "@/lib/utils";

export default function TehtavaPage() {
  return <JoinGate>{({ db, me }) => <Tehtava db={db} me={me} />}</JoinGate>;
}

function Tehtava({ db, me }: { db: Backend; me: Profile }) {
  const mission = useValue<Mission>(db, `missions/${db.uid}`);
  const names = useNames(db);
  const jail = useMyTimeout(db);
  const [code, setCode] = useState("");
  const [hint, setHint] = useState(me.hint || "");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    gameAction(db, { action: "missionGet" }).catch((e) => setMsg({ ok: false, text: e.message }));
  }, [db]);

  const run = async (fn: () => Promise<string>) => {
    setBusy(true);
    setMsg(null);
    try {
      setMsg({ ok: true, text: await fn() });
    } catch (e: any) {
      setMsg({ ok: false, text: e.message });
    }
    setBusy(false);
  };

  const foundCount = Object.keys(mission?.found || {}).length;

  return (
    <Screen back>
      <PageTitle icon="tehtava">Salainen tehtävä</PageTitle>
      <p className="mb-4 opacity-80">
        Etsi kohteesi vihjeen avulla, mene juttelemaan ja pyydä häneltä hänen salainen koodinsa. Saat {MISSION_FIND} p (viidestä ensimmäisestä, sen jälkeen {MISSION_LATER} p) ja kohteesi {MISSION_FOUND} p,
        ja opitte toistenne nimimerkit. Sen jälkeen saat uuden kohteen.
      </p>
      <EventBanner db={db} />

      {jail ? (
        <JailScreen remaining={jail.remaining} by={jail.by} />
      ) : (
        <div className="mb-5 rounded-3xl bg-metsa p-5">
          <div className="text-sm uppercase tracking-widest opacity-70">Kohteesi</div>
          {mission === undefined ? (
            <div className="py-4 opacity-70">Ladataan…</div>
          ) : mission?.target ? (
            <>
              <div className="text-3xl font-black">{names.nameOf(mission.target)}</div>
              <div className="mt-2 text-lg">
                Vihje: <b>{mission.hint || "ei vihjettä, kysele ympäriltäsi!"}</b>
              </div>
              <form
                className="mt-4 flex gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  run(async () => {
                    const r = await gameAction(db, { action: "missionClaim", code });
                    setCode("");
                    return `Löysit kohteesi ${r.nick}! +${r.points} p 🎉`;
                  });
                }}
              >
                <input
                  inputMode="numeric"
                  maxLength={4}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ""))}
                  placeholder="Kohteen koodi"
                  className="w-0 flex-1 rounded-xl px-4 py-3 text-center text-2xl font-bold tracking-widest text-yotaivas"
                />
                <button disabled={busy || code.length !== 4} className="rounded-xl bg-hilla px-5 text-lg font-bold disabled:opacity-40">
                  Löysin!
                </button>
              </form>
            </>
          ) : (
            <div className="py-2 text-lg">Ei uusia kohteita juuri nyt. Palaa myöhemmin, kun pelaajia tulee lisää!</div>
          )}
          {foundCount > 0 && (
            <div className="mt-3 text-sm opacity-80">
              Löydetty: {foundCount} · seuraavasta {missionPoints(foundCount)} p
              {foundCount < MISSION_FULL_COUNT && ` (täysiä löytöjä jäljellä ${MISSION_FULL_COUNT - foundCount})`}
            </div>
          )}
        </div>
      )}

      {msg && <p className={cn("mb-4 rounded-xl p-3", msg.ok ? "bg-metsa" : "bg-puolukka/80")}>{msg.text}</p>}

      <div className="rounded-3xl bg-white/10 p-5">
        <div className="text-sm uppercase tracking-widest opacity-70">Sinun salainen koodisi</div>
        <div className="text-5xl font-black tracking-[0.3em] text-jakala">{me.code}</div>
        <p className="mt-2 text-sm opacity-80">Joku saattaa etsiä sinua! Kerro koodi, kun hän löytää sinut. Saat itsekin pisteitä.</p>
        <form
          className="mt-4 flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await gameAction(db, { action: "setHint", hint });
              return "Vihje päivitetty";
            });
          }}
        >
          <label className="text-sm opacity-80">Vihje itsestäsi etsijöille</label>
          <div className="flex gap-2">
            <input
              maxLength={80}
              value={hint}
              onChange={(e) => setHint(e.target.value)}
              placeholder="esim. punainen villapaita"
              className="w-0 flex-1 rounded-xl px-4 py-2 text-lg text-yotaivas"
            />
            <button disabled={busy} className="rounded-xl bg-white/20 px-4 font-bold">
              Tallenna
            </button>
          </div>
        </form>
      </div>
    </Screen>
  );
}
