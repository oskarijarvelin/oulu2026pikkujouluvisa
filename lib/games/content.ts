import "server-only";
import banks from "@/content/games.json";
import type { GameBanks } from "./logic";

export const BANKS = banks as GameBanks;
