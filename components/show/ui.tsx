"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { AnimatePresence, animate as animateValue, motion } from "framer-motion";
import { COLORS, PlayerScore, SHAPES } from "@/lib/show/types";
import { cn } from "@/lib/utils";

type Flake = { id: number; left: number; size: number; dur: number; delay: number; drift: number; opacity: number };

export function Snow({ count = 60 }: { count?: number }) {
  // Satunnaisuus vasta selaimessa, ettei palvelin- ja selainrenderöinti eroa
  const [flakes, setFlakes] = useState<Flake[]>([]);
  useEffect(() => {
    setFlakes(
      Array.from({ length: count }, (_, i) => ({
        id: i,
        left: Math.random() * 100,
        size: 2 + Math.random() * 5,
        dur: 8 + Math.random() * 14,
        delay: -Math.random() * 20,
        drift: (Math.random() - 0.5) * 80,
        opacity: 0.3 + Math.random() * 0.6,
      }))
    );
  }, [count]);
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
      {flakes.map((f) => (
        <span
          key={f.id}
          className="absolute -top-4 rounded-full bg-white snowflake"
          style={
            {
              left: `${f.left}%`,
              width: f.size,
              height: f.size,
              opacity: f.opacity,
              animationDuration: `${f.dur}s`,
              animationDelay: `${f.delay}s`,
              "--drift": `${f.drift}px`,
            } as React.CSSProperties
          }
        />
      ))}
    </div>
  );
}

export function Qr({ url, size = 280, dark = "#002350", margin = 1 }: { url: string; size?: number; dark?: string; margin?: number }) {
  const [src, setSrc] = useState<string>("");
  useEffect(() => {
    QRCode.toDataURL(url, { width: size * 2, margin, color: { dark, light: "#FFFFFF" } })
      .then(setSrc)
      .catch(() => setSrc(""));
  }, [url, size, dark, margin]);
  if (!src) return <div style={{ width: size, height: size }} />;
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} width={size} height={size} alt={`QR-koodi: ${url}`} className="rounded-2xl" />;
}

export function CountdownRing({
  remainingMs,
  totalMs,
  size = 140,
}: {
  remainingMs: number;
  totalMs: number;
  size?: number;
}) {
  const r = size / 2 - 10;
  const c = 2 * Math.PI * r;
  const frac = Math.max(0, Math.min(1, remainingMs / totalMs));
  const secs = Math.ceil(remainingMs / 1000);
  const urgent = secs <= 5;
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} stroke="rgba(255,255,255,0.15)" strokeWidth={10} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          stroke={urgent ? "#F1334B" : "#F06721"}
          strokeWidth={10}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - frac)}
          style={{ transition: "stroke-dashoffset 0.2s linear" }}
        />
      </svg>
      <div
        className={cn(
          "absolute inset-0 flex items-center justify-center font-bold tabular-nums",
          urgent && secs > 0 && "animate-pulse text-puolukka"
        )}
        style={{ fontSize: size * 0.38 }}
      >
        {Math.max(secs, 0)}
      </div>
    </div>
  );
}

export function OptionBadge({ i, className }: { i: number; className?: string }) {
  return (
    <span
      className={cn("inline-flex items-center justify-center rounded-xl text-white shrink-0", className)}
      style={{ background: COLORS[i % COLORS.length] }}
    >
      {SHAPES[i % SHAPES.length]}
    </span>
  );
}

/** Luku, joka laskee näyttävästi arvosta toiseen */
export function CountUp({ from, to, duration = 1.4, delay = 0 }: { from: number; to: number; duration?: number; delay?: number }) {
  const [v, setV] = useState(from);
  useEffect(() => {
    setV(from);
    const c = animateValue(from, to, { duration, delay, ease: [0.16, 1, 0.3, 1], onUpdate: (x) => setV(Math.round(x)) });
    return () => c.stop();
  }, [from, to, duration, delay]);
  return <>{v.toLocaleString("fi-FI")}</>;
}

/** Konfettisade brändiväreillä (voittajan julkistus) */
export function Confetti({ count = 120 }: { count?: number }) {
  const [bits] = useState(() =>
    Array.from({ length: count }, (_, i) => ({
      id: i,
      x: Math.random() * 100,
      drift: (Math.random() - 0.5) * 30,
      delay: Math.random() * 0.8,
      dur: 2.8 + Math.random() * 2.2,
      rot: (Math.random() - 0.5) * 900,
      w: 8 + Math.random() * 10,
      round: Math.random() < 0.3,
      color: ["#F06721", "#F5C400", "#C882A0", "#E1E1E1", "#4FA3D9", "#2E8B57"][i % 6],
    }))
  );
  return (
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden" aria-hidden>
      {bits.map((b) => (
        <motion.span
          key={b.id}
          className={cn("absolute top-0", b.round ? "rounded-full" : "rounded-sm")}
          style={{ left: `${b.x}%`, width: b.w, height: b.round ? b.w : b.w * 0.45, background: b.color }}
          initial={{ y: "-5vh", x: 0, rotate: 0, opacity: 1 }}
          animate={{ y: "110vh", x: `${b.drift}vw`, rotate: b.rot, opacity: [1, 1, 0.8] }}
          transition={{ duration: b.dur, delay: b.delay, ease: "easeIn" }}
        />
      ))}
    </div>
  );
}

export function Leaderboard({
  scores,
  limit = 10,
  animate = true,
  highlightUid,
  compact,
}: {
  scores: Record<string, PlayerScore> | null | undefined;
  limit?: number;
  animate?: boolean;
  highlightUid?: string;
  compact?: boolean;
}) {
  const rows = Object.entries(scores || {}).map(([uid, s]) => ({ uid, ...s }));
  const [showNew, setShowNew] = useState(!animate);
  useEffect(() => {
    if (!animate) return;
    setShowNew(false);
    const t = setTimeout(() => setShowNew(true), 1400);
    return () => clearTimeout(t);
  }, [animate, scores]);

  const sorted = rows
    .slice()
    .sort((a, b) =>
      showNew ? b.total - a.total || a.name.localeCompare(b.name) : b.prevTotal - a.prevTotal || a.name.localeCompare(b.name)
    )
    .slice(0, limit);

  return (
    <div className="flex w-full flex-col gap-2">
      <AnimatePresence>
        {sorted.map((r, i) => {
          const delta = r.total - r.prevTotal;
          const move = r.prevRank - r.rank;
          const lead = showNew && i === 0;
          return (
            <motion.div
              layout
              key={r.uid}
              initial={{ opacity: 0, x: -60, scale: 0.95 }}
              animate={{ opacity: 1, x: 0, scale: 1 }}
              transition={{
                layout: { type: "spring", stiffness: 90, damping: 16 },
                default: { type: "spring", stiffness: 140, damping: 16, delay: animate && !showNew ? i * 0.07 : 0 },
              }}
              className={cn(
                "relative flex items-center gap-4 overflow-hidden rounded-2xl px-5",
                compact ? "py-2 text-lg" : "py-3 text-2xl",
                lead ? "bg-hilla text-white shadow-[0_0_40px_rgba(240,103,33,0.55)]" : "bg-white/10",
                highlightUid === r.uid && "ring-4 ring-jakala"
              )}
            >
              {/* Nousijan välähdys */}
              {showNew && move > 0 && (
                <motion.span
                  className="absolute inset-0 bg-jakala"
                  initial={{ opacity: 0.55 }}
                  animate={{ opacity: 0 }}
                  transition={{ duration: 1.4, delay: 0.3 }}
                />
              )}
              <span className="relative w-10 font-bold tabular-nums">{showNew ? r.rank : i + 1}.</span>
              <span className="relative flex flex-1 items-center gap-2 truncate font-medium">
                {lead && (
                  <motion.span initial={{ scale: 0, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", delay: 0.4 }}>
                    👑
                  </motion.span>
                )}
                <span className="truncate">{r.name}</span>
                {r.streak >= 3 && <span className="text-base text-jakala">🔥{r.streak}</span>}
              </span>
              {showNew && move > 0 && (
                <motion.span initial={{ y: 12, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="relative text-base font-bold text-jakala">
                  ▲{move}
                </motion.span>
              )}
              {showNew && move < 0 && <span className="relative text-base text-kanerva">▼{-move}</span>}
              {delta > 0 && (
                <span className={cn("relative text-base tabular-nums", showNew ? "opacity-60" : "font-bold text-jakala")}>+{delta}</span>
              )}
              <span className="relative w-32 text-right font-bold tabular-nums">
                {showNew && animate ? <CountUp from={r.prevTotal} to={r.total} /> : (showNew ? r.total : r.prevTotal).toLocaleString("fi-FI")}
              </span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
