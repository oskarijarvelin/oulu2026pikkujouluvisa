import type { Player } from "@/lib/show/types";

export const GAMES: { key: string; label: string; short: string }[] = [
  { key: "show", label: "Show-peli", short: "Show" },
  { key: "soolo", label: "Soolovisa", short: "Soolo" },
  { key: "haaste", label: "Kaksintaistelut", short: "Haaste" },
  { key: "tori", label: "Tori (kaupat ja vedot)", short: "Tori" },
];

export interface Row {
  uid: string;
  name: string;
  per: Record<string, number>;
  total: number;
  rank: number;
}

export function buildRows(
  players: Record<string, Player> | null | undefined,
  scores: Record<string, Record<string, number>> | null | undefined,
  kauppa?: Record<string, number> | null
): Row[] {
  const rows: Row[] = Object.entries(players || {}).map(([uid, p]) => {
    const per = { ...((scores && scores[uid]) || {}) };
    if (kauppa?.[uid]) per.tori = kauppa[uid];
    const total = Object.values(per).reduce((s, v) => s + (typeof v === "number" ? v : 0), 0);
    return { uid, name: p.name, per, total, rank: 0 };
  });
  rows.sort((a, b) => b.total - a.total || a.name.localeCompare(b.name, "fi"));
  rows.forEach((r, i) => (r.rank = i > 0 && rows[i - 1].total === r.total ? rows[i - 1].rank : i + 1));
  return rows;
}

export function fmt(n: number) {
  return Math.round(n).toLocaleString("fi-FI");
}
