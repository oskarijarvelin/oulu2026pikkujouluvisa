"use client";
// Piilokiitokset: nimetön kiitos tai kehu toiselle osallistujalle.
import { useEffect, useState } from "react";
import { JoinGate, Screen } from "@/components/games/common";
import { gameAction } from "@/lib/games/client";
import { useValue } from "@/lib/show/hooks";
import type { Backend } from "@/lib/show/backend";
import { PageTitle } from "@/components/brand/icons";
import { cn } from "@/lib/utils";

export default function PeukutPage() {
  return <JoinGate>{({ db }) => <Peukut db={db} />}</JoinGate>;
}

function Peukut({ db }: { db: Backend }) {
  const received = useValue<Record<string, { msg: string; at: number }>>(db, `kudos/${db.uid}`);
  const [names, setNames] = useState<string[]>([]);
  const [given, setGiven] = useState<string[]>([]);
  const [to, setTo] = useState("");
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    gameAction<{ names: string[]; given: string[] }>(db, { action: "kudosNames" })
      .then((r) => {
        setNames(r.names);
        setGiven(r.given);
      })
      .catch((e) => setMsg({ ok: false, text: e.message }));
  }, [db]);

  const list = Object.values(received || {}).sort((a, b) => b.at - a.at);

  return (
    <Screen back>
      <PageTitle icon="peukut">Piilokiitos</PageTitle>
      <p className="mb-4 opacity-80">
        Lähetä piilokiitos jollekulle, joka on ilahduttanut sinua tänä vuonna. Saaja ei näe, keneltä kiitos tuli. Piilokiitoksia saa jakaa niin monelle
        kuin haluaa, yhden kullekin. Eniten piilokiitoksia saanut palkitaan maanantaina lämpimimpänä tonttuna!
      </p>
      <form
        className="mb-5 flex flex-col gap-3 rounded-3xl bg-white/10 p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMsg(null);
          try {
            await gameAction(db, { action: "kudos", realName: to, msg: text });
            setGiven((g) => [...g, to]);
            setMsg({ ok: true, text: `Piilokiitos lähetetty henkilölle ${to} 💛` });
            setTo("");
            setText("");
          } catch (er: any) {
            setMsg({ ok: false, text: er.message });
          }
          setBusy(false);
        }}
      >
        <select value={to} onChange={(e) => setTo(e.target.value)} className="rounded-xl px-3 py-3 text-lg text-yotaivas">
          <option value="">Kenelle?</option>
          {names.map((n) => (
            <option key={n} value={n} disabled={given.includes(n)}>
              {given.includes(n) ? `💛 ${n} (annettu)` : n}
            </option>
          ))}
        </select>
        <textarea
          maxLength={100}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="Kiitos tai kehu (vapaaehtoinen)"
          rows={2}
          className="rounded-xl px-4 py-3 text-lg text-yotaivas"
        />
        <button disabled={busy || !to} className="rounded-2xl bg-hilla py-3 text-lg font-bold disabled:opacity-40">
          Lähetä piilokiitos {given.length > 0 && `(annettu ${given.length})`}
        </button>
      </form>
      {msg && <p className={cn("mb-4 rounded-xl p-3", msg.ok ? "bg-metsa" : "bg-puolukka/80")}>{msg.text}</p>}
      <h2 className="mb-2 font-bold">Saamasi piilokiitokset: {list.length}</h2>
      <div className="flex flex-col gap-2">
        {list.map((k) => (
          <div key={k.at} className="rounded-2xl bg-white/10 px-4 py-3">
            💛 {k.msg || <span className="opacity-60">(ei viestiä)</span>}
          </div>
        ))}
      </div>
    </Screen>
  );
}
