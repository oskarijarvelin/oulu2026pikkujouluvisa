// Salaiset nimimerkit.
//
// Pelaajan nimimerkki näkyy muille vain, jos hän on kokonaispisteissä top-10:ssä, on paljastunut
// (julkinen torikauppias, show-pelin palkintopalli) tai jos toinen pelaaja on oppinut sen pelin
// kautta (kauppa, veto, tökkäys, kaksintaistelu, salainen tehtävä). Muuten hänet näytetään
// tunnisteella, esim. "🦊 #417". Tökkäämiseen ja kauppaan tarvitaan nimimerkki.
//
//   profiles/{uid}      – { nick, realName, hint, code } (vain pelaaja itse ja juontaja)
//   nicks/{normalisoitu} – uid (vain palvelin)
//   players/{uid}       – { joinedAt } (julkinen)
//   top10/{uid}         – nimimerkki (julkinen, päivittyy pisteiden muuttuessa)
//   revealed/{uid}      – { nick, why } (julkinen, pysyvä paljastus)
//   known/{uid}/{other} – pelaajan oppimat nimimerkit (vain pelaaja itse)
//   inbox/{uid}/{id}    – henkilökohtaiset viestit (vain pelaaja itse)
//   guess/{uid}         – viimeisimmän väärän arvauksen aika (vain palvelin)

import { GameError, newId, type Store } from "./base";

export interface Profile {
  nick: string;
  realName: string;
  hint?: string;
  /** salaisen tehtävän koodi: kerro se sille, joka sinut löytää */
  code: string;
}

export const NICK_MIN = 2;
export const NICK_MAX = 16;
export const TOP_REVEAL = 10;
export const GUESS_PENALTY = 25;
export const GUESS_COOLDOWN_MS = 15_000;

export function normNick(s: unknown) {
  return cleanNick(s).toLowerCase();
}

export function cleanNick(s: unknown) {
  return String(s ?? "")
    .normalize("NFC")
    .replace(/[.#$\[\]\/{}]/g, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, NICK_MAX);
}

const ANIMALS = ["🦊", "🦌", "🐧", "⛄", "🦉", "🐻", "🐰", "🐿️", "🦔", "🐺", "🐱", "🐶", "🐭", "🐹", "🐨", "🐼", "🦝", "🐸", "🐢", "🦭"];

/** Anonyymi, pysyvä tunniste pelaajalle, jonka nimimerkkiä ei tiedetä */
export function handleOf(uid: string) {
  let h = 2166136261;
  for (let i = 0; i < uid.length; i++) h = Math.imul(h ^ uid.charCodeAt(i), 16777619) >>> 0;
  return `${ANIMALS[h % ANIMALS.length]} #${100 + (Math.floor(h / ANIMALS.length) % 900)}`;
}

export async function nickOf(store: Store, uid: string): Promise<string> {
  const n = await store.get(`profiles/${uid}/nick`);
  if (!n) throw new GameError("Liity ensin peliin");
  return n;
}

export async function assertHost(store: Store, uid: string) {
  const [key, mine] = await Promise.all([store.get("config/hostKey"), store.get(`hosts/${uid}`)]);
  const ok = key ? mine === key : !!store.local && !!mine;
  if (!ok) throw new GameError("Vain juontaja voi tehdä tämän");
}

/** Juontajan tapahtuma "tuplapisteet" kertoo pelien pisteet kahdella */
export async function scoreMultiplier(store: Store): Promise<number> {
  const ev = await store.get("marketConfig/event");
  return ev?.type === "tupla" && ev.until > store.now() ? 2 : 1;
}

/** Tapahtumavirran merkintä. Tekstin {0}, {1} … korvataan katsojan tuntemilla nimillä. */
export function feedEntry(now: number, text: string, uids: string[] = []) {
  return { at: now, text, ...(uids.length ? { uids } : {}) };
}

export async function feedPush(store: Store, text: string, uids: string[] = []) {
  const now = store.now();
  await store.update({ [`feed/${newId(now)}`]: feedEntry(now, text, uids) });
}

export async function inbox(store: Store, uid: string, text: string) {
  const now = store.now();
  await store.update({ [`inbox/${uid}/${newId(now)}`]: { at: now, text } });
}

/** who oppii pelaajan about nimimerkin */
export async function learn(store: Store, who: string, about: string) {
  if (!who || !about || who === about) return;
  const nick = await nickOf(store, about);
  await store.update({ [`known/${who}/${about}`]: nick });
}

export async function reveal(store: Store, uid: string, why: string) {
  const nick = await nickOf(store, uid);
  await store.update({ [`revealed/${uid}`]: { nick, why } });
}

/**
 * Etsii pelaajan nimimerkillä. Väärä arvaus maksaa pisteitä ja seuraava arvaus onnistuu
 * vasta tauon jälkeen, jotta nimiä ei voi kokeilla läpi.
 */
export async function resolveNick(store: Store, uid: string, raw: unknown): Promise<string> {
  const norm = normNick(raw);
  if (!norm) throw new GameError("Kirjoita nimimerkki");
  const now = store.now();
  const last: number | null = await store.get(`guess/${uid}`);
  if (last && now - last < GUESS_COOLDOWN_MS)
    throw new GameError(`Odota ${Math.ceil((GUESS_COOLDOWN_MS - (now - last)) / 1000)} s ennen uutta arvausta`);
  const target: string | null = await store.get(`nicks/${norm}`);
  if (!target) {
    await store.update({ [`guess/${uid}`]: now });
    await store.transaction(`market/kauppa/${uid}`, (cur) => (cur || 0) - GUESS_PENALTY);
    throw new GameError(`Nimimerkkiä “${cleanNick(raw)}” ei löytynyt. Väärä arvaus maksoi ${GUESS_PENALTY} p.`);
  }
  if (target === uid) throw new GameError("Se olet sinä itse 😄");
  return target;
}

/**
 * Oikea nimi tallennetaan muodossa "Etunimi S." (tietosuoja): sukunimestä jää vain alkukirjain,
 * vaikka pelaaja kirjoittaisi sen kokonaan. Esim. "anna-liisa virtanen" → "Anna-Liisa V.".
 */
export function shortName(raw: unknown) {
  const words = String(raw ?? "").replace(/[.,]/g, " ").replace(/\s+/g, " ").trim().split(" ").filter(Boolean);
  if (!words.length) return "";
  const cap = (w: string) => w.split("-").map((p) => p.charAt(0).toLocaleUpperCase("fi") + p.slice(1)).join("-");
  const first = words.slice(0, words.length > 1 ? -1 : 1).map(cap).join(" ").slice(0, 30);
  if (words.length === 1) return first;
  const last = words[words.length - 1];
  return `${first} ${last.charAt(0).toLocaleUpperCase("fi")}.`;
}

export async function register(store: Store, uid: string, input: { nick?: unknown; realName?: unknown; hint?: unknown }) {
  const existing = await store.get(`profiles/${uid}`);
  if (existing) return { ok: true };
  const nick = cleanNick(input.nick);
  const norm = nick.toLowerCase();
  let realName = shortName(input.realName);
  const hint = String(input.hint ?? "").replace(/\s+/g, " ").trim().slice(0, 80);
  if (nick.length < NICK_MIN) throw new GameError(`Nimimerkissä pitää olla vähintään ${NICK_MIN} merkkiä`);
  if (!realName) throw new GameError("Kerro etunimesi ja sukunimesi alkukirjain");
  const res = await store.transaction(`nicks/${norm}`, (cur) => (cur && cur !== uid ? undefined : uid));
  if (res.value !== uid) throw new GameError("Nimimerkki on jo käytössä, keksi toinen");
  // Sama nimi kahdesti (esim. kaksi "Mikko K."): lisätään numero, jotta piilokiitos ja äänestykset osuvat oikeaan
  const taken = new Set(Object.values((await store.get("profiles")) || {}).map((p: any) => String(p?.realName || "").toLowerCase()));
  for (let n = 2; taken.has(realName.toLowerCase()); n++) realName = `${shortName(input.realName)} (${n})`;
  const code = String(Math.floor(1000 + Math.random() * 9000));
  await store.update({
    [`profiles/${uid}`]: { nick, realName, hint, code },
    [`players/${uid}`]: { joinedAt: store.now() },
  });
  return { ok: true };
}

function sum(o: Record<string, number> | null | undefined) {
  return Object.values(o || {}).reduce((s, v) => s + (typeof v === "number" ? v : 0), 0);
}

/** Laskee top-10:n uudelleen ja julkaisee heidän nimimerkkinsä. Turvallinen kutsua usein. */
export async function refreshTop10(store: Store) {
  const [players, scores, kauppa, cur] = await Promise.all([
    store.get("players"),
    store.get("scores"),
    store.get("market/kauppa"),
    store.get("top10"),
  ]);
  const rows = Object.keys(players || {})
    .map((uid) => ({ uid, total: sum(scores?.[uid]) + (kauppa?.[uid] || 0) }))
    .filter((r) => r.total > 0)
    .sort((a, b) => b.total - a.total || (a.uid < b.uid ? -1 : 1))
    .slice(0, TOP_REVEAL);
  const next: Record<string, string> = {};
  for (const r of rows) next[r.uid] = cur?.[r.uid] || (await store.get(`profiles/${r.uid}/nick`)) || handleOf(r.uid);
  const same = Object.keys(next).length === Object.keys(cur || {}).length && Object.keys(next).every((k) => cur?.[k]);
  if (!same) await store.update({ top10: Object.keys(next).length ? next : null });
}
