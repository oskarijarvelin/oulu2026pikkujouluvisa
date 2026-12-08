// Kysymyspankit paikalliseen testitilaan (?local=1). Ei käytössä tuotannossa,
// jotta oikeat vastaukset eivät ole kenen tahansa haettavissa.
import { NextResponse } from "next/server";
import { BANKS } from "@/lib/games/content";

export const dynamic = "force-dynamic";

export async function GET() {
  if (process.env.NODE_ENV === "production" && process.env.ALLOW_LOCAL_CONTENT !== "1") {
    return NextResponse.json({ error: "Ei saatavilla" }, { status: 404 });
  }
  return NextResponse.json(BANKS);
}
