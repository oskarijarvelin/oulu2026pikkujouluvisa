"use client";
import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { AnimatePresence, motion } from "framer-motion";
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

export function Qr({ url, size = 280 }: { url: string; size?: number }) {
  const [src, setSrc] = useState<string>("");
  useEffect(() => {
    QRCode.toDataURL(url, { width: size * 2, margin: 1, color: { dark: "#002350", light: "#FFFFFF" } })
      .then(setSrc)
      .catch(() => setSrc(""));
  }, [url, size]);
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
    const t = setTimeout(() => setShowNew(true), 1200);
    return () => clearTimeout(t);
  }, [animate, scores]);

  const sorted = rows
    .slice()
    .sort((a, b) =>
      showNew ? b.total - a.total || a.name.localeCompare(b.name) : b.prevTotal - a.prevTotal || a.name.localeCompare(b.name)
    )
    .slice(0, limit);

  return (
    <div className="flex flex-col gap-2 w-full">
      <AnimatePresence>
        {sorted.map((r, i) => {
          const delta = r.total - r.prevTotal;
          const move = r.prevRank - r.rank;
          return (
            <motion.div
              layout
              key={r.uid}
              initial={{ opacity: 0, x: -30 }}
              animate={{ opacity: 1, x: 0 }}
              transition={{ type: "spring", stiffness: 120, damping: 18 }}
              className={cn(
                "flex items-center gap-4 rounded-2xl px-5",
                compact ? "py-2 text-lg" : "py-3 text-2xl",
                i === 0 ? "bg-hilla text-white" : "bg-white/10",
                highlightUid === r.uid && "ring-4 ring-jakala"
              )}
            >
              <span className="w-10 font-bold tabular-nums">{showNew ? r.rank : i + 1}.</span>
              <span className="flex-1 truncate font-medium">{r.name}</span>
              {showNew && move > 0 && <span className="text-base text-green-300">▲{move}</span>}
              {showNew && move < 0 && <span className="text-base text-red-300">▼{-move}</span>}
              {delta > 0 && (
                <span className={cn("text-base tabular-nums", showNew ? "opacity-60" : "text-jakala")}>+{delta}</span>
              )}
              <span className="w-28 text-right font-bold tabular-nums">{showNew ? r.total : r.prevTotal}</span>
            </motion.div>
          );
        })}
      </AnimatePresence>
    </div>
  );
}
