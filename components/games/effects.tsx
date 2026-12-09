"use client";
// Pääsiäismunien koko näytön efektit: revontulet, glögisade ja Toripolliisin vilkkuvalot.
import { useEffect, useMemo } from "react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import type { ChatEffect } from "@/lib/games/chat";

const GLOGI = ["🍷", "☕", "🎄", "✨"];
const DURATION: Record<ChatEffect, number> = { aurora: 5000, glogi: 4200, poliisi: 2200 };

export function EffectOverlay({ effect, caption, onDone }: { effect: ChatEffect | null; caption?: string; onDone: () => void }) {
  useEffect(() => {
    if (!effect) return;
    const t = setTimeout(onDone, DURATION[effect]);
    return () => clearTimeout(t);
  }, [effect, onDone]);

  return (
    <AnimatePresence>
      {effect && (
        <motion.div
          key={effect}
          className="pointer-events-none fixed inset-0 z-50 overflow-hidden"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.4 }}
        >
          {effect === "aurora" && <Aurora />}
          {effect === "glogi" && <Rain emojis={GLOGI} />}
          {effect === "poliisi" && <Siren />}
          {caption && (
            <motion.div
              initial={{ scale: 0.6, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              transition={{ type: "spring", stiffness: 220, damping: 14, delay: 0.3 }}
              className="absolute inset-x-6 top-1/3 rounded-3xl bg-yotaivas/80 p-5 text-center text-2xl font-black text-white shadow-2xl backdrop-blur"
            >
              {caption}
            </motion.div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Aurora() {
  const reduce = useReducedMotion();
  const bands = [
    { c: "rgba(70,255,160,0.95)", top: "2%", d: 0 },
    { c: "rgba(170,110,255,0.85)", top: "14%", d: 0.4 },
    { c: "rgba(60,230,255,0.8)", top: "26%", d: 0.8 },
  ];
  return (
    <div className="absolute inset-0 bg-[#000a1f]/75">
      {bands.map((b, i) => (
        <motion.div
          key={i}
          className="absolute -left-1/4 h-[30vh] w-[150%] rounded-[50%] blur-2xl"
          style={{ top: b.top, background: `linear-gradient(90deg, transparent 5%, ${b.c} 50%, transparent 95%)`, mixBlendMode: "screen" }}
          initial={{ x: "-10%", skewY: -8, opacity: 0 }}
          animate={reduce ? { opacity: 1 } : { x: ["-10%", "8%", "-4%"], skewY: [-8, 6, -4], opacity: [0, 1, 1] }}
          transition={{ duration: 4.5, delay: b.d, ease: "easeInOut", times: [0, 0.3, 1] }}
        />
      ))}
    </div>
  );
}

function Rain({ emojis }: { emojis: string[] }) {
  const reduce = useReducedMotion();
  const drops = useMemo(
    () =>
      Array.from({ length: reduce ? 10 : 36 }, (_, i) => ({
        e: emojis[i % emojis.length],
        x: Math.random() * 100,
        d: Math.random() * 1.6,
        s: 1.6 + Math.random() * 1.6,
        r: (Math.random() - 0.5) * 120,
        size: 28 + Math.random() * 26,
      })),
    [emojis, reduce]
  );
  return (
    <>
      {drops.map((p, i) => (
        <motion.div
          key={i}
          className="absolute top-0"
          style={{ left: `${p.x}%`, fontSize: p.size }}
          initial={{ y: "-15vh", rotate: 0 }}
          animate={{ y: "110vh", rotate: p.r }}
          transition={{ duration: p.s, delay: p.d, ease: "easeIn" }}
        >
          {p.e}
        </motion.div>
      ))}
    </>
  );
}

function Siren() {
  return (
    <motion.div
      className="absolute inset-0"
      animate={{
        background: [
          "radial-gradient(circle at 0% 0%, rgba(40,90,255,0.55), transparent 60%)",
          "radial-gradient(circle at 100% 0%, rgba(255,40,60,0.55), transparent 60%)",
          "radial-gradient(circle at 0% 0%, rgba(40,90,255,0.55), transparent 60%)",
          "radial-gradient(circle at 100% 0%, rgba(255,40,60,0.55), transparent 60%)",
        ],
      }}
      transition={{ duration: 1.6, ease: "linear" }}
    >
      <motion.div
        className="absolute bottom-24 left-1/2 -translate-x-1/2 text-8xl"
        initial={{ y: 200 }}
        animate={{ y: [200, 0, 0, 200] }}
        transition={{ duration: 2.1, times: [0, 0.25, 0.8, 1] }}
      >
        👮
      </motion.div>
    </motion.div>
  );
}
