"use client";
// Tonttupeukut: nimetön kiitos tai kehu toiselle osallistujalle.
import { useEffect, useState } from "react";
import { JoinGate, Screen } from "@/components/games/common";
import { gameAction } from "@/lib/games/client";
import { useValue } from "@/lib/show/hooks";
import type { Backend } from "@/lib/show/backend";
import { KUDOS_MAX } from "@/lib/games/social";
import { cn } from "@/lib/utils";

export default function PeukutPage() {
  return <JoinGate>{({ db }) => <Peukut db={db} />}</JoinGate>;
}

function Peukut({ db }: { db: Backend }) {
  const received = useValue<Record<string, { msg: string; at: number }>>(db, `kudos/${db.uid}`);
  const [names, setNames] = useState<string[]>([]);
  const [left, setLeft] = useState<number | null>(null);
  const [to, setTo] = useState("");
  const [text, setText] = useState("");
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    gameAction<{ names: string[]; left: number }>(db, { action: "kudosNames" })
      .then((r) => {
        setNames(r.names);
        setLeft(r.left);
      })
      .catch((e) => setMsg({ ok: false, text: e.message }));
  }, [db]);

  const list = Object.values(received || {}).sort((a, b) => b.at - a.at);

  return (
    <Screen back>
      <h1 className="mb-1 text-4xl font-black">💛 Tonttupeukut</h1>
      <p className="mb-4 opacity-80">
        Anna nimetön peukku jollekulle, joka on ilahduttanut sinua tänä vuonna. Saaja ei näe, keneltä peukku tuli. Voit antaa {KUDOS_MAX} peukkua, yhden
        kullekin. Eniten peukkuja saanut palkitaan maanantaina lämpimimpänä tonttuna!
      </p>
      <form
        className="mb-5 flex flex-col gap-3 rounded-3xl bg-white/10 p-4"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setMsg(null);
          try {
            const r = await gameAction<{ left: number }>(db, { action: "kudos", realName: to, msg: text });
            setLeft(r.left);
            setMsg({ ok: true, text: `Peukku lähetetty henkilölle ${to} 💛` });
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
            <option key={n} value={n}>
              {n}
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
        <button disabled={busy || !to || left === 0} className="rounded-2xl bg-hilla py-3 text-lg font-bold disabled:opacity-40">
          Lähetä peukku {left !== null && `(${left} jäljellä)`}
        </button>
      </form>
      {msg && <p className={cn("mb-4 rounded-xl p-3", msg.ok ? "bg-metsa" : "bg-puolukka/80")}>{msg.text}</p>}
      <h2 className="mb-2 font-bold">Saamasi peukut: {list.length}</h2>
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
