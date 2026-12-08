// Joulupulmat: itsenäinen pulmasarja (arvoitukset, salakirjoitukset, päättely, Oulu-tieto).
// Pulmat ratkaistaan järjestyksessä. Oikeat vastaukset ovat vain palvelimella (content/pulmat.json).
//
//   pulmat/{uid}        – { i, solved, hints, gaveUp, lastTry } (vain pelaaja itse)
//   pulmatFirst/{id}    – ensimmäinen ratkaisija (vain palvelin)
//   scores/{uid}/pulmat – pisteet

import { GameError, type Store } from "./base";
import { feedPush, nickOf, scoreMultiplier } from "./names";
import { addScore, guardPlay } from "./social";

export interface Puzzle {
  id: string;
  kind: string;
  title: string;
  text: string;
  answers: string[];
  points: number;
  hint: string;
}

export interface PuzzleState {
  i: number;
  solved?: Record<string, { at: number; points: number }>;
  hints?: Record<string, boolean>;
  gaveUp?: Record<string, boolean>;
  lastTry?: number;
}

/** Pelaajalle näytettävä pulma: ei vastauksia, vihje vain jos se on otettu */
export interface PuzzleView {
  n: number;
  id: string;
  kind: string;
  title: string;
  text: string;
  points: number;
  hint?: string;
  status: "open" | "solved" | "gaveUp";
  earned?: number;
  answer?: string;
}

export const PULMA_COOLDOWN_MS = 3000;
export const KIND_EMOJI: Record<string, string> = {
  arvoitus: "❓",
  päättely: "🧠",
  sarja: "🔢",
  salakirjoitus: "🔐",
  oulu: "🏙️",
  finaali: "🏆",
};

/** Vertailtava muoto: pienet kirjaimet, ei tarkkeita, ei välimerkkejä */
export function normAnswer(s: unknown) {
  return String(s ?? "")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "");
}

async function load(store: Store, uid: string): Promise<PuzzleState> {
  const st = (await store.get(`pulmat/${uid}`)) as PuzzleState | null;
  return { ...(st || {}), i: st?.i ?? 0 };
}

function views(puzzles: Puzzle[], st: PuzzleState): PuzzleView[] {
  return puzzles.slice(0, Math.min(st.i + 1, puzzles.length)).map((p, n) => {
    const solved = st.solved?.[p.id];
    const gaveUp = !!st.gaveUp?.[p.id];
    return {
      n: n + 1,
      id: p.id,
      kind: p.kind,
      title: p.title,
      text: p.text,
      points: p.points,
      ...(st.hints?.[p.id] || gaveUp ? { hint: p.hint } : {}),
      status: solved ? "solved" : gaveUp ? "gaveUp" : "open",
      ...(solved ? { earned: solved.points } : {}),
      ...(solved || gaveUp ? { answer: p.answers[0] } : {}),
    };
  });
}

/**
 * Siirtää pelaajan seuraavaan pulmaan vain, jos hän on yhä pulmassa i.
 * firebase-admin kutsuu transaktiota ensin arvolla null: silloin palautetaan arvaus null,
 * jolloin palvelin yrittää uudelleen oikealla arvolla (ks. txExisting).
 */
function advance(store: Store, uid: string, i: number) {
  return store.transaction(`pulmat/${uid}/i`, (cur) => {
    if ((cur ?? 0) === i) return i + 1;
    return cur === null ? null : undefined;
  });
}

export async function pulmaList(store: Store, uid: string, puzzles: Puzzle[]) {
  await nickOf(store, uid);
  const st = await load(store, uid);
  return { total: puzzles.length, items: views(puzzles, st), done: st.i >= puzzles.length };
}

function current(puzzles: Puzzle[], st: PuzzleState, id: string) {
  const p = puzzles[st.i];
  if (!p) throw new GameError("Olet jo ratkaissut koko sarjan! 🏁");
  if (p.id !== id) throw new GameError("Tämä pulma ei ole enää auki");
  return p;
}

export async function pulmaGuess(store: Store, uid: string, puzzles: Puzzle[], id: string, answerIn: unknown) {
  await nickOf(store, uid);
  await guardPlay(store, uid);
  const st = await load(store, uid);
  const p = current(puzzles, st, id);
  const now = store.now();
  if (st.lastTry && now - st.lastTry < PULMA_COOLDOWN_MS) throw new GameError("Hetkinen, mieti rauhassa…");
  const guess = normAnswer(answerIn);
  if (!guess) throw new GameError("Kirjoita vastaus");
  const correct = p.answers.some((a) => normAnswer(a) === guess);
  if (!correct) {
    await store.update({ [`pulmat/${uid}/lastTry`]: now });
    return { correct: false };
  }
  // Varmista, ettei samaa pulmaa pisteytetä kahdesti (kaksi nopeaa painallusta)
  const res = await advance(store, uid, st.i);
  if (!res.committed || res.value !== st.i + 1) throw new GameError("Pulma on jo ratkaistu");
  const mult = await scoreMultiplier(store);
  const points = Math.round((st.hints?.[p.id] ? p.points / 2 : p.points) * mult);
  await store.update({ [`pulmat/${uid}/solved/${p.id}`]: { at: now, points }, [`pulmat/${uid}/lastTry`]: now });
  await addScore(store, uid, "pulmat", points);
  const first = await store.transaction(`pulmatFirst/${p.id}`, (cur) => (cur ? undefined : uid));
  if (first.committed && first.value === uid) await feedPush(store, `🧩 {0} ratkaisi ensimmäisenä pulman “${p.title}”!`, [uid]);
  if (st.i + 1 >= puzzles.length) await feedPush(store, `🏁 {0} ratkaisi koko joulupulmasarjan!`, [uid]);
  return { correct: true, points, double: mult > 1 };
}

export async function pulmaHint(store: Store, uid: string, puzzles: Puzzle[], id: string) {
  await nickOf(store, uid);
  const st = await load(store, uid);
  const p = current(puzzles, st, id);
  await store.update({ [`pulmat/${uid}/hints/${p.id}`]: true });
  return { hint: p.hint };
}

export async function pulmaSkip(store: Store, uid: string, puzzles: Puzzle[], id: string) {
  await nickOf(store, uid);
  await guardPlay(store, uid);
  const st = await load(store, uid);
  const p = current(puzzles, st, id);
  const res = await advance(store, uid, st.i);
  if (!res.committed || res.value !== st.i + 1) throw new GameError("Pulma on jo ohitettu");
  await store.update({ [`pulmat/${uid}/gaveUp/${p.id}`]: true });
  return { answer: p.answers[0] };
}
