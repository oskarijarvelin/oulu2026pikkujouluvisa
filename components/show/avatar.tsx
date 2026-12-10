"use client";
// Profiilikuva ja kuvanvalitsin (kirjasto: lib/show/avatars.ts)
import { AVATARS, type AvatarDef } from "@/lib/show/avatars";
import { cn } from "@/lib/utils";

export function Avatar({ a, className, style }: { a: AvatarDef; className?: string; style?: React.CSSProperties }) {
  return (
    <span
      role="img"
      aria-label={a.label}
      className={cn("flex aspect-square select-none items-center justify-center rounded-full leading-none shadow-lg ring-4 ring-white/80", className)}
      style={{ background: a.bg, ...style }}
    >
      <span style={{ fontSize: "72%" }}>{a.emoji}</span>
    </span>
  );
}

export function AvatarPicker({ value, onChange }: { value?: string; onChange: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-label="Profiilikuva" className="grid grid-cols-6 gap-2">
      {AVATARS.map((a) => (
        <button
          key={a.id}
          type="button"
          role="radio"
          aria-checked={value === a.id}
          aria-label={a.label}
          onClick={() => onChange(a.id)}
          className={cn("rounded-full p-0.5 transition", value === a.id ? "scale-110 bg-hilla" : "opacity-80 hover:opacity-100")}
        >
          <Avatar a={a} className="w-full text-[min(13vw,3.6rem)] ring-2" />
        </button>
      ))}
    </div>
  );
}
