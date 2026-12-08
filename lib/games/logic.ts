// Kaksintaistelun ja soolovisan pelilogiikka.
//
// Ajetaan palvelimella (/api/game, firebase-admin), jotta oikeat vastaukset ja pisteet
// eivät ole pelaajan selaimen käsissä. Paikallisessa testitilassa (?local=1) sama logiikka
// ajetaan selaimessa paikallista tietokantaa vasten.
//
// Tietokanta:
//   rooms/{code}            – julkinen huoneen tila (RoomPublic), vain palvelin kirjoittaa
//   roomsPrivate/{code}     – kysymykset vastauksineen ja pelaajien vastaukset
//   history/{uid}/{game}/{code} – yksittäisten pelien tulokset
//   scores/{uid}/{game}     – leaderboardiin laskettavat pisteet
//   feed/{id}               – tulostaulun tapahtumavirta

import { GameError, SCORES_LOCK_AT, type Store } from "./base";
import { feedEntry, nickOf, refreshTop10, scoreMultiplier } from "./names";
import type { Puzzle } from "./pulmat";
export { GameError, SCORES_LOCK_AT, type Store } from "./base";

export interface BankQuestion {
  text: string;
  options: string[];
  answer: number;
}

export interface GameBanks {
  soolo: BankQuestion[];
  haaste: BankQuestion[];
  /** Joulupulmat (ks. pulmat.ts) */
  pulmat?: Puzzle[];
}

export type RoomMode = "haaste" | "soolo";

export interface RoomPlayer {
  name: string;
  score: number;
  /** viimeisimmän kysymyksen tulos */
  last?: { points: number; correct: boolean } | null;
}

export interface RoomPublic {
  code: string;
  mode: RoomMode;
  creator: string;
  status: "lobby" | "running" | "finished";
  players: Record<string, RoomPlayer>;
  createdAt: number;
  qCount: number;
  /** juokseva kysymys */
  i: number;
  phase: "countdown" | "question" | "reveal" | "done";
  phaseStart: number;
  phaseEnd: number;
  rev?: number;
  question?: { text: string; options: string[] } | null;
  reveal?: { answer: number; counts: number[] } | null;
  answered?: Record<string, boolean> | null;
  results?: { uid: string; name: string; score: number; bonus: number; total: number }[] | null;
}

export const QUESTION_MS = 15000;
export const REVEAL_MS = 4500;
export const COUNTDOWN_MS = 3500;
export const HAASTE_QUESTIONS = 7;
export const HAASTE_MAX_PLAYERS = 4;
export const HAASTE_COUNTED = 3; // parhaat N kaksintaistelua lasketaan
export const MAX_Q_POINTS = { haaste: 500, soolo: 1000 } as const;
export const WIN_BONUS = 500;


/**
 * Transaktio olemassa olevaan arvoon. firebase-admin kutsuu fn:ää usein ensin arvolla null
 * (tyhjä välimuisti); silloin palautetaan null, jolloin palvelin hylkää arvauksen ja kutsuu
 * uudelleen oikealla arvolla. undefined fn:stä = peru.
 */
export async function txExisting(store: Store, path: string, fn: (cur: any) => any) {
  const res = await store.transaction(path, (cur) => (cur === null ? null : fn(cur)));
  return { committed: res.committed && res.value !== null, value: res.value };
}

function pickIndexes(n: number, k: number) {
  const a = Array.from({ length: n }, (_, i) => i);
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, k);
}

function points(mode: RoomMode, ms: number) {
  const max = MAX_Q_POINTS[mode];
  const r = Math.min(Math.max(ms / QUESTION_MS, 0), 1);
  return Math.round(max * (1 - r / 2));
}

/** Jäähyllä oleva pelaaja ei voi pelata (ks. lib/games/market.ts) */
async function assertNotTimedOut(store: Store, uid: string) {
  const t = await store.get(`market/timeouts/${uid}`);
  const now = store.now();
  if (t && t.until > now) throw new GameError(`Olet jäähyllä vielä ${Math.ceil((t.until - now) / 60000)} min`);
}

async function playerName(store: Store, uid: string): Promise<string> {
  return nickOf(store, uid);
}

export async function createRoom(store: Store, uid: string, mode: RoomMode, banks: GameBanks) {
  const name = await playerName(store, uid);
  if (store.now() > SCORES_LOCK_AT) throw new GameError("Pistekisa on päättynyt");
  await assertNotTimedOut(store, uid);
  if (mode === "soolo") {
    const done = await store.get(`scores/${uid}/soolo`);
    if (done !== null && done !== undefined) throw new GameError("Olet jo pelannut soolovisan");
    const existing = await store.get(`soloRoom/${uid}`);
    if (existing) {
      const room = await store.get(`rooms/${existing}`);
      if (room && room.status !== "finished") return { code: existing as string };
    }
  }
  let code = "";
  for (let tries = 0; tries < 20; tries++) {
    const c = String(Math.floor(1000 + Math.random() * 9000));
    const res = await store.transaction(`rooms/${c}/code`, (cur) => (cur ? undefined : c));
    if (res.committed) {
      code = c;
      break;
    }
  }
  if (!code) throw new GameError("Huonetta ei voitu luoda, yritä uudelleen");

  const bank = banks[mode];
  const qCount = mode === "soolo" ? bank.length : Math.min(HAASTE_QUESTIONS, bank.length);
  const order = mode === "soolo" ? pickIndexes(bank.length, bank.length) : pickIndexes(bank.length, qCount);
  const now = store.now();
  const room: RoomPublic = {
    code,
    mode,
    creator: uid,
    status: "lobby",
    players: { [uid]: { name, score: 0 } },
    createdAt: now,
    qCount,
    i: 0,
    phase: "countdown",
    phaseStart: 0,
    phaseEnd: 0,
  };
  const updates: Record<string, any> = {
    [`rooms/${code}`]: room,
    [`roomsPrivate/${code}`]: { mode, questions: order.map((k) => bank[k]), state: { i: 0, phase: "lobby", end: 0, rev: 0 } },
  };
  if (mode === "soolo") updates[`soloRoom/${uid}`] = code;
  await store.update(updates);
  if (mode === "soolo") await startRoom(store, uid, code);
  return { code };
}

export async function joinRoom(store: Store, uid: string, code: string) {
  const name = await playerName(store, uid);
  await assertNotTimedOut(store, uid);
  const room: RoomPublic | null = await store.get(`rooms/${code}`);
  if (!room || room.mode !== "haaste") throw new GameError("Huonetta ei löydy");
  if (room.players?.[uid]) return { code };
  if (room.status !== "lobby") throw new GameError("Peli on jo alkanut");
  const res = await store.transaction(`rooms/${code}/players`, (cur) => {
    const players = cur || {};
    if (players[uid]) return players;
    if (Object.keys(players).length >= HAASTE_MAX_PLAYERS) return undefined;
    return { ...players, [uid]: { name, score: 0 } };
  });
  if (!res.committed) throw new GameError(`Huone on täynnä (max ${HAASTE_MAX_PLAYERS})`);
  return { code };
}

export async function leaveRoom(store: Store, uid: string, code: string) {
  const room: RoomPublic | null = await store.get(`rooms/${code}`);
  if (!room || room.status !== "lobby" || room.creator === uid) return { ok: true };
  await store.update({ [`rooms/${code}/players/${uid}`]: null });
  return { ok: true };
}

export async function startRoom(store: Store, uid: string, code: string) {
  const room: RoomPublic | null = await store.get(`rooms/${code}`);
  if (!room) throw new GameError("Huonetta ei löydy");
  if (room.creator !== uid) throw new GameError("Vain huoneen luoja voi aloittaa");
  if (room.status !== "lobby") return { ok: true };
  if (room.mode === "haaste" && Object.keys(room.players || {}).length < 2)
    throw new GameError("Kaksintaisteluun tarvitaan vähintään kaksi pelaajaa");
  const now = store.now();
  const res = await txExisting(store, `roomsPrivate/${code}/state`, (s) =>
    s && s.phase === "lobby" ? { i: 0, phase: "countdown", start: now, end: now + COUNTDOWN_MS, rev: (s.rev || 0) + 1 } : undefined
  );
  if (!res.committed) return { ok: true };
  await publish(store, code);
  return { ok: true };
}

export async function answer(store: Store, uid: string, code: string, i: number, choice: number) {
  const [room, state]: [RoomPublic | null, any] = await Promise.all([
    store.get(`rooms/${code}`),
    store.get(`roomsPrivate/${code}/state`),
  ]);
  if (!room?.players?.[uid]) throw new GameError("Et ole tässä pelissä");
  await assertNotTimedOut(store, uid);
  const now = store.now();
  if (!state || state.phase !== "question" || state.i !== i || now > state.end + 800)
    throw new GameError("Aika loppui");
  const res = await store.transaction(`roomsPrivate/${code}/answers/${i}/${uid}`, (cur) =>
    cur ? undefined : { c: choice, ms: Math.max(0, now - state.start) }
  );
  if (!res.committed) return { ok: true };
  await store.update({ [`rooms/${code}/answered/${uid}`]: true });
  // kaikki vastasivat -> paljastus heti
  const answers = (await store.get(`roomsPrivate/${code}/answers/${i}`)) || {};
  if (Object.keys(answers).length >= Object.keys(room.players).length) {
    await advance(store, code, true);
  }
  return { ok: true };
}

/**
 * Siirtää peliä eteenpäin, jos vaiheen aika on kulunut. Idempotentti: kuka tahansa voi kutsua.
 * Korjaa myös julkisen tilan, jos se on jäänyt jälkeen yksityisestä (esim. katkennut kirjoitus).
 */
export async function tick(store: Store, code: string) {
  const [room, state] = await Promise.all([store.get(`rooms/${code}`), store.get(`roomsPrivate/${code}/state`)]);
  if (room && state && (room.rev ?? -1) !== state.rev && state.phase !== "lobby") await publish(store, code);
  for (let guard = 0; guard < 50; guard++) {
    const moved = await advance(store, code, false);
    if (!moved) break;
  }
  return { ok: true };
}

async function advance(store: Store, code: string, force: boolean): Promise<boolean> {
  const s = await store.get(`roomsPrivate/${code}/state`);
  if (!s) return false;
  const now = store.now();
  if (s.phase === "lobby" || s.phase === "done") return false;
  if (!(now >= s.end || (force && s.phase === "question"))) return false;

  const qCount: number = (await store.get(`rooms/${code}/qCount`)) || 0;
  let next: any;
  if (s.phase === "countdown") next = { i: 0, phase: "question", start: now, end: now + QUESTION_MS };
  else if (s.phase === "question") next = { i: s.i, phase: "reveal", start: now, end: now + REVEAL_MS };
  else if (s.i + 1 < qCount) next = { i: s.i + 1, phase: "question", start: now, end: now + QUESTION_MS };
  else next = { i: s.i, phase: "done", start: now, end: now };
  next.rev = (s.rev || 0) + 1;

  const res = await txExisting(store, `roomsPrivate/${code}/state`, (cur) =>
    cur && cur.rev === s.rev ? next : undefined
  );
  if (!res.committed) return false;
  await publish(store, code);
  return true;
}

/** Johtaa huoneen julkisen tilan kokonaan yksityisestä tilasta (idempotentti). */
async function publish(store: Store, code: string) {
  const [priv, room]: [any, RoomPublic] = await Promise.all([
    store.get(`roomsPrivate/${code}`),
    store.get(`rooms/${code}`),
  ]);
  if (!priv?.state || !room) return;
  const s = priv.state;
  const questions: BankQuestion[] = priv.questions || [];
  const answers: Record<string, Record<string, { c: number; ms: number }>> = priv.answers || {};
  const base = `rooms/${code}`;
  const updates: Record<string, any> = {
    [`${base}/i`]: s.i,
    [`${base}/phase`]: s.phase,
    [`${base}/phaseStart`]: s.start ?? 0,
    [`${base}/phaseEnd`]: s.end,
    [`${base}/rev`]: s.rev,
    [`${base}/status`]: s.phase === "done" ? "finished" : "running",
  };

  // Pisteet lasketaan aina alusta paljastetuista kysymyksistä
  const revealedUpTo = s.phase === "reveal" || s.phase === "done" ? s.i : s.i - 1;
  const players = { ...(room.players || {}) };
  for (const uid of Object.keys(players)) {
    let score = 0;
    let last: RoomPlayer["last"] = null;
    for (let k = 0; k <= revealedUpTo && s.phase !== "countdown"; k++) {
      const a = answers[k]?.[uid];
      const correct = !!a && a.c === questions[k].answer;
      const pts = correct ? points(room.mode, a!.ms) : 0;
      score += pts;
      if (k === revealedUpTo) last = { points: pts, correct };
    }
    players[uid] = { ...players[uid], score, last };
    updates[`${base}/players/${uid}/score`] = score;
    updates[`${base}/players/${uid}/last`] = last;
  }

  if (s.phase === "question") {
    const q = questions[s.i];
    updates[`${base}/question`] = { text: q.text, options: q.options };
    updates[`${base}/reveal`] = null;
    const answered: Record<string, boolean> = {};
    Object.keys(answers[s.i] || {}).forEach((uid) => (answered[uid] = true));
    updates[`${base}/answered`] = Object.keys(answered).length ? answered : null;
  }

  if (s.phase === "reveal" || s.phase === "done") {
    const q = questions[s.i];
    const counts = new Array(q.options.length).fill(0);
    Object.values(answers[s.i] || {}).forEach((a) => {
      if (a.c >= 0 && a.c < counts.length) counts[a.c]++;
    });
    updates[`${base}/question`] = { text: q.text, options: q.options };
    updates[`${base}/reveal`] = { answer: q.answer, counts };
  }

  if (s.phase === "done") Object.assign(updates, await finalize(store, { ...room, players }));

  await store.update(updates);
  if (s.phase === "done") await refreshTop10(store).catch(() => {});
}

async function finalize(store: Store, room: RoomPublic): Promise<Record<string, any>> {
  const updates: Record<string, any> = {};
  const rows = Object.entries(room.players || {}).map(([uid, p]) => ({ uid, name: p.name, score: p.score || 0, bonus: 0, total: 0 }));
  const max = Math.max(...rows.map((r) => r.score));
  // Juontajan tuplapisteet koskevat peliä, joka päättyy tapahtuman aikana
  const mult = await scoreMultiplier(store);
  for (const r of rows) {
    if (room.mode === "haaste" && rows.length >= 2 && max > 0 && r.score === max) r.bonus = WIN_BONUS;
    r.total = (r.score + r.bonus) * mult;
  }
  rows.sort((a, b) => b.total - a.total);
  updates[`rooms/${room.code}/results`] = rows;

  const locked = store.now() > SCORES_LOCK_AT;
  if (locked) return updates;

  for (const r of rows) {
    if (room.mode === "soolo") {
      updates[`scores/${r.uid}/soolo`] = r.total;
      updates[`history/${r.uid}/soolo/${room.code}`] = r.total;
    } else {
      const hist: Record<string, number> = (await store.get(`history/${r.uid}/haaste`)) || {};
      hist[room.code] = r.total;
      const best = Object.values(hist).sort((a, b) => b - a).slice(0, HAASTE_COUNTED);
      updates[`history/${r.uid}/haaste/${room.code}`] = r.total;
      updates[`scores/${r.uid}/haaste`] = best.reduce((s, v) => s + v, 0);
    }
  }
  const id = `room-${room.code}`;
  const x2 = mult > 1 ? " ⚡x2" : "";
  if (room.mode === "soolo") {
    updates[`feed/${id}`] = feedEntry(store.now(), `🎄 {0} pelasi soolovisan: ${rows[0].total} p${x2}`, [rows[0].uid]);
  } else {
    // Kaksintaistelijat oppivat toistensa nimimerkit
    for (const a of rows) for (const b of rows) if (a.uid !== b.uid) updates[`known/${a.uid}/${b.uid}`] = b.name;
    const uids = rows.map((r) => r.uid);
    const ph = (list: typeof rows) => list.map((r) => `{${uids.indexOf(r.uid)}}`).join(" & ");
    const winners = rows.filter((r) => r.bonus > 0);
    const others = rows.filter((r) => r.bonus === 0);
    updates[`feed/${id}`] = feedEntry(
      store.now(),
      winners.length
        ? `⚔️ ${ph(winners)} voitti kaksintaistelun${others.length ? ` (vastassa ${others.map((r) => `{${uids.indexOf(r.uid)}}`).join(", ")})` : ""}${x2}`
        : `⚔️ Kaksintaistelu päättyi tasan`,
      uids
    );
  }
  return updates;
}
