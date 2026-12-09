import type { Player } from "@/lib/show/types";

export const GAMES: { key: string; label: string; short: string }[] = [
  { key: "show", label: "Show-peli", short: "Show" },
  { key: "soolo", label: "Soolovisa", short: "Soolo" },
  { key: "haaste", label: "Kaksintaistelut", short: "Haaste" },
  { key: "jahti", label: "Tonttujahti", short: "Tontut" },
  { key: "tehtava", label: "Salaiset tehtävät", short: "Tehtävät" },
  { key: "pulmat", label: "Joulupulmat", short: "Pulmat" },
  { key: "sanat", label: "Sanapaja", short: "Sanat" },
  { key: "salat", label: "Salaisuudet", short: "Salat" },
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
  kauppa: Record<string, number> | null | undefined,
  nameOf: (uid: string) => string
): Row[] {
  const rows: Row[] = Object.keys(players || {}).map((uid) => {
    const per = { ...((scores && scores[uid]) || {}) };
    if (kauppa?.[uid]) per.tori = kauppa[uid];
    const total = Object.values(per).reduce((s, v) => s + (typeof v === "number" ? v : 0), 0);
    return { uid, name: nameOf(uid), per, total, rank: 0 };
  });
  rows.sort((a, b) => b.total - a.total || (a.uid < b.uid ? -1 : 1));
  rows.forEach((r, i) => (r.rank = i > 0 && rows[i - 1].total === r.total ? rows[i - 1].rank : i + 1));
  return rows;
}

export function fmt(n: number) {
  return Math.round(n).toLocaleString("fi-FI");
}
