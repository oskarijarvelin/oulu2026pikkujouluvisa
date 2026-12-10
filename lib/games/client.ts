"use client";
import type { Backend } from "@/lib/show/backend";
import { GameBanks, GameError, Store } from "./logic";
import { runAction, type GameAction } from "./actions";

let localBanks: Promise<GameBanks> | null = null;

function localStore(db: Backend): Store {
  return {
    get: db.get,
    update: db.update,
    transaction: db.transaction,
    now: () => Date.now(),
    local: true,
  };
}

/** Kutsuu pelipalvelinta. Paikallisessa testitilassa logiikka ajetaan selaimessa. */
export async function gameAction<T = any>(db: Backend, action: GameAction): Promise<T> {
  if (db.kind === "local") {
    if (!localBanks)
      localBanks = fetch("/api/dev-content").then((r) => {
        // Tuotannossa kysymyspankit eivät ole selaimen haettavissa
        if (!r.ok) throw new Error("Paikallinen testitila ei toimi tässä osoitteessa. Poistu testitilasta: lisää osoitteeseen ?local=0");
        return r.json();
      });
    localBanks.catch(() => (localBanks = null));
    try {
      return await runAction(localStore(db), db.uid, await localBanks, action);
    } catch (e: any) {
      throw new Error(e instanceof GameError ? e.message : e?.message || "Virhe");
    }
  }
  const token = await db.idToken();
  const res = await fetch("/api/game", {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${token}` },
    body: JSON.stringify(action),
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json.error || "Palvelinvirhe");
  return json as T;
}
