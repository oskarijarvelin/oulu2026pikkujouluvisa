"use client";
// Yhteinen chat. Viestit näkyvät nimellä, jonka katsoja tuntee (nimimerkki tai 🦌#123).
// Toripolliisin kuiskaukset näkyvät vain vastaanottajalle.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { JoinGate, Screen, useNames } from "@/components/games/common";
import { EffectOverlay } from "@/components/games/effects";
import { gameAction } from "@/lib/games/client";
import { CHAT_MAX, POLIISI, type ChatEffect, type ChatMsg, type PrivateMsg } from "@/lib/games/chat";
import { useNow, useValue } from "@/lib/show/hooks";
import type { Backend } from "@/lib/show/backend";
import { markChatSeen } from "@/components/games/bottom-nav";
import { Icon, PageTitle } from "@/components/brand/icons";
import { cn } from "@/lib/utils";

export default function ChatPage() {
  return <JoinGate>{({ db }) => <Chat db={db} />}</JoinGate>;
}

type Item = { id: string; at: number; text: string; by?: string; whisper?: boolean };
const SHOW = 150;

function Chat({ db }: { db: Backend }) {
  const chat = useValue<Record<string, ChatMsg>>(db, "chat");
  const priv = useValue<Record<string, PrivateMsg>>(db, `chatPrivate/${db.uid}`);
  const mute = useValue<{ until: number }>(db, `chatMute/${db.uid}`);
  const names = useNames(db);
  const now = useNow(db, 5000);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [effect, setEffect] = useState<{ kind: ChatEffect; caption?: string } | null>(null);
  const endRef = useRef<HTMLDivElement>(null);

  const items = useMemo<Item[]>(() => {
    const pub = Object.entries(chat || {}).map(([id, m]) => ({ id, at: m.at, text: m.text, by: m.by }));
    const pv = Object.entries(priv || {}).map(([id, m]) => ({ id: "p" + id, at: m.at, text: m.text, whisper: true }));
    return [...pub, ...pv].sort((a, b) => a.at - b.at).slice(-SHOW);
  }, [chat, priv]);

  const lastAt = items.length ? items[items.length - 1].at : 0;
  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end", behavior: "smooth" });
    markChatSeen(lastAt);
  }, [lastAt]);

  const muted = mute?.until && mute.until > now ? Math.ceil((mute.until - now) / 60000) : 0;
  const clearEffect = useCallback(() => setEffect(null), []);

  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setErr(null);
    try {
      const r = await gameAction<{ posted: boolean; effect?: ChatEffect; points?: number; first?: boolean }>(db, { action: "chat", text });
      setText("");
      if (r.effect) {
        const caption =
          r.effect === "aurora"
            ? r.first
              ? `🌌 Revontulet! Löysit tonttujen salaisuuden${r.points ? ` +${r.points}\u00a0p` : ""}`
              : "🌌 Revontulet loistavat taas"
            : r.effect === "glogi"
              ? r.first
                ? `🍷 Glögiä kaikille!${r.points ? ` +${r.points}\u00a0p` : ""}`
                : "🍷 Lisää glögiä!"
              : r.points
                ? `👮 Toripolliisi on tyytyväinen! +${r.points}\u00a0p`
                : undefined;
        setEffect({ kind: r.effect, caption });
      }
    } catch (e: any) {
      setErr(e.message);
    }
    setBusy(false);
  };

  return (
    <Screen back>
      <EffectOverlay effect={effect?.kind ?? null} caption={effect?.caption} onDone={clearEffect} />
      <PageTitle icon="chat">Chat</PageTitle>
      <p className="mb-4 text-sm opacity-75">Kaikille näkyvä keskustelu. Ole kiltti, {POLIISI} valvoo.</p>

      <div className="flex flex-1 flex-col gap-2 pb-20">
        {!items.length && <div className="rounded-2xl bg-white/10 p-4 text-center opacity-70">Ei vielä viestejä. Aloita sinä!</div>}
        {items.map((m, k) => {
          const mine = m.by === db.uid;
          const prev = items[k - 1];
          const grouped = prev && !prev.whisper && !m.whisper && prev.by === m.by && m.at - prev.at < 120_000;
          if (m.whisper)
            return (
              <div key={m.id} className="my-1 rounded-2xl border border-dashed border-jakala/60 bg-perameri/60 px-4 py-3 text-sm">
                <div className="mb-0.5 flex items-center gap-1.5 text-xs font-bold text-jakala">
                  <Icon name="poliisi" className="h-4 w-4" /> {POLIISI} kuiskaa vain sinulle
                </div>
                {m.text}
              </div>
            );
          return (
            <div key={m.id} className={cn("flex flex-col", mine ? "items-end" : "items-start", grouped && "-mt-1")}>
              {!grouped && !mine && <div className="mb-0.5 ml-3 text-xs font-semibold text-jakala">{names.nameOf(m.by)}</div>}
              <div
                className={cn(
                  "max-w-[85%] whitespace-pre-wrap break-words rounded-3xl px-4 py-2 leading-snug",
                  mine ? "rounded-br-lg bg-hilla" : "rounded-bl-lg bg-white/15"
                )}
              >
                {m.text}
              </div>
              {!grouped && (
                <div className={cn("mt-0.5 text-[10px] opacity-50", mine ? "mr-3" : "ml-3")}>
                  {new Date(m.at).toLocaleTimeString("fi-FI", { hour: "2-digit", minute: "2-digit" })}
                </div>
              )}
            </div>
          );
        })}
        <div ref={endRef} />
      </div>

      {/* Kirjoituskenttä alanavigaation yläpuolella */}
      <div className="fixed inset-x-0 bottom-[calc(4.25rem+env(safe-area-inset-bottom))] z-20 px-4">
        <div className="mx-auto max-w-lg">
          {err && <div className="mb-2 rounded-xl bg-puolukka px-3 py-2 text-sm">{err}</div>}
          {muted ? (
            <div className="flex items-center justify-center gap-2 rounded-2xl bg-white/15 px-4 py-3 text-sm backdrop-blur">
              <Icon name="hiljennys" className="h-4 w-4" /> Juontaja hiljensi sinut vielä {muted} min
            </div>
          ) : (
            <form onSubmit={send} className="flex gap-2 rounded-full bg-yotaivas/85 p-1.5 shadow-xl ring-1 ring-white/15 backdrop-blur-xl">
              <input
                value={text}
                onChange={(e) => setText(e.target.value.slice(0, CHAT_MAX))}
                placeholder="Kirjoita viesti…"
                enterKeyHint="send"
                autoComplete="off"
                className="w-0 flex-1 rounded-full bg-transparent px-4 text-base text-white placeholder:text-white/50 focus:outline-none"
              />
              <button
                disabled={busy || !text.trim()}
                aria-label="Lähetä"
                className="flex h-10 w-10 items-center justify-center rounded-full bg-hilla transition-transform active:scale-90 disabled:opacity-40"
              >
                <Icon name="laheta" strokeWidth={2.8} />
              </button>
            </form>
          )}
        </div>
      </div>
    </Screen>
  );
}
