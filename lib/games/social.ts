// Tonttujahti (QR-koodit), salainen tehtävä ja piilokiitokset.
//
//   private/tontut/{code}   – { n } juontajan luomat tontut (QR: /tonttu/{code})
//   hunt/{code}/{uid}       – löytöaika (julkinen: montako on löytänyt)
//   missions/{uid}          – { target, hint, at, found, lastFail } (vain pelaaja itse)
//   kudos/{uid}/{id}        – saadut piilokiitokset { msg, at } (pelaaja itse ja juontaja)
//   kudosSent/{uid}/{to}    – lähetetyt (vain palvelin)
//   scores/{uid}/jahti, scores/{uid}/tehtava

import { GameError, SCORES_LOCK_AT, type Store } from "./base";
import { tonttuLetter } from "./chat";
import { feedPush, handleOf, inbox, learn, nickOf, scoreMultiplier, type Profile } from "./names";

export const TONTTU_FIRST = 500;
export const TONTTU_STEP = 100;
export const TONTTU_MIN = 100;
/** Pisteasteikko tekstinä, esim. "500, 400, 300, 200 ja loput 100 p" */
export function tonttuScaleText() {
  const steps: number[] = [];
  for (let p = TONTTU_FIRST; p > TONTTU_MIN; p -= TONTTU_STEP) steps.push(p);
  return `${steps.join(", ")} ja loput ${TONTTU_MIN} p`;
}
export const MISSION_FIND = 500;
export const MISSION_FOUND = 150;
/** Näin monesta ensimmäisestä löydöstä saa täydet pisteet, sen jälkeen MISSION_LATER. */
export const MISSION_FULL_COUNT = 5;
export const MISSION_LATER = 100;

export function missionPoints(foundBefore: number) {
  return foundBefore < MISSION_FULL_COUNT ? MISSION_FIND : MISSION_LATER;
}
export const MISSION_COOLDOWN_MS = 10_000;

export async function guardPlay(store: Store, uid: string) {
  const now = store.now();
  if (now > SCORES_LOCK_AT) throw new GameError("Pistekisa on päättynyt");
  const t = await store.get(`market/timeouts/${uid}`);
  if (t && t.until > now) throw new GameError(`Olet saldovapaalla vielä ${Math.ceil((t.until - now) / 60000)} min`);
}

export async function addScore(store: Store, uid: string, key: string, delta: number) {
  await store.transaction(`scores/${uid}/${key}`, (cur) => (cur || 0) + delta);
}

function pickRandom<T>(a: T[]): T | null {
  return a.length ? a[Math.floor(Math.random() * a.length)] : null;
}

// ---------------- Tonttujahti ----------------

/** Vihje jonkun tuntemattoman pelaajan nimimerkistä */
async function makeClue(store: Store, uid: string): Promise<string | null> {
  const [players, top10, revealed, known] = await Promise.all([
    store.get("players"),
    store.get("top10"),
    store.get("revealed"),
    store.get(`known/${uid}`),
  ]);
  const hidden = Object.keys(players || {}).filter((u) => u !== uid && !top10?.[u] && !revealed?.[u] && !known?.[u]);
  const c = pickRandom(hidden);
  if (!c) return null;
  const nick: string = (await store.get(`profiles/${c}/nick`)) || "";
  if (!nick) return null;
  return `🔎 Vihje: pelaajan ${handleOf(c)} nimimerkki alkaa “${nick[0].toUpperCase()}” ja siinä on ${nick.length} merkkiä.`;
}

/** Tonttukoodien aakkosto: ei sekoittuvia merkkejä (i, l, o, 0, 1). */
export const TONTTU_ALPHABET = "abcdefghjkmnpqrstuvwxyz23456789";
export const TONTTU_CODE_LEN = 6;

/** Käsin kirjoitettu koodi: isot/pienet kirjaimet, välilyönnit ja viivat sallitaan. */
export function normTonttuCode(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]/g, "");
}

/** Näyttömuoto tulosteisiin: "K7M P2Q" */
export function fmtTonttuCode(code: string) {
  const c = code.toUpperCase();
  return c.length === 6 ? `${c.slice(0, 3)} ${c.slice(3)}` : c;
}

export async function claimTonttu(store: Store, uid: string, code: string, secretWord?: string) {
  await nickOf(store, uid);
  await guardPlay(store, uid);
  const t: { n: number } | null = await store.get(`private/tontut/${code}`);
  if (!t) throw new GameError("Tätä tonttua ei löydy 🤔");
  const now = store.now();
  const res = await store.transaction(`hunt/${code}`, (cur) => {
    const c = cur || {};
    if (c[uid]) return undefined;
    return { ...c, [uid]: now };
  });
  if (!res.committed || !res.value?.[uid] || res.value[uid] !== now) throw new GameError(`Olet jo löytänyt tontun #${t.n}`);
  const pos = Object.values(res.value as Record<string, number>).filter((at) => at < now).length;
  const mult = await scoreMultiplier(store);
  const points = Math.max(TONTTU_MIN, TONTTU_FIRST - TONTTU_STEP * pos) * mult;
  await addScore(store, uid, "jahti", points);
  const clue = await makeClue(store, uid);
  if (clue) await inbox(store, uid, clue);
  await feedPush(store, `🧝 {0} löysi tontun #${t.n} (+${points} p)`, [uid]);
  const letter = tonttuLetter(secretWord, t.n);
  // Kerätyt kirjaimet näkyvät pelaajalle etusivulla (vain löydetyt, ei koko sanaa)
  if (letter) await store.update({ [`salat/${uid}/kirjaimet/${letter.pos}`]: letter.letter, [`salat/${uid}/pituus`]: letter.total });
  return { n: t.n, points, pos: pos + 1, clue, double: mult > 1, letter };
}

// ---------------- Salainen tehtävä ----------------

export interface Mission {
  target: string | null;
  hint?: string;
  at: number;
  found?: Record<string, number>;
  lastFail?: number;
}

async function pickTarget(store: Store, uid: string, found: Record<string, number>) {
  const players = (await store.get("players")) || {};
  return pickRandom(Object.keys(players).filter((u) => u !== uid && !found[u]));
}

export async function missionGet(store: Store, uid: string) {
  await nickOf(store, uid);
  const m: Mission | null = await store.get(`missions/${uid}`);
  const found = m?.found || {};
  const target = m?.target || (await pickTarget(store, uid, found));
  const hint: string = target ? (await store.get(`profiles/${target}/hint`)) || "" : "";
  const next: Mission = { ...(m || {}), target, hint, at: m?.target ? m.at : store.now(), found };
  await store.update({ [`missions/${uid}`]: next });
  return { target };
}

export async function missionClaim(store: Store, uid: string, codeIn: unknown) {
  const me = await nickOf(store, uid);
  await guardPlay(store, uid);
  const m: Mission | null = await store.get(`missions/${uid}`);
  if (!m?.target) throw new GameError("Sinulla ei ole kohdetta juuri nyt");
  const now = store.now();
  if (m.lastFail && now - m.lastFail < MISSION_COOLDOWN_MS)
    throw new GameError(`Odota ${Math.ceil((MISSION_COOLDOWN_MS - (now - m.lastFail)) / 1000)} s`);
  const code = String(codeIn ?? "").replace(/\D/g, "");
  const real: string | null = await store.get(`profiles/${m.target}/code`);
  if (!real || code !== real) {
    await store.update({ [`missions/${uid}/lastFail`]: now });
    throw new GameError("Väärä koodi. Onko kyseessä varmasti kohteesi?");
  }
  const target = m.target;
  const mult = await scoreMultiplier(store);
  const points = missionPoints(Object.keys(m.found || {}).length) * mult;
  await addScore(store, uid, "tehtava", points);
  await addScore(store, target, "tehtava", MISSION_FOUND * mult);
  await Promise.all([learn(store, uid, target), learn(store, target, uid)]);
  const found = { ...(m.found || {}), [target]: now };
  const next = await pickTarget(store, uid, found);
  const hint: string = next ? (await store.get(`profiles/${next}/hint`)) || "" : "";
  await store.update({ [`missions/${uid}`]: { target: next, hint, at: now, found } });
  await inbox(store, target, `🎯 ${me} löysi sinut salaisessa tehtävässä! Sait ${MISSION_FOUND * mult} p.`);
  await feedPush(store, `🎯 {0} löysi salaisen kohteensa {1}!`, [uid, target]);
  return { points, nick: await nickOf(store, target) };
}

export async function setHint(store: Store, uid: string, hintIn: unknown) {
  await nickOf(store, uid);
  const hint = String(hintIn ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  await store.update({ [`profiles/${uid}/hint`]: hint });
  return { ok: true };
}

// ---------------- Piilokiitokset ----------------

/** Osallistujien oikeat nimet ilman tunnisteita (piilokiitoksen antamista varten) */
export async function kudosNames(store: Store, uid: string) {
  const profiles: Record<string, Profile> = (await store.get("profiles")) || {};
  const names = Object.entries(profiles)
    .filter(([u]) => u !== uid)
    .map(([, p]) => p.realName)
    .filter(Boolean)
    .sort((a, b) => a.localeCompare(b, "fi"));
  const sent: Record<string, number> = (await store.get(`kudosSent/${uid}`)) || {};
  const given = Object.keys(sent)
    .map((u) => profiles[u]?.realName)
    .filter(Boolean);
  return { names, given };
}

export async function kudosSend(store: Store, uid: string, realNameIn: unknown, msgIn: unknown) {
  await nickOf(store, uid);
  const now = store.now();
  if (now > SCORES_LOCK_AT) throw new GameError("Pistekisa on päättynyt");
  const want = String(realNameIn ?? "").trim().toLowerCase();
  const msg = String(msgIn ?? "").replace(/\s+/g, " ").trim().slice(0, 100);
  const profiles: Record<string, Profile> = (await store.get("profiles")) || {};
  const to = Object.keys(profiles).find((u) => profiles[u].realName?.trim().toLowerCase() === want);
  if (!to) throw new GameError("Valitse henkilö listasta");
  if (to === uid) throw new GameError("Itseään ei voi kiittää 😄");
  const sent: Record<string, number> = (await store.get(`kudosSent/${uid}`)) || {};
  if (sent[to]) throw new GameError("Olet jo lähettänyt hänelle piilokiitoksen");
  const id = now.toString(36) + Math.random().toString(36).slice(2, 6);
  await store.update({
    [`kudos/${to}/${id}`]: { msg, at: now },
    [`kudosSent/${uid}/${to}`]: now,
  });
  await inbox(store, to, `💛 Sait piilokiitoksen${msg ? `: “${msg}”` : "!"}`);
  await feedPush(store, "💛 Joku sai piilokiitoksen!");
  return { ok: true };
}
