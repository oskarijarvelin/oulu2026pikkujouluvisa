// Jouluiset profiilikuvat. Kuva näkyy vain show'n aulassa isolla näytöllä ja pelaajan omassa puhelimessa,
// EI koskaan nimimerkin tai tunnisteen (handleOf) vieressä: muuten aulassa liikkuva kuva paljastaisi, kuka on kuka.
//
// Tietokanta:
//   avatars/{uid}  – kuvan tunniste (merkkijono), kaikki kirjautuneet voivat lukea. "piirros" = oma piirros
//   drawings/{uid} – oma piirros data-URL-muodossa (pieni WebP/PNG), kaikki kirjautuneet voivat lukea
//   lobby/{uid}    – { x, y, j? } sijainti aulan näytöllä (0–1) ja viimeisimmän hypyn aikaleima

export interface AvatarDef {
  id: string;
  emoji: string;
  bg: string;
  label: string;
  /** Oma piirros (data-URL) emojin sijaan */
  img?: string;
}

export const DRAWN_ID = "piirros";
/** Piirroksen enimmäiskoko merkkeinä (sama raja tietokannan säännöissä) */
export const DRAWING_MAX_CHARS = 60000;

export const AVATARS: AvatarDef[] = [
  { id: "pukki", emoji: "🎅", bg: "#F1334B", label: "Joulupukki" },
  { id: "muori", emoji: "🤶", bg: "#C882A0", label: "Joulumuori" },
  { id: "tonttu", emoji: "🧑‍🎄", bg: "#14502E", label: "Tonttu" },
  { id: "poro", emoji: "🦌", bg: "#F06721", label: "Poro" },
  { id: "lumiukko", emoji: "⛄", bg: "#4542D9", label: "Lumiukko" },
  { id: "kuusi", emoji: "🎄", bg: "#D4D1C6", label: "Joulukuusi" },
  { id: "paketti", emoji: "🎁", bg: "#F1334B", label: "Paketti" },
  { id: "piparkakku", emoji: "🍪", bg: "#4542D9", label: "Piparkakku" },
  { id: "sukka", emoji: "🧦", bg: "#14502E", label: "Villasukka" },
  { id: "kello", emoji: "🔔", bg: "#C882A0", label: "Kulkunen" },
  { id: "tahti", emoji: "⭐", bg: "#4542D9", label: "Tähti" },
  { id: "kynttila", emoji: "🕯️", bg: "#F06721", label: "Kynttilä" },
  { id: "pingviini", emoji: "🐧", bg: "#F06721", label: "Pingviini" },
  { id: "jääkarhu", emoji: "🐻‍❄️", bg: "#F1334B", label: "Jääkarhu" },
  { id: "kettu", emoji: "🦊", bg: "#D4D1C6", label: "Kettu" },
  { id: "pöllö", emoji: "🦉", bg: "#14502E", label: "Pöllö" },
  { id: "orava", emoji: "🐿️", bg: "#C882A0", label: "Orava" },
  { id: "karkki", emoji: "🍬", bg: "#14502E", label: "Karkki" },
  { id: "kaakao", emoji: "☕", bg: "#F1334B", label: "Kaakao" },
  { id: "mandariini", emoji: "🍊", bg: "#4542D9", label: "Mandariini" },
  { id: "kelkka", emoji: "🛷", bg: "#D4D1C6", label: "Kelkka" },
  { id: "luistin", emoji: "⛸️", bg: "#F06721", label: "Luistin" },
  { id: "hiutale", emoji: "❄️", bg: "#C882A0", label: "Lumihiutale" },
  { id: "enkeli", emoji: "👼", bg: "#4542D9", label: "Enkeli" },
];

const BY_ID = Object.fromEntries(AVATARS.map((a) => [a.id, a]));

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619) >>> 0;
  return h;
}

/** Valittu kuva, tai uid:stä johdettu oletuskuva jos pelaaja ei ole valinnut */
export function avatarOf(id: string | null | undefined, uid: string, drawing?: string | null): AvatarDef {
  if (id === DRAWN_ID && isDrawing(drawing)) return { id: DRAWN_ID, emoji: "", bg: "#FFFFFF", label: "Oma piirros", img: drawing };
  return (id && BY_ID[id]) || AVATARS[hash(uid) % AVATARS.length];
}

export function isAvatarId(id: unknown): id is string {
  return typeof id === "string" && id in BY_ID;
}

export function isDrawing(v: unknown): v is string {
  return typeof v === "string" && v.startsWith("data:image/") && v.length <= DRAWING_MAX_CHARS;
}

export function randomAvatarId() {
  return AVATARS[Math.floor(Math.random() * AVATARS.length)].id;
}

/** Oletussijainti aulassa ennen kuin pelaaja liikuttaa kuvaansa */
export function defaultSpot(uid: string) {
  const h = hash(uid);
  return { x: 0.1 + ((h % 1000) / 1000) * 0.8, y: 0.15 + ((Math.floor(h / 1000) % 1000) / 1000) * 0.7 };
}

export interface LobbySpot {
  x: number;
  y: number;
  /** viimeisimmän hypyn aikaleima */
  j?: number;
}
