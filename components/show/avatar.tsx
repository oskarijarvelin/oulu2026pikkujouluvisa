"use client";
// Profiilikuva, kuvanvalitsin ja oman kuvan piirtotyökalu (kirjasto: lib/show/avatars.ts)
import { useEffect, useRef, useState } from "react";
import { AVATARS, DRAWN_ID, DRAWING_MAX_CHARS, type AvatarDef } from "@/lib/show/avatars";
import { cn } from "@/lib/utils";

export function Avatar({ a, className, style }: { a: AvatarDef; className?: string; style?: React.CSSProperties }) {
  return (
    <span
      role="img"
      aria-label={a.label}
      className={cn(
        "flex aspect-square select-none items-center justify-center overflow-hidden rounded-full leading-none shadow-lg ring-4 ring-white/80",
        className
      )}
      style={{ background: a.bg, ...style }}
    >
      {a.img ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={a.img} alt="" draggable={false} className="h-full w-full object-cover" />
      ) : (
        <span style={{ fontSize: "72%" }}>{a.emoji}</span>
      )}
    </span>
  );
}

export function AvatarPicker({
  value,
  onChange,
  drawing,
  onDrawn,
}: {
  value?: string;
  onChange: (id: string) => void;
  /** Pelaajan oma piirros (data-URL), jos sellainen on */
  drawing?: string | null;
  /** Annettuna valitsimessa on myös "Piirrä oma" -ruutu */
  onDrawn?: (dataUrl: string) => void;
}) {
  const [drawingOpen, setDrawingOpen] = useState(false);
  if (drawingOpen && onDrawn)
    return (
      <DrawPad
        initial={drawing}
        onCancel={() => setDrawingOpen(false)}
        onSave={(url) => {
          setDrawingOpen(false);
          onDrawn(url);
          onChange(DRAWN_ID);
        }}
      />
    );
  const drawnDef: AvatarDef | null = drawing ? { id: DRAWN_ID, emoji: "", bg: "#FFFFFF", label: "Oma piirros", img: drawing } : null;
  return (
    <div role="radiogroup" aria-label="Profiilikuva" className="grid grid-cols-6 gap-2">
      {onDrawn && (
        <button
          type="button"
          aria-label="Piirrä oma kuva"
          onClick={() => setDrawingOpen(true)}
          className="flex aspect-square flex-col items-center justify-center rounded-full border-2 border-dashed border-white/60 text-[min(7vw,1.8rem)] leading-none opacity-90 hover:opacity-100"
        >
          ✏️
          <span className="mt-0.5 text-[0.55rem] font-bold uppercase tracking-wide">Piirrä</span>
        </button>
      )}
      {drawnDef && (
        <button
          type="button"
          role="radio"
          aria-checked={value === DRAWN_ID}
          aria-label="Oma piirros"
          onClick={() => onChange(DRAWN_ID)}
          className={cn("rounded-full p-0.5 transition", value === DRAWN_ID ? "scale-110 bg-hilla" : "opacity-80 hover:opacity-100")}
        >
          <Avatar a={drawnDef} className="w-full ring-2" />
        </button>
      )}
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

// ---------------- Piirtotyökalu ----------------

const SIZE = 320; // piirtoalueen tarkkuus
const OUT = 128; // tallennettavan kuvan koko
const COLORS = ["#000000", "#FFFFFF", "#F1334B", "#F06721", "#FFD23F", "#14502E", "#4542D9", "#002350", "#C882A0", "#8B5A2B", "#D4D1C6"];
const BACKGROUNDS = ["#FFFFFF", "#F1334B", "#F06721", "#14502E", "#4542D9", "#C882A0", "#D4D1C6"];
const BRUSHES = [6, 14, 28];

type Stroke = { color: string; width: number; pts: [number, number][] };

/** Pyöreä piirtoalue sormelle. Tallentaa pienen kuvan data-URL:nä. */
export function DrawPad({ initial, onSave, onCancel }: { initial?: string | null; onSave: (dataUrl: string) => void; onCancel: () => void }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [bg, setBg] = useState("#FFFFFF");
  const [color, setColor] = useState("#000000");
  const [width, setWidth] = useState(BRUSHES[1]);
  const [strokes, setStrokes] = useState<Stroke[]>([]);
  const [base, setBase] = useState<HTMLImageElement | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const live = useRef<Stroke | null>(null);

  // Aiempi piirros pohjaksi, jotta sitä voi jatkaa
  useEffect(() => {
    if (!initial) return;
    const img = new Image();
    img.onload = () => setBase(img);
    img.src = initial;
  }, [initial]);

  const paint = (ctx: CanvasRenderingContext2D, list: Stroke[]) => {
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, SIZE, SIZE);
    if (base) ctx.drawImage(base, 0, 0, SIZE, SIZE);
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    for (const s of list) {
      ctx.strokeStyle = s.color;
      ctx.fillStyle = s.color;
      ctx.lineWidth = s.width;
      if (s.pts.length === 1) {
        ctx.beginPath();
        ctx.arc(s.pts[0][0], s.pts[0][1], s.width / 2, 0, Math.PI * 2);
        ctx.fill();
        continue;
      }
      ctx.beginPath();
      ctx.moveTo(s.pts[0][0], s.pts[0][1]);
      for (const [x, y] of s.pts.slice(1)) ctx.lineTo(x, y);
      ctx.stroke();
    }
  };
  const redraw = () => {
    const ctx = canvas.current?.getContext("2d");
    if (ctx) paint(ctx, live.current ? [...strokes, live.current] : strokes);
  };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(redraw, [strokes, bg, base]);

  const at = (e: React.PointerEvent): [number, number] => {
    const r = canvas.current!.getBoundingClientRect();
    return [((e.clientX - r.left) / r.width) * SIZE, ((e.clientY - r.top) / r.height) * SIZE];
  };
  const down = (e: React.PointerEvent) => {
    (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
    live.current = { color, width, pts: [at(e)] };
    redraw();
  };
  const move = (e: React.PointerEvent) => {
    if (!live.current) return;
    live.current.pts.push(at(e));
    // Piirrä vain uusin pätkä: koko kuvan uudelleenpiirto joka liikkeellä olisi hidas
    const ctx = canvas.current?.getContext("2d");
    const p = live.current.pts;
    if (!ctx || p.length < 2) return;
    ctx.strokeStyle = live.current.color;
    ctx.lineWidth = live.current.width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(p[p.length - 2][0], p[p.length - 2][1]);
    ctx.lineTo(p[p.length - 1][0], p[p.length - 1][1]);
    ctx.stroke();
  };
  const up = () => {
    if (!live.current) return;
    const s = live.current;
    live.current = null;
    setStrokes((cur) => [...cur, s]);
  };

  const save = () => {
    const out = document.createElement("canvas");
    out.width = OUT;
    out.height = OUT;
    const ctx = out.getContext("2d")!;
    ctx.drawImage(canvas.current!, 0, 0, OUT, OUT);
    // WebP on pienin; jos selain ei tue sitä, käytetään JPEG:iä
    let url = out.toDataURL("image/webp", 0.85);
    if (!url.startsWith("data:image/webp")) url = out.toDataURL("image/jpeg", 0.85);
    if (url.length > DRAWING_MAX_CHARS) return setErr("Kuva on liian monimutkainen. Kokeile yksinkertaisempaa piirrosta.");
    onSave(url);
  };

  const empty = !strokes.length && !base;
  return (
    <div className="flex flex-col items-center gap-3">
      <canvas
        ref={canvas}
        width={SIZE}
        height={SIZE}
        onPointerDown={down}
        onPointerMove={move}
        onPointerUp={up}
        onPointerCancel={up}
        className="aspect-square w-full max-w-[18rem] touch-none rounded-full shadow-lg ring-4 ring-white/80"
        aria-label="Piirtoalue"
      />
      <div className="flex flex-wrap justify-center gap-1.5" role="radiogroup" aria-label="Kynän väri">
        {COLORS.map((c) => (
          <button
            key={c}
            type="button"
            role="radio"
            aria-checked={color === c}
            aria-label={`Väri ${c}`}
            onClick={() => setColor(c)}
            className={cn("h-8 w-8 rounded-full ring-2", color === c ? "scale-110 ring-hilla ring-offset-2 ring-offset-yotaivas" : "ring-white/40")}
            style={{ background: c }}
          />
        ))}
      </div>
      <div className="flex w-full flex-wrap items-center justify-center gap-3 text-sm">
        <span className="opacity-70">Kynä</span>
        {BRUSHES.map((b) => (
          <button
            key={b}
            type="button"
            aria-label={`Kynän koko ${b}`}
            aria-pressed={width === b}
            onClick={() => setWidth(b)}
            className={cn("flex h-9 w-9 items-center justify-center rounded-full", width === b ? "bg-white/30" : "bg-white/10")}
          >
            <span className="rounded-full bg-white" style={{ width: b / 2 + 2, height: b / 2 + 2 }} />
          </button>
        ))}
        <span className="ml-2 opacity-70">Tausta</span>
        <div className="flex gap-1">
          {BACKGROUNDS.map((c) => (
            <button
              key={c}
              type="button"
              aria-label={`Taustaväri ${c}`}
              aria-pressed={bg === c}
              onClick={() => setBg(c)}
              className={cn("h-6 w-6 rounded-md ring-2", bg === c ? "ring-hilla" : "ring-white/30")}
              style={{ background: c }}
            />
          ))}
        </div>
      </div>
      <div className="grid w-full grid-cols-4 gap-2">
        <button type="button" onClick={onCancel} className="rounded-xl bg-white/15 py-2 font-semibold">
          Peru
        </button>
        <button
          type="button"
          disabled={!strokes.length}
          onClick={() => setStrokes((s) => s.slice(0, -1))}
          className="rounded-xl bg-white/15 py-2 font-semibold disabled:opacity-40"
        >
          Kumoa
        </button>
        <button
          type="button"
          disabled={empty}
          onClick={() => {
            setStrokes([]);
            setBase(null);
          }}
          className="rounded-xl bg-white/15 py-2 font-semibold disabled:opacity-40"
        >
          Tyhjennä
        </button>
        <button type="button" disabled={empty} onClick={save} className="rounded-xl bg-hilla py-2 font-bold disabled:opacity-40">
          Valmis
        </button>
      </div>
      {err && <p className="rounded-xl bg-puolukka/80 p-2 text-sm">{err}</p>}
    </div>
  );
}
