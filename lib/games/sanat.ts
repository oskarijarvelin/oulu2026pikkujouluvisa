// Sanapaja: sanasekoitus (anagrammit järjestyksessä) ja sanahaku (piilosanat kirjainruudukossa).
// Sanahaun ruudukko lasketaan sanoista aina samanlaiseksi; palvelin tarkistaa jokaisen löydön.
//
//   sanat/{uid}         – { a, solved, hints, gaveUp, lastTry, found, haku } (vain pelaaja itse)
//   scores/{uid}/sanat  – pisteet

import { GameError, type Store } from "./base";
import { feedPush, nickOf } from "./names";
import { normAnswer } from "./pulmat";
import { addScore, guardPlay } from "./social";

export interface Anagram {
  id: string;
  sana: string;
  vihje: string;
  points: number;
}

export interface SanatBank {
  sekoitus: Anagram[];
  haku: { sanat: string[]; points: number; bonus: number };
}

export interface SanatState {
  a?: number;
  solved?: Record<string, number>;
  hints?: Record<string, boolean>;
  gaveUp?: Record<string, boolean>;
  lastTry?: number;
  /** sanahaku: sana → [x0, y0, x1, y1] */
  found?: Record<string, number[]>;
  haku?: number;
}

export interface AnagramView {
  n: number;
  id: string;
  letters: string;
  points: number;
  hint?: string;
  status: "open" | "solved" | "gaveUp";
  earned?: number;
  answer?: string;
}

export interface SanatView {
  sekoitus: { total: number; items: AnagramView[]; done: boolean };
  haku: { n: number; grid: string; words: string[]; found: Record<string, number[]>; points: number; bonus: number; done: boolean };
  earned: number;
}

export const SANAT_COOLDOWN_MS = 2000;

// ---------------- Apufunktiot ----------------

/** Suomenkielinen iso kirjainmuoto: vain kirjaimet (Ä ja Ö säilyvät) */
export function normWord(s: unknown) {
  return String(s ?? "")
    .toLocaleUpperCase("fi-FI")
    .replace(/[^\p{L}]/gu, "");
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Toistettava satunnaislukugeneraattori (mulberry32) */
function rng(seed: number) {
  return () => {
    seed |= 0;
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Sekoittaa sanan kirjaimet pelaajakohtaisesti, aina eri järjestykseen kuin oikea sana */
export function scramble(word: string, seed: string) {
  const w = normWord(word);
  const r = rng(hash(seed + "|" + w));
  const chars = Array.from(w);
  for (let k = 0; k < 12; k++) {
    for (let i = chars.length - 1; i > 0; i--) {
      const j = Math.floor(r() * (i + 1));
      [chars[i], chars[j]] = [chars[j], chars[i]];
    }
    if (chars.join("") !== w) break;
  }
  return chars.join("");
}

// ---------------- Sanahaun ruudukko ----------------

// Täytekirjaimet suomen kirjainyleisyyden mukaan
const FILL = "AAAAAAAAAIIIIIIIITTTTTTTNNNNNNNEEEEEEESSSSSSLLLLLLOOOOOKKKKKUUUUUÄÄÄÄMMMMVVVRRRJJHHYYPPDÖ";
const DIRS = [
  [1, 0],
  [0, 1],
  [1, 1],
  [1, -1],
];

export interface Grid {
  n: number;
  cells: string[];
}

function tryPlace(words: string[], n: number, r: () => number): Grid | null {
  const cells: string[] = Array(n * n).fill("");
  const order = [...words].sort((a, b) => b.length - a.length);
  for (const s of order) {
    let placed = false;
    for (let k = 0; k < 300 && !placed; k++) {
      const [dx, dy] = DIRS[Math.floor(r() * DIRS.length)];
      const x0 = Math.floor(r() * n),
        y0 = Math.floor(r() * n);
      const x1 = x0 + dx * (s.length - 1),
        y1 = y0 + dy * (s.length - 1);
      if (x1 < 0 || x1 >= n || y1 < 0 || y1 >= n) continue;
      let ok = true;
      for (let j = 0; j < s.length && ok; j++) {
        const c = cells[(y0 + dy * j) * n + x0 + dx * j];
        if (c && c !== s[j]) ok = false;
      }
      if (!ok) continue;
      for (let j = 0; j < s.length; j++) cells[(y0 + dy * j) * n + x0 + dx * j] = s[j];
      placed = true;
    }
    if (!placed) return null;
  }
  for (let t = 0; t < cells.length; t++) if (!cells[t]) cells[t] = FILL[Math.floor(r() * FILL.length)];
  return { n, cells };
}

const gridCache = new Map<string, Grid>();

/** Rakentaa ruudukon (aina sama samoille sanoille). Puhelimelle sopiva koko: 10–13. */
export function buildGrid(wordsIn: string[]): Grid {
  const words = wordsIn.map(normWord).filter((w) => w.length > 1);
  const key = words.join("|");
  const hit = gridCache.get(key);
  if (hit) return hit;
  const longest = Math.max(...words.map((w) => w.length));
  const letters = words.reduce((s, w) => s + w.length, 0);
  for (let n = Math.max(10, longest, Math.ceil(Math.sqrt(letters * 2.2))); n <= 14; n++) {
    const r = rng(hash(key) + n);
    for (let attempt = 0; attempt < 40; attempt++) {
      const g = tryPlace(words, n, r);
      if (g) {
        gridCache.set(key, g);
        return g;
      }
    }
  }
  throw new Error("Sanahaun sanat eivät mahtuneet ruudukkoon");
}

/** Kirjaimet suoralla viivalla (vaaka, pysty tai vino) tai null */
export function lineLetters(g: Grid, x0: number, y0: number, x1: number, y1: number) {
  const ok = (v: number) => Number.isInteger(v) && v >= 0 && v < g.n;
  if (![x0, y0, x1, y1].every(ok)) return null;
  const dx = Math.sign(x1 - x0),
    dy = Math.sign(y1 - y0);
  const len = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)) + 1;
  if (dx && dy && Math.abs(x1 - x0) !== Math.abs(y1 - y0)) return null;
  let s = "";
  for (let i = 0; i < len; i++) s += g.cells[(y0 + dy * i) * g.n + x0 + dx * i];
  return s;
}

// ---------------- Tila ----------------

async function load(store: Store, uid: string): Promise<SanatState> {
  return ((await store.get(`sanat/${uid}`)) as SanatState | null) || {};
}

function view(bank: SanatBank, uid: string, st: SanatState): SanatView {
  const a = st.a ?? 0;
  const items: AnagramView[] = bank.sekoitus.slice(0, Math.min(a + 1, bank.sekoitus.length)).map((p, i) => {
    const solved = st.solved?.[p.id];
    const gaveUp = !!st.gaveUp?.[p.id];
    return {
      n: i + 1,
      id: p.id,
      letters: scramble(p.sana, uid),
      points: p.points,
      ...(st.hints?.[p.id] || gaveUp ? { hint: p.vihje } : {}),
      status: solved !== undefined ? "solved" : gaveUp ? "gaveUp" : "open",
      ...(solved !== undefined ? { earned: solved } : {}),
      ...(solved !== undefined || gaveUp ? { answer: normWord(p.sana) } : {}),
    };
  });
  const g = buildGrid(bank.haku.sanat);
  const words = bank.haku.sanat.map(normWord);
  const found = st.found || {};
  const earned =
    Object.values(st.solved || {}).reduce((s, v) => s + v, 0) + Object.keys(found).length * bank.haku.points + (st.haku ? bank.haku.bonus : 0);
  return {
    sekoitus: { total: bank.sekoitus.length, items, done: a >= bank.sekoitus.length },
    haku: { n: g.n, grid: g.cells.join(""), words, found, points: bank.haku.points, bonus: bank.haku.bonus, done: !!st.haku },
    earned,
  };
}

function bankOf(bank: SanatBank | undefined) {
  if (!bank?.sekoitus?.length) throw new GameError("Sanapaja ei ole vielä auki");
  return bank;
}

export async function sanatGet(store: Store, uid: string, bankIn?: SanatBank) {
  await nickOf(store, uid);
  return view(bankOf(bankIn), uid, await load(store, uid));
}

function currentAnagram(bank: SanatBank, st: SanatState, id: string) {
  const p = bank.sekoitus[st.a ?? 0];
  if (!p) throw new GameError("Olet jo käynyt kaikki sanat läpi! 🏁");
  if (p.id !== id) throw new GameError("Tämä sana ei ole enää auki");
  return p;
}

/** Siirtää seuraavaan sanaan vain, jos pelaaja on yhä sanassa i (ks. pulmat.ts advance) */
function advance(store: Store, uid: string, i: number) {
  return store.transaction(`sanat/${uid}/a`, (cur) => {
    if ((cur ?? 0) === i) return i + 1;
    return cur === null ? null : undefined;
  });
}

export async function anagramGuess(store: Store, uid: string, bankIn: SanatBank | undefined, id: string, answerIn: unknown) {
  const bank = bankOf(bankIn);
  await nickOf(store, uid);
  await guardPlay(store, uid);
  const st = await load(store, uid);
  const p = currentAnagram(bank, st, id);
  const now = store.now();
  if (st.lastTry && now - st.lastTry < SANAT_COOLDOWN_MS) throw new GameError("Hetkinen…");
  const guess = normAnswer(answerIn);
  if (!guess) throw new GameError("Kirjoita sana");
  if (guess !== normAnswer(p.sana)) {
    await store.update({ [`sanat/${uid}/lastTry`]: now });
    return { correct: false };
  }
  const i = st.a ?? 0;
  const res = await advance(store, uid, i);
  if (!res.committed || res.value !== i + 1) throw new GameError("Sana on jo ratkaistu");
  const points = st.hints?.[p.id] ? Math.round(p.points / 2) : p.points;
  await store.update({ [`sanat/${uid}/solved/${p.id}`]: points, [`sanat/${uid}/lastTry`]: now });
  await addScore(store, uid, "sanat", points);
  if (i + 1 >= bank.sekoitus.length) await feedPush(store, `🔤 {0} ratkaisi kaikki sanasekoitukset!`, [uid]);
  return { correct: true, points };
}

export async function anagramHint(store: Store, uid: string, bankIn: SanatBank | undefined, id: string) {
  const bank = bankOf(bankIn);
  await nickOf(store, uid);
  const p = currentAnagram(bank, await load(store, uid), id);
  await store.update({ [`sanat/${uid}/hints/${p.id}`]: true });
  return { hint: p.vihje };
}

export async function anagramSkip(store: Store, uid: string, bankIn: SanatBank | undefined, id: string) {
  const bank = bankOf(bankIn);
  await nickOf(store, uid);
  await guardPlay(store, uid);
  const st = await load(store, uid);
  const p = currentAnagram(bank, st, id);
  const i = st.a ?? 0;
  const res = await advance(store, uid, i);
  if (!res.committed || res.value !== i + 1) throw new GameError("Sana on jo ohitettu");
  await store.update({ [`sanat/${uid}/gaveUp/${p.id}`]: true });
  return { answer: normWord(p.sana) };
}

/** Sanahaku: pelaaja ilmoittaa viivan alku- ja loppuruudun. Sana voi olla kumpaan suuntaan tahansa. */
export async function hakuFind(store: Store, uid: string, bankIn: SanatBank | undefined, line: unknown) {
  const bank = bankOf(bankIn);
  await nickOf(store, uid);
  await guardPlay(store, uid);
  const [x0, y0, x1, y1] = Array.isArray(line) ? line.slice(0, 4).map(Number) : [];
  const g = buildGrid(bank.haku.sanat);
  const s = lineLetters(g, x0, y0, x1, y1);
  if (!s || s.length < 2) return { found: null };
  const words = bank.haku.sanat.map(normWord);
  const rev = Array.from(s).reverse().join("");
  const word = words.find((w) => w === s || w === rev);
  if (!word) return { found: null };
  const res = await store.transaction(`sanat/${uid}/found/${word}`, (cur) => (cur ? undefined : [x0, y0, x1, y1]));
  if (!res.committed) return { found: word, already: true };
  const points = bank.haku.points;
  await addScore(store, uid, "sanat", points);
  const found = ((await store.get(`sanat/${uid}/found`)) as Record<string, unknown>) || {};
  let bonus = 0;
  if (words.every((w) => found[w])) {
    const done = await store.transaction(`sanat/${uid}/haku`, (cur) => (cur ? undefined : store.now()));
    if (done.committed) {
      bonus = bank.haku.bonus;
      await addScore(store, uid, "sanat", bonus);
      await feedPush(store, `🔎 {0} löysi kaikki sanahaun sanat!`, [uid]);
    }
  }
  return { found: word, points, bonus };
}
