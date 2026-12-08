import type { Answer, QuestionDef, Reveal } from "./types";

export interface ScoredAnswer {
  points: number;
  correct: boolean;
}

export interface ScoreResult {
  perPlayer: Record<string, ScoredAnswer>;
  reveal: Omit<Reveal, "qid" | "type" | "fact">;
}

export const MAX_POINTS = 1000;

/** Nopeuspisteet: oikea vastaus heti = 1000, aikarajalla = 500. */
export function speedPoints(ms: number, durationMs: number) {
  const r = Math.min(Math.max(ms / durationMs, 0), 1);
  return Math.round(MAX_POINTS * (1 - r / 2));
}

/**
 * Laskee pisteet yhdelle kysymykselle.
 * @param order order-kysymyksessä: näytetyn (sekoitetun) järjestyksen indeksit
 *              alkuperäisiin (oikeaan järjestykseen) items-taulukkoon.
 */
export function scoreQuestion(opts: {
  q: QuestionDef;
  options?: string[];
  answers: Record<string, Answer>;
  names: Record<string, string>;
  startedAt: number;
  durationMs: number;
  order?: number[];
}): ScoreResult {
  const { q, answers, names, startedAt, durationMs } = opts;
  const mult = q.double ? 2 : 1;
  const deadline = startedAt + durationMs + 1500;
  const valid = Object.entries(answers || {}).filter(
    ([, a]) => a && typeof a.at === "number" && a.at <= deadline
  );
  const perPlayer: Record<string, ScoredAnswer> = {};
  const answered = valid.length;

  if (q.type === "choice") {
    const counts = new Array((q.options || []).length).fill(0);
    let fastest: { name: string; ms: number } | undefined;
    for (const [uid, a] of valid) {
      const v = a.v as number;
      if (typeof v === "number" && v >= 0 && v < counts.length) counts[v]++;
      const correct = v === q.answer;
      const ms = a.at - startedAt;
      perPlayer[uid] = {
        correct,
        points: correct ? speedPoints(ms, durationMs) * mult : 0,
      };
      if (correct && (!fastest || ms < fastest.ms)) fastest = { name: names[uid] || "?", ms };
    }
    return { perPlayer, reveal: { correctIndexes: [q.answer ?? -1], counts, answered, fastest } };
  }

  if (q.type === "vote") {
    const n = (opts.options || q.options || []).length;
    const counts = new Array(n).fill(0);
    for (const [, a] of valid) {
      const v = a.v as number;
      if (typeof v === "number" && v >= 0 && v < n) counts[v]++;
    }
    const max = Math.max(0, ...counts);
    const winners = max > 0 ? counts.map((c, i) => (c === max ? i : -1)).filter((i) => i >= 0) : [];
    for (const [uid, a] of valid) {
      const correct = winners.includes(a.v as number);
      perPlayer[uid] = { correct, points: correct ? (MAX_POINTS / 2) * mult : 0 };
    }
    return { perPlayer, reveal: { correctIndexes: winners, counts, answered } };
  }

  if (q.type === "closest") {
    const target = q.correct ?? 0;
    const rows = valid
      .filter(([, a]) => typeof a.v === "number" && Number.isFinite(a.v))
      .map(([uid, a]) => ({ uid, value: a.v as number, diff: Math.abs((a.v as number) - target), at: a.at }))
      .sort((a, b) => a.diff - b.diff || a.at - b.at);
    // Sijoituspisteet: tasatilanteet jakavat saman sijan
    const distinct = Array.from(new Set(rows.map((r) => r.diff)));
    const table = [1000, 700, 500];
    const half = Math.ceil(distinct.length / 2);
    for (const r of rows) {
      const rank = distinct.indexOf(r.diff);
      let pts = rank < table.length ? table[rank] : rank < half ? 250 : 0;
      if (r.diff === 0) pts = 1000;
      perPlayer[r.uid] = { correct: rank === 0, points: pts * mult };
    }
    for (const [uid] of valid) if (!perPlayer[uid]) perPlayer[uid] = { correct: false, points: 0 };
    const closest = rows.slice(0, 3).map((r) => ({
      name: names[r.uid] || "?",
      value: r.value,
      points: perPlayer[r.uid].points,
    }));
    return { perPlayer, reveal: { correctValue: target, unit: q.unit, closest, answered } };
  }

  // order
  const items = q.items || [];
  const shown = opts.order || items.map((_, i) => i);
  let fullyCorrect = 0;
  for (const [uid, a] of valid) {
    const seq = Array.isArray(a.v) ? a.v : [];
    // seq = näytettyjen kohteiden indeksit pelaajan järjestyksessä -> alkuperäisiksi indekseiksi
    let hits = 0;
    seq.forEach((shownIdx, pos) => {
      if (shown[shownIdx] === pos) hits++;
    });
    const all = hits === items.length && seq.length === items.length;
    if (all) fullyCorrect++;
    perPlayer[uid] = {
      correct: all,
      points: Math.round((MAX_POINTS * hits) / Math.max(items.length, 1)) * mult,
    };
  }
  return { perPlayer, reveal: { correctOrder: items, fullyCorrect, answered } };
}

export function shuffleIndexes(n: number): number[] {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  // vältä valmiiksi oikeaa järjestystä
  if (n > 1 && a.every((v, i) => v === i)) [a[0], a[1]] = [a[1], a[0]];
  return a;
}
