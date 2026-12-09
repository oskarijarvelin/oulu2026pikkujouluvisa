// Yhteiset perustyypit palvelin- ja selainlogiikalle (ei riippuvuuksia muihin pelitiedostoihin).

export interface Store {
  get(path: string): Promise<any>;
  update(values: Record<string, any>): Promise<void>;
  /** Palauttaa committed=true, jos tämä kutsu voitti kilpailun */
  transaction(path: string, fn: (cur: any) => any): Promise<{ committed: boolean; value: any }>;
  now(): number;
  /** Paikallinen testitila: ei tietokantasääntöjä eikä juontaja-avainta */
  local?: boolean;
}

export const SCORES_LOCK_AT = Date.parse(process.env.NEXT_PUBLIC_SCORES_LOCK_AT || "2026-12-11T23:59:00+02:00");

/**
 * Päävalikko (muut pelit) avautuu vasta show-pelin jälkeen: gate/menuOpen = true.
 * Show-ajuri asettaa sen finaalissa, ja juontaja voi avata/sulkea sen käsin.
 */
export const GATE_PATH = "gate";

export class GameError extends Error {}

export function newId(now: number) {
  return now.toString(36) + Math.random().toString(36).slice(2, 6);
}
