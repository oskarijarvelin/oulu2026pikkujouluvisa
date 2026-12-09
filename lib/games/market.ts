// Tori: pisteiden ja tökkäysten kauppa, tökkäykset (saldovapaat) ja pelaajien väliset vedot.
//
// Kaikki tila on yhdessä solmussa `market`, jotta jokainen kauppa/veto/tökkäys voidaan
// tehdä yhdellä atomisella transaktiolla (ei tuplakulutusta).
//   market/kauppa/{uid}    – torilta saatu/menetetty nettosaldo (lisätään tulostaulun pisteisiin)
//   market/pokes/{uid}     – tökkäysten määrä (puuttuu = POKES_START)
//   market/timeouts/{uid}  – { until, by, immuneUntil }
//   market/offers/{id}     – kauppatarjoukset
//   market/bets/{id}       – vedot
//   market/bounties/{id}   – palkkiot: tökkääjä saa kohteeseen asetetut palkkiot
//   market/pools/{id}, market/poolBets/{id}/{uid} – juontajan tulosvedot (potti jaetaan oikein veikanneille)
//   marketPrivate/bets/{id} – kivi-sakset-paperi -haastajan valinta (piilossa)
//   marketConfig/pokesPaused – juontaja voi tauottaa tökkäykset (esim. show-pelin ajaksi)
//   marketConfig/event     – juontajan tapahtuma { type: "tupla" | "rauha", until }
//
// Tökkäykset, kaupat ja vedot osoitetaan nimimerkillä (ks. names.ts).

import { GameError, SCORES_LOCK_AT, newId, type Store } from "./base";
import { assertHost, feedPush, inbox, learn, nickOf, resolveNick, reveal } from "./names";

export const POKES_START = 3;
export const TIMEOUT_MS = 15 * 60 * 1000;
/** Saldovapaan jälkeen pelaaja on suojassa uusilta tökkäyksiltä */
export const IMMUNITY_MS = 15 * 60 * 1000;
export const TRADE_MAX_POINTS = 2000;
export const TRADE_MAX_POKES = 3;
export const BET_MIN = 50;
export const BET_MAX = 500;
export const MAX_OPEN_PER_PLAYER = 3;
export const BOUNTY_MIN = 50;
export const BOUNTY_MAX = 500;
export const POOL_MIN = 50;
export const POOL_MAX = 300;
export const EVENT_MS = 10 * 60 * 1000;
/** Torin nettosaldon raja (±). Estää pisteiden kasaamisen yhdelle pelaajalle lahjoittamalla. */
export const TORI_LIMIT = 2000;

export type HostEvent = { type: "tupla" | "rauha"; until: number; startedAt: number };

export type BetGame = "kolikko" | "kps";
export type Kps = "kivi" | "sakset" | "paperi";
export const KPS: Kps[] = ["kivi", "sakset", "paperi"];
export const KPS_EMOJI: Record<Kps, string> = { kivi: "✊", sakset: "✌️", paperi: "✋" };

export interface Bundle {
  points: number;
  pokes: number;
}

export interface Offer {
  id: string;
  from: string;
  /** null = kenelle tahansa */
  to: string | null;
  give: Bundle;
  want: Bundle;
  status: "open" | "accepted" | "cancelled" | "declined";
  createdAt: number;
  acceptedBy?: string;
  closedAt?: number;
}

export interface Bet {
  id: string;
  from: string;
  to: string | null;
  stake: number;
  game: BetGame;
  status: "open" | "done" | "cancelled";
  createdAt: number;
  acceptedBy?: string;
  /** null = tasapeli */
  winner?: string | null;
  choices?: Record<string, Kps> | null;
  coin?: "kruuna" | "klaava" | null;
  closedAt?: number;
}

export interface Timeout {
  until: number;
  by: string;
  immuneUntil: number;
}

export interface Bounty {
  id: string;
  target: string;
  by: string;
  amount: number;
  status: "open" | "paid" | "cancelled";
  createdAt: number;
  paidTo?: string;
  closedAt?: number;
}

export interface Pool {
  id: string;
  title: string;
  status: "open" | "closed" | "resolved";
  createdAt: number;
  winner?: string | null;
  pot?: number;
}

export interface PoolBet {
  pick: string;
  stake: number;
  at: number;
  payout?: number;
}

export interface Market {
  kauppa?: Record<string, number>;
  pokes?: Record<string, number>;
  timeouts?: Record<string, Timeout>;
  offers?: Record<string, Offer>;
  bets?: Record<string, Bet>;
  bounties?: Record<string, Bounty>;
  pools?: Record<string, Pool>;
  poolBets?: Record<string, Record<string, PoolBet>>;
}

export function activeEvent(ev: HostEvent | null | undefined, now: number) {
  return ev && ev.until > now ? ev : null;
}

export function pokesOf(m: Market | null | undefined, uid: string) {
  return m?.pokes?.[uid] ?? POKES_START;
}

export function timeoutOf(m: Market | null | undefined, uid: string, now: number) {
  const t = m?.timeouts?.[uid];
  return t && t.until > now ? t : null;
}

export function isImmune(m: Market | null | undefined, uid: string, now: number) {
  const t = m?.timeouts?.[uid];
  return !!t && t.until <= now && t.immuneUntil > now;
}

/** Pelien pisteet (ei toria). Pisteet vain kasvavat, joten luku transaktion ulkopuolella on turvallinen. */
export async function gameTotal(store: Store, uid: string): Promise<number> {
  const sc: Record<string, number> | null = await store.get(`scores/${uid}`);
  return Object.values(sc || {}).reduce((s, v) => s + (typeof v === "number" ? v : 0), 0);
}

/** Ajaa muutoksen market-solmuun atomisesti. apply heittää GameErrorin, jos muutos ei ole sallittu. */
export async function marketTx<T>(store: Store, apply: (m: Market) => T): Promise<T> {
  let err: unknown = null;
  let out: T | undefined;
  const res = await store.transaction("market", (cur) => {
    err = null;
    const m: Market = cur ? JSON.parse(JSON.stringify(cur)) : {};
    try {
      out = apply(m);
      return m;
    } catch (e) {
      err = e;
      // null-arvaus: jos markkina oikeasti on olemassa, palvelin kutsuu uudelleen oikealla arvolla
      return cur === null ? null : undefined;
    }
  });
  if (err) throw err;
  if (!res.committed) throw new GameError("Tori on ruuhkainen, yritä uudelleen");
  return out as T;
}

export function guardActive(m: Market, uid: string, now: number) {
  if (now > SCORES_LOCK_AT) throw new GameError("Pistekisa on päättynyt");
  const t = timeoutOf(m, uid, now);
  if (t) throw new GameError(`Olet saldovapaalla vielä ${Math.ceil((t.until - now) / 60000)} min`);
}

export function addPoints(m: Market, uid: string, delta: number) {
  m.kauppa = m.kauppa || {};
  m.kauppa[uid] = (m.kauppa[uid] || 0) + delta;
}

export function toriRoom(m: Market, uid: string) {
  const cur = m.kauppa?.[uid] || 0;
  return { up: TORI_LIMIT - cur, down: TORI_LIMIT + cur };
}

/** Heittää, jos muutos veisi torisaldon rajan ulkopuolelle. who = virheviestin subjekti. */
export function assertTori(m: Market, uid: string, delta: number, who = "Sinä") {
  if (!delta) return;
  const r = toriRoom(m, uid);
  const lim = TORI_LIMIT.toLocaleString("fi-FI");
  if (delta > 0 && delta > r.up)
    throw new GameError(`Torisaldon raja on +${lim} p: ${who === "Sinä" ? "voit" : `${who} voi`} saada torilta vielä ${Math.max(0, r.up)} p`);
  if (delta < 0 && -delta > r.down)
    throw new GameError(`Torisaldon raja on −${lim} p: ${who === "Sinä" ? "voit" : `${who} voi`} käyttää torilla vielä ${Math.max(0, r.down)} p`);
}

export function addPokes(m: Market, uid: string, delta: number) {
  m.pokes = m.pokes || {};
  m.pokes[uid] = pokesOf(m, uid) + delta;
}

function cleanBundle(b: any): Bundle {
  const points = Math.max(0, Math.floor(Number(b?.points) || 0));
  const pokes = Math.max(0, Math.floor(Number(b?.pokes) || 0));
  if (points > TRADE_MAX_POINTS) throw new GameError(`Yhdessä kaupassa enintään ${TRADE_MAX_POINTS} pistettä per puoli`);
  if (pokes > TRADE_MAX_POKES) throw new GameError(`Yhdessä kaupassa enintään ${TRADE_MAX_POKES} tökkäystä per puoli`);
  return { points, pokes };
}

function bundleText(b: Bundle) {
  const parts = [];
  if (b.points) parts.push(`${b.points} p`);
  if (b.pokes) parts.push(`${b.pokes} tökkäys${b.pokes > 1 ? "tä" : ""}`);
  return parts.join(" + ") || "ei mitään";
}

async function pokesBlocked(store: Store) {
  const cfg = await store.get("marketConfig");
  if (cfg?.pokesPaused) return "Juontaja on tauottanut tökkäykset hetkeksi";
  if (activeEvent(cfg?.event, store.now())?.type === "rauha") return "Joulurauha! Tökkäykset ja vedot ovat tauolla 🕊️";
  return null;
}

function openCount(m: Market, uid: string) {
  return (
    Object.values(m.offers || {}).filter((o) => o.from === uid && o.status === "open").length +
    Object.values(m.bets || {}).filter((b) => b.from === uid && b.status === "open").length
  );
}

// ---------------- Tökkäys ----------------

export async function poke(store: Store, uid: string, nickIn: unknown) {
  const me = await nickOf(store, uid);
  const blocked = await pokesBlocked(store);
  if (blocked) throw new GameError(blocked);
  const now = store.now();
  // Tarkistetaan omat edellytykset ennen arvausta, ettei väärästä arvauksesta sakoteta turhaan
  const [myPokes, myTimeout] = await Promise.all([store.get(`market/pokes/${uid}`), store.get(`market/timeouts/${uid}`)]);
  if ((myPokes ?? POKES_START) < 1) throw new GameError("Sinulla ei ole tökkäyksiä");
  if (myTimeout && myTimeout.until > now) throw new GameError("Olet itse saldovapaalla");
  const target = await resolveNick(store, uid, nickIn);
  const them = await nickOf(store, target);
  const paid = await marketTx(store, (m) => {
    guardActive(m, uid, now);
    if (pokesOf(m, uid) < 1) throw new GameError("Sinulla ei ole tökkäyksiä");
    if (timeoutOf(m, target, now)) throw new GameError(`${them} on jo saldovapaalla`);
    if (isImmune(m, target, now)) throw new GameError(`${them} on vielä suojassa saldovapaan jälkeen`);
    addPokes(m, uid, -1);
    m.timeouts = m.timeouts || {};
    m.timeouts[target] = { until: now + TIMEOUT_MS, by: uid, immuneUntil: now + TIMEOUT_MS + IMMUNITY_MS };
    let sum = 0;
    Object.values(m.bounties || {}).forEach((b) => {
      if (b.status !== "open" || b.target !== target) return;
      // Torisaldon katto: ylimenevä osa palautetaan palkkion asettajalle
      const pay = Math.max(0, Math.min(b.amount, toriRoom(m, uid).up));
      addPoints(m, uid, pay);
      if (pay < b.amount) addPoints(m, b.by, b.amount - pay);
      b.status = "paid";
      b.paidTo = uid;
      b.closedAt = now;
      sum += pay;
    });
    return sum;
  });
  await Promise.all([learn(store, target, uid), learn(store, uid, target)]);
  await inbox(store, target, `🫵 ${me} tökkäsi sinut saldovapaalle!`);
  await feedPush(store, `🫵 {0} lähti 15 minuutin saldovapaalle!${paid ? ` Tökkääjä kuittasi palkkiot: ${paid} p 💰` : ""}`, [target]);
  return { ok: true, nick: them, paid };
}

// ---------------- Kauppa ----------------

export async function offerCreate(store: Store, uid: string, toNick: unknown, giveIn: any, wantIn: any) {
  const give = cleanBundle(giveIn);
  const want = cleanBundle(wantIn);
  if (!give.points && !give.pokes) throw new GameError("Tarjoa jotain");
  if (!want.points && !want.pokes) throw new GameError("Pyydä jotain vastineeksi (lahjoitukset eivät ole sallittuja)");
  await nickOf(store, uid);
  const to = toNick ? await resolveNick(store, uid, toNick) : null;
  const total = await gameTotal(store, uid);
  const now = store.now();
  const id = newId(now);
  await marketTx(store, (m) => {
    guardActive(m, uid, now);
    if (openCount(m, uid) >= MAX_OPEN_PER_PLAYER) throw new GameError(`Sinulla voi olla enintään ${MAX_OPEN_PER_PLAYER} avointa tarjousta/vetoa`);
    if (total + (m.kauppa?.[uid] || 0) < give.points) throw new GameError("Sinulla ei ole tarpeeksi pisteitä");
    if (pokesOf(m, uid) < give.pokes) throw new GameError("Sinulla ei ole tarpeeksi tökkäyksiä");
    assertTori(m, uid, want.points - give.points);
    m.offers = m.offers || {};
    m.offers[id] = { id, from: uid, to: to || null, give, want, status: "open", createdAt: now };
  });
  if (to) await learn(store, to, uid);
  else await reveal(store, uid, "kauppias");
  return { id };
}

export async function offerAccept(store: Store, uid: string, id: string) {
  const offer: Offer | null = await store.get(`market/offers/${id}`);
  if (!offer) throw new GameError("Tarjousta ei löydy");
  const [buyerTotal, sellerTotal, them] = await Promise.all([gameTotal(store, uid), gameTotal(store, offer.from), nickOf(store, offer.from)]);
  const now = store.now();
  await marketTx(store, (m) => {
    const o = m.offers?.[id];
    if (!o || o.status !== "open") throw new GameError("Tarjous ei ole enää voimassa");
    if (o.from === uid) throw new GameError("Et voi hyväksyä omaa tarjoustasi");
    if (o.to && o.to !== uid) throw new GameError("Tarjous on osoitettu toiselle");
    guardActive(m, uid, now);
    if (timeoutOf(m, o.from, now)) throw new GameError(`${them} on saldovapaalla, kauppa ei onnistu nyt`);
    if (sellerTotal + (m.kauppa?.[o.from] || 0) < o.give.points || pokesOf(m, o.from) < o.give.pokes)
      throw new GameError(`${them} ei pysty enää maksamaan tarjoustaan`);
    if (buyerTotal + (m.kauppa?.[uid] || 0) < o.want.points) throw new GameError("Sinulla ei ole tarpeeksi pisteitä");
    if (pokesOf(m, uid) < o.want.pokes) throw new GameError("Sinulla ei ole tarpeeksi tökkäyksiä");
    assertTori(m, uid, o.give.points - o.want.points);
    assertTori(m, o.from, o.want.points - o.give.points, them);
    addPoints(m, o.from, o.want.points - o.give.points);
    addPoints(m, uid, o.give.points - o.want.points);
    addPokes(m, o.from, o.want.pokes - o.give.pokes);
    addPokes(m, uid, o.give.pokes - o.want.pokes);
    o.status = "accepted";
    o.acceptedBy = uid;
    o.closedAt = now;
  });
  await Promise.all([learn(store, offer.from, uid), learn(store, uid, offer.from)]);
  await feedPush(store, `🤝 {0} ja {1} tekivät kaupat: ${bundleText(offer.give)} ⇄ ${bundleText(offer.want)}`, [offer.from, uid]);
  return { ok: true };
}

export async function offerClose(store: Store, uid: string, id: string) {
  const now = store.now();
  await marketTx(store, (m) => {
    const o = m.offers?.[id];
    if (!o || o.status !== "open") throw new GameError("Tarjous ei ole enää voimassa");
    if (o.from === uid) o.status = "cancelled";
    else if (o.to === uid) o.status = "declined";
    else throw new GameError("Et voi sulkea tätä tarjousta");
    o.closedAt = now;
  });
  return { ok: true };
}

// ---------------- Vedot ----------------

function kpsWinner(a: Kps, b: Kps): 0 | 1 | -1 {
  if (a === b) return 0;
  return (a === "kivi" && b === "sakset") || (a === "sakset" && b === "paperi") || (a === "paperi" && b === "kivi") ? 1 : -1;
}

export async function betCreate(store: Store, uid: string, toNick: unknown, stakeIn: any, game: BetGame, choice?: Kps) {
  const stake = Math.floor(Number(stakeIn) || 0);
  if (stake < BET_MIN || stake > BET_MAX) throw new GameError(`Panos ${BET_MIN}–${BET_MAX} pistettä`);
  if (game !== "kolikko" && game !== "kps") throw new GameError("Tuntematon peli");
  if (game === "kps" && !KPS.includes(choice as Kps)) throw new GameError("Valitse kivi, sakset tai paperi");
  await nickOf(store, uid);
  const blocked = await pokesBlocked(store);
  if (blocked?.startsWith("Joulurauha")) throw new GameError(blocked);
  const to = toNick ? await resolveNick(store, uid, toNick) : null;
  const total = await gameTotal(store, uid);
  const now = store.now();
  const id = newId(now);
  if (game === "kps") await store.update({ [`marketPrivate/bets/${id}`]: { choice } });
  await marketTx(store, (m) => {
    guardActive(m, uid, now);
    if (openCount(m, uid) >= MAX_OPEN_PER_PLAYER) throw new GameError(`Sinulla voi olla enintään ${MAX_OPEN_PER_PLAYER} avointa tarjousta/vetoa`);
    if (total + (m.kauppa?.[uid] || 0) < stake) throw new GameError("Sinulla ei ole tarpeeksi pisteitä");
    assertTori(m, uid, stake);
    assertTori(m, uid, -stake);
    m.bets = m.bets || {};
    m.bets[id] = { id, from: uid, to: to || null, stake, game, status: "open", createdAt: now };
  });
  if (to) await learn(store, to, uid);
  else await reveal(store, uid, "kauppias");
  return { id };
}

export async function betAccept(store: Store, uid: string, id: string, choice?: Kps) {
  const bet: Bet | null = await store.get(`market/bets/${id}`);
  if (!bet) throw new GameError("Vetoa ei löydy");
  if (bet.game === "kps" && !KPS.includes(choice as Kps)) throw new GameError("Valitse kivi, sakset tai paperi");
  const [myTotal, theirTotal, them, priv] = await Promise.all([
    gameTotal(store, uid),
    gameTotal(store, bet.from),
    nickOf(store, bet.from),
    bet.game === "kps" ? store.get(`marketPrivate/bets/${id}`) : Promise.resolve(null),
  ]);
  const now = store.now();
  // Arvotaan tulos etukäteen, jotta transaktion uusinta ei muuta sitä
  const coin: "kruuna" | "klaava" = Math.random() < 0.5 ? "kruuna" : "klaava";
  const result = await marketTx(store, (m) => {
    const b = m.bets?.[id];
    if (!b || b.status !== "open") throw new GameError("Veto ei ole enää voimassa");
    if (b.from === uid) throw new GameError("Et voi hyväksyä omaa vetoasi");
    if (b.to && b.to !== uid) throw new GameError("Veto on osoitettu toiselle");
    guardActive(m, uid, now);
    if (myTotal + (m.kauppa?.[uid] || 0) < b.stake) throw new GameError("Sinulla ei ole tarpeeksi pisteitä");
    assertTori(m, uid, b.stake);
    assertTori(m, uid, -b.stake);
    if (toriRoom(m, b.from).up < b.stake || toriRoom(m, b.from).down < b.stake) {
      b.status = "cancelled";
      b.closedAt = now;
      return { cancelled: true as const };
    }
    if (theirTotal + (m.kauppa?.[b.from] || 0) < b.stake) {
      b.status = "cancelled";
      b.closedAt = now;
      return { cancelled: true as const };
    }
    let winner: string | null;
    if (b.game === "kolikko") {
      // haastaja on kruuna
      winner = coin === "kruuna" ? b.from : uid;
      b.coin = coin;
    } else {
      const a = priv?.choice as Kps;
      const w = kpsWinner(a, choice as Kps);
      winner = w === 0 ? null : w === 1 ? b.from : uid;
      b.choices = { [b.from]: a, [uid]: choice as Kps };
    }
    if (winner) {
      const loser = winner === uid ? b.from : uid;
      addPoints(m, winner, b.stake);
      addPoints(m, loser, -b.stake);
    }
    b.status = "done";
    b.acceptedBy = uid;
    b.winner = winner;
    b.closedAt = now;
    return { cancelled: false as const, winner };
  });
  if (result.cancelled) throw new GameError(`${them} ei pysty enää maksamaan panostaan, veto peruttiin`);
  await Promise.all([learn(store, bet.from, uid), learn(store, uid, bet.from)]);
  const game = bet.game === "kolikko" ? "kolikonheitossa" : "kivi-sakset-paperissa";
  if (result.winner) {
    const [w, l] = result.winner === uid ? [uid, bet.from] : [bet.from, uid];
    await feedPush(store, `🎲 {0} voitti ${bet.stake} p ${game}, häviäjä: {1}`, [w, l]);
  } else {
    await feedPush(store, `🎲 {0} ja {1}: tasapeli ${game}`, [bet.from, uid]);
  }
  return { winner: result.winner };
}

export async function betCancel(store: Store, uid: string, id: string) {
  const now = store.now();
  await marketTx(store, (m) => {
    const b = m.bets?.[id];
    if (!b || b.status !== "open") throw new GameError("Veto ei ole enää voimassa");
    if (b.from !== uid && b.to !== uid) throw new GameError("Et voi perua tätä vetoa");
    b.status = "cancelled";
    b.closedAt = now;
  });
  return { ok: true };
}

// ---------------- Palkkiot ----------------

export async function bountyCreate(store: Store, uid: string, target: string, amountIn: any) {
  const amount = Math.floor(Number(amountIn) || 0);
  if (amount < BOUNTY_MIN || amount > BOUNTY_MAX) throw new GameError(`Palkkio ${BOUNTY_MIN}–${BOUNTY_MAX} pistettä`);
  if (!target || target === uid) throw new GameError("Valitse toinen pelaaja");
  await nickOf(store, uid);
  if (!(await store.get(`players/${target}`))) throw new GameError("Pelaajaa ei löydy");
  const total = await gameTotal(store, uid);
  const now = store.now();
  const id = newId(now);
  await marketTx(store, (m) => {
    guardActive(m, uid, now);
    if (total + (m.kauppa?.[uid] || 0) < amount) throw new GameError("Sinulla ei ole tarpeeksi pisteitä");
    assertTori(m, uid, -amount);
    addPoints(m, uid, -amount);
    m.bounties = m.bounties || {};
    m.bounties[id] = { id, target, by: uid, amount, status: "open", createdAt: now };
  });
  await feedPush(store, `💰 Palkkio ${amount} p sille, joka tökkää: {0}`, [target]);
  return { id };
}

export async function bountyCancel(store: Store, uid: string, id: string) {
  const now = store.now();
  await marketTx(store, (m) => {
    const b = m.bounties?.[id];
    if (!b || b.status !== "open") throw new GameError("Palkkio ei ole enää voimassa");
    if (b.by !== uid) throw new GameError("Voit perua vain oman palkkiosi");
    addPoints(m, uid, b.amount);
    b.status = "cancelled";
    b.closedAt = now;
  });
  return { ok: true };
}

// ---------------- Tulosvedot (juontaja avaa ja ratkaisee) ----------------

export async function poolCreate(store: Store, uid: string, titleIn: unknown) {
  await assertHost(store, uid);
  const title = String(titleIn ?? "").trim().slice(0, 80);
  if (!title) throw new GameError("Anna vedolle otsikko");
  const now = store.now();
  const id = newId(now);
  await marketTx(store, (m) => {
    m.pools = m.pools || {};
    m.pools[id] = { id, title, status: "open", createdAt: now };
  });
  await feedPush(store, `🔮 Uusi tulosveto: ${title}`);
  return { id };
}

export async function poolBet(store: Store, uid: string, id: string, pick: string, stakeIn: any) {
  const stake = Math.floor(Number(stakeIn) || 0);
  if (stake < POOL_MIN || stake > POOL_MAX) throw new GameError(`Panos ${POOL_MIN}–${POOL_MAX} pistettä`);
  await nickOf(store, uid);
  if (!pick || !(await store.get(`players/${pick}`))) throw new GameError("Valitse pelaaja");
  const total = await gameTotal(store, uid);
  const now = store.now();
  await marketTx(store, (m) => {
    guardActive(m, uid, now);
    const p = m.pools?.[id];
    if (!p || p.status !== "open") throw new GameError("Veto on jo suljettu");
    if (m.poolBets?.[id]?.[uid]) throw new GameError("Olet jo veikannut tässä");
    if (total + (m.kauppa?.[uid] || 0) < stake) throw new GameError("Sinulla ei ole tarpeeksi pisteitä");
    assertTori(m, uid, -stake);
    addPoints(m, uid, -stake);
    m.poolBets = m.poolBets || {};
    m.poolBets[id] = m.poolBets[id] || {};
    m.poolBets[id][uid] = { pick, stake, at: now };
  });
  return { ok: true };
}

export async function poolClose(store: Store, uid: string, id: string) {
  await assertHost(store, uid);
  await marketTx(store, (m) => {
    const p = m.pools?.[id];
    if (!p || p.status !== "open") throw new GameError("Veto ei ole auki");
    p.status = "closed";
  });
  return { ok: true };
}

export async function poolResolve(store: Store, uid: string, id: string, winner: string) {
  await assertHost(store, uid);
  if (!winner) throw new GameError("Valitse oikea vastaus");
  const out = await marketTx(store, (m) => {
    const p = m.pools?.[id];
    if (!p || p.status === "resolved") throw new GameError("Veto on jo ratkaistu");
    const bets = m.poolBets?.[id] || {};
    const pot = Object.values(bets).reduce((s, b) => s + b.stake, 0);
    const winners = Object.entries(bets).filter(([, b]) => b.pick === winner);
    const winStake = winners.reduce((s, [, b]) => s + b.stake, 0);
    if (!winners.length) {
      // kukaan ei osunut: panokset palautetaan
      Object.entries(bets).forEach(([u, b]) => {
        addPoints(m, u, b.stake);
        b.payout = b.stake;
      });
    } else {
      winners.forEach(([u, b]) => {
        // Torisaldon katto koskee myös voittoja; ylimenevä osa jää jakamatta
        const pay = Math.max(0, Math.min(Math.floor((pot * b.stake) / winStake), toriRoom(m, u).up));
        addPoints(m, u, pay);
        b.payout = pay;
      });
    }
    p.status = "resolved";
    p.winner = winner;
    p.pot = pot;
    return { title: p.title, pot, count: winners.length };
  });
  await feedPush(
    store,
    out.count
      ? `🔮 ${out.title}: {0}! Potti ${out.pot} p jaettiin ${out.count} oikein veikanneelle`
      : `🔮 ${out.title}: {0}! Kukaan ei osunut oikeaan, panokset palautettiin`,
    [winner]
  );
  return { ok: true };
}

// ---------------- Juontajan lahjasade ----------------

export async function hostGift(store: Store, uid: string) {
  await assertHost(store, uid);
  const players = (await store.get("players")) || {};
  await marketTx(store, (m) => {
    Object.keys(players).forEach((u) => addPokes(m, u, 1));
  });
  await feedPush(store, "🎁 Lahjasade! Jokainen sai yhden tökkäyksen lisää");
  return { ok: true };
}
