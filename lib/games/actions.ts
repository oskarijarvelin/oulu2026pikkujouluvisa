// Kaikkien palvelintoimintojen jakelu: visapelit (logic.ts) ja tori (market.ts).
import { createRoom, GameError, joinRoom, leaveRoom, startRoom, answer, tick, type GameBanks, type RoomMode, type Store } from "./logic";
import { betAccept, betCancel, betCreate, offerAccept, offerClose, offerCreate, poke, type BetGame, type Bundle, type Kps } from "./market";

export type GameAction =
  | { action: "create"; mode: RoomMode }
  | { action: "join"; code: string }
  | { action: "leave"; code: string }
  | { action: "start"; code: string }
  | { action: "answer"; code: string; i: number; choice: number }
  | { action: "tick"; code: string }
  | { action: "poke"; target: string }
  | { action: "offer"; to: string | null; give: Bundle; want: Bundle }
  | { action: "offerAccept"; id: string }
  | { action: "offerClose"; id: string }
  | { action: "bet"; to: string | null; stake: number; game: BetGame; choice?: Kps }
  | { action: "betAccept"; id: string; choice?: Kps }
  | { action: "betCancel"; id: string };

const str = (v: unknown) => String(v ?? "").replace(/[.#$\[\]\/]/g, "").slice(0, 64);

export async function runAction(store: Store, uid: string, banks: GameBanks, a: GameAction): Promise<any> {
  const code = "code" in a ? String(a.code || "").replace(/\D/g, "").slice(0, 4) : "";
  switch (a.action) {
    case "create":
      if (a.mode !== "haaste" && a.mode !== "soolo") throw new GameError("Tuntematon peli");
      return createRoom(store, uid, a.mode, banks);
    case "join":
      return joinRoom(store, uid, code);
    case "leave":
      return leaveRoom(store, uid, code);
    case "start":
      return startRoom(store, uid, code);
    case "answer":
      return answer(store, uid, code, Number(a.i), Number(a.choice));
    case "tick":
      return tick(store, code);
    case "poke":
      return poke(store, uid, str(a.target));
    case "offer":
      return offerCreate(store, uid, a.to ? str(a.to) : null, a.give, a.want);
    case "offerAccept":
      return offerAccept(store, uid, str(a.id));
    case "offerClose":
      return offerClose(store, uid, str(a.id));
    case "bet":
      return betCreate(store, uid, a.to ? str(a.to) : null, a.stake, a.game, a.choice);
    case "betAccept":
      return betAccept(store, uid, str(a.id), a.choice);
    case "betCancel":
      return betCancel(store, uid, str(a.id));
    default:
      throw new GameError("Tuntematon toiminto");
  }
}
