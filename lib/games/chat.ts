// Chat ja sen kolme pääsiäismunaa. Kaikki viestit kulkevat palvelimen kautta, jotta munat
// tunnistetaan palvelimella eivätkä salaisuudet päädy selaimen koodiin.
//
//   chat/{id}              – { at, by, text } julkiset viestit (näytetään nimellä nameOf(by))
//   chatPrivate/{uid}/{id} – { at, text, from } Toripolliisin kuiskaukset (vain pelaaja itse)
//   chatMute/{uid}         – { until } juontajan hiljennys
//   chatMeta/{uid}         – { last } viestitahti (vain palvelin)
//   salat/{uid}            – { sana, glogi, riddle, poliisi } löydetyt munat (vain pelaaja itse)
//   salatFirst             – sanan löytäjien järjestys (vain palvelin)
//   scores/{uid}/salat     – pisteet
//
// Munat:
//   1. Tonttujen kirjaimet: jokaisessa tontussa on yksi sanan kirjain. Koko sana chattiin → revontulet.
//   2. Toripolliisi: maininta chatissa → patsas kuiskaa arvoituksen; vastaus chattiin → pisteet.
//   3. /glögi → glögimukeja sataa.

import { GameError, SCORES_LOCK_AT, type Store } from "./base";
import { assertHost, feedPush, nickOf } from "./names";
import { normAnswer } from "./pulmat";
import { addScore } from "./social";

export interface SalatBank {
  sana: string;
  sanaPoints: number[];
  sanaLater: number;
  poliisi: { points: number; arvoitukset: { q: string; a: string[] }[] };
  glogi: number;
}

export interface ChatMsg {
  at: number;
  by: string;
  text: string;
}

export interface PrivateMsg {
  at: number;
  text: string;
  from: string;
}

export type ChatEffect = "aurora" | "glogi" | "poliisi";

export interface SalatState {
  sana?: number;
  glogi?: number;
  riddle?: number;
  poliisi?: number;
  /** tonttujen kirjaimet: paikka (1-alkuinen) → kirjain */
  kirjaimet?: Record<string, string>;
  pituus?: number;
}

export const CHAT_MAX = 200;
export const CHAT_GAP_MS = 3000;
export const MUTE_MS = 30 * 60_000;
export const POLIISI = "Toripolliisi";
/** Löydettävien munien määrä (saavutusta varten) */
export const SALAT_TOTAL = 3;

function newId(now: number) {
  return `${now.toString(36)}${Math.random().toString(36).slice(2, 6)}`;
}

function hash(s: string) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

/** Tontun n kirjain (1-alkuinen): sana toistuu, jos tonttuja on enemmän kuin kirjaimia */
export function tonttuLetter(word: string | undefined, n: number) {
  const w = Array.from(String(word || "").toLocaleUpperCase("fi-FI"));
  if (!w.length || !(n >= 1)) return null;
  const i = (n - 1) % w.length;
  return { letter: w[i], pos: i + 1, total: w.length };
}

async function whisper(store: Store, uid: string, text: string) {
  const now = store.now();
  await store.update({ [`chatPrivate/${uid}/${newId(now)}`]: { at: now, text, from: POLIISI } });
}

/** Antaa munan pisteet kerran. Palauttaa pisteet (0 jos jo saatu tai pistekisa ohi). */
async function claimOnce(store: Store, uid: string, key: keyof SalatState, points: number | ((store: Store) => Promise<number>)) {
  const now = store.now();
  const res = await store.transaction(`salat/${uid}/${key}`, (cur) => (cur ? undefined : now));
  if (!res.committed || res.value !== now) return { first: false, points: 0 };
  const p = now > SCORES_LOCK_AT ? 0 : typeof points === "number" ? points : await points(store);
  if (p) await addScore(store, uid, "salat", p);
  await feedPush(store, `🤫 {0} löysi salaisuuden!`, [uid]);
  return { first: true, points: p };
}

export async function chatSend(store: Store, uid: string, bank: SalatBank | undefined, textIn: unknown) {
  await nickOf(store, uid);
  const now = store.now();
  const mute = await store.get(`chatMute/${uid}`);
  if (mute?.until > now) throw new GameError(`Juontaja on hiljentänyt sinut vielä ${Math.ceil((mute.until - now) / 60000)} min`);
  const text = String(textIn ?? "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, CHAT_MAX);
  if (!text) throw new GameError("Kirjoita viesti");
  const meta = await store.get(`chatMeta/${uid}`);
  if (meta?.last && now - meta.last < CHAT_GAP_MS) throw new GameError("Hetkinen, ei niin nopeasti…");
  await store.update({ [`chatMeta/${uid}/last`]: now });

  const norm = normAnswer(text);
  const salat: SalatState = (await store.get(`salat/${uid}`)) || {};

  // 3. /glögi
  if (text.startsWith("/")) {
    // Ilman pankkia ollaan paikallisessa testitilassa tuotannossa, jossa salaisuudet eivät ole saatavilla
    if (!bank) throw new GameError("Komennot eivät toimi paikallisessa testitilassa");
    // Hyväksy myös taivutukset ja venytykset: /glögiä, /glögii …
    if (norm.startsWith("glogi")) {
      const r = await claimOnce(store, uid, "glogi", bank.glogi);
      return { posted: false, effect: "glogi" as ChatEffect, points: r.points, first: r.first };
    }
    throw new GameError("Tuntematon komento 🤔");
  }

  // 1. Tonttujen sana
  if (bank && norm === normAnswer(bank.sana)) {
    const r = await claimOnce(store, uid, "sana", async (s) => {
      const order = await s.transaction("salatFirst", (cur) => {
        const list: string[] = cur || [];
        return list.includes(uid) ? undefined : [...list, uid];
      });
      const pos = ((order.value as string[]) || []).indexOf(uid);
      return pos >= 0 && pos < bank.sanaPoints.length ? bank.sanaPoints[pos] : bank.sanaLater;
    });
    return { posted: false, effect: "aurora" as ChatEffect, points: r.points, first: r.first };
  }

  // 2b. Vastaus Toripolliisin arvoitukseen (ei julkaista, ettei vastaus paljastu muille)
  const riddles = bank?.poliisi.arvoitukset || [];
  if (bank && salat.riddle !== undefined && !salat.poliisi) {
    const rd = riddles[salat.riddle];
    if (rd && rd.a.some((a) => normAnswer(a) === norm)) {
      const r = await claimOnce(store, uid, "poliisi", bank.poliisi.points);
      await whisper(store, uid, `Oikein! Sinusta tulisi hyvä torivahti. 👮${r.points ? ` +${r.points} p` : ""}`);
      return { posted: false, effect: "poliisi" as ChatEffect, points: r.points, first: r.first };
    }
  }

  await store.update({ [`chat/${newId(now)}`]: { at: now, by: uid, text } });

  // 2a. Toripolliisin maininta
  if (bank && riddles.length && norm.includes("toripolliisi")) {
    if (salat.poliisi) {
      await whisper(store, uid, "Täällä ollaan. Kaikki rauhallista torilla. 👮");
    } else {
      const i = salat.riddle ?? hash(uid) % riddles.length;
      if (salat.riddle === undefined) await store.update({ [`salat/${uid}/riddle`]: i });
      await whisper(store, uid, `Kuka minua kutsuu? Ratkaise arvoitukseni ja kirjoita vastaus chattiin: ${riddles[i].q}`);
    }
    return { posted: true, effect: "poliisi" as ChatEffect, points: 0 };
  }
  return { posted: true };
}

// ---------------- Juontajan työkalut ----------------

export async function chatDelete(store: Store, uid: string, id: string) {
  await assertHost(store, uid);
  if (!id) throw new GameError("Viesti puuttuu");
  await store.update({ [`chat/${id}`]: null });
  return { ok: true };
}

export async function chatMute(store: Store, uid: string, target: string, unmute?: boolean) {
  await assertHost(store, uid);
  if (!target) throw new GameError("Pelaaja puuttuu");
  await store.update({ [`chatMute/${target}`]: unmute ? null : { until: store.now() + MUTE_MS } });
  return { ok: true };
}

/** Juontajalle tulostettavien tonttujen kirjaimet (sana ei ole selaimen koodissa) */
export async function tonttuLetters(store: Store, uid: string, bank: SalatBank | undefined, count: unknown) {
  await assertHost(store, uid);
  const n = Math.max(0, Math.min(200, Math.floor(Number(count) || 0)));
  return { letters: Array.from({ length: n }, (_, i) => tonttuLetter(bank?.sana, i + 1)) };
}
