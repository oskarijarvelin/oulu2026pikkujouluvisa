// Kaikkien palvelintoimintojen jakelu: visapelit (logic.ts), tori (market.ts),
// nimimerkit (names.ts) sekä tonttujahti, tehtävät ja piilokiitokset (social.ts).
import { GameError, type Store } from "./base";
import { createRoom, joinRoom, leaveRoom, startRoom, answer, tick, type GameBanks, type RoomMode } from "./logic";
import {
  betAccept,
  betCancel,
  betCreate,
  bountyCancel,
  bountyCreate,
  hostGift,
  offerAccept,
  offerClose,
  offerCreate,
  poke,
  poolBet,
  poolClose,
  poolCreate,
  poolResolve,
  type BetGame,
  type Bundle,
  type Kps,
} from "./market";
import { refreshTop10, register } from "./names";
import { pulmaGuess, pulmaHint, pulmaList, pulmaSkip } from "./pulmat";
import { chatDelete, chatMute, chatSend, tonttuLetters } from "./chat";
import { anagramGuess, anagramHint, anagramSkip, hakuFind, sanatGet } from "./sanat";
import { claimTonttu, kudosNames, kudosSend, missionClaim, missionGet, normTonttuCode, setHint } from "./social";

export type GameAction =
  | { action: "register"; nick: string; realName: string; hint?: string }
  | { action: "create"; mode: RoomMode }
  | { action: "join"; code: string }
  | { action: "leave"; code: string }
  | { action: "start"; code: string }
  | { action: "answer"; code: string; i: number; choice: number }
  | { action: "tick"; code: string }
  | { action: "poke"; nick: string }
  | { action: "offer"; to: string | null; give: Bundle; want: Bundle }
  | { action: "offerAccept"; id: string }
  | { action: "offerClose"; id: string }
  | { action: "bet"; to: string | null; stake: number; game: BetGame; choice?: Kps }
  | { action: "betAccept"; id: string; choice?: Kps }
  | { action: "betCancel"; id: string }
  | { action: "bounty"; target: string; amount: number }
  | { action: "bountyCancel"; id: string }
  | { action: "poolBet"; id: string; pick: string; stake: number }
  | { action: "poolCreate"; title: string }
  | { action: "poolClose"; id: string }
  | { action: "poolResolve"; id: string; winner: string }
  | { action: "gift" }
  | { action: "tonttu"; code: string }
  | { action: "missionGet" }
  | { action: "missionClaim"; code: string }
  | { action: "setHint"; hint: string }
  | { action: "kudosNames" }
  | { action: "kudos"; realName: string; msg?: string }
  | { action: "refreshTop" }
  | { action: "pulmat" }
  | { action: "pulmaGuess"; id: string; answer: string }
  | { action: "pulmaHint"; id: string }
  | { action: "pulmaSkip"; id: string }
  | { action: "sanat" }
  | { action: "anagramGuess"; id: string; answer: string }
  | { action: "anagramHint"; id: string }
  | { action: "anagramSkip"; id: string }
  | { action: "hakuFind"; line: number[] }
  | { action: "chat"; text: string }
  | { action: "chatDelete"; id: string }
  | { action: "chatMute"; uid: string; unmute?: boolean }
  | { action: "tonttuLetters"; count: number };

const str = (v: unknown) => String(v ?? "").replace(/[.#$\[\]\/]/g, "").slice(0, 64);

/** Toiminnot, jotka voivat muuttaa pisteitä: top-10 lasketaan näiden jälkeen uudelleen */
const SCORE_ACTIONS = new Set<GameAction["action"]>([
  "poke",
  "offer",
  "offerAccept",
  "bet",
  "betAccept",
  "bounty",
  "bountyCancel",
  "poolBet",
  "poolResolve",
  "tonttu",
  "missionClaim",
  "refreshTop",
  "pulmaGuess",
  "anagramGuess",
  "hakuFind",
  "chat",
]);

/** Toiminnot, jotka sallitaan ennen kuin päävalikko avautuu (rekisteröinti ja juontajan työkalut). */
const BEFORE_MENU = new Set<string>(["register", "poolCreate", "poolClose", "poolResolve", "gift", "refreshTop", "chatDelete", "chatMute", "tonttuLetters"]);

export async function runAction(store: Store, uid: string, banks: GameBanks, a: GameAction): Promise<any> {
  if (!BEFORE_MENU.has(a?.action) && !(await store.get("gate/menuOpen")))
    throw new GameError("Ilta alkaa show-pelillä! Muut pelit aukeavat, kun show on ohi.");
  try {
    return await dispatch(store, uid, banks, a);
  } finally {
    if (SCORE_ACTIONS.has(a?.action)) await refreshTop10(store).catch(() => {});
  }
}

async function dispatch(store: Store, uid: string, banks: GameBanks, a: GameAction): Promise<any> {
  const code = "code" in a && a.action !== "tonttu" && a.action !== "missionClaim" ? String(a.code || "").replace(/\D/g, "").slice(0, 4) : "";
  switch (a.action) {
    case "register":
      return register(store, uid, a);
    case "create":
      if (a.mode !== "haaste" && a.mode !== "soolo") throw new GameError("Tuntematon peli");
      return createRoom(store, uid, a.mode, banks);
    case "join":
      return joinRoom(store, uid, code);
    case "leave":
      return leaveRoom(store, uid, code);
    case "start":
      return startRoom(store, uid, code, banks);
    case "answer":
      return answer(store, uid, code, Number(a.i), Number(a.choice));
    case "tick":
      return tick(store, code);
    case "poke":
      return poke(store, uid, a.nick);
    case "offer":
      return offerCreate(store, uid, a.to || null, a.give, a.want);
    case "offerAccept":
      return offerAccept(store, uid, str(a.id));
    case "offerClose":
      return offerClose(store, uid, str(a.id));
    case "bet":
      return betCreate(store, uid, a.to || null, a.stake, a.game, a.choice);
    case "betAccept":
      return betAccept(store, uid, str(a.id), a.choice);
    case "betCancel":
      return betCancel(store, uid, str(a.id));
    case "bounty":
      return bountyCreate(store, uid, str(a.target), a.amount);
    case "bountyCancel":
      return bountyCancel(store, uid, str(a.id));
    case "poolBet":
      return poolBet(store, uid, str(a.id), str(a.pick), a.stake);
    case "poolCreate":
      return poolCreate(store, uid, a.title);
    case "poolClose":
      return poolClose(store, uid, str(a.id));
    case "poolResolve":
      return poolResolve(store, uid, str(a.id), str(a.winner));
    case "gift":
      return hostGift(store, uid);
    case "tonttu":
      return claimTonttu(store, uid, normTonttuCode(str(a.code)), banks.salat?.sana);
    case "missionGet":
      return missionGet(store, uid);
    case "missionClaim":
      return missionClaim(store, uid, a.code);
    case "setHint":
      return setHint(store, uid, a.hint);
    case "kudosNames":
      return kudosNames(store, uid);
    case "kudos":
      return kudosSend(store, uid, a.realName, a.msg);
    case "refreshTop":
      return { ok: true };
    case "pulmat":
      return pulmaList(store, uid, banks.pulmat || []);
    case "pulmaGuess":
      return pulmaGuess(store, uid, banks.pulmat || [], str(a.id), String(a.answer ?? "").slice(0, 80));
    case "pulmaHint":
      return pulmaHint(store, uid, banks.pulmat || [], str(a.id));
    case "pulmaSkip":
      return pulmaSkip(store, uid, banks.pulmat || [], str(a.id));
    case "sanat":
      return sanatGet(store, uid, banks.sanat);
    case "anagramGuess":
      return anagramGuess(store, uid, banks.sanat, str(a.id), String(a.answer ?? "").slice(0, 80));
    case "anagramHint":
      return anagramHint(store, uid, banks.sanat, str(a.id));
    case "anagramSkip":
      return anagramSkip(store, uid, banks.sanat, str(a.id));
    case "hakuFind":
      return hakuFind(store, uid, banks.sanat, a.line);
    case "chat":
      return chatSend(store, uid, banks.salat, a.text);
    case "chatDelete":
      return chatDelete(store, uid, str(a.id));
    case "chatMute":
      return chatMute(store, uid, str(a.uid), !!a.unmute);
    case "tonttuLetters":
      return tonttuLetters(store, uid, banks.salat, a.count);
    default:
      throw new GameError("Tuntematon toiminto");
  }
}
