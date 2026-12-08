import "server-only";
import banks from "@/content/games.json";
import pulmat from "@/content/pulmat.json";
import type { GameBanks } from "./logic";

export const BANKS = { ...banks, pulmat } as GameBanks;
