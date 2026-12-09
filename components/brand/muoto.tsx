// Oulu2026-tunnistemuoto (brändikirja 4.2) SVG-komponenttina: 6×8-ruudukko, kolme pyöristettyä palaa.
// Sama muoto kuin taustagrafiikassa (public/brand/muoto-*.svg). Palojen väli on 24 yksikköä, viivat eivät kosketa.

export const MUOTO_PATHS = [
  "M100,12 H500 A88,88 0 0 1 588,100 A88,88 0 0 1 500,188 A112,112 0 0 0 388,300 A88,88 0 0 1 300,388 H100 A88,88 0 0 1 12,300 V100 A88,88 0 0 1 100,12 Z",
  "M500,212 A88,88 0 0 1 588,300 V700 A88,88 0 0 1 500,788 A88,88 0 0 1 412,700 A112,112 0 0 0 300,588 A88,88 0 0 1 212,500 A88,88 0 0 1 300,412 A112,112 0 0 0 412,300 A88,88 0 0 1 500,212 Z",
  "M12,500 A88,88 0 0 1 100,412 A88,88 0 0 1 188,500 A112,112 0 0 0 300,612 A88,88 0 0 1 388,700 A88,88 0 0 1 300,788 H100 A88,88 0 0 1 12,700 Z",
];

export function Muoto({
  className,
  stroke = "currentColor",
  fill = "none",
  strokeWidth = 2,
  rotate = 0,
}: {
  className?: string;
  stroke?: string;
  fill?: string;
  strokeWidth?: number;
  rotate?: number;
}) {
  return (
    <svg viewBox="-4 -4 608 808" className={className} aria-hidden>
      <g fill={fill} stroke={stroke} strokeWidth={strokeWidth} vectorEffect="non-scaling-stroke" transform={rotate ? `rotate(${rotate} 300 400)` : undefined}>
        {MUOTO_PATHS.map((d) => (
          <path key={d} d={d} vectorEffect="non-scaling-stroke" />
        ))}
      </g>
    </svg>
  );
}
