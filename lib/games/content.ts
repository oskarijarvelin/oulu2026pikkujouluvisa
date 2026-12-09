import "server-only";
import banks from "@/content/games.json";
import pulmat from "@/content/pulmat.json";
import sanat from "@/content/sanat.json";
import salat from "@/content/salat.json";
import type { GameBanks } from "./logic";

export const BANKS = { ...banks, pulmat, sanat, salat } as GameBanks;

import { PULMAT_TOTAL, SANAT_HAKU_TOTAL, SANAT_SEKOITUS_TOTAL } from "./progress";
if (pulmat.length !== PULMAT_TOTAL) console.warn(`PULMAT_TOTAL (${PULMAT_TOTAL}) ≠ pulmat.json (${pulmat.length})`);
if (sanat.sekoitus.length !== SANAT_SEKOITUS_TOTAL || sanat.haku.sanat.length !== SANAT_HAKU_TOTAL)
  console.warn(`SANAT_*_TOTAL ≠ sanat.json (${sanat.sekoitus.length} + ${sanat.haku.sanat.length})`);
