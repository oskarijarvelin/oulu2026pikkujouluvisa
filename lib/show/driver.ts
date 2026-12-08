"use client";
// Pelin "moottori". Ajetaan isolla näytöllä (/show) juontajan avaimella.
// Vain yksi laite kerrallaan ajaa peliä (show/driver).

import type { Backend } from "./backend";
import type {
  Answer,
  Player,
  PlayerScore,
  PublicQuestion,
  QuestionDef,
  ShowContent,
  ShowState,
} from "./types";
import { scoreQuestion, shuffleIndexes } from "./scoring";
import { TIMEOUT_MS } from "@/lib/games/market";

export interface FlatQuestion {
  roundIndex: number;
  roundTitle: string;
  roundSubtitle?: string;
  def: QuestionDef;
  firstInRound: boolean;
  lastInRound: boolean;
}

export function flatten(content: ShowContent | null): FlatQuestion[] {
  if (!content?.rounds) return [];
  const out: FlatQuestion[] = [];
  content.rounds.forEach((r, ri) =>
    (r.questions || []).forEach((def, qi) =>
      out.push({
        roundIndex: ri,
        roundTitle: r.title,
        roundSubtitle: r.subtitle,
        def,
        firstInRound: qi === 0,
        lastInRound: qi === r.questions.length - 1,
      })
    )
  );
  return out;
}

export const DEFAULT_DURATION: Record<string, number> = {
  choice: 20,
  closest: 25,
  order: 35,
  vote: 20,
};

export function durationMs(def: QuestionDef) {
  return (def.durationSec || DEFAULT_DURATION[def.type] || 20) * 1000;
}

export const INITIAL_STATE: ShowState = {
  phase: "lobby",
  index: 0,
  total: 0,
  roundIndex: 0,
  seq: 0,
};

export class ShowDriver {
  private busy = false;
  constructor(
    private db: Backend,
    private getContent: () => ShowContent | null,
    private getState: () => ShowState | null,
    private getPlayers: () => Record<string, Player>,
    private getScores: () => Record<string, PlayerScore>
  ) {}

  private get flat() {
    return flatten(this.getContent());
  }

  private state(): ShowState {
    return { ...INITIAL_STATE, ...(this.getState() || {}) };
  }

  private async guarded(fn: () => Promise<void>) {
    if (this.busy) return;
    this.busy = true;
    try {
      await fn();
    } finally {
      this.busy = false;
    }
  }

  next() {
    return this.guarded(async () => {
      const s = this.state();
      const flat = this.flat;
      if (!flat.length) throw new Error("Kysymyksiä ei ole ladattu");
      switch (s.phase) {
        case "lobby":
          return this.goRound(0);
        case "round":
          return this.startQuestion(s.index);
        case "question":
          return this.doReveal();
        case "reveal": {
          const cur = flat[s.index];
          if (!cur || cur.lastInRound) return this.goScoreboard();
          return this.startQuestion(s.index + 1);
        }
        case "scoreboard":
          if (s.index >= flat.length - 1) return this.goFinal();
          return this.goRound(s.index + 1);
        case "final":
          return;
      }
    });
  }

  reveal() {
    return this.guarded(async () => {
      if (this.state().phase === "question") await this.doReveal();
    });
  }

  private async goRound(index: number) {
    const s = this.state();
    const fq = this.flat[index];
    await this.db.set("show/state", {
      ...INITIAL_STATE,
      phase: "round",
      index,
      total: this.flat.length,
      roundIndex: fq.roundIndex,
      roundTitle: fq.roundTitle,
      roundSubtitle: fq.roundSubtitle || null,
      seq: s.seq + 1,
    });
  }

  private async goScoreboard() {
    const s = this.state();
    await this.db.set("show/state", { ...s, phase: "scoreboard", seq: s.seq + 1 });
  }

  private async goFinal() {
    const s = this.state();
    const top = Object.values(this.getScores() || {})
      .sort((a, b) => b.total - a.total)
      .slice(0, 3)
      .map((p) => p.name);
    const now = this.db.now();
    await this.db.update({
      "show/state": { ...s, phase: "final", seq: s.seq + 1 },
      ...(top.length ? { [`feed/${now}-show`]: { at: now, text: `📺 Show-peli päättyi! Voittaja: ${top[0]}${top[1] ? `, 2. ${top[1]}` : ""}${top[2] ? `, 3. ${top[2]}` : ""}` } } : {}),
    });
  }

  private async startQuestion(index: number) {
    const s = this.state();
    const flat = this.flat;
    const fq = flat[index];
    const def = fq.def;
    const qid = `q${index}`;
    let options = def.options;
    let voteUids: string[] | null = null;
    if (def.type === "vote" && def.optionsFrom === "players") {
      const players = Object.entries(this.getPlayers() || {}).sort((a, b) =>
        a[1].name.localeCompare(b[1].name, "fi")
      );
      voteUids = players.map(([uid]) => uid);
      options = players.map(([, p]) => p.name);
    }
    let order: number[] | null = null;
    let items: string[] | undefined;
    if (def.type === "order" && def.items) {
      order = shuffleIndexes(def.items.length);
      items = order.map((k) => def.items![k]);
    }
    const pub: PublicQuestion = {
      qid,
      type: def.type,
      text: def.text,
      number: index + 1,
      total: flat.length,
      roundTitle: fq.roundTitle,
      ...(def.image ? { image: def.image } : {}),
      ...(def.audio ? { audio: def.audio } : {}),
      ...(def.melody ? { hasMelody: true } : {}),
      ...(options ? { options } : {}),
      ...(items ? { items } : {}),
      ...(def.orderHint ? { orderHint: def.orderHint } : {}),
      ...(def.unit ? { unit: def.unit } : {}),
      ...(def.double ? { double: true } : {}),
    };
    await this.db.update({
      "show/question": pub,
      "show/reveal": null,
      "private/current": { qid, order, options: options || null, voteUids },
      "show/state": {
        ...INITIAL_STATE,
        phase: "question",
        index,
        total: flat.length,
        roundIndex: fq.roundIndex,
        roundTitle: fq.roundTitle,
        roundSubtitle: fq.roundSubtitle || null,
        qid,
        startedAt: this.db.ts(),
        durationMs: durationMs(def),
        seq: s.seq + 1,
      },
    });
  }

  private async doReveal() {
    const s = this.state();
    const fq = this.flat[s.index];
    if (!fq || !s.qid) return;
    const def = fq.def;
    const [rawAnswers, current, timeouts] = await Promise.all([
      this.db.get(`show/answers/${s.qid}`) as Promise<Record<string, Answer> | null>,
      this.db.get("private/current"),
      this.db.get("market/timeouts") as Promise<Record<string, { until: number }> | null>,
    ]);
    // Jäähyllä annetut vastaukset eivät kelpaa (säännöt estävät ne myös tuotannossa)
    const answers: Record<string, Answer> = {};
    Object.entries(rawAnswers || {}).forEach(([uid, a]) => {
      const t = timeouts?.[uid];
      if (!(t && t.until - TIMEOUT_MS <= a.at && a.at < t.until)) answers[uid] = a;
    });
    const players = this.getPlayers() || {};
    const names: Record<string, string> = {};
    Object.entries(players).forEach(([uid, p]) => (names[uid] = p.name));

    const result = scoreQuestion({
      q: def,
      options: current?.options || def.options,
      answers: answers || {},
      names,
      startedAt: s.startedAt || 0,
      durationMs: s.durationMs || durationMs(def),
      order: current?.order || undefined,
    });

    // Päivitä kokonaispisteet
    const old = this.getScores() || {};
    const scores: Record<string, PlayerScore> = {};
    const uids = new Set([...Object.keys(players), ...Object.keys(old)]);
    uids.forEach((uid) => {
      const prev = old[uid];
      const r = result.perPlayer[uid];
      const total = (prev?.total || 0) + (r?.points || 0);
      scores[uid] = {
        name: players[uid]?.name || prev?.name || "?",
        total,
        prevTotal: prev?.total || 0,
        rank: 0,
        prevRank: prev?.rank || 0,
        streak: r?.correct ? (prev?.streak || 0) + 1 : 0,
        last: {
          qid: s.qid!,
          points: r?.points || 0,
          correct: !!r?.correct,
          answered: !!r,
        },
      };
    });
    const sorted = Object.values(scores).sort((a, b) => b.total - a.total);
    sorted.forEach((sc, i) => {
      sc.rank = i > 0 && sorted[i - 1].total === sc.total ? sorted[i - 1].rank : i + 1;
      if (!sc.prevRank) sc.prevRank = sc.rank;
    });

    const updates: Record<string, any> = {
      "show/scores": scores,
      "show/reveal": {
        qid: s.qid,
        type: def.type,
        ...stripUndefined(result.reveal),
        ...(def.fact ? { fact: def.fact } : {}),
      },
      "show/state": { ...s, phase: "reveal", seq: s.seq + 1 },
    };
    Object.entries(scores).forEach(([uid, sc]) => (updates[`scores/${uid}/show`] = sc.total));
    await this.db.update(updates);
  }

  reset() {
    return this.guarded(async () => {
      const s = this.state();
      const scores = this.getScores() || {};
      const updates: Record<string, any> = {
        "show/answers": null,
        "show/scores": null,
        "show/reveal": null,
        "show/question": null,
        "private/current": null,
        "show/state": { ...INITIAL_STATE, total: this.flat.length, seq: s.seq + 1 },
      };
      Object.keys(scores).forEach((uid) => (updates[`scores/${uid}/show`] = null));
      await this.db.update(updates);
    });
  }
}

function stripUndefined<T extends object>(o: T): T {
  return JSON.parse(JSON.stringify(o));
}
