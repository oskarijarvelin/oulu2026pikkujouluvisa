// Oulu2026-tunnistemuoto (brändikirja 4.2) SVG-komponenttina: 6×8-ruudukko, kolme pyöristettyä palaa.
// Sama muoto kuin taustagrafiikassa (public/brand/muoto-*.svg).

export const MUOTO_PATHS = [
  "M100,0 H500 A100,100 0 0 1 600,100 A100,100 0 0 1 500,200 A100,100 0 0 0 400,300 A100,100 0 0 1 300,400 H100 A100,100 0 0 1 0,300 V100 A100,100 0 0 1 100,0 Z",
  "M500,206 A94,94 0 0 1 594,300 V700 A94,94 0 0 1 406,700 A106,106 0 0 0 300,594 A94,94 0 0 1 206,500 A94,94 0 0 1 300,406 A106,106 0 0 0 406,300 A94,94 0 0 1 500,206 Z",
  "M0,500 A100,100 0 0 1 200,500 A100,100 0 0 0 300,600 A100,100 0 0 1 400,700 A100,100 0 0 1 300,800 H100 A100,100 0 0 1 0,700 Z",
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
