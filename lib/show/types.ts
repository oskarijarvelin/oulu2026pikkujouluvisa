// Show-pelin tietomalli.
//
// Tietokannan rakenne (Firebase Realtime Database):
//   config/hostKey                 – juontajan salasana (asetetaan konsolissa, ei luettavissa)
//   hosts/{uid}                    – juontajaksi kirjautuneen laitteen kopio salasanasta
//   private/show                   – kysymykset oikeine vastauksineen (vain juontaja)
//   players/{uid}                  – { name, joinedAt }
//   show/state                     – ShowState
//   show/question                  – PublicQuestion (ilman oikeaa vastausta)
//   show/reveal                    – Reveal (kirjoitetaan vasta paljastuksessa)
//   show/answers/{qid}/{uid}       – { v, at }
//   show/scores/{uid}              – PlayerScore
//   show/driver                    – isonäytön uid, joka pyörittää peliä
//   show/control                   – kaukosäätimen komento { cmd, id, at }
//   scores/{uid}/show              – show-pelin pisteet yhteiseen leaderboardiin

export type QuestionType = "choice" | "closest" | "order" | "vote";

/** Synteettinen melodia äänikierrokselle: "E4:1 G4:0.5 -:1" (nuotti:kesto iskuina, "-" = tauko). */
export interface MelodyDef {
  notes: string;
  bpm?: number;
  reverse?: boolean;
  wave?: OscillatorType;
}

export interface QuestionDef {
  id: string;
  type: QuestionType;
  text: string;
  image?: string;
  /** Äänitiedosto (esim. "/audio/kenen-aani-1.mp3"), soitetaan isolla näytöllä. */
  audio?: string;
  /** Vaihtoehtoisesti syntetisoitu melodia. */
  melody?: MelodyDef;
  durationSec?: number;
  /** Tuplapisteet. */
  double?: boolean;
  /** Paljastuksen yhteydessä näytettävä lisätieto. */
  fact?: string;

  // choice + vote
  options?: string[];
  /** vote: "players" = vaihtoehtoina kaikki pelaajat */
  optionsFrom?: "players";
  // choice
  answer?: number;
  // closest
  correct?: number;
  unit?: string;
  // order: oikeassa järjestyksessä
  items?: string[];
  /** order: järjestyksen selite, esim. "Vanhimmasta uusimpaan" */
  orderHint?: string;
}

export interface RoundDef {
  title: string;
  subtitle?: string;
  questions: QuestionDef[];
}

export interface ShowContent {
  title?: string;
  rounds: RoundDef[];
}

export type Phase = "lobby" | "round" | "question" | "reveal" | "scoreboard" | "final";

export const PHASE_LABEL: Record<Phase, string> = {
  lobby: "Aula",
  round: "Kierros",
  question: "Kysymys",
  reveal: "Paljastus",
  scoreboard: "Tilanne",
  final: "Finaali",
};

export interface ShowState {
  phase: Phase;
  /** Juokseva numero kaikista kysymyksistä (0-pohjainen) */
  index: number;
  total: number;
  roundIndex: number;
  roundTitle?: string;
  roundSubtitle?: string;
  qid?: string;
  startedAt?: number;
  durationMs?: number;
  /** muuttuu joka siirtymässä; asiakkaat voivat reagoida */
  seq: number;
}

export interface PublicQuestion {
  qid: string;
  type: QuestionType;
  text: string;
  image?: string;
  audio?: string;
  hasMelody?: boolean;
  options?: string[];
  /** order: sekoitettu järjestys */
  items?: string[];
  orderHint?: string;
  unit?: string;
  double?: boolean;
  number: number;
  total: number;
  roundTitle?: string;
}

export interface Answer {
  v: number | number[];
  at: number;
}

export interface Reveal {
  qid: string;
  type: QuestionType;
  /** choice: oikea indeksi; vote: enemmistön indeksit */
  correctIndexes?: number[];
  counts?: number[];
  correctValue?: number;
  unit?: string;
  /** closest: lähimmät */
  closest?: { name: string; value: number; points: number }[];
  /** order: oikea järjestys tekstinä */
  correctOrder?: string[];
  fullyCorrect?: number;
  answered: number;
  fact?: string;
  fastest?: { name: string; ms: number };
}

export interface PlayerScore {
  name: string;
  total: number;
  prevTotal: number;
  rank: number;
  prevRank: number;
  last?: { qid: string; points: number; correct: boolean; answered: boolean };
  streak: number;
}

/** Julkinen läsnäolotieto. Nimimerkki on salainen: ks. lib/games/names.ts (profiles/{uid}). */
export interface Player {
  joinedAt: number;
}

export type ControlCmd = "next" | "reveal" | "replay" | "speak" | "music" | "reset";

export const COLORS = ["#F06721", "#4542D9", "#14502E", "#F1334B", "#C882A0", "#D4D1C6"];
export const SHAPES = ["▲", "◆", "●", "■", "★", "✚"];
