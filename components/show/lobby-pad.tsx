"use client";
// Pelaajan puhelin show'n aulassa: oma profiilikuva, ohjausalue (pienoiskuva isosta näytöstä),
// hyppynappi ja kuvan vaihto. Sijainti kirjoitetaan polkuun lobby/{uid}, jota iso näyttö seuraa.
import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import type { Backend } from "@/lib/show/backend";
import { useValue } from "@/lib/show/hooks";
import { avatarOf, defaultSpot, type LobbySpot } from "@/lib/show/avatars";
import { Avatar, AvatarPicker } from "./avatar";

const SEND_EVERY_MS = 120;
const clamp = (v: number) => Math.min(1, Math.max(0, Math.round(v * 1000) / 1000));

export function LobbyPad({ db }: { db: Backend }) {
  const avatarId = useValue<string>(db, `avatars/${db.uid}`);
  const saved = useValue<LobbySpot>(db, `lobby/${db.uid}`);
  const drawing = useValue<string>(db, `drawings/${db.uid}`);
  const a = avatarOf(avatarId, db.uid, drawing);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [picking, setPicking] = useState(false);
  const [hop, setHop] = useState(0);
  const pad = useRef<HTMLDivElement>(null);
  const last = useRef({ at: 0, timer: undefined as ReturnType<typeof setTimeout> | undefined, pending: null as { x: number; y: number } | null });

  const spot = pos || (saved ? { x: saved.x, y: saved.y } : defaultSpot(db.uid));

  const send = (p: { x: number; y: number }) => {
    const L = last.current;
    L.pending = p;
    const flush = () => {
      if (!L.pending) return;
      L.at = Date.now();
      db.update({ [`lobby/${db.uid}/x`]: L.pending.x, [`lobby/${db.uid}/y`]: L.pending.y }).catch(() => {});
      L.pending = null;
    };
    const wait = SEND_EVERY_MS - (Date.now() - L.at);
    clearTimeout(L.timer);
    if (wait <= 0) flush();
    else L.timer = setTimeout(flush, wait);
  };
  useEffect(() => () => clearTimeout(last.current.timer), []);

  const move = (e: React.PointerEvent) => {
    const r = pad.current!.getBoundingClientRect();
    const p = { x: clamp((e.clientX - r.left) / r.width), y: clamp((e.clientY - r.top) / r.height) };
    setPos(p);
    send(p);
  };

  const jump = () => {
    setHop((h) => h + 1);
    db.update({ [`lobby/${db.uid}/x`]: spot.x, [`lobby/${db.uid}/y`]: spot.y, [`lobby/${db.uid}/j`]: db.now() }).catch(() => {});
  };

  return (
    <div className="flex flex-1 flex-col items-center gap-4 pt-2 text-center">
      <div>
        <div className="text-3xl font-black">Olet mukana! 🎄</div>
        <div className="opacity-80">Peli alkaa pian. Liikuta kuvaasi isolla näytöllä!</div>
      </div>

      <div
        ref={pad}
        onPointerDown={(e) => {
          (e.target as Element).setPointerCapture?.(e.pointerId);
          move(e);
        }}
        onPointerMove={(e) => e.buttons && move(e)}
        className="relative aspect-[16/10] w-full touch-none overflow-hidden rounded-3xl border-2 border-dashed border-white/30 bg-white/5"
        aria-label="Ohjausalue: liikuta sormella"
      >
        <span className="pointer-events-none absolute inset-x-0 bottom-2 text-xs opacity-50">Vedä sormella, niin kuvasi liikkuu</span>
        <motion.div
          className="pointer-events-none absolute w-14"
          style={{ x: "-50%", y: "-50%" }}
          animate={{ left: `${spot.x * 100}%`, top: `${spot.y * 100}%` }}
          transition={{ type: "spring", stiffness: 400, damping: 30 }}
        >
          <motion.div key={hop} animate={hop ? { y: [0, -26, 0], scale: [1, 1.15, 1] } : undefined} transition={{ duration: 0.5 }}>
            <Avatar a={a} className="w-14 text-[3.5rem] ring-2" />
          </motion.div>
        </motion.div>
      </div>

      <div className="grid w-full grid-cols-2 gap-3">
        <button onClick={jump} className="rounded-2xl bg-hilla py-4 text-xl font-bold active:scale-95">
          Hyppää!
        </button>
        <button onClick={() => setPicking((v) => !v)} className="rounded-2xl bg-white/15 py-4 text-xl font-bold">
          {picking ? "Valmis" : "Vaihda kuva"}
        </button>
      </div>

      <AnimatePresence>
        {picking && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="w-full overflow-hidden">
            <AvatarPicker
              value={a.id}
              drawing={drawing}
              onChange={(id) => {
                db.set(`avatars/${db.uid}`, id).catch(() => {});
              }}
              onDrawn={(url) => {
                db.set(`drawings/${db.uid}`, url).catch(() => {});
              }}
            />
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
