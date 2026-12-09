import type { IconName } from "@/components/brand/icons";
// Sisällön määrät (pelkät luvut, ei vastauksia). Sisältösivu /sisalto päivittää tiedoston tallennettaessa.
import counts from "@/content/counts.json";
// Pelillistys: tasot ja saavutukset etusivulle. Puhtaasti näyttöä varten,
// ei vaikuta pisteisiin.

/** Joulupulmien määrä (content/pulmat.json). content.ts varoittaa jos ero. */
export const PULMAT_TOTAL = counts.pulmat;

export const LEVELS: { at: number; title: string; emoji: string; icon: IconName }[] = [
  { at: 0, title: "Tonttuharjoittelija", emoji: "🧦", icon: "kipina" },
  { at: 500, title: "Paketoija", emoji: "🎁", icon: "paketti" },
  { at: 1500, title: "Porotallin pomo", emoji: "🦌", icon: "lumi" },
  { at: 3000, title: "Piparimestari", emoji: "🍪", icon: "pipari" },
  { at: 5000, title: "Lahjapajan legenda", emoji: "🛠️", icon: "vasara" },
  { at: 8000, title: "Joulupukin oikea käsi", emoji: "🎅", icon: "lahja" },
  { at: 12000, title: "Korvatunturin kuningas", emoji: "👑", icon: "kruunu" },
];

export function levelOf(points: number) {
  let i = 0;
  while (i + 1 < LEVELS.length && points >= LEVELS[i + 1].at) i++;
  const cur = LEVELS[i];
  const next = LEVELS[i + 1] || null;
  const frac = next ? (points - cur.at) / (next.at - cur.at) : 1;
  return { n: i + 1, ...cur, next, frac: Math.max(0, Math.min(1, frac)), toNext: next ? next.at - points : 0 };
}

/** Sanapajan sanamäärät (content/sanat.json). content.ts varoittaa jos ero. Vastauksia ei tuoda selaimeen. */
export const SANAT_SEKOITUS_TOTAL = counts.sekoitus;
export const SANAT_HAKU_TOTAL = counts.haku;
export const SANAT_TOTAL = SANAT_SEKOITUS_TOTAL + SANAT_HAKU_TOTAL;

export interface ProgressInput {
  per: Record<string, number>;
  rank: number | null;
  pulmatSolved: number;
  /** Sanapajasta käsitellyt sanat (sekoitukset + löydetyt hakusanat) */
  sanatDone?: number;
  /** Löydetyt pääsiäismunat (0–3) */
  salat?: number;
  tontut: number;
  missionsFound: number;
  top10: boolean;
}

export interface Achievement {
  id: string;
  emoji: string;
  icon: IconName;
  title: string;
  how: string;
  done: boolean;
}

export function achievements(p: ProgressInput): Achievement[] {
  const has = (k: string) => p.per[k] !== undefined;
  return [
    { id: "show", icon: "show", emoji: "📺", title: "Show-tähti", how: "Pelaa show-peliä", done: has("show") },
    { id: "soolo", icon: "soolo", emoji: "🎄", title: "Soolisti", how: "Pelaa soolovisa", done: has("soolo") },
    { id: "haaste", icon: "haaste", emoji: "⚔️", title: "Kaksintaistelija", how: "Pelaa kaksintaistelu", done: has("haaste") },
    { id: "pulma", icon: "pulmat", emoji: "🧩", title: "Pulmailija", how: "Ratkaise pulma", done: p.pulmatSolved >= 1 },
    { id: "pulmat", icon: "vihje", emoji: "🧠", title: "Pulmamestari", how: `Ratkaise kaikki ${PULMAT_TOTAL} pulmaa`, done: p.pulmatSolved >= PULMAT_TOTAL },
    { id: "sanat", icon: "sanat", emoji: "🔤", title: "Sanaseppä", how: "Käy koko Sanapaja läpi", done: (p.sanatDone || 0) >= SANAT_TOTAL },
    { id: "salat", icon: "muna", emoji: "🥚", title: "Salaisuuksien vartija", how: "???", done: (p.salat || 0) >= 1 },
    { id: "salat3", icon: "revontulet", emoji: "🌌", title: "Kaiken tietävä", how: "??? ×3", done: (p.salat || 0) >= 3 },
    { id: "tonttu", icon: "tonttu", emoji: "🧝", title: "Tonttujen ystävä", how: "Löydä QR-tonttu", done: p.tontut >= 1 },
    { id: "tontut", icon: "etsi", emoji: "🔦", title: "Tonttuvahti", how: "Löydä 3 tonttua", done: p.tontut >= 3 },
    { id: "tehtava", icon: "tehtava", emoji: "🎯", title: "Agentti", how: "Suorita salainen tehtävä", done: p.missionsFound >= 1 },
    { id: "tori", icon: "tori", emoji: "🛒", title: "Torikauppias", how: "Tee kauppaa tai vetoa torilla", done: has("tori") },
    { id: "top10", icon: "palkinto", emoji: "🏆", title: "Top-10", how: "Nouse kymmenen parhaan joukkoon", done: p.top10 },
    { id: "podium", icon: "tulokset", emoji: "🥇", title: "Palkintopalli", how: "Nouse top-3:een", done: !!p.rank && p.rank <= 3 },
  ];
}
